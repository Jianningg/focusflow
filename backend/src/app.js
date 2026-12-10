import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import { courseRoutes } from "./courses.js";
import { authRoutes } from "./auth.js";
export function createApp() {
  const app = express();
  app.use(
    helmet({ contentSecurityPolicy: false }),
    express.json({ limit: "1mb" }),
  );
  app.get("/health", (req, res) =>
    res
      .status(mongoose.connection.readyState === 1 ? 200 : 503)
      .json({
        database:
          mongoose.connection.readyState === 1 ? "connected" : "disconnected",
        stage: "foundation",
        providers: "not implemented",
      }),
  );
  const api = express.Router();
  authRoutes(api);
  courseRoutes(api);
  app.use("/api/v1", api);
  app.use((err, req, res, next) =>
    res
      .status(err.code === 11000 ? 409 : err.status || 500)
      .json({
        error:
          err.code === 11000
            ? "資料已存在"
            : err.status
              ? err.message
              : "服務暫時無法使用",
      }),
  );
  return app;
}
