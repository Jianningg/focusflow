import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { token } from "../src/auth.js";
import {
  User,
  Course,
  Video,
  Segment,
  Message,
  Enrollment,
  Notification,
} from "../src/models.js";
import { Script, Short } from "../src/extension-models.js";
let db,
  server,
  base,
  teacher,
  student,
  foreign,
  course,
  video,
  segment,
  question;
const webmHeader = Buffer.from(
  "1a45dfa39f4286810142f7810142f2810442f381084282847765626d4287810442858102",
  "hex",
);
before(async () => {
  db = await MongoMemoryServer.create({
    binary: {
      version: "7.0.24",
      downloadDir: new URL("../../.local/mongodb", import.meta.url).pathname,
    },
    instance: { dbName: "flywheel_test" },
  });
  await mongoose.connect(db.getUri());
  [teacher, student, foreign] = await User.create([
    { name: "Owner", email: "owner@fw.local", role: "teacher" },
    { name: "Student", email: "student@fw.local", role: "student" },
    { name: "Foreign", email: "foreign@fw.local", role: "teacher" },
  ]);
  course = await Course.create({
    title: "Normalization",
    teacher: String(teacher._id),
    status: "published",
  });
  video = await Video.create({
    course: String(course._id),
    title: "Evidence",
    duration: 90,
    status: "completed",
  });
  segment = await Segment.create({
    course: String(course._id),
    video: String(video._id),
    start: 10,
    end: 30,
    text: "Normalization reduces duplicated data.",
  });
  question = await Message.create({
    course: String(course._id),
    user: String(student._id),
    requestId: "q1",
    question: "Why normalize?",
    citations: [
      { video: String(video._id), start: 1, end: 2, text: segment.text },
      { video: String(video._id), start: 1, end: 2, text: segment.text },
    ],
  });
  await Message.create({
    course: String(course._id),
    user: String(teacher._id),
    requestId: "teacher",
    question: "Teacher test",
    citations: question.citations,
  });
  await Enrollment.create({
    course: String(course._id),
    user: String(student._id),
    active: true,
  });
  server = createApp().listen(0);
  base = "http://127.0.0.1:" + server.address().port + "/api/v1";
});
after(async () => {
  await new Promise((resolve) => server?.close(resolve));
  await mongoose.disconnect();
  await db?.stop();
});
async function api(path, user = teacher, body, method = body ? "POST" : "GET") {
  const r = await fetch(base + path, {
    method,
    headers: {
      Authorization: "Bearer " + token(user),
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, ...(await r.json()) };
}
async function make() {
  const r = await api("/courses/" + course._id + "/scripts", teacher, {
    topic: "Normalization",
    questionId: String(question._id),
    mode: "extractive",
  });
  assert.equal(r.status, 201, JSON.stringify(r));
  return r.script;
}
async function upload(script, bytes = webmHeader, extra = {}) {
  const form = new FormData();
  form.append(
    "video",
    new Blob([bytes], { type: "video/webm" }),
    "review.webm",
  );
  for (const [k, v] of Object.entries({
    version: script.version,
    title: "Review",
    rightsConfirmed: "true",
    disclosureConfirmed: "true",
    ...extra,
  }))
    form.append(k, String(v));
  const r = await fetch(base + "/scripts/" + script._id + "/rendered-shorts", {
    method: "POST",
    headers: { Authorization: "Bearer " + token(teacher) },
    body: form,
  });
  return { status: r.status, ...(await r.json()) };
}
test("hotspots count each student source once, correct stale timestamps, and scope mounted/foreign access", async () => {
  const r = await api("/courses/" + course._id + "/hotspots");
  assert.equal(r.status, 200);
  assert.equal(r.totalQuestions, 1);
  assert.equal(r.videos[0].questionCount, 1);
  assert.equal(r.videos[0].segments[0].count, 1);
  assert.equal(r.videos[0].segments[0].start, 10);
  assert.equal(r.videos[0].hasMedia, false);
  assert.equal("youtubeId" in r.videos[0], false);
  await Video.updateOne({ _id: video._id }, { path: "/srv/uploads/secret-name.mp4", youtubeId: "abcdefghijk" });
  const withMedia = await api("/courses/" + course._id + "/hotspots");
  await Video.updateOne({ _id: video._id }, { $unset: { path: 1, youtubeId: 1 } });
  assert.equal(withMedia.videos[0].hasMedia, true);
  assert.equal(withMedia.videos[0].youtubeId, "abcdefghijk");
  assert.equal(JSON.stringify(withMedia).includes("secret-name"), false, "server file paths stay private");
  assert.equal(r.candidates[0].questionId, String(question._id));
  assert.deepEqual(r.candidates[0].segmentIds, [String(segment._id)]);
  assert.equal(JSON.stringify(r).includes("student@"), false);
  assert.equal(
    (await api("/courses/" + course._id + "/hotspots", student)).status,
    403,
  );
  assert.equal(
    (await api("/courses/" + course._id + "/hotspots", foreign)).status,
    403,
  );
  const mounted = await Course.create({
    title: "Mounted",
    teacher: String(teacher._id),
  });
  await Video.updateOne(
    { _id: video._id },
    { $addToSet: { courses: String(mounted._id) } },
  );
  await Message.create({
    course: String(mounted._id),
    user: String(student._id),
    requestId: "mounted",
    question: "Mounted question",
    citations: question.citations,
  });
  assert.equal(
    (await api("/courses/" + mounted._id + "/hotspots")).videos[0].segments[0]
      .count,
    1,
  );
  await Video.updateOne(
    { _id: video._id },
    { $pull: { courses: String(mounted._id) } },
  );
  assert.equal(
    (await api("/courses/" + mounted._id + "/hotspots")).candidates.length,
    0,
  );
});
test("candidate scripts freeze real evidence; history preserves atomic review, revise, restore and legacy snapshots", async () => {
  const foreignQuestion = await Message.create({
    course: "foreign",
    user: String(student._id),
    requestId: "foreign",
    question: "Secret",
    citations: question.citations,
  });
  assert.equal(
    (
      await api("/courses/" + course._id + "/scripts", teacher, {
        topic: "x",
        questionId: String(foreignQuestion._id),
        mode: "extractive",
      })
    ).status,
    422,
  );
  let s = await make();
  assert.equal(s.evidence.length, 1);
  assert.equal(s.evidence[0].start, 10);
  assert.match(s.text, /原文|未使用生成式 AI/);
  assert.equal(s.history[0].text, s.text);
  const outcomes = await Promise.all(
    ["approved", "revision_requested"].map((status) =>
      api(
        "/scripts/" + s._id,
        teacher,
        { status, version: s.version },
        "PATCH",
      ),
    ),
  );
  assert.deepEqual(outcomes.map((x) => x.status).sort(), [200, 409]);
  s = outcomes.find((x) => x.status === 200).script;
  assert.equal(s.history.length, 2);
  assert.equal(s.history[0].status, "draft");
  assert.equal(s.history[1].status, s.status);
  s = (
    await api("/scripts/" + s._id + "/restore", teacher, {
      version: s.version,
      restoreVersion: 1,
    })
  ).script;
  assert.equal(s.status, "draft");
  assert.equal(s.version, 3);
  assert.equal(s.history.length, 3);
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: s.version, status: "revision_requested", note: "Source only" },
      "PATCH",
    )
  ).script;
  s = (
    await api("/scripts/" + s._id + "/revise", teacher, {
      version: s.version,
      mode: "extractive",
    })
  ).script;
  assert.equal(s.status, "draft");
  assert.equal(s.version, 5);
  assert.equal(
    (await api("/scripts/" + s._id + "/discard", teacher, { version: 4 }))
      .status,
    409,
  );
  s = (await api("/scripts/" + s._id + "/discard", teacher, { version: 5 }))
    .script;
  assert.equal(s.status, "discarded");
  assert.equal(s.history.length, 6);
  const old = await Script.create({
    course: String(course._id),
    author: String(teacher._id),
    topic: "Legacy",
    evidence: [],
    text: "Full legacy text",
    version: 4,
  });
  const legacy = await api(
    "/scripts/" + old._id,
    teacher,
    { version: 4, status: "approved" },
    "PATCH",
  );
  assert.equal(legacy.script.history[0].text, "Full legacy text");
  assert.equal(legacy.script.history[0].version, 4);
});
test("generated video upload is private, idempotent, range-readable, version-bound and rejected immediately once", async () => {
  let s = await make();
  assert.equal((await upload(s)).status, 409);
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    )
  ).script;
  assert.equal((await upload(s, Buffer.from("not a video"))).status, 400);
  assert.equal(
    (await upload(s, undefined, { rightsConfirmed: "false" })).status,
    400,
  );
  const made = await upload(s);
  assert.equal(made.status, 201);
  assert.equal(made.short.mediaKind, "generated");
  assert.equal((await upload(s)).short._id, made.short._id);
  assert.equal(await Short.countDocuments({ script: s._id }), 1);
  const id = made.short._id;
  let r = await fetch(base + "/shorts/" + id + "/media", {
    headers: { Authorization: "Bearer " + token(student) },
  });
  assert.equal(r.status, 403);
  r = await fetch(base + "/shorts/" + id + "/media", {
    headers: { Authorization: "Bearer " + token(teacher), Range: "bytes=1-3" },
  });
  assert.equal(r.status, 206);
  assert.equal(r.headers.get("content-range"), "bytes 1-3/36");
  assert.deepEqual(
    Buffer.from(await r.arrayBuffer()),
    Buffer.from([0x45, 0xdf, 0xa3]),
  );
  r = await fetch(base + "/shorts/" + id + "/media", {
    headers: { Authorization: "Bearer " + token(teacher), Range: "bytes=90-" },
  });
  assert.equal(r.status, 416);
  assert.equal(
    (
      await api(
        "/shorts/" + id,
        teacher,
        { version: 1, status: "approved" },
        "PATCH",
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await api(
        "/shorts/" + id,
        teacher,
        { version: 2, status: "published" },
        "PATCH",
      )
    ).status,
    200,
  );
  assert.ok((await api("/shorts", student)).shorts.some((x) => x._id === id));
  // Tucking a published short away only tidies the teacher view.
  const tucked = await api("/shorts/" + id + "/hidden", teacher, { hidden: true });
  assert.equal(tucked.status, 200, JSON.stringify(tucked));
  assert.equal(tucked.short.hidden, true);
  assert.equal(tucked.short.status, "published");
  assert.ok((await api("/shorts", student)).shorts.some((x) => x._id === id), "students still see it");
  assert.equal((await api("/shorts/" + id + "/hidden", student, { hidden: false })).status, 403);
  assert.equal((await api("/shorts/" + id + "/hidden", teacher, { hidden: false })).short.hidden, false);
  assert.equal(
    JSON.stringify(await api("/courses/" + course._id + "/scripts")).includes(
      '"data"',
    ),
    false,
  );
  assert.equal(
    (
      await fetch(base + "/shorts/" + id + "/media", {
        headers: { Authorization: "Bearer " + token(student) },
      })
    ).status,
    200,
  );
  await Enrollment.updateOne(
    { course: String(course._id), user: String(student._id) },
    { $set: { active: false } },
  );
  assert.equal(
    (
      await fetch(base + "/shorts/" + id + "/media", {
        headers: { Authorization: "Bearer " + token(student) },
      })
    ).status,
    403,
  );
  await Enrollment.updateOne(
    { course: String(course._id), user: String(student._id) },
    { $set: { active: true } },
  );
  assert.equal(
    (
      await api(
        "/shorts/" + id,
        teacher,
        { version: 3, status: "rejected", note: "Needs correction" },
        "PATCH",
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await fetch(base + "/shorts/" + id + "/media", {
        headers: { Authorization: "Bearer " + token(student) },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await api(
        "/shorts/" + id,
        teacher,
        { version: 3, status: "rejected" },
        "PATCH",
      )
    ).status,
    409,
  );
  assert.equal(
    await Notification.countDocuments({
      user: String(teacher._id),
      course: String(course._id),
    }),
    1,
  );
  const restored = await api("/scripts/" + s._id + "/restore", teacher, {
    version: 2,
    restoreVersion: 1,
  });
  assert.equal(restored.status, 200);
  assert.equal((await upload(s)).status, 409);
});
test("generated uploads reject oversized binaries without leaving short records", async () => {
  let s = await make();
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    )
  ).script;
  const before = await Short.countDocuments();
  assert.equal(
    (await upload(s, Buffer.alloc(12 * 1024 * 1024 + 1))).status,
    413,
  );
  assert.equal(await Short.countDocuments(), before);
});
test("legacy script listings expose restorable full snapshots and reject exhausted histories", async () => {
  const old = await Script.create({
    course: String(course._id),
    author: String(teacher._id),
    topic: "Approved legacy",
    evidence: [],
    text: "Preserved approved legacy",
    version: 7,
    status: "approved",
  });
  const listed = (
    await api("/courses/" + course._id + "/scripts")
  ).scripts.find((s) => s._id === String(old._id));
  assert.equal(listed.history?.[0]?.text, "Preserved approved legacy");
  const restored = await api("/scripts/" + old._id + "/restore", teacher, {
    version: 7,
    restoreVersion: 7,
  });
  assert.equal(restored.status, 200);
  assert.equal(restored.script.version, 8);
  assert.equal(restored.script.history.length, 2);
  const history = Array.from({ length: 40 }, (_, i) => ({
    version: i + 1,
    topic: "Full",
    evidence: [],
    text: "Version " + (i + 1),
    status: "draft",
    note: "",
    at: new Date(),
  }));
  const full = await Script.create({
    course: String(course._id),
    author: String(teacher._id),
    topic: "Full",
    text: "Version 40",
    status: "draft",
    version: 40,
    history,
  });
  assert.equal(
    (
      await api(
        "/scripts/" + full._id,
        teacher,
        { version: 40, status: "approved" },
        "PATCH",
      )
    ).status,
    409,
  );
  assert.equal((await Script.findById(full._id)).history.length, 40);
});
test("generation rejects text over 20000 and stale regeneration cannot overwrite a restored version", async () => {
  const originalFetch = global.fetch;
  process.env.GEMINI_API_KEY = "local-contract";
  let release, entered;
  const started = new Promise((r) => (entered = r));
  let delay = false;
  global.fetch = async (url, options) => {
    if (!String(url).startsWith("https://generativelanguage.googleapis.com"))
      return originalFetch(url, options);
    if (delay) {
      entered();
      await new Promise((r) => (release = r));
    }
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                { text: delay ? "Generated obsolete text" : "x".repeat(20001) },
              ],
            },
          },
        ],
      }),
      { status: 200 },
    );
  };
  try {
    assert.equal(
      (
        await api("/courses/" + course._id + "/scripts", teacher, {
          topic: "Too long",
          questionId: String(question._id),
        })
      ).status,
      400,
    );
    let s = await make();
    s = (
      await api(
        "/scripts/" + s._id,
        teacher,
        { version: 1, status: "revision_requested" },
        "PATCH",
      )
    ).script;
    delay = true;
    const pending = api("/scripts/" + s._id + "/revise", teacher, {
      version: 2,
      mode: "gemini",
    });
    await started;
    const restored = await api("/scripts/" + s._id + "/restore", teacher, {
      version: 2,
      restoreVersion: 1,
    });
    assert.equal(restored.status, 200);
    release();
    assert.equal((await pending).status, 409);
    assert.equal((await Script.findById(s._id)).text, s.text);
  } finally {
    global.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
    release?.();
  }
});
test("media rejects unauthenticated and foreign teachers, supports suffix ranges and deletion removes blobs", async () => {
  const c = await Course.create({
    title: "Delete media",
    teacher: String(teacher._id),
    status: "published",
  });
  const s = await Script.create({
    course: String(c._id),
    author: String(teacher._id),
    topic: "Delete",
    text: "Source",
    status: "approved",
    version: 1,
  });
  const made = await upload(s);
  assert.equal(made.status, 201);
  const path = base + "/shorts/" + made.short._id + "/media";
  assert.equal((await fetch(path)).status, 401);
  assert.equal(
    (
      await fetch(path, {
        headers: { Authorization: "Bearer " + token(foreign) },
      })
    ).status,
    403,
  );
  const suffix = await fetch(path, {
    headers: { Authorization: "Bearer " + token(teacher), Range: "bytes=-2" },
  });
  assert.equal(suffix.status, 206);
  assert.deepEqual(
    Buffer.from(await suffix.arrayBuffer()),
    Buffer.from([0x81, 0x02]),
  );
  assert.equal(
    (await api("/courses/" + c._id, teacher, {}, "DELETE")).status,
    200,
  );
  const { ShortMedia } = await import("../src/extension-models.js");
  assert.equal(await ShortMedia.countDocuments({ course: String(c._id) }), 0);
});

