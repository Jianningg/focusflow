#!/usr/bin/env node
// External Whisper worker for deployments that cannot run Whisper themselves
// (Render Free). Runs in GitHub Actions or on any computer with Python,
// faster-whisper, ffmpeg and yt-dlp installed.
//
//   FOCUSFLOW_URL=https://... PROCESSING_SECRET=... \
//     node scripts/remote-transcribe.mjs --video <videoId> [--media-url URL | --file PATH]
//
// Flow: claim (queued → processing) → obtain media → transcribe.py → report
// result. Any error after a successful claim is reported as a failed attempt so
// the teacher sees the reason and can retry.
import { spawn } from "node:child_process";
import { mkdtemp, rm, readdir } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

async function post(base, secret, url, body) {
  const response = await fetch(base.replace(/\/$/, "") + "/api/v1" + url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Processing-Secret": secret,
    },
    signal: AbortSignal.timeout(120000),
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {}
  if (!response.ok)
    throw new Error(data.error || `HTTP ${response.status}: ${text.slice(0, 200)}`);
  return data;
}

function run(command, args, { capture = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", capture ? "pipe" : "inherit", "pipe"],
    });
    let stdout = "",
      stderr = "";
    child.stdout?.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => {
      stderr = (stderr + d).slice(-2000);
      process.stderr.write(d);
    });
    child.on("error", (e) => reject(new Error(`無法執行 ${command}：${e.message}`)));
    child.on("close", (code) =>
      code === 0
        ? resolve(stdout)
        : reject(new Error(stderr.trim().split("\n").at(-1) || `${command} 失敗`)),
    );
  });
}

export const defaultDeps = {
  async download(source, dir) {
    if (source.url) {
      const response = await fetch(source.url, {
        signal: AbortSignal.timeout(600000),
      });
      if (!response.ok) throw new Error(`影片下載失敗（HTTP ${response.status}）`);
      const file = path.join(dir, "media");
      await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
      return file;
    }
    await run("yt-dlp", [
      "--no-playlist",
      "-f",
      "bestaudio/best",
      "-o",
      path.join(dir, "audio.%(ext)s"),
      `https://www.youtube.com/watch?v=${source.youtubeId}`,
    ]);
    const [name] = (await readdir(dir)).filter((n) => n.startsWith("audio."));
    if (!name) throw new Error("yt-dlp 沒有產生音訊檔");
    return path.join(dir, name);
  },
  async transcribe(file) {
    const out = await run(
      process.env.WHISPER_PYTHON || "python3",
      [
        path.join(root, "STT_Whisper", "transcribe.py"),
        "--input",
        file,
        "--model",
        process.env.WHISPER_MODEL || "small",
        ...(process.env.WHISPER_LANGUAGE
          ? ["--language", process.env.WHISPER_LANGUAGE]
          : []),
      ],
      { capture: true },
    );
    return JSON.parse(out);
  },
};

export async function runPipeline({
  base,
  secret,
  video,
  mediaUrl,
  mediaFile,
  deps = defaultDeps,
}) {
  if (!base || !secret || !video)
    throw new Error("需要 FOCUSFLOW_URL、PROCESSING_SECRET 與 --video");
  const claim = await post(base, secret, `/pipeline/videos/${video}/claim`, {});
  const dir = await mkdtemp(path.join(tmpdir(), "focusflow-stt-"));
  try {
    const file =
      mediaFile ||
      (await deps.download(
        mediaUrl ? { url: mediaUrl } : { youtubeId: claim.youtubeId },
        dir,
      ));
    const { duration, segments } = await deps.transcribe(file);
    return await post(base, secret, `/pipeline/videos/${video}/result`, {
      attempt: claim.attempt,
      status: "completed",
      duration,
      segments,
    });
  } catch (error) {
    const message = String(error.message || "語音辨識失敗").slice(0, 500);
    await post(base, secret, `/pipeline/videos/${video}/result`, {
      attempt: claim.attempt,
      status: "failed",
      error: message,
    }).catch(() => {});
    throw error;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name) => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  runPipeline({
    base: process.env.FOCUSFLOW_URL,
    secret: process.env.PROCESSING_SECRET,
    video: arg("--video"),
    mediaUrl: arg("--media-url") || undefined,
    mediaFile: arg("--file") || undefined,
  })
    .then((r) => console.log(`完成：影片狀態 ${r.video?.status}`))
    .catch((e) => {
      console.error(`失敗：${e.message}`);
      process.exit(1);
    });
}
