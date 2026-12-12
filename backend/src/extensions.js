import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import multer from "multer";
import {
  User,
  Course,
  Enrollment,
  Video,
  Message,
  Progress,
  Notification,
  Feedback,
  Segment,
} from "./models.js";
import {
  Avatar,
  FeedbackAttachment,
  Script,
  Short,
  LineBinding,
} from "./extension-models.js";
import { wrap, fail, staff, publicUser } from "./auth.js";
import { courseAccess } from "./courses.js";
import {
  generateScript,
  parseYouTube,
  verifyYouTubePlayable,
  serviceStatus,
  verifyLineSignature,
  replyLine,
} from "./providers.js";
export { serviceStatus } from "./providers.js";
const admin = (req, res, next) =>
  req.user.role === "admin"
    ? next()
    : next(Object.assign(Error("需要管理員權限"), { status: 403 }));
const bounded = (value, label, max = 500) => {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    fail(400, `${label}為必填且不得超過 ${max} 字元`);
  return value.trim();
};
const jsonId = (id) => {
  if (!mongoose.isValidObjectId(id)) fail(400, "識別碼格式無效");
  return id;
};
async function accessibleCourses(user) {
  if (user.role === "admin") return Course.find({});
  if (user.role === "teacher")
    return Course.find({ teacher: String(user._id) });
  const enrollments = await Enrollment.find({
    user: String(user._id),
    active: true,
  });
  return Course.find({
    _id: { $in: enrollments.map((x) => x.course) },
    status: "published",
  });
}
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 3, fields: 8, fieldSize: 20000 },
});
const mediaType = (file) => {
  const b = file.buffer;
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return "image/png";
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
  if (
    b.toString("ascii", 0, 4) === "RIFF" &&
    b.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  fail(400, "僅支援有效 PNG、JPEG 或 WebP 圖片");
};
async function scriptAccess(user, id) {
  const script = await Script.findById(jsonId(id));
  if (!script) fail(404, "找不到腳本");
  await courseAccess(user, script.course);
  return script;
}
async function shortAccess(user, id) {
  const short = await Short.findById(jsonId(id));
  if (!short) fail(404, "找不到短片");
  await courseAccess(user, short.course);
  return short;
}
const hashCode = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");
function lineAvailable() {
  if (
    !process.env.LINE_CHANNEL_SECRET ||
    !process.env.LINE_CHANNEL_ACCESS_TOKEN
  )
    fail(503, "LINE 官方帳號尚未設定");
}
async function notificationScope(user) {
  const courses = await accessibleCourses(user);
  return {
    user: String(user._id),
    $or: [
      { course: null },
      { course: { $in: courses.map((c) => String(c._id)) } },
    ],
  };
}
export function extensionRoutes(r) {
  r.get(
    "/integrations/line",
    wrap(async (req, res) => {
      const binding = await LineBinding.findOne({ user: String(req.user._id) });
      let officialAccountUrl = null;
      try {
        const url = new URL(process.env.LINE_ADD_FRIEND_URL || "");
        if (
          url.protocol === "https:" &&
          ["line.me", "lin.ee"].includes(url.hostname)
        )
          officialAccountUrl = url.href;
      } catch {}
      res.json({
        configured: !!(
          process.env.LINE_CHANNEL_SECRET &&
          process.env.LINE_CHANNEL_ACCESS_TOKEN
        ),
        bound: !!binding?.lineId,
        course: binding?.course || null,
        officialAccountUrl,
      });
    }),
  );
  r.post(
    "/integrations/line/code",
    wrap(async (req, res) => {
      lineAvailable();
      const code = crypto.randomBytes(6).toString("hex");
      const expiresAt = new Date(Date.now() + 600000);
      await LineBinding.findOneAndUpdate(
        { user: String(req.user._id) },
        { $set: { codeHash: hashCode(code), codeExpires: expiresAt } },
        { upsert: true },
      );
      res.status(201).json({
        code,
        expiresAt,
        instructions: "請在官方帳號輸入：綁定 " + code,
      });
    }),
  );
  r.delete(
    "/integrations/line",
    wrap(async (req, res) => {
      await LineBinding.deleteOne({ user: String(req.user._id) });
      res.json({ success: true });
    }),
  );

  r.get(
    "/courses/:id/scripts",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, jsonId(req.params.id));
      res.json({
        scripts: await Script.find({ course: req.params.id }).sort({
          createdAt: -1,
        }),
        shorts: await Short.find({ course: req.params.id }).sort({
          createdAt: -1,
        }),
      });
    }),
  );
  r.post(
    "/courses/:id/scripts",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, jsonId(req.params.id));
      const topic = bounded(req.body.topic, "腳本主題", 300);
      const segments = await Segment.find({ course: req.params.id })
        .sort({ video: 1, start: 1 })
        .limit(100);
      if (!segments.length) fail(422, "課程尚無可引用逐字稿");
      const evidence = segments.map((s) => ({
        segment: String(s._id),
        video: s.video,
        start: s.start,
        end: s.end,
        text: s.text,
      }));
      const generated = await generateScript({ topic, evidence });
      const script = await Script.create({
        course: req.params.id,
        author: String(req.user._id),
        topic,
        evidence,
        text: generated.script,
      });
      res.status(201).json({ script });
    }),
  );
  r.patch(
    "/scripts/:id",
    staff,
    wrap(async (req, res) => {
      const script = await scriptAccess(req.user, req.params.id);
      if (
        !["approved", "revision_requested"].includes(req.body.status) ||
        !Number.isInteger(req.body.version)
      )
        fail(400, "審核狀態或版本無效");
      if (script.status !== "draft" || script.version !== req.body.version)
        fail(409, "腳本已異動，請重新載入");
      const note = req.body.note
        ? bounded(req.body.note, "審核備註", 3000)
        : "";
      const updated = await Script.findOneAndUpdate(
        { _id: script._id, version: req.body.version, status: "draft" },
        { $set: { status: req.body.status, note }, $inc: { version: 1 } },
        { returnDocument: "after" },
      );
      if (!updated) fail(409, "腳本已異動");
      res.json({ script: updated });
    }),
  );
  r.post(
    "/scripts/:id/revise",
    staff,
    wrap(async (req, res) => {
      const script = await scriptAccess(req.user, req.params.id);
      if (
        script.status !== "revision_requested" ||
        script.version !== req.body.version
      )
        fail(409, "腳本狀態或版本不符");
      const generated = await generateScript({
        topic: script.topic + "；審核修訂要求：" + script.note,
        evidence: script.evidence,
      });
      const updated = await Script.findOneAndUpdate(
        {
          _id: script._id,
          version: script.version,
          status: "revision_requested",
        },
        {
          $set: { status: "draft", text: generated.script },
          $inc: { version: 1 },
        },
        { returnDocument: "after" },
      );
      if (!updated) fail(409, "腳本已異動");
      res.json({ script: updated });
    }),
  );
  r.post(
    "/scripts/:id/shorts",
    staff,
    wrap(async (req, res) => {
      const script = await scriptAccess(req.user, req.params.id);
      const youtubeId = parseYouTube(req.body.youtubeUrl);
      if (script.status !== "approved") fail(409, "須先核准腳本");
      if (
        req.body.externalProductionConfirmed !== true ||
        req.body.rightsConfirmed !== true ||
        req.body.disclosureConfirmed !== true
      )
        fail(400, "請確認外部製作、素材權利與 AI 內容揭露");
      await verifyYouTubePlayable(youtubeId);
      const short = await Short.create({
        course: script.course,
        script: String(script._id),
        scriptVersion: script.version,
        title: bounded(req.body.title, "短片標題", 200),
        youtubeId,
        externalProductionConfirmed: true,
        rightsConfirmed: true,
        disclosureConfirmed: true,
      });
      res.status(201).json({ short });
    }),
  );
  r.patch(
    "/shorts/:id",
    staff,
    wrap(async (req, res) => {
      const short = await shortAccess(req.user, req.params.id);
      const status = req.body.status;
      const permitted = {
        submitted: ["approved", "rejected"],
        approved: ["published", "rejected"],
      };
      if (
        !Number.isInteger(req.body.version) ||
        short.version !== req.body.version ||
        !permitted[short.status]?.includes(status)
      )
        fail(409, "短片狀態或版本不符，請重新載入");
      if (status === "published") {
        const script = await Script.findById(short.script);
        if (
          !script ||
          script.status !== "approved" ||
          script.version !== short.scriptVersion
        )
          fail(409, "核准腳本已異動");
        await verifyYouTubePlayable(short.youtubeId);
      }
      const update = {
        status,
        note: req.body.note ? bounded(req.body.note, "備註", 3000) : "",
      };
      if (status === "published") update.publishedAt = new Date();
      const updated = await Short.findOneAndUpdate(
        { _id: short._id, version: short.version, status: short.status },
        { $set: update, $inc: { version: 1 } },
        { returnDocument: "after" },
      );
      if (!updated) fail(409, "短片已異動");
      res.json({ short: updated });
    }),
  );
  r.get(
    "/shorts",
    wrap(async (req, res) => {
      const courses = await accessibleCourses(req.user);
      const limit = Math.min(
        30,
        Math.max(1, Number.parseInt(req.query.limit, 10) || 12),
      );
      const query = {
        course: {
          $in: courses
            .filter((c) => c.status === "published")
            .map((c) => String(c._id)),
        },
        status: "published",
      };
      if (req.query.cursor) query._id = { $lt: jsonId(req.query.cursor) };
      const shorts = await Short.find(query)
        .sort({ _id: -1 })
        .limit(limit + 1)
        .select(
          "-note -externalProductionConfirmed -rightsConfirmed -disclosureConfirmed",
        );
      const more = shorts.length > limit;
      shorts.splice(limit);
      res.json({ shorts, nextCursor: more ? String(shorts.at(-1)._id) : null });
    }),
  );

  r.patch(
    "/profile/email",
    wrap(async (req, res) => {
      const email = bounded(req.body.email, "Email", 254).toLowerCase();
      if (
        !/^\S+@\S+\.\S+$/.test(email) ||
        typeof req.body.currentPassword !== "string" ||
        !req.user.password ||
        !(await bcrypt.compare(req.body.currentPassword, req.user.password))
      )
        fail(400, "Email 無效或目前密碼不符");
      req.user.email = email;
      await req.user.save();
      res.json({ user: publicUser(req.user) });
    }),
  );
  r.put(
    "/profile/avatar",
    upload.single("avatar"),
    wrap(async (req, res) => {
      if (!req.file) fail(400, "請提供頭像圖片");
      if (req.file.size > 1024 * 1024) fail(413, "頭像不得超過 1 MiB");
      const mime = mediaType(req.file);
      await Avatar.findOneAndUpdate(
        { user: String(req.user._id) },
        { $set: { mime, data: req.file.buffer } },
        { upsert: true },
      );
      res.json({ success: true });
    }),
  );
  r.get(
    "/profile/avatar",
    wrap(async (req, res) => {
      const avatar = await Avatar.findOne({ user: String(req.user._id) });
      if (!avatar) fail(404, "尚未設定頭像");
      res
        .set({
          "Content-Type": avatar.mime,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        })
        .send(avatar.data);
    }),
  );
  r.post(
    "/feedback",
    upload.array("screenshots", 3),
    wrap(async (req, res) => {
      if (
        ![
          "bug",
          "suggestion",
          "other",
          "account",
          "video",
          "question",
          "feature",
          "course",
          "qa",
        ].includes(req.body.category) ||
        !["low", "medium", "high", "critical"].includes(req.body.severity)
      )
        fail(400, "分類或嚴重程度無效");
      const description = bounded(req.body.description, "問題描述", 10000);
      const files = (req.files || []).map((file) => ({
        ...file,
        mime: mediaType(file),
      }));
      const feedback = await Feedback.create({
        user: String(req.user._id),
        category: req.body.category,
        severity: req.body.severity,
        description,
      });
      if (files.length)
        await FeedbackAttachment.insertMany(
          files.map((file) => ({
            feedback: String(feedback._id),
            user: String(req.user._id),
            name: file.originalname.slice(0, 200),
            mime: file.mime,
            data: file.buffer,
          })),
        );
      res.status(201).json({ feedback });
    }),
  );
  r.get(
    "/feedback",
    wrap(async (req, res) => {
      const rows = await Feedback.find(
        req.user.role === "admin" ? {} : { user: String(req.user._id) },
      )
        .sort({ createdAt: -1 })
        .limit(200);
      const files = await FeedbackAttachment.find({
        feedback: { $in: rows.map((x) => String(x._id)) },
      }).select("-data");
      res.json({
        feedback: rows.map((x) => ({
          ...x.toObject(),
          screenshots: files
            .filter((f) => f.feedback === String(x._id))
            .map((f) => ({
              id: String(f._id),
              name: f.name,
              url: "/api/v1/feedback/screenshots/" + f._id,
            })),
        })),
      });
    }),
  );
  r.get(
    "/feedback/screenshots/:id",
    wrap(async (req, res) => {
      const file = await FeedbackAttachment.findOne({
        _id: jsonId(req.params.id),
        ...(req.user.role === "admin" ? {} : { user: String(req.user._id) }),
      });
      if (!file) fail(404, "找不到截圖");
      res
        .set({
          "Content-Type": file.mime,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        })
        .send(file.data);
    }),
  );
  r.patch(
    "/admin/feedback/:id",
    admin,
    wrap(async (req, res) => {
      if (!["pending", "processing", "resolved"].includes(req.body.status))
        fail(400, "處理狀態無效");
      if (
        req.body.note !== undefined &&
        (typeof req.body.note !== "string" || req.body.note.length > 3000)
      )
        fail(400, "備註不得超過3000字元");
      const note = req.body.note?.trim() || "";
      const feedback = await Feedback.findByIdAndUpdate(
        jsonId(req.params.id),
        { $set: { status: req.body.status, note } },
        { returnDocument: "after" },
      );
      if (!feedback) fail(404, "找不到回報");
      res.json({ feedback });
    }),
  );

  r.get(
    "/dashboard",
    wrap(async (req, res) => {
      const courses = await accessibleCourses(req.user);
      const ids = courses.map((c) => String(c._id));
      const own = req.user.role === "student";
      const videoRows = await Video.find({
        $or: [{ course: { $in: ids } }, { courses: { $in: ids } }],
      }).select("_id");
      const [videos, completedVideos, questions, unreadNotifications] =
        await Promise.all([
          Promise.resolve(videoRows.length),
          Progress.countDocuments({
            video: { $in: videoRows.map((v) => String(v._id)) },
            completed: true,
            ...(own ? { user: String(req.user._id) } : {}),
          }),
          Message.countDocuments({
            course: { $in: ids },
            ...(own ? { user: String(req.user._id) } : {}),
          }),
          Notification.countDocuments({
            user: String(req.user._id),
            $or: [{ course: null }, { course: { $in: ids } }],
            read: false,
          }),
        ]);
      const counts = {
        courses: courses.length,
        videos,
        completedVideos,
        questions,
        unreadNotifications,
      };
      if (req.user.role === "admin") {
        counts.users = await User.countDocuments();
        counts.feedback = await Feedback.countDocuments({
          status: { $ne: "resolved" },
        });
      }
      res.json({ role: req.user.role, counts });
    }),
  );
  r.get(
    "/notifications",
    wrap(async (req, res) => {
      const scope = await notificationScope(req.user);
      const notifications = await Notification.find(scope)
        .sort({ createdAt: -1 })
        .limit(100);
      res.json({
        notifications,
        unread: await Notification.countDocuments({
          ...scope,
          read: false,
        }),
      });
    }),
  );
  r.patch(
    "/notifications/:id",
    wrap(async (req, res) => {
      if (typeof req.body.read !== "boolean") fail(400, "read 必須為布林值");
      const notification = await Notification.findOneAndUpdate(
        { ...(await notificationScope(req.user)), _id: jsonId(req.params.id) },
        { $set: { read: req.body.read } },
        { returnDocument: "after" },
      );
      if (!notification) fail(404, "找不到通知");
      res.json({ notification });
    }),
  );
  r.post(
    "/notifications/read-all",
    wrap(async (req, res) => {
      await Notification.updateMany(
        { ...(await notificationScope(req.user)), read: false },
        { $set: { read: true } },
      );
      res.json({ success: true });
    }),
  );
  r.post(
    "/admin/announcements",
    admin,
    wrap(async (req, res) => {
      const title = bounded(req.body.title, "公告", 500);
      const users = await User.find({ active: true }).select("_id");
      if (users.length)
        await Notification.insertMany(
          users.map((u) => ({ user: String(u._id), title })),
        );
      res.status(201).json({ success: true, recipients: users.length });
    }),
  );
  r.get(
    "/admin/users",
    admin,
    wrap(async (req, res) =>
      res.json({
        users: (await User.find().sort({ createdAt: -1 })).map(publicUser),
      }),
    ),
  );
  r.post(
    "/admin/users",
    admin,
    wrap(async (req, res) => {
      const name = bounded(req.body.name, "姓名", 100);
      const email = bounded(req.body.email, "Email", 254).toLowerCase();
      if (
        !/^\S+@\S+\.\S+$/.test(email) ||
        typeof req.body.password !== "string" ||
        req.body.password.length < 8 ||
        req.body.password.length > 128 ||
        !["student", "teacher"].includes(req.body.role)
      )
        fail(400, "Email、至少8字元密碼與學生／教師身分為必填");
      const user = await User.create({
        name,
        email,
        password: await bcrypt.hash(req.body.password, 12),
        role: req.body.role,
      });
      res.status(201).json({ user: publicUser(user) });
    }),
  );
  r.patch(
    "/admin/users/:id",
    admin,
    wrap(async (req, res) => {
      const user = await User.findById(jsonId(req.params.id));
      if (!user) fail(404, "找不到使用者");
      if (
        String(user._id) === String(req.user._id) &&
        (req.body.active === false ||
          (req.body.role && req.body.role !== "admin"))
      )
        fail(400, "不能停用或降權目前的管理員");
      if (req.body.name !== undefined)
        user.name = bounded(req.body.name, "姓名", 100);
      if (req.body.role !== undefined) {
        if (!["student", "teacher", "admin"].includes(req.body.role))
          fail(400, "身分無效");
        user.role = req.body.role;
      }
      if (req.body.active !== undefined) {
        if (typeof req.body.active !== "boolean")
          fail(400, "active 必須為布林值");
        user.active = req.body.active;
      }
      await user.save();
      res.json({ user: publicUser(user) });
    }),
  );
  r.get("/admin/services", admin, (req, res) =>
    res.json({
      services: {
        mongodb: {
          configured: true,
          available: mongoose.connection.readyState === 1,
          detail: mongoose.connection.readyState === 1 ? "已連線" : "未連線",
        },
        ...serviceStatus(),
      },
    }),
  );
}

