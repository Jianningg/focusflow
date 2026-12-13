// Demo only: replaces Gemini HTTP calls with canned local responses.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
const lecture = JSON.parse(fs.readFileSync(new URL("./lecture.json", import.meta.url)));
const real = globalThis.fetch;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DIM = 768;
function vec(text) {
  const v = new Array(DIM).fill(0);
  const t = text.replace(/\s/g, "");
  for (let i = 0; i < t.length; i++) {
    for (const g of [t[i], t.slice(i, i + 2)]) {
      let h = 0; for (const c of g) h = (h * 31 + c.codePointAt(0)) >>> 0;
      v[h % DIM] += g.length;
    }
  }
  v[0] += 0.01;
  return v;
}
const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { "content-type": "application/json" } });
const reply = (o) => json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(o) }] } }] });
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (!u.startsWith("https://generativelanguage.googleapis.com/")) return real(url, init);
  const body = JSON.parse(init.body);
  if (u.includes(":batchEmbedContents"))
    return json({ embeddings: body.requests.map((r) => ({ values: vec(r.content.parts[0].text) })) });
  const parts = body.contents?.flatMap((c) => c.parts) || [];
  if (parts.some((p) => p.fileData)) {
    await sleep(6000);
    return reply({ duration: lecture.duration, segments: lecture.segments.map(({ start, end, text }) => ({ start, end, text })) });
  }
  if (body.generationConfig?.responseModalities?.includes("AUDIO")) return json(speech(parts[0].text));
  // Answer: find source ids by text, then write the canned answer.
  const payload = JSON.parse(parts.find((p) => p.text?.startsWith("{")).text);
  const ids = {};
  for (const src of payload.sources) ids[src.text] = Number(src.id.slice(1));
  const find = (kw) => { for (const [t, n] of Object.entries(ids)) if (t.includes(kw)) return n; return null; };
  const a = find("簡稱 DBMS"), b = find("四種基本操作"), c = find("減少資料重複");
  if (payload.lessonRequest) {
    await sleep(3000);
    return reply(lesson(a || 1, b || a || 1, c || a || 1));
  }
  await sleep(4000);
  if (!a) return reply({ sufficient: false, answer: "", used: [] });
  return reply({
    sufficient: true,
    answer: `資料庫管理系統（DBMS）是用來建立、維護和使用資料庫的軟體，例如 MySQL、PostgreSQL [S${a}]。` +
      (b ? `它提供新增、查詢、修改、刪除四種基本操作 [S${b}]` : "") +
      (c ? `；和傳統檔案系統相比，還能減少資料重複、維持一致性 [S${c}]。` : "。"),
    used: [a, b, c].filter(Boolean),
  });
};

// Canned AI mini-lesson grounded in the demo lecture (sources by S number).
function lesson(a, b, c) {
  return {
    sufficient: true,
    title: "三分鐘看懂資料庫管理系統",
    hook: "選課資料存在哪裡？又是誰在管？",
    steps: [
      { heading: "DBMS 是什麼", say: "資料庫管理系統，簡稱 DBMS，是用來建立、維護和使用資料庫的軟體。", kind: "term", items: ["DBMS", "建立、維護、使用資料庫的軟體"], sources: [a] },
      { heading: "四種基本操作", say: "它提供新增、查詢、修改、刪除四種操作，使用者不用自己處理檔案。", kind: "flow", items: ["新增", "查詢", "修改", "刪除"], sources: [b] },
      { heading: "和檔案系統比", say: "比起傳統檔案系統，它能減少資料重複，並維持資料一致。", kind: "compare", items: ["檔案系統：資料容易重複", "DBMS：減少重複、保持一致"], sources: [c] },
    ],
    example: { say: "像 MySQL、PostgreSQL，都是常見的資料庫管理系統。", sources: [a] },
    summary: ["DBMS 是管理資料庫的軟體", "新增、查詢、修改、刪除", "減少重複、維持一致"],
    quiz: { question: "下列哪一個不是 DBMS 的基本操作？", options: ["查詢", "編譯", "刪除"], answer: 1, explain: "基本操作是新增、查詢、修改、刪除。" },
  };
}

// Local stand-in voice (espeak-ng) so timing can be checked offline; production uses Gemini TTS.
function speech(text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-voice-"));
  const lines = text.split("\n\n");
  const rate = 22050;
  const pcm = [];
  const gap = Buffer.alloc(Math.round(rate * 0.8) * 2);
  lines.forEach((line, i) => {
    const file = path.join(dir, `${i}.wav`);
    execFileSync("espeak-ng", ["-v", "cmn", "-s", "190", "-w", file, line]);
    const wav = fs.readFileSync(file);
    pcm.push(wav.subarray(44), gap);
  });
  const data = Buffer.concat(pcm);
  const head = Buffer.alloc(44);
  head.write("RIFF", 0, "ascii"); head.writeUInt32LE(36 + data.length, 4); head.write("WAVE", 8, "ascii");
  head.write("fmt ", 12, "ascii"); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write("data", 36, "ascii"); head.writeUInt32LE(data.length, 40);
  fs.rmSync(dir, { recursive: true, force: true });
  return { candidates: [{ content: { parts: [{ inlineData: { mimeType: "audio/wav", data: Buffer.concat([head, data]).toString("base64") } }] } }] };
}
