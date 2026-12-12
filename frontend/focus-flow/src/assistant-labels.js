// Plain JS (no JSX) so backend/test can check these strings with node:test.

// Header above the chat. Only extractive mode avoids generative AI.
export function modeBanner(mode) {
  return mode === "gemini"
    ? { title: "生成式 AI 回答（Gemini）", note: "只依課程片段回答並附引用" }
    : { title: "課程片段檢索", note: "未使用生成式 AI" };
}

// Answers cite sources as [1], [2]…; the citation buttons show the same number.
export const citationLabel = (index) => `[${index + 1}]`;
