import { fail } from "./auth.js";

const BATCH = 100;
export const embeddingModel = () =>
  process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
const dimensions = () => {
  const n = Number(process.env.EMBEDDING_DIMENSIONS || 768);
  return Number.isSafeInteger(n) && n > 0 && n <= 3072 ? n : 768;
};
export const embeddingsEnabled = () => Boolean(process.env.GEMINI_API_KEY);

export function normalize(vector) {
  const norm = Math.hypot(...vector);
  if (!Number.isFinite(norm) || norm === 0) fail(503, "向量服務回傳無效向量");
  return vector.map((v) => v / norm);
}
export function cosine(a, b) {
  if (!a?.length || a.length !== b?.length) return -1;
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : -1;
}

// taskType: RETRIEVAL_DOCUMENT for course segments, RETRIEVAL_QUERY for questions.
export async function embedTexts(texts, taskType) {
  if (!embeddingsEnabled()) fail(503, "Gemini 尚未設定，無法產生向量");
  const model = embeddingModel();
  const out = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const chunk = texts.slice(i, i + BATCH);
    let response;
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY,
          },
          signal: AbortSignal.timeout(30000),
          body: JSON.stringify({
            requests: chunk.map((text) => ({
              model: `models/${model}`,
              content: { parts: [{ text }] },
              taskType,
              outputDimensionality: dimensions(),
            })),
          }),
        },
      );
    } catch {
      fail(503, "向量服務暫時無法連線");
    }
    if (!response.ok) fail(503, `向量服務不可用（HTTP ${response.status}）`);
    let payload;
    try {
      payload = await response.json();
    } catch {
      fail(503, "向量服務回應格式不符");
    }
    const vectors = payload.embeddings?.map((e) => e.values);
    if (
      !Array.isArray(vectors) ||
      vectors.length !== chunk.length ||
      vectors.some((v) => !Array.isArray(v) || !v.length)
    )
      fail(503, "向量服務回應數量不符");
    out.push(...vectors.map(normalize));
  }
  return out;
}