test("EBML files without WebM document type cannot masquerade as rendered videos", async () => {
  let s = await make();
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    )
  ).script;
  assert.equal(
    (await upload(s, Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]))).status,
    400,
  );
});

test("MP4 requires a complete ftyp box and stores its header-derived MIME", async () => {
  let s = await make();
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    )
  ).script;
  const fake = Buffer.from("000000006674797069736f6d", "hex");
  assert.equal((await upload(s, fake)).status, 400);
  const mp4 = Buffer.from(
    "000000186674797069736f6d0000020069736f6d6d703432",
    "hex",
  );
  const made = await upload(s, mp4);
  assert.equal(made.status, 201);
  assert.equal(made.short.mime, "video/mp4");
  const response = await fetch(base + "/shorts/" + made.short._id + "/media", {
    headers: { Authorization: "Bearer " + token(teacher) },
  });
  assert.equal(response.headers.get("content-type"), "video/mp4");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), mp4);
});

test("script restore and provider-delayed publication have a consistent serialized order", async () => {
  let s = await make();
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    )
  ).script;
  const short = await Short.create({
    course: String(course._id),
    script: s._id,
    scriptVersion: s.version,
    title: "Race",
    youtubeId: "abcdefghijk",
    status: "approved",
    version: 1,
  });
  const originalFetch = global.fetch;
  process.env.YOUTUBE_API_KEY = "race-contract";
  let release, entered;
  const started = new Promise((resolve) => (entered = resolve));
  const order = [];
  global.fetch = async (url, options) => {
    if (!String(url).startsWith("https://www.googleapis.com/youtube/"))
      return originalFetch(url, options);
    entered();
    await new Promise((resolve) => (release = resolve));
    return new Response(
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
    );
  };
  try {
    const publishing = api(
      "/shorts/" + short._id,
      teacher,
      { version: 1, status: "published" },
      "PATCH",
    ).then((r) => (order.push("publish"), r));
    await started;
    const restoring = api("/scripts/" + s._id + "/restore", teacher, {
      version: s.version,
      restoreVersion: 1,
    }).then((r) => (order.push("restore"), r));
    await new Promise((resolve) => setTimeout(resolve, 40));
    release();
    const [published, restored] = await Promise.all([publishing, restoring]);
    assert.equal(restored.status, 200);
    assert.ok(
      published.status === 409 ||
        (published.status === 200 &&
          order.indexOf("publish") < order.indexOf("restore")),
      JSON.stringify({
        order,
        published: published.status,
        restored: restored.status,
      }),
    );
  } finally {
    release?.();
    global.fetch = originalFetch;
    delete process.env.YOUTUBE_API_KEY;
  }
});

