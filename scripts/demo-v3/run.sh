#!/usr/bin/env bash
# Build the FocusFlow demo video locally. Nothing touches the production site.
# Needs: docker (mongo:7.0), Xvfb, ffmpeg, Python 3 + Pillow, Noto Sans CJK, Playwright Chromium, built frontend.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/../.." && pwd)"
out="$root/.local/demo-v3"; mkdir -p "$out"; cd "$out"
export MONGODB_URI=mongodb://127.0.0.1:27017 MONGODB_DB_NAME=ffdemo \
  JWT_SECRET=local-demo-only-0123456789abcdef0123456789abcdef \
  GEMINI_API_KEY=local-demo-fake EXTERNAL_PIPELINE=gemini GEMINI_RETRY_MS=500
docker start ffmongo >/dev/null 2>&1 || docker run -d --name ffmongo -p 27017:27017 mongo:7.0 >/dev/null
sleep 3
docker exec ffmongo mongosh --quiet ffdemo --eval 'db.dropDatabase()' >/dev/null
[ -f lecture.mp4 ] || python3 "$here/slides.py"
(cd "$root" && node --import "$here/mock-gemini.mjs" backend/src/server.js > "$out/server.log" 2>&1) &
server=$!; trap 'kill $server 2>/dev/null' EXIT
for i in $(seq 30); do curl -sf localhost:4000/health >/dev/null && break; sleep 1; done
(cd "$here" && node setup.mjs)
ffmpeg -loglevel error -y -f lavfi -i "anoisesrc=d=0.05:c=white:a=0.6" -af "highpass=f=1500,lowpass=f=6000,afade=t=out:st=0.005:d=0.045,volume=0.5,aformat=sample_rates=48000:channel_layouts=stereo" click.wav
ffmpeg -loglevel error -y -f lavfi -i "sine=f=880:d=0.9" -f lavfi -i "sine=f=1318.5:d=0.9" -filter_complex "[0]volume=0.18,afade=t=out:st=0.05:d=0.85[a];[1]volume=0.12,adelay=110,afade=t=out:st=0.15:d=0.75[b];[a][b]amix=inputs=2:normalize=0,aformat=sample_rates=48000:channel_layouts=stereo" chime.wav
[ -x /opt/pw-browsers/chromium ] && export CHROMIUM_PATH="${CHROMIUM_PATH:-/opt/pw-browsers/chromium}"
NODE_PATH="$root/node_modules:$(npm root -g)" xvfb-run -a -s "-screen 0 1920x1300x24" node "$here/record.cjs"
python3 "$here/build.py"
echo "Done: $out/focusflow-demo.mp4"
