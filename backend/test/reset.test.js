import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import express from "express";
import { MongoMemoryServer } from "mongodb-memory-server";
import { resetRoutes } from "../src/reset.js";
import { User } from "../src/models.js";
import bcrypt from "bcryptjs";
let db, server, url, code;
before(async () => {
  db = await MongoMemoryServer.create({
    binary: {
      version: "7.0.24",
      downloadDir: new URL("../../.local/mongodb", import.meta.url).pathname,
    },
  });
  await mongoose.connect(db.getUri());
  await User.create({
    email: "reset@test.local",
    password: await bcrypt.hash("oldpassword", 4),
    active: true,
  });
  let app = express();
  app.use(express.json());
  resetRoutes(app, {
    send: async (email, value) => {
      code = value;
    },
  });
  app.use((e, q, s, n) => s.status(e.status || 500).json({ error: e.message }));
  server = app.listen(0);
  url = "http://127.0.0.1:" + server.address().port;
});
after(async () => {
  server?.close();
  await mongoose.disconnect();
  await db?.stop();
});
async function post(p, b) {
  return fetch(url + p, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(b),
  });
}
test("password reset verifies code once and stores only a password hash", async () => {
  assert.equal(
    (await post("/auth/forgot-password", { email: "reset@test.local" })).status,
    200,
  );
  assert.match(code, /^\d{6}$/);
  assert.equal(
    (
      await post("/auth/reset-password", {
        email: "reset@test.local",
        code,
        password: "newpassword",
      })
    ).status,
    200,
  );
  assert.equal(
    await bcrypt.compare(
      "newpassword",
      (await User.findOne({ email: "reset@test.local" })).password,
    ),
    true,
  );
  assert.equal(
    (
      await post("/auth/reset-password", {
        email: "reset@test.local",
        code,
        password: "anotherpassword",
      })
    ).status,
    400,
  );
});
test("concurrent reset issuance sends one code and rate limits the other", async () => {
  await User.create({
    email: "race@test.local",
    password: "unused",
    active: true,
  });
  const responses = await Promise.all([
    post("/auth/forgot-password", { email: "race@test.local" }),
    post("/auth/forgot-password", { email: "race@test.local" }),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 429]);
});
