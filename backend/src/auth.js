import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { User } from "./models.js";
export const secret =
  process.env.JWT_SECRET ||
  (process.env.NODE_ENV === "production"
    ? null
    : crypto.randomBytes(48).toString("hex"));
if (!secret || secret.length < 32)
  throw Error("JWT_SECRET must have at least 32 characters");
export const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
export const fail = (status, message) => {
  throw Object.assign(new Error(message), { status });
};
export const publicUser = (u) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  active: u.active,
});
export const token = (u) =>
  jwt.sign({ sub: String(u._id) }, secret, { expiresIn: "8h" });
export const auth = wrap(async (req, res, next) => {
  try {
    const p = jwt.verify(
      req.headers.authorization?.replace(/^Bearer /, "") ||
        req.cookies?.session ||
        "",
      secret,
    );
    req.user = await User.findById(p.sub);
  } catch {
    fail(401, "請重新登入");
  }
  if (!req.user?.active) fail(401, "帳號不可用");
  next();
});
export const staff = (req, res, next) => {
  if (!["teacher", "admin"].includes(req.user.role))
    return next(Object.assign(Error("需要教師權限"), { status: 403 }));
  next();
};
export function authRoutes(router) {
  router.post(
    "/auth/register",
    wrap(async (req, res) => {
      const { name, email, password } = req.body;
      if (
        typeof name !== "string" ||
        !name.trim() ||
        typeof email !== "string" ||
        !/^\S+@\S+\.\S+$/.test(email) ||
        typeof password !== "string" ||
        password.length < 8
      )
        fail(400, "姓名、Email 與至少 8 字元密碼為必填");
      const u = await User.create({
        name: name.trim(),
        email: email.toLowerCase(),
        password: await bcrypt.hash(password, 12),
        role: "student",
      });
      res.status(201).json({ token: token(u), user: publicUser(u) });
    }),
  );
  router.post(
    "/auth/login",
    wrap(async (req, res) => {
      const { email, password, role } = req.body;
      if (typeof email !== "string" || typeof password !== "string")
        fail(400, "請輸入帳號密碼");
      const u = await User.findOne({ email: email.toLowerCase() });
      if (u?.lockedUntil > Date.now())
        fail(429, "帳號暫時鎖定，請於 15 分鐘後重試");
      if (
        !u ||
        !u.active ||
        u.role !== role ||
        !(await bcrypt.compare(password, u.password))
      ) {
        if (u) {
          const now = new Date();
          const fresh = {
            $or: [
              { $eq: [{ $ifNull: ["$failureWindowStart", null] }, null] },
              {
                $lt: ["$failureWindowStart", new Date(now.getTime() - 900000)],
              },
            ],
          };
          const failedLogin = await User.findOneAndUpdate(
            { _id: u._id },
            [
              {
                $set: {
                  failures: {
                    $cond: [
                      fresh,
                      1,
                      { $add: [{ $ifNull: ["$failures", 0] }, 1] },
                    ],
                  },
                  failureWindowStart: {
                    $cond: [fresh, now, "$failureWindowStart"],
                  },
                },
              },
              {
                $set: {
                  lockedUntil: {
                    $cond: [
                      { $gte: ["$failures", 5] },
                      new Date(now.getTime() + 900000),
                      "$lockedUntil",
                    ],
                  },
                },
              },
            ],
            { updatePipeline: true, returnDocument: "after" },
          );
          if (failedLogin.lockedUntil > new Date())
            fail(429, "帳號已鎖定，請於 15 分鐘後重試");
          fail(
            401,
            `帳號、密碼或身分不符，剩餘 ${Math.max(0, 5 - failedLogin.failures)} 次`,
          );
        }
        fail(401, "帳號、密碼或身分不符");
      }
      const authenticated = await User.findOneAndUpdate(
        {
          _id: u._id,
          active: true,
          $or: [{ lockedUntil: { $lte: new Date() } }, { lockedUntil: null }],
        },
        { $set: { failures: 0, failureWindowStart: null, lockedUntil: null } },
        { returnDocument: "after" },
      );
      if (!authenticated) fail(429, "帳號暫時鎖定，請稍後重試");
      res.json({ token: token(u), user: publicUser(u) });
    }),
  );
  router.get("/auth/me", auth, (req, res) =>
    res.json({ user: publicUser(req.user) }),
  );
  router.patch(
    "/auth/me",
    auth,
    wrap(async (req, res) => {
      const { name, password, currentPassword } = req.body;
      if (password) {
        if (
          password.length < 8 ||
          !(await bcrypt.compare(currentPassword || "", req.user.password))
        )
          fail(400, "目前密碼不符或新密碼不足 8 字元");
        req.user.password = await bcrypt.hash(password, 12);
      }
      if (typeof name === "string" && name.trim()) req.user.name = name.trim();
      await req.user.save();
      res.json({ user: publicUser(req.user) });
    }),
  );
}
