import mongoose from "mongoose";
import { Video } from "./models.js";
const { Schema } = mongoose;
function model(name, fields, indexes = []) {
  const schema = new Schema(fields, { timestamps: true });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.models[name] || mongoose.model(name, schema);
}
Video.schema.index(
  { course: 1, youtubeId: 1 },
  { unique: true, partialFilterExpression: { youtubeId: { $type: "string" } } },
);
export const Usage = model("Usage", {
  user: { type: String, unique: true },
  day: String,
  count: { type: Number, default: 0 },
  month: String,
  monthCount: { type: Number, default: 0 },
  reservations: [{ request: String, day: String, month: String }],
});
export const QuestionRequest = model(
  "QuestionRequest",
  {
    user: String,
    requestId: String,
    fingerprint: String,
    state: String,
    message: String,
    remaining: Number,
    error: String,
    status: Number,
    reserved: Boolean,
    day: String,
    month: String,
  },
  [[{ user: 1, requestId: 1 }, { unique: true }]],
);
export const Conversation = model("Conversation", {
  user: String,
  course: String,
  title: String,
});
export const Faq = model(
  "Faq",
  {
    course: String,
    key: String,
    revision: String,
    answer: String,
    citations: [Schema.Types.Mixed],
    mode: String,
    retrieval: String,
    question: String,
    questionEmbedding: { type: [Number], default: undefined },
  },
  [[{ course: 1, key: 1, revision: 1 }, { unique: true }]],
);

export const Batch = model("Batch", {
  course: String,
  user: String,
  videos: [String],
});
export const PipelineResult = model(
  "PipelineResult",
  { video: String, attempt: Number, state: String },
  [[{ video: 1, attempt: 1 }, { unique: true }]],
);
