import { test, before, beforeEach, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "../src/app.js";
import { User } from "../src/models.js";
import { provisionDemoUsers } from "../../scripts/provision-users.mjs";

let db, server, baseUrl, directory;
const email = "owner@provision.test";
const password = "IsolatedTestOwnerPassword123!";
before(async () => {
  db = await MongoMemoryServer.create({
    binary: {
      version: "7.0.24",
      downloadDir: new URL("../../.local/mongodb", import.meta.url).pathname,
    },
  });
  await mongoose.connect(db.getUri());
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
beforeEach(async () => {
  await User.deleteMany({});
  await User.create({
    name: "Owner",
    email,
    password: await bcrypt.hash(password, 4),
    role: "admin",
  });
  directory = await mkdtemp(path.join(tmpdir(), "focusflow-provision-"));
});
afterEach(() => rm(directory, { recursive: true, force: true }));
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  await db.stop();
});

test("provisioning creates two real role accounts and a private credentials file", async () => {
  const result = await provisionDemoUsers({
    baseUrl,
    email,
    password,
    directory,
  });
  assert.equal(result.created, 2);
  assert.equal(result.verified, 2);
  assert.equal(await User.countDocuments(), 3);
  const credentials = JSON.parse(
    await readFile(path.join(directory, "accounts.json"), "utf8"),
  );
  assert.deepEqual(
    credentials.accounts.map((a) => a.role),
    ["teacher", "student"],
  );
  for (const account of credentials.accounts) {
    const user = await User.findOne({ email: account.email });
    assert.equal(user.role, account.role);
    assert.ok(account.password.length >= 16);
    assert.equal(await bcrypt.compare(account.password, user.password), true);
    assert.equal(account.state, "verified");
  }
  assert.equal((await stat(result.credentialsFile)).mode & 0o777, 0o600);
  assert.equal(
    (await stat(path.join(directory, "accounts.json"))).mode & 0o777,
    0o600,
  );
  const csv = await readFile(result.credentialsFile, "utf8");
  assert.ok(
    !csv.includes(password),
    "Administrator password is never persisted",
  );
});

test("rerunning verifies existing accounts without resetting passwords or adding users", async () => {
  await provisionDemoUsers({ baseUrl, email, password, directory });
  const original = (
    await User.find({ role: { $ne: "admin" } }).sort({ email: 1 })
  ).map((u) => u.password);
  const result = await provisionDemoUsers({
    baseUrl,
    email,
    password,
    directory,
  });
  assert.equal(result.created, 0);
  assert.equal(result.verified, 2);
  assert.equal(await User.countDocuments(), 3);
  assert.deepEqual(
    (await User.find({ role: { $ne: "admin" } }).sort({ email: 1 })).map(
      (u) => u.password,
    ),
    original,
  );
});

test("an occupied target email stops all provisioning without promoting or overwriting anyone", async () => {
  await User.create({
    name: "Existing",
    email: "teacher.demo@example.com",
    password: "unchanged",
    role: "student",
  });
  await assert.rejects(
    provisionDemoUsers({ baseUrl, email, password, directory }),
    /already exists/,
  );
  assert.equal(await User.countDocuments(), 2);
  assert.equal(
    (await User.findOne({ email: "teacher.demo@example.com" })).password,
    "unchanged",
  );
  assert.equal(await User.exists({ email: "student.demo@example.com" }), null);
});

test("failed administrator authentication leaves the database untouched", async () => {
  await assert.rejects(
    provisionDemoUsers({
      baseUrl,
      email,
      password: "wrong-password",
      directory,
    }),
    /401/,
  );
  assert.equal(await User.countDocuments(), 1);
});
