import mongoose from "mongoose";
import crypto from "node:crypto";
import multer from "multer";
import {
  User,
  Course,
  Enrollment,
  Video,
  Segment,
  Message,
  Notification,
} from "./models.js";
import { Script, Short, ShortMedia } from "./extension-models.js";
import { wrap, fail, staff } from "./auth.js";
import { courseAccess } from "./courses.js";
import { generateLesson } from "./lesson.js";
import { generateNarration, narrationLines } from "./narration.js";
import {
  generateScript,
  parseYouTube,
  verifyYouTubePlayable,
} from "./providers.js";
const id = (value) => {
  if (!mongoose.isValidObjectId(value)) fail(400, "識別碼格式無效");
  return String(value);
};
const bounded = (value, label, max) => {
  if (typeof value !== "string" || !value.trim() || value.length > max)
    fail(400, `${label}為必填且不得超過 ${max} 字元`);
  return value.trim();
};
const version = (value) => {
  if (!Number.isInteger(value) || value < 1) fail(400, "版本無效");
  return value;
};
// A single free-host process queues operations locally; the persisted ownership
// lease also fences a second process or a restarted worker. Providers already
// time out within 45s; the five-minute lease leaves room for database I/O.
const scriptOperations = new Map();
const leaseMs = 5 * 60 * 1000;
async function withScriptLock(key, operation) {
  key = id(key);
  const previous = scriptOperations.get(key) || Promise.resolve();
  let release;
  const queued = new Promise((resolve) => {
    release = resolve;
  });
  scriptOperations.set(key, queued);
  await previous;
  const owner = crypto.randomUUID(),
    objectId = new mongoose.Types.ObjectId(key);
  let acquired = false;
  try {
    const now = new Date();
    const lock = await Script.collection.updateOne(
      {
        _id: objectId,
        $or: [
          { flywheelLock: { $exists: false } },
          { "flywheelLock.until": { $lte: now } },
        ],
      },
      {
        $set: {
          flywheelLock: { owner, until: new Date(now.getTime() + leaseMs) },
        },
      },
    );
    if (!lock.matchedCount) {
      if (!(await Script.exists({ _id: objectId }))) fail(404, "找不到腳本");
      fail(409, "腳本正在處理，請稍後重試");
    }
    acquired = true;
    const guard = async (expected) => {
      const filter = {
        _id: objectId,
        "flywheelLock.owner": owner,
        "flywheelLock.until": { $gt: new Date() },
      };
      if (expected) Object.assign(filter, expected);
      const result = await Script.collection.updateOne(filter, {
        $set: { "flywheelLock.until": new Date(Date.now() + leaseMs) },
      });
      if (!result.matchedCount) fail(409, "核准腳本已異動，請重新載入");
    };
    return await operation({ owner, guard });
  } finally {
    try {
      if (acquired)
        await Script.collection.updateOne(
          { _id: objectId, "flywheelLock.owner": owner },
          { $unset: { flywheelLock: "" } },
        );
    } finally {
      release();
      if (scriptOperations.get(key) === queued) scriptOperations.delete(key);
    }
  }
}
// Reserve space for forty complete snapshots, including UTF-8 source text,
// generated text and notes, comfortably below MongoDB's 16 MiB BSON limit.
const maxEvidenceBytes = 96 * 1024;
const maxSnapshotBytes = 192 * 1024;
const maxScriptBytes = 12 * 1024 * 1024;
const bsonSize = (value) => mongoose.mongo.BSON.calculateObjectSize(value);
function evidenceBudget(evidence) {
  if (bsonSize({ evidence }) > maxEvidenceBytes)
    fail(422, "來源總量過大，請選擇較少的來源片段");
}
function scriptBudget(value) {
  evidenceBudget(value.evidence || []);
  const history = value.history || [];
  for (const saved of [...history, snapshot(value)]) {
    evidenceBudget(saved.evidence || []);
    if (bsonSize(saved) > maxSnapshotBytes)
      fail(422, "腳本版本內容過大，請建立較精簡的新腳本");
  }
  if (
    bsonSize(value) + Math.max(0, 40 - history.length) * maxSnapshotBytes >
    maxScriptBytes
  )
    fail(422, "腳本與版本紀錄過大，請建立較精簡的新腳本");
}
const snapshot = (s, at = new Date()) => ({
  version: s.version,
  topic: s.topic,
  evidence: s.evidence,
  text: s.text,
  ...(s.lesson ? { lesson: s.lesson } : {}),
  status: s.status,
  note: s.note || "",
  mode: s.mode || "gemini",
  at,
});
const historyOf = (s) =>
  s.history?.length
    ? [...s.history]
    : [snapshot(s, s.updatedAt || s.createdAt || new Date())];