test("duplicate upload never returns a pending short that a failed blob write deletes", async () => {
  const { ShortMedia } = await import("../src/extension-models.js");
  let s = await make();
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    )
  ).script;
  const originalCreate = ShortMedia.create;
  let release,
    entered,
    first = true;
  const started = new Promise((resolve) => (entered = resolve));
  ShortMedia.create = async function (...args) {
    if (first) {
      first = false;
      entered();
      await new Promise((resolve) => (release = resolve));
      throw Error("injected storage interruption");
    }
    return originalCreate.apply(this, args);
  };
  try {
    const failed = upload(s);
    await started;
    const duplicate = upload(s);
    const during = await api("/courses/" + course._id + "/scripts");
    await new Promise((resolve) => setTimeout(resolve, 40));
    release();
    const [one, two] = await Promise.all([failed, duplicate]);
    assert.equal(one.status, 500);
    assert.equal(
      during.shorts.some((short) => short.script === s._id),
      false,
      "pending media must not appear in listings",
    );
    assert.equal(two.status, 201);
    const response = await fetch(base + "/shorts/" + two.short._id + "/media", {
      headers: { Authorization: "Bearer " + token(teacher) },
    });
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), webmHeader);
  } finally {
    release?.();
    ShortMedia.create = originalCreate;
  }
});

