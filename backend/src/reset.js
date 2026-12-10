import mongoose from "mongoose";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { User } from "./models.js";
import { wrap, fail } from "./auth.js";
import { sendResetEmail } from "./providers.js";
const Reset =
  mongoose.models.PasswordReset ||
  mongoose.model(
    "PasswordReset",
    new mongoose.Schema({
      email: { type: String, unique: true },
      hash: String,
      expires: Date,
      attempts: Number,
      lastSent: Date,
    }),
  );
const hash = (v) => crypto.createHash("sha256").update(v).digest("hex");
const defaultSend = (to, code) => sendResetEmail({ to, code });
export function resetRoutes(router, { send = defaultSend } = {}) {
  router.post(
    "/auth/forgot-password",
    wrap(async (req, res) => {
      const email = String(req.body.email || "")
        .trim()
        .toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) fail(400, "請輸入有效 Email");
      if (send === defaultSend && !process.env.SMTP_HOST)
        fail(503, "郵件服務尚未設定");
      const u = await User.findOne({ email, active: true });
      if (u) {
        const code = crypto.randomInt(100000, 1000000).toString();
        await Reset.init();
        try {
          await Reset.findOneAndUpdate(
            {
              email,
              $or: [
                { lastSent: { $lte: new Date(Date.now() - 60000) } },
                { lastSent: null },
              ],
            },
            {
              $set: {
                hash: hash(code),
                expires: new Date(Date.now() + 600000),
                attempts: 0,
                lastSent: new Date(),
              },
            },
            { upsert: true, returnDocument: "after" },
          );
        } catch (error) {
          if (error.code === 11000) fail(429, "請於一分鐘後重試");
          throw error;
        }
        try {
          await send(email, code);
        } catch (e) {
          await Reset.deleteOne({ email, hash: hash(code) });
          throw e;
        }
      }
      res.json({ message: "若帳號存在，將寄出驗證信" });
    }),
  );
  router.post(
    "/auth/reset-password",
    wrap(async (req, res) => {
      const email = String(req.body.email || "").toLowerCase(),
        code = String(req.body.code || ""),
        password = req.body.password;
      if (
        !/^\d{6}$/.test(code) ||
        typeof password !== "string" ||
        password.length < 8
      )
        fail(400, "驗證碼或密碼格式錯誤");
      const consumed = await Reset.findOneAndDelete({
        email,
        hash: hash(code),
        expires: { $gt: new Date() },
        attempts: { $lt: 5 },
      });
      if (!consumed) {
        await Reset.updateOne({ email }, { $inc: { attempts: 1 } });
        fail(400, "驗證碼無效或已過期");
      }
      await User.updateOne(
        { email, active: true },
        { $set: { password: await bcrypt.hash(password, 12) } },
      );
      res.json({ success: true });
    }),
  );
}
