// Creates local demo users (teacher/student) and one published course in the local demo database.
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User } from "../../backend/src/models.js";
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB_NAME });
for (const [name, email, role] of [["林老師", "teacher@focusflow.local", "teacher"], ["陳同學", "student@focusflow.local", "student"]])
  await User.updateOne({ email }, { $setOnInsert: { name, role, active: true, password: await bcrypt.hash("Demo-only-123", 10) } }, { upsert: true });
await mongoose.disconnect();
const api = async (path, body, tok, method) => {
  const r = await fetch("http://localhost:4000/api/v1" + path, { method: method || (body ? "POST" : "GET"), headers: { "content-type": "application/json", ...(tok ? { authorization: "Bearer " + tok } : {}) }, body: body && JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw Error(path + " " + JSON.stringify(j)); return j;
};
const t = (await api("/auth/login", { email: "teacher@focusflow.local", password: "Demo-only-123", role: "teacher" })).token;
const { course } = await api("/courses", { title: "資料庫系統概觀", description: "認識資料庫與資料庫管理系統的基本觀念（FocusFlow 自製示範教材）。", status: "draft" }, t);
await api(`/courses/${course._id}/enrollments`, { email: "student@focusflow.local" }, t);
await api(`/courses/${course._id}`, { status: "published" }, t, "PATCH");
console.log(course._id);
