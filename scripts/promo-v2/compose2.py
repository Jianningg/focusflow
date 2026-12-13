"""Compose the v2 vertical FocusFlow demo (1080x1920, 30 fps) with voice-over and sound effects.

Run inside .local/promo after scripts/promo-v2/run.sh has captured the screens.
Reuses the drawing helpers of scripts/promo-vertical/compose.py. If voice/timing.json
exists (from voice.mjs), every scene stretches to fit its spoken line.
"""
import json, os, subprocess, sys, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "promo-vertical"))
import compose as base  # noqa: E402  (loads boxes.json from the cwd)
from compose import Image, ImageDraw, font, ease, paste_alpha, scene_simple, scene_typing, shadow, rounded_mask, draw_card, W, H, GOLD, WHITE, MIST, FPS  # noqa: E402

LESSON_DIR = os.path.join(base.ROOT, ".local", "lesson-video")
LESSON_FRAMES = {}


def lesson_frame(sec):
    idx = int(sec * 10)
    if idx not in LESSON_FRAMES:
        p = f"lesson-{idx:04d}.png"
        if not os.path.exists(p):
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{idx / 10:.1f}", "-i", os.path.join(LESSON_DIR, "lesson.webm"), "-frames:v", "1", p], check=True)
        LESSON_FRAMES[idx] = Image.open(p).convert("RGBA").resize((630, 1120), Image.LANCZOS)
    return LESSON_FRAMES[idx]


def phone(frame, img, enter):
    ph = Image.new("RGBA", (670, 1160), (0, 0, 0, 0))
    ImageDraw.Draw(ph).rounded_rectangle([0, 0, 669, 1159], 54, fill=(18, 22, 24, 255), outline=(90, 110, 112, 255), width=3)
    ph.paste(img, (20, 20), rounded_mask(img.size, 36))
    x, y = (W - 670) / 2, 600 + 70 * (1 - enter)
    sh = shadow((670, 1160))
    black = Image.new("RGBA", sh.size, (0, 0, 0, 0))
    black.putalpha(sh)
    frame.alpha_composite(black, (int(x - 60), int(y - 40)))
    paste_alpha(frame, ph, x, y, enter)


# Lesson video moments to show: intro, a step diagram, the compare step, the quiz reveal.
LESSON_CUTS = [(0.0, 2.0), (12.0, 14.0), (22.5, 24.5), (31.5, 33.5)]


def scene_lesson(frame, t, dur, enter):
    span = dur / len(LESSON_CUTS)
    i = min(len(LESSON_CUTS) - 1, int(t / span))
    a, b = LESSON_CUTS[i]
    phone(frame, lesson_frame(a + (b - a) * ((t - i * span) / span)), enter)


def scene_quiz(frame, t, dur, enter):
    # The quiz reveal and the outro of the lesson, with its captions.
    phone(frame, lesson_frame(min(80.0, 62.0 + t * 1.6)), enter)


PANEL_CROP, PANEL_PAD = (0, 60, 1628, 1300), 48
PLAY_BUTTON = (1054, 580)  # "播放預覽（含 AI 旁白）" in lesson-panel.png pixels


def panel_image():
    if not os.path.exists("lesson-panel-crop.png"):
        im = Image.open("lesson-panel.png").convert("RGB").crop(PANEL_CROP)
        out = Image.new("RGB", (im.width + 2 * PANEL_PAD, im.height + 2 * PANEL_PAD), (252, 252, 252))
        out.paste(im, (PANEL_PAD, PANEL_PAD))
        out.save("lesson-panel-crop.png")
    return base.screen("lesson-panel-crop", base.CARD_W)


