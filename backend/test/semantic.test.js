import { test, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import express from "express";
import * as learning from "../src/learning.js";
import { authRoutes, token } from "../src/auth.js";
import { courseRoutes } from "../src/courses.js";
import { User, Course, Enrollment, Video, Segment } from "../src/models.js";
import { Faq } from "../src/learning-models.js";
import { embedTexts, cosine } from "../src/embeddings.js";
import { semanticRetrieve } from "../src/retrieval.js";

// Deterministic stand-in for Gemini: each concept is one vector axis.
const CONCEPTS = [/主鍵|primary key/gi, /正規化/g, /API|401|403/g];
function fakeVector(text) {
  return [...CONCEPTS.map((r) => (text.match(r) || []).length), 0.05];
}
const calls = { embed: [], generate: [], dispatch: [], transcribe: [] };
let generateReply = null;
let transcribeReply = null;
const realFetch = global.fetch;
function installFakes() {
  global.fetch = async (url, options = {}) => {
    const href = String(url);
    if (href.includes(":batchEmbedContents")) {
      const body = JSON.parse(options.body);
      calls.embed.push(body);
      return Response.json({
        embeddings: body.requests.map((r) => ({
          values: fakeVector(r.content.parts[0].text),
        })),
      });
    }
    if (href.includes(":generateContent")) {
      const body = JSON.parse(options.body);
      const media = body.contents[0].parts[0].fileData;
      if (media) {
        calls.transcribe.push({ url: href, body });
        if (transcribeReply instanceof Response) return transcribeReply;
        return Response.json({
          candidates: [
            {
              content: { parts: [{ text: JSON.stringify(transcribeReply) }] },
              finishReason: "STOP",
            },
          ],
        });
      }
      calls.generate.push(body);
      const input = JSON.parse(body.contents[0].parts[0].text);
      return Response.json({
        candidates: [
          {
            content: {
              parts: [{ text: JSON.stringify(generateReply(input)) }],
            },
          },
        ],
      });
    }
    if (href.startsWith("https://api.github.com/")) {
      calls.dispatch.push({ url: href, ...options });
      return new Response(null, { status: 204 });
    }
    return realFetch(url, options);
  };
}

let db, server, base, teacher, student, course;
async function req(path, body, user = student, headers = {}) {
  const response = await realFetch(base + "/api/v1" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(user ? { Authorization: `Bearer ${token(user)}` } : {}),
      ...headers,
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
const SECRET = "semantic-test-processing-secret-long";
const ENV = {
  GEMINI_API_KEY: "test-key",
  EMBEDDING_DIMENSIONS: "4",
  PROCESSING_SECRET: SECRET,
  EXTERNAL_PIPELINE: "github",
  GITHUB_DISPATCH_TOKEN: "test-token",
  GITHUB_REPOSITORY: "owner/repo",
  GEMINI_RETRY_MS: "0",
};
const saved = {};

before(async () => {
  for (const [k, v] of Object.entries(ENV)) {
    saved[k] = process.env[k];
    process.env[k] = v;
  }
  db = await MongoMemoryServer.create({
    binary: {
      version: "7.0.24",
      downloadDir: new URL("../../.local/mongodb", import.meta.url).pathname,
    },
    instance: { dbName: "focusflow_semantic_test" },
  });
  await mongoose.connect(db.getUri());
  [teacher, student] = await User.create([
    { name: "教師", email: "sem-teacher@test.local", role: "teacher" },
    { name: "學生", email: "sem-student@test.local", role: "student" },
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
  app.use(express.json({ limit: "5mb" }));
  const router = express.Router();
  authRoutes(router);
  learning.learningPipelineRoutes(router);
  courseRoutes(router);
  learning.learningRoutes(router);
  app.use("/api/v1", router);
  app.use((error, req, res, next) =>
    res.status(error.status || 500).json({ error: error.message }),
  );
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  global.fetch = realFetch;
  for (const [k, v] of Object.entries(saved))
    v === undefined ? delete process.env[k] : (process.env[k] = v);
  await server?.close();
  await mongoose.disconnect();
  await db?.stop();
});
beforeEach(() => {
  calls.embed = [];
  calls.generate = [];
  calls.dispatch = [];
  calls.transcribe = [];
  transcribeReply = {
    duration: 50,
    segments: [
      { start: 2, end: 20, text: "主鍵可以唯一識別資料表中的每一列。" },
      { start: 20, end: 60, text: "正規化可以減少重複資料。" },
    ],
  };
  generateReply = (input) => ({
    sufficient: true,
    answer: "主鍵唯一識別每一列 [S1]",
    used: [1],
  });
  installFakes();
});
afterEach(() => {
  global.fetch = realFetch;
});

test("embedTexts batches by 100, sends task type and dimensions, returns unit vectors", async () => {
  const texts = Array.from({ length: 150 }, (_, i) => `主鍵 ${i}`);
  const vectors = await embedTexts(texts, "RETRIEVAL_DOCUMENT");
  assert.equal(calls.embed.length, 2);
  assert.equal(calls.embed[0].requests.length, 100);
  assert.equal(calls.embed[1].requests.length, 50);
  assert.equal(calls.embed[0].requests[0].taskType, "RETRIEVAL_DOCUMENT");
  assert.equal(calls.embed[0].requests[0].outputDimensionality, 4);
  assert.equal(vectors.length, 150);
  const norm = Math.hypot(...vectors[0]);
  assert.ok(Math.abs(norm - 1) < 1e-9);
});

test("embedTexts reports an unavailable provider as 503", async () => {
  global.fetch = async () => new Response("quota", { status: 429 });
  await assert.rejects(embedTexts(["主鍵"], "RETRIEVAL_QUERY"), {
    status: 503,
  });
});

test("cosine and semanticRetrieve rank only the requested videos by similarity", async () => {
  assert.ok(Math.abs(cosine([1, 0], [1, 0]) - 1) < 1e-9);
  const [a, b, c] = await Segment.create([
    {
      course: "x",
      video: "v1",
      start: 0,
      end: 5,
      text: "主鍵",
      embedding: [1, 0, 0, 0],
    },
    {
      course: "x",
      video: "v1",
      start: 5,
      end: 9,
      text: "正規化",
      embedding: [0, 1, 0, 0],
    },
    {
      course: "y",
      video: "v2",
      start: 0,
      end: 5,
      text: "主鍵 other",
      embedding: [1, 0, 0, 0],
    },
  ]);
  const hits = await semanticRetrieve([0.9, 0.1, 0, 0], ["v1"], 15);
  assert.deepEqual(
    hits.map((h) => String(h._id)),
    [String(a._id), String(b._id)],
  );
  assert.ok(hits[0].score > hits[1].score);
  assert.ok(!hits.some((h) => String(h._id) === String(c._id)));
  await Segment.deleteMany({ course: { $in: ["x", "y"] } });
});

let manualVideo;
test("manual transcripts are stored with document embeddings", async () => {
  const r = await req(
    `/courses/${course._id}/videos`,
    {
      title: "關聯式資料庫",
      duration: 60,
      segments: [
        { start: 0, end: 20, text: "主鍵唯一識別資料表中的每一列。" },
        { start: 20, end: 40, text: "正規化可以減少重複資料。" },
        { start: 40, end: 60, text: "API 回傳 401 表示尚未登入。" },
      ],
    },
    teacher,
  );
  assert.equal(r.status, 201);
  manualVideo = r.video;
  const segments = await Segment.find({ video: manualVideo._id }).lean();
  assert.equal(segments.length, 3);
  for (const s of segments) assert.equal(s.embedding.length, 4);
  assert.equal(calls.embed[0].requests[0].taskType, "RETRIEVAL_DOCUMENT");
  const listed = await req(`/videos/${manualVideo._id}/segments`);
  assert.equal(listed.segments[0].embedding, undefined);
});

test("gemini answers retrieve semantically, number sources S1.. and cite only used segments", async () => {
  generateReply = (input) => {
    assert.equal(input.sources[0].id, "S1");
    assert.match(input.sources[0].text, /主鍵/);
    return {
      sufficient: true,
      answer: "主鍵用來唯一識別每一列 [S1]",
      used: [1, 99],
    };
  };
  const r = await req(`/courses/${course._id}/questions`, {
    question: "什麼是主鍵？",
    requestId: "sem-1",
    mode: "gemini",
  });
  assert.equal(r.status, 200);
  assert.equal(calls.generate.length, 1);
  assert.equal(r.message.retrieval, "semantic");
  assert.equal(r.message.citations.length, 1);
  assert.match(r.message.citations[0].text, /主鍵/);
  assert.equal(r.message.citations[0].start, 0);
  assert.equal(calls.embed.at(-1).requests[0].taskType, "RETRIEVAL_QUERY");
});

test("a highly similar question reuses the FAQ answer without calling the model", async () => {
  const r = await req(`/courses/${course._id}/questions`, {
    question: "主鍵是什麼意思",
    requestId: "sem-2",
    mode: "gemini",
  });
  assert.equal(r.status, 200);
  assert.equal(calls.generate.length, 0);
  assert.match(r.message.answer, /唯一識別/);
  assert.equal(r.message.cached, true);
});

test("gemini answer numbers match the on-screen citation list", async () => {
  let second;
  generateReply = (input) => {
    second = input.sources[1].text;
    return { sufficient: true, answer: "兩者相關 [S2]", used: [2] };
  };
  const r = await req(`/courses/${course._id}/questions`, {
    question: "正規化與主鍵的關係",
    requestId: "sem-renumber",
    mode: "gemini",
  });
  assert.equal(r.status, 200);
  assert.equal(r.message.answer, "兩者相關 [1]");
  assert.equal(r.message.citations.length, 1);
  assert.equal(r.message.citations[0].text, second);
});

test("insufficient model answers refuse, cite nothing and are not cached", async () => {
  generateReply = () => ({ sufficient: false, answer: "", used: [] });
  const before = await Faq.countDocuments();
  const r = await req(`/courses/${course._id}/questions`, {
    question: "正規化的第三階段為何",
    requestId: "sem-3",
    mode: "gemini",
  });
  assert.equal(r.status, 200);
  assert.match(r.message.answer, /沒有足夠資料/);
  assert.deepEqual(r.message.citations, []);
  assert.equal(await Faq.countDocuments(), before);
});

test("backfill embeds only segments that are missing vectors", async () => {
  const legacy = await Video.create({
    course: String(course._id),
    title: "舊影片",
    status: "completed",
    duration: 10,
  });
  await Segment.create({
    course: String(course._id),
    video: String(legacy._id),
    start: 0,
    end: 10,
    text: "舊的主鍵說明",
  });
  assert.equal(
    (await req(`/courses/${course._id}/embeddings/backfill`, {}, student))
      .status,
    403,
  );
  const r = await req(
    `/courses/${course._id}/embeddings/backfill`,
    {},
    teacher,
  );
  assert.equal(r.status, 200);
  assert.equal(r.updated, 1);
  assert.equal(calls.embed.length, 1);
  assert.equal(calls.embed[0].requests.length, 1);
  const again = await req(
    `/courses/${course._id}/embeddings/backfill`,
    {},
    teacher,
  );
  assert.equal(again.updated, 0);
});

let queued;
test("a YouTube video without transcript is queued for the external pipeline and dispatched to GitHub", async () => {
  const r = await req(
    `/courses/${course._id}/videos`,
    { title: "自動逐字稿", youtubeId: "QwErTy12345", auto: true },
    teacher,
  );
  assert.equal(r.status, 201);
  queued = r.video;
  assert.equal(queued.status, "queued");
  assert.equal(calls.dispatch.length, 1);
  assert.equal(
    calls.dispatch[0].url,
    "https://api.github.com/repos/owner/repo/dispatches",
  );
  assert.match(calls.dispatch[0].headers.Authorization, /test-token/);
  const payload = JSON.parse(calls.dispatch[0].body);
  assert.equal(payload.event_type, "transcribe-video");
  assert.equal(payload.client_payload.video, queued._id);
});

test("claim needs the secret and moves queued to processing exactly once", async () => {
  const path = `/pipeline/videos/${queued._id}/claim`;
  assert.equal((await req(path, {}, null)).status, 401);
  const claim = await req(path, {}, null, { "X-Processing-Secret": SECRET });
  assert.equal(claim.status, 200);
  assert.equal(claim.youtubeId, "QwErTy12345");
  assert.equal(claim.attempt, 1);
  assert.equal((await Video.findById(queued._id)).status, "processing");
  assert.equal(
    (await req(path, {}, null, { "X-Processing-Secret": SECRET })).status,
    409,
  );
});

test("pipeline results are embedded on completion; an embedding failure fails the video readably", async () => {
  const result = (body) =>
    req(`/pipeline/videos/${queued._id}/result`, body, null, {
      "X-Processing-Secret": SECRET,
    });
  const done = await result({
    attempt: 1,
    status: "completed",
    duration: 30,
    segments: [{ start: 0, end: 30, text: "外部辨識：主鍵" }],
  });
  assert.equal(done.status, 200);
  assert.equal(done.video.status, "completed");
  assert.equal(done.video.duration, 30);
  const seg = await Segment.findOne({ video: queued._id }).lean();
  assert.equal(seg.embedding.length, 4);

  const other = await Video.create({
    course: String(course._id),
    title: "會失敗",
    youtubeId: "ZxCvBn12345",
    status: "processing",
    attempt: 1,
  });
  global.fetch = async (url, o) =>
    String(url).includes("googleapis")
      ? new Response("down", { status: 500 })
      : realFetch(url, o);
  const failed = await req(
    `/pipeline/videos/${other._id}/result`,
    {
      attempt: 1,
      status: "completed",
      duration: 10,
      segments: [{ start: 0, end: 10, text: "文字" }],
    },
    null,
    { "X-Processing-Secret": SECRET },
  );
  assert.equal(failed.status, 200);
  assert.equal(failed.video.status, "failed");
  assert.match(failed.video.error, /向量/);
  assert.equal(await Segment.countDocuments({ video: String(other._id) }), 0);
});

test("failed external videos can be retried and stale processing jobs time out", async () => {
  const failed = await Video.findOne({ youtubeId: "ZxCvBn12345" });
  const r = await req(`/videos/${failed._id}/retry`, {}, teacher);
  assert.equal(r.status, 200);
  assert.equal(r.video.status, "queued");
  assert.equal(calls.dispatch.length, 1);

  const stale = await Video.create({
    course: String(course._id),
    title: "卡住",
    youtubeId: "StAlE123456",
    status: "processing",
    attempt: 1,
    processingStartedAt: new Date(Date.now() - 3 * 3600 * 1000),
  });
  await learning.recoverExternalJobs();
  const after = await Video.findById(stale._id);
  assert.equal(after.status, "failed");
  assert.match(after.error, /逾時/);
});

async function waitForVideo(
  id,
  done = (v) => !["queued", "processing"].includes(v.status),
) {
  for (let i = 0; i < 100; i++) {
    const v = await Video.findById(id).lean();
    if (done(v)) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("video did not finish");
}
async function withPipeline(mode, fn) {
  const previous = process.env.EXTERNAL_PIPELINE;
  process.env.EXTERNAL_PIPELINE = mode;
  try {
    await fn();
  } finally {
    process.env.EXTERNAL_PIPELINE = previous;
  }
}

test("gemini pipeline transcribes the YouTube URL online, embeds segments and never dispatches GitHub", async () => {
  await withPipeline("gemini", async () => {
    const r = await req(
      `/courses/${course._id}/videos`,
      { title: "線上轉錄", youtubeId: "GeMiNi12345", auto: true },
      teacher,
    );
    assert.equal(r.status, 201);
    assert.equal(r.video.error || "", "");
    const v = await waitForVideo(r.video._id);
    assert.equal(v.status, "completed");
    assert.equal(v.transcriptSource, "gemini-youtube");
    // The model's reported duration is shorter than its last segment; keep every segment.
    assert.equal(v.duration, 60);
    assert.equal(calls.dispatch.length, 0);
    // Earlier tests leave other queued videos; the queue may process them too.
    const mine = calls.transcribe.filter(
      (c) =>
        c.body.contents[0].parts[0].fileData.fileUri ===
        "https://www.youtube.com/watch?v=GeMiNi12345",
    );
    assert.equal(mine.length, 1);
    const segments = await Segment.find({ video: r.video._id })
      .sort({ start: 1 })
      .lean();
    assert.deepEqual(
      segments.map((s) => [s.start, s.end]),
      [
        [2, 20],
        [20, 60],
      ],
    );
    assert.equal(segments[0].embedding.length, 4);
  });
});

test("gemini transcription errors fail the video readably and a retry runs it again", async () => {
  await withPipeline("gemini", async () => {
    transcribeReply = new Response(
      JSON.stringify({ error: { message: "high demand" } }),
      { status: 503 },
    );
    const r = await req(
      `/courses/${course._id}/videos`,
      { title: "會失敗的線上轉錄", youtubeId: "GeMiNiFail1", auto: true },
      teacher,
    );
    const failed = await waitForVideo(r.video._id);
    assert.equal(failed.status, "failed");
    assert.match(failed.error, /逐字稿/);
    assert.ok(calls.transcribe.length >= 1);

    transcribeReply = {
      duration: 30,
      segments: [{ start: 0, end: 30, text: "重試成功的逐字稿" }],
    };
    const retry = await req(`/videos/${r.video._id}/retry`, {}, teacher);
    assert.equal(retry.status, 200);
    const done = await waitForVideo(r.video._id);
    assert.equal(done.status, "completed");
    assert.equal(calls.dispatch.length, 0);
  });
});

test("gemini transcripts without usable segments are rejected", async () => {
  await withPipeline("gemini", async () => {
    transcribeReply = {
      duration: 10,
      segments: [{ start: 5, end: 2, text: "" }],
    };
    const r = await req(
      `/courses/${course._id}/videos`,
      { title: "空白", youtubeId: "GeMiNiNone1", auto: true },
      teacher,
    );
    const v = await waitForVideo(r.video._id);
    assert.equal(v.status, "failed");
  });
});

test("on restart, in-process gemini jobs that were cut off are failed for retry", async () => {
  await withPipeline("gemini", async () => {
    const cut = await Video.create({
      course: String(course._id),
      title: "中斷",
      youtubeId: "CuTOff12345",
      status: "processing",
      attempt: 1,
      processingStartedAt: new Date(),
    });
    await learning.recoverExternalJobs({ startup: true });
    const v = await Video.findById(cut._id);
    assert.equal(v.status, "failed");
    assert.match(v.error, /重試/);
  });
});
