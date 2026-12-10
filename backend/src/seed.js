import {
  User,
  Course,
  Enrollment,
  Video,
  Segment,
  Notification,
} from "./models.js";
import bcrypt from "bcryptjs";
import path from "node:path";
const ids = {
  teacher: "650000000000000000000001",
  student: "650000000000000000000002",
  admin: "650000000000000000000003",
  course: "650000000000000000000010",
  video: "650000000000000000000020",
};
export async function seedDemo() {
  if (process.env.NODE_ENV === "production")
    throw Error("Demo seed prohibited in production");
  for (const [role, name, password] of [
    ["teacher", "林老師", "Teacher123!"],
    ["student", "陳同學", "Student123!"],
    ["admin", "示範管理員", "Admin123!"],
  ]) {
    await User.updateOne(
      { email: role + "@focusflow.local" },
      {
        $setOnInsert: {
          _id: ids[role],
          name,
          role,
          password: await bcrypt.hash(password, 12),
          active: true,
        },
      },
      { upsert: true },
    );
  }
  await Course.updateOne(
    { _id: ids.course },
    {
      $setOnInsert: {
        title: "資料庫設計與應用",
        description: "從資料冗餘到正規化，建立可靠、清楚的資料設計觀念。",
        teacher: ids.teacher,
        status: "published",
      },
    },
    { upsert: true },
  );
  await Enrollment.updateOne(
    { course: ids.course, user: ids.student },
    { $setOnInsert: { active: true } },
    { upsert: true },
  );
  const v = await Video.findById(ids.video);
  if (!v) {
    await Video.create({
      _id: ids.video,
      course: ids.course,
      title: "01｜理解資料正規化",
      status: "completed",
      duration: 45,
      path: path.resolve("backend/uploads/demo-normalization.mp4"),
      transcriptSource: "manual-demo",
    });
    await Segment.insertMany(
      [
        {
          start: 0,
          end: 12,
          text: "資料庫設計的目標是讓資料結構清楚、容易維護。資料正規化是整理資料表結構的過程。",
        },
        {
          start: 12,
          end: 27,
          text: "資料正規化是透過拆分資料表來降低資料冗餘，避免新增、修改與刪除異常。例如學生資料與修課紀錄應分開儲存，以主鍵和外鍵建立關聯。",
        },
        {
          start: 27,
          end: 45,
          text: "第一正規化要求每個欄位只保存一個值。第二正規化移除部分相依，第三正規化移除遞移相依。資料正規化能提升一致性，但仍需依查詢需求衡量效能。",
        },
      ].map((x) => ({ ...x, course: ids.course, video: ids.video })),
    );
  }
  await Notification.updateOne(
    { user: ids.student, title: "歡迎來到 FocusFlow：示範課程已準備好" },
    { $setOnInsert: { read: false } },
    { upsert: true },
  );
}
