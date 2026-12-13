// AI narration for the lesson video: one Gemini TTS call per script version
// reads every scene's line; the browser splits the audio at the pauses.
import { fail } from "./auth.js";
import { geminiTimeoutMs } from "./ai-provider.js";

const clip = (value, max) => {
  const chars = Array.from(String(value || "").replace(/\s+/g, " ").trim());
  return chars.length > max ? chars.slice(0, max).join("") : chars.join("");
};
const end = (text) => (text && !/[。！？!?]$/.test(text) ? `${text}。` : text);

/**
 * One spoken line per lesson scene, in scene order. Must stay in step with
 * lessonStoryboard in the frontend (a test checks both agree).
 */
export function narrationLines(topic, lesson) {
  if (!lesson?.steps?.length) return [];
  const lines = [end(`同學問：${clip(topic, 60)}`) + (lesson.hook ? ` ${end(lesson.hook)}` : "")];
  lesson.steps.slice(0, 4).forEach((step) => lines.push(end(step.say)));
  if (lesson.example?.say) lines.push(end(`舉個例子，${lesson.example.say}`));
  if (lesson.summary?.length) lines.push(end(`重點整理：${lesson.summary.slice(0, 3).join("；")}`));
  if (lesson.quiz) lines.push(`小測驗：${end(lesson.quiz.question)} 答案是 ${"ABC"[lesson.quiz.answer]}，${end(lesson.quiz.explain || lesson.quiz.options[lesson.quiz.answer])}`);
  lines.push("想聽完整講解，回到課程看老師的原片。");
  return lines;
}

const STYLE = "台灣華語，像大學助教講解：清楚、平穩、親切，語速中等；每一段之間停頓約一秒。";
const cache = new Map();

function wavDuration(buffer) {
  if (buffer.length < 44 || buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") return 0;
  const rate = buffer.readUInt32LE(24), channels = buffer.readUInt16LE(22), bits = buffer.readUInt16LE(34);
  return rate && channels && bits ? (buffer.length - 44) / (rate * channels * bits / 8) : 0;
}

function pcmToWav(pcm, rate) {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0, "ascii"); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVE", 8, "ascii");
  head.write("fmt ", 12, "ascii"); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write("data", 36, "ascii"); head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

/** Returns a WAV Buffer. Cached per key so preview and render share one call. */
export async function generateNarration({ key, lines }) {
  if (cache.has(key)) return cache.get(key);
  if (!process.env.GEMINI_API_KEY) fail(503, "Gemini 尚未設定，無法產生 AI 旁白");
  const model = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
  const voice = process.env.GEMINI_TTS_VOICE || "Kore";
  if (!/^[a-zA-Z0-9.-]+$/.test(model) || !/^[a-zA-Z0-9_-]+$/.test(voice)) fail(503, "Gemini 語音設定無效");
  let response;
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
      signal: AbortSignal.timeout(Math.max(geminiTimeoutMs(), 60000)),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: lines.join("\n\n"), speech_metadata: { style: STYLE } }] }],
        generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice } } },
      }),
    });
  } catch (error) {
    fail(503, error?.name === "TimeoutError" ? "AI 旁白產生逾時，請稍後再試" : "Gemini 語音暫時無法連線");
  }
  if (response.status === 429) fail(429, "今天的 Gemini 語音免費額度可能已用完，可先不加旁白產生短片，或明天再試");
  if (!response.ok) fail(503, "Gemini 語音服務不可用，請稍後再試");
  let audio;
  try {
    const payload = await response.json();
    const part = payload.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
    audio = Buffer.from(part.inlineData.data, "base64");
    // Older TTS models answer headerless 16-bit PCM (audio/L16;rate=24000).
    if (!wavDuration(audio) && /l16|pcm/i.test(part.inlineData.mimeType || "")) {
      audio = pcmToWav(audio, Number(/rate=(\d+)/.exec(part.inlineData.mimeType)?.[1]) || 24000);
    }
  } catch {
    fail(503, "Gemini 沒有回傳語音，請重試");
  }
  if (!wavDuration(audio)) fail(503, "Gemini 語音格式不符，請重試");
  cache.set(key, audio);
  while (cache.size > 6) cache.delete(cache.keys().next().value);
  return audio;
}

export { wavDuration, pcmToWav };
