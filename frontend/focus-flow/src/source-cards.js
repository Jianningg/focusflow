import React from "react";

const objectId = /^[a-f\d]{24}$/i;

// React text children keep the original quote intact, even if it contains markup.
export function HighlightedSource({ text = "", question = "" }) {
  const quote = typeof text === "string" ? text : "";
  const words = (String(question).match(/[\p{L}\p{N}][\p{L}\p{N}+.*_-]*/gu) || []).flatMap((term) =>
    /\p{Script=Han}/u.test(term) && typeof Intl.Segmenter === "function"
      ? [...new Intl.Segmenter("zh-TW", { granularity: "word" }).segment(term)].filter((part) => part.isWordLike).map((part) => part.segment)
      : [term]);
  const terms = [...new Set(words)]
    .filter((term) => term.length > 1).sort((a, b) => b.length - a.length).slice(0, 30);
  if (!terms.length) return quote;
  const escape = (term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(${terms.map(escape).join("|")})`, "giu");
  return quote.split(pattern).map((part, index) => index % 2
    ? React.createElement("mark", { key: index }, part)
    : part);
}

export function summarizeCitations(citations = []) {
  const videos = new Set(citations.map((c) => String(c.video?._id || c.video || "")).filter(Boolean));
  return { videos: videos.size, citations: citations.length };
}

export function clampSourceTime(value, duration) {
  const start = Number(value);
  const maximum = Number(duration) > 0 && Number.isFinite(Number(duration)) ? Number(duration) : 86400;
  return Number.isFinite(start) ? Math.max(0, Math.min(start, maximum)) : 0;
}

export function resolveCourseCitationTarget({ search, hash, courseId, videos = [] }) {
  if (!objectId.test(courseId || "") || hash !== `#course/${courseId}`) return null;
  const params = new URLSearchParams(search);
  const videoId = params.get("video");
  if (!objectId.test(videoId || "")) return null;
  const video = videos.find((item) => String(item._id) === videoId);
  if (!video) return null;
  const raw = params.get("t") ?? "0";
  if (!raw.trim() || !Number.isFinite(Number(raw))) return null;
  return { video, start: clampSourceTime(raw, video.duration) };
}

export function lineQrImage(svg) {
  if (typeof svg !== "string" || svg.length > 100000 || !/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svg)) return null;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