test("whole evidence is bounded before provider use and oversized legacy snapshots fail safely", async () => {
  const { BSON } = mongoose.mongo;
  const c = await Course.create({
    title: "Evidence budget",
    teacher: String(teacher._id),
  });
  const v = await Video.create({
    course: String(c._id),
    title: "Long original",
    status: "completed",
    duration: 10000,
  });
  const text = "教".repeat(20000);
  await Segment.insertMany(
    Array.from({ length: 100 }, (_, i) => ({
      course: String(c._id),
      video: String(v._id),
      start: i * 50,
      end: i * 50 + 40,
      text,
    })),
  );
  const originalFetch = global.fetch;
  process.env.GEMINI_API_KEY = "budget-contract";
  let providerCalls = 0;
  global.fetch = async (url, options) => {
    if (!String(url).startsWith("https://generativelanguage.googleapis.com"))
      return originalFetch(url, options);
    providerCalls++;
    return new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: "A short script" }] } }],
      }),
      { status: 200 },
    );
  };
  try {
    const result = await api("/courses/" + c._id + "/scripts", teacher, {
      topic: "Budget",
    });
    assert.equal(result.status, 422);
    assert.equal(providerCalls, 0);
    assert.equal(await Script.countDocuments({ course: String(c._id) }), 0);
    const evidence = Array.from({ length: 100 }, (_, i) => ({
      segment: String(new mongoose.Types.ObjectId()),
      video: String(v._id),
      title: "Long original",
      start: i * 50,
      end: i * 50 + 40,
      text,
    }));
    const legacy = await Script.create({
      course: String(c._id),
      author: String(teacher._id),
      topic: "Oversized legacy",
      evidence,
      text: "Original short text",
      status: "draft",
      version: 1,
    });
    const reviewed = await api(
      "/scripts/" + legacy._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    );
    assert.equal(reviewed.status, 422);
    assert.equal((await Script.findById(legacy._id)).version, 1);
    const hugeLegacyId = new mongoose.Types.ObjectId();
    await Script.collection.insertOne({
      _id: hugeLegacyId,
      course: String(c._id),
      author: String(teacher._id),
      topic: "Large legacy text",
      evidence: [],
      text: "教".repeat(100000),
      status: "revision_requested",
      version: 1,
      note: "",
    });
    const regenerated = await api(
      "/scripts/" + hugeLegacyId + "/revise",
      teacher,
      { version: 1, mode: "gemini" },
    );
    assert.equal(regenerated.status, 422);
    assert.equal(
      providerCalls,
      0,
      "oversized recoverable legacy text must fail before generation",
    );
    const reasonable = await make();
    let current = reasonable;
    for (let i = 1; i < 40; i++)
      current = (
        await api("/scripts/" + reasonable._id + "/restore", teacher, {
          version: current.version,
          restoreVersion: 1,
        })
      ).script;
    assert.equal(current.history.length, 40);
    assert.ok(
      BSON.calculateObjectSize(
        (await Script.findById(reasonable._id)).toObject(),
      ) <
        16 * 1024 * 1024,
    );
  } finally {
    global.fetch = originalFetch;
    delete process.env.GEMINI_API_KEY;
  }
});

