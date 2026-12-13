// Source-backed review shorts. Text templates draw cards only; the "lecture"
// template also shows the cited lecture footage (see lecture-footage.js).
// The "lesson" template animates a Gemini mini-lesson, optionally with Gemini TTS narration.
const WIDTH = 720;
const HEIGHT = 1280;
const DURATION = 30;
const FPS = 20;
const MAX_BYTES = 12 * 1024 * 1024;
const FONT = '"Noto Sans CJK TC", "Noto Sans", system-ui, sans-serif';

function graphemes(text) {
  if (typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter("zh-Hant", { granularity: "grapheme" }).segment(text), ({ segment }) => segment);
  }
  // Older engines still keep surrogate pairs, combining marks, flags and ZWJ emoji whole.
  const result = [];
  for (const char of text) {
    const flagPair = /\p{Regional_Indicator}/u.test(char) && /^\p{Regional_Indicator}$/u.test(result.at(-1) || "");
    if (result.length && (/\p{Mark}|\p{Emoji_Modifier}|\uFE0F/u.test(char) || char === "\u200d" || result.at(-1).endsWith("\u200d") || flagPair)) result[result.length - 1] += char;
    else result.push(char);
  }
  return result;
}

function excerpt(text, limit) {
  const parts = graphemes(text);
  return parts.length > limit ? { text: parts.slice(0, limit).join("") + "…", truncated: true } : { text, truncated: false };
}

function timestamp(seconds) {
  const milliseconds = Math.round(seconds * 1000);
  const minutes = Math.floor(milliseconds / 60000);
  const rest = String((milliseconds % 60000) / 1000);
  return `${String(minutes).padStart(2, "0")}:${Number(rest) < 10 ? "0" : ""}${rest}`;
}

/** A 30 second source-backed timeline. `source.text` is the untouched full original. */
export const REVIEW_TEMPLATES = ["lesson", "lecture", "kinetic", "classic"];

function shortTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

// Split an original excerpt into subtitle cards without changing a character:
// prefer breaks after punctuation, never exceed `limit` graphemes per card.
export function subtitleChunks(text, limit = 30) {
  const parts = graphemes(String(text).replace(/\s+/g, " ").trim());
  const chunks = [];
  let start = 0;
  while (start < parts.length) {
    let end = Math.min(parts.length, start + limit);
    if (end < parts.length) {
      for (let i = end; i > start + Math.floor(limit / 2); i--) {
        if (/[，。！？；：、,.!?;:）)」』]/.test(parts[i - 1])) { end = i; break; }
      }
    }
    const chunk = parts.slice(start, end).join("").trim();
    if (chunk) chunks.push(chunk);
    start = end;
  }
  return chunks;
}

// The opening clause(s) of an original excerpt, cut at punctuation when it is
// long. Only characters from the source are used; a cut mid-clause gets "…".
function firstSentence(text, limit = 28) {
  const flat = String(text).replace(/\s+/g, " ").trim();
  const match = flat.match(/^[^。！？!?；;]+/);
  const parts = graphemes(match ? match[0] : flat);
  if (parts.length <= limit) return parts.join("").replace(/[，、,]$/, "");
  for (let i = limit; i >= Math.floor(limit / 2); i--) {
    if (/[，、,：:]/.test(parts[i - 1])) return parts.slice(0, i - 1).join("");
  }
  return parts.slice(0, limit).join("") + "…";
}

/** Teacher-demo style: each chapter = headline, lecture footage, label and subtitles. */
function lectureStoryboard({ title, course, selected, reducedMotion }) {
  // With answer points the short follows the student's answer: the question
  // stays on top and each chapter's headline is the answer sentence citing it.
  const answered = selected.some((source) => typeof source.point === "string" && source.point.trim());
  const total = selected.length + 1;
  const body = DURATION - 3;
  const scenes = selected.map((source, index) => {
    const quote = excerpt(source.text, 150);
    const label = excerpt(String(source.title || source.videoTitle || "課程教材"), 24).text;
    const point = typeof source.point === "string" && source.point.trim() ? excerpt(source.point.trim(), 60).text : "";
    return {
      kind: "source", start: index * body / selected.length, end: (index + 1) * body / selected.length,
      headline: answered ? (point || firstSentence(source.text)) : index === 0 ? title : firstSentence(source.text),
      question: answered ? title : "", point,
      title, ...quote, subtitles: subtitleChunks(quote.text), source: { ...source },
      label, time: shortTime(source.start),
      caption: `${timestamp(source.start)}–${timestamp(source.end)} · ${label}`,
      reference: "請回到課程核對完整原文",
      chapter: index + 1, index: index + 1, total: selected.length, chapters: total,
    };
  });
  scenes.push({
    kind: "outro", start: body, end: DURATION, title, chapter: total, chapters: total,
    text: answered ? "這題的重點" : "回到課程，看完整講解", courseTitle: course,
    stops: scenes.map((scene) => ({ time: scene.time, label: scene.point ? excerpt(scene.point, 14).text : firstSentence(scene.source.text, 14) })),
  });
  return { width: WIDTH, height: HEIGHT, fps: FPS, duration: DURATION, template: "lecture", answered, reducedMotion: Boolean(reducedMotion), scenes };
}

const voiceClip = (value, max) => graphemes(String(value || "").replace(/\s+/g, " ").trim()).slice(0, max).join("");
const voiceEnd = (text) => (text && !/[。！？!?]$/.test(text) ? `${text}。` : text);

/** Spoken line per lesson scene; mirrors backend narrationLines (a test checks). */
export function lessonNarration(topic, lesson) {
  if (!lesson?.steps?.length) return [];
  const lines = [voiceEnd(`同學問：${voiceClip(topic, 60)}`) + (lesson.hook ? ` ${voiceEnd(lesson.hook)}` : "")];
  lesson.steps.slice(0, 4).forEach((step) => lines.push(voiceEnd(step.say)));
  if (lesson.example?.say) lines.push(voiceEnd(`舉個例子，${lesson.example.say}`));
  if (lesson.summary?.length) lines.push(voiceEnd(`重點整理：${lesson.summary.slice(0, 3).join("；")}`));
  if (lesson.quiz) lines.push(`小測驗：${voiceEnd(lesson.quiz.question)} 答案是 ${"ABC"[lesson.quiz.answer]}，${voiceEnd(lesson.quiz.explain || lesson.quiz.options[lesson.quiz.answer])}`);
  lines.push("想聽完整講解，回到課程看老師的原片。");
  return lines;
}

/**
 * Splits one narration recording into per-scene parts. Boundaries start where
 * the text length predicts and snap to the longest pause nearby.
 * `samples` is mono Float32 audio; returns [{ offset, duration }] in seconds.
 */
