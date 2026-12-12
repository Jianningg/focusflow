import { VideoReference, claimVideo } from "./video-references.js";
import mongoose from "mongoose";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { spawn } from "node:child_process";
import multer from "multer";
import {
  Course,
  Video,
  Segment,
  Message,
  Progress,
  Notification,
  Enrollment,
} from "./models.js";
import {
  Usage,
  QuestionRequest,
  Conversation,
  Faq,
  Batch,
  PipelineResult,
} from "./learning-models.js";
import { auth, staff, wrap, fail } from "./auth.js";
import { courseAccess } from "./courses.js";
import { validateQuestion, retrieve } from "./policy.js";
import { generateAnswer } from "./ai-provider.js";
import {
  embedTexts,
  embeddingsEnabled,
  cosine,
  embeddingModel,
} from "./embeddings.js";
import { semanticRetrieve } from "./retrieval.js";
import { transcribeYouTube } from "./transcribe-gemini.js";
const delay = promisify(setTimeout);
const uid = (user) => String(user._id);
const videoQuery = (course) => ({
  $or: [{ course: String(course) }, { courses: String(course) }],
});
const digest = (value) =>
  crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const validId = (id) => {
  if (!mongoose.isValidObjectId(id)) fail(404, "找不到資料");
  return id;
};
async function accessibleVideo(user, id) {
  const video = await Video.findById(validId(id));
  if (!video) fail(404, "找不到影片");
  const candidates = [video.course, ...(video.courses || [])];
  for (const course of candidates) {
    try {
      await courseAccess(user, course);
      return video;
    } catch (error) {
      if (error.status !== 403 && error.status !== 404) throw error;
    }
  }
  fail(403, "沒有此影片的存取權限");
}
async function waitForRequest(user, requestId, fingerprint) {
  for (let i = 0; i < 600; i++) {
    const record = await QuestionRequest.findOne({ user, requestId });
    if (record.fingerprint !== fingerprint)
      fail(409, "requestId 已用於不同的問題");
    if (record.state === "completed") {
      const message = await Message.findById(record.message);
      if (!message) fail(409, "此問題紀錄已移除");
      return { message, remaining: record.remaining };
    }
    if (record.state === "failed")
      fail(
        record.status || 503,
        record.error || "問題處理失敗，請使用新的 requestId 重試",
      );
    await delay(50);
  }
  fail(409, "問題仍在處理中，請稍後以相同 requestId 重試");
}
async function reserveGlobal(request) {
  const month = request.month,
    day = request.day,
    user = "__global__";
  try {
    await Usage.updateOne(
      { user },
      { $setOnInsert: { user, day, count: 0, month, monthCount: 0 } },
      { upsert: true },
    );
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
  const limit = Number(process.env.GLOBAL_MONTHLY_QUESTION_LIMIT || 10000);
  const usage = await Usage.findOneAndUpdate(
    {
      user,
      $expr: {
        $or: [{ $ne: ["$month", month] }, { $lt: ["$monthCount", limit] }],
      },
    },
    [
      {
        $set: {
          day,
          month,
          monthCount: {
            $cond: [
              { $eq: ["$month", month] },
              { $add: ["$monthCount", 1] },
              1,
            ],
          },
          reservations: {
            $concatArrays: [
              { $ifNull: ["$reservations", []] },
              [{ request: String(request._id), day, month }],
            ],
          },
        },
      },
    ],
    { updatePipeline: true, returnDocument: "after" },
  );
  if (!usage) fail(429, "全站本月提問配額已用完");
}
async function reserveQuota(user, request) {
  const now = new Date(),
    day = now.toISOString().slice(0, 10),
    month = day.slice(0, 7);
  await Usage.init();
  try {
    await Usage.updateOne(
      { user },
      { $setOnInsert: { user, day, count: 0, month, monthCount: 0 } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  const monthly = Number(process.env.MONTHLY_QUESTION_LIMIT || 150);
  const usage = await Usage.findOneAndUpdate(
    {
      user,
      $expr: {
        $and: [
          { $or: [{ $ne: ["$day", day] }, { $lt: ["$count", 5] }] },
          {
            $or: [
              { $ne: ["$month", month] },
              { $lt: ["$monthCount", monthly] },
            ],
          },
        ],
      },
    },
    [
      {
        $set: {
          day,
          count: {
            $cond: [{ $eq: ["$day", day] }, { $add: ["$count", 1] }, 1],
          },
          month,
          monthCount: {
            $cond: [
              { $eq: ["$month", month] },
              { $add: ["$monthCount", 1] },
              1,
            ],
          },
          reservations: {
            $concatArrays: [
              { $ifNull: ["$reservations", []] },
              [{ request: String(request._id), day, month }],
            ],
          },
        },
      },
    ],
    { returnDocument: "after", updatePipeline: true },
  );
  if (!usage) fail(429, "已達每日 5 次或本月提問上限");
  request.reserved = true;
  request.day = day;
  request.month = month;
  await request.save();
  await reserveGlobal(request);
  return 5 - usage.count;
}
async function releaseQuota(user, request) {
  // The reservation token and both counters change atomically in one Mongo document.
  const reservation = String(request._id);
  await Usage.updateMany(
    {
      user: { $in: [user, "__global__"] },
      "reservations.request": reservation,
    },
    [
      {
        $set: {
          count: {
            $cond: [
              { $eq: ["$day", request.day] },
              { $max: [0, { $subtract: ["$count", 1] }] },
              "$count",
            ],
          },
          monthCount: {
            $cond: [
              { $eq: ["$month", request.month] },
              { $max: [0, { $subtract: ["$monthCount", 1] }] },
              "$monthCount",
            ],
          },
          reservations: {
            $filter: {
              input: { $ifNull: ["$reservations", []] },
              as: "item",
              cond: { $ne: ["$$item.request", reservation] },
            },
          },
        },
      },
    ],
    { updatePipeline: true },
  );
  request.reserved = false;
}
export async function recoverQuestionRequests() {
  const stale = await QuestionRequest.find({
    state: "pending",
    createdAt: { $lt: new Date(Date.now() - 120000) },
  });
  for (const request of stale) {
    const saved = await Message.findOne({
      user: request.user,
      requestId: request.requestId,
    });
    if (saved) {
      const usage = await Usage.findOne({ user: request.user });
      await QuestionRequest.updateOne(
        { _id: request._id, state: "pending" },
        {
          $set: {
            state: "completed",
            message: String(saved._id),
            remaining: Math.max(0, 5 - (usage?.count || 0)),
          },
        },
      );
      await Usage.updateMany(
        { user: { $in: [request.user, "__global__"] } },
        { $pull: { reservations: { request: String(request._id) } } },
      );
    } else {
      const claimed = await QuestionRequest.findOneAndUpdate(
        { _id: request._id, state: "pending" },
        {
          $set: {
            state: "failed",
            status: 503,
            error: "問答處理曾中斷，已釋放預留配額，請使用新的 requestId",
          },
        },
        { returnDocument: "after" },
      );
      if (claimed) {
        const usage = await Usage.findOne({
          user: request.user,
          "reservations.request": String(request._id),
        });
        const reservation = usage?.reservations.find(
          (item) => item.request === String(request._id),
        );
        if (reservation) {
          request.day = reservation.day;
          request.month = reservation.month;
        }
        await releaseQuota(request.user, request);
      }
    }
  }
  // A completed answer can survive a crash before its reservation marker was cleared.
  const completed = await QuestionRequest.find({
    state: "completed",
    reserved: true,
  });
  for (const request of completed) {
    await Usage.updateMany(
      { user: { $in: [request.user, "__global__"] } },
      { $pull: { reservations: { request: String(request._id) } } },
    );
    await QuestionRequest.updateOne(
      { _id: request._id },
      { $set: { reserved: false } },
    );
  }
}

export async function askQuestion({
  user,
  courseId,
  question,
  requestId,
  conversationId,
  mode = "extractive",
}) {
  const course = await courseAccess(user, validId(courseId));
  question = validateQuestion(question);
  if (
    typeof requestId !== "string" ||
    !requestId.trim() ||
    requestId.length > 128
  )
    fail(400, "請提供 1 至 128 字元 requestId");
  if (!["extractive", "gemini"].includes(mode)) fail(400, "不支援的問答模式");
  let conversation;
  if (conversationId) {
    conversation = await Conversation.findOne({
      _id: validId(conversationId),
      user: uid(user),
      course: String(course._id),
    });
    if (!conversation) fail(403, "對話不屬於此課程或使用者");
  }
  const fingerprint = digest({
    course: String(course._id),
    question,
    mode,
    conversationId: conversationId || null,
  });
  await QuestionRequest.init();
  await Message.init();
  let request;
  try {
    request = await QuestionRequest.create({
      user: uid(user),
      requestId,
      fingerprint,
      state: "pending",
      reserved: false,
    });
  } catch (error) {
    if (error.code === 11000)
      return waitForRequest(uid(user), requestId, fingerprint);
    throw error;
  }
  try {
    if (mode === "gemini" && !process.env.GEMINI_API_KEY)
      fail(503, "Gemini 尚未設定，請選擇課程片段檢索模式");
    const remaining = await reserveQuota(uid(user), request);
    const videos = await Video.find({
      ...videoQuery(course._id),
      status: "completed",
    }).select("-path");
    const videoIds = videos.map((v) => String(v._id));
    const segments = await Segment.find({ video: { $in: videoIds } })
      .select("-embedding")
      .sort({ video: 1, start: 1 })
      .lean();
    const revision = digest(
      segments.map((s) => [s._id, s.text, s.start, s.end]),
    );
    const key = digest({ question, mode });
    const courseKey = String(course._id);
    // Gemini answers depend on history, so only history-free questions use the cache (FR-16).
    const cacheAllowed = mode === "extractive" || !conversation;
    let queryVector = null;
    if (
      mode === "gemini" &&
      segments.length &&
      embeddingsEnabled() &&
      !(await Segment.exists({
        video: { $in: videoIds },
        "embedding.0": { $exists: false },
      }))
    )
      [queryVector] = await embedTexts([question], "RETRIEVAL_QUERY");
    let cached = cacheAllowed
      ? await Faq.findOne({ course: courseKey, key, revision }).lean()
      : null;
    if (!cached && cacheAllowed && queryVector) {
      const threshold = Number(process.env.FAQ_SIMILARITY || 0.95);
      let best = null;
      for (const faq of await Faq.find({
        course: courseKey,
        revision,
        mode,
        "questionEmbedding.0": { $exists: true },
      }).lean()) {
        const score = cosine(queryVector, faq.questionEmbedding);
        if (score >= threshold && (!best || score > best.score))
          best = { ...faq, score };
      }
      cached = best;
    }
    const refusal =
      "教材中沒有足夠資料回答此問題。" +
      (mode === "extractive" ? "（課程片段檢索，未使用生成式 AI）" : "");
    let answer, citations, retrieval;
    if (cached) {
      ({ answer, citations } = cached);
      retrieval = cached.retrieval || "keyword";
    } else {
      const titleOf = (id) =>
        videos.find((v) => String(v._id) === id)?.title || "影片";
      const hits = queryVector
        ? await semanticRetrieve(queryVector, videoIds, 15)
        : retrieve(question, segments);
      retrieval = queryVector ? "semantic" : "keyword";
      const evidence = hits.map((s) => ({
        video: s.video,
        title: titleOf(s.video),
        start: s.start,
        end: s.end,
        text: s.text,
      }));
      if (!evidence.length) {
        answer = refusal;
        citations = [];
      } else if (mode === "extractive") {
        answer =
          "課程片段檢索（未使用生成式 AI）：\n" +
          evidence.map((s, i) => `[${i + 1}] ${s.text}`).join("\n");
        citations = evidence;
      } else {
        const history = conversation
          ? await Message.find({
              conversationId: String(conversation._id),
              user: uid(user),
              course: courseKey,
            })
              .sort({ createdAt: -1 })
              .limit(10)
              .lean()
          : [];
        const result = await generateAnswer({
          question,
          evidence,
          history: history.reverse(),
        });
        answer = result.sufficient ? result.answer : refusal;
        citations = result.sufficient
          ? result.used.map((n) => evidence[n - 1])
          : [];
      }
      // Refusals are never cached; cached entries carry only real sources.
      if (cacheAllowed && citations.length) {
        await Faq.updateOne(
          { course: courseKey, key, revision },
          {
            $setOnInsert: {
              answer,
              citations,
              mode,
              retrieval,
              question,
              ...(queryVector ? { questionEmbedding: queryVector } : {}),
            },
          },
          { upsert: true },
        );
      }
    }
    if (!conversation)
      conversation = await Conversation.create({
        user: uid(user),
        course: String(course._id),
        title: question,
      });
    const message = await Message.create({
      user: uid(user),
      course: String(course._id),
      question,
      answer,
      citations,
      mode,
      retrieval,
      cached: Boolean(cached),
      requestId,
      conversationId: String(conversation._id),
    });
    request.state = "completed";
    request.message = String(message._id);
    request.remaining = remaining;
    await request.save();
    await Usage.updateMany(
      { user: { $in: [uid(user), "__global__"] } },
      { $pull: { reservations: { request: String(request._id) } } },
    );
    request.reserved = false;
    await request.save();
    return { message, remaining };
  } catch (error) {
    await releaseQuota(uid(user), request);
    request.state = "failed";
    request.status = error.status || 503;
    request.error = error.status ? error.message : "問答服務暫時不可用";
    await request.save();
    throw error;
  }
}

export function learningRoutes(r) {
  r.use(auth);
  uploadRoutes(r);
  r.post(
    "/courses/:id/embeddings/backfill",
    staff,
    wrap(async (req, res) => {
      const course = await courseAccess(req.user, validId(req.params.id));
      if (!embeddingsEnabled()) fail(503, "Gemini 尚未設定，無法補建向量");
      const videos = await Video.find(videoQuery(course._id)).select("_id");
      const missing = await Segment.find({
        video: { $in: videos.map((v) => String(v._id)) },
        "embedding.0": { $exists: false },
      })
        .select("_id text")
        .lean();
      const vectors = missing.length
        ? await embedTexts(
            missing.map((s) => s.text),
            "RETRIEVAL_DOCUMENT",
          )
        : [];
      const model = embeddingModel();
      if (missing.length)
        await Segment.bulkWrite(
          missing.map((s, i) => ({
            updateOne: {
              filter: { _id: s._id, "embedding.0": { $exists: false } },
              update: {
                $set: { embedding: vectors[i], embeddingModel: model },
              },
            },
          })),
        );
      res.json({ updated: missing.length });
    }),
  );
  r.post(
    "/courses/:id/videos",
    staff,
    wrap(async (req, res) => {
      const course = await courseAccess(req.user, validId(req.params.id));
      const { title, youtubeId, duration, segments } = req.body;
      if (req.body.auto === true)
        return res
          .status(201)
          .json({ video: await queueExternalVideo(course, title, youtubeId) });
      if (
        typeof title !== "string" ||
        !title.trim() ||
        title.length > 200 ||
        typeof duration !== "number" ||
        !Number.isFinite(duration) ||
        duration <= 0 ||
        duration > 86400
      )
        fail(400, "影片標題與有效時長為必填");
      if (
        youtubeId !== undefined &&
        (typeof youtubeId !== "string" || !/^[-\w]{11}$/.test(youtubeId))
      )
        fail(400, "YouTube ID 格式不符");
      if (
        !Array.isArray(segments) ||
        !segments.length ||
        segments.length > 10000
      )
        fail(400, "請提供人工逐字稿片段；未設定語音辨識時無法自動產生");
      if (
        segments.some(
          (s) =>
            typeof s.text !== "string" ||
            !s.text.trim() ||
            s.text.length > 20000 ||
            typeof s.start !== "number" ||
            typeof s.end !== "number" ||
            !Number.isFinite(s.start) ||
            !Number.isFinite(s.end) ||
            s.start < 0 ||
            s.end <= s.start ||
            s.end > duration,
        )
      )
        fail(400, "逐字稿時間需在影片時長內且內容不得為空");
      await Video.init();
      const video = await Video.create({
        course: String(course._id),
        title: title.trim(),
        ...(youtubeId ? { youtubeId } : {}),
        duration,
        status: "processing",
        transcriptSource: "manual",
      });
      try {
        await claimVideo(String(course._id), youtubeId, String(video._id));
        await Segment.insertMany(
          await withEmbeddings(
            segments.map((s) => ({
              course: String(course._id),
              video: String(video._id),
              start: s.start,
              end: s.end,
              text: s.text.trim(),
            })),
          ),
        );
        video.status = "completed";
        await video.save();
        await Faq.deleteMany({ course: String(course._id) });
      } catch (error) {
        await Segment.deleteMany({ video: String(video._id) });
        await Video.deleteOne({ _id: video._id });
        await VideoReference.deleteMany({ video: String(video._id) });
        throw error;
      }
      res.status(201).json({ video: video.toObject() });
    }),
  );
  r.delete(
    "/videos/:id",
    staff,
    wrap(async (req, res) => {
      const video = await Video.findById(validId(req.params.id));
      if (!video) fail(404, "找不到影片");
      await courseAccess(req.user, video.course);
      if (["processing", "queued"].includes(video.status))
        fail(409, "處理中影片不可刪除，請稍後重試");
      const affected = [video.course, ...(video.courses || [])];
      await Promise.all([
        Segment.deleteMany({ video: String(video._id) }),
        Progress.deleteMany({ video: String(video._id) }),
        Faq.deleteMany({ course: { $in: affected } }),
        VideoReference.deleteMany({ video: String(video._id) }),
        Video.deleteOne({ _id: video._id }),
      ]);
      if (video.path) {
        const root = await fs.promises
            .realpath(
              process.env.UPLOAD_DIR ||
                new URL("../uploads", import.meta.url).pathname,
            )
            .catch(() => null),
          file = await fs.promises.realpath(video.path).catch(() => null);
        if (root && file && file.startsWith(root + path.sep))
          await fs.promises.unlink(file).catch(() => {});
      }
      res.json({ success: true });
    }),
  );
  r.get(
    "/courses/:id/videos",
    wrap(async (req, res) => {
      await courseAccess(req.user, validId(req.params.id));
      res.json({
        videos: await Video.find(videoQuery(req.params.id))
          .select("-path")
          .sort({ createdAt: 1 }),
      });
    }),
  );
  r.post(
    "/courses/:id/questions",
    wrap(async (req, res) => {
      res.json(
        await askQuestion({
          user: req.user,
          courseId: req.params.id,
          question: req.body.question,
          requestId: req.body.requestId,
          conversationId: req.body.conversationId,
          mode: req.body.mode,
        }),
      );
    }),
  );
  r.get(
    "/courses/:id/messages",
    wrap(async (req, res) => {
      await courseAccess(req.user, validId(req.params.id));
      const query = { course: req.params.id, user: uid(req.user) };
      if (req.query.conversationId)
        query.conversationId = validId(req.query.conversationId);
      res.json({
        messages: await Message.find(query).sort({ createdAt: 1 }),
        conversations: await Conversation.find({
          course: req.params.id,
          user: uid(req.user),
        }).sort({ createdAt: -1 }),
      });
    }),
  );
  r.get(
    "/videos/:id/segments",
    wrap(async (req, res) => {
      const video = await accessibleVideo(req.user, req.params.id);
      res.json({
        segments: await Segment.find({ video: String(video._id) })
          .select("-embedding")
          .sort({ start: 1 }),
      });
    }),
  );
  // Teachers correct estimated timestamps (e.g. Gemini times past the real
  // video end). Only start/end change; text and embeddings are kept as is.
  r.patch(
    "/videos/:id/segments",
    staff,
    wrap(async (req, res) => {
      const video = await Video.findById(validId(req.params.id));
      if (!video) fail(404, "找不到影片");
      await courseAccess(req.user, video.course);
      if (video.status !== "completed") fail(409, "影片處理完成後才能調整時間");
      const items = req.body.segments;
      if (!Array.isArray(items) || !items.length)
        fail(400, "請提供要調整的段落");
      let duration = video.duration;
      if (req.body.duration !== undefined) {
        duration = Number(req.body.duration);
        if (!Number.isFinite(duration) || duration <= 0)
          fail(400, "影片長度必須大於 0 秒");
      }
      const existing = await Segment.find({ video: String(video._id) })
        .select("_id start end")
        .lean();
      const byId = new Map(existing.map((s) => [String(s._id), s]));
      const changes = new Map();
      for (const item of items) {
        const key = String(item?._id || "");
        if (!byId.has(key)) fail(400, "段落不屬於這部影片");
        const start = Number(item.start),
          end = Number(item.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0)
          fail(400, "時間必須是 0 以上的秒數");
        if (end <= start) fail(400, "結束時間必須晚於開始時間");
        changes.set(key, { start, end });
      }
      // Every segment, changed or not, must fit inside the video length.
      if (duration)
        for (const [key, s] of byId) {
          const end = changes.get(key)?.end ?? s.end;
          if (end > duration + 0.001)
            fail(400, `段落結束時間超過影片長度 ${duration} 秒`);
        }
      for (const [key, value] of changes)
        await Segment.updateOne({ _id: key }, { $set: value });
      if (req.body.duration !== undefined) {
        video.duration = duration;
        await video.save();
      }
      // Cached answers quote the old times; drop the cache like a transcript edit does.
      await Faq.deleteMany({
        course: { $in: [video.course, ...(video.courses || [])] },
      });
      const { path: _path, ...plain } = video.toObject();
      res.json({
        video: plain,
        segments: await Segment.find({ video: String(video._id) })
          .select("-embedding")
          .sort({ start: 1 }),
      });
    }),
  );
  r.get(
    "/videos/:id/progress",
    wrap(async (req, res) => {
      const video = await accessibleVideo(req.user, req.params.id);
      res.json({
        progress: await Progress.findOne({
          video: String(video._id),
          user: uid(req.user),
        }),
      });
    }),
  );
  r.post(
    "/videos/:id/progress",
    wrap(async (req, res) => {
      const video = await accessibleVideo(req.user, req.params.id);
      const { position } = req.body;
      if (
        typeof position !== "number" ||
        !Number.isFinite(position) ||
        position < 0 ||
        !video.duration ||
        position > video.duration
      )
        fail(400, "播放位置需在影片有效時長內");
      await Progress.init();
      let progress;
      try {
        progress = await Progress.findOneAndUpdate(
          { video: String(video._id), user: uid(req.user) },
          {
            $max: { position },
            $setOnInsert: { course: video.course },
            ...(position >= video.duration * 0.8
              ? { $set: { completed: true } }
              : { $setOnInsert: { course: video.course, completed: false } }),
          },
          { upsert: true, returnDocument: "after" },
        );
      } catch (error) {
        if (error.code !== 11000) throw error;
        progress = await Progress.findOneAndUpdate(
          { video: String(video._id), user: uid(req.user) },
          {
            $max: { position },
            ...(position >= video.duration * 0.8
              ? { $set: { completed: true } }
              : {}),
          },
          { returnDocument: "after" },
        );
      }
      res.json({ progress });
    }),
  );
  r.get(
    "/courses/:id/progress",
    wrap(async (req, res) => {
      await courseAccess(req.user, validId(req.params.id));
      const videos = await Video.find(videoQuery(req.params.id));
      const progress = await Progress.find({
        user: uid(req.user),
        video: { $in: videos.map((v) => String(v._id)) },
      });
      res.json({
        progress,
        completed: progress.filter((p) => p.completed).length,
        total: videos.length,
      });
    }),
  );
  r.get(
    "/videos/:id/media",
    wrap(async (req, res) => {
      const video = await accessibleVideo(req.user, req.params.id);
      if (!video.path) fail(404, "此影片沒有本機媒體檔案");
      const root = await fs.promises
        .realpath(
          process.env.UPLOAD_DIR ||
            new URL("../uploads", import.meta.url).pathname,
        )
        .catch(() => null);
      const file = await fs.promises.realpath(video.path).catch(() => null);
      if (!root || !file || !file.startsWith(root + path.sep))
        fail(404, "找不到媒體檔案");
      const stat = await fs.promises.stat(file);
      if (!stat.isFile()) fail(404, "找不到媒體檔案");
      res.set({
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
        "Content-Type": file.endsWith(".webm") ? "video/webm" : "video/mp4",
      });
      const range = req.headers.range;
      let start = 0,
        end = stat.size - 1;
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match || (!match[1] && !match[2]))
          return res
            .status(416)
            .set("Content-Range", `bytes */${stat.size}`)
            .end();
        if (!match[1]) start = Math.max(0, stat.size - Number(match[2]));
        else start = Number(match[1]);
        if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
        if (
          start > end ||
          start >= stat.size ||
          !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end)
        )
          return res
            .status(416)
            .set("Content-Range", `bytes */${stat.size}`)
            .end();
        res
          .status(206)
          .set("Content-Range", `bytes ${start}-${end}/${stat.size}`);
      }
      res.set("Content-Length", String(end - start + 1));
      const stream = fs.createReadStream(file, { start, end });
      stream.on("error", (error) => res.destroy(error));
      res.on("close", () => stream.destroy());
      stream.pipe(res);
    }),
  );
}

const uploadRoot = () =>
  path.resolve(
    process.env.UPLOAD_DIR || new URL("../uploads", import.meta.url).pathname,
  );
function validateTranscript(duration, segments) {
  if (
    typeof duration !== "number" ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 86400 ||
    !Array.isArray(segments) ||
    !segments.length ||
    segments.length > 10000 ||
    segments.some(
      (s) =>
        typeof s.text !== "string" ||
        !s.text.trim() ||
        s.text.length > 20000 ||
        typeof s.start !== "number" ||
        typeof s.end !== "number" ||
        !Number.isFinite(s.start) ||
        !Number.isFinite(s.end) ||
        s.start < 0 ||
        s.end <= s.start ||
        s.end > duration,
    )
  )
    fail(400, "無效的辨識時間戳或逐字稿");
}
// Adds document vectors when Gemini is configured; without a key the
// transcript stays usable through keyword retrieval.
async function withEmbeddings(docs) {
  if (!embeddingsEnabled() || !docs.length) return docs;
  const vectors = await embedTexts(
    docs.map((d) => d.text),
    "RETRIEVAL_DOCUMENT",
  );
  const model = embeddingModel();
  return docs.map((d, i) => ({
    ...d,
    embedding: vectors[i],
    embeddingModel: model,
  }));
}
const pipelineMode = () => process.env.EXTERNAL_PIPELINE;
const externalPipeline = () => ["github", "gemini"].includes(pipelineMode());
const TRANSCRIPT_SOURCES = ["faster-whisper", "gemini-youtube"];
// gemini: the server itself asks Gemini to transcribe queued YouTube videos.
let geminiQueueRunning = false;
async function runGeminiQueue() {
  if (geminiQueueRunning || pipelineMode() !== "gemini") return;
  geminiQueueRunning = true;
  try {
    while (mongoose.connection.readyState === 1) {
      const video = await Video.findOneAndUpdate(
        {
          status: "queued",
          path: { $exists: false },
          youtubeId: { $type: "string" },
        },
        {
          $set: {
            status: "processing",
            error: "",
            processingStartedAt: new Date(),
          },
          $inc: { attempt: 1 },
        },
        { returnDocument: "after" },
      );
      if (!video) break;
      let result;
      try {
        result = {
          status: "completed",
          transcriptSource: "gemini-youtube",
          ...(await transcribeYouTube(video.youtubeId)),
        };
      } catch (error) {
        result = {
          status: "failed",
          error: "Gemini 逐字稿失敗：" + (error.message || "未知錯誤"),
        };
      }
      try {
        await finishVideo(String(video._id), {
          attempt: video.attempt,
          ...result,
        });
      } catch (error) {
        await Video.updateOne(
          { _id: video._id, status: "processing", attempt: video.attempt },
          {
            $set: {
              status: "failed",
              error: String(error.message || "逐字稿寫入失敗").slice(0, 500),
            },
          },
        );
      }
    }
  } finally {
    geminiQueueRunning = false;
  }
}
async function startTranscription(video) {
  if (pipelineMode() === "gemini") {
    runGeminiQueue().catch(() => {});
    return "";
  }
  return dispatchTranscription(video);
}
const STALE_MS = 2 * 3600 * 1000;
// Asks GitHub Actions to transcribe; without a token the video waits for a
// manual "Run workflow". Failure to dispatch never loses the queued video.
async function dispatchTranscription(video) {
  const tokenValue = process.env.GITHUB_DISPATCH_TOKEN;
  if (!tokenValue) return "未設定自動觸發；請到 GitHub Actions 手動執行轉錄";
  const repo = process.env.GITHUB_REPOSITORY || "Jianningg/focusflow";
  try {
    const response = await fetch(
      `https://api.github.com/repos/${repo}/dispatches`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${tokenValue}`,
          "Content-Type": "application/json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({
          event_type: "transcribe-video",
          client_payload: { video: String(video._id) },
        }),
      },
    );
    if (!response.ok)
      return `無法觸發 GitHub Actions（HTTP ${response.status}）；請手動執行轉錄`;
    return "";
  } catch {
    return "無法連線 GitHub；請手動執行轉錄";
  }
}
async function queueExternalVideo(course, title, youtubeId) {
  if (!externalPipeline())
    fail(503, "自動逐字稿尚未設定；可改用人工逐字稿模式");
  if (typeof title !== "string" || !title.trim() || title.length > 200)
    fail(400, "影片標題為必填");
  if (typeof youtubeId !== "string" || !/^[-\w]{11}$/.test(youtubeId))
    fail(400, "自動逐字稿需要有效的 YouTube ID");
  await Video.init();
  const video = await Video.create({
    course: String(course._id),
    title: title.trim(),
    youtubeId,
    status: "queued",
  });
  try {
    await claimVideo(String(course._id), youtubeId, String(video._id));
  } catch (error) {
    await Video.deleteOne({ _id: video._id });
    throw error;
  }
  const safe = video.toObject();
  const warning = await startTranscription(video);
  if (warning) {
    await Video.updateOne(
      { _id: video._id, status: "queued" },
      { $set: { error: warning } },
    );
    safe.error = warning;
  }
  return safe;
}
export async function recoverExternalJobs({ startup = false } = {}) {
  if (startup && pipelineMode() === "gemini")
    // In-process Gemini jobs do not survive a restart.
    await Video.updateMany(
      { status: "processing", path: { $exists: false } },
      {
        $set: { status: "failed", error: "逐字稿程序重新啟動；請重試此影片" },
        $unset: { processingStartedAt: 1 },
      },
    );
  await Video.updateMany(
    {
      status: "processing",
      path: { $exists: false },
      processingStartedAt: { $lt: new Date(Date.now() - STALE_MS) },
    },
    {
      $set: { status: "failed", error: "外部語音辨識逾時；請重試此影片" },
      $unset: { processingStartedAt: 1 },
    },
  );
  runGeminiQueue().catch(() => {});
}
async function finishVideo(id, result) {
  const video = await Video.findById(validId(id));
  if (!video) fail(404, "找不到影片");
  if (!Number.isSafeInteger(result.attempt) || result.attempt !== video.attempt)
    fail(409, "影片處理版本已變更");
  if (!["completed", "failed"].includes(result.status))
    fail(400, "辨識結果狀態不符");
  if (result.status === "completed")
    validateTranscript(result.duration, result.segments);
  await PipelineResult.init();
  const previous = await PipelineResult.findOne({
    video: String(video._id),
    attempt: result.attempt,
  });
  if (previous?.state === "completed" && video.status === result.status)
    return video;
  if (video.status !== "processing") fail(409, "影片不在處理中");
  let claim;
  try {
    claim = await PipelineResult.create({
      video: String(video._id),
      attempt: result.attempt,
      state: "processing",
    });
  } catch (error) {
    if (error.code === 11000) fail(409, "此版本結果已在處理中");
    throw error;
  }
  try {
    if (result.status === "completed") {
      let docs;
      try {
        docs = await withEmbeddings(
          result.segments.map((s) => ({
            course: video.course,
            video: String(video._id),
            start: s.start,
            end: s.end,
            text: s.text.trim(),
          })),
        );
      } catch (error) {
        // Never mark a video searchable without its vectors (NFR-06).
        result = {
          ...result,
          status: "failed",
          error: "向量化失敗：" + (error.message || "未知錯誤"),
        };
      }
      if (docs) {
        await Segment.deleteMany({ video: String(video._id) });
        await Segment.insertMany(docs);
      }
    }
    const updated = await Video.findOneAndUpdate(
      { _id: video._id, status: "processing", attempt: result.attempt },
      {
        $set: {
          status: result.status,
          ...(result.status === "completed"
            ? {
                duration: result.duration,
                transcriptSource: TRANSCRIPT_SOURCES.includes(
                  result.transcriptSource,
                )
                  ? result.transcriptSource
                  : "faster-whisper",
                processingStartedAt: null,
                error: "",
              }
            : { error: String(result.error || "語音辨識失敗").slice(0, 500) }),
        },
      },
      { returnDocument: "after" },
    );
    if (!updated) fail(409, "影片處理版本已變更");
    await Faq.deleteMany({
      course: { $in: [video.course, ...(video.courses || [])] },
    });
    if (result.status === "completed") {
      const courses = await Course.find({
        _id: { $in: [video.course, ...(video.courses || [])] },
        status: "published",
      }).select("_id");
      const members = await Enrollment.find({
        course: { $in: courses.map((c) => String(c._id)) },
        active: true,
      });
      for (const member of members)
        await Notification.updateOne(
          {
            user: member.user,
            course: member.course,
            title: "影片已準備好：" + video.title,
          },
          { $setOnInsert: { read: false } },
          { upsert: true },
        );
    }
    claim.state = "completed";
    await claim.save();
    return updated;
  } catch (error) {
    await PipelineResult.deleteOne({ _id: claim._id });
    throw error;
  }
}
function requireProcessingSecret(req) {
  const expected = process.env.PROCESSING_SECRET;
  if (!expected || expected.length < 24) fail(503, "辨識回報尚未設定");
  const actual = req.headers["x-processing-secret"];
  if (
    typeof actual !== "string" ||
    !crypto.timingSafeEqual(
      crypto.createHash("sha256").update(actual).digest(),
      crypto.createHash("sha256").update(expected).digest(),
    )
  )
    fail(401, "辨識回報驗證失敗");
}
export function learningPipelineRoutes(r) {
  r.post(
    "/pipeline/videos/:id/claim",
    wrap(async (req, res) => {
      requireProcessingSecret(req);
      await recoverExternalJobs();
      const video = await Video.findOneAndUpdate(
        {
          _id: validId(req.params.id),
          status: "queued",
          path: { $exists: false },
          youtubeId: { $type: "string" },
        },
        {
          $set: {
            status: "processing",
            error: "",
            processingStartedAt: new Date(),
          },
          $inc: { attempt: 1 },
        },
        { returnDocument: "after" },
      );
      if (!video) fail(409, "影片不在待處理狀態");
      res.json({
        video: String(video._id),
        attempt: video.attempt,
        youtubeId: video.youtubeId,
        title: video.title,
      });
    }),
  );
  r.post(
    "/pipeline/videos/:id/result",
    wrap(async (req, res) => {
      requireProcessingSecret(req);
      const video = await finishVideo(req.params.id, req.body);
      const safe = video.toObject();
      delete safe.path;
      res.json({ video: safe });
    }),
  );
}

function transcribe(video) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.env.WHISPER_PYTHON || "python3",
      [
        new URL("../../STT_Whisper/transcribe.py", import.meta.url).pathname,
        "--input",
        video.path,
        "--model",
        process.env.WHISPER_MODEL || "small",
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let stdout = "",
      stderr = "",
      settled = false;
    const stop = setTimeout(() => {
      child.kill("SIGKILL");
      done(new Error("語音辨識逾時"));
    }, 1800000);
    stop.unref();
    function done(error, value) {
      if (settled) return;
      settled = true;
      clearTimeout(stop);
      error ? reject(error) : resolve(value);
    }
    child.stdout.on("data", (data) => {
      stdout += data;
      if (stdout.length > 20 * 1024 * 1024) {
        child.kill("SIGKILL");
        done(new Error("語音辨識輸出超過上限"));
      }
    });
    child.stderr.on("data", (data) => {
      stderr = (stderr + data).slice(-1000);
    });
    child.on("error", () =>
      done(new Error("無法啟動 Python 語音辨識程序，請檢查 WHISPER_PYTHON")),
    );
    child.on("close", (code) => {
      if (code !== 0)
        return done(new Error(stderr.trim() || "語音辨識程序失敗"));
      try {
        done(null, JSON.parse(stdout));
      } catch {
        done(new Error("語音辨識輸出格式不符"));
      }
    });
  });
}
let workerRunning = false;
export async function runLearningWorker() {
  if (workerRunning || process.env.WHISPER_ENABLED !== "1") return;
  workerRunning = true;
  try {
    while (mongoose.connection.readyState === 1) {
      const video = await Video.findOneAndUpdate(
        { status: "queued", path: { $type: "string" } },
        { $set: { status: "processing", error: "" }, $inc: { attempt: 1 } },
        { returnDocument: "after" },
      );
      if (!video) break;
      try {
        const root = await fs.promises.realpath(uploadRoot()),
          file = await fs.promises.realpath(video.path);
        if (!file.startsWith(root + path.sep))
          throw Error("影片不在授權上傳目錄");
        const output = await transcribe(video);
        await finishVideo(String(video._id), {
          attempt: video.attempt,
          status: "completed",
          ...output,
        });
      } catch (error) {
        await Video.updateOne(
          { _id: video._id, status: "processing", attempt: video.attempt },
          {
            $set: {
              status: "failed",
              error: String(error.message || "語音辨識失敗").slice(0, 500),
            },
          },
        );
      }
    }
  } finally {
    workerRunning = false;
  }
}
export async function recoverLearningJobs() {
  // A crashed worker must never leave an unverified completion.
  await recoverQuestionRequests();
  await Video.updateMany(
    { status: "processing", path: { $type: "string" } },
    { $set: { status: "failed", error: "辨識程序重新啟動；請重試此影片" } },
  );
  await runLearningWorker();
}
async function batchResponse(batch) {
  const videos = await Video.find({ _id: { $in: batch.videos } }).select(
    "-path",
  );
  const states = videos.map((v) => v.status);
  const status = states.some((s) => s === "processing")
    ? "processing"
    : states.some((s) => s === "queued")
      ? "queued"
      : states.every((s) => s === "completed")
        ? "completed"
        : states.every((s) => s === "failed")
          ? "failed"
          : "partial";
  return { batch: { ...batch.toObject(), status }, videos };
}
function uploadRoutes(r) {
  const storage = multer.diskStorage({
    destination: (req, file, callback) => {
      fs.mkdir(uploadRoot(), { recursive: true }, (error) =>
        callback(error, uploadRoot()),
      );
    },
    filename: (req, file, callback) =>
      callback(
        null,
        crypto.randomUUID() +
          (/\.webm$/i.test(file.originalname) ? ".webm" : ".mp4"),
      ),
  });
  const upload = multer({
    storage,
    limits: { files: 10, fileSize: 500 * 1024 * 1024, fields: 5 },
    fileFilter: (req, file, callback) => {
      if (!["video/mp4", "video/webm"].includes(file.mimetype))
        return callback(
          Object.assign(Error("只接受 MP4 或 WebM 影片"), { status: 415 }),
        );
      callback(null, true);
    },
  }).array("videos", 10);
  r.post(
    "/courses/:id/uploads",
    staff,
    wrap(async (req, res, next) => {
      await courseAccess(req.user, validId(req.params.id));
      if (process.env.WHISPER_ENABLED !== "1")
        fail(503, "語音辨識尚未設定；可改用人工逐字稿模式");
      next();
    }),
    (req, res, next) =>
      upload(req, res, (error) => {
        if (error)
          return next(
            Object.assign(error, {
              status:
                error.code === "LIMIT_FILE_SIZE" ? 413 : error.status || 400,
            }),
          );
        next();
      }),
    wrap(async (req, res) => {
      const files = req.files || [];
      try {
        if (!files.length) fail(400, "請選擇最多 10 個影片檔案");
        for (const file of files) {
          const handle = await fs.promises.open(file.path, "r");
          let signature;
          try {
            signature = Buffer.alloc(16);
            await handle.read(signature, 0, 16, 0);
          } finally {
            await handle.close();
          }
          const mp4 = signature.subarray(4, 8).toString() === "ftyp",
            webm = signature
              .subarray(0, 4)
              .equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
          if (
            (file.mimetype === "video/mp4" && !mp4) ||
            (file.mimetype === "video/webm" && !webm)
          )
            fail(415, "影片檔頭與格式不符");
        }
        const videos = await Video.create(
          files.map((file) => ({
            course: req.params.id,
            title: path.basename(file.originalname).slice(0, 200),
            path: file.path,
            status: "queued",
          })),
        );
        let batch;
        try {
          batch = await Batch.create({
            course: req.params.id,
            user: uid(req.user),
            videos: videos.map((v) => String(v._id)),
          });
        } catch (error) {
          await Video.deleteMany({ _id: { $in: videos.map((v) => v._id) } });
          throw error;
        }
        res.status(202).json(await batchResponse(batch));
        runLearningWorker().catch(() => {});
      } catch (error) {
        await Promise.all(
          files.map((file) => fs.promises.unlink(file.path).catch(() => {})),
        );
        throw error;
      }
    }),
  );
  r.get(
    "/courses/:id/batches",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, validId(req.params.id));
      const batches = await Batch.find({ course: req.params.id }).sort({
        createdAt: -1,
      });
      res.json({ batches: await Promise.all(batches.map(batchResponse)) });
    }),
  );
  r.get(
    "/courses/:id/batches/:batch",
    staff,
    wrap(async (req, res) => {
      await courseAccess(req.user, validId(req.params.id));
      const batch = await Batch.findOne({
        _id: validId(req.params.batch),
        course: req.params.id,
      });
      if (!batch) fail(404, "找不到批次");
      res.json(await batchResponse(batch));
    }),
  );
  r.post(
    "/videos/:id/retry",
    staff,
    wrap(async (req, res) => {
      const video = await Video.findById(validId(req.params.id));
      if (!video) fail(404, "找不到影片");
      await courseAccess(req.user, video.course);
      const external = !video.path && video.youtubeId && externalPipeline();
      if (!external) {
        if (process.env.WHISPER_ENABLED !== "1") fail(503, "語音辨識尚未設定");
        if (!video.path) fail(400, "此影片沒有可重試的本機來源");
      }
      const updated = await Video.findOneAndUpdate(
        { _id: video._id, status: "failed" },
        { $set: { status: "queued", error: "" } },
        { returnDocument: "after" },
      );
      if (!updated) fail(409, "只有失敗影片可重試");
      if (external) {
        const warning = await startTranscription(updated);
        if (warning) {
          await Video.updateOne(
            { _id: updated._id, status: "queued" },
            { $set: { error: warning } },
          );
          updated.error = warning;
        }
      }
      const safe = updated.toObject();
      delete safe.path;
      res.json({ video: safe });
      if (!external) runLearningWorker().catch(() => {});
    }),
  );
}
