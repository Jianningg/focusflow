import "dotenv/config";
import { initializeAdmin } from "./bootstrap.js";
import {
  recoverLearningJobs,
  recoverQuestionRequests,
  recoverExternalJobs,
} from "./learning.js";
import mongoose from "mongoose";
import { createApp } from "./app.js";
if (process.env.DEPLOYMENT_PROFILE === "free" && process.env.WHISPER_ENABLED === "1")
  throw Error("Free deployment has no persistent video storage; WHISPER_ENABLED must remain 0");
if (!process.env.MONGODB_URI)
  throw Error(
    "MONGODB_URI is required; use npm run dev for isolated local MongoDB",
  );
await mongoose.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 10000,
  dbName: process.env.MONGODB_DB_NAME || "focusflow",
});
if (process.env.NODE_ENV === "production") await initializeAdmin();
await recoverQuestionRequests();
await recoverExternalJobs({ startup: true });
const recoveryTimer = setInterval(() => {
  recoverQuestionRequests().catch(() => {});
  recoverExternalJobs().catch(() => {});
}, 60000);
recoveryTimer.unref();
if (process.env.WHISPER_ENABLED === "1") await recoverLearningJobs();
const server = createApp().listen(
  Number(process.env.PORT || 4000),
  "0.0.0.0",
  () => console.log("FocusFlow API listening"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () =>
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    }),
  );
