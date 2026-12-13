import crypto from "node:crypto";
import { learningRoutes } from "../src/learning.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { auth, token } from "../src/auth.js";
import { User, Course, Enrollment, Notification } from "../src/models.js";
import { extensionRoutes, lineWebhook } from "../src/extensions.js";
let db, server, base, admin, student, other, teacher;
before(async () => {
  db = await MongoMemoryServer.create({
    binary: {
      version: "7.0.24",
      downloadDir: new URL("../../.local/mongodb", import.meta.url).pathname,
    },
    instance: { dbName: "extensions_test" },
  });
  await mongoose.connect(db.getUri());
  let app = express();
  app.post(
    "/line/webhook",
    express.raw({ type: "application/json" }),
    lineWebhook,
  );
  app.use(express.json());
  app.use(auth);
  extensionRoutes(app);
  learningRoutes(app);
  app.use((e, req, res, next) =>
    res.status(e.status || 500).json({ error: e.message }),
  );
  server = app.listen(0);
  base = "http://127.0.0.1:" + server.address().port;
  [admin, student, other, teacher] = await User.create([
    { name: "Admin", email: "a@test.local", role: "admin" },
    { name: "Student", email: "s@test.local", role: "student" },
    { name: "Other", email: "o@test.local", role: "student" },
    { name: "Teacher", email: "t@test.local", role: "teacher" },
  ]);
});
after(async () => {
  await server?.close();
  await mongoose.disconnect();
  await db?.stop();
});
async function api(path, user = student, body, method = body ? "POST" : "GET") {
  let response = await fetch(base + path, {
    method,
    headers: {
      Authorization: "Bearer " + token(user),
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, ...(await response.json()) };
}
test("announcements and notification reads enforce recipient and admin boundaries", async () => {
  assert.equal(
    (await api("/admin/announcements", student, { title: "x" })).status,
    403,
  );
  assert.equal(
    (await api("/admin/announcements", admin, { title: "系統公告" })).status,
    201,
  );
  let list = await api("/notifications");
  assert.equal(list.unread, 1);
  assert.equal(
    (
      await api(
        "/notifications/" + list.notifications[0]._id,
        other,
        { read: true },
        "PATCH",
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await api(
        "/notifications/" + list.notifications[0]._id,
        student,
        { read: true },
        "PATCH",
      )
    ).status,
    200,
  );
  assert.equal((await api("/notifications")).unread, 0);
  assert.equal((await api("/admin/users", student)).status, 403);
  let users = await api("/admin/users", admin);
  assert.equal(users.users.length, 4);
  assert.deepEqual(Object.keys(users.users[0]).sort(), [
    "active",
    "email",
    "id",
    "name",
    "role",
  ]);
});
test("feedback scopes records, validates classifications and private profile email needs password", async () => {
  assert.equal(
    (
      await api("/feedback", student, {
        category: "bug",
        severity: "high",
        description: "播放失敗",
      })
    ).status,
    201,
  );
  assert.equal(
    (
      await api("/feedback", student, {
        category: "invalid",
        severity: "high",
        description: "x",
      })
    ).status,
    400,
  );
  assert.equal((await api("/feedback", other)).feedback.length, 0);
  const feedback = (await api("/feedback", admin)).feedback;
  assert.equal(feedback.length, 1);
  assert.equal(
    (
      await api(
        "/admin/feedback/" + feedback[0]._id,
        teacher,
        { status: "resolved" },
        "PATCH",
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await api(
        "/admin/feedback/" + feedback[0]._id,
        admin,
        { status: "resolved", note: "已修正" },
        "PATCH",
      )
    ).feedback.status,
    "resolved",
  );
  assert.equal(
    (
      await api(
        "/profile/email",
        student,
        { email: "changed@test.local", currentPassword: "wrong" },
        "PATCH",
      )
    ).status,
    400,
  );
});
test("scripts require course ownership and real provider; short publication requires state, current version and playable public video", async () => {
  const course = await Course.create({
    title: "課程",
    teacher: String(teacher._id),
    status: "published",
  });
  const path = "/courses/" + course._id + "/scripts";
  assert.equal((await api(path, student, { topic: "正規化" })).status, 403);
  assert.equal((await api(path, teacher, { topic: "正規化" })).status, 422);
  await (
    await import("../src/models.js")
  ).Segment.create({
    course: String(course._id),
    video: "v1",
    start: 0,
    end: 20,
    text: "正規化減少冗餘",
  });
  assert.equal((await api(path, teacher, { topic: "正規化" })).status, 503);
  const originalFetch = global.fetch;
  process.env.GEMINI_API_KEY = "contract-only";
  process.env.YOUTUBE_API_KEY = "contract-only";
  global.fetch = async (url, options) =>
    String(url).startsWith("https://generativelanguage.googleapis.com")
      ? new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: "旁白：正規化減少冗餘。來源 0–20 秒" }],
                },
              },
            ],
          }),
          { status: 200 },
        )
      : String(url).startsWith("https://www.googleapis.com/youtube/")
        ? new Response(
            JSON.stringify({
              items: [
                {
                  status: {
                    privacyStatus: "public",
                    uploadStatus: "processed",
                    embeddable: true,
                  },
                  contentDetails: {},
                },
              ],
            }),
            { status: 200 },
          )
        : originalFetch(url, options);
  try {
    let made = await api(path, teacher, { topic: "正規化" });
    assert.equal(made.status, 201);
    assert.equal(made.script.evidence[0].text, "正規化減少冗餘");
    const sid = made.script._id;
    assert.equal(
      (
        await api(
          "/scripts/" + sid,
          other,
          { status: "approved", version: 1 },
          "PATCH",
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await api(
          "/scripts/" + sid,
          teacher,
          { status: "approved", version: 1 },
          "PATCH",
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await api(
          "/scripts/" + sid,
          teacher,
          { status: "approved", version: 1 },
          "PATCH",
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await api("/scripts/" + sid + "/shorts", teacher, {
          title: "短片",
          youtubeUrl: "https://evil.invalid/watch?v=abcdefghijk",
        })
      ).status,
      400,
    );
    const submitted = await api("/scripts/" + sid + "/shorts", teacher, {
      title: "短片",
      youtubeUrl: "https://youtu.be/abcdefghijk",
      externalProductionConfirmed: true,
      rightsConfirmed: true,
      disclosureConfirmed: true,
    });
    assert.equal(submitted.status, 201);
    const short = submitted.short._id;
    assert.equal(
      (
        await api(
          "/shorts/" + short,
          teacher,
          { status: "published", version: 1 },
          "PATCH",
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await api(
          "/shorts/" + short,
          teacher,
          { status: "approved", version: 1 },
          "PATCH",
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await api(
          "/shorts/" + short,
          teacher,
          { status: "published", version: 2 },
          "PATCH",
        )
      ).status,
      200,
    );
    assert.equal((await api("/shorts", student)).shorts.length, 0);
    await Enrollment.create({
      user: String(student._id),
      course: String(course._id),
      active: true,
    });
    assert.equal((await api("/shorts", student)).shorts.length, 1);
    await Enrollment.updateOne(
      { user: String(student._id), course: String(course._id) },
      { $set: { active: false } },
    );
    assert.equal((await api("/shorts", student)).shorts.length, 0);
  } finally {
    global.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
  }
});
test("LINE binding codes are unavailable without credentials, one-time and never reveal channel identity", async () => {
  assert.equal((await api("/integrations/line/code", student, {})).status, 503);
  process.env.LINE_CHANNEL_SECRET = "signature-contract";
  process.env.LINE_CHANNEL_ACCESS_TOKEN = "token-contract";
  try {
    const binding = await api("/integrations/line/code", student, {});
    assert.equal(binding.status, 201);
    assert.match(binding.code, /^[a-f0-9]{12}$/);
    const state = await api("/integrations/line", student);
    assert.equal(state.bound, false);
    assert.equal(state.lineId, undefined);
    assert.equal(
      (await api("/integrations/line", student, {}, "DELETE")).status,
      200,
    );
  } finally {
    delete process.env.LINE_CHANNEL_SECRET;
    delete process.env.LINE_CHANNEL_ACCESS_TOKEN;
  }
});
test("signed LINE questions consume the same quota as web and revocation removes access", async () => {
  process.env.LINE_CHANNEL_SECRET = "signature-contract";
  process.env.LINE_CHANNEL_ACCESS_TOKEN = "token-contract";
  process.env.LINE_ANSWER_MODE = "extractive";
  process.env.PUBLIC_BASE_URL = "https://focusflow.example.test";
  const originalFetch = global.fetch;
  const replies = [];
  global.fetch = async (url, options) =>
    String(url) === "https://api.line.me/v2/bot/message/reply"
      ? (replies.push(JSON.parse(options.body)),
        new Response("{}", { status: 200 }))
      : originalFetch(url, options);
  const webhook = async (text, id, lineId = "line-contract", valid = true) => {
    const body = JSON.stringify({
      events: [
        {
          type: "message",
          source: { type: "user", userId: lineId },
          message: { type: "text", text, id },
          replyToken: "reply-" + id,
          webhookEventId: id,
        },
      ],
    });
    const signature = crypto
      .createHmac("sha256", process.env.LINE_CHANNEL_SECRET)
      .update(body)
      .digest("base64");
    return fetch(base + "/line/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-line-signature": valid ? signature : "bad",
      },
      body,
    });
  };
  try {
    const binding = await api("/integrations/line/code", student, {});
    assert.equal(
      (await webhook("綁定 " + binding.code, "bad", "line-contract", false))
        .status,
      401,
    );
    assert.equal(replies.length, 0);
    assert.equal((await webhook("綁定 " + binding.code, "bind")).status, 200);
    assert.match(replies.at(-1).messages[0].text, /綁定成功/);
    await webhook("綁定 " + binding.code, "reuse", "other-line");
    assert.match(replies.at(-1).messages[0].text, /無效|過期/);
    const course = await Course.create({
      title: "LINE 課程",
      teacher: String(teacher._id),
      status: "published",
    });
    const { Video, Segment } = await import("../src/models.js");
    const video = await Video.create({
      course: String(course._id),
      title: "資料正規化",
      status: "completed",
      duration: 60,
    });
    await Segment.create({
      course: String(course._id),
      video: String(video._id),
      start: 0,
      end: 20,
      text: "正規化減少冗餘",
    });
    await Enrollment.create({
      course: String(course._id),
      user: String(student._id),
      active: true,
    });
    await webhook("課程 " + course._id, "select");
    for (let i = 0; i < 5; i++) await webhook("正規化", "q" + i);
    assert.match(replies.at(-1).messages[0].text, /正規化減少冗餘/);
    assert.ok(replies.at(-1).messages[0].text.includes(`https://focusflow.example.test/?video=${video._id}&t=0#course/${course._id}`), 'LINE source links open the authorized course and timestamp');
    assert.equal(
      (
        await api("/courses/" + course._id + "/questions", student, {
          question: "正規化",
          requestId: "web-after-line",
          mode: "extractive",
        })
      ).status,
      429,
    );
    await Enrollment.updateOne(
      { course: String(course._id), user: String(student._id) },
      { $set: { active: false } },
    );
    await webhook("正規化", "revoked");
    assert.match(replies.at(-1).messages[0].text, /存取權限/);
  } finally {
    global.fetch = originalFetch;
    delete process.env.LINE_CHANNEL_SECRET;
    delete process.env.LINE_CHANNEL_ACCESS_TOKEN;
    delete process.env.LINE_ANSWER_MODE;
    delete process.env.PUBLIC_BASE_URL;
  }
});
test("YouTube upload adapter validates OAuth, private files and actual provider acknowledgements", async () => {
  const { uploadYouTube, setYouTubePrivacy } =
    await import("../src/providers.js");
  await assert.rejects(
    () => uploadYouTube({ filePath: "/invalid", title: "測試" }),
    /尚未設定/,
  );
  const fs = await import("node:fs/promises");
  const directory = await fs.mkdtemp("/tmp/focusflow-upload-contract-");
  const filePath = directory + "/test.mp4";
  await fs.writeFile(filePath, Buffer.from("video-fixture"));
  Object.assign(process.env, {
    UPLOAD_DIR: directory,
    YOUTUBE_CLIENT_ID: "client-contract",
    YOUTUBE_CLIENT_SECRET: "secret-contract",
    YOUTUBE_REFRESH_TOKEN: "refresh-contract",
  });
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url) === "https://oauth2.googleapis.com/token")
      return new Response(JSON.stringify({ access_token: "contract-token" }), {
        status: 200,
      });
    if (
      options.method === "POST" &&
      String(url).startsWith(
        "https://www.googleapis.com/upload/youtube/v3/videos?",
      )
    )
      return new Response(null, {
        status: 200,
        headers: {
          location:
            "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=contract",
        },
      });
    if (options.method === "PUT" && String(url).includes("upload_id=")) {
      let chunks = [];
      for await (const chunk of options.body) chunks.push(chunk);
      assert.equal(Buffer.concat(chunks).toString(), "video-fixture");
      return new Response(JSON.stringify({ id: "abcdefghijk" }), {
        status: 200,
      });
    }
    if (options.method === "PUT")
      return new Response(
        JSON.stringify({
          id: "abcdefghijk",
          status: { privacyStatus: "private" },
        }),
        { status: 200 },
      );
    throw Error("unexpected external request");
  };
  try {
    assert.deepEqual(await uploadYouTube({ filePath, title: "測試" }), {
      youtubeId: "abcdefghijk",
    });
    assert.match(calls[0].options.body, /grant_type=refresh_token/);
    assert.equal(
      calls[1].options.headers.Authorization,
      "Bearer contract-token",
    );
    assert.deepEqual(
      await setYouTubePrivacy({
        youtubeId: "abcdefghijk",
        privacyStatus: "private",
      }),
      { youtubeId: "abcdefghijk", privacyStatus: "private" },
    );
    await assert.rejects(
      () => uploadYouTube({ filePath: "/etc/passwd", title: "無效" }),
      /上傳目錄/,
    );
  } finally {
    global.fetch = originalFetch;
    for (const key of [
      "UPLOAD_DIR",
      "YOUTUBE_CLIENT_ID",
      "YOUTUBE_CLIENT_SECRET",
      "YOUTUBE_REFRESH_TOKEN",
    ])
      delete process.env[key];
    await fs.rm(directory, { recursive: true, force: true });
  }
});
test("avatar rejects images exceeding the manual one MiB limit", async () => {
  const body = new FormData();
  const buffer = Buffer.alloc(1024 * 1024 + 1);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(buffer);
  body.append(
    "avatar",
    new Blob([buffer], { type: "image/png" }),
    "too-big.png",
  );
  const response = await fetch(base + "/profile/avatar", {
    method: "PUT",
    headers: { Authorization: "Bearer " + token(student) },
    body,
  });
  assert.equal(response.status, 413);
});
test("course notifications disappear immediately when enrollment is revoked", async () => {
  const course = await Course.create({
    title: "私有通知",
    teacher: String(teacher._id),
    status: "published",
  });
  await Enrollment.create({
    course: String(course._id),
    user: String(student._id),
    active: true,
  });
  const n = await Notification.create({
    user: String(student._id),
    course: String(course._id),
    title: "私有課程內容",
  });
  assert.ok(
    (await api("/notifications")).notifications.some(
      (x) => x._id === String(n._id),
    ),
  );
  await Enrollment.updateOne(
    { course: String(course._id), user: String(student._id) },
    { $set: { active: false } },
  );
  assert.equal(
    (await api("/notifications")).notifications.some(
      (x) => x._id === String(n._id),
    ),
    false,
  );
});

test('LINE binding returns a real official-link QR and remains unavailable without configuration',async()=>{
 process.env.LINE_CHANNEL_SECRET='qr-test-secret';process.env.LINE_CHANNEL_ACCESS_TOKEN='qr-test-token';process.env.LINE_BOT_ID='@focusflow-test';
 try{
  const result=await api('/integrations/line/code',student,{});
  assert.equal(result.status,201);assert.equal(result.automatic,true);
  assert.match(result.qrSvg,/<svg[\s>]/);assert.match(result.qrSvg,/<path/);
  const link=new URL(result.bindingUrl);assert.equal(link.hostname,'line.me');assert.ok(decodeURIComponent(link.search).includes('綁定 '+result.code));
  assert.ok(Date.parse(result.expiresAt)>Date.now());assert.ok(Date.parse(result.expiresAt)<=Date.now()+600001);
 }finally{delete process.env.LINE_CHANNEL_SECRET;delete process.env.LINE_CHANNEL_ACCESS_TOKEN;delete process.env.LINE_BOT_ID;}
 assert.equal((await api('/integrations/line/code',student,{})).status,503);
});