export function splitNarration(samples, sampleRate, lines) {
  const hop = Math.round(sampleRate * 0.02);
  const frames = Math.floor(samples.length / hop);
  if (!frames || !lines.length) return [];
  const level = new Float32Array(frames);
  let peak = 0;
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) sum += samples[i] * samples[i];
    level[f] = Math.sqrt(sum / hop);
    peak = Math.max(peak, level[f]);
  }
  const quiet = Math.max(0.004, peak * 0.06);
  let first = 0, last = frames - 1;
  while (first < last && level[first] < quiet) first++;
  while (last > first && level[last] < quiet) last--;
  const weights = lines.map((line) => Math.max(1, graphemes(line).length));
  const total = weights.reduce((a, b) => a + b, 0);
  const cuts = [first];
  let acc = 0;
  for (let k = 0; k < lines.length - 1; k++) {
    acc += weights[k];
    const guess = first + Math.round((last - first) * acc / total);
    const reach = Math.max(25, Math.round((last - first) * Math.min(weights[k], weights[k + 1]) / total * 0.6));
    const lo = Math.max(cuts.at(-1) + 5, guess - reach), hi = Math.min(last - 5, guess + reach);
    let best = guess, bestRun = -1;
    for (let f = lo; f <= hi; f++) {
      if (level[f] >= quiet) continue;
      let g = f;
      while (g + 1 <= hi && level[g + 1] < quiet) g++;
      const run = g - f + 1, mid = Math.round((f + g) / 2);
      // Longer pauses win; ties go to the one nearer the text-length guess.
      if (run > bestRun || (run === bestRun && Math.abs(mid - guess) < Math.abs(best - guess))) { best = mid; bestRun = run; }
      f = g;
    }
    cuts.push(Math.max(cuts.at(-1) + 1, Math.min(last, best)));
  }
  cuts.push(last + 1);
  return lines.map((_, k) => {
    let a = cuts[k], b = cuts[k + 1];
    while (a < b && level[a] < quiet) a++;
    while (b > a && level[b - 1] < quiet) b--;
    return { offset: (a * hop) / sampleRate, duration: Math.max(0.2, ((b - a) * hop) / sampleRate) };
  });
}

function cuesFor(text, span) {
  const chunks = text ? subtitleChunks(text, 26) : [];
  const total = chunks.reduce((a, c) => a + graphemes(c).length, 0) || 1;
  let at = 0;
  return chunks.map((chunk) => {
    const cue = { at, text: chunk };
    at += span * graphemes(chunk).length / total;
    return cue;
  });
}

/** AI mini-lesson: hook, steps with diagrams, example, summary, quiz, outro.
 * With `voice` (per-scene narration parts), scenes stretch to fit the voice. */
function lessonStoryboard({ title, topic, course, selected, lesson, voice, reducedMotion }) {
  if (!lesson || !Array.isArray(lesson.steps) || !lesson.steps.length) throw new Error("這份腳本沒有 AI 教學內容，請改用其他樣式或重新產生腳本");
  const stop = (n) => {
    const source = selected[n - 1] || null;
    return source ? { time: shortTime(source.start), label: excerpt(String(source.title || "課程影片"), 18).text, start: source.start } : null;
  };
  const stops = (list) => (Array.isArray(list) ? list : []).map(stop).filter(Boolean);
  const len = (text) => graphemes(String(text || "")).length;
  const plan = [{ kind: "intro", length: 4.5, headline: title, say: lesson.hook || "", eyebrow: "學生常問的問題" }];
  lesson.steps.slice(0, 4).forEach((step, index) => plan.push({
    kind: "step", length: Math.min(9, Math.max(5.5, 3 + len(step.say) / 7)), step: index + 1,
    headline: step.heading, say: step.say, visual: step.kind, items: (step.items || []).slice(0, 4), sources: stops(step.sources),
  }));
  if (lesson.example?.say) plan.push({ kind: "example", length: Math.min(8, Math.max(5, 3 + len(lesson.example.say) / 7)), headline: "舉個例子", say: lesson.example.say, sources: stops(lesson.example.sources) });
  if (lesson.summary?.length) plan.push({ kind: "summary", length: 5, headline: "重點整理", items: lesson.summary.slice(0, 3), say: "" });
  if (lesson.quiz) plan.push({ kind: "quiz", length: 8, headline: "小測驗", quiz: lesson.quiz, say: lesson.quiz.explain || "" });
  const all = [...new Map(selected.map((s, i) => [i, stop(i + 1)])).values()].filter(Boolean);
  plan.push({ kind: "outro", length: 4, headline: "回到課程，聽老師完整講解", stops: all.slice(0, 3), courseTitle: course, say: "" });
  const lines = lessonNarration(topic, lesson);
  const voiced = Array.isArray(voice) && voice.length === plan.length && lines.length === plan.length;
  let at = 0;
  const scenes = plan.map((scene, index) => {
    const part = voiced ? voice[index] : null;
    const length = part ? Math.max(scene.kind === "quiz" ? 6 : 3.5, Math.round((part.duration + 0.9) * 10) / 10) : scene.length;
    let revealAt = 4.5;
    if (scene.kind === "quiz" && part) {
      const line = lines[index], cut = line.indexOf("答案是");
      revealAt = Math.max(2.5, part.duration * (cut > 0 ? len(line.slice(0, cut)) / len(line) : 0.5));
    }
    const captionStart = scene.kind === "quiz" ? revealAt : 0;
    const span = part ? Math.max(1, part.duration - captionStart) : Math.max(1, length - captionStart - 0.4);
    const value = {
      ...scene, title, start: at, end: at + length, chapter: index + 1, chapters: plan.length,
      subtitles: scene.say ? subtitleChunks(scene.say, 26) : [], cues: cuesFor(scene.say, span), revealAt,
      ...(part ? { voice: { offset: part.offset, duration: part.duration }, line: lines[index] } : {}),
    };
    at += length;
    return value;
  });
  return { width: WIDTH, height: HEIGHT, fps: FPS, duration: Math.round(at * 10) / 10, template: "lesson", lessonTitle: lesson.title || title, narrated: voiced, reducedMotion: Boolean(reducedMotion), scenes };
}

export function createReviewStoryboard({ topic, evidence, courseTitle = "", template = "lecture", lesson = null, voice = null, reducedMotion = false } = {}) {
  if (!REVIEW_TEMPLATES.includes(template)) throw new Error("不支援的短片模板，請選擇 lesson、lecture、kinetic 或 classic");
  if (typeof topic !== "string" || !topic.trim()) throw new Error("請先提供複習主題");
  if (!Array.isArray(evidence) || !evidence.length) throw new Error("缺少可引用的原文來源");
  const selected = evidence.slice(0, 3);
  for (const source of selected) {
    if (!source || typeof source.text !== "string" || !source.text.trim() ||
      !source.segment || !source.video || !Number.isFinite(source.start) ||
      !Number.isFinite(source.end) || source.start < 0 || source.end < source.start) {
      throw new Error("原文來源須包含片段、影片、完整文字及有效時間");
    }
  }
  const title = excerpt(topic.trim(), 120).text;
  const course = excerpt(String(courseTitle || ""), 70).text;
  if (template === "lecture") return lectureStoryboard({ title, course, selected, reducedMotion });
  if (template === "lesson") return lessonStoryboard({ title, topic: topic.trim(), course, selected: evidence, lesson, voice, reducedMotion });
  const scenes = [{ kind: "intro", start: 0, end: 3, title, text: "原文複習短片", courseTitle: course }];
  selected.forEach((source, index) => {
    const quote = excerpt(source.text, 150);
    scenes.push({
      kind: "source", start: 3 + index * 24 / selected.length, end: 3 + (index + 1) * 24 / selected.length,
      title, ...quote, source: { ...source },
      caption: `${timestamp(source.start)}–${timestamp(source.end)} · ${excerpt(String(source.title || source.videoTitle || "課程教材"), 50).text}`,
      reference: "請回到課程核對完整原文",
      index: index + 1, total: selected.length,
    });
  });
  scenes.push({ kind: "outro", start: 27, end: DURATION, title, text: "回到課程，重讀原文", courseTitle: course });
  return { width: WIDTH, height: HEIGHT, fps: FPS, duration: DURATION, template, reducedMotion: Boolean(reducedMotion), scenes };
}

function aborted() {
  return new DOMException("已取消短片製作", "AbortError");
}

