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
        videos: await Video.find({ course: String(course._id) }).select(
          "-path",
        ),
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
  r.delete(
    "/courses/:id/enrollments/:user",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, req.params.id);
      await Enrollment.updateOne(
        { course: req.params.id, user: req.params.user },
        { $set: { active: false } },
      );
      res.json({ success: true });
    }),
  );
}
