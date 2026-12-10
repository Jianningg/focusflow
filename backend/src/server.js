import "dotenv/config";
import { recoverLearningJobs, recoverQuestionRequests } from "./learning.js";
import mongoose from "mongoose";
import { createApp } from "./app.js";
if (!process.env.MONGODB_URI)
  throw Error(
    "MONGODB_URI is required; use npm run dev for isolated local MongoDB",
  );
await mongoose.connect(process.env.MONGODB_URI, {
  serverSelectionTimeoutMS: 10000,
});
await recoverQuestionRequests();
const recoveryTimer = setInterval(
  () => recoverQuestionRequests().catch(() => {}),
  60000,
);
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