function wrappedText(ctx, text, { x = 80, y, width = 560, size = 42, lineHeight = 60, maxLines = 12, color = "#26362f", weight = 400 }) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  const lines = [];
  let line = "";
  for (const char of graphemes(text)) {
    if (char === "\n" || char === "\r\n" || char === "\r") {
      lines.push(line);
      line = "";
    } else if (line && ctx.measureText(line + char).width > width) {
      lines.push(line);
      line = char;
    } else line += char;
  }
  lines.push(line);
  const visible = lines.slice(0, maxLines);
  if (lines.length > maxLines) {
    let last = graphemes(visible.at(-1));
    while (last.length && ctx.measureText(last.join("") + "…").width > width) last.pop();
    visible[visible.length - 1] = last.join("") + "…";
  }
  visible.forEach((value, index) => ctx.fillText(value, x, y + index * lineHeight));
}

function drawClassicFrame(ctx, board, elapsed) {
  const scene = board.scenes.find((item) => elapsed >= item.start && elapsed < item.end) || board.scenes.at(-1);
  ctx.fillStyle = "#f3f1e9";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#e4e9df";
  ctx.fillRect(40, 40, 640, 1200);
  ctx.fillStyle = "#fbfaf6";
  ctx.fillRect(56, 56, 608, 1168);
  ctx.textBaseline = "top";
  wrappedText(ctx, "FOCUSFLOW  /  原文複習", { y: 95, size: 23, color: "#56675b", maxLines: 1 });
  ctx.fillStyle = "#8b9f84";
  ctx.fillRect(80, 149, 64, 5);
  const fade = Math.min(1, (elapsed - scene.start) / 0.35);
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade);
  ctx.translate(0, 10 * (1 - fade));
  if (scene.kind === "source") {
    wrappedText(ctx, `原文 ${scene.index} / ${scene.total}`, { y: 191, size: 24, color: "#56675b", maxLines: 1 });
    wrappedText(ctx, scene.title, { y: 240, size: 35, lineHeight: 47, maxLines: 2, weight: 600 });
    wrappedText(ctx, "「", { y: 340, size: 70, color: "#8b9f84", maxLines: 1 });
    wrappedText(ctx, scene.text, { y: 402, size: 39, lineHeight: 54, maxLines: 12 });
    wrappedText(ctx, scene.truncated ? "原文節錄 … · 完整文字請回來源片段" : "原文引用 · 完整文字請回來源片段", { y: 1075, size: 21, color: "#56675b", maxLines: 1 });
    wrappedText(ctx, scene.caption, { y: 1115, size: 21, lineHeight: 28, maxLines: 2 });
    wrappedText(ctx, scene.reference, { y: 1170, size: 17, lineHeight: 21, maxLines: 1, color: "#56675b" });
  } else {
    wrappedText(ctx, scene.text, { y: 290, size: 31, color: "#56675b", maxLines: 2 });
    wrappedText(ctx, scene.title, { y: 405, size: 51, lineHeight: 70, maxLines: 8, weight: 600 });
    wrappedText(ctx, scene.courseTitle, { y: 1035, size: 27, lineHeight: 38, maxLines: 2 });
    wrappedText(ctx, "課程原文卡片 · 無講課影像 · 無聲", { y: 1150, size: 22, maxLines: 1, color: "#56675b" });
  }
  ctx.restore();
  ctx.fillStyle = "#d6ddd0";
  ctx.fillRect(56, 1224, 608, 5);
  ctx.fillStyle = "#647e5c";
  ctx.fillRect(56, 1224, 608 * Math.min(1, elapsed / board.duration), 5);
}

const INK = "#292b2e";
const PAPER = "#f5f2eb";
const MUTED = "#62666b";
const ACCENT = "#edc17d";
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const ease = (value) => 1 - (1 - clamp(value)) ** 3;

const CLOSING = /^[，。、！？；：,.!?;:）)」』》】]$/;
// The same grapheme-aware layout drives drawing and clipping. Newlines in a quote
// remain newlines; fit never changes the wording or selects "important" claims.
function textLines(ctx, text, width, size, weight = 500) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines = [];
  let line = "";
  for (const char of graphemes(text)) {
    if (/^(\r\n|\r|\n)$/.test(char)) {
      lines.push(line);
      line = "";
    } else if (line && ctx.measureText(line + char).width > width && !CLOSING.test(char)) {
      // Closing punctuation may overhang so it never starts a new line.
      lines.push(line);
      line = char;
    } else line += char;
  }
  lines.push(line);
  return lines;
}


function fittedText(ctx, text, { width, height, size, minSize, weight = 700, leading = 1.3 }) {
  let lines;
  for (; size >= minSize; size--) {
    lines = textLines(ctx, text, width, size, weight);
    if (lines.length * size * leading <= height) break;
  }
  size = Math.max(size, minSize);
  lines = textLines(ctx, text, width, size, weight);
  const maxLines = Math.max(1, Math.floor(height / (size * leading)));
  const clipped = lines.length > maxLines;
  lines = lines.slice(0, maxLines);
  if (clipped) {
    const last = graphemes(lines.at(-1));
    while (last.length && ctx.measureText(last.join("") + "…").width > width) last.pop();
    lines[lines.length - 1] = last.join("") + "…";
  }
  return { lines, size, lineHeight: size * leading, clipped };
}

function inkText(ctx, text, x, y, size, color = INK, weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// Draw vector paths rather than emoji so every browser uses the same icon.
function icon(ctx, type, x, y, size, color = INK) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 48, size / 48);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (type === "document") {
    ctx.moveTo(11, 5); ctx.lineTo(30, 5); ctx.lineTo(38, 13); ctx.lineTo(38, 43); ctx.lineTo(11, 43); ctx.closePath();
    ctx.moveTo(29, 5); ctx.lineTo(29, 14); ctx.lineTo(38, 14);
    for (const y of [23, 30, 37]) { ctx.moveTo(18, y); ctx.lineTo(31, y); }
  } else if (type === "lightbulb") {
    ctx.moveTo(17, 32); ctx.bezierCurveTo(17, 25, 10, 24, 10, 16);
    ctx.bezierCurveTo(10, -1, 38, -1, 38, 16); ctx.bezierCurveTo(38, 24, 31, 25, 31, 32); ctx.closePath();
    ctx.moveTo(18, 38); ctx.lineTo(30, 38); ctx.moveTo(21, 43); ctx.lineTo(27, 43);
    ctx.moveTo(24, 32); ctx.lineTo(24, 20); ctx.moveTo(19, 16); ctx.lineTo(24, 21); ctx.lineTo(29, 16);
  } else if (type === "book") {
    ctx.moveTo(24, 10); ctx.bezierCurveTo(16, 5, 8, 5, 3, 7); ctx.lineTo(3, 38);
    ctx.bezierCurveTo(10, 36, 17, 37, 24, 42); ctx.bezierCurveTo(31, 37, 38, 36, 45, 38);
    ctx.lineTo(45, 7); ctx.bezierCurveTo(39, 5, 31, 5, 24, 10); ctx.lineTo(24, 42);
  } else {
    ctx.arc(24, 24, 20, 0, Math.PI * 2);
    ctx.moveTo(14, 24); ctx.lineTo(21, 31); ctx.lineTo(34, 17);
  }
  ctx.stroke();
  ctx.restore();
}

