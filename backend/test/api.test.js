import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
let db, server, base, student;
before(async () => {
  db = await MongoMemoryServer.create({
    binary: { version: "7.0.24", downloadDir: new URL("../../.local/mongodb", import.meta.url).pathname },
    instance: { dbName: "focusflow_test" },
  });
  await mongoose.connect(db.getUri());
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await server?.close();
  await mongoose.disconnect();
  await db?.stop();
});
export async function req(path, body, token, method = body ? "POST" : "GET") {
  let r = await fetch(base + "/api/v1" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, ...(await r.json()) };
}
test("student registration restores identity; role cannot be self-elevated", async () => {
  let r = await req("/auth/register", {
    name: "示範學生",
    email: "student@test.local",
    password: "Student123!",
    role: "admin",
  });
  assert.equal(r.status, 201);
  student = r.token;
  assert.equal(r.user.role, "student");
  assert.equal(
    (await req("/auth/me", null, student)).user.email,
    "student@test.local",
  );
  assert.equal(
    (
      await req("/auth/login", {
        email: "student@test.local",
        password: "Student123!",
        role: "teacher",
      })
    ).status,
    401,
  );
});
import { User } from "../src/models.js";
import bcrypt from "bcryptjs";
let teacher, course;
test("only assigned students can access published courses and revocation is immediate", async () => {
  await User.create({
    name: "教師",
    email: "teacher@test.local",
    password: await bcrypt.hash("Teacher123!", 4),
    role: "teacher",
  });
  teacher = (
    await req("/auth/login", {
      email: "teacher@test.local",
      password: "Teacher123!",
      role: "teacher",
    })
  ).token;
  let r = await req(
    "/courses",
    { title: "資料庫設計", description: "資料正規化", status: "draft" },
    teacher,
  );
  assert.equal(r.status, 201);
  course = r.course._id;
  assert.equal((await req("/courses/" + course, null, student)).status, 403);
  let me = await req("/auth/me", null, student);
  await req(
    `/courses/${course}/enrollments`,
    { email: me.user.email },
    teacher,
  );
  assert.equal((await req("/courses/" + course, null, student)).status, 403);
  await req("/courses/" + course, { status: "published" }, teacher, "PATCH");
  assert.equal((await req("/courses/" + course, null, student)).status, 200);
  await req(
    `/courses/${course}/enrollments/${me.user.id}`,
    {},
    teacher,
    "DELETE",
  );
  assert.equal((await req("/courses/" + course, null, student)).status, 403);
});
test('five parallel wrong logins lock account atomically',async()=>{await User.create({name:'鎖定測試',email:'lock@test.local',password:await bcrypt.hash('Password123!',4),role:'student'});await Promise.all(Array.from({length:5},()=>req('/auth/login',{email:'lock@test.local',password:'incorrect',role:'student'})));assert.equal((await req('/auth/login',{email:'lock@test.local',password:'Password123!',role:'student'})).status,429);});
test('old login failures expire after fifteen minutes',async()=>{await User.create({name:'視窗測試',email:'window@test.local',password:await bcrypt.hash('Password123!',4),role:'student',failures:4,failureWindowStart:new Date(Date.now()-900001)});await req('/auth/login',{email:'window@test.local',password:'incorrect',role:'student'});assert.equal((await req('/auth/login',{email:'window@test.local',password:'Password123!',role:'student'})).status,200);});
