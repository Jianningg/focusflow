import { mkdir, writeFile, readFile, symlink } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
process.env.PLAYWRIGHT_BROWSERS_PATH ||= path.resolve(".local/playwright");
const browsers = JSON.parse(
  await readFile(
    new URL("../node_modules/playwright-core/browsers.json", import.meta.url),
    "utf8",
  ),
);
const revision = browsers.browsers.find((x) => x.name === "ffmpeg").revision;
const ffmpegDir = path.join(
  process.env.PLAYWRIGHT_BROWSERS_PATH,
  "ffmpeg-" + revision,
);
await mkdir(ffmpegDir, { recursive: true });
await symlink(
  process.env.FFMPEG_PATH || "/usr/bin/ffmpeg",
  path.join(ffmpegDir, "ffmpeg-linux"),
).catch((e) => {
  if (e.code !== "EEXIST") throw e;
});
const { chromium } = await import("playwright");
await mkdir("artifacts", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  recordVideo: { dir: "artifacts/raw", size: { width: 1440, height: 960 } },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const start = Date.now();
async function until(seconds) {
  const remaining = start + seconds * 1000 - Date.now();
  if (remaining > 0) await page.waitForTimeout(remaining);
}
async function login(email, password) {
  await page.getByLabel("電子郵件").fill(email);
  await page.getByLabel("密碼", { exact: true }).fill(password);
  await page.getByRole("button", { name: "登入學習空間" }).click();
}
try {
  await page.goto("http://127.0.0.1:5173");
  await login("student@focusflow.local", "Student123!");
  await page.getByRole("heading", { name: /你好/ }).waitFor();
  await page.screenshot({ path: "artifacts/student-dashboard.png" });
  await until(5);
  await page
    .getByRole("button")
    .filter({ hasText: "資料庫設計與應用" })
    .first()
    .click();
  await page.locator("video").waitFor();
  await page.waitForFunction(
    () => document.querySelector("video")?.readyState >= 1,
  );
  await until(9);
  await page
    .getByLabel("課程提問")
    .pressSequentially("什麼是資料正規化？", { delay: 100 });
  await page.getByRole("button", { name: "送出問題" }).click();
  await page.locator(".exchange").last().waitFor();
  await page.screenshot({ path: "artifacts/course-answer.png" });
  await until(18);
  await page.locator(".exchange").last().locator(".citation").nth(1).click();
  await page.waitForFunction(() => {
    const v = document.querySelector("video");
    return v && v.currentTime >= 12 && v.currentTime < 16;
  });
  await page.screenshot({ path: "artifacts/citation-seek.png" });
  await until(25);
  await page.getByRole("button", { name: "登出", exact: true }).click();
  await page.getByRole("button", { name: "我是教師" }).click();
  await login("teacher@focusflow.local", "Teacher123!");
  await page.getByRole("heading", { name: /你好/ }).waitFor();
  await until(32);
  assert.deepEqual(errors, []);
  await writeFile(
    "artifacts/browser-evidence.json",
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        studentLogin: true,
        coursePlayback: true,
        questionWithCitations: true,
        citationSeekSeconds: 12,
        teacherLogin: true,
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
} finally {
  await context.close();
  await browser.close();
}
const source = await page.video().path();
const r = spawnSync(
  "ffmpeg",
  [
    "-y",
    "-i",
    source,
    "-t",
    "30",
    "-vf",
    "fps=30",
    "-c:v",
    "libx264",
    "-preset",
    "fast",
    "-threads",
    "2",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "artifacts/focusflow-demo.mp4",
  ],
  { stdio: "inherit" },
);
if (r.status) process.exit(r.status);
console.log("Recorded actual FocusFlow workflow: artifacts/focusflow-demo.mp4");