function drawKineticFrame(ctx, board, elapsed) {
  const scene = board.scenes.find((item) => elapsed >= item.start && elapsed < item.end) || board.scenes.at(-1);
  const local = elapsed - scene.start;
  const motion = !board.reducedMotion;
  const entrance = motion ? ease(local / 0.65) : 1;
  const phase = clamp(local / (scene.end - scene.start));
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textBaseline = "top";
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, WIDTH, 122);
  inkText(ctx, "FOCUSFLOW", 48, 43, 27, PAPER, 800);
  inkText(ctx, "原文複習 / 30s", 447, 46, 21, PAPER, 500);

  if (scene.kind === "source") {
    inkText(ctx, "帶著問題，讀原文", 48, 153, 22, MUTED, 500);
    const title = fittedText(ctx, scene.title, { width: 624, height: 118, size: 42, minSize: 28 });
    title.lines.forEach((line, i) => inkText(ctx, line, 48, 199 + i * title.lineHeight, title.size));
    ctx.save();
    ctx.translate(24 * (1 - entrance), 0);
    inkText(ctx, String(scene.index).padStart(2, "0"), 43, 328, 88, INK, 800);
    ctx.restore();
    inkText(ctx, `原文引用  /  ${String(scene.total).padStart(2, "0")} 段`, 173, 346, 23, MUTED);
    inkText(ctx, "逐段閱讀・回到來源", 173, 383, 19, MUTED, 400);
    icon(ctx, ["document", "lightbulb", "book"][scene.index - 1], 600, 342, 56);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(48, 446, 624, 594);
    ctx.fillStyle = ACCENT;
    ctx.fillRect(48, 446, 5, 594);
    const quote = fittedText(ctx, scene.text, { width: 552, height: 510, size: 45, minSize: 32, weight: 650, leading: 1.35 });
    const activeLine = motion ? Math.min(quote.lines.length - 1, Math.floor(phase * quote.lines.length)) : 0;
    quote.lines.forEach((line, i) => {
      const reveal = motion ? ease((local - i * 0.065) / 0.46) : 1;
      const y = 483 + i * quote.lineHeight;
      ctx.save();
      // Keep exact source text legible even at a scene cut; movement supplies
      // the entrance rhythm, and the underline follows reading order.
      ctx.globalAlpha = 0.45 + 0.55 * reveal;
      ctx.translate(0, motion ? 14 * (1 - reveal) : 0);
      ctx.font = `650 ${quote.size}px ${FONT}`;
      if (i === activeLine && line.trim()) {
        ctx.fillStyle = ACCENT;
        ctx.fillRect(84, y + quote.size * 0.88, Math.min(552, ctx.measureText(line).width), quote.size * 0.22);
      }
      inkText(ctx, line, 84, y, quote.size, INK, 650);
      ctx.restore();
    });
    inkText(ctx, scene.truncated || quote.clipped ? "原文節錄 … · 完整文字請回來源片段" : "原文引用 · 完整文字請回來源片段", 48, 1070, 21, MUTED, 500);
    wrappedText(ctx, scene.caption, { x: 48, y: 1110, width: 624, size: 23, lineHeight: 31, maxLines: 2, color: INK, weight: 600 });
    inkText(ctx, scene.reference, 48, 1190, 20, MUTED, 400);
  } else {
    const outro = scene.kind === "outro";
    inkText(ctx, outro ? "30 秒之後 / 回到來源" : "開始之前 / 想一想", 48, 166, 23, MUTED);
    ctx.save();
    ctx.translate(0, 24 * (1 - entrance));
    icon(ctx, outro ? "check" : "lightbulb", 54, 246, 78);
    inkText(ctx, outro ? "回到課程，" : "這一段，", 48, 368, 64, INK, 800);
    inkText(ctx, outro ? "重讀原文。" : "你記住了什麼？", 48, 454, 64, INK, 800);
    ctx.fillStyle = ACCENT;
    ctx.fillRect(48, 550, (outro ? 350 : 550) * entrance, 9);
    ctx.restore();
    inkText(ctx, "複習主題", 48, 622, 22, MUTED, 500);
    const title = fittedText(ctx, scene.title, { width: 624, height: 348, size: 54, minSize: 30 });
    title.lines.forEach((line, i) => inkText(ctx, line, 48, 672 + i * title.lineHeight, title.size, INK, 800));
    icon(ctx, outro ? "book" : "document", 51, 1078, 42, MUTED);
    wrappedText(ctx, scene.courseTitle || "課程原文", { x: 112, y: 1082, width: 560, size: 25, lineHeight: 34, maxLines: 2, color: MUTED });
    inkText(ctx, "原文引用 · 無聲複習短片", 48, 1190, 21, MUTED, 400);
  }
  ctx.fillStyle = "#d8d7d2";
  ctx.fillRect(48, 1241, 624, 5);
  ctx.fillStyle = INK;
  ctx.fillRect(48, 1241, 624 * clamp(elapsed / board.duration), 5);
}


const NIGHT = "#0c1a21";
const GOLD = "#f2bd4b";
const TEAL = "#3c9a95";
const SNOW = "#f4f7f6";
const MIST = "#9fb3b5";

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// The site's brand mark: lucide "Sparkles" in white on a near-black rounded square.
const SPARKLES = [
  "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z",
  "M20 3v4", "M22 5h-4", "M4 17v2", "M5 18H3",
];
let sparklePaths = null;
function brandMark(ctx, x, y, size) {
  ctx.save();
  roundedRect(ctx, x, y, size, size, size * 0.3);
  ctx.fillStyle = "#18181b";
  ctx.fill();
  ctx.strokeStyle = "rgba(244,247,246,0.22)";
  ctx.lineWidth = Math.max(1, size / 40);
  ctx.stroke();
  if (typeof Path2D !== "undefined") {
    sparklePaths ||= SPARKLES.map((d) => new Path2D(d));
    const icon = size * 0.56, scale = icon / 24;
    ctx.translate(x + (size - icon) / 2, y + (size - icon) / 2);
    ctx.scale(scale, scale);
    ctx.strokeStyle = "#fafafa";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    sparklePaths.forEach((path) => ctx.stroke(path));
  }
  ctx.restore();
}

/** Mark + "focusflow" + grey "AI" chip, as in the site header. */
function wordmark(ctx, x, y, size, text = size * 0.64) {
  brandMark(ctx, x, y, size);
  const tx = x + size + size * 0.26, ty = y + (size - text * 1.2) / 2;
  ctx.font = `800 ${text}px ${FONT}`;
  inkText(ctx, "focusflow", tx, ty, text, SNOW, 800);
  const chip = Math.max(14, text * 0.5), pad = chip * 0.4;
  const chipX = tx + ctx.measureText("focusflow").width + text * 0.22, chipH = chip * 1.45, chipY = y + (size - chipH) / 2;
  ctx.font = `700 ${chip}px ${FONT}`;
  const chipW = ctx.measureText("AI").width + pad * 2;
  roundedRect(ctx, chipX, chipY, chipW, chipH, chip * 0.35);
  ctx.fillStyle = "#e4e4e7";
  ctx.fill();
  inkText(ctx, "AI", chipX + pad, chipY + (chipH - chip * 1.2) / 2, chip, "#3f3f46", 700);
}

function lectureBackground(ctx) {
  const gradient = ctx.createLinearGradient(0, 0, WIDTH * 0.4, HEIGHT);
  gradient.addColorStop(0, "#132a33");
  gradient.addColorStop(0.55, NIGHT);
  gradient.addColorStop(1, "#08130f");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = "rgba(159,179,181,0.07)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= WIDTH; x += 60) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, HEIGHT); }
  for (let y = 0; y <= HEIGHT; y += 60) { ctx.moveTo(0, y + 0.5); ctx.lineTo(WIDTH, y + 0.5); }
  ctx.stroke();
}

// Cover-fit a footage frame into the box. Returns false when no frame is ready.
function drawFootage(ctx, frame, x, y, w, h) {
  const width = frame?.width, height = frame?.height;
  if (!frame?.image || !width || !height) return false;
  const [cx, cy, cw, ch] = frame.crop || [0, 0, width, height];
  if (!(cw > 0 && ch > 0)) return false;
  const scale = Math.max(w / cw, h / ch);
  const sw = w / scale, sh = h / scale;
  ctx.drawImage(frame.image, cx + (cw - sw) / 2, cy + (ch - sh) / 2, sw, sh, x, y, w, h);
  return true;
}