export const lineWebhook = wrap(async (req, res) => {
  lineAvailable();
  if (!verifyLineSignature(req.body, req.headers["x-line-signature"]))
    fail(401, "LINE 簽章無效");
  let payload;
  try {
    payload = JSON.parse(req.body.toString("utf8"));
  } catch {
    fail(400, "LINE 內容無效");
  }
  if (!Array.isArray(payload.events) || payload.events.length > 100)
    fail(400, "LINE 事件無效");
  for (const event of payload.events) {
    if (
      event.type !== "message" ||
      event.message?.type !== "text" ||
      event.source?.type !== "user" ||
      !event.source.userId ||
      !event.replyToken
    )
      continue;
    const lineId = event.source.userId;
    const text = event.message.text.trim();
    let response;
    try {
      const code = text.match(/^綁定\s+([a-f0-9]{12})$/i)?.[1]?.toLowerCase();
      if (code) {
        const exists = await LineBinding.exists({ lineId });
        if (exists) fail(409, "此 LINE 帳號已綁定，請先解除");
        const binding = await LineBinding.findOneAndUpdate(
          { codeHash: hashCode(code), codeExpires: { $gt: new Date() } },
          { $set: { lineId }, $unset: { codeHash: 1, codeExpires: 1 } },
          { returnDocument: "after" },
        );
        if (!binding) fail(400, "綁定碼無效或已過期");
        response =
          "綁定成功。輸入「課程列表」查看可用課程，再輸入「課程 課程編號」切換。";
      } else {
        const binding = await LineBinding.findOne({ lineId });
        if (!binding) fail(403, "請先從 FocusFlow 個人設定取得綁定碼");
        const user = await User.findById(binding.user);
        if (!user?.active) fail(403, "帳號已停用");
        if (text === "解除綁定") {
          await LineBinding.deleteOne({ _id: binding._id });
          response = "已解除綁定";
        } else if (text === "課程列表") {
          const courses = await accessibleCourses(user);
          response = courses.length
            ? courses.map((c) => c.title + "：" + c._id).join("\n")
            : "目前沒有可存取課程";
        } else if (text.startsWith("課程 ")) {
          const course = await courseAccess(user, jsonId(text.slice(3).trim()));
          binding.course = String(course._id);
          await binding.save();
          response = "已切換至 " + course.title;
        } else {
          if (!binding.course) fail(400, "請先輸入「課程列表」並選擇課程");
          await courseAccess(user, binding.course);
          const { askQuestion } = await import("./learning.js");
          const result = await askQuestion({
            user,
            courseId: binding.course,
            question: text,
            requestId:
              "line-" + String(event.webhookEventId || event.message.id),
            mode:
              process.env.LINE_ANSWER_MODE === "extractive"
                ? "extractive"
                : "gemini",
          });
          const message = result.message;
          response =
            (message.mode === "extractive"
              ? "【課程片段檢索，未使用生成式 AI】\n"
              : "") + message.answer;
          if (message.citations?.length)
            response +=
              "\n來源：" +
              message.citations
                .map(
                  (c, i) =>
                    `[${i + 1}] ${c.title || "課程影片"} ${c.start}–${c.end} 秒`,
                )
                .join("；");
        }
      }
    } catch (error) {
      response = error.status ? error.message : "服務暫時無法使用，請稍後重試";
    }
    await replyLine(event.replyToken, response);
  }
  res.json({ success: true });
});