test("a committed rejection retries its durable author notification exactly once after storage failure", async () => {
  let s = await make();
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    )
  ).script;
  const title = "Notice-" + s._id;
  const short = await Short.create({
    course: String(course._id),
    script: s._id,
    scriptVersion: s.version,
    title,
    status: "approved",
    version: 1,
  });
  const originalCreate = Notification.create,
    originalUpdate = Notification.collection.updateOne;
  let failed = false;
  const interrupt = () => {
    if (!failed) {
      failed = true;
      throw Error("injected notification interruption");
    }
  };
  Notification.create = async function (...args) {
    interrupt();
    return originalCreate.apply(this, args);
  };
  Notification.collection.updateOne = async function (...args) {
    interrupt();
    return originalUpdate.apply(this, args);
  };
  try {
    const request = { version: 1, status: "rejected", note: "Review again" };
    assert.equal(
      (await api("/shorts/" + short._id, teacher, request, "PATCH")).status,
      500,
    );
    assert.equal((await Short.findById(short._id)).status, "rejected");
    const retry = await api("/shorts/" + short._id, teacher, request, "PATCH");
    assert.equal(retry.status, 200);
    assert.equal(
      (await api("/shorts/" + short._id, teacher, request, "PATCH")).status,
      409,
    );
    const notices = await Notification.find({
      user: String(teacher._id),
      title: { $regex: title },
    });
    assert.equal(notices.length, 1);
  } finally {
    Notification.create = originalCreate;
    Notification.collection.updateOne = originalUpdate;
  }
});

