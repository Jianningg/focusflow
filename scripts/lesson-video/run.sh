#!/usr/bin/env bash
# Record a sample AI lesson video (Gemini mini-lesson + narration) in a local demo app.
# Gemini is replaced by scripts/demo-v3/mock-gemini.mjs; its voice is an espeak-ng stand-in.
# Needs: docker (mongo:7.0), Xvfb, espeak-ng, Noto Sans CJK, Playwright Chromium, built frontend.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
out="$root/.local/lesson-video"; mkdir -p "$out/uploads"; cd "$out"
export MONGODB_URI=mongodb://127.0.0.1:27017 MONGODB_DB_NAME=fflesson UPLOAD_DIR="$out/uploads" \
  JWT_SECRET=local-demo-only-0123456789abcdef0123456789abcdef \
  GEMINI_API_KEY=local-demo-fake EXTERNAL_PIPELINE=gemini GEMINI_RETRY_MS=500 \
  LINE_CHANNEL_SECRET=local-demo LINE_CHANNEL_ACCESS_TOKEN=local-demo LINE_BOT_ID=@focusflow-demo
docker start ffmongo >/dev/null 2>&1 || docker run -d --name ffmongo -p 27017:27017 mongo:7.0 >/dev/null
sleep 3
docker exec ffmongo mongosh --quiet fflesson --eval 'db.dropDatabase()' >/dev/null
(cd "$root" && node --import ./scripts/demo-v3/mock-gemini.mjs backend/src/server.js > "$out/server.log" 2>&1) &
server=$!; trap 'kill $server 2>/dev/null' EXIT
for i in $(seq 30); do curl -sf localhost:4000/health >/dev/null && break; sleep 1; done
[ -x /opt/pw-browsers/chromium ] && export CHROMIUM_PATH="${CHROMIUM_PATH:-/opt/pw-browsers/chromium}"
xvfb-run -a -s "-screen 0 1280x1400x24" node "$here/record.mjs"
echo "Done: $out/lesson.webm"
