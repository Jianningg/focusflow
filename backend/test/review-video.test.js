import test from "node:test";
import assert from "node:assert/strict";
import * as reviewVideo from "../../frontend/focus-flow/src/review-video.js";
const { createReviewStoryboard, renderReviewVideo } = reviewVideo;

const source = (extra = {}) => ({ segment: "seg-1", video: "video-1", start: 12, end: 18.5, text: "先觀察問題，再驗證假設。", ...extra });

test("new storyboards select the lecture template; kinetic and classic stay explicit source-backed options", () => {
  const options = { topic: "驗證假設", evidence: [source()] };
  assert.equal(createReviewStoryboard(options).template, "lecture");
  const kinetic = createReviewStoryboard({ ...options, template: "kinetic" });
  const classic = createReviewStoryboard({ ...options, template: "classic" });
  assert.equal(kinetic.template, "kinetic");
  assert.equal(classic.template, "classic");
  assert.deepEqual(kinetic.scenes, classic.scenes);
  assert.equal(typeof reviewVideo.drawReviewFrame, "function");
});

test("unknown templates fail explicitly before recording or accepting source content", async () => {
  assert.throws(() => createReviewStoryboard({ topic: "主題", evidence: [source()], template: "invented" }), /模板/);
  await assert.rejects(renderReviewVideo({ topic: "主題", evidence: [source()], template: "invented" }), /模板/);
});

test("storyboard keeps exact original source and its real time range", () => {
  const evidence = [source({ text: "  原文\n保留空白與標點。  " })];
  const board = createReviewStoryboard({ topic: "驗證假設", evidence, courseTitle: "研究入門", template: "kinetic" });
  assert.equal(board.duration, 30);
  assert.deepEqual([board.width, board.height], [720, 1280]);
  assert.equal(board.scenes[0].kind, "intro");
  assert.equal(board.scenes.at(-1).kind, "outro");
  assert.equal(board.scenes[0].end, 3);
  assert.equal(board.scenes.at(-1).start, 27);
  const quote = board.scenes.find((scene) => scene.kind === "source");
  assert.deepEqual(quote.source, evidence[0]);
  assert.equal(quote.text, evidence[0].text);
  assert.match(quote.caption, /00:12–00:18\.5/);
  assert.match(quote.caption, /課程教材/);
  assert.equal(quote.truncated, false);
  assert.deepEqual(evidence, [source({ text: "  原文\n保留空白與標點。  " })]);
});

test("at most three quotes fill a continuous 30 second timeline", () => {
  const board = createReviewStoryboard({ template: "kinetic", topic: "重點", evidence: Array.from({ length: 8 }, (_, i) => source({ segment: `seg-${i}`, start: i, end: i + 1 })) });
  const quotes = board.scenes.filter((scene) => scene.kind === "source");
  assert.equal(quotes.length, 3);
  assert.deepEqual(quotes.map(({ start, end }) => [start, end]), [[3, 11], [11, 19], [19, 27]]);
  for (let i = 1; i < board.scenes.length; i++) assert.equal(board.scenes[i].start, board.scenes[i - 1].end);
});

test("time captions carry rounded milliseconds into the correct minute", () => {
  const quote = createReviewStoryboard({ template: "kinetic", topic: "時間", evidence: [source({ start: 59.9999, end: 3600.125 })] }).scenes[1];
  assert.match(quote.caption, /^01:00–60:00\.125/);
});

test("bounded excerpts preserve complete CJK, emoji and combining glyphs with an explicit ellipsis", () => {
  const glyph = "👩🏽‍🔬é漢";
  const original = glyph.repeat(100);
  const quote = createReviewStoryboard({ template: "kinetic", topic: "原文", evidence: [source({ text: original })] }).scenes[1];
  assert.equal(quote.source.text, original);
  assert.equal(quote.truncated, true);
  assert.ok(quote.text.endsWith("…"));
  const excerpt = quote.text.slice(0, -1);
  assert.ok(original.startsWith(excerpt));
  const clusters = Array.from(new Intl.Segmenter("zh-Hant", { granularity: "grapheme" }).segment(excerpt), ({ segment }) => segment);
  assert.ok(clusters.length <= 150);
  assert.ok(clusters.every((cluster) => ["👩🏽‍🔬", "é", "漢"].includes(cluster)));
  assert.equal(quote.reference, "請回到課程核對完整原文");
});