def scene_panel(frame, t, dur, enter):
    img = panel_image()
    cx, cy, k = draw_card(frame, img, 0, img.height, base.CARD_X, base.CARD_Y, enter)
    scale = base.CARD_W / (PANEL_CROP[2] - PANEL_CROP[0] + 2 * PANEL_PAD)
    bx = cx + (PLAY_BUTTON[0] + PANEL_PAD) * scale * k
    by = cy + (PLAY_BUTTON[1] - PANEL_CROP[1] + PANEL_PAD) * scale * k
    if enter > 0.95:
        x, y = base.path_at([(0.0, cx + 760, cy + 900), (1.0, bx, by)], t)
        base.draw_cursor(frame, x, y, (t - 1.1) if t >= 1.1 else None)
    if t >= 1.2:
        base.toast(frame, "已加入 AI 旁白", ease((t - 1.2) / 0.3))


scene_panel.clicks = (1.1,)


MARK = None


def scene_outro(frame, t, dur, enter):
    global MARK
    a = ease(t / 0.6)
    if MARK is None:
        MARK = Image.open("brand-mark.png").convert("RGBA").resize((130, 130), Image.LANCZOS)
    f = font(104)
    word_w = f.getlength("focusflow")
    cf = font(44)
    chip_w = cf.getlength("AI") + 36
    total = 130 + 34 + word_w + 22 + chip_w
    x0 = (W - total) / 2
    paste_alpha(frame, MARK, x0, 462 - 30 * (1 - a), a)
    word = Image.new("RGBA", (int(word_w) + 10, 160), (0, 0, 0, 0))
    ImageDraw.Draw(word).text((0, 0), "focusflow", font=f, fill=WHITE + (255,))
    paste_alpha(frame, word, x0 + 164, 446 - 30 * (1 - a), a)
    chip = Image.new("RGBA", (int(chip_w), 66), (0, 0, 0, 0))
    cd = ImageDraw.Draw(chip)
    cd.rounded_rectangle([0, 0, int(chip_w) - 1, 65], 16, fill=(228, 228, 231, 255))
    cd.text((18, 2), "AI", font=cf, fill=(63, 63, 70, 255))
    paste_alpha(frame, chip, x0 + 164 + word_w + 22, 494 - 30 * (1 - a), a)
    tag = "問一句，就回到老師講解的那一段"
    tf = font(52)
    timg = Image.new("RGBA", (W, 90), (0, 0, 0, 0))
    ImageDraw.Draw(timg).text(((W - tf.getlength(tag)) / 2, 0), tag, font=tf, fill=WHITE + (255,))
    paste_alpha(frame, timg, 0, 650, ease((t - 0.25) / 0.5))
    line = Image.new("RGBA", (760, 3), MIST + (90,))
    paste_alpha(frame, line, (W - 760) / 2, 760, ease((t - 0.3) / 0.5))
    chips = [["老師原話引用", "一鍵跳到片段"], ["LINE 也能問", "提問熱點", "AI 教學影片"]]
    sf = font(36, bold=False)
    for row, items in enumerate(chips):
        widths = [sf.getlength(s) + 56 for s in items]
        x = (W - (sum(widths) + 20 * (len(items) - 1))) / 2
        for i, (s, w) in enumerate(zip(items, widths)):
            c = Image.new("RGBA", (int(w), 70), (0, 0, 0, 0))
            d = ImageDraw.Draw(c)
            d.rounded_rectangle([0, 0, int(w) - 1, 69], 35, fill=(255, 255, 255, 18), outline=(160, 180, 182, 120), width=2)
            d.text((28, 10), s, font=sf, fill=WHITE + (255,))
            k = ease((t - 0.45 - 0.08 * (row * 2 + i)) / 0.4)
            paste_alpha(frame, c, x, 810 + row * 96 + 20 * (1 - k), k)
            x += w + 20
    btn = Image.new("RGBA", (420, 110), (0, 0, 0, 0))
    bd = ImageDraw.Draw(btn)
    bd.rounded_rectangle([0, 0, 419, 109], 24, fill=GOLD + (255,))
    bf = font(46)
    label = "掃碼試用  →"
    bd.text(((420 - bf.getlength(label)) / 2, 22), label, font=bf, fill=(30, 30, 30, 255))
    k = ease((t - 0.9) / 0.4)
    pulse = 1 + 0.03 * math.sin(max(0, t - 1.3) * 5)
    b2 = btn.resize((int(420 * pulse), int(110 * pulse)), Image.BILINEAR)
    paste_alpha(frame, b2, (W - b2.width) / 2, 1060 - (b2.height - 110) / 2, k)
    if base.QR is None:
        q = Image.open(os.path.join(base.ROOT, "artifacts", "focusflow-qr.png")).convert("RGBA").resize((300, 300), Image.NEAREST)
        base.QR = Image.new("RGBA", (340, 340), (255, 255, 255, 255))
        base.QR.paste(q, (20, 20))
        base.QR.putalpha(rounded_mask((340, 340), 24))
    paste_alpha(frame, base.QR, (W - 340) / 2, 1250, ease((t - 1.0) / 0.5))


