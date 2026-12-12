import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { generateAnswer, geminiTimeoutMs } from "../src/ai-provider.js";

const realFetch = global.fetch;
const KEYS = ["GEMINI_API_KEY", "GEMINI_TIMEOUT_MS", "GEMINI_THINKING_LEVEL", "GEMINI_RETRY_MS"];
const saved = {};
const evidence = [{ title: "資料庫", start: 0, end: 30, text: "主鍵唯一識別每一列。" }];
const ok = () =>
  Response.json({
    candidates: [
      { content: { parts: [{ text: JSON.stringify({ sufficient: true, answer: "主鍵 [S1]", used: [1] }) }] } },
    ],
  });
// Resolves after ms unless the request's signal aborts first, like real fetch.
const slowFetch = (ms, calls) => (url, options) => {
  calls.push(JSON.parse(options.body));
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve(ok()), ms);
    options.signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(options.signal.reason);
    });
  });
};

beforeEach(() => {
  for (const k of KEYS) saved[k] = process.env[k];
  for (const k of KEYS) delete process.env[k];
  process.env.GEMINI_API_KEY = "test-key";
  process.env.GEMINI_RETRY_MS = "0";
});
afterEach(() => {
  global.fetch = realFetch;
  for (const k of KEYS) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
});

test("answer timeout defaults to 90 s and is configurable", () => {
  assert.equal(geminiTimeoutMs(), 90000);
  process.env.GEMINI_TIMEOUT_MS = "120000";
  assert.equal(geminiTimeoutMs(), 120000);
  for (const bad of ["", "abc", "0", "-5"]) {
    process.env.GEMINI_TIMEOUT_MS = bad;
    assert.equal(geminiTimeoutMs(), 90000);
  }
});

test("a slow answer within the timeout succeeds", async () => {
  process.env.GEMINI_TIMEOUT_MS = "2000";
  const calls = [];
  global.fetch = slowFetch(200, calls);
  const result = await generateAnswer({ question: "主鍵？", evidence });
  assert.deepEqual(result, { sufficient: true, answer: "主鍵 [S1]", used: [1] });
  assert.equal(calls.length, 1);
});

test("a timed-out answer fails with 503 and is not retried", async () => {
  process.env.GEMINI_TIMEOUT_MS = "50";
  const calls = [];
  global.fetch = slowFetch(5000, calls);
  await assert.rejects(generateAnswer({ question: "主鍵？", evidence }), (e) => {
    assert.equal(e.status, 503);
    assert.match(e.message, /逾時/);
    return true;
  });
  assert.equal(calls.length, 1);
});

test("a network error is still retried once", async () => {
  let n = 0;
  global.fetch = async () => {
    if (n++ === 0) throw new TypeError("fetch failed");
    return ok();
  };
  const result = await generateAnswer({ question: "主鍵？", evidence });
  assert.equal(result.sufficient, true);
  assert.equal(n, 2);
});

test("thinkingConfig is sent only when GEMINI_THINKING_LEVEL is set", async () => {
  const calls = [];
  global.fetch = slowFetch(0, calls);
  await generateAnswer({ question: "主鍵？", evidence });
  assert.equal(calls[0].generationConfig.thinkingConfig, undefined);
  process.env.GEMINI_THINKING_LEVEL = "low";
  await generateAnswer({ question: "主鍵？", evidence });
  assert.deepEqual(calls[1].generationConfig.thinkingConfig, { thinkingLevel: "low" });
});

test("leaves room for thinking tokens so long answers are not cut off", async () => {
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push(JSON.parse(options.body));
    return ok();
  };
  await generateAnswer({ question: "優點？", evidence });
  assert.ok(calls[0].generationConfig.maxOutputTokens >= 8192);
});

test("a reply cut off at the token limit says so and costs no quota", async () => {
  global.fetch = async () =>
    Response.json({
      candidates: [
        {
          finishReason: "MAX_TOKENS",
          content: { parts: [{ text: '{"sufficient":true,"answer":"資料庫的優點' }] },
        },
      ],
    });
  await assert.rejects(generateAnswer({ question: "優點？", evidence }), (e) => {
    assert.equal(e.status, 503);
    assert.match(e.message, /截斷/);
    assert.match(e.message, /未扣除/);
    return true;
  });
});
