import { LineBinding, Script, Short, ShortMedia } from "./extension-models.js";
import { Conversation, Faq, Batch } from "./learning-models.js";
import { VideoReference, claimVideo } from "./video-references.js";
import { parse } from "csv-parse/sync";
import bcrypt from "bcryptjs";
import {
  Course,
  Enrollment,
  User,
  Video,
  Segment,
  Message,
  Progress,
} from "./models.js";
import { auth, staff, wrap, fail, publicUser } from "./auth.js";
import { canAccessCourse } from "./policy.js";
export async function courseAccess(user, id) {
  if (!/^[a-f0-9]{24}$/i.test(String(id))) fail(400, "課程識別碼格式錯誤");
  const course = await Course.findById(id);
  if (!course) fail(404, "找不到課程");
  const enrolled = await Enrollment.exists({
    course: id,
    user: String(user._id),
    active: true,
  });
  if (
    !canAccessCourse(
      { id: String(user._id), role: user.role },
      course,
      !!enrolled,
    )
  )
    fail(403, "沒有此課程的存取權限");
  return course;
}
export function courseRoutes(r) {
  r.use(auth);
  r.get(
    "/courses",
    wrap(async (req, res) => {
      let query =
        req.user.role === "admin"
          ? {}
          : req.user.role === "teacher"
            ? { teacher: String(req.user._id) }
            : {
                _id: {
                  $in: (
                    await Enrollment.find({
                      user: String(req.user._id),
                      active: true,
                    })
                  ).map((x) => x.course),
                },
                status: "published",
              };
      res.json({ courses: await Course.find(query).sort({ createdAt: -1 }) });
    }),
  );
  r.post(
    "/courses/:id/faq/clear",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      await Faq.deleteMany({ course: req.params.id });
      res.json({ success: true });
    }),
  );
  r.post(
    "/courses",
    staff,
    wrap(async (req, res) => {
      if (typeof req.body.title !== "string" || !req.body.title.trim())
        fail(400, "請填課程名稱");
      const course = await Course.create({
        title: req.body.title.trim(),
        description: req.body.description || "",
        status: req.body.status || "draft",
        teacher: String(req.user._id),
      });
      res.status(201).json({ course });
    }),
  );
  r.get(
    "/courses/:id",
    wrap(async (req, res) => {
      const course = await courseAccess(req.user, req.params.id);
      res.json({
        course,
        videos: await Video.find({
          $or: [
            { course: String(course._id) },
            { courses: String(course._id) },
          ],
        }).select("-path"),
        progress: await Progress.find({
          course: String(course._id),
          user: String(req.user._id),
        }),
      });
    }),
  );
  r.patch(
    "/courses/:id",
    staff,
    wrap(async (req, res) => {
      const c = await courseAccess(req.user, req.params.id);
      for (const k of ["title", "description", "status"])
        if (req.body[k] !== undefined) c[k] = req.body[k];
      await c.save();
      res.json({ course: c });
    }),
  );
  r.get(
    "/courses/:id/enrollments",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      const list = await Enrollment.find({ course: req.params.id });
      const users = await User.find({ _id: { $in: list.map((x) => x.user) } });
      res.json({
        students: list.map((e) => ({
          id: e.user,
          active: e.active,
          ...publicUser(users.find((u) => String(u._id) === e.user)),
        })),
      });
    }),
  );
  r.post(
    "/courses/:id/enrollments",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      const u = await User.findOne({
        email: String(req.body.email || "").toLowerCase(),
        role: "student",
        active: true,
      });
      if (!u) fail(404, "找不到此 Email 的學生");
      await Enrollment.findOneAndUpdate(
        { course: req.params.id, user: String(u._id) },
        { $set: { active: true } },
        { upsert: true },
      );
      res.json({ success: true });
    }),
  );
  r.post(
    "/courses/:id/enrollments/import",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      if (typeof req.body.csv !== "string") fail(400, "請提供 UTF-8 CSV 文字");
      let rows;
      try {
        rows = parse(req.body.csv, {
          columns: true,
          bom: true,
          skip_empty_lines: true,
          trim: true,
        });
      } catch {
        fail(400, "CSV 格式錯誤");
      }
      if (rows.length > 200) fail(400, "單次最多 200 筆");
      const result = { created: 0, added: 0, skipped: [] };
      for (const [i, row] of rows.entries()) {
        const name = row["姓名"] || row.name,
          email = String(row.Email || row.email || "").toLowerCase(),
          number = row["學號"] || row.studentId;
        if (!name || !/^\S+@\S+\.\S+$/.test(email) || !number) {
          result.skipped.push({
            row: i + 2,
            reason: "缺少姓名、有效 Email 或學號",
          });
          continue;
        }
        let u = await User.findOne({ email });
        if (u && (!u.active || u.role !== "student")) {
          result.skipped.push({ row: i + 2, reason: "帳號非啟用學生" });
          continue;
        }
        if (!u) {
          u = await User.create({
            name,
            email,
            password: await bcrypt.hash(String(number), 12),
            role: "student",
          });
          result.created++;
        }
        await Enrollment.updateOne(
          { course: req.params.id, user: String(u._id) },
          { $set: { active: true } },
          { upsert: true },
        );
        result.added++;
      }
      res.json(result);
    }),
  );
  r.post(
    "/courses/:id/videos/:video/mount",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      const video = await Video.findById(req.params.video);
      if (!video) fail(404, "找不到影片");
      await courseAccess(req.user, video.course);
      await claimVideo(req.params.id, video.youtubeId, String(video._id));
      await Video.updateOne(
        { _id: video._id },
        { $addToSet: { courses: req.params.id } },
      );
      res.json({ success: true });
    }),
  );
  r.delete(
    "/courses/:id/videos/:video/mount",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      await Video.updateOne(
        { _id: req.params.video },
        { $pull: { courses: req.params.id } },
      );
      await VideoReference.deleteOne({
        course: req.params.id,
        video: req.params.video,
      });
      res.json({ success: true });
    }),
  );
  r.delete(
    "/courses/:id",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      const videos = await Video.find({ course: req.params.id });
      // Shared source media survives until no remaining course owns a reference.
      for (const v of videos) {
        const rest = (v.courses || []).filter((x) => x !== req.params.id);
        if (rest.length) {
          v.course = rest[0];
          v.courses = rest.slice(1);
          await v.save();
        } else {
          await Segment.deleteMany({ video: String(v._id) });
          await Video.deleteOne({ _id: v._id });
        }
      }
      await Video.updateMany(
        { courses: req.params.id },
        { $pull: { courses: req.params.id } },
      );
      await Promise.all([
        Script.deleteMany({ course: req.params.id }),
        Short.deleteMany({ course: req.params.id }),
        ShortMedia.deleteMany({ course: req.params.id }),
        Conversation.deleteMany({ course: req.params.id }),
        Faq.deleteMany({ course: req.params.id }),
        Batch.deleteMany({ course: req.params.id }),
        VideoReference.deleteMany({ course: req.params.id }),
        LineBinding.updateMany(
          { course: req.params.id },
          { $set: { course: null } },
        ),
      ]);
      await Promise.all([
        Enrollment.deleteMany({ course: req.params.id }),
        Message.deleteMany({ course: req.params.id }),
        Progress.deleteMany({ course: req.params.id }),
        Course.deleteOne({ _id: req.params.id }),
      ]);
      res.json({ success: true });
    }),
  );
  r.delete(
    "/courses/:id/enrollments/:user",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      await Enrollment.updateOne(
        { course: req.params.id, user: req.params.user },
        { $set: { active: false } },
      );
      await LineBinding.updateOne(
        { user: req.params.user, course: req.params.id },
        { $set: { course: null } },
      );
      res.json({ success: true });
    }),
  );
}