function footagePlaceholder(ctx, scene, x, y, w, h) {
  ctx.fillStyle = "#1d3540";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = GOLD;
  ctx.fillRect(x + 40, y + 48, 6, 34);
  inkText(ctx, scene.label, x + 62, y + 48, 30, SNOW, 700);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2 + 22);
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(244,247,246,0.12)";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-14, -22); ctx.lineTo(24, 0); ctx.lineTo(-14, 22); ctx.closePath();
  ctx.fillStyle = SNOW;
  ctx.fill();
  ctx.restore();
  inkText(ctx, `講課片段 ${scene.time} 起`, x + 40, y + h - 62, 22, MIST, 500);
}

function drawLectureFrame(ctx, board, elapsed, footage) {
  const scene = board.scenes.find((item) => elapsed >= item.start && elapsed < item.end) || board.scenes.at(-1);
  const local = elapsed - scene.start;
  const motion = !board.reducedMotion;
  const enter = motion ? ease(local / 0.55) : 1;
  lectureBackground(ctx);
  ctx.textBaseline = "top";

  // Header: brand + chapter counter, like the teacher's demo.
  wordmark(ctx, 48, 52, 40, 26);
  inkText(ctx, `${scene.chapter} / ${scene.chapters}`, 600, 60, 24, MIST, 600);

  if (scene.kind === "source") {
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(motion ? -28 * (1 - enter) : 0, 0);
    if (scene.question) {
      const q = fittedText(ctx, "Q　" + scene.question, { width: 624, height: 36, size: 26, minSize: 20, weight: 600 });
      inkText(ctx, q.lines[0], 48, 126, q.size, GOLD, 600);
    }
    const headTop = scene.question ? 172 : 132;
    const headline = fittedText(ctx, scene.headline, { width: 624, height: 340 - headTop, size: 50, minSize: 32, weight: 800, leading: 1.28 });
    headline.lines.forEach((line, i) => inkText(ctx, line, 48, headTop + i * headline.lineHeight, headline.size, SNOW, 800));
    ctx.restore();
    ctx.fillStyle = TEAL;
    ctx.fillRect(48, 344, 624 * enter, 3);

    // Lecture footage card (16:9).
    const boxX = 48, boxY = 376, boxW = 624, boxH = 351;
    ctx.save();
    const zoom = motion ? 0.965 + 0.035 * enter : 1;
    ctx.translate(boxX + boxW / 2, boxY + boxH / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-(boxX + boxW / 2), -(boxY + boxH / 2));
    roundedRect(ctx, boxX, boxY, boxW, boxH, 18);
    ctx.save();
    ctx.clip();
    if (!drawFootage(ctx, footage?.(scene, local), boxX, boxY, boxW, boxH)) footagePlaceholder(ctx, scene, boxX, boxY, boxW, boxH);
    ctx.restore();
    roundedRect(ctx, boxX, boxY, boxW, boxH, 18);
    ctx.strokeStyle = "rgba(244,247,246,0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Label row: gold bar, segment name, time chip.
    ctx.fillStyle = GOLD;
    ctx.fillRect(48, 760, 6, 36);
    const label = fittedText(ctx, scene.label, { width: 470, height: 40, size: 28, minSize: 20, weight: 700 });
    inkText(ctx, label.lines[0], 70, 762, label.size, SNOW, 700);
    ctx.font = `700 26px ${FONT}`;
    const chipW = ctx.measureText(scene.time).width + 36;
    roundedRect(ctx, 672 - chipW, 756, chipW, 44, 22);
    ctx.fillStyle = "rgba(242,189,75,0.16)";
    ctx.fill();
    inkText(ctx, scene.time, 672 - chipW + 18, 763, 26, GOLD, 700);

    // Subtitle box cycles through the original excerpt.
    const cards = scene.subtitles.length ? scene.subtitles : [scene.text];
    const span = (scene.end - scene.start) / cards.length;
    const index = Math.min(cards.length - 1, Math.floor(local / span));
    const fade = motion ? ease((local - index * span) / 0.3) : 1;
    roundedRect(ctx, 48, 830, 624, 290, 20);
    ctx.fillStyle = "rgba(244,247,246,0.07)";
    ctx.fill();
    ctx.strokeStyle = "rgba(244,247,246,0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();
    const sub = fittedText(ctx, cards[index], { width: 560, height: 230, size: 40, minSize: 28, weight: 600, leading: 1.45 });
    const top = 830 + (290 - sub.lines.length * sub.lineHeight) / 2;
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * fade;
    sub.lines.forEach((line, i) => inkText(ctx, line, 80, top + i * sub.lineHeight + (motion ? 10 * (1 - fade) : 0), sub.size, SNOW, 600));
    ctx.restore();
    inkText(ctx, scene.point ? "重點由 AI 依老師原話整理 · 字幕為老師原話" : scene.truncated || sub.clipped ? "老師原話節錄 … · 完整內容請回課程" : "老師原話 · 點課程可回到這一段", 48, 1146, 21, MIST, 500);
  } else {
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(0, motion ? 24 * (1 - enter) : 0);
    wordmark(ctx, 48, 250, 84, 54);
    inkText(ctx, scene.text, 48, 400, 46, SNOW, 800);
    ctx.fillStyle = GOLD;
    ctx.fillRect(48, 470, 180 * enter, 6);
    const title = fittedText(ctx, scene.title, { width: 624, height: 110, size: 32, minSize: 24, weight: 600 });
    title.lines.forEach((line, i) => inkText(ctx, line, 48, 510 + i * title.lineHeight, title.size, MIST, 600));
    scene.stops.forEach((stop, i) => {
      const y = 670 + i * 104;
      roundedRect(ctx, 48, y, 624, 84, 18);
      ctx.fillStyle = "rgba(244,247,246,0.07)";
      ctx.fill();
      inkText(ctx, stop.time, 76, y + 24, 30, GOLD, 700);
      const label = fittedText(ctx, stop.label, { width: 470, height: 40, size: 28, minSize: 20, weight: 600 });
      inkText(ctx, label.lines[0], 180, y + 25, label.size, SNOW, 600);
    });
    wrappedText(ctx, scene.courseTitle || "課程影片", { x: 48, y: 1050, width: 624, size: 26, lineHeight: 36, maxLines: 2, color: MIST, weight: 500 });
    ctx.restore();
  }
  // Chapter progress bar.
  const gap = 10, count = scene.chapters, segW = (624 - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const x = 48 + i * (segW + gap);
    ctx.fillStyle = "rgba(244,247,246,0.16)";
    ctx.fillRect(x, 1210, segW, 6);
    const chapter = board.scenes[i];
    const done = elapsed >= chapter.end ? 1 : elapsed < chapter.start ? 0 : (elapsed - chapter.start) / (chapter.end - chapter.start);
    ctx.fillStyle = i + 1 === scene.chapter ? GOLD : TEAL;
    ctx.fillRect(x, 1210, segW * done, 6);
  }
}

function captionBox(ctx, scene, local, motion, y = 1010, h = 160) {
  const cards = scene.subtitles;
  if (!cards.length) return;
  let index, since;
  if (scene.cues?.length === cards.length) {
    index = Math.max(0, scene.cues.findLastIndex((cue) => local >= cue.at));
    since = local - scene.cues[index].at;
  } else {
    const span = (scene.end - scene.start) / cards.length;
    index = Math.min(cards.length - 1, Math.floor(local / span));
    since = local - index * span;
  }
  const fade = motion ? ease(since / 0.3) : 1;
  roundedRect(ctx, 48, y, 624, h, 20);
  ctx.fillStyle = "rgba(8,19,24,0.72)";
  ctx.fill();
  ctx.strokeStyle = "rgba(244,247,246,0.14)";
  ctx.lineWidth = 2;
  ctx.stroke();
  const sub = fittedText(ctx, cards[index], { width: 572, height: h - 36, size: 36, minSize: 26, weight: 600, leading: 1.42 });
  const top = y + (h - sub.lines.length * sub.lineHeight) / 2;
  ctx.save();
  ctx.globalAlpha = 0.3 + 0.7 * fade;
  sub.lines.forEach((line, i) => inkText(ctx, line, 74, top + i * sub.lineHeight, sub.size, SNOW, 600));
  ctx.restore();
}

