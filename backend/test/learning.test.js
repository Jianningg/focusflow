import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import express from "express";
import * as learning from "../src/learning.js";
const { learningRoutes } = learning;
import { authRoutes } from "../src/auth.js";
import { courseRoutes } from "../src/courses.js";
import {
  User,
  Course,
  Enrollment,
  Video,
  Segment,
  Message,
} from "../src/models.js";
import { token } from "../src/auth.js";
import fs from "node:fs/promises";
import path from "node:path";
import { Usage, QuestionRequest } from "../src/learning-models.js";

let db, server, base, teacher, student, outsider, course, video;
async function req(path, body, user = student, method = body ? "POST" : "GET") {
  const response = await fetch(base + "/api/v1" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(user ? { Authorization: `Bearer ${token(user)}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { error: text };
  }
  return { status: response.status, ...data };
}
before(async () => {
  db = await MongoMemoryServer.create({
    binary: {
      version: "7.0.24",
      downloadDir: new URL("../../.local/mongodb", import.meta.url).pathname,
    },
    instance: { dbName: "focusflow_learning_test" },
  });
  await mongoose.connect(db.getUri());
  [teacher, student, outsider] = await User.create([
    { name: "教師", email: "learn-teacher@test.local", role: "teacher" },
    { name: "學生", email: "learn-student@test.local", role: "student" },
    { name: "其他教師", email: "learn-other@test.local", role: "teacher" },
  ]);
  course = await Course.create({
    title: "資料庫",
    teacher: String(teacher._id),
    status: "published",
  });
  await Enrollment.create({
    course: String(course._id),
    user: String(student._id),
    active: true,
  });
  const app = express();
  app.use(express.json());
  const router = express.Router();
  authRoutes(router);
  learning.learningPipelineRoutes?.(router);
  courseRoutes(router);
  learningRoutes(router);
  app.use("/api/v1", router);
  app.use((error, req, res, next) =>
    res
      .status(error.code === 11000 ? 409 : error.status || 500)
      .json({ error: error.message }),
  );
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await server?.close();
  await mongoose.disconnect();
  await db?.stop();
});

test("teacher creates validated manual transcript metadata; course ownership and duplicate YouTube enforced", async () => {
  const body = {
    title: "正規化",
    youtubeId: "AbCdEf12345",
    duration: 100,
    segments: [
      {
        start: 10,
        end: 25,
        text: "資料庫正規化減少重複資料，主鍵唯一識別每一列。",
      },
    ],
  };
  assert.equal(
    (await req(`/courses/${course._id}/videos`, body, student)).status,
    403,
  );
  assert.equal(
    (await req(`/courses/${course._id}/videos`, body, outsider)).status,
    403,
  );
  assert.equal(
    (
      await req(
        `/courses/${course._id}/videos`,
        { ...body, segments: [{ start: 90, end: 110, text: "越界" }] },
        teacher,
      )
    ).status,
    400,
  );
  const result = await req(`/courses/${course._id}/videos`, body, teacher);
  assert.equal(result.status, 201);
  video = result.video;
  assert.equal(video.status, "completed");
  assert.equal(video.transcriptSource, "manual");
  assert.equal(video.path, undefined);
  assert.equal(
    (await req(`/courses/${course._id}/videos`, body, teacher)).status,
    409,
  );
  assert.equal((await req(`/courses/${course._id}/videos`)).videos.length, 1);
});

test("extractive answers quote only authorized course segments and preserve conversation history", async () => {
  const hidden = await Course.create({
    title: "另一課",
    teacher: String(outsider._id),
    status: "published",
  });
  await Segment.create({
    course: String(hidden._id),
    video: "hidden",
    start: 0,
    end: 10,
    text: "資料庫正規化 SECRET 不可讀",
  });
  const result = await req(`/courses/${course._id}/questions`, {
    question: "資料庫正規化",
    requestId: "learning-one",
    mode: "extractive",
  });
  assert.equal(result.status, 200);
  assert.equal(result.remaining, 4);
  assert.equal(result.message.mode, "extractive");
  assert.match(result.message.answer, /未使用生成式 AI/);
  assert.doesNotMatch(result.message.answer, /SECRET/);
  assert.equal(result.message.citations[0].video, video._id);
  assert.equal(result.message.citations[0].start, 10);
  assert.ok(result.message.conversationId);
  const second = await req(`/courses/${course._id}/questions`, {
    question: "主鍵",
    requestId: "learning-two",
    conversationId: result.message.conversationId,
    mode: "extractive",
  });
  assert.equal(second.message.conversationId, result.message.conversationId);
  const history = await req(`/courses/${course._id}/messages`);
  assert.equal(history.messages.length, 2);
});

test("request ids are concurrent idempotent and cannot be reused with a different question", async () => {
  const payload = {
    question: "主鍵",
    requestId: "learning-repeat",
    mode: "extractive",
  };
  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      req(`/courses/${course._id}/questions`, payload),
    ),
  );
  assert.deepEqual(
    results.map((x) => x.status),
    [200, 200, 200, 200, 200, 200, 200, 200],
  );
  assert.equal(new Set(results.map((x) => x.message._id)).size, 1);
  assert.equal(
    await Message.countDocuments({
      user: String(student._id),
      requestId: "learning-repeat",
    }),
    1,
  );
  assert.equal(
    (
      await req(`/courses/${course._id}/questions`, {
        ...payload,
        question: "另一問題",
      })
    ).status,
    409,
  );
});

test("validation and unavailable Gemini do not consume quota; atomic daily limit accepts only five", async () => {
  assert.equal(
    (
      await req(`/courses/${course._id}/questions`, {
        question: "字".repeat(51),
        requestId: "invalid",
        mode: "extractive",
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await req(`/courses/${course._id}/questions`, {
        question: "主鍵",
        requestId: "provider-error",
        mode: "gemini",
      })
    ).status,
    503,
  );
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      req(`/courses/${course._id}/questions`, {
        question: "沒有教材答案",
        requestId: `limit-${i}`,
        mode: "extractive",
      }),
    ),
  );
  assert.equal(results.filter((x) => x.status === 200).length, 2);
  assert.equal(results.filter((x) => x.status === 429).length, 6);
  assert.equal(await Message.countDocuments({ user: String(student._id) }), 5);
});

test("progress validates bounds, crosses 80 percent once, and enrollment revocation protects history", async () => {
  assert.equal(
    (await req(`/videos/${video._id}/progress`, { position: 101 })).status,
    400,
  );
  assert.equal(
    (await req(`/videos/${video._id}/progress`, { position: 79 })).progress
      .completed,
    false,
  );
  const completed = await req(`/videos/${video._id}/progress`, {
    position: 80,
  });
  assert.equal(completed.progress.completed, true);
  assert.equal(
    (await req(`/videos/${video._id}/progress`, { position: 1 })).progress
      .completed,
    true,
  );
  assert.equal((await req(`/courses/${course._id}/progress`)).completed, 1);
  await Enrollment.updateOne(
    { course: String(course._id), user: String(student._id) },
    { $set: { active: false } },
  );
  assert.equal((await req(`/courses/${course._id}/messages`)).status, 403);
  assert.equal((await req(`/videos/${video._id}/progress`)).status, 403);
  assert.equal((await req(`/courses/${course._id}/videos`)).status, 403);
});

test("question route ignores body identity and course overrides", async () => {
  const result = await req(
    `/courses/${course._id}/questions`,
    {
      question: "主鍵",
      requestId: "spoofed-identity",
      mode: "extractive",
      user: { _id: String(outsider._id), role: "admin" },
      courseId: String(course._id),
    },
    outsider,
  );
  assert.equal(result.status, 403);
});

test("authorized local media supports byte ranges; transcript and media cannot bypass enrollment", async () => {
  await Enrollment.updateOne(
    { course: String(course._id), user: String(student._id) },
    { $set: { active: true } },
  );
  const root = new URL("../uploads/", import.meta.url).pathname;
  await fs.mkdir(root, { recursive: true });
  const file = path.join(root, "learning-test.mp4");
  await fs.writeFile(file, Buffer.from("0123456789"));
  const local = await Video.create({
    course: String(course._id),
    title: "本機影片",
    duration: 10,
    status: "completed",
    path: file,
  });
  try {
    let response = await fetch(base + `/api/v1/videos/${local._id}/media`, {
      headers: {
        Authorization: `Bearer ${token(student)}`,
        Range: "bytes=2-5",
      },
    });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-range"), "bytes 2-5/10");
    assert.equal(await response.text(), "2345");
    response = await fetch(base + `/api/v1/videos/${local._id}/media`, {
      headers: {
        Authorization: `Bearer ${token(student)}`,
        Range: "bytes=20-",
      },
    });
    assert.equal(response.status, 416);
    const transcript = await req(`/videos/${video._id}/segments`);
    assert.equal(transcript.status, 200);
    assert.equal(transcript.segments[0].start, 10);
    assert.equal(
      (await req(`/videos/${video._id}/segments`, null, outsider)).status,
      403,
    );
    await Video.updateOne(
      { _id: local._id },
      { $set: { path: "/etc/passwd" } },
    );
    response = await fetch(base + `/api/v1/videos/${local._id}/media`, {
      headers: { Authorization: `Bearer ${token(student)}` },
    });
    assert.equal(response.status, 404);
  } finally {
    await fs.unlink(file);
  }
});

test("upload explicitly unavailable when transcription is not configured", async () => {
  const original = process.env.WHISPER_ENABLED;
  delete process.env.WHISPER_ENABLED;
  try {
    assert.equal(
      (await req(`/courses/${course._id}/uploads`, {}, teacher)).status,
      503,
    );
  } finally {
    if (original !== undefined) process.env.WHISPER_ENABLED = original;
  }
});

test("pipeline callback requires secret, current attempt and valid transcript before completion", async () => {
  const previous = process.env.PROCESSING_SECRET;
  process.env.PROCESSING_SECRET = "test-processing-secret-long-random-string";
  const pending = await Video.create({
    course: String(course._id),
    title: "處理中",
    status: "processing",
    attempt: 2,
  });
  const callback = async (body, secret) => {
    const response = await fetch(
      base + `/api/v1/pipeline/videos/${pending._id}/result`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(secret ? { "X-Processing-Secret": secret } : {}),
        },
        body: JSON.stringify(body),
      },
    );
    return response.status;
  };
  try {
    const body = {
      attempt: 2,
      status: "completed",
      duration: 10,
      segments: [{ start: 0, end: 10, text: "真實辨識結果" }],
    };
    assert.equal(await callback(body), 401);
    assert.equal(
      await callback({ ...body, attempt: 1 }, process.env.PROCESSING_SECRET),
      409,
    );
    assert.equal(
      await callback(
        { ...body, segments: [{ start: 0, end: 11, text: "超過長度" }] },
        process.env.PROCESSING_SECRET,
      ),
      400,
    );
    assert.equal(await callback(body, process.env.PROCESSING_SECRET), 200);
    assert.equal((await Video.findById(pending._id)).status, "completed");
    assert.equal(
      await Segment.countDocuments({ video: String(pending._id) }),
      1,
    );
    assert.equal(await callback(body, process.env.PROCESSING_SECRET), 200);
    assert.equal(
      await Segment.countDocuments({ video: String(pending._id) }),
      1,
    );
  } finally {
    if (previous === undefined) delete process.env.PROCESSING_SECRET;
    else process.env.PROCESSING_SECRET = previous;
  }
});

test("multipart batches reject bogus video headers and record real worker failures", async () => {
  const enabled = process.env.WHISPER_ENABLED,
    python = process.env.WHISPER_PYTHON;
  process.env.WHISPER_ENABLED = "1";
  process.env.WHISPER_PYTHON = "/nonexistent-focusflow-python";
  const upload = async (bytes) => {
    const data = new FormData();
    data.append("videos", new Blob([bytes], { type: "video/mp4" }), "test.mp4");
    const response = await fetch(
      base + `/api/v1/courses/${course._id}/uploads`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token(teacher)}` },
        body: data,
      },
    );
    let body;
    try {
      body = await response.json();
    } catch {
      body = {};
    }
    return { status: response.status, ...body };
  };
  try {
    assert.equal((await upload("this is not a video")).status, 415);
    const result = await upload(
      Buffer.from([
        0, 0, 0, 20, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0,
      ]),
    );
    assert.equal(result.status, 202);
    assert.equal(result.videos.length, 1);
    let batch;
    for (let i = 0; i < 80; i++) {
      batch = await req(
        `/courses/${course._id}/batches/${result.batch._id}`,
        null,
        teacher,
      );
      if (batch.batch?.status === "failed") break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.equal(batch.batch.status, "failed");
    assert.equal(batch.videos[0].status, "failed");
    assert.ok(batch.videos[0].error);
    assert.equal(
      (await req(`/videos/${result.videos[0]._id}/retry`, {}, student)).status,
      403,
    );
  } finally {
    if (enabled === undefined) delete process.env.WHISPER_ENABLED;
    else process.env.WHISPER_ENABLED = enabled;
    if (python === undefined) delete process.env.WHISPER_PYTHON;
    else process.env.WHISPER_PYTHON = python;
  }
});

