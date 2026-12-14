// Narration for the v2 promo: one Gemini TTS call reads every line; the
// recording is split at the pauses (same splitter the app uses).
// Needs GEMINI_API_KEY (env var or a network secret for generativelanguage.googleapis.com).
// Writes voice/NN.wav (mono 24 kHz) and voice/timing.json into the cwd.
import fs from "node:fs";
import { splitNarration } from "../../frontend/focus-flow/src/review-video.js";

const lines = JSON.parse(fs.readFileSync(new URL("./lines.json", import.meta.url)));
const model = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
const voice = process.env.GEMINI_TTS_VOICE || "Kore";
const style = "台灣華語，溫暖有活力的產品介紹口吻，清楚、自然、語速中等偏快；每一段之間停頓約一秒。";
const headers = { "Content-Type": "application/json" };
if (process.env.GEMINI_API_KEY) headers["x-goog-api-key"] = process.env.GEMINI_API_KEY;
const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
  method: "POST", headers,
  body: JSON.stringify({
    contents: [{ role: "user", parts: [{ text: lines.join("\n\n"), speech_metadata: { style } }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice } } },
  }),
});
if (!r.ok) { console.error("Gemini TTS failed:", r.status, (await r.text()).slice(0, 400)); process.exit(1); }
const part = (await r.json()).candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
let audio = Buffer.from(part.inlineData.data, "base64");
let rate = 24000, pcm;
if (audio.toString("ascii", 0, 4) === "RIFF") {
  rate = audio.readUInt32LE(24);
  let at = 12;
  while (at < audio.length - 8 && audio.toString("ascii", at, at + 4) !== "data") at += 8 + audio.readUInt32LE(at + 4);
  pcm = audio.subarray(at + 8);
} else {
  rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || "")?.[1]) || 24000;
  pcm = audio;
}
const samples = new Float32Array(pcm.length / 2);
for (let i = 0; i < samples.length; i++) samples[i] = pcm.readInt16LE(i * 2) / 32768;
const parts = splitNarration(samples, rate, lines);
fs.mkdirSync("voice", { recursive: true });
const wav = (data) => {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0, "ascii"); head.writeUInt32LE(36 + data.length, 4); head.write("WAVE", 8, "ascii");
  head.write("fmt ", 12, "ascii"); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write("data", 36, "ascii"); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
};
parts.forEach((p, i) => {
  const a = Math.floor(p.offset * rate) * 2, b = a + Math.floor(p.duration * rate) * 2;
  fs.writeFileSync(`voice/${String(i).padStart(2, "0")}.wav`, wav(pcm.subarray(a, b)));
});
fs.writeFileSync("voice/full.wav", wav(pcm));
fs.writeFileSync("voice/timing.json", JSON.stringify({ model, voice, lines, parts }, null, 1));
console.log(parts.map((p, i) => `${i}: ${p.duration.toFixed(2)}s`).join("\n"));