function sourceChip(ctx, scene) {
  const first = scene.sources?.[0];
  if (!first) return;
  const text = `出處　${first.time}　${first.label}${scene.sources.length > 1 ? ` 等 ${scene.sources.length} 段` : ""}`;
  ctx.font = `600 22px ${FONT}`;
  const w = Math.min(624, ctx.measureText(text).width + 40);
  roundedRect(ctx, 48, 1186, w, 40, 20);
  ctx.fillStyle = "rgba(242,189,75,0.14)";
  ctx.fill();
  inkText(ctx, text, 68, 1193, 22, GOLD, 600);
}

function numberDot(ctx, n, x, y, r, fill = GOLD, color = NIGHT) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.textBaseline = "middle";
  ctx.font = `800 ${Math.round(r * 1.1)}px ${FONT}`;
  ctx.fillStyle = color;
  const label = String(n);
  ctx.fillText(label, x - ctx.measureText(label).width / 2, y + 1);
  ctx.textBaseline = "top";
}

function drawVisual(ctx, scene, local, motion) {
  const items = scene.items?.length ? scene.items : [scene.headline];
  const appear = (i) => (motion ? ease((local - 0.5 - i * 0.45) / 0.45) : 1);
  const top = 400, bottom = 980;
  if (scene.visual === "term") {
    const k = appear(0);
    ctx.save();
    ctx.globalAlpha = k;
    const term = fittedText(ctx, items[0], { width: 600, height: 120, size: 88, minSize: 48, weight: 800 });
    term.lines.forEach((line, i) => {
      ctx.font = `800 ${term.size}px ${FONT}`;
      inkText(ctx, line, 360 - ctx.measureText(line).width / 2, 470 + i * term.lineHeight + 20 * (1 - k), term.size, GOLD, 800);
    });
    ctx.restore();
    ctx.fillStyle = TEAL;
    const lineW = 280 * appear(1);
    ctx.fillRect(360 - lineW / 2, 640, lineW, 6);
    ctx.save();
    ctx.globalAlpha = appear(1.4);
    const def = fittedText(ctx, items[1] || "", { width: 560, height: 220, size: 44, minSize: 30, weight: 700, leading: 1.4 });
    def.lines.forEach((line, i) => {
      ctx.font = `700 ${def.size}px ${FONT}`;
      inkText(ctx, line, 360 - ctx.measureText(line).width / 2, 690 + i * def.lineHeight, def.size, SNOW, 700);
    });
    ctx.restore();
    return;
  }
  if (scene.visual === "compare" && items.length === 2) {
    items.forEach((item, i) => {
      const [name, ...rest] = item.split(/[:：]/);
      const k = appear(i);
      const x = 48 + i * 324;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(0, 30 * (1 - k));
      roundedRect(ctx, x, top + 20, 300, 520, 24);
      ctx.fillStyle = i ? "rgba(60,154,149,0.22)" : "rgba(242,189,75,0.16)";
      ctx.fill();
      const head = fittedText(ctx, rest.length ? name : `${i ? "B" : "A"}`, { width: 252, height: 120, size: 44, minSize: 28, weight: 800 });
      head.lines.forEach((line, j) => inkText(ctx, line, x + 24, top + 56 + j * head.lineHeight, head.size, i ? SNOW : GOLD, 800));
      const body = fittedText(ctx, rest.length ? rest.join("：") : item, { width: 252, height: 300, size: 34, minSize: 24, weight: 600, leading: 1.4 });
      body.lines.forEach((line, j) => inkText(ctx, line, x + 24, top + 200 + j * body.lineHeight, body.size, SNOW, 600));
      ctx.restore();
    });
    numberDot(ctx, "VS", 360, top + 280, 34, SNOW, NIGHT);
    return;
  }
  const flow = scene.visual === "flow";
  const gap = flow ? 46 : 22;
  const boxH = Math.min(118, (bottom - top - gap * (items.length - 1)) / items.length);
  items.forEach((item, i) => {
    const k = appear(i);
    const y = top + i * (boxH + gap);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.translate(motion ? -40 * (1 - k) : 0, 0);
    roundedRect(ctx, 48, y, 624, boxH, 22);
    ctx.fillStyle = "rgba(244,247,246,0.09)";
    ctx.fill();
    ctx.strokeStyle = flow ? "rgba(60,154,149,0.7)" : "rgba(244,247,246,0.16)";
    ctx.lineWidth = 2;
    ctx.stroke();
    numberDot(ctx, i + 1, 104, y + boxH / 2, 28, flow ? TEAL : GOLD, flow ? SNOW : NIGHT);
    const text = fittedText(ctx, item, { width: 500, height: boxH - 20, size: 38, minSize: 26, weight: 700, leading: 1.25 });
    const ty = y + (boxH - text.lines.length * text.lineHeight) / 2 + 4;
    text.lines.forEach((line, j) => inkText(ctx, line, 154, ty + j * text.lineHeight, text.size, SNOW, 700));
    ctx.restore();
    if (flow && i < items.length - 1) {
      ctx.save();
      ctx.globalAlpha = appear(i + 0.6);
      ctx.strokeStyle = TEAL;
      ctx.fillStyle = TEAL;
      ctx.lineWidth = 5;
      const ax = 104, ay = y + boxH + 6;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax, ay + gap - 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ax - 11, ay + gap - 20); ctx.lineTo(ax + 11, ay + gap - 20); ctx.lineTo(ax, ay + gap - 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  });
}

function drawLessonFrame(ctx, board, elapsed) {
  const scene = board.scenes.find((item) => elapsed >= item.start && elapsed < item.end) || board.scenes.at(-1);
  const local = elapsed - scene.start;
  const motion = !board.reducedMotion;
  const enter = motion ? ease(local / 0.5) : 1;
  lectureBackground(ctx);
  ctx.textBaseline = "top";
  wordmark(ctx, 48, 52, 40, 26);
  ctx.font = `600 22px ${FONT}`;
  const tag = `AI 迷你課　${scene.chapter} / ${scene.chapters}`;
  inkText(ctx, tag, 672 - ctx.measureText(tag).width, 62, 22, MIST, 600);

  const headlineBlock = (eyebrow, text, size = 54) => {
    if (eyebrow) inkText(ctx, eyebrow, 48, 132, 26, GOLD, 700);
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.translate(motion ? -28 * (1 - enter) : 0, 0);
    const h = fittedText(ctx, text, { width: 624, height: 180, size, minSize: 34, weight: 800, leading: 1.25 });
    h.lines.forEach((line, i) => inkText(ctx, line, 48, 174 + i * h.lineHeight, h.size, SNOW, 800));
    ctx.restore();
    ctx.fillStyle = GOLD;
    ctx.fillRect(48, 364, 120 * enter, 6);
  };

  if (scene.kind === "intro") {
    inkText(ctx, scene.eyebrow, 48, 300, 28, GOLD, 700);
    ctx.save();
    ctx.globalAlpha = enter;
    ctx.font = `800 220px ${FONT}`;
    ctx.fillStyle = "rgba(60,154,149,0.18)";
    ctx.fillText("?", 520, 220);
    const h = fittedText(ctx, scene.headline, { width: 624, height: 330, size: 66, minSize: 40, weight: 800, leading: 1.25 });
    h.lines.forEach((line, i) => inkText(ctx, line, 48, 360 + i * h.lineHeight + 30 * (1 - enter), h.size, SNOW, 800));
    ctx.restore();
    ctx.fillStyle = GOLD;
    ctx.fillRect(48, 730, 160 * enter, 8);
    const lessonTitle = fittedText(ctx, `今天的迷你課：${board.lessonTitle}`, { width: 624, height: 50, size: 30, minSize: 22, weight: 600 });
    inkText(ctx, lessonTitle.lines[0], 48, 770, lessonTitle.size, MIST, 600);
    captionBox(ctx, scene, local, motion);
    inkText(ctx, "AI 依老師講課內容製作・每一步都附出處", 48, 1196, 21, MIST, 500);
  } else if (scene.kind === "step") {
    headlineBlock(`第 ${scene.step} 步`, scene.headline);
    drawVisual(ctx, scene, local, motion);
    captionBox(ctx, scene, local, motion);
    sourceChip(ctx, scene);
  } else if (scene.kind === "example") {
    headlineBlock("生活中的例子", scene.headline);
    ctx.save();
    ctx.globalAlpha = enter;
    roundedRect(ctx, 48, 420, 624, 520, 28);
    ctx.fillStyle = "rgba(242,189,75,0.12)";
    ctx.fill();
    ctx.font = `800 160px ${FONT}`;
    ctx.fillStyle = "rgba(242,189,75,0.5)";
    ctx.fillText("“", 70, 400);
    const body = fittedText(ctx, scene.say, { width: 540, height: 340, size: 46, minSize: 30, weight: 700, leading: 1.45 });
    body.lines.forEach((line, i) => inkText(ctx, line, 90, 560 + i * body.lineHeight, body.size, SNOW, 700));
    ctx.restore();
    sourceChip(ctx, scene);
  } else if (scene.kind === "summary") {
    headlineBlock("最後整理", scene.headline);
    scene.items.forEach((item, i) => {
      const k = motion ? ease((local - 0.4 - i * 0.5) / 0.45) : 1;
      const y = 440 + i * 170;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(motion ? -40 * (1 - k) : 0, 0);
      roundedRect(ctx, 48, y, 624, 140, 24);
      ctx.fillStyle = "rgba(244,247,246,0.09)";
      ctx.fill();
      ctx.beginPath(); ctx.arc(112, y + 70, 30, 0, Math.PI * 2); ctx.fillStyle = TEAL; ctx.fill();
      ctx.strokeStyle = SNOW; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(98, y + 71); ctx.lineTo(108, y + 82); ctx.lineTo(127, y + 58); ctx.stroke();
      const text = fittedText(ctx, item, { width: 480, height: 110, size: 42, minSize: 28, weight: 700 });
      const ty = y + (140 - text.lines.length * text.lineHeight) / 2 + 4;
      text.lines.forEach((line, j) => inkText(ctx, line, 168, ty + j * text.lineHeight, text.size, SNOW, 700));
      ctx.restore();
    });
  } else if (scene.kind === "quiz") {
    const wait = scene.revealAt ?? 4.5;
    const reveal = local >= wait;
    const quiz = scene.quiz;
    headlineBlock("想一想，再看答案", quiz.question, 48);
    quiz.options.forEach((option, i) => {
      const y = 420 + i * 150;
      const correct = i === quiz.answer;
      ctx.save();
      ctx.globalAlpha = reveal && !correct ? 0.35 : motion ? ease((local - 0.3 - i * 0.25) / 0.4) : 1;
      roundedRect(ctx, 48, y, 624, 124, 24);
      ctx.fillStyle = reveal && correct ? "rgba(60,154,149,0.55)" : "rgba(244,247,246,0.09)";
      ctx.fill();
      ctx.strokeStyle = reveal && correct ? SNOW : "rgba(244,247,246,0.16)";
      ctx.lineWidth = 2;
      ctx.stroke();
      numberDot(ctx, "ABC"[i], 108, y + 62, 30, reveal && correct ? SNOW : GOLD, NIGHT);
      const text = fittedText(ctx, option, { width: 480, height: 100, size: 40, minSize: 26, weight: 700 });
      const ty = y + (124 - text.lines.length * text.lineHeight) / 2 + 4;
      text.lines.forEach((line, j) => inkText(ctx, line, 162, ty + j * text.lineHeight, text.size, SNOW, 700));
      ctx.restore();
    });
    if (!reveal) {
      const left = Math.max(1, Math.ceil(wait - local));
      ctx.beginPath();
      ctx.arc(360, 940, 52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ((wait - local) / wait));
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.font = `800 54px ${FONT}`;
      inkText(ctx, String(left), 360 - ctx.measureText(String(left)).width / 2, 908, 54, GOLD, 800);
    } else {
      const sub = { ...scene, start: scene.start + wait };
      captionBox(ctx, sub, local - wait, motion, 900, 220);
    }
  } else {
    ctx.save();
    ctx.globalAlpha = enter;
    wordmark(ctx, 48, 230, 84, 54);
    const h = fittedText(ctx, scene.headline, { width: 624, height: 140, size: 50, minSize: 34, weight: 800 });
    h.lines.forEach((line, i) => inkText(ctx, line, 48, 390 + i * h.lineHeight, h.size, SNOW, 800));
    ctx.fillStyle = GOLD;
    ctx.fillRect(48, 400 + h.lines.length * h.lineHeight, 160 * enter, 6);
    scene.stops.forEach((stop, i) => {
      const y = 560 + i * 110;
      roundedRect(ctx, 48, y, 624, 88, 18);
      ctx.fillStyle = "rgba(244,247,246,0.08)";
      ctx.fill();
      inkText(ctx, stop.time, 76, y + 26, 32, GOLD, 700);
      const label = fittedText(ctx, stop.label, { width: 440, height: 42, size: 30, minSize: 22, weight: 600 });
      inkText(ctx, label.lines[0], 190, y + 27, label.size, SNOW, 600);
    });
    wrappedText(ctx, scene.courseTitle || "", { x: 48, y: 940, width: 624, size: 26, lineHeight: 36, maxLines: 2, color: MIST, weight: 500 });
    inkText(ctx, "AI 依老師講課內容製作・老師審核後發布", 48, 1196, 21, MIST, 500);
    ctx.restore();
  }
  const gap = 8, count = scene.chapters, segW = (624 - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    const x = 48 + i * (segW + gap);
    ctx.fillStyle = "rgba(244,247,246,0.16)";
    ctx.fillRect(x, 1244, segW, 6);
    const chapter = board.scenes[i];
    const done = elapsed >= chapter.end ? 1 : elapsed < chapter.start ? 0 : (elapsed - chapter.start) / (chapter.end - chapter.start);
    ctx.fillStyle = i + 1 === scene.chapter ? GOLD : TEAL;
    ctx.fillRect(x, 1244, segW * done, 6);
  }
}

/** Deterministic canvas frame for previews and recording; elapsed seconds clamp to 0..30.
 * `footage(scene, secondsIntoScene)` may return `{ image, width, height }` for the lecture template. */
export function drawReviewFrame(ctx, board, elapsed = 0, footage = null) {
  const template = board.template ?? "classic"; // Existing saved storyboards retain their cards.
  if (!REVIEW_TEMPLATES.includes(template)) throw new Error("不支援的短片模板");
  const time = clamp(Number.isFinite(elapsed) ? elapsed : 0, 0, board.duration);
  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    if (template === "lesson") drawLessonFrame(ctx, board, time);
    else if (template === "lecture") drawLectureFrame(ctx, board, time, footage);
    else if (template === "kinetic") drawKineticFrame(ctx, board, time);
    else drawClassicFrame(ctx, board, time);
  } finally { ctx.restore(); }
}

