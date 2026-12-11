import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { runPipeline } from "../../scripts/remote-transcribe.mjs";

let server, base, received;
let claimStatus = 200;
before(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      received.push({
        url: req.url,
        secret: req.headers["x-processing-secret"],
        body: body ? JSON.parse(body) : null,
      });
      res.setHeader("Content-Type", "application/json");
      if (req.url.endsWith("/claim")) {
        res.statusCode = claimStatus;
        return res.end(
          JSON.stringify(
            claimStatus === 200
              ? { video: "v1", attempt: 3, youtubeId: "AbCdEf12345" }
              : { error: "影片不在待處理狀態" },
          ),
        );
      }
      res.end(JSON.stringify({ video: { status: "completed" } }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  received = [];
  claimStatus = 200;
});

test("claims the video, transcribes the downloaded media and reports completion for that attempt", async () => {
  const seen = {};
  await runPipeline({
    base,
    secret: "s".repeat(30),
    video: "v1",
    deps: {
      download: async (source) => {
        seen.source = source;
        return "/tmp/fake.m4a";
      },
      transcribe: async (file) => {
        seen.file = file;
        return { duration: 12, segments: [{ start: 0, end: 12, text: "主鍵" }] };
      },
    },
  });
  assert.deepEqual(seen, {
    source: { youtubeId: "AbCdEf12345" },
    file: "/tmp/fake.m4a",
  });
  assert.equal(received[0].url, "/api/v1/pipeline/videos/v1/claim");
  assert.equal(received[0].secret, "s".repeat(30));
  assert.equal(received[1].url, "/api/v1/pipeline/videos/v1/result");
  assert.deepEqual(received[1].body, {
    attempt: 3,
    status: "completed",
    duration: 12,
    segments: [{ start: 0, end: 12, text: "主鍵" }],
  });
});

test("a direct media URL or local file overrides the YouTube download source", async () => {
  let source;
  await runPipeline({
    base,
    secret: "s".repeat(30),
    video: "v1",
    mediaUrl: "https://example.org/a.mp4",
    deps: {
      download: async (s) => ((source = s), "/tmp/x"),
      transcribe: async () => ({ duration: 1, segments: [{ start: 0, end: 1, text: "x" }] }),
    },
  });
  assert.deepEqual(source, { url: "https://example.org/a.mp4" });
  let downloaded = false;
  await runPipeline({
    base,
    secret: "s".repeat(30),
    video: "v1",
    mediaFile: "/data/local.mp4",
    deps: {
      download: async () => ((downloaded = true), "/tmp/x"),
      transcribe: async (file) => {
        assert.equal(file, "/data/local.mp4");
        return { duration: 1, segments: [{ start: 0, end: 1, text: "x" }] };
      },
    },
  });
  assert.equal(downloaded, false);
});

test("a download or transcription error is reported as a failed attempt and rethrown", async () => {
  await assert.rejects(
    runPipeline({
      base,
      secret: "s".repeat(30),
      video: "v1",
      deps: {
        download: async () => {
          throw new Error("YouTube 要求登入驗證");
        },
        transcribe: async () => assert.fail("should not transcribe"),
      },
    }),
    /YouTube 要求登入驗證/,
  );
  assert.deepEqual(received[1].body, {
    attempt: 3,
    status: "failed",
    error: "YouTube 要求登入驗證",
  });
});

test("a rejected claim stops without reporting a result", async () => {
  claimStatus = 409;
  await assert.rejects(
    runPipeline({
      base,
      secret: "s".repeat(30),
      video: "v1",
      deps: { download: async () => "", transcribe: async () => ({}) },
    }),
    /影片不在待處理狀態/,
  );
  assert.equal(received.length, 1);
});
