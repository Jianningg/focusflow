import mongoose from "mongoose";
const { Schema } = mongoose;
const model = (n, s, indexes = []) => {
  const schema = new Schema(s, { timestamps: true });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.model(n, schema);
};
export const User = model("User", {
  name: String,
  email: { type: String, unique: true },
  password: String,
  role: {
    type: String,
    enum: ["student", "teacher", "admin"],
    default: "student",
  },
  active: { type: Boolean, default: true },
  failures: { type: Number, default: 0 },
  lockedUntil: Date,
  failureWindowStart: Date,
});
export const Course = model("Course", {
  title: String,
  description: String,
  teacher: String,
  status: {
    type: String,
    enum: ["draft", "published", "archived"],
    default: "draft",
  },
});
export const Enrollment = model(
  "Enrollment",
  { course: String, user: String, active: Boolean },
  [[{ course: 1, user: 1 }, { unique: true }]],
);
export const Video = model("Video", {
  course: String,
  courses: [String],
  title: String,
  status: { type: String, default: "queued" },
  path: String,
  youtubeId: String,
  transcriptSource: String,
  duration: Number,
  error: String,
  attempt: { type: Number, default: 0 },
  processingStartedAt: Date,
});
export const Segment = model("Segment", {
  course: String,
  video: String,
  start: Number,
  end: Number,
  text: String,
  embedding: { type: [Number], default: undefined },
  embeddingModel: String,
});
export const Message = model(
  "Message",
  {
    course: String,
    user: String,
    question: String,
    answer: String,
    citations: [Schema.Types.Mixed],
    mode: String,
    retrieval: String,
    cached: Boolean,
    requestId: String,
    conversationId: String,
  },
  [[{ user: 1, requestId: 1 }, { unique: true }]],
);
export const Notification = model("Notification", {
  user: String,
  course: String,
  title: String,
  read: { type: Boolean, default: false },
});
export const Feedback = model("Feedback", {
  user: String,
  category: String,
  severity: String,
  description: String,
  status: { type: String, default: "pending" },
  note: String,
});
export const Progress = model(
  "Progress",
  {
    user: String,
    video: String,
    course: String,
    completed: Boolean,
    position: { type: Number, default: 0 },
  },
  [[{ user: 1, video: 1 }, { unique: true }]],
);
