import { test } from "node:test";
import assert from "node:assert/strict";

import * as links from "../src/line-links.js";
const courseId = "0123456789abcdef01234567";
const videoId = "abcdef0123456789abcdef01";

test("bot binding opens an official prefilled message without claiming it was sent", () => {
  const result = links.makeLineBindingLink({ code: "abc123", botId: "@study_bot" });
  assert.equal(result.url, "https://line.me/R/oaMessage/%40study_bot/?%E7%B6%81%E5%AE%9A%20abc123");
  assert.equal(result.automatic, true);
  assert.match(result.instructions, /傳送/);
});

test("add-friend fallback requires manually sending the displayed code", () => {
  const result = links.makeLineBindingLink({ code: "abc123", botId: "invalid", friendUrl: "https://lin.ee/study" });
  assert.equal(result.url, "https://lin.ee/study");
  assert.equal(result.automatic, false);
  assert.match(result.instructions, /手動/);
  assert.match(result.instructions, /綁定 abc123/);
});

test("unofficial, credentialed and non-HTTPS friend links remain unavailable", () => {
  for (const friendUrl of ["https://line.me.evil.test/add", "https://line.me@evil.test", "http://line.me/add", "javascript:alert(1)", "https://user:pass@line.me/add", "https://line.me:444/add", ""]) {
    const result = links.makeLineBindingLink({ code: "abc123", friendUrl });
    assert.equal(result.url, null, friendUrl);
    assert.equal(result.automatic, false);
  }
  assert.equal(links.makeLineBindingLink({ code: "bad\ncode", botId: "@valid" }).url, null);
});

test("course citations use scoped IDs and time without retaining private URL data", () => {
  assert.equal(links.makeCourseCitationLink({ baseUrl: "https://study.test/app?token=secret#old", courseId, videoId, start: 12.8 }), `https://study.test/app?video=${videoId}&t=12#course/${courseId}`);
  assert.equal(links.makeCourseCitationLink({ baseUrl: "http://127.0.0.1:8080", courseId, videoId, start: -5 }), `http://127.0.0.1:8080/?video=${videoId}&t=0#course/${courseId}`);
  for (const baseUrl of ["http://study.test", "https://user:pass@study.test", "javascript:alert(1)", ""]) {
    assert.equal(links.makeCourseCitationLink({ baseUrl, courseId, videoId, start: 1 }), null);
  }
  assert.equal(links.makeCourseCitationLink({ baseUrl: "https://study.test", courseId: "foreign/path", videoId, start: 1 }), null);
  assert.equal(links.makeCourseCitationLink({ baseUrl: "https://study.test", courseId, videoId, start: Infinity }), null);
});
