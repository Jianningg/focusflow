import { fail } from "./auth.js";

// Online transcription for YouTube videos: Gemini reads the public YouTube URL
// itself, so nothing is downloaded (cloud hosts are bot-blocked by YouTube).
// Timestamps are model estimates and less exact than Whisper's.
const PROMPT =
  "請將這支教學影片的語音逐字轉寫為台灣繁體中文，不要摘要、改寫或省略。" +
  "依講者說話的自然句子分段，每段約 10 到 40 秒，時間以影片實際播放秒數為準。" +
  "回傳 JSON：duration 為影片總秒數，segments 為陣列，每項含 start、end（秒，數字）與 text。";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function normalizeTranscript(raw) {
  const segments = (Array.isArray(raw?.segments) ? raw.segments : [])
    .map((s) => ({
      start: Number(s?.start),
      end: Number(s?.end),
      text: typeof s?.text === "string" ? s.text.trim() : "",
    }))
    .filter(
      (s) =>
        s.text &&
        Number.isFinite(s.start) &&
        Number.isFinite(s.end) &&
        s.start >= 0 &&
        s.end > s.start,
    )
    .sort((a, b) => a.start - b.start);
  if (!segments.length) fail(502, "Gemini 沒有產生可用的逐字稿片段");
  // The model sometimes reports a duration shorter than its own last segment.
  const reported = Number(raw?.duration);
  const duration = Math.max(
    Number.isFinite(reported) && reported > 0 ? reported : 0,
    ...segments.map((s) => s.end),
  );
  if (duration > 86400) fail(502, "Gemini 回報的影片時長無效");
  return { duration, segments };
}

export async function transcribeYouTube(youtubeId, { attempts = 3 } = {}) {
  if (!process.env.GEMINI_API_KEY) fail(503, "Gemini 尚未設定，無法產生逐字稿");
  const model =
    process.env.GEMINI_TRANSCRIBE_MODEL ||
    process.env.GEMINI_MODEL ||
    "gemini-3.5-flash";
  let last = "Gemini 逐字稿服務暫時不可用";
  for (let i = 0; i < attempts; i++) {
    if (i) await sleep(Number(process.env.GEMINI_RETRY_MS ?? 5000) * i);
    let response;
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY,
          },
          signal: AbortSignal.timeout(600000),
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    fileData: {
                      fileUri: `https://www.youtube.com/watch?v=${youtubeId}`,
                      mimeType: "video/*",
                    },
                  },
                  { text: PROMPT },
                ],
              },
            ],
            generationConfig: {
              temperature: 0,
              responseMimeType: "application/json",
              responseSchema: {
                type: "OBJECT",
                properties: {
                  duration: { type: "NUMBER" },
                  segments: {
                    type: "ARRAY",
                    items: {
                      type: "OBJECT",
                      properties: {
                        start: { type: "NUMBER" },
                        end: { type: "NUMBER" },
                        text: { type: "STRING" },
                      },
                      required: ["start", "end", "text"],
                    },
                  },
                },
                required: ["duration", "segments"],
              },
            },
          }),
        },
      );
    } catch {
      last = "無法連線 Gemini 逐字稿服務";
      continue;
    }
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      last = `Gemini 逐字稿服務錯誤（HTTP ${response.status}）${detail?.error?.message ? "：" + String(detail.error.message).slice(0, 200) : ""}`;
      if ([429, 500, 503].includes(response.status)) continue;
      break;
    }
    const payload = await response.json().catch(() => null);
    const candidate = payload?.candidates?.[0];
    const text = candidate?.content?.parts?.map((p) => p.text || "").join("");
    if (candidate?.finishReason === "MAX_TOKENS")
      fail(502, "影片太長，Gemini 逐字稿輸出被截斷");
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      last = "Gemini 逐字稿格式不符";
      continue;
    }
    return normalizeTranscript(parsed);
  }
  fail(502, last);
}
