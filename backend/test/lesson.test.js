import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeLesson, lessonText, generateLesson } from "../src/lesson.js";

const raw = () => ({
  sufficient: true,
  title: "認識資料庫管理系統",
  hook: "每天用的選課系統，資料放在哪裡？",
  steps: [
    { heading: "DBMS 是什麼", say: "資料庫管理系統是用來建立、維護和使用資料庫的軟體。", kind: "term", items: ["DBMS", "管理資料庫的軟體"], sources: [1] },
    { heading: "四種基本操作", say: "它提供新增、查詢、修改、刪除。", kind: "flow", items: ["新增", "查詢", "修改", "刪除"], sources: [2, 2, 7] },
    { heading: "沒有出處的步驟", say: "會被刪掉", kind: "bullets", items: ["x"], sources: [] },
    { heading: "和檔案系統比", say: "可以減少資料重複。", kind: "compare", items: ["只有一項"], sources: [3] },
  ],
  example: { say: "像 MySQL、PostgreSQL。", sources: [1] },
  summary: ["DBMS 管理資料庫", "四種操作", "減少重複"],
  quiz: { question: "哪個不是基本操作？", options: ["新增", "查詢", "編譯"], answer: 2, explain: "基本操作是新增、查詢、修改、刪除。" },
});

test("lessons keep only source-backed steps with valid source numbers and sane visuals", () => {
  const lesson = sanitizeLesson(raw(), 3);
  assert.equal(lesson.steps.length, 3);
  assert.deepEqual(lesson.steps.map((s) => s.sources), [[1], [2], [3]]);
  assert.equal(lesson.steps[2].kind, "bullets", "a compare needs exactly two sides");
  assert.equal(lesson.quiz.answer, 2);
  assert.equal(lesson.example.say, "像 MySQL、PostgreSQL。");
});

test("insufficient or unsourced lessons are refused", () => {
  assert.throws(() => sanitizeLesson({ ...raw(), sufficient: false }, 3), /不足/);
  assert.throws(() => sanitizeLesson({ ...raw(), steps: raw().steps.map((s) => ({ ...s, sources: [9] })) }, 3), /出處/);
});

test("a malformed quiz is dropped rather than shown with a wrong answer", () => {
  const lesson = sanitizeLesson({ ...raw(), quiz: { question: "?", options: ["a", "b"], answer: 5, explain: "" } }, 3);
  assert.equal("quiz" in lesson, false);
});

test("review text names every source time", () => {
  const evidence = [{ title: "1-1", start: 45 }, { title: "1-1", start: 75 }, { title: "1-1", start: 100 }];
  const text = lessonText("什麼是 DBMS？", sanitizeLesson(raw(), 3), evidence);
  assert.match(text, /AI 教學影片腳本/);
  assert.match(text, /\[2\] 1-1 1:15/);
  assert.match(text, /答案：C/);
});

test("generateLesson sends sources as data and returns a sanitized lesson", async () => {
  const original = global.fetch;
  process.env.GEMINI_API_KEY = "lesson-contract";
  let body;
  global.fetch = async (url, init) => {
    body = JSON.parse(init.body);
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(raw()) }] } }] }), { status: 200 });
  };
  try {
    const evidence = [1, 2, 3].map((n) => ({ title: "1-1", start: n * 10, end: n * 10 + 5, text: `原文 ${n}` }));
    const { lesson, text } = await generateLesson({ topic: "什麼是 DBMS？", evidence });
    const sent = JSON.parse(body.contents[0].parts[0].text);
    assert.equal(sent.lessonRequest, true);
    assert.deepEqual(sent.sources.map((s) => s.id), ["S1", "S2", "S3"]);
    assert.match(body.systemInstruction.parts[0].text, /不得加入 sources 沒有的事實/);
    assert.equal(lesson.steps.length, 3);
    assert.match(text, /第 1 步｜DBMS 是什麼/);
  } finally {
    global.fetch = original;
    delete process.env.GEMINI_API_KEY;
  }
});

test("Gemini refusals tell the teacher why, and busy answers are retried", async () => {
  const original = global.fetch;
  process.env.GEMINI_API_KEY = "k";
  process.env.GEMINI_RETRY_MS = "1";
  const evidence = [{ title: "1-1", start: 0, end: 10, text: "資料庫是相關資料的集合。" }];
  const answer = (status) => new Response(JSON.stringify({ error: { status: "X", message: "nope" } }), { status });
  const quiet = console.error;
  console.error = () => {};
  try {
    let calls = 0;
    global.fetch = async () => { calls++; return answer(429); };
    await assert.rejects(generateLesson({ topic: "資料庫？", evidence }), (e) => e.status === 429 && /免費額度/.test(e.message));
    assert.equal(calls, 3, "rate limits get two retries");
    global.fetch = async () => answer(503);
    await assert.rejects(generateLesson({ topic: "資料庫？", evidence }), /太忙/);
    calls = 0;
    global.fetch = async () => { calls++; return answer(400); };
    await assert.rejects(generateLesson({ topic: "資料庫？", evidence }), /HTTP 400/);
    assert.equal(calls, 1, "a bad request is not retried");
    global.fetch = async () => answer(404);
    await assert.rejects(generateLesson({ topic: "資料庫？", evidence }), /GEMINI_MODEL/);
  } finally {
    global.fetch = original;
    console.error = quiet;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_RETRY_MS;
  }
});