# (default seconds, headline, first-line size, draw, clicks for sound)
PLAN = [
    (3.4, [[("一堂課一小時", False)], [("答案藏在", False)], [("第幾分鐘", True), ("？", False)]], 64, scene_simple("s1-player", zoom=(1.0, 1.06))),
    (2.8, [[("看不懂，", False), ("直接問", True)]], None, scene_typing),
    (3.0, [[("每個回答都附", False)], [("老師原話", True)]], None,
     scene_simple("s3-answer", pan=(0, 520), win=1240, cursor=[(0.0, (800, 1200)), (2.3, "citation")], clicks=(2.5,))),
    (2.6, [[("點一下，", False), ("跳回那一段", True)]], None,
     scene_simple("s4-jump", zoom=(1.0, 1.06), cursor=[(0.0, (700, 500)), (0.8, (190, 220))], clicks=(0.9,))),
    (2.4, [[("LINE 掃一下", False)], [("也能問", True)]], None, scene_simple("s5-line", pan=(60, 60), win=1180)),
    (2.8, [[("學生卡在哪", False)], [("一眼看出", True)]], None,
     scene_simple("t1-hotspots", cursor=[(0.0, (800, 300)), (1.6, (260, 866))], clicks=(1.8,))),
    (4.4, [[("最常問的那題", False)], [("AI 做成", False), ("教學影片", True)]], None, scene_lesson),
    (3.2, [[("動畫・字幕", False)], [("AI 旁白", True), ("一次到位", False)]], None, scene_panel),
    (3.0, [[("老師", False), ("審核", True), ("才公開", False)]], None,
     scene_simple("t5-publish", pan=(0, 900), win=1180, swap=[(2.25, "t6-published")], note=(2.25, "已發布給修課學生"), cursor=[(0.0, (700, 1500)), (2.0, "publish")], clicks=(2.1,))),
    (4.0, None, None, scene_outro),
]
TYPING_CLICKS = [0.5, 0.7, 1.0, 1.3, 1.6, 2.45]
LEAD = 0.35  # voice starts this long after its scene begins

timing = json.load(open("voice/timing.json")) if os.path.exists("voice/timing.json") else None
voiced = bool(timing and len(timing["parts"]) == len(PLAN))
SCENES, at = [], 0.0
for i, (dflt, lines, first, draw, *_) in enumerate(PLAN):
    length = max(dflt, LEAD + timing["parts"][i]["duration"] + 0.55) if voiced else dflt
    if i == len(PLAN) - 1:
        length += 0.8  # let the end card breathe
    SCENES.append((at, at + length, lines, first, draw))
    at += length
DUR = round(at, 2)
base.SCENES = SCENES
base.HEADS = {i: base.headline_layers(s[2], 96, s[3]) for i, s in enumerate(SCENES) if s[2]}


def tone(path, args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args, path], check=True)


