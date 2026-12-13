// Lecture footage for the "lecture" review-short template.
//
// Local uploaded videos are drawn straight from a <video> element. YouTube
// embeds cannot be drawn into a canvas (cross-origin), so for those we show
// the embed on a full-screen stage and capture this tab with the browser's
// own screen-share prompt (getDisplayMedia), cropped to the embed. Nothing is
// downloaded from YouTube and no external service is called.

const YT_ORIGIN = /^https:\/\/www\.youtube(-nocookie)?\.com$/;

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function aborted() { return new DOMException("已取消短片製作", "AbortError"); }

/** Which videos the storyboard needs and how each one can be shown. */
export function footagePlan(board, videos = []) {
  const byId = new Map(videos.map((v) => [String(v.id ?? v._id), v]));
  const plan = new Map();
  for (const scene of board.scenes) {
    if (scene.kind !== "source") continue;
    const id = String(scene.source.video);
    if (plan.has(id)) continue;
    const video = byId.get(id);
    if (video?.youtubeId) plan.set(id, { kind: "youtube", youtubeId: video.youtubeId });
    else if (video?.hasMedia) plan.set(id, { kind: "file" });
    else plan.set(id, { kind: "none" });
  }
  return plan;
}

function filePlayer(id, token, signal) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  let url = "";
  const loaded = fetch(`/api/v1/videos/${encodeURIComponent(id)}/media`, { headers: { Authorization: "Bearer " + token }, signal })
    .then((response) => {
      if (!response.ok) throw new Error("讀取講課影片失敗，請確認教材可播放");
      return response.blob();
    })
    .then((blob) => {
      url = URL.createObjectURL(blob);
      video.src = url;
      return new Promise((resolve, reject) => {
        video.addEventListener("loadeddata", resolve, { once: true });
        video.addEventListener("error", () => reject(new Error("講課影片無法播放")), { once: true });
      });
    });
  loaded.catch(() => {});
  return {
    async enter(scene) {
      // A broken media file leaves the placeholder instead of failing the short.
      if (!(await loaded.then(() => true, () => false))) return;
      video.pause();
      if (Math.abs(video.currentTime - scene.source.start) > 0.25) {
        const seeked = new Promise((resolve) => video.addEventListener("seeked", resolve, { once: true }));
        video.currentTime = scene.source.start;
        await Promise.race([seeked, wait(3000)]);
      }
      await video.play().catch(() => {});
    },
    pause() { video.pause(); },
    frame() {
      return video.readyState >= 2 && video.videoWidth ? { image: video, width: video.videoWidth, height: video.videoHeight } : null;
    },
    dispose() {
      video.pause();
      video.removeAttribute("src");
      video.load();
      if (url) URL.revokeObjectURL(url);
    },
  };
}

