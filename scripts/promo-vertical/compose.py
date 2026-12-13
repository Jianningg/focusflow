"""Compose the 28 s vertical FocusFlow promo (1080x1920, 30 fps) from captured app screens.

Run inside .local/promo after capture.mjs. Writes focusflow-promo-vertical.mp4.
Style: dark teal grid background, big white headline with a gold keyword on top,
the real app screen in a rounded card below, a cursor with click ripples,
and an end card with logo, tagline, feature chips, call to action and site QR.
"""
import json, os, subprocess, math
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
W, H, FPS, DUR = 1080, 1920, 30, 28.0
BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
TC = 3  # Traditional Chinese face inside the Noto CJK collections
GOLD, WHITE, MIST, TEAL = (242, 189, 75), (246, 248, 247), (160, 180, 182), (60, 154, 149)
boxes = json.load(open("boxes.json"))


def font(size, bold=True):
    return ImageFont.truetype(BOLD if bold else REG, size, index=TC)


def ease(x):
    x = max(0.0, min(1.0, x))
    return 1 - (1 - x) ** 3


def lerp(a, b, x):
    return a + (b - a) * x


# ---------- static background (drawn once)
def background():
    bg = Image.new("RGB", (W, H))
    top, bottom = (22, 48, 56), (8, 22, 26)
    d = ImageDraw.Draw(bg)
    for y in range(H):
        k = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(lerp(top[i], bottom[i], k)) for i in range(3)))
    grid = Image.new("L", (W, H), 0)
    g = ImageDraw.Draw(grid)
    for x in range(0, W, 90):
        g.line([(x, 0), (x, H)], fill=14)
    for y in range(0, H, 90):
        g.line([(0, y), (W, y)], fill=14)
    bg = Image.composite(Image.new("RGB", (W, H), (150, 190, 195)), bg, grid)
    # soft teal glow behind the headline, done at quarter size
    glow = Image.new("L", (W // 4, H // 4), 0)
    ImageDraw.Draw(glow).ellipse([-40, -30, 220, 120], fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(30)).resize((W, H))
    bg = Image.composite(Image.new("RGB", (W, H), (40, 110, 112)), bg, glow)
    return bg.convert("RGBA")


BG = background()


# ---------- headline: list of lines, each line a list of (text, gold) runs
def headline_layers(lines, size=96, first_size=None):
    """Return per-run RGBA images with their target positions."""
    runs, y = [], 150
    for li, line in enumerate(lines):
        s = first_size if (li == 0 and first_size) else size
        f = font(s)
        x = 80
        for text, gold in line:
            w = int(f.getlength(text)) + 8
            img = Image.new("RGBA", (w, int(s * 1.45)), (0, 0, 0, 0))
            ImageDraw.Draw(img).text((0, 0), text, font=f, fill=(GOLD if gold else WHITE) + (255,))
            runs.append((img, x, y, li))
            x += int(f.getlength(text))
        y += int(s * 1.32)
    return runs, y


def paste_alpha(dst, img, x, y, alpha):
    if alpha <= 0:
        return
    if alpha < 1:
        a = img.getchannel("A").point(lambda v: int(v * alpha))
        img = img.copy()
        img.putalpha(a)
    dst.alpha_composite(img, (int(x), int(y)))


# ---------- cards
def rounded_mask(size, r):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], r, fill=255)
    return m


SHADOWS = {}


