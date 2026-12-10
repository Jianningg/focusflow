import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canAccessCourse,
  retrieve,
  validateQuestion,
  transitionVideo,
} from "../src/policy.js";
test("student needs published course and active enrollment; teacher must own course", () => {
  const c = { status: "published", teacher: "t" };
  assert.equal(canAccessCourse({ id: "s", role: "student" }, c, true), true);
  assert.equal(canAccessCourse({ id: "s", role: "student" }, c, false), false);
  assert.equal(
    canAccessCourse(
      { id: "s", role: "student" },
      { ...c, status: "draft" },
      true,
    ),
    false,
  );
  assert.equal(
    canAccessCourse({ id: "other", role: "teacher" }, c, true),
    false,
  );
  assert.equal(canAccessCourse({ id: "t", role: "teacher" }, c, false), true);
});
test("question validates 50 Unicode characters and rejects empty input", () => {
  assert.doesNotThrow(() => validateQuestion("中".repeat(50)));
  assert.throws(() => validateQuestion("中".repeat(51)));
  assert.throws(() => validateQuestion("   "));
});
test("retrieval only cites matching evidence; unrelated questions have no evidence", () => {
  let s = [
    { text: "資料正規化降低資料冗餘", start: 10, end: 20 },
    { text: "陣列儲存相同型別元素", start: 30, end: 40 },
  ];
  assert.equal(retrieve("正規化", s)[0].start, 10);
  assert.deepEqual(retrieve("天氣預報", s), []);
});
test("only failed videos can retry and completed results cannot regress", () => {
  assert.equal(transitionVideo("queued", "processing"), "processing");
  assert.equal(transitionVideo("processing", "completed"), "completed");
  assert.throws(() => transitionVideo("completed", "queued"));
  assert.equal(transitionVideo("failed", "queued"), "queued");
});
