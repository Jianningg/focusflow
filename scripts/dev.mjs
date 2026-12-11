import { MongoMemoryServer } from "mongodb-memory-server";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { waitForExit } from "./process.mjs";
process.chdir(new URL("..", import.meta.url).pathname);
await mkdir(".local/mongo-data", { recursive: true });
const devDatabaseName = process.env.MONGODB_DB_NAME || "test";
let key;
try {
  key = await readFile(".local/jwt.key", "utf8");
} catch {
  key = crypto.randomBytes(48).toString("hex");
  await writeFile(".local/jwt.key", key, { mode: 0o600 });
}
const mongo = await MongoMemoryServer.create({
  binary: { version: "7.0.24", downloadDir: process.cwd() + "/.local/mongodb" },
  instance: {
    dbPath: process.cwd() + "/.local/mongo-data",
    dbName: "focusflow",
    storageEngine: "wiredTiger",
    ip: "127.0.0.1",
  },
});
if (process.argv.includes("--seed")) {
  const { default: mongoose } = await import("mongoose");
  await mongoose.connect(mongo.getUri(), { dbName: devDatabaseName });
  const { seedDemo } = await import("../backend/src/seed.js");
  await seedDemo();
  await mongoose.disconnect();
}
await writeFile(
  ".local/runtime.json",
  JSON.stringify({ uri: mongo.getUri() }),
  { mode: 0o600 },
);
const children = [
  spawn(process.execPath, ["backend/src/server.js"], {
    stdio: "inherit",
    env: { ...process.env, JWT_SECRET: key, MONGODB_URI: mongo.getUri(), MONGODB_DB_NAME: devDatabaseName },
  }),
  spawn(
    process.execPath,
    ["../../node_modules/vite/bin/vite.js", "--host", "0.0.0.0"],
    {
      cwd: "frontend/focus-flow",
      stdio: "inherit",
    },
  ),
];
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  const exits = children.map(waitForExit);
  for (const p of children) p.kill("SIGTERM");
  await Promise.all(exits);
  await mongo.stop({ doCleanup: false });
  process.exit(code);
}
for (const p of children) p.once("exit", (code) => stop(code || 0));
for (const p of children) p.once("error", () => stop(1));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => stop());