def shadow(size):
    if size not in SHADOWS:
        q = (size[0] // 4 + 30, size[1] // 4 + 30)
        s = Image.new("L", q, 0)
        ImageDraw.Draw(s).rounded_rectangle([15, 18, q[0] - 15, q[1] - 12], 8, fill=150)
        SHADOWS[size] = s.filter(ImageFilter.GaussianBlur(8)).resize((size[0] + 120, size[1] + 120))
    return SHADOWS[size]


SCALED = {}


# Wide teacher panels are cropped to a region (screenshot pixels) so text stays readable.
REGIONS = {
    "t1-hotspots": (0, 0, 1060, 1362),
    "t2-script": (0, 0, 1060, 1300),
    "t5-publish": (0, 0, 1000, 2152),
    "t6-published": (0, 0, 1000, 2152),
}


def screen(name, width):
    key = (name, width)
    if key not in SCALED:
        im = Image.open(name + ".png").convert("RGBA")
        if name in REGIONS:
            im = im.crop(REGIONS[name])
        SCALED[key] = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    return SCALED[key]


def target(name, key, width):
    """Cursor target in scaled-screen pixels (boxes are CSS px; screenshots are 2x)."""
    x, y = boxes[name]["targets"][key]
    x0, y0, x1, _ = REGIONS.get(name, (0, 0, boxes[name]["width"] * 2, 0))
    k = width / (x1 - x0)
    return (x * 2 - x0) * k, (y * 2 - y0) * k


CURSOR = None


def cursor_img():
    global CURSOR
    if CURSOR is None:
        c = Image.new("RGBA", (60, 80), (0, 0, 0, 0))
        pts = [(4, 4), (4, 58), (18, 45), (28, 70), (38, 66), (28, 41), (46, 41)]
        d = ImageDraw.Draw(c)
        d.polygon(pts, fill=(20, 20, 20, 255))
        inner = [(9, 15), (9, 46), (19, 37), (29, 61), (32, 60), (22, 36), (35, 36)]
        d.polygon(inner, fill=(255, 255, 255, 255))
        CURSOR = c
    return CURSOR


def draw_card(frame, img, crop_y, win_h, x, y, enter, scale=1.0):
    """Paste a window of `img` (starting at crop_y, win_h tall) as a rounded card."""
    w = img.width
    win_h = min(win_h, img.height)
    crop_y = max(0, min(img.height - win_h, crop_y))
    view = img.crop((0, int(crop_y), w, int(crop_y) + win_h))
    if scale != 1.0:
        view = view.resize((int(w * scale), int(win_h * scale)), Image.BILINEAR)
    vw, vh = view.size
    cx = x + (w - vw) / 2
    cy = y + max(0, (1240 - win_h) / 2 - 60) + (win_h - vh) / 2 + 70 * (1 - enter)
    sh = shadow((vw, vh))
    black = Image.new("RGBA", sh.size, (0, 0, 0, 0))
    black.putalpha(sh.point(lambda v: int(v * enter)))
    frame.alpha_composite(black, (int(cx - 60), int(cy - 40)))
    card = Image.new("RGBA", (vw, vh), (0, 0, 0, 0))
    card.paste(view, (0, 0), rounded_mask((vw, vh), 28))
    paste_alpha(frame, card, cx, cy, enter)
    return cx, cy, (vw / w)


def draw_cursor(frame, x, y, click_age=None):
    if click_age is not None and 0 <= click_age < 0.5:
        r = 18 + 60 * ease(click_age / 0.5)
        ring = Image.new("RGBA", (200, 200), (0, 0, 0, 0))
        a = int(200 * (1 - click_age / 0.5))
        ImageDraw.Draw(ring).ellipse([100 - r, 100 - r, 100 + r, 100 + r], outline=GOLD + (a,), width=6)
        frame.alpha_composite(ring, (int(x - 100), int(y - 100)))
    frame.alpha_composite(cursor_img(), (int(x - 4), int(y - 4)))


def path_at(points, t):
    """points: [(time, x, y)] piecewise eased motion."""
    if t <= points[0][0]:
        return points[0][1:]
    for (t0, x0, y0), (t1, x1, y1) in zip(points, points[1:]):
        if t <= t1:
            k = ease((t - t0) / max(1e-6, t1 - t0))
            return lerp(x0, x1, k), lerp(y0, y1, k)
    return points[-1][1:]


# ---------- scenes
CARD_X, CARD_Y, CARD_W = 60, 560, 960


def toast(frame, text, k):
    f = font(40)
    w = int(f.getlength(text)) + 110
    chip = Image.new("RGBA", (w, 92), (0, 0, 0, 0))
    d = ImageDraw.Draw(chip)
    d.rounded_rectangle([0, 0, w - 1, 91], 46, fill=(28, 120, 96, 240))
    d.line([(34, 48), (46, 60), (68, 34)], fill=WHITE + (255,), width=7)
    d.text((86, 16), text, font=f, fill=WHITE + (255,))
    paste_alpha(frame, chip, (W - w) / 2, 1640 + 30 * (1 - k), k)


def scene_simple(name, pan=None, win=1240, cursor=None, clicks=(), zoom=(1.0, 1.0), swap=None, note=None):
    """A screen card. pan: (y_from, y_to) in scaled px. cursor: [(t, key|(x,y))]."""
    def draw(frame, t, dur, enter):
        img_name = name
        if swap:
            for at, alt in swap:
                if t >= at:
                    img_name = alt
        img = screen(img_name, CARD_W)
        y0 = 0
        if pan:
            y0 = lerp(pan[0], pan[1], ease((t - 0.3) / max(0.1, dur - 0.9)))
        sc = lerp(zoom[0], zoom[1], ease(t / dur))
        cx, cy, k = draw_card(frame, img, y0, win, CARD_X, CARD_Y, enter, sc)
        if cursor and enter > 0.95:
            pts = []
            for ct, where in cursor:
                if isinstance(where, str):
                    px, py = target(img_name if where in boxes[img_name]["targets"] else name, where, CARD_W)
                else:
                    px, py = where
                pts.append((ct, cx + px * k, cy + (py - y0) * k))
            x, y = path_at(pts, t)
            age = None
            for c in clicks:
                if t >= c:
                    age = t - c
            draw_cursor(frame, x, y, age)
        if note and t >= note[0]:
            toast(frame, note[1], ease((t - note[0]) / 0.3))
    draw.clicks = clicks
    return draw


def scene_typing(frame, t, dur, enter):
    steps = [(0.0, "s2-type-0"), (0.7, "s2-type-3"), (1.0, "s2-type-6"), (1.3, "s2-type-9"), (1.6, "s2-type-11")]
    name = [n for at, n in steps if t >= at][-1]
    img = screen(name, CARD_W)
    win = 1240
    y0 = img.height - win
    cx, cy, k = draw_card(frame, img, y0, win, CARD_X, CARD_Y, enter)
    ix, iy = target(name, "input", CARD_W)
    sx, sy = target(name, "send", CARD_W)
    pts = [(0.0, cx + 760, cy + 900), (0.5, cx + ix, cy + iy - y0), (2.0, cx + ix, cy + iy - y0), (2.4, cx + sx, cy + sy - y0)]
    x, y = path_at(pts, t)
    age = (t - 0.5) if t < 2.45 else (t - 2.45)
    draw_cursor(frame, x, y, age)


SHORT_FRAMES = {}


def short_frame(sec):
    idx = int(sec * 10)
    if idx not in SHORT_FRAMES:
        p = f"short-{idx:03d}.png"
        if not os.path.exists(p):
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-ss", f"{idx / 10:.1f}", "-i", "short.webm", "-frames:v", "1", p], check=True)
        SHORT_FRAMES[idx] = Image.open(p).convert("RGBA").resize((630, 1120), Image.LANCZOS)
    return SHORT_FRAMES[idx]


def scene_short(frame, t, dur, enter):
    # Play the generated short at 2.5x so two chapters show inside the beat.
    img = short_frame(min(26.0, 1.0 + t * 2.5))
    phone = Image.new("RGBA", (670, 1160), (0, 0, 0, 0))
    ImageDraw.Draw(phone).rounded_rectangle([0, 0, 669, 1159], 54, fill=(18, 22, 24, 255), outline=(90, 110, 112, 255), width=3)
    phone.paste(img, (20, 20), rounded_mask(img.size, 36))
    x = (W - 670) / 2
    y = 600 + 70 * (1 - enter)
    sh = shadow((670, 1160))
    black = Image.new("RGBA", sh.size, (0, 0, 0, 0))
    black.putalpha(sh)
    frame.alpha_composite(black, (int(x - 60), int(y - 40)))
    paste_alpha(frame, phone, x, y, enter)


QR = None


def scene_outro(frame, t, dur, enter):
    global QR
    a = ease(t / 0.6)
    mark = Image.new("RGBA", (120, 120), (0, 0, 0, 0))
    d = ImageDraw.Draw(mark)
    d.rounded_rectangle([0, 0, 119, 119], 28, fill=TEAL + (255,))
    for left, top in [(0.28, 0.42), (0.45, 0.26), (0.62, 0.36)]:
        d.rectangle([120 * left, 120 * top, 120 * left + 11, 120 * 0.74], fill=WHITE + (255,))
    f = font(104)
    word = Image.new("RGBA", (700, 160), (0, 0, 0, 0))
    wd = ImageDraw.Draw(word)
    wd.text((0, 0), "FocusFlow ", font=f, fill=WHITE + (255,))
    wd.text((f.getlength("FocusFlow "), 0), "AI", font=f, fill=GOLD + (255,))
    total = 120 + 30 + f.getlength("FocusFlow AI")
    x0 = (W - total) / 2
    paste_alpha(frame, mark, x0, 470 - 30 * (1 - a), a)
    paste_alpha(frame, word, x0 + 150, 452 - 30 * (1 - a), a)
    tag = "問一句，就回到老師講解的那一段"
    tf = font(52)
    timg = Image.new("RGBA", (W, 90), (0, 0, 0, 0))
    ImageDraw.Draw(timg).text(((W - tf.getlength(tag)) / 2, 0), tag, font=tf, fill=WHITE + (255,))
    paste_alpha(frame, timg, 0, 650, ease((t - 0.25) / 0.5))
    line = Image.new("RGBA", (760, 3), MIST + (90,))
    paste_alpha(frame, line, (W - 760) / 2, 760, ease((t - 0.3) / 0.5))
    chips = [["老師原話引用", "一鍵跳到片段"], ["LINE 也能問", "提問熱點", "複習短片"]]
    cf = font(36, bold=False)
    for row, items in enumerate(chips):
        widths = [cf.getlength(s) + 56 for s in items]
        x = (W - (sum(widths) + 20 * (len(items) - 1))) / 2
        for i, (s, w) in enumerate(zip(items, widths)):
            chip = Image.new("RGBA", (int(w), 70), (0, 0, 0, 0))
            cd = ImageDraw.Draw(chip)
            cd.rounded_rectangle([0, 0, int(w) - 1, 69], 35, fill=(255, 255, 255, 18), outline=(160, 180, 182, 120), width=2)
            cd.text((28, 10), s, font=cf, fill=WHITE + (255,))
            k = ease((t - 0.45 - 0.08 * (row * 2 + i)) / 0.4)
            paste_alpha(frame, chip, x, 810 + row * 96 + 20 * (1 - k), k)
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
    if QR is None:
        q = Image.open(os.path.join(ROOT, "artifacts", "focusflow-qr.png")).convert("RGBA").resize((300, 300), Image.NEAREST)
        QR = Image.new("RGBA", (340, 340), (255, 255, 255, 255))
        QR.paste(q, (20, 20))
        QR.putalpha(rounded_mask((340, 340), 24))
    paste_alpha(frame, QR, (W - 340) / 2, 1250, ease((t - 1.0) / 0.5))


# (start, end, headline lines, first-line size, draw)
SCENES = [
    (0.0, 3.2, [[("一堂課一小時", False)], [("答案藏在", False)], [("第幾分鐘", True), ("？", False)]], 64,
     scene_simple("s1-player", zoom=(1.0, 1.06))),
    (3.2, 6.0, [[("看不懂，", False), ("直接問", True)]], None, scene_typing),
    (6.0, 8.9, [[("每個回答都附", False)], [("老師原話", True)]], None,
     scene_simple("s3-answer", pan=(0, 520), win=1240, cursor=[(0.0, (800, 1200)), (2.3, "citation")], clicks=(2.5,))),
    (8.9, 11.3, [[("點一下，", False), ("跳回那一段", True)]], None,
     scene_simple("s4-jump", zoom=(1.0, 1.06), cursor=[(0.0, (700, 500)), (0.8, (190, 220))], clicks=(0.9,))),
    (11.3, 13.7, [[("LINE 掃一下", False)], [("也能問", True)]], None,
     scene_simple("s5-line", pan=(60, 60), win=1180)),
    (13.7, 16.3, [[("學生卡在哪", False)], [("一眼看出", True)]], None,
     scene_simple("t1-hotspots", cursor=[(0.0, (800, 300)), (1.6, (260, 866))], clicks=(1.8,))),
    (16.3, 18.7, [[("常見問題變", False), ("腳本", True)]], None,
     scene_simple("t2-script", win=1180, cursor=[(0.0, (700, 300)), (1.4, "approve")], clicks=(1.6,))),
    (18.7, 22.7, [[("一鍵生成", False), ("複習短片", True)]], None, scene_short),
    (22.7, 25.5, [[("老師", False), ("審核", True), ("才公開", False)]], None,
     scene_simple("t5-publish", pan=(0, 900), win=1180, swap=[(2.25, "t6-published")], note=(2.25, "已發布給修課學生"), cursor=[(0.0, (700, 1500)), (2.0, "publish")], clicks=(2.1,))),
    (25.5, 28.0, None, None, scene_outro),
]

HEADS = {i: headline_layers(s[2], 96, s[3]) for i, s in enumerate(SCENES) if s[2]}
BADGE = Image.new("RGBA", (W, 60), (0, 0, 0, 0))
_bf = font(26, bold=False)
ImageDraw.Draw(BADGE).text(((W - _bf.getlength("示範環境・模擬資料")) / 2, 10), "示範環境・模擬資料", font=_bf, fill=MIST + (200,))


def render(t):
    frame = BG.copy()
    for i, (start, end, lines, _, draw) in enumerate(SCENES):
        if not (start <= t < end or (i == len(SCENES) - 1 and t >= end)):
            continue
        local, dur = t - start, end - start
        enter = ease(local / 0.45)
        if i == len(SCENES) - 1:
            enter = 1
        exit_k = 1 - ease((local - (dur - 0.2)) / 0.2) if i < len(SCENES) - 1 else 1
        if lines:
            runs, bottom = HEADS[i]
            for n, (img, x, y, li) in enumerate(runs):
                k = ease((local - 0.07 * n) / 0.45)
                paste_alpha(frame, img, x - 50 * (1 - k), y, k * exit_k)
            bar = Image.new("RGBA", (int(120 * ease(local / 0.6)) + 1, 8), GOLD + (255,))
            paste_alpha(frame, bar, 80, bottom + 26, exit_k)
        layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        draw(layer, local, dur, enter)
        if exit_k < 1:
            layer.putalpha(layer.getchannel("A").point(lambda v: int(v * exit_k)))
        frame.alpha_composite(layer)
    frame.alpha_composite(BADGE, (0, H - 80))
    return frame.convert("RGB")


if __name__ == "__main__":
    import sys
    if len(sys.argv) > 1:  # stills for checking: compose.py 1.5 5 ...
        for s in sys.argv[1:]:
            render(float(s)).save(f"still-{s}.png")
        raise SystemExit
    out = "focusflow-promo-vertical.mp4"
    enc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                            "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
    for n in range(int(DUR * FPS)):
        enc.stdin.write(render(n / FPS).tobytes())
    enc.stdin.close()
    enc.wait()
    # Light click sounds at every on-screen click, a chime on the end card.
    clicks = [3.2 + 0.5, 3.2 + 2.45]
    for start, end, _, _, draw in SCENES:
        for c in getattr(draw, "clicks", ()):
            clicks.append(start + c)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "anoisesrc=d=0.05:c=white:a=0.6",
                    "-af", "highpass=f=1500,lowpass=f=6000,afade=t=out:st=0.005:d=0.045,volume=0.5,aformat=sample_rates=48000:channel_layouts=stereo", "click.wav"], check=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=f=880:d=0.9", "-f", "lavfi", "-i", "sine=f=1318.5:d=0.9", "-filter_complex",
                    "[0]volume=0.18,afade=t=out:st=0.05:d=0.85[a];[1]volume=0.12,adelay=110,afade=t=out:st=0.15:d=0.75[b];[a][b]amix=inputs=2:normalize=0,aformat=sample_rates=48000:channel_layouts=stereo", "chime.wav"], check=True)
    inputs, parts = [], []
    for i, c in enumerate(sorted(clicks)):
        inputs += ["-i", "click.wav"]
        parts.append(f"[{i + 1}]adelay={int(c * 1000)}:all=1[c{i}]")
    n = len(clicks)
    inputs += ["-i", "chime.wav"]
    parts.append(f"[{n + 1}]adelay={int(SCENES[-1][0] * 1000 + 900)}:all=1[ch]")
    mix = "".join(f"[c{i}]" for i in range(n)) + "[ch]"
    parts.append(f"{mix}amix=inputs={n + 1}:normalize=0,apad,atrim=0:{DUR}[a]")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", out, *inputs, "-filter_complex", ";".join(parts),
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest", "final.mp4"], check=True)
    os.replace("final.mp4", out)
    print(out)