def sounds():
    sr = "aformat=sample_rates=48000:channel_layouts=stereo"
    tone("click.wav", ["-f", "lavfi", "-i", "anoisesrc=d=0.05:c=white:a=0.6", "-af", f"highpass=f=1500,lowpass=f=6000,afade=t=out:st=0.005:d=0.045,volume=0.55,{sr}"])
    tone("key.wav", ["-f", "lavfi", "-i", "anoisesrc=d=0.03:c=pink:a=0.5", "-af", f"highpass=f=2500,afade=t=out:st=0.003:d=0.027,volume=0.35,{sr}"])
    # Whoosh: band-passed noise that swells and fades, for scene changes.
    tone("whoosh.wav", ["-f", "lavfi", "-i", "anoisesrc=d=0.45:c=pink:a=0.7", "-af", f"bandpass=f=1200:w=900,afade=t=in:d=0.18,afade=t=out:st=0.2:d=0.25,volume=0.22,{sr}"])
    tone("pop.wav", ["-f", "lavfi", "-i", "sine=f=660:d=0.18", "-f", "lavfi", "-i", "sine=f=990:d=0.18", "-filter_complex",
                     f"[0]volume=0.16,afade=t=out:st=0.02:d=0.16[a];[1]volume=0.1,adelay=60,afade=t=out:st=0.06:d=0.12[b];[a][b]amix=inputs=2:normalize=0,{sr}"])
    tone("chime.wav", ["-f", "lavfi", "-i", "sine=f=880:d=1.2", "-f", "lavfi", "-i", "sine=f=1318.5:d=1.2", "-filter_complex",
                       f"[0]volume=0.2,afade=t=out:st=0.05:d=1.1[a];[1]volume=0.14,adelay=120,afade=t=out:st=0.15:d=1.0[b];[a][b]amix=inputs=2:normalize=0,{sr}"])


def mix(video, out):
    sounds()
    events = []  # (file, seconds, gain)
    for i, (start, end, _, _, draw) in enumerate(SCENES):
        if i:
            events.append(("whoosh.wav", start - 0.15, 1.0))
        for c in getattr(draw, "clicks", ()):
            events.append(("click.wav", start + c, 1.0))
        if draw is scene_typing:
            events += [("key.wav", start + k, 1.0) for k in TYPING_CLICKS[:-1]] + [("click.wav", start + TYPING_CLICKS[-1], 1.0)]
        if draw is scene_panel:
            events.append(("pop.wav", start + 1.2, 1.0))
        if getattr(draw, "clicks", None) and draw is PLAN[8][3]:
            events.append(("pop.wav", start + 2.25, 1.0))
    events.append(("chime.wav", SCENES[-1][0] + 0.9, 1.0))
    if voiced:
        for i, (start, *_r) in enumerate(SCENES):
            events.append((f"voice/{i:02d}.wav", start + LEAD, 1.0))
    inputs, parts, labels = [], [], []
    for n, (f, sec, gain) in enumerate(events):
        inputs += ["-i", f]
        is_voice = f.startswith("voice/")
        chain = f"aresample=48000,aformat=sample_rates=48000:channel_layouts=stereo,volume={1.6 if is_voice else gain * (0.7 if voiced else 1.0)}"
        parts.append(f"[{n + 1}]{chain},adelay={int(max(0, sec) * 1000)}:all=1[e{n}]")
        labels.append(f"[e{n}]")
    parts.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0,alimiter=limit=0.95,apad,atrim=0:{DUR}[a]")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", video, *inputs, "-filter_complex", ";".join(parts),
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", out], check=True)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        for s in sys.argv[1:]:
            base.render(float(s)).save(f"v2-still-{s}.png")
        raise SystemExit
    print(f"duration {DUR}s, voiced={voiced}")
    silent = "v2-video.mp4"
    enc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", silent], stdin=subprocess.PIPE)
    for n in range(int(DUR * FPS)):
        enc.stdin.write(base.render(n / FPS).tobytes())
    enc.stdin.close()
    enc.wait()
    out = "focusflow-demo-v2.mp4" if voiced else "focusflow-demo-v2-novoice.mp4"
    mix(silent, out)
    print(out)
