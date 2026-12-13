// Browser check for the lecture-style review short (teacher-demo look).
// Records two real 30 s shorts in Chromium: one from an uploaded local lecture
// video, one from a "YouTube" video. YouTube is replaced by a local stand-in
// embed that speaks the same postMessage commands, and the tab is captured
// with Chromium's auto-accept flag. Nothing touches the production site.
//
// Needs: a running API on :4000 serving the built frontend, its UPLOAD_DIR,
// MONGODB_URI/MONGODB_DB_NAME, Xvfb (run under xvfb-run) and ffmpeg.
//   node scripts/lecture-short-e2e.mjs <lecture.mp4>
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User, Video } from "../backend/src/models.js";

const base = "http://127.0.0.1:4000", api = base + "/api/v1";
const lecture = path.resolve(process.argv[2] || ".local/lecture-e2e/lecture.mp4");
const out = path.resolve(".local/lecture-e2e");
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync("artifacts", { recursive: true });
const LECTURE = fs.readFileSync(lecture);
const segments = JSON.parse(fs.readFileSync(new URL("./demo-v3/lecture.json", import.meta.url))).segments.map(({ start, end, text }) => ({ start, end, text }));

async function request(route, token, body, method) {
  const r = await fetch(api + route, { method: method || (body ? "POST" : "GET"), headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const json = await r.json();
  assert.ok(r.ok, `${route} returned ${r.status} ${JSON.stringify(json)}`);
  return json;
}

const stamp = Date.now(), password = "Lecture-short-e2e-123";
await mongoose.connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB_NAME });
const teacherEmail = `lecture-teacher-${stamp}@test.local`, studentEmail = `lecture-student-${stamp}@test.local`;
for (const [name, email, role] of [["林老師", teacherEmail, "teacher"], ["陳同學", studentEmail, "student"]])
  await User.create({ name, email, role, active: true, password: await bcrypt.hash(password, 10) });
const teacher = (await request("/auth/login", null, { email: teacherEmail, password, role: "teacher" })).token;
const student = (await request("/auth/login", null, { email: studentEmail, password, role: "student" })).token;

async function course(title, youtubeId) {
  const { course } = await request("/courses", teacher, { title, description: "本機驗收", status: "published" });
  const { video } = await request(`/courses/${course._id}/videos`, teacher, { title: "資料庫系統概觀", duration: 180, segments, ...(youtubeId ? { youtubeId } : {}) });
  if (!youtubeId) {
    const file = path.join(process.env.UPLOAD_DIR, `lecture-${stamp}.mp4`);
    fs.copyFileSync(lecture, file);
    await Video.updateOne({ _id: video._id }, { path: file });
  }
  await request(`/courses/${course._id}/enrollments`, teacher, { email: studentEmail });
  for (const [i, q] of ["什麼是資料庫管理系統？", "什麼是資料庫管理系統？"].entries())
    await request(`/courses/${course._id}/questions`, student, { question: q, requestId: `lecture-${stamp}-${title}-${i}`, mode: "extractive" });
  return course;
}