/** Records a real-time silent 720×1280 short. Progress is monotonic 0..1.
 * For the lecture template, `openFootage(board, signal)` is called before any
 * await (so a screen-share prompt keeps the click's user activation) and must
 * resolve to `{ frame(scene, local), enter(scene) => Promise, dispose() }`. */
/** Decodes the narration WAV and splits it into per-scene parts for `lesson`. */
export async function prepareNarration(wav, topic, lesson) {
  const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Context) throw new Error("此瀏覽器不支援播放 AI 旁白");
  const context = new Context();
  try {
    const audio = await context.decodeAudioData(wav.slice(0));
    const lines = lessonNarration(topic, lesson);
    return { audio, parts: splitNarration(audio.getChannelData(0), audio.sampleRate, lines) };
  } finally { context.close?.(); }
}

/** Plays each scene's narration part at its scene start; returns a stop function. */
export function scheduleNarration(context, destination, board, audio, at = 0) {
  const t0 = context.currentTime + 0.05;
  const sources = [];
  for (const scene of board.scenes) {
    if (!scene.voice || scene.start + scene.voice.duration <= at) continue;
    const skip = Math.max(0, at - scene.start);
    const source = context.createBufferSource();
    source.buffer = audio;
    source.connect(destination);
    source.start(t0 + Math.max(0, scene.start - at), scene.voice.offset + skip, scene.voice.duration - skip);
    sources.push(source);
  }
  return () => sources.forEach((source) => { try { source.stop(); } catch { /* already ended */ } });
}