test("video text uses friendly source titles while keeping implementation IDs internal", () => {
  const evidence = [
    source({ title: "觀察與證據", videoTitle: "備用標題" }),
    source({ title: "", videoTitle: "驗證假設" }),
    source(),
  ];
  const quotes = createReviewStoryboard({ topic: "原文複習", evidence }).scenes.filter((scene) => scene.kind === "source");
  assert.deepEqual(quotes.map((quote) => quote.caption), [
    "00:12–00:18.5 · 觀察與證據",
    "00:12–00:18.5 · 驗證假設",
    "00:12–00:18.5 · 課程教材",
  ]);
  for (const quote of quotes) {
    assert.equal(quote.reference, "請回到課程核對完整原文");
    assert.equal(quote.source.video, "video-1");
    assert.equal(quote.source.segment, "seg-1");
    assert.doesNotMatch([quote.title, quote.text, quote.caption, quote.reference].join(" "), /video-1|seg-1/);
  }
});

test("older browsers without Intl.Segmenter do not split a flag glyph at the excerpt boundary", () => {
  const originalSegmenter = Intl.Segmenter;
  try {
    Intl.Segmenter = undefined;
    const quote = createReviewStoryboard({ template: "kinetic", topic: "原文", evidence: [source({ text: "a".repeat(149) + "🇹🇼b" })] }).scenes[1];
    assert.equal(quote.text, "a".repeat(149) + "🇹🇼…");
  } finally { Intl.Segmenter = originalSegmenter; }
});

test("missing or malformed original sources cannot become a video", () => {
  for (const evidence of [undefined, [], [source({ text: " " })], [source({ segment: "" })], [source({ video: "" })], [source({ start: -1 })], [source({ end: 2 })], [source({ start: "12" })]]) {
    assert.throws(() => createReviewStoryboard({ topic: "主題", evidence }), /來源/);
  }
  assert.throws(() => createReviewStoryboard({ topic: " ", evidence: [source()] }), /主題/);
});

test("already cancelled rendering rejects AbortError even outside a browser", async () => {
  const controller = new AbortController();
  controller.abort();
  const progress = [];
  await assert.rejects(renderReviewVideo({ topic: "主題", evidence: [source()], signal: controller.signal, onProgress: (value) => progress.push(value) }), { name: "AbortError" });
  assert.deepEqual(progress, []);
});

test("server environments get an explicit browser capability error", async () => {
  await assert.rejects(renderReviewVideo({ topic: "主題", evidence: [source()] }), /瀏覽器.*錄影/);
});

test('accepted 300-character topics produce an upload title within the API limit', async () => {
  const {reviewVideoTitle} = await import('../../frontend/focus-flow/src/review-video.js');
  assert.equal(reviewVideoTitle('甲'.repeat(300)).length, 200);
  const emoji = reviewVideoTitle('甲'.repeat(199) + '😀補充');
  assert.ok(emoji.length <= 200);
  assert.ok(!/[\uD800-\uDBFF]$/.test(emoji));
});

test("lecture template: chapters show the question, then each source's own first sentence, with subtitles from the exact excerpt", async () => {
  const { subtitleChunks } = reviewVideo;
  const evidence = [
    source({ title: "外鍵與參照完整性", start: 12, end: 24, text: "參照完整性要求外鍵的值一定要在被參照的資料表中存在，所以修課表不能記錄一門課程表裡沒有的課。" }),
    source({ segment: "seg-2", title: "外鍵", start: 36, end: 48, text: "外鍵是一個欄位，它的值必須對應到另一張資料表的主鍵。例如修課表的學號參照學生表的學號。" }),
  ];
  const board = createReviewStoryboard({ topic: "外鍵和參照完整性有什麼關係？", evidence, courseTitle: "資料庫系統" });
  assert.equal(board.template, "lecture");
  const chapters = board.scenes;
  assert.deepEqual(chapters.map((s) => [s.kind, s.chapter, s.chapters]), [["source", 1, 3], ["source", 2, 3], ["outro", 3, 3]]);
  assert.equal(chapters[0].start, 0);
  assert.equal(chapters.at(-1).end, 30);
  for (let i = 1; i < chapters.length; i++) assert.equal(chapters[i].start, chapters[i - 1].end);
  assert.equal(chapters[0].headline, "外鍵和參照完整性有什麼關係？");
  assert.equal(chapters[1].headline, "外鍵是一個欄位，它的值必須對應到另一張資料表的主鍵");
  assert.ok(evidence[1].text.startsWith(chapters[1].headline));
  assert.deepEqual([chapters[0].label, chapters[0].time, chapters[1].time], ["外鍵與參照完整性", "0:12", "0:36"]);
  for (const chapter of chapters.slice(0, 2)) {
    assert.equal(chapter.subtitles.join(""), chapter.text.replace(/\s+/g, " ").trim());
    assert.ok(chapter.subtitles.every((card) => Array.from(card).length <= 30));
    assert.deepEqual(chapter.source, evidence[chapter.index - 1]);
  }
  assert.deepEqual(chapters[2].stops, [{ time: "0:12", label: "參照完整性要求外鍵的值一定要…" }, { time: "0:36", label: "外鍵是一個欄位" }]);
  const long = createReviewStoryboard({ topic: "長句", evidence: [source(), source({ segment: "s2", text: "資料庫管理系統提供新增、查詢、修改、刪除四種基本操作，讓使用者不用自己處理檔案。" })] });
  assert.equal(long.scenes[1].headline, "資料庫管理系統提供新增、查詢、修改、刪除四種基本操作");
  assert.deepEqual(subtitleChunks("一二三，四五六。七八九", 5), ["一二三，", "四五六。", "七八九"]);
});