test("provider connection failures release reserved quota for a later accepted question", async () => {
  const user = await User.create({
    name: "連線測試",
    email: "provider-test@test.local",
    role: "student",
  });
  await Enrollment.create({
    course: String(course._id),
    user: String(user._id),
    active: true,
  });
  const original = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-key";
  const fetchReal = globalThis.fetch;
  const replacement = mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url).startsWith("https://generativelanguage.googleapis.com/"))
      throw new Error("ECONNRESET");
    return fetchReal(url, options);
  });
  try {
    assert.equal(
      (
        await req(
          `/courses/${course._id}/questions`,
          { question: "主鍵", requestId: "network-failure", mode: "gemini" },
          user,
        )
      ).status,
      503,
    );
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        req(
          `/courses/${course._id}/questions`,
          {
            question: "主鍵",
            requestId: `after-failure-${i}`,
            mode: "extractive",
          },
          user,
        ),
      ),
    );
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200, 200, 200, 200],
    );
    assert.equal((await Usage.findOne({ user: String(user._id) })).count, 5);
  } finally {
    replacement.mock.restore();
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});

test("stale pending question refunds quota after a restart while a saved answer remains counted", async () => {
  const user = await User.create({
    name: "復原測試",
    email: "recovery-test@test.local",
    role: "student",
  });
  const day = new Date().toISOString().slice(0, 10),
    month = day.slice(0, 7);
  const abandoned = await QuestionRequest.create({
    user: String(user._id),
    requestId: "crashed-question",
    state: "pending",
    reserved: true,
    day,
    month,
    createdAt: new Date(Date.now() - 600000),
  });
  const answered = await QuestionRequest.create({
    user: String(user._id),
    requestId: "saved-question",
    state: "pending",
    reserved: true,
    day,
    month,
    createdAt: new Date(Date.now() - 600000),
  });
  const message = await Message.create({
    user: String(user._id),
    course: String(course._id),
    requestId: "saved-question",
    question: "主鍵",
    answer: "已儲存答案",
    mode: "extractive",
  });
  await Usage.create({
    user: String(user._id),
    day,
    count: 2,
    month,
    monthCount: 2,
    reservations: [
      { request: String(abandoned._id), day, month },
      { request: String(answered._id), day, month },
    ],
  });
  assert.equal(typeof learning.recoverQuestionRequests, "function");
  await learning.recoverQuestionRequests();
  assert.equal((await QuestionRequest.findById(abandoned._id)).state, "failed");
  assert.equal(
    (await QuestionRequest.findById(answered._id)).message,
    String(message._id),
  );
  const usage = await Usage.findOne({ user: String(user._id) });
  assert.equal(usage.count, 1);
  assert.equal(usage.monthCount, 1);
  assert.equal(usage.reservations.length, 0);
});
test("video deletion removes its segments and question sources", async () => {
  const r = await req(`/videos/${video._id}`, {}, teacher, "DELETE");
  assert.equal(r.status, 200);
  assert.equal(await Video.countDocuments({ _id: video._id }), 0);
  assert.equal(await Segment.countDocuments({ video: String(video._id) }), 0);
});
test("global monthly quota is shared across users and releases personal reservation on rejection", async () => {
  const saved = process.env.GLOBAL_MONTHLY_QUESTION_LIMIT;
  process.env.GLOBAL_MONTHLY_QUESTION_LIMIT = "1";
  try {
    await Usage.deleteMany({});
    assert.equal(
      (
        await req(
          `/courses/${course._id}/questions`,
          { question: "正規化", requestId: "global-one" },
          teacher,
        )
      ).status,
      200,
    );
    assert.equal(
      (
        await req(
          `/courses/${course._id}/questions`,
          { question: "資料表", requestId: "global-two" },
          teacher,
        )
      ).status,
      429,
    );
    assert.equal((await Usage.findOne({ user: String(teacher._id) })).count, 1);
  } finally {
    if (saved === undefined) delete process.env.GLOBAL_MONTHLY_QUESTION_LIMIT;
    else process.env.GLOBAL_MONTHLY_QUESTION_LIMIT = saved;
  }
});
test("insufficient evidence answers are never stored as FAQ cache", async () => {
  const { Faq } = await import("../src/learning-models.js");
  const before = await Faq.countDocuments();
  const r = await req(
    `/courses/${course._id}/questions`,
    { question: "火星量子糾纏天氣", requestId: "no-evidence-cache" },
    teacher,
  );
  assert.equal(r.status, 200);
  assert.match(r.message.answer, /沒有足夠資料/);
  assert.equal(await Faq.countDocuments(), before);
});
test("completed pipeline sends one notification per enrolled student even when callback replays", async () => {
  const { Notification } = await import("../src/models.js");
  await Enrollment.updateOne(
    { course: String(course._id), user: String(student._id) },
    { $set: { active: true } },
  );
  const pending = await Video.create({
    course: String(course._id),
    title: "通知課程",
    status: "processing",
    attempt: 1,
  });
  const secret = process.env.PROCESSING_SECRET;
  process.env.PROCESSING_SECRET = "test-notification-processing-secret-long";
  const post = () =>
    fetch(base + `/api/v1/pipeline/videos/${pending._id}/result`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Processing-Secret": process.env.PROCESSING_SECRET,
      },
      body: JSON.stringify({
        status: "completed",
        attempt: 1,
        duration: 5,
        segments: [{ start: 0, end: 5, text: "通知片段" }],
      }),
    });
  try {
    assert.equal((await post()).status, 200);
    assert.equal((await post()).status, 200);
    assert.equal(
      await Notification.countDocuments({
        user: String(student._id),
        title: "影片已準備好：通知課程",
      }),
      1,
    );
  } finally {
    if (secret === undefined) delete process.env.PROCESSING_SECRET;
    else process.env.PROCESSING_SECRET = secret;
  }
});