// Stand-in YouTube embed: same postMessage protocol subset as the real one.
const fakeEmbed = `<!doctype html><body style="margin:0;background:#000"><video id=v muted playsinline style="width:100vw;height:100vh;object-fit:contain" src="https://www.youtube-nocookie.com/__lecture.mp4"></video><script>
const v=document.getElementById('v');const q=new URLSearchParams(location.search);v.currentTime=Number(q.get('start')||0);if(q.get('autoplay')==='1')v.play();
let listening=false;const post=()=>{if(listening)parent.postMessage(JSON.stringify({event:'infoDelivery',info:{currentTime:v.currentTime,playerState:v.paused?2:1}}),'*');};setInterval(post,250);
addEventListener('message',e=>{const d=JSON.parse(e.data);if(d.event==='listening'){listening=true;post();return;}
 const a=d.args||[];if(d.func==='seekTo')v.currentTime=a[0];if(d.func==='playVideo')v.play();if(d.func==='pauseVideo')v.pause();if(d.func==='loadVideoById'){v.currentTime=a[0].startSeconds;v.play();}});
</script>`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  headless: false,
  args: ["--no-sandbox", "--auto-accept-this-tab-capture", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
});
const evidence = { checkedAt: new Date().toISOString(), runs: [] };
const footage = {};
try {
  for (const [label, youtubeId] of [["local", null], ["youtube", "ffDemoVid01"]]) {
    const c = await course(`講課短片驗收 ${label} ${stamp}`, youtubeId);
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.addInitScript((t) => sessionStorage.setItem("focusflow.token", t), teacher);
    await context.route("https://www.youtube-nocookie.com/**", (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/__lecture.mp4") {
        // Range support so the stand-in player can seek like YouTube does.
        const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || "");
        const start = range ? Number(range[1]) : 0, end = range && range[2] ? Number(range[2]) : LECTURE.length - 1;
        return route.fulfill({ status: range ? 206 : 200, headers: { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": String(end - start + 1), ...(range ? { "Content-Range": `bytes ${start}-${end}/${LECTURE.length}` } : {}) }, body: LECTURE.subarray(start, end + 1) });
      }
      return route.fulfill({ status: 200, contentType: "text/html", body: fakeEmbed });
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.goto(base + `/#course/${c._id}`);
    await page.getByRole("button", { name: "教材與名單管理" }).click();
    await page.getByRole("button", { name: "使用此問題" }).first().click();
    await page.getByRole("button", { name: "建立腳本", exact: true }).click();
    const script = page.getByRole("article", { name: "腳本：什麼是資料庫管理系統？" });
    await script.getByRole("button", { name: "核准腳本", exact: true }).click();
    assert.equal(await script.getByRole("combobox", { name: /短片樣式/ }).inputValue(), "lecture");
    const preview = script.getByLabel("短片樣式預覽");
    await preview.waitFor();
    if (label === "local") await preview.screenshot({ path: "artifacts/lecture-preview.png" });
    await script.getByLabel("我有權使用教材並製作站內複習短片").check();
    await script.getByLabel("我已檢查原文引用與內容標示").check();
    await script.getByRole("button", { name: "一鍵產生複習短片" }).click();
    if (youtubeId) {
      await page.locator(".lecture-capture-stage").waitFor({ timeout: 10000 });
      await page.waitForTimeout(6000);
      await page.screenshot({ path: path.join(out, "capture-stage.png") });
    }
    await page.getByLabel("短片預覽：什麼是資料庫管理系統？").waitFor({ timeout: 70000 });
    assert.equal(await page.locator(".lecture-capture-stage").count(), 0, "capture stage must be removed");
    const { shorts } = await request(`/courses/${c._id}/scripts`, teacher);
    const r = await fetch(api + `/shorts/${shorts[0]._id}/media`, { headers: { Authorization: "Bearer " + teacher } });
    assert.equal(r.status, 200);
    const file = path.join(out, `lecture-short-${label}.webm`);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-count_frames", "-show_entries", "stream=width,height,nb_read_frames:format=duration", "-of", "json", file]));
    // Mean brightness inside the footage card: slide frames are near-white,
    // the placeholder is dark navy.
    const stills = [];
    for (const t of [3, 12, 21, 28.5]) {
      const png = path.join(out, `lecture-${label}-${t}.png`);
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-ss", String(t), "-i", file, "-frames:v", "1", png]);
      const pixels = execFileSync("ffmpeg", ["-loglevel", "error", "-i", png, "-vf", "crop=600:330:60:386,scale=60:33,format=gray", "-f", "rawvideo", "-"]);
      const luma = Math.round(pixels.reduce((a, b) => a + b, 0) / pixels.length);
      stills.push({ t, luma, png: path.relative(process.cwd(), png) });
      footage[label] = [...(footage[label] || []), pixels];
    }
    const run = { label, width: probe.streams[0].width, height: probe.streams[0].height, frames: Number(probe.streams[0].nb_read_frames), stills, errors };
    evidence.runs.push(run);
    console.log(JSON.stringify(run));
    assert.deepEqual([run.width, run.height], [720, 1280]);
    assert.ok(stills.slice(0, 3).every((s) => s.luma > 150), `${label}: footage card must show the lecture slides`);
    assert.deepEqual(errors, []);
    await context.close();
  }
  // Both paths must show the same lecture moments (same slide, same clock).
  evidence.footageDifference = footage.local.slice(0, 3).map((a, i) => {
    const b = footage.youtube[i];
    return Math.round(a.reduce((sum, value, j) => sum + Math.abs(value - b[j]), 0) / a.length * 10) / 10;
  });
  console.log("footage difference", evidence.footageDifference);
  assert.ok(evidence.footageDifference.every((d) => d < 6), "YouTube capture must show the cited moments");
  fs.writeFileSync("artifacts/lecture-short-evidence.json", JSON.stringify(evidence, null, 2) + "\n");
} finally {
  await browser.close();
  await mongoose.disconnect();
}
