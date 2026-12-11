import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";
const server = createApp().listen(0);
const base = "http://127.0.0.1:" + server.address().port;
after(() => server.close());
test("health honestly reports missing database readiness", async () => {
  let r = await fetch(base + "/health");
  assert.equal(r.status, 503);
  assert.equal((await r.json()).database, "disconnected");
});
test("private course APIs require authentication", async () => {
  let r = await fetch(base + "/api/v1/courses");
  assert.equal(r.status, 401);
});
test("registration rejects invalid input before database writes", async () => {
  let r = await fetch(base + "/api/v1/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "invalid", password: "short" }),
  });
  assert.equal(r.status, 400);
});
test("application entry serves the built React client on normal and admin routes", async () => {
  for (const route of ["/", "/admin"]) {
    const response = await fetch(base + route);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    assert.match(await response.text(), /FocusFlow AI/);
  }
});
test("pages send a referrer origin so YouTube embeds play (no error 153)", async () => {
  const r = await fetch(base + "/health");
  assert.equal(
    r.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
  );
});