test("lecture frames draw with or without footage and footage is cover-fitted inside its card", () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === "measureText") return (text) => ({ width: Array.from(String(text)).length * 20 });
      if (key === "createLinearGradient") return () => ({ addColorStop() {} });
      return (...args) => calls.push([key, args]);
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  const board = createReviewStoryboard({ topic: "主題", evidence: [source()] });
  reviewVideo.drawReviewFrame(ctx, board, 2);
  assert.equal(calls.filter(([key]) => key === "drawImage").length, 0);
  const image = { tag: "frame" };
  calls.length = 0;
  reviewVideo.drawReviewFrame(ctx, board, 2, (scene, local) => {
    assert.equal(scene.kind, "source");
    assert.equal(local, 2);
    return { image, width: 1920, height: 1080 };
  });
  const draws = calls.filter(([key]) => key === "drawImage");
  assert.equal(draws.length, 1);
  assert.equal(draws[0][1][0], image);
  assert.deepEqual(draws[0][1].slice(5), [48, 376, 624, 351]);
  reviewVideo.drawReviewFrame(ctx, board, 29);
});

test("footage plan picks YouTube capture, local media or a placeholder per cited video", async () => {
  const { footagePlan } = await import("../../frontend/focus-flow/src/lecture-footage.js");
  const board = createReviewStoryboard({ topic: "主題", evidence: [source(), source({ segment: "s2", video: "video-2" }), source({ segment: "s3", video: "video-3" })] });
  const plan = footagePlan(board, [{ id: "video-1", youtubeId: "abc" }, { id: "video-2", hasMedia: true }]);
  assert.deepEqual([...plan], [["video-1", { kind: "youtube", youtubeId: "abc" }], ["video-2", { kind: "file" }], ["video-3", { kind: "none" }]]);
});

test("lecture shorts follow the student's answer when sources carry answer points", () => {
  const evidence = [
    source({ point: "資料庫管理系統是用來建立、維護和使用資料庫的軟體", start: 45, end: 75 }),
    source({ segment: "s2", start: 75, end: 100, text: "資料庫管理系統提供新增、查詢、修改、刪除四種基本操作。" }),
  ];
  const board = createReviewStoryboard({ topic: "什麼是資料庫管理系統？", evidence });
  assert.equal(board.answered, true);
  const [first, second, outro] = board.scenes;
  assert.equal(first.question, "什麼是資料庫管理系統？");
  assert.equal(first.headline, "資料庫管理系統是用來建立、維護和使用資料庫的軟體");
  assert.equal(second.headline, "資料庫管理系統提供新增、查詢、修改、刪除四種基本操作");
  assert.equal(first.text, evidence[0].text, "subtitles stay the teacher's original words");
  assert.equal(outro.text, "這題的重點");
  assert.equal(outro.stops[0].label, "資料庫管理系統是用來建立、維…");
  assert.equal(createReviewStoryboard({ topic: "主題", evidence: [source()] }).answered, false);
});

import { narrationLines } from "../src/narration.js";