function scriptJSON(s) {
  const value = s.toObject();
  value.history = historyOf(s);
  delete value.flywheelLock;
  return value;
}
async function scriptAccess(user, key) {
  const s = await Script.findById(id(key)).select("-flywheelLock");
  if (!s) fail(404, "找不到腳本");
  await courseAccess(user, s.course);
  return s;
}
async function shortAccess(user, key) {
  const s = await Short.findById(id(key));
  if (!s) fail(404, "找不到短片");
  await courseAccess(user, s.course);
  return s;
}
async function sourceScope(course) {
  const videos = await Video.find({ $or: [{ course }, { courses: course }] })
    .select("_id title duration youtubeId path")
    .lean();
  const segments = await Segment.find({
    video: { $in: videos.map((v) => String(v._id)) },
  })
    .select("-embedding")
    .sort({ video: 1, start: 1 })
    .lean();
  return { videos, segments };
}
// Historical citations have no segment ID. Match exact source text in the same
// mounted video so teacher timestamp corrections retain the question's evidence.
function resolvedSegments(message, segments) {
  const result = new Map();
  for (const c of message.citations || []) {
    const candidates = segments.filter((s) => s.video === String(c.video));
    const explicit = c.segment || c.segmentId;
    let match = explicit
      ? candidates.find(
          (s) =>
            String(s._id) === String(explicit) &&
            (!c.text || s.text === c.text),
        )
      : null;
    if (!match && typeof c.text === "string") {
      const same = candidates.filter((s) => s.text === c.text);
      match =
        same.find((s) => s.start === c.start && s.end === c.end) ||
        (same.length === 1 ? same[0] : null);
    }
    if (match) result.set(String(match._id), match);
  }
  return [...result.values()];
}
async function studentQuestions(course) {
  const users = await User.find({ role: "student" }).select("_id");
  return Message.find({
    course,
    user: { $in: users.map((u) => String(u._id)) },
  })
    .sort({ createdAt: 1 })
    .lean();
}
// Pair each cited segment with the sentence of the student's AI answer that
// cites it ("[2]" -> citations[1]), so a short can follow the answer. Original
// text answers (extractive mode) and old "[S11]" answers yield no points.
function answerPoints(q, segments) {
  const points = new Map();
  if (!q || q.mode === "extractive" || typeof q.answer !== "string") return points;
  const sentences = q.answer.split(/(?<=[。！？!?；;]|\.\s)/);
  for (const sentence of sentences) {
    const refs = [...sentence.matchAll(/\[(\d+(?:\s*[,，、]\s*\d+)*)\]/g)].flatMap((m) => m[1].match(/\d+/g).map(Number));
    const text = sentence.replace(/\s*\[(\d+(?:\s*[,，、]\s*\d+)*)\]/g, "").replace(/[。！？!?；;，,.\s]+$/, "").trim();
    if (!text) continue;
    for (const n of refs) {
      const c = (q.citations || [])[n - 1];
      const seg = c && resolvedSegments({ citations: [c] }, segments)[0];
      if (seg && !points.has(String(seg._id))) points.set(String(seg._id), text.slice(0, 200));
    }
  }
  return points;
}
function evidenceOf(segments, videos, points = new Map()) {
  return segments.map((s) => ({
    segment: String(s._id),
    video: s.video,
    title: videos.find((v) => String(v._id) === s.video)?.title || "課程影片",
    start: s.start,
    end: s.end,
    text: s.text,
    ...(points.has(String(s._id)) ? { point: points.get(String(s._id)), pointBy: "ai-answer" } : {}),
  }));
}
async function scriptText(topic, evidence, mode) {
  evidenceBudget(evidence);
  if (mode === "extractive")
    return bounded(
      (evidence.some((s) => s.point)
        ? "原文複習腳本（重點取自學生提問的 AI 回答，原文未改寫）\n"
        : "原文複習腳本（僅引用來源，未使用生成式 AI）\n") +
        topic +
        "\n" +
        evidence
          .map(
            (s, i) =>
              `[${i + 1}] ${s.point ? `重點：${s.point}\n原文：` : ""}${s.text}\n來源：${s.title || "課程影片"} ${s.start}–${s.end} 秒`,
          )
          .join("\n"),
      "腳本",
      20000,
    );
  if (mode !== undefined && mode !== "gemini") fail(400, "腳本模式無效");
  return bounded(
    (await generateScript({ topic, evidence })).script,
    "腳本",
    20000,
  );
}
// Text for review plus, in "lesson" mode, the structured AI mini-lesson.
async function scriptContent(topic, evidence, mode) {
  if (mode === "lesson") {
    evidenceBudget(evidence);
    const { lesson, text } = await generateLesson({ topic, evidence });
    return { text: bounded(text, "腳本", 20000), lesson };
  }
  return { text: await scriptText(topic, evidence, mode), lesson: null };
}
async function mutateScript(script, expected, changes) {
  version(expected);
  if (script.version !== expected) fail(409, "腳本已異動，請重新載入");
  scriptBudget(script.toObject());
  return withScriptLock(script._id, async ({ owner }) => {
    version(expected);
    const current = await Script.findById(script._id).select("-flywheelLock");
    if (
      !current ||
      current.version !== expected ||
      current.status !== script.status
    )
      fail(409, "腳本已異動，請重新載入");
    scriptBudget(current.toObject());
    const history = historyOf(current);
    if (history.length >= 40) fail(409, "腳本已達 40 個版本，請建立新腳本");
    const next = { ...current.toObject(), ...changes, version: expected + 1 };
    history.push(snapshot(next));
    scriptBudget({ ...next, history });
    const updated = await Script.findOneAndUpdate(
      {
        _id: script._id,
        version: expected,
        status: script.status,
        "flywheelLock.owner": owner,
        "flywheelLock.until": { $gt: new Date() },
      },
      { $set: { ...changes, history }, $inc: { version: 1 } },
      { returnDocument: "after", runValidators: true },
    ).select("-flywheelLock");
    if (!updated) fail(409, "腳本已異動，請重新載入");
    return updated;
  });
}
const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1000 },
});
// Read the bounded EBML header rather than accepting any Matroska/EBML file.
function webmHeader(data) {
  if (
    data.length < 8 ||
    !data.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
  )
    return false;
  const vint = (offset, keepMarker = false) => {
    const first = data[offset];
    if (!first) return null;
    let width = 1,
      mask = 0x80;
    while (width <= 8 && !(first & mask)) {
      width++;
      mask >>= 1;
    }
    if (width > 8 || offset + width > data.length) return null;
    let value = keepMarker ? first : first & (mask - 1);
    for (let n = 1; n < width; n++) value = value * 256 + data[offset + n];
    return Number.isSafeInteger(value) ? { width, value } : null;
  };
  const size = vint(4);
  if (!size || size.value > 4096) return false;
  let offset = 4 + size.width;
  const end = offset + size.value;
  if (end > data.length) return false;
  while (offset < end) {
    const tag = vint(offset, true);
    if (!tag || tag.width > 4) return false;
    offset += tag.width;
    const length = vint(offset);
    if (!length) return false;
    offset += length.width;
    if (offset + length.value > end) return false;
    if (tag.value === 0x4282)
      return data.toString("ascii", offset, offset + length.value) === "webm";
    offset += length.value;
  }
  return false;
}
function videoMime(data) {
  if (webmHeader(data)) return "video/webm";
  if (
    data.length >= 16 &&
    data.readUInt32BE(0) >= 16 &&
    data.readUInt32BE(0) <= data.length &&
    data.readUInt32BE(0) % 4 === 0 &&
    data.toString("ascii", 4, 8) === "ftyp" &&
    ["isom", "iso2", "mp41", "mp42", "avc1", "M4V ", "dash"].includes(
      data.toString("ascii", 8, 12),
    )
  )
    return "video/mp4";
  fail(400, "僅支援有效 WebM 或 MP4 影片");
}
function shortJSON(short) {
  const plain = short.toObject ? short.toObject() : { ...short };
  delete plain.renderKey;
  delete plain.rejectionNotice;
  if (plain.mediaKind === "generated")
    plain.mediaUrl = "/api/v1/shorts/" + plain._id + "/media";
  return plain;
}
// The outbox is committed with the rejection itself. Retrying a failed
// rejection flushes the same notification ID before returning the final state.
async function rejectionNotification(short) {
  const stored = await Short.collection.findOne(
    { _id: short._id },
    { projection: { rejectionNotice: 1 } },
  );
  const notice = stored?.rejectionNotice;
  if (!notice?.pending) return false;
  const notificationId = new mongoose.Types.ObjectId(notice.notification);
  await Notification.collection.updateOne(
    { _id: notificationId },
    {
      $setOnInsert: {
        user: notice.user,
        course: notice.course,
        title: notice.title,
        read: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true },
  );
  await Short.collection.updateOne(
    { _id: short._id, "rejectionNotice.notification": notice.notification },
    { $set: { "rejectionNotice.pending": false } },
  );
  return true;
}
export function flywheelRoutes(r) {
  r.get(
    "/courses/:id/hotspots",
    staff,
    wrap(async (req, res) => {
      const course = id(req.params.id);
      await courseAccess(req.user, course);
      const { videos, segments } = await sourceScope(course);
      const questions = await studentQuestions(course);
      const counts = new Map(),
        perVideo = new Map(),
        groups = new Map();
      for (const q of questions) {
        const hits = resolvedSegments(q, segments);
        for (const s of hits)
          counts.set(String(s._id), (counts.get(String(s._id)) || 0) + 1);
        for (const v of new Set(hits.map((s) => s.video)))
          perVideo.set(v, (perVideo.get(v) || 0) + 1);
        if (hits.length) {
          const key = (q.question || "").trim().toLocaleLowerCase();
          let c = groups.get(key);
          if (!c) {
            c = {
              questionId: String(q._id),
              question: q.question,
              count: 0,
              segmentIds: [],
            };
            groups.set(key, c);
          }
          c.count++;
          c.segmentIds = [
            ...new Set([...c.segmentIds, ...hits.map((s) => String(s._id))]),
          ];
        }
      }
      res.json({
        videos: videos.map((v) => ({
          id: String(v._id),
          title: v.title,
          duration: v.duration,
          // Lets the lecture-style short show the cited footage.
          youtubeId: v.youtubeId || undefined,
          hasMedia: Boolean(v.path),
          questionCount: perVideo.get(String(v._id)) || 0,
          segments: segments
            .filter((s) => s.video === String(v._id))
            .map((s) => ({
              id: String(s._id),
              start: s.start,
              end: s.end,
              text: s.text,
              count: counts.get(String(s._id)) || 0,
            })),
        })),
        candidates: [...groups.values()].sort((a, b) => b.count - a.count),
        totalQuestions: questions.length,
      });
    }),
  );
  r.get(
    "/courses/:id/scripts",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, id(req.params.id));
      res.json({
        scripts: (
          await Script.find({ course: req.params.id }).sort({ createdAt: -1 })
        ).map(scriptJSON),
        shorts: (
          await Short.find({ course: req.params.id }).sort({ createdAt: -1 })
        ).map(shortJSON),
      });
    }),
  );
  r.post(
    "/courses/:id/scripts",
    staff,
    wrap(async (req, res) => {
      const course = id(req.params.id);
      await courseAccess(req.user, course);
      const topic = bounded(req.body.topic, "腳本主題", 300);
      const scope = await sourceScope(course);
      let segments,
        points = new Map();
      if (req.body.questionId) {
        const q = await Message.findOne({
          _id: id(req.body.questionId),
          course,
        }).lean();
        const user =
          q && (await User.findOne({ _id: q.user, role: "student" }));
        segments = user ? resolvedSegments(q, scope.segments) : [];
        if (user) points = answerPoints(q, scope.segments);
      } else {
        // Legacy manual topics may predate video records; retain their existing source path.
        segments = scope.segments.length
          ? scope.segments.slice(0, 100)
          : await Segment.find({ course })
              .sort({ video: 1, start: 1 })
              .limit(100)
              .lean();
      }
      if (!segments.length) fail(422, "課程尚無可引用逐字稿或問題來源已失效");
      const evidence = evidenceOf(segments, scope.videos, points),
        mode = req.body.mode || "gemini",
        { text, lesson } = await scriptContent(topic, evidence, mode);
      const initial = {
        course,
        author: String(req.user._id),
        topic,
        evidence,
        text,
        ...(lesson ? { lesson } : {}),
        mode,
        status: "draft",
        version: 1,
        note: "",
      };
      const complete = { ...initial, history: [snapshot(initial)] };
      scriptBudget(complete);
      const script = await Script.create(complete);
      res.status(201).json({ script });
    }),
  );
  r.patch(
    "/scripts/:id",
    staff,
    wrap(async (req, res) => {
      const s = await scriptAccess(req.user, req.params.id);
      if (!["approved", "revision_requested"].includes(req.body.status))
        fail(400, "審核狀態無效");
      version(req.body.version);
      if (s.status !== "draft") fail(409, "腳本狀態或版本不符");
      const note = req.body.note
        ? bounded(req.body.note, "審核備註", 3000)
        : "";
      res.json({
        script: await mutateScript(s, req.body.version, {
          status: req.body.status,
          note,
        }),
      });
    }),
  );
  r.post(
    "/scripts/:id/revise",
    staff,
    wrap(async (req, res) => {
      const s = await scriptAccess(req.user, req.params.id);
      version(req.body.version);
      if (s.version !== req.body.version || s.status !== "revision_requested")
        fail(409, "腳本狀態或版本不符");
      scriptBudget(s.toObject());
      const mode = req.body.mode || s.mode || "gemini";
      const { text, lesson } = await scriptContent(
        s.topic + "；審核修訂要求：" + (s.note || ""),
        s.evidence,
        mode,
      );
      res.json({
        script: await mutateScript(s, req.body.version, {
          status: "draft",
          text,
          lesson,
          mode,
        }),
      });
    }),
  );
  r.post(
    "/shorts/:id/hidden",
    staff,
    wrap(async (req, res) => {
      const s = await shortAccess(req.user, req.params.id);
      if (typeof req.body.hidden !== "boolean") fail(400, "請指定是否收起");
      const updated = await Short.findByIdAndUpdate(
        s._id,
        { $set: { hidden: req.body.hidden } },
        { returnDocument: "after" },
      );
      res.json({ short: shortJSON(updated) });
    }),
  );
  r.post(
    "/scripts/:id/hidden",
    staff,
    wrap(async (req, res) => {
      const s = await scriptAccess(req.user, req.params.id);
      if (typeof req.body.hidden !== "boolean") fail(400, "請指定是否收起");
      const updated = await Script.findByIdAndUpdate(
        s._id,
        { $set: { hidden: req.body.hidden } },
        { returnDocument: "after" },
      ).select("-flywheelLock");
      res.json({ script: scriptJSON(updated) });
    }),
  );
  r.post(
    "/scripts/:id/restore",
    staff,
    wrap(async (req, res) => {
      const s = await scriptAccess(req.user, req.params.id);
      version(req.body.restoreVersion);
      const saved = historyOf(s).find(
        (h) => h.version === req.body.restoreVersion,
      );
      if (!saved) fail(404, "找不到此腳本版本");
      const text = bounded(saved.text, "腳本", 20000);
      res.json({
        script: await mutateScript(s, req.body.version, {
          topic: saved.topic || s.topic,
          evidence: saved.evidence || s.evidence,
          text,
          lesson: saved.lesson || null,
          mode: saved.mode || "gemini",
          status: "draft",
          note: saved.note || "",
        }),
      });
    }),
  );
  r.post(
    "/scripts/:id/discard",
    staff,
    wrap(async (req, res) => {
      const s = await scriptAccess(req.user, req.params.id);
      if (s.status === "discarded") fail(409, "腳本已丟棄");
      res.json({
        script: await mutateScript(s, req.body.version, {
          status: "discarded",
        }),
      });
    }),
  );
  r.post(
    "/scripts/:id/narration",
    staff,
    wrap(async (req, res) => {
      const s = await scriptAccess(req.user, req.params.id);
      if (Number(req.body.version) !== s.version || s.status !== "approved")
        fail(409, "須使用目前核准的腳本版本");
      if (s.mode !== "lesson" || !s.lesson) fail(400, "只有 AI 教學影片腳本可以加 AI 旁白");
      const lines = narrationLines(s.topic, s.lesson);
      const audio = await generateNarration({ key: `${s._id}:${s.version}`, lines });
      res.set("Content-Type", "audio/wav");
      res.set("Cache-Control", "private, no-store");
      res.set("X-Narration-Lines", String(lines.length));
      res.send(audio);
    }),
  );
  r.post(
    "/scripts/:id/rendered-shorts",
    staff,
    mediaUpload.single("video"),
    wrap(async (req, res) =>
      withScriptLock(req.params.id, async ({ guard }) => {
        const s = await scriptAccess(req.user, req.params.id);
        const v = Number(req.body.version);
        if (!Number.isInteger(v) || v !== s.version || s.status !== "approved")
          fail(409, "須使用目前核准的腳本版本");
        if (
          req.body.rightsConfirmed !== "true" ||
          req.body.disclosureConfirmed !== "true"
        )
          fail(400, "請確認素材權利與內容揭露");
        if (!req.file) fail(400, "請提供複習影片");
        const mime = videoMime(req.file.buffer),
          title = bounded(req.body.title, "短片標題", 200);
        const hash = crypto
            .createHash("sha256")
            .update(req.file.buffer)
            .digest("hex"),
          renderKey = `${s._id}:${v}:${hash}`;
        const existing = await Short.findOne({ renderKey });
        if (existing) {
          if (await ShortMedia.exists({ short: String(existing._id) })) {
            await guard({ version: v, status: "approved" });
            return res.status(200).json({ short: shortJSON(existing) });
          }
          // Recover an interrupted legacy upload that never acquired durable bytes.
          await Short.deleteOne({ _id: existing._id, renderKey });
        }
        const shortId = new mongoose.Types.ObjectId();
        let created = false;
        try {
          // No Short exists until its bytes are durable. Listings and retries can
          // therefore never return a pending record, even if this write fails.
          await ShortMedia.create({
            short: String(shortId),
            course: s.course,
            mime,
            data: req.file.buffer,
          });
          await guard({ version: v, status: "approved" });
          const short = await Short.create({
            _id: shortId,
            course: s.course,
            script: String(s._id),
            scriptVersion: v,
            title,
            mediaKind: "generated",
            mime,
            size: req.file.size,
            duration: 30,
            renderKey,
            rightsConfirmed: true,
            disclosureConfirmed: true,
          });
          created = true;
          return res.status(201).json({ short: shortJSON(short) });
        } finally {
          if (!created) await ShortMedia.deleteOne({ short: String(shortId) });
        }
      }),
    ),
  );
  r.post(
    "/scripts/:id/shorts",
    staff,
    wrap(async (req, res) =>
      withScriptLock(req.params.id, async ({ guard }) => {
        const s = await scriptAccess(req.user, req.params.id),
          youtubeId = parseYouTube(req.body.youtubeUrl);
        if (s.status !== "approved") fail(409, "須先核准腳本");
        if (
          req.body.externalProductionConfirmed !== true ||
          req.body.rightsConfirmed !== true ||
          req.body.disclosureConfirmed !== true
        )
          fail(400, "請確認外部製作、素材權利與 AI 內容揭露");
        await verifyYouTubePlayable(youtubeId);
        await guard({ version: s.version, status: "approved" });
        const short = await Short.create({
          course: s.course,
          script: String(s._id),
          scriptVersion: s.version,
          title: bounded(req.body.title, "短片標題", 200),
          youtubeId,
          externalProductionConfirmed: true,
          rightsConfirmed: true,
          disclosureConfirmed: true,
        });
        res.status(201).json({ short: shortJSON(short) });
      }),
    ),
  );
  r.patch(
    "/shorts/:id",
    staff,
    wrap(async (req, res) => {
      const initial = await shortAccess(req.user, req.params.id);
      return withScriptLock(initial.script, async ({ guard }) => {
        const s = await shortAccess(req.user, req.params.id),
          status = req.body.status;
        version(req.body.version);
        if (
          s.status === "rejected" &&
          status === "rejected" &&
          req.body.version === s.version - 1
        ) {
          await guard();
          if (await rejectionNotification(s))
            return res.json({ short: shortJSON(s) });
        }
        const permitted = {
          submitted: ["approved", "rejected"],
          approved: ["published", "rejected"],
          published: ["rejected"],
        };
        if (
          s.version !== req.body.version ||
          !permitted[s.status]?.includes(status)
        )
          fail(409, "短片狀態或版本不符，請重新載入");
        const script = await Script.findById(s.script);
        if (status === "published" || status === "approved") {
          if (
            !script ||
            script.status !== "approved" ||
            script.version !== s.scriptVersion
          )
            fail(409, "核准腳本已異動");
          if (s.mediaKind === "generated") {
            if (!(await ShortMedia.exists({ short: String(s._id) })))
              fail(409, "短片檔案不存在");
          } else if (status === "published")
            await verifyYouTubePlayable(s.youtubeId);
        }
        const update = {
          status,
          note: req.body.note ? bounded(req.body.note, "備註", 3000) : "",
        };
        if (status === "published") update.publishedAt = new Date();
        if (status === "rejected" && script?.author)
          update.rejectionNotice = {
            pending: true,
            notification: String(new mongoose.Types.ObjectId()),
            user: script.author,
            course: s.course,
            title: `短片「${s.title}」已退回${update.note ? "：" + update.note : ""}`,
          };
        await guard(
          status === "approved" || status === "published"
            ? { version: s.scriptVersion, status: "approved" }
            : undefined,
        );
        const updated = await Short.findOneAndUpdate(
          { _id: s._id, version: s.version, status: s.status },
          { $set: update, $inc: { version: 1 } },
          { returnDocument: "after", strict: false },
        );
        if (!updated) fail(409, "短片已異動");
        if (status === "rejected") await rejectionNotification(updated);
        res.json({ short: shortJSON(updated) });
      });
    }),
  );
  r.get(
    "/shorts/:id/media",
    wrap(async (req, res) => {
      const s = await shortAccess(req.user, req.params.id);
      if (req.user.role === "student" && s.status !== "published")
        fail(403, "短片尚未公開");
      const media = await ShortMedia.findOne({ short: String(s._id) }).select(
        "+data",
      );
      if (!media) fail(404, "找不到短片檔案");
      const bytes = media.data,
        length = bytes.length;
      res.set({
        "Content-Type": media.mime,
        "Cache-Control": "private, no-store",
        "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff",
      });
      const range = req.headers.range;
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match || (!match[1] && !match[2]))
          return res
            .status(416)
            .set("Content-Range", `bytes */${length}`)
            .end();
        let start = match[1]
            ? Number(match[1])
            : Math.max(0, length - Number(match[2])),
          end = match[1]
            ? match[2]
              ? Math.min(length - 1, Number(match[2]))
              : length - 1
            : length - 1;
        if (
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end) ||
          start < 0 ||
          start >= length ||
          end < start
        )
          return res
            .status(416)
            .set("Content-Range", `bytes */${length}`)
            .end();
        return res
          .status(206)
          .set({
            "Content-Range": `bytes ${start}-${end}/${length}`,
            "Content-Length": end - start + 1,
          })
          .send(bytes.subarray(start, end + 1));
      }
      res.set("Content-Length", length).send(bytes);
    }),
  );
  r.get(
    "/shorts",
    wrap(async (req, res) => {
      let courses;
      if (req.user.role === "admin")
        courses = await Course.find({ status: "published" });
      else if (req.user.role === "teacher")
        courses = await Course.find({
          teacher: String(req.user._id),
          status: "published",
        });
      else {
        const enrollments = await Enrollment.find({
          user: String(req.user._id),
          active: true,
        });
        courses = await Course.find({
          _id: { $in: enrollments.map((e) => e.course) },
          status: "published",
        });
      }
      const limit = Math.min(
        30,
        Math.max(1, Number.parseInt(req.query.limit, 10) || 12),
      );
      const query = {
        course: { $in: courses.map((c) => String(c._id)) },
        status: "published",
      };
      if (req.query.cursor) query._id = { $lt: id(req.query.cursor) };
      const shorts = await Short.find(query)
        .sort({ _id: -1 })
        .limit(limit + 1)
        .select(
          "-note -externalProductionConfirmed -rightsConfirmed -disclosureConfirmed",
        );
      const more = shorts.length > limit;
      shorts.splice(limit);
      res.json({
        shorts: shorts.map(shortJSON),
        nextCursor: more ? String(shorts.at(-1)._id) : null,
      });
    }),
  );
}
