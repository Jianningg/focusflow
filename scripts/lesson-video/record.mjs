// Teacher flow for the AI lesson video in the local demo app; saves the
// rendered lesson (lesson.webm) and a screenshot of the render panel.
import { chromium } from "playwright";
import fs from "node:fs";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User } from "../../backend/src/models.js";

const base = "http://127.0.0.1:4000", api = base + "/api/v1";
async function request(route, token, body, method) {
  const r = await fetch(api + route, { method: method || (body ? "POST" : "GET"), headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const j = await r.json(); if (!r.ok) throw Error(route + " " + JSON.stringify(j)); return j;
}
const segments = JSON.parse(fs.readFileSync(new URL("../demo-v3/lecture.json", import.meta.url))).segments.map(({ start, end, text }) => ({ start, end, text }));
const password = "Demo-only-123";
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB_NAME });
const people = [["林老師", "teacher@focusflow.local", "teacher"], ["陳同學", "student@focusflow.local", "student"], ["王同學", "student2@focusflow.local", "student"]];
for (const [name, email, role] of people)
  await User.updateOne({ email }, { $setOnInsert: { name, role, active: true, password: await bcrypt.hash(password, 10) } }, { upsert: true });
const login = async (email, role) => (await request("/auth/login", null, { email, password, role })).token;
const teacher = await login("teacher@focusflow.local", "teacher");
const { course } = await request("/courses", teacher, { title: "資料庫系統概觀", description: "FocusFlow 自製示範教材。", status: "published" });
await request(`/courses/${course._id}/videos`, teacher, { title: "1-1 資料庫系統概觀", duration: 180, segments });
for (const [i, [, email, role]] of people.slice(1).entries()) {
  await request(`/courses/${course._id}/enrollments`, teacher, { email });
  await request(`/courses/${course._id}/questions`, await login(email, role), { question: "什麼是資料庫管理系統？", requestId: `lesson-${i}`, mode: "gemini" });
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: false, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
try {
  const context = await browser.newContext({ viewport: { width: 1180, height: 1300 }, deviceScaleFactor: 1 });
  await context.addInitScript((t) => sessionStorage.setItem("focusflow.token", t), teacher);
  const t = await context.newPage();
  t.on("console", (m) => { if (m.type() === "error") console.log("browser:", m.text()); });
  await t.goto(base + `/#course/${course._id}`);
  await t.getByRole("button", { name: "教材與名單管理" }).click();
  await t.getByRole("button", { name: "使用此問題" }).first().click();
  await t.getByRole("button", { name: "建立腳本", exact: true }).click();
  const script = t.getByRole("article", { name: "腳本：什麼是資料庫管理系統？" });
  await script.waitFor({ timeout: 30000 });
  await script.getByRole("button", { name: "核准腳本", exact: true }).click();
  await script.getByLabel("短片樣式預覽").waitFor();
  await script.getByRole("button", { name: "加入 AI 旁白（Gemini 語音）" }).click();
  await script.getByText("已加入 AI 旁白").waitFor({ timeout: 60000 });
  await script.getByLabel("我有權使用教材並製作站內複習短片").check();
  await script.getByLabel("我已檢查原文引用與內容標示").check();
  await script.locator(".render-controls").screenshot({ path: "render-panel.png" });
  await script.getByRole("button", { name: "一鍵產生 AI 教學影片" }).click();
  await t.getByLabel("短片預覽：什麼是資料庫管理系統？").waitFor({ timeout: 180000 });
  const { shorts } = await request(`/courses/${course._id}/scripts`, teacher);
  const media = await fetch(api + `/shorts/${shorts[0]._id}/media`, { headers: { Authorization: "Bearer " + teacher } });
  fs.writeFileSync("lesson.webm", Buffer.from(await media.arrayBuffer()));
} catch (error) {
  const pages = browser.contexts().flatMap((c) => c.pages());
  if (pages[0]) {
    await pages[0].screenshot({ path: "failure.png", fullPage: true }).catch(() => {});
    console.log("alerts:", await pages[0].locator(".alert").allInnerTexts().catch(() => []));
  }
  throw error;
} finally {
  await browser.close();
  await mongoose.disconnect();
}
