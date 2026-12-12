// Demo only: replaces Gemini HTTP calls with canned local responses.
import fs from "node:fs";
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
  // Answer: find source ids by text, then write the canned answer.
  const payload = JSON.parse(parts.find((p) => p.text?.startsWith("{")).text);
  const ids = {};
  for (const src of payload.sources) ids[src.text] = Number(src.id.slice(1));
  const find = (kw) => { for (const [t, n] of Object.entries(ids)) if (t.includes(kw)) return n; return null; };
  const a = find("簡稱 DBMS"), b = find("四種基本操作"), c = find("減少資料重複");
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
