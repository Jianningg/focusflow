import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import * as source from "../../frontend/focus-flow/src/source-cards.js";
const courseId = "0123456789abcdef01234567";
const videoId = "abcdef0123456789abcdef01";
const video = { _id: videoId, title: "授權影片", duration: 80 };

test("highlighting preserves actual quote text and escapes markup as text nodes", () => {
  const quote = '<img src=x onerror="alert(1)"> Regex a+b and DATA';
  const html = renderToStaticMarkup(React.createElement(source.HighlightedSource, { text: quote, question: "a+b data" }));
  assert.match(html, /<mark>a\+b<\/mark>/);
  assert.match(html, /<mark>DATA<\/mark>/);
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<img/);
  assert.equal(renderToStaticMarkup(React.createElement(source.HighlightedSource, { text: "原文完全保留", question: "無關" })), "原文完全保留");
});

test("source summaries count distinct real videos separately from citation count", () => {
  assert.deepEqual(source.summarizeCitations([{ video: videoId }, { video: { _id: videoId } }, { video: "other" }, {}]), { videos: 2, citations: 4 });
  assert.deepEqual(source.summarizeCitations([]), { videos: 0, citations: 0 });
});

test("course entry accepts only authorized sources and clamps the initial seek", () => {
  const resolve = (search, hash = `#course/${courseId}`) => source.resolveCourseCitationTarget({ search, hash, courseId, videos: [video] });
  assert.deepEqual(resolve(`?video=${videoId}&t=999`), { video, start: 80 });
  assert.deepEqual(resolve(`?video=${videoId}&t=-4`), { video, start: 0 });
  assert.deepEqual(resolve(`?video=${videoId}&t=12.5`), { video, start: 12.5 });
  assert.equal(resolve("?video=aaaaaaaaaaaaaaaaaaaaaaaa&t=4"), null);
  assert.equal(resolve(`?video=${videoId}&t=NaN`), null);
  assert.equal(resolve(`?video=${videoId}&t=4`, "#course/aaaaaaaaaaaaaaaaaaaaaaaa"), null);
  assert.equal(resolve("?video=../../private&t=4"), null);
});

test("LINE QR is rendered as an encoded image instead of executable inline markup", () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1v1z"/></svg>';
  assert.equal(source.lineQrImage(svg), "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg));
  assert.equal(source.lineQrImage("<html>not a QR</html>"), null);
  assert.equal(source.lineQrImage(null), null);
});


test("Chinese question words highlight matching concepts inside original quotes", () => {
  const html = renderToStaticMarkup(React.createElement(source.HighlightedSource, {
    text: "資料正規化可以減少重複資料。", question: "什麼是資料正規化？",
  }));
  assert.match(html, /<mark>資料<\/mark>/);
  assert.match(html, /<mark>正規<\/mark>化/);
});
