import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
let db, server, base, student;
before(async () => {
  db = await MongoMemoryServer.create({
    binary: {
      version: "7.0.24",
      downloadDir: new URL("../../.local/mongodb", import.meta.url).pathname,
    },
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
test("five parallel wrong logins lock account atomically", async () => {
  await User.create({
    name: "鎖定測試",
    email: "lock@test.local",
    password: await bcrypt.hash("Password123!", 4),
    role: "student",
  });
  await Promise.all(
    Array.from({ length: 5 }, () =>
      req("/auth/login", {
        email: "lock@test.local",
        password: "incorrect",
        role: "student",
      }),
    ),
  );
  assert.equal(
    (
      await req("/auth/login", {
        email: "lock@test.local",
        password: "Password123!",
        role: "student",
      })
    ).status,
    429,
  );
});
test("old login failures expire after fifteen minutes", async () => {
  await User.create({
    name: "視窗測試",
    email: "window@test.local",
    password: await bcrypt.hash("Password123!", 4),
    role: "student",
    failures: 4,
    failureWindowStart: new Date(Date.now() - 900001),
  });
  await req("/auth/login", {
    email: "window@test.local",
    password: "incorrect",
    role: "student",
  });
  assert.equal(
    (
      await req("/auth/login", {
        email: "window@test.local",
        password: "Password123!",
        role: "student",
      })
    ).status,
    200,
  );
});
test("CSV import reports invalid rows and revocation prevents unauthorized reuse", async () => {
  const r = await req(
    `/courses/${course}/enrollments/import`,
    { csv: "姓名,Email,學號\n新同學,new@test.local,11460001\n壞資料,bad,1146" },
    teacher,
  );
  assert.equal(r.status, 200);
  assert.equal(r.created, 1);
  assert.equal(r.skipped.length, 1);
  const login = await req("/auth/login", {
    email: "new@test.local",
    password: "11460001",
    role: "student",
  });
  assert.equal(login.status, 200);
  assert.equal(
    (await req("/courses/" + course, null, login.token)).status,
    200,
  );
});
test("invalid course id is a 400 client error", async () => {
  assert.equal((await req("/courses/not-an-id", null, student)).status, 400);
});
test("demo fixtures are repeatable and never overwrite user work", async () => {
  const { seedDemo } = await import("../src/seed.js");
  await seedDemo();
  let u = await User.findOne({ email: "student@focusflow.local" });
  assert.ok(u);
  const count = await User.countDocuments();
  u.name = "保留姓名";
  await u.save();
  await seedDemo();
  assert.equal(await User.countDocuments(), count);
  assert.equal((await User.findById(u._id)).name, "保留姓名");
  assert.equal(
    (
      await req("/auth/login", {
        email: "student@focusflow.local",
        password: "Student123!",
        role: "student",
      })
    ).status,
    200,
  );
});
test("teacher can mount own video to another course and detach without deleting source", async () => {
  const { Video } = await import("../src/models.js");
  const other = (
    await req("/courses", { title: "另一課程", status: "published" }, teacher)
  ).course;
  const me = (await req("/auth/me", null, teacher)).user;
  const video = await Video.create({
    course,
    title: "來源影片",
    status: "completed",
  });
  assert.equal(
    (await req(`/courses/${other._id}/videos/${video._id}/mount`, {}, teacher))
      .status,
    200,
  );
  assert.equal(
    (await req("/courses/" + other._id, null, teacher)).videos.length,
    1,
  );
  await req(
    `/courses/${other._id}/videos/${video._id}/mount`,
    {},
    teacher,
    "DELETE",
  );
  assert.equal(
    (await req("/courses/" + other._id, null, teacher)).videos.length,
    0,
  );
  assert.ok(await Video.findById(video._id));
  assert.equal(
    (await req("/courses/" + other._id, {}, teacher, "DELETE")).status,
    200,
  );
});
test("mount rejects duplicate YouTube identities already in target course", async () => {
  const { Video } = await import("../src/models.js");
  const target = (await req("/courses", { title: "重複檢查" }, teacher)).course;
  const first = await Video.create({
    course: target._id,
    youtubeId: "abc123abc12",
    title: "A",
  });
  const second = await Video.create({
    course,
    youtubeId: "abc123abc12",
    title: "B",
  });
  assert.equal(
    (
      await req(
        `/courses/${target._id}/videos/${second._id}/mount`,
        {},
        teacher,
      )
    ).status,
    409,
  );
});
test("course deletion clears extension history and LINE selected scope", async () => {
  const { LineBinding, Script } = await import("../src/extension-models.js");
  const { Conversation, Faq } = await import("../src/learning-models.js");
  const target = (await req("/courses", { title: "刪除測試" }, teacher)).course;
  const id = String(target._id);
  await Script.create({ course: id, topic: "測試" });
  await Conversation.create({ course: id, user: "test" });
  await Faq.create({ course: id, key: "test", revision: "x" });
  await LineBinding.create({ user: "test", course: id });
  assert.equal(
    (await req("/courses/" + id, {}, teacher, "DELETE")).status,
    200,
  );
  assert.equal(await Script.countDocuments({ course: id }), 0);
  assert.equal(await Conversation.countDocuments({ course: id }), 0);
  assert.equal(await Faq.countDocuments({ course: id }), 0);
  assert.equal((await LineBinding.findOne({ user: "test" })).course, null);
});
test("incorrect login reports remaining attempts before lockout", async () => {
  const r = await req("/auth/login", {
    email: "student@test.local",
    password: "incorrect",
    role: "student",
  });
  assert.equal(r.status, 401);
  assert.match(r.error, /剩餘.*次/);
});
test("only course manager may clear the course FAQ cache", async () => {
  const { Faq } = await import("../src/learning-models.js");
  await Faq.create({
    course,
    key: "manual-clear",
    revision: "test",
    answer: "answer",
  });
  assert.equal(
    (await req(`/courses/${course}/faq/clear`, {}, student)).status,
    403,
  );
  assert.equal(
    (await req(`/courses/${course}/faq/clear`, {}, teacher)).status,
    200,
  );
  assert.equal(await Faq.countDocuments({ course }), 0);
});