const lessonFixture = () => ({
  title: "認識資料庫管理系統",
  hook: "選課資料放在哪裡？",
  steps: [
    { heading: "DBMS 是什麼", say: "資料庫管理系統是用來建立、維護和使用資料庫的軟體", kind: "term", items: ["DBMS", "管理資料庫的軟體"], sources: [1] },
    { heading: "基本操作", say: "它提供新增、查詢、修改、刪除。", kind: "flow", items: ["新增", "查詢", "修改", "刪除"], sources: [1, 2] },
  ],
  example: { say: "像 MySQL。", sources: [1] },
  summary: ["DBMS 管理資料庫", "四種操作"],
  quiz: { question: "哪個不是基本操作？", options: ["新增", "查詢", "編譯"], answer: 2, explain: "基本操作是新增、查詢、修改、刪除。" },
});
const lessonEvidence = [source({ title: "1-1 概論" }), source({ segment: "seg-2", start: 40, end: 52, title: "1-1 概論" })];

test("the AI lesson narration has one line per scene and matches the server's lines", () => {
  const lesson = lessonFixture();
  const lines = reviewVideo.lessonNarration("資料庫管理系統是什麼？", lesson);
  assert.deepEqual(lines, narrationLines("資料庫管理系統是什麼？", lesson));
  const board = createReviewStoryboard({ topic: "資料庫管理系統是什麼？", evidence: lessonEvidence, template: "lesson", lesson });
  assert.equal(lines.length, board.scenes.length);
  assert.equal(board.narrated, false);
  assert.match(lines[0], /^同學問：資料庫管理系統是什麼？ 選課資料放在哪裡？$/);
  assert.match(lines.at(-2), /答案是 C，/);
});

test("narration is split at the pauses and stretches each scene to fit its voice", () => {
  const lesson = lessonFixture();
  const lines = reviewVideo.lessonNarration("資料庫管理系統是什麼？", lesson);
  const rate = 8000;
  // Speech-like bursts sized by line length, separated by 0.8 s pauses (plus a 0.25 s mid-line pause).
  let cursor = 0.3;
  const spans = lines.map((line) => {
    const length = Array.from(line).length * 0.18;
    const span = { from: cursor, to: cursor + length };
    cursor += length + 0.8;
    return span;
  });
  const samples = new Float32Array(Math.ceil((cursor + 0.3) * rate));
  spans.forEach(({ from, to }) => {
    const mid = (from + to) / 2;
    for (let i = Math.floor(from * rate); i < to * rate; i++) {
      const t = i / rate;
      if (Math.abs(t - mid) < 0.125) continue;
      samples[i] = 0.3 * Math.sin(2 * Math.PI * 220 * t);
    }

  });
  const voice = reviewVideo.splitNarration(samples, rate, lines);
  assert.equal(voice.length, lines.length);
  voice.forEach((part, i) => {
    assert.ok(Math.abs(part.offset - spans[i].from) < 0.05, `line ${i} starts near ${spans[i].from}: ${part.offset}`);
    assert.ok(Math.abs(part.offset + part.duration - spans[i].to) < 0.05, `line ${i} ends near ${spans[i].to}`);
  });
  const board = createReviewStoryboard({ topic: "資料庫管理系統是什麼？", evidence: lessonEvidence, template: "lesson", lesson, voice });
  assert.equal(board.narrated, true);
  board.scenes.forEach((scene, i) => {
    assert.ok(scene.end - scene.start >= voice[i].duration + 0.5, `scene ${i} holds its voice`);
    assert.deepEqual(scene.voice, voice[i]);
  });
  const quiz = board.scenes.find((scene) => scene.kind === "quiz");
  assert.ok(quiz.revealAt > 2.5 && quiz.revealAt < quiz.voice.duration, "the answer shows when the voice says it");
  assert.equal(board.duration, Math.round(board.scenes.at(-1).end * 10) / 10);
});

test("every AI lesson scene draws, with and without narration timing", () => {
  const ctx = new Proxy({}, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === "measureText") return (text) => ({ width: Array.from(String(text)).length * 20 });
      if (key === "createLinearGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
  const lesson = lessonFixture();
  const board = createReviewStoryboard({ topic: "資料庫管理系統是什麼？", evidence: lessonEvidence, template: "lesson", lesson });
  const voice = reviewVideo.lessonNarration("資料庫管理系統是什麼？", lesson).map((line, i) => ({ offset: i * 10, duration: Array.from(line).length * 0.2 }));
  const voiced = createReviewStoryboard({ topic: "資料庫管理系統是什麼？", evidence: lessonEvidence, template: "lesson", lesson, voice });
  for (const b of [board, voiced]) {
    for (const scene of b.scenes) {
      for (const t of [scene.start, (scene.start + scene.end) / 2, scene.end - 0.05]) reviewVideo.drawReviewFrame(ctx, b, t);
    }
  }
  assert.ok(board.duration > 30, "lessons run longer than the 30-second shorts");
});