function youtubeStage(firstId, firstStart) {
  const stage = document.createElement("div");
  stage.className = "lecture-capture-stage";
  stage.setAttribute("role", "status");
  stage.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#0c1a21;color:#f4f7f6;font:600 16px system-ui,sans-serif;text-align:center;padding:16px";
  const frame = document.createElement("iframe");
  frame.title = "講課畫面擷取";
  frame.allow = "autoplay; encrypted-media";
  frame.style.cssText = "width:min(92vw,960px,calc((100vh - 140px) * 16 / 9));aspect-ratio:16/9;border:0;border-radius:12px;pointer-events:none;background:#000";
  const params = new URLSearchParams({ enablejsapi: "1", autoplay: "1", mute: "1", controls: "0", rel: "0", playsinline: "1", disablekb: "1", iv_load_policy: "3", start: String(Math.floor(firstStart)), origin: location.origin });
  frame.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(firstId)}?${params}`;
  const note = document.createElement("p");
  note.style.margin = "0";
  note.textContent = "正在擷取講課畫面製作短片（約 30 秒），請勿切換分頁、捲動或縮放視窗。";
  const loaded = new Promise((resolve) => { frame.addEventListener("load", resolve, { once: true }); setTimeout(resolve, 8000); });
  stage.append(frame, note);
  document.body.append(stage);
  return { stage, frame, note, loaded };
}

async function youtubeCapture(firstId, firstStart, signal) {
  // Ask first, while the click's user activation is still valid.
  if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("此瀏覽器無法擷取 YouTube 講課畫面，請用電腦版 Chrome 或 Edge，或改選其他短片樣式");
  const request = navigator.mediaDevices.getDisplayMedia({
    video: { displaySurface: "browser", frameRate: 20 },
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: "include",
    surfaceSwitching: "exclude",
  });
  const { stage, frame, note, loaded } = youtubeStage(firstId, firstStart);
  let stream;
  try {
    stream = await request;
  } catch (error) {
    stage.remove();
    throw new Error(error?.name === "NotAllowedError"
      ? "需要允許分享「這個分頁」才能把 YouTube 講課畫面放進短片；也可以改選其他短片樣式"
      : "無法擷取講課畫面：" + (error?.message || "瀏覽器拒絕"));
  }
  const [track] = stream.getVideoTracks();
  const cleanup = () => { stream.getTracks().forEach((t) => t.stop()); stage.remove(); };
  try {
    if (signal?.aborted) throw aborted();
    if (track.getSettings().displaySurface && track.getSettings().displaySurface !== "browser") {
      throw new Error("請在分享視窗選擇「這個分頁」，不要選整個螢幕或視窗");
    }
    let manualCrop = true;
    if (typeof globalThis.CropTarget?.fromElement === "function" && typeof track.cropTo === "function") {
      try {
        await track.cropTo(await globalThis.CropTarget.fromElement(frame));
        manualCrop = false;
      } catch { manualCrop = true; }
    }
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();

    let state = { time: -1, playing: false, videoId: firstId };
    const send = (func, args = []) => frame.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "*");
    const onMessage = (event) => {
      if (event.source !== frame.contentWindow || !YT_ORIGIN.test(event.origin)) return;
      let data;
      try { data = typeof event.data === "string" ? JSON.parse(event.data) : event.data; } catch { return; }
      const info = data?.info;
      if (!info || typeof info !== "object") return;
      if (Number.isFinite(info.currentTime)) state.time = info.currentTime;
      if (Number.isFinite(info.playerState)) state.playing = info.playerState === 1;
    };
    window.addEventListener("message", onMessage);
    await loaded;
    const listen = () => frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: "focusflow", channel: "widget" }), "*");
    listen();
    send("mute");

    return {
      async enter(scene) {
        const { youtubeId, start } = scene;
        if (youtubeId !== state.videoId) {
          state = { time: -1, playing: false, videoId: youtubeId };
          send("loadVideoById", [{ videoId: youtubeId, startSeconds: start }]);
        } else {
          send("seekTo", [start, true]);
          send("playVideo");
        }
        send("mute");
        listen();
        const until = performance.now() + 6000;
        while (performance.now() < until) {
          if (signal?.aborted) throw aborted();
          if (state.playing && state.time >= start - 0.5 && state.time <= start + 3) break;
          await wait(100);
        }
        note.textContent = "正在擷取講課畫面製作短片（約 30 秒），請勿切換分頁、捲動或縮放視窗。";
      },
      pause() { send("pauseVideo"); },
      frame() {
        if (video.readyState < 2 || !video.videoWidth) return null;
        if (!manualCrop) return { image: video, width: video.videoWidth, height: video.videoHeight };
        // Fallback crop: map the embed's CSS box onto the captured tab frame.
        const rect = frame.getBoundingClientRect();
        const sx = video.videoWidth / window.innerWidth, sy = video.videoHeight / window.innerHeight;
        return { image: video, width: video.videoWidth, height: video.videoHeight, crop: [rect.left * sx, rect.top * sy, rect.width * sx, rect.height * sy] };
      },
      dispose() {
        window.removeEventListener("message", onMessage);
        video.srcObject = null;
        cleanup();
      },
    };
  } catch (error) {
    cleanup();
    throw error;
  }
}

/** Returns an `openFootage(board, signal)` for renderReviewVideo, or null when
 * no cited video has viewable footage (the short then shows placeholders). */
export function lectureFootageOpener({ videos = [], token = "" } = {}) {
  return (board, signal) => {
    const plan = footagePlan(board, videos);
    const youtube = [...plan.entries()].filter(([, p]) => p.kind === "youtube");
    const players = new Map();
    let capture = null;
    if (youtube.length) {
      const first = board.scenes.find((s) => s.kind === "source" && plan.get(String(s.source.video))?.kind === "youtube");
      capture = youtubeCapture(plan.get(String(first.source.video)).youtubeId, first.source.start, signal);
    }
    for (const [id, p] of plan) if (p.kind === "file") players.set(id, filePlayer(id, token, signal));
    return (async () => {
      const yt = capture ? await capture : null;
      if (yt) for (const [id, p] of youtube) players.set(id, { youtube: p.youtubeId, yt });
      let active = null;
      const playerOf = (scene) => (scene.kind === "source" ? players.get(String(scene.source.video)) : null);
      return {
        async enter(scene) {
          const player = playerOf(scene);
          if (active && active !== player) (active.yt || active).pause();
          active = player;
          if (!player) return;
          if (player.yt) await player.yt.enter({ youtubeId: player.youtube, start: scene.source.start });
          else await player.enter(scene);
        },
        frame(scene) {
          const player = playerOf(scene);
          return player ? (player.yt || player).frame() : null;
        },
        dispose() {
          for (const target of new Set([...players.values()].map((player) => player.yt || player))) target.dispose();
        },
      };
    })().catch((error) => {
      for (const player of players.values()) if (!player.yt) player.dispose();
      throw error;
    });
  };
}