test("persisted script lease rejects a second worker without releasing its ownership and recovers an expired owner", async () => {
  const s = await make();
  const key = new mongoose.Types.ObjectId(s._id);
  await Script.collection.updateOne(
    { _id: key },
    {
      $set: {
        flywheelLock: {
          owner: "other-worker",
          until: new Date(Date.now() + 60000),
        },
      },
    },
  );
  assert.equal(
    (await api("/scripts/" + s._id + "/discard", teacher, { version: 1 }))
      .status,
    409,
  );
  assert.equal(
    (await Script.collection.findOne({ _id: key })).flywheelLock.owner,
    "other-worker",
  );
  await Script.collection.updateOne(
    { _id: key },
    { $set: { "flywheelLock.until": new Date(Date.now() - 1) } },
  );
  assert.equal(
    (await api("/scripts/" + s._id + "/discard", teacher, { version: 1 }))
      .status,
    200,
  );
  assert.equal(
    (await Script.collection.findOne({ _id: key })).flywheelLock,
    undefined,
  );
});

test("a publication that loses persisted script ownership cannot commit or release the replacement worker", async () => {
  let s = await make();
  s = (
    await api(
      "/scripts/" + s._id,
      teacher,
      { version: 1, status: "approved" },
      "PATCH",
    )
  ).script;
  const short = await Short.create({
    course: String(course._id),
    script: s._id,
    scriptVersion: s.version,
    title: "Fenced",
    youtubeId: "abcdefghijk",
    status: "approved",
    version: 1,
  });
  const originalFetch = global.fetch;
  process.env.YOUTUBE_API_KEY = "fence-contract";
  let release, entered;
  const started = new Promise((resolve) => (entered = resolve));
  global.fetch = async (url, options) => {
    if (!String(url).startsWith("https://www.googleapis.com/youtube/"))
      return originalFetch(url, options);
    entered();
    await new Promise((resolve) => (release = resolve));
    return new Response(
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
    );
  };
  const key = new mongoose.Types.ObjectId(s._id);
  try {
    const pending = api(
      "/shorts/" + short._id,
      teacher,
      { version: 1, status: "published" },
      "PATCH",
    );
    await started;
    await Script.collection.updateOne(
      { _id: key },
      {
        $set: {
          status: "draft",
          version: 3,
          flywheelLock: {
            owner: "replacement-worker",
            until: new Date(Date.now() + 60000),
          },
        },
      },
    );
    release();
    assert.equal((await pending).status, 409);
    assert.equal((await Short.findById(short._id)).status, "approved");
    assert.equal(
      (await Script.collection.findOne({ _id: key })).flywheelLock.owner,
      "replacement-worker",
    );
  } finally {
    release?.();
    global.fetch = originalFetch;
    delete process.env.YOUTUBE_API_KEY;
    await Script.collection.updateOne(
      { _id: key },
      { $unset: { flywheelLock: "" } },
    );
  }
});