export async function renderReviewVideo({ topic, evidence, courseTitle, template = "lecture", lesson = null, narration = null, reducedMotion = false, onProgress, signal, openFootage = null } = {}) {
  if (signal?.aborted) throw aborted();
  const board = createReviewStoryboard({ topic, evidence, courseTitle, template, lesson, voice: narration?.parts || null, reducedMotion });
  if (typeof document === "undefined" || typeof MediaRecorder === "undefined") {
    throw new Error("此瀏覽器不支援短片錄影，請使用新版 Chrome、Edge 或 Safari");
  }
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof canvas.captureStream !== "function") throw new Error("此瀏覽器不支援 Canvas 短片錄影");
  const voiced = Boolean(board.narrated && narration?.audio);
  const mimeType = (voiced
    ? ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4"]
    : ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4;codecs=avc1.42E01E", "video/mp4"])
    .find((type) => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error("此瀏覽器沒有支援的 WebM 或 MP4 錄影格式");
  const footagePromise = template === "lecture" && openFootage ? Promise.resolve(openFootage(board, signal)) : null;
  let footage = null;
  try {
    footage = footagePromise ? await footagePromise : null;
    if (signal?.aborted) throw aborted();
    if (footage) await footage.enter(board.scenes[0]);
  } catch (error) {
    footage?.dispose?.();
    canvas.width = canvas.height = 0;
    throw error;
  }
  const frameOf = footage ? (scene, local) => footage.frame(scene, local) : null;
  drawReviewFrame(ctx, board, 0, frameOf);
  const stream = canvas.captureStream(FPS);
  let audioContext = null;
  let voiceOut = null;
  let stopVoice = null;
  if (voiced) {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    audioContext = new Context();
    voiceOut = audioContext.createMediaStreamDestination();
    voiceOut.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
  }
  // Keep longer narrated lessons under the upload cap.
  const videoBits = Math.max(500_000, Math.min(1_200_000, Math.floor((MAX_BYTES * 8 * 0.85) / board.duration) - (voiced ? 96_000 : 0)));
  let recorder;
  let animation;
  let stopTimer;
  let abortListener;
  let visibilityListener;
  try {
    if (signal?.aborted) throw aborted();
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: videoBits, ...(voiced ? { audioBitsPerSecond: 96_000 } : {}) });
    if (audioContext?.state === "suspended") await audioContext.resume();
    return await new Promise((resolve, reject) => {
      const chunks = [];
      let bytes = 0;
      let finished = false;
      let completed = false;
      let lastProgress = -1;
      const fail = (error) => {
        if (finished) return;
        finished = true;
        reject(error);
      };
      const report = (value) => {
        const progress = Math.max(0, Math.min(1, value));
        if (progress >= lastProgress + 0.01 || progress === 1) {
          lastProgress = progress;
          onProgress?.(progress);
        }
      };
      abortListener = () => fail(aborted());
      visibilityListener = () => {
        if (document.hidden) fail(new Error("製作已停止：請保持此頁面在前景，然後重新製作"));
      };
      signal?.addEventListener("abort", abortListener, { once: true });
      document.addEventListener("visibilitychange", visibilityListener);
      recorder.ondataavailable = ({ data }) => {
        if (finished || !data.size) return;
        bytes += data.size;
        if (bytes > MAX_BYTES) return fail(new Error("短片超過 12 MiB，請重試"));
        chunks.push(data);
      };
      recorder.onerror = () => fail(new Error("短片錄影失敗，請重試或使用其他瀏覽器"));
      recorder.onstop = () => {
        if (finished) return;
        if (!completed) return fail(new Error("短片錄影提前中止，請重試"));
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType });
        if (!blob.size) return fail(new Error("錄影沒有產生影片，請重試"));
        try {
          report(1);
          finished = true;
          resolve(blob);
        } catch (error) { fail(error); }
      };
      try {
        report(0);
        recorder.start(1000);
        // Narration starts 50 ms ahead in audio time; the video clock matches it.
        if (voiced) stopVoice = scheduleNarration(audioContext, voiceOut, board, narration.audio);
        const start = performance.now() + (voiced ? 50 : 0);
        let current = board.scenes[0];
        const frame = () => {
          if (finished || completed) return;
          try {
            const elapsed = Math.max(0, Math.min(board.duration, (performance.now() - start) / 1000));
            const scene = board.scenes.find((item) => elapsed >= item.start && elapsed < item.end) || board.scenes.at(-1);
            if (footage && scene !== current) {
              current = scene;
              footage.enter(scene).catch(() => {});
            }
            drawReviewFrame(ctx, board, elapsed, frameOf);
            report(Math.min(0.99, elapsed / board.duration));
            animation = requestAnimationFrame(frame);
          } catch (error) { fail(error); }
        };
        animation = requestAnimationFrame(frame);
        stopTimer = setTimeout(() => {
          if (finished) return;
          completed = true;
          cancelAnimationFrame(animation);
          drawReviewFrame(ctx, board, board.duration, frameOf);
          recorder.stop();
        }, board.duration * 1000 + (voiced ? 50 : 0));
      } catch (error) { fail(error); }
    });
  } finally {
    clearTimeout(stopTimer);
    if (animation !== undefined) cancelAnimationFrame(animation);
    signal?.removeEventListener("abort", abortListener);
    if (visibilityListener) document.removeEventListener("visibilitychange", visibilityListener);
    if (recorder) {
      recorder.ondataavailable = recorder.onerror = recorder.onstop = null;
      if (recorder.state !== "inactive") recorder.stop();
    }
    stopVoice?.();
    stream.getTracks().forEach((track) => track.stop());
    audioContext?.close?.().catch?.(() => {});
    footage?.dispose?.();
    canvas.width = canvas.height = 0;
  }
}

// Script topics allow 300 UTF-16 units; generated short titles allow 200.
export function reviewVideoTitle(topic) {
  return String(topic).trim().slice(0, 200).replace(/[\uD800-\uDBFF]$/, '');
}
