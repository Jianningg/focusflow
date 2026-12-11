import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { learningRoutes, learningPipelineRoutes } from "./learning.js";
import { resetRoutes } from "./reset.js";
import { extensionRoutes, lineWebhook } from "./extensions.js";
import { serviceStatus } from "./providers.js";
import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import { courseRoutes } from "./courses.js";
import { authRoutes } from "./auth.js";
export function createApp() {
  const app = express();
  app.post(
    "/api/v1/integrations/line/webhook",
    express.raw({ type: "application/json", limit: "1mb" }),
    lineWebhook,
  );
  app.use(
    helmet({
      contentSecurityPolicy: false,
      // YouTube embeds refuse to play (error 153) without a Referer header.
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    }),
    express.json({ limit: "1mb" }),
  );
  app.get("/health", (req, res) =>
    res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
      database:
        mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      stage: process.env.NODE_ENV === "production" ? "production" : "development",
      providers: serviceStatus(),
    }),
  );
  const api = express.Router();
  resetRoutes(api);
  authRoutes(api);
  learningPipelineRoutes(api);
  courseRoutes(api);
  learningRoutes(api);
  extensionRoutes(api);
  app.use("/api/v1", api);
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "找不到 API 路徑" }),
  );
  const dist = fileURLToPath(
    new URL("../../frontend/focus-flow/dist/", import.meta.url),
  );
  if (fs.existsSync(path.join(dist, "index.html"))) {
    app.use(express.static(dist));
    app.get(["/", "/admin"], (req, res) =>
      res.sendFile(path.join(dist, "index.html")),
    );
  }
  app.use((err, req, res, next) =>
    res
      .status(
        err.code === "LIMIT_FILE_SIZE"
          ? 413
          : err.code?.startsWith("LIMIT_")
            ? 400
            : err.code === 11000
              ? 409
              : ["ValidationError", "CastError"].includes(err.name)
                ? 400
                : err.status || 500,
      )
      .json({
        error: ["ValidationError", "CastError"].includes(err.name)
          ? "輸入資料格式錯誤"
          : err.code === 11000
            ? "資料已存在"
            : err.status
              ? err.message
              : "服務暫時無法使用",
      }),
  );
  return app;
}
