import mongoose from "mongoose";
const { Schema } = mongoose;
const make = (name, fields, indexes = []) => {
  const schema = new Schema(fields, { timestamps: true });
  for (const [key, options] of indexes) schema.index(key, options);
  return mongoose.models[name] || mongoose.model(name, schema);
};
export const Avatar = make("Avatar", {
  user: { type: String, unique: true },
  mime: String,
  data: Buffer,
});
export const FeedbackAttachment = make("FeedbackAttachment", {
  feedback: String,
  user: String,
  name: String,
  mime: String,
  data: Buffer,
});
export const Script = make("Script", {
  course: String,
  author: String,
  topic: String,
  evidence: [Schema.Types.Mixed],
  text: { type: String, maxlength: 20000 },
  // Structured AI mini-lesson (mode "lesson"); null for other modes.
  lesson: { type: Schema.Types.Mixed, default: null },
  mode: String,
  history: [Schema.Types.Mixed],
  status: {
    type: String,
    enum: ["draft", "approved", "revision_requested", "discarded"],
    default: "draft",
  },
  version: { type: Number, default: 1 },
  note: String,
  // Teacher tucked it away from the workspace; nothing is deleted.
  hidden: { type: Boolean, default: false },
});
export const Short = make("Short", {
  course: String,
  script: String,
  scriptVersion: Number,
  title: String,
  youtubeId: String,
  mediaKind: String,
  mime: String,
  size: Number,
  duration: Number,
  renderKey: { type: String, unique: true, sparse: true },
  status: {
    type: String,
    enum: ["submitted", "approved", "published", "rejected"],
    default: "submitted",
  },
  version: { type: Number, default: 1 },
  externalProductionConfirmed: Boolean,
  rightsConfirmed: Boolean,
  disclosureConfirmed: Boolean,
  note: String,
  publishedAt: Date,
  // Tucked away from the teacher workspace only; students are unaffected.
  hidden: { type: Boolean, default: false },
});
export const LineBinding = make("LineBinding", {
  user: { type: String, unique: true },
  lineId: { type: String, unique: true, sparse: true },
  codeHash: String,
  codeExpires: Date,
  course: String,
});

export const ShortMedia = make("ShortMedia", {
  short: { type: String, unique: true },
  course: String,
  mime: String,
  data: { type: Buffer, select: false },
});
