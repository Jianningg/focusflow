// Captures app screens for the 28 s vertical promo (local demo environment only).
// Run via scripts/promo-vertical/run.sh. Writes PNGs + boxes.json into the cwd.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User, Video } from "../../backend/src/models.js";

const base = "http://127.0.0.1:4000", api = base + "/api/v1";
const lecture = path.resolve(process.argv[2]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(route, token, body, method) {
  const r = await fetch(api + route, { method: method || (body ? "POST" : "GET"), headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const j = await r.json(); if (!r.ok) throw Error(route + " " + JSON.stringify(j)); return j;
}
const segments = JSON.parse(fs.readFileSync(new URL("../demo-v3/lecture.json", import.meta.url))).segments.map(({ start, end, text }) => ({ start, end, text }));
const password = "Demo-only-123";
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB_NAME });
const people = [["林老師", "teacher@focusflow.local", "teacher"], ["陳同學", "student@focusflow.local", "student"], ["王同學", "student2@focusflow.local", "student"], ["李同學", "student3@focusflow.local", "student"]];
for (const [name, email, role] of people)
  await User.updateOne({ email }, { $setOnInsert: { name, role, active: true, password: await bcrypt.hash(password, 10) } }, { upsert: true });
const login = async (email, role) => (await request("/auth/login", null, { email, password, role })).token;
const teacher = await login("teacher@focusflow.local", "teacher");
const students = [];
for (const [, email, role] of people.slice(1)) students.push(await login(email, role));

const { course } = await request("/courses", teacher, { title: "資料庫系統概觀", description: "認識資料庫與資料庫管理系統的基本觀念（FocusFlow 自製示範教材）。", status: "published" });
const { video } = await request(`/courses/${course._id}/videos`, teacher, { title: "1-1 資料庫系統概觀", duration: 180, segments });
const file = path.join(process.env.UPLOAD_DIR, "promo-lecture.mp4");
fs.copyFileSync(lecture, file);
await Video.updateOne({ _id: video._id }, { path: file });
for (const [, email] of people.slice(1)) await request(`/courses/${course._id}/enrollments`, teacher, { email });
// Other students' questions feed the hotspot panel (canned local Gemini).
for (const [i, token] of students.slice(1).entries())
  await request(`/courses/${course._id}/questions`, token, { question: "什麼是資料庫管理系統？", requestId: `promo-${i}`, mode: "gemini" });
await request(`/courses/${course._id}/questions`, students[2], { question: "資料庫和檔案系統差在哪？", requestId: "promo-x", mode: "extractive" });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: false, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const boxes = {};
async function session(token, width = 1180, height = 1300) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  await context.addInitScript((t) => sessionStorage.setItem("focusflow.token", t), token);
  const page = await context.newPage();
  await page.addStyleTag?.({ content: "" }).catch(() => {});
  return page;
}
// Screenshot an element; record target boxes relative to it (CSS px).
async function shot(name, locator, targets = {}) {
  await locator.scrollIntoViewIfNeeded();
  await sleep(250);
  const box = await locator.boundingBox();
  await locator.screenshot({ path: `${name}.png`, animations: "disabled", caret: "hide" });
  const rel = {};
  for (const [key, target] of Object.entries(targets)) {
    const b = await target.boundingBox();
    if (b) rel[key] = [b.x - box.x + b.width / 2, b.y - box.y + b.height / 2];
  }
  boxes[name] = { width: box.width, height: box.height, targets: rel };
}
const pausePlayer = (page, t) => page.evaluate(async (t) => {
  const v = document.querySelector(".ff-player-shell video");
  v.pause();
  if (Math.abs(v.currentTime - t) > 0.2) { v.currentTime = t; await new Promise((r) => v.addEventListener("seeked", r, { once: true })); }
}, t).then(() => sleep(1500));
// Show a real frame of the generated short instead of a loading state.
const settleShort = (page) => page.waitForFunction(() => document.querySelector(".short-review video"), null, { timeout: 15000 }).then(() => page.evaluate(async () => {
  const v = document.querySelector(".short-review video");
  if (v.readyState < 2) await new Promise((r) => v.addEventListener("loadeddata", r, { once: true }));
  if (Math.abs(v.currentTime - 4) > 0.1) { v.currentTime = 4; await new Promise((r) => v.addEventListener("seeked", r, { once: true })); }
  v.controls = false; // native controls draw a loading spinner over a paused blob video
})).then(() => sleep(1500));