test("scripts from an AI-answered question carry the answer sentence that cites each source", async () => {
  const answered = await Message.create({
    course: String(course._id),
    user: String(student._id),
    requestId: "q-answered",
    question: "What does normalization do?",
    mode: "gemini",
    answer: "Normalization removes duplicated facts [1]. It is applied step by step [1, 2]；unrelated [9]。",
    citations: [{ video: String(video._id), start: 10, end: 30, text: segment.text }],
  });
  const r = await api("/courses/" + course._id + "/scripts", teacher, {
    topic: "What does normalization do?",
    questionId: String(answered._id),
    mode: "extractive",
  });
  assert.equal(r.status, 201, JSON.stringify(r));
  assert.equal(r.script.evidence.length, 1);
  assert.equal(r.script.evidence[0].point, "Normalization removes duplicated facts");
  assert.equal(r.script.evidence[0].pointBy, "ai-answer");
  assert.equal(r.script.evidence[0].text, segment.text, "original text is untouched");
  assert.match(r.script.text, /重點：Normalization removes duplicated facts/);
  // Original-text answers never become points.
  const plain = await make();
  assert.equal(plain.evidence.some((e) => "point" in e), false);
});

test("lesson-mode scripts store the AI mini-lesson with the reviewable text and history", async () => {
  const original = global.fetch;
  process.env.GEMINI_API_KEY = "lesson-flow";
  const lessonJSON = {
    sufficient: true, title: "正規化", hook: "資料為什麼會重複？",
    steps: [
      { heading: "重複的問題", say: "正規化可以減少重複資料。", kind: "bullets", items: ["減少重複"], sources: [1] },
      { heading: "怎麼做", say: "依規則拆表。", kind: "flow", items: ["找重複", "拆表"], sources: [1] },
    ],
    summary: ["減少重複"], quiz: { question: "正規化減少什麼？", options: ["重複", "速度", "顏色"], answer: 0, explain: "減少重複資料。" },
  };
  global.fetch = async (url, init) =>
    String(url).startsWith("https://generativelanguage.googleapis.com")
      ? new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(lessonJSON) }] } }] }), { status: 200 })
      : original(url, init);
  try {
    const r = await api("/courses/" + course._id + "/scripts", teacher, { topic: "Why normalize?", questionId: String(question._id), mode: "lesson" });
    assert.equal(r.status, 201, JSON.stringify(r));
    assert.equal(r.script.mode, "lesson");
    assert.equal(r.script.lesson.steps.length, 2);
    assert.equal(r.script.lesson.quiz.answer, 0);
    assert.match(r.script.text, /AI 教學影片腳本/);
    const listed = (await api("/courses/" + course._id + "/scripts")).scripts.find((s) => s._id === r.script._id);
    assert.equal(listed.history[0].lesson.title, "正規化");

    // AI narration: only for the approved version, one TTS call shared by retries.
    const voice = (version) => fetch(base + "/scripts/" + r.script._id + "/narration", {
      method: "POST",
      headers: { Authorization: "Bearer " + token(teacher), "Content-Type": "application/json" },
      body: JSON.stringify({ version }),
    });
    assert.equal((await voice(r.script.version)).status, 409, "drafts cannot be narrated");
    const approved = await api("/scripts/" + r.script._id, teacher, { status: "approved", version: r.script.version }, "PATCH");
    assert.equal(approved.status, 200, JSON.stringify(approved));
    const calls = [];
    const pcm = Buffer.alloc(24000 * 2);
    global.fetch = async (url, init) => {
      if (!String(url).startsWith("https://generativelanguage.googleapis.com")) return original(url, init);
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/L16;codec=pcm;rate=24000", data: pcm.toString("base64") } }] } }] }), { status: 200 });
    };
    const first = await voice(approved.script.version);
    assert.equal(first.status, 200, await first.clone().text());
    assert.equal(first.headers.get("content-type"), "audio/wav");
    const wav = Buffer.from(await first.arrayBuffer());
    assert.equal(wav.toString("ascii", 0, 4), "RIFF", "headerless PCM is wrapped as WAV");
    assert.equal(wav.length, 44 + pcm.length);
    assert.equal((await voice(approved.script.version)).status, 200);
    assert.equal(calls.length, 1, "preview and render share one TTS call");
    assert.match(calls[0].url, /gemini-3\.8-flash-tts:generateContent$/);
    assert.deepEqual(calls[0].body.generationConfig.responseModalities, ["AUDIO"]);
    const spoken = calls[0].body.contents[0].parts[0].text;
    assert.match(spoken, /同學問：Why normalize\?/);
    assert.match(spoken, /正規化可以減少重複資料。/);
    assert.match(spoken, /答案是 A/);
    assert.equal((await voice(approved.script.version)).headers.get("x-narration-lines"), String(spoken.split("\n\n").length));
  } finally {
    global.fetch = original;
    delete process.env.GEMINI_API_KEY;
  }
});

test("teachers can tuck a script away and bring it back; nothing is deleted", async () => {
  const s = await make();
  const hidden = await api("/scripts/" + s._id + "/hidden", teacher, { hidden: true });
  assert.equal(hidden.status, 200, JSON.stringify(hidden));
  assert.equal(hidden.script.hidden, true);
  assert.equal(hidden.script.version, s.version, "tucking away is not a new script version");
  const listed = (await api("/courses/" + course._id + "/scripts")).scripts.find((x) => x._id === s._id);
  assert.equal(listed.hidden, true, "still listed so it can be restored");
  assert.equal((await api("/scripts/" + s._id + "/hidden", teacher, { hidden: "yes" })).status, 400);
  assert.equal((await api("/scripts/" + s._id + "/hidden", teacher, { hidden: false })).script.hidden, false);
  assert.ok(await Script.exists({ _id: s._id }));
});
