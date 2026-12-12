import { test } from "node:test";
import assert from "node:assert/strict";
import {
  modeBanner,
  citationLabel,
} from "../../frontend/focus-flow/src/assistant-labels.js";

test("the assistant header says AI is used only in Gemini mode", () => {
  assert.deepEqual(modeBanner("extractive"), {
    title: "課程片段檢索",
    note: "未使用生成式 AI",
  });
  const gemini = modeBanner("gemini");
  assert.match(gemini.title, /生成式 AI/);
  assert.doesNotMatch(gemini.note, /未使用/);
});

test("citation buttons carry the same number as the answer text", () => {
  assert.equal(citationLabel(0), "[1]");
  assert.equal(citationLabel(10), "[11]");
});