try {
  // ---- Student
  const page = await session(students[0]);
  await page.goto(base + `/#course/${course._id}`);
  const playerShell = page.locator(".ff-player-shell");
  await playerShell.locator("video").waitFor();
  await page.waitForFunction(() => document.querySelector(".ff-player-shell video")?.readyState >= 2);
  await pausePlayer(page, 6);
  await page.mouse.move(5, 5);
  await shot("s1-player", playerShell);
  await page.locator("details.mode-details summary").click();
  await page.locator("details.mode-details select").selectOption("gemini");
  await page.locator("details.mode-details summary").click();
  const chat = page.locator(".chat-panel");
  const q = page.locator("#question");
  const text = "什麼是資料庫管理系統？";
  await q.click();
  for (const n of [0, 3, 6, 9, text.length]) {
    await q.fill(text.slice(0, n));
    await shot(`s2-type-${n}`, chat, { input: q, send: page.getByRole("button", { name: "送出問題" }) });
  }
  await page.getByRole("button", { name: "送出問題" }).click();
  await page.locator(".answer-bubble .citation").first().waitFor({ timeout: 60000 });
  await sleep(600);
  const citation = page.locator(".answer-bubble .citation").nth(1);
  await shot("s3-answer", page.locator(".exchange").last(), { citation });
  await citation.click();
  await sleep(1500);
  await pausePlayer(page, 77);
  await page.mouse.move(5, 5);
  await shot("s4-jump", playerShell);
  // LINE binding
  await page.goto(base + "/#profile");
  const line = page.locator("section", { has: page.getByRole("heading", { name: "LINE 學習助教" }) });
  await line.getByRole("button", { name: "產生一次性綁定碼" }).click();
  await line.locator("img").waitFor();
  await shot("s5-line", line);

  // ---- Teacher
  const t = await session(teacher);
  await t.goto(base + `/#course/${course._id}`);
  await t.getByRole("button", { name: "教材與名單管理" }).click();
  const heat = t.locator("section.card", { has: t.getByRole("heading", { name: "學生提問熱點" }) });
  await heat.getByText("次提問").first().waitFor();
  await shot("t1-hotspots", heat, { candidate: heat.getByRole("button", { name: "使用此問題" }).first() });
  await heat.getByRole("button", { name: "使用此問題" }).first().click();
  await t.getByLabel("腳本方式").selectOption("extractive"); // the promo shows the lecture-clip short
  await t.getByRole("button", { name: "建立腳本", exact: true }).click();
  const script = t.getByRole("article", { name: "腳本：什麼是資料庫管理系統？" });
  await script.waitFor();
  await shot("t2-script", script, { approve: script.getByRole("button", { name: "核准腳本", exact: true }) });
  await script.getByRole("button", { name: "核准腳本", exact: true }).click();
  await script.getByLabel("短片樣式預覽").waitFor();
  await script.getByLabel("我有權使用教材並製作站內複習短片").check();
  await script.getByLabel("我已檢查原文引用與內容標示").check();
  const render = script.locator(".render-controls");
  await shot("t3-render", render, { make: script.getByRole("button", { name: "一鍵產生複習短片" }) });
  await script.getByRole("button", { name: "一鍵產生複習短片" }).click();
  const review = t.getByRole("article", { name: "短片審核：什麼是資料庫管理系統？" });
  await t.getByLabel("短片預覽：什麼是資料庫管理系統？").waitFor({ timeout: 70000 });
  const { shorts } = await request(`/courses/${course._id}/scripts`, teacher);
  const media = await fetch(api + `/shorts/${shorts[0]._id}/media`, { headers: { Authorization: "Bearer " + teacher } });
  fs.writeFileSync("short.webm", Buffer.from(await media.arrayBuffer()));
  await settleShort(t);
  await review.getByLabel("我已預覽成品並確認引用與權利").check();
  await shot("t4-review", review, { approve: review.getByRole("button", { name: "核准短片", exact: true }) });
  await review.getByRole("button", { name: "核准短片", exact: true }).click();
  await review.getByRole("button", { name: "發布到學生短片牆" }).waitFor();
  t.on("dialog", (d) => d.accept());
  await settleShort(t);
  await shot("t5-publish", review, { publish: review.getByRole("button", { name: "發布到學生短片牆" }) });
  await review.getByRole("button", { name: "發布到學生短片牆" }).click();
  await t.getByText("短片已發布至學生短片牆", { exact: true }).waitFor();
  await settleShort(t);
  await shot("t6-published", review);
  fs.writeFileSync("boxes.json", JSON.stringify(boxes, null, 1));
} finally {
  await browser.close();
  await mongoose.disconnect();
}
