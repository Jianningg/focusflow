import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { canEnter } from "../../frontend/focus-flow/src/entry.js";
import { waitForExit } from "../../scripts/process.mjs";
test("admin entry rejects valid student session without deleting general session", () => {
  assert.equal(canEnter("/admin", { role: "student" }), false);
  assert.equal(canEnter("/admin", { role: "teacher" }), false);
  assert.equal(canEnter("/admin", { role: "admin" }), true);
  assert.equal(canEnter("/", { role: "student" }), true);
});
test("shutdown observes a child already terminated by signal", async () => {
  let p = spawn(process.execPath, ["-e", "setInterval(()=>{},1000)"]);
  await new Promise((r) => p.once("spawn", r));
  p.kill("SIGTERM");
  await new Promise((r) => p.once("exit", r));
  await Promise.race([
    waitForExit(p),
    new Promise((_, reject) =>
      setTimeout(() => reject(Error("shutdown hung")), 500),
    ),
  ]);
});