test("teacher corrects segment timestamps within the video length; others cannot", async () => {
  const own = await Course.create({
    title: "時間校正課",
    teacher: String(teacher._id),
    status: "published",
  });
  const v = await Video.create({
    course: String(own._id),
    title: "估計時間偏晚",
    status: "completed",
    duration: 205.5,
    transcriptSource: "gemini-youtube",
  });
  const [a, b] = await Segment.create([
    {
      course: String(own._id),
      video: String(v._id),
      start: 12.5,
      end: 120,
      text: "前段",
    },
    {
      course: String(own._id),
      video: String(v._id),
      start: 120,
      end: 205.5,
      text: "後段",
    },
  ]);
  const { Faq } = await import("../src/learning-models.js");
  await Faq.create({ course: String(own._id), key: "k", revision: "r" });
  const patch = (body, user = teacher) =>
    req(`/videos/${v._id}/segments`, body, user, "PATCH");
  const fixed = {
    duration: 163,
    segments: [
      { _id: String(a._id), start: 10, end: 95 },
      { _id: String(b._id), start: 95, end: 163 },
    ],
  };
  assert.equal((await patch(fixed, student)).status, 403);
  assert.equal((await patch(fixed, outsider)).status, 403);
  // Leaving the later segment past the new length is rejected as a whole.
  let r = await patch({ duration: 163, segments: [fixed.segments[0]] });
  assert.equal(r.status, 400);
  assert.equal((await Segment.findById(a._id)).start, 12.5);
  r = await patch({ segments: [{ _id: String(a._id), start: 50, end: 40 }] });
  assert.equal(r.status, 400);
  r = await patch({ segments: [{ _id: String(video._id), start: 0, end: 1 }] });
  assert.equal(r.status, 400);
  r = await patch(fixed);
  assert.equal(r.status, 200);
  assert.equal(r.video.duration, 163);
  assert.equal(r.video.path, undefined);
  assert.deepEqual(
    r.segments.map((s) => [s.start, s.end, s.text]),
    [
      [10, 95, "前段"],
      [95, 163, "後段"],
    ],
  );
  assert.equal(await Faq.countDocuments({ course: String(own._id) }), 0);
});
