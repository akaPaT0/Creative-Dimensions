"""
Editorial overlay and motion graphics for Poster Studio.

Design (like a printed holiday catalogue page, not a web page)
  - One headline, centred in the dark space above the product, in a display serif
    (Cormorant Garamond): an upright first line and an italic second line.
  - A small letter-spaced kicker between two coral hairlines, and a quiet colour line.
  - A catalogue footer: one hairline, then price (serif italic), brand and call to action
    (letter-spaced capitals) on a shared baseline.
  - Cream type, no boxes or pills; only a soft warm shade at the edges for legibility.

Motion (video)
  fade in from black -> kicker tracks in while its hairlines draw out -> headline rises in
  letter by letter -> colour line and footer follow -> the scene dims into an end card with
  the wordmark, tagline and website. All curves ease out.

How it works
  Blender renders every letter once as a transparent sprite (real font rendering with
  kerning and soft shadows, via the Video Sequencer). A small numpy compositor then
  animates the sprites per frame and draws hairlines, shade and dims. The Sequencer is only
  used at the end to encode the finished frames (and music) to MP4. Compositing many
  animated layers inside the Sequencer itself dropped the background on random frames.
"""
import glob
import json
import os
import shutil
import tempfile

import blf
import bpy
import numpy as np

import fetch_assets

OVERLAY_DEFAULTS = {
    "enabled": True,
    "product": "",  # catalogue SKU (e.g. "CH012") fills the headline, price and colours
    "kicker": "Christmas 2026",
    "headline": [],  # two lines, e.g. ["Spiral", "Christmas Trees"]; default splits the product name
    "detail": "",  # e.g. "Green · Red · White"; default lists the product's colours
    "price": "",  # e.g. "$8"
    "price_note": "each",
    "brand": "Creative Dimensions",
    "cta": "Order · link in bio",
    "tagline": "3D printed in Lebanon",  # end card
    "website": "creativedimensionslb.com",  # end card
    "ink": "#f3e9da",  # cream type
    "accent": "#ff8b64",  # used sparingly: hairlines and the wordmark's second word
    "shade": 0.62,  # strength of the soft top/bottom shading behind the type
}

HERE = os.path.dirname(os.path.abspath(__file__))


def _rgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def _ease(x):
    x = min(1.0, max(0.0, x))
    return 1 - (1 - x) ** 3  # ease-out cubic


def fill_from_catalogue(ov):
    ov = dict(ov)
    name = price = colours = None
    if ov["product"]:
        for path in glob.glob(os.path.join(HERE, "..", "catalog", "*.json")):
            try:
                data = json.load(open(path, encoding="utf-8"))
            except (OSError, ValueError):
                continue
            for p in data.get("products", []) if isinstance(data, dict) else []:
                if p.get("SKU") == ov["product"]:
                    name, price = p["Name"], f"${p['priceUSD']:g}"
                    labels = [v.get("label") for v in p.get("variants", []) if v.get("label")]
                    colours = " · ".join(labels) if len(labels) > 1 else None
        if name is None:
            print("[poster-studio] product", ov["product"], "not found in catalog/*.json")
    if not ov["headline"] and name:
        first, _, rest = name.partition(" ")
        ov["headline"] = [first, rest] if rest else [name]
    ov["price"] = ov["price"] or price or ""
    ov["detail"] = ov["detail"] or colours or ""
    return ov


def _layout(fmt):
    """Normalised positions (y measured from the bottom). Story keeps clear of TikTok/Reels UI."""
    if fmt == "story":
        return dict(kicker=0.87, h1=0.85, h1_size=176, h2_size=124, footer_rule=0.255, footer=0.218,
                    side=0.085, side_r=0.83, shade_top=0.30, shade_bottom=0.42, card_y=0.53)
    if fmt == "square":
        return dict(kicker=0.93, h1=0.91, h1_size=132, h2_size=94, footer_rule=0.098, footer=0.048,
                    side=0.075, side_r=0.925, shade_top=0.34, shade_bottom=0.2, card_y=0.52)
    return dict(kicker=0.935, h1=0.915, h1_size=150, h2_size=104, footer_rule=0.088, footer=0.042,
                side=0.075, side_r=0.925, shade_top=0.36, shade_bottom=0.18, card_y=0.52)


# ----------------------------------------------------------------------------- layout -> elements
class Design:
    """Builds the list of animated elements (letters, hairlines, dims) for one format."""

    def __init__(self, ov, fmt, w, h, secs, video):
        self.ov, self.fmt, self.w, self.h = ov, fmt, w, h
        self.k = w / 1080
        self.video = video
        self.L = _layout(fmt)
        self.outro = video and secs >= 5.0
        self.t_out = secs - 2.6 if self.outro else None
        self.font_path = {
            "serif": fetch_assets.local_path("gfont:Cormorant Garamond:600"),
            "serif_i": fetch_assets.local_path("gfont:Cormorant Garamond:600i"),
            "sans": fetch_assets.local_path("font:Ubuntu-Medium"),
            "sans_b": fetch_assets.local_path("font:Ubuntu-Bold"),
        }
        self._blf = {}
        self.letters_ = []  # dicts: char, font, size, color(rgba), x (0-1, left), y (0-1), anchor_y, shadow, timing
        self.rules = []
        self.solids = []

    def measure(self, body, f, px):
        if f not in self._blf:
            self._blf[f] = blf.load(self.font_path[f])
        fid = self._blf[f]
        blf.size(fid, px)
        ref = blf.dimensions(fid, "I")[0]
        return [blf.dimensions(fid, body[:i] + "I")[0] - ref for i in range(len(body) + 1)]

    def line(self, body, x, y, size, f, color, align="CENTER", ay="BOTTOM", tracking=0.0, upper=True,
             t_in=0.0, motion="rise", stagger=0.035, dur=0.6, t_out=None, shadow=0.3, card=False):
        body = body.upper() if upper else body
        px = size * self.k
        pos = self.measure(body, f, px)
        tr = tracking * px
        total = pos[-1] + tr * max(0, len(body) - 1)
        x0 = x * self.w - {"CENTER": total / 2, "RIGHT": total, "LEFT": 0}[align]
        cx = x0 + total / 2
        idx = [i for i, c in enumerate(body) if c != " "]
        for j, i in enumerate(idx):
            lx = x0 + pos[i] + tr * i
            self.letters_.append(dict(
                char=body[i], font=f, size=px, color=color, x=lx / self.w, y=y, ay=ay, shadow=shadow,
                t_in=t_in + (j * stagger if motion != "track" else 0), dur=dur, motion=motion,
                track_dx=(cx + (lx - cx) * 1.9) - lx, rise=0.028 * (size / 100) * self.h,
                t_out=None if t_out is None else t_out + (len(idx) - j) * 0.012, card=card))
        return total / self.w

    def rule(self, x0, x1, y, alpha, color, t_in=0.0, dur=0.9, origin="center", t_out=None):
        self.rules.append(dict(x0=x0, x1=x1, y=y, alpha=alpha, color=color, t_in=t_in, dur=dur,
                               origin=origin, t_out=t_out, thick=max(1.8 * self.k, 1.5)))

    def build(self):
        ov, L, k, h = self.ov, self.L, self.k, self.h
        ink, soft, acc = _rgb(ov["ink"]) + [1.0], _rgb(ov["ink"]) + [0.78], _rgb(ov["accent"]) + [1.0]
        to = self.t_out

        ky = L["kicker"]
        kw = self.line(ov["kicker"], 0.5, ky, 20, "sans", soft, tracking=0.3, t_in=0.4, motion="track",
                       dur=0.7, t_out=to, shadow=0.25)
        mid = ky + (20 * k * 0.36) / h
        self.rule(0.5 - kw / 2 - 0.085, 0.5 - kw / 2 - 0.025, mid, 1.0, acc, 0.6, 0.8, t_out=to)
        self.rule(0.5 + kw / 2 + 0.025, 0.5 + kw / 2 + 0.085, mid, 1.0, acc, 0.6, 0.8, t_out=to)

        lines = (list(ov["headline"]) + ["", ""])[:2]
        h1 = L["h1_size"] * (1.0 if len(lines[0]) <= 10 else 0.8)
        h2 = L["h2_size"] * (1.0 if len(lines[1]) <= 16 else 0.82)
        y1 = L["h1"] - 0.03
        if lines[0]:
            self.line(lines[0], 0.5, y1, h1, "serif", ink, ay="TOP", upper=False, t_in=0.8, stagger=0.05,
                      dur=0.75, t_out=to, shadow=0.35)
        y2 = y1 - (h1 * k * 0.9) / h
        if lines[1]:
            self.line(lines[1], 0.5, y2, h2, "serif_i", ink, ay="TOP", upper=False, t_in=1.2, stagger=0.035,
                      dur=0.75, t_out=to, shadow=0.35)
        y3 = y2 - (h2 * k * 1.08) / h
        if ov["detail"]:
            self.line(ov["detail"], 0.5, y3 - 0.03, 17, "sans", soft, ay="TOP", tracking=0.28, t_in=1.9,
                      motion="fade", stagger=0.02, dur=0.35, t_out=to, shadow=0.25)

        self.rule(L["side"], L["side_r"], L["footer_rule"], 0.45, ink, 2.3, 1.1, origin="left", t_out=to)
        fy = L["footer"]
        if ov["price"]:
            pw = self.line(ov["price"], L["side"], fy - 0.004, 46, "serif_i", ink, "LEFT", upper=False, t_in=2.6,
                           stagger=0.06, dur=0.6, t_out=to, shadow=0.35)
            if ov["price_note"]:
                self.line(ov["price_note"], L["side"] + pw + 0.016, fy + 0.002, 13, "sans", soft, "LEFT",
                          tracking=0.3, t_in=2.8, motion="fade", stagger=0.03, dur=0.3, t_out=to, shadow=0.2)
        self.line(ov["brand"], (L["side"] + L["side_r"]) / 2, fy + 0.002, 15, "sans", soft, tracking=0.3,
                  t_in=2.75, motion="fade", stagger=0.015, dur=0.35, t_out=to, shadow=0.2)
        self.line(ov["cta"], L["side_r"], fy + 0.002, 15, "sans", ink, "RIGHT", tracking=0.22, t_in=2.9,
                  motion="fade", stagger=0.015, dur=0.35, t_out=to, shadow=0.2)

        if self.outro:  # end card
            t0 = to + 0.55
            self.solids.append(dict(color=(0.03, 0.02, 0.015), keys=[(to, 0.0), (to + 0.8, 0.74)]))
            cy = L["card_y"]
            first, _, second = ov["brand"].upper().partition(" ")
            sw = 64 if self.fmt != "story" else 70
            whole = first + " " + second
            pos = self.measure(whole, "sans_b", sw * k)
            tw = (pos[-1] + 0.12 * sw * k * (len(whole) - 1)) / self.w
            left = 0.5 - tw / 2
            w1 = self.line(first, left, cy, sw, "sans_b", ink, "LEFT", tracking=0.12, t_in=t0, stagger=0.04,
                           dur=0.6, shadow=0.3, card=True)
            gap = (pos[len(first) + 1] - pos[len(first)]) / self.w + 0.12 * sw * k / self.w
            self.line(second, left + w1 + gap, cy, sw, "sans_b", acc, "LEFT", tracking=0.12, t_in=t0 + 0.25,
                      stagger=0.04, dur=0.6, shadow=0.3, card=True)
            self.rule(0.44, 0.56, cy - 0.022, 0.9, acc, t0 + 0.6, 0.6)
            self.line(ov["tagline"], 0.5, cy - 0.06, 16, "sans", soft, tracking=0.3, t_in=t0 + 0.8, motion="fade",
                      stagger=0.015, dur=0.3, shadow=0.2, card=True)
            self.line(ov["website"], 0.5, cy - 0.11, 34, "serif_i", ink, upper=False, t_in=t0 + 1.0,
                      motion="fade", stagger=0.012, dur=0.3, shadow=0.3, card=True)
        if self.video:
            self.solids.append(dict(color=(0, 0, 0), keys=[(0.0, 1.0), (0.7, 0.0)], top=True))
        return self


# ----------------------------------------------------------------------------- sprites
def _load_rgba(path, w, h):
    im = bpy.data.images.load(path, check_existing=False)
    im.colorspace_settings.name = "Non-Color"
    buf = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(buf)
    bpy.data.images.remove(im)
    return buf.reshape(h, w, 4)[::-1].copy()  # top row first


def _save_rgb(px, path):
    h, w = px.shape[:2]
    out = np.ones((h, w, 4), np.float32)
    out[..., :3] = px[::-1]
    img = bpy.data.images.new("out", w, h, alpha=False, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(out.ravel())
    img.filepath_raw = path
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def _sequencer_scene(w, h, fps, n):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.fps = fps
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.display_settings.display_device = "sRGB"
    sc.sequencer_colorspace_settings.name = "sRGB"
    sc.frame_start, sc.frame_end = 1, n
    ed = sc.sequence_editor_create()
    return sc, ed.strips


def render_sprites(design, tmp, _retry=True):
    """One Sequencer frame per letter (frame j shows only letter j), rendered as transparent PNGs,
    then cropped to their ink. Returns [(rgba crop, left px, top px)] in the order of design.letters_."""
    w, h = design.w, design.h
    L = design.letters_
    if not L:
        return []
    sc, S = _sequencer_scene(w, h, 30, len(L))
    fonts = {}
    for j, d in enumerate(L, start=1):
        if d["font"] not in fonts:
            fonts[d["font"]] = bpy.data.fonts.load(design.font_path[d["font"]], check_existing=True)
        t = S.new_effect(name=f"l{j}", type="TEXT", channel=2, frame_start=j, length=1)
        t.text, t.font, t.font_size = d["char"], fonts[d["font"]], d["size"]
        t.color = d["color"][:3] + [1.0]
        t.location = (d["x"], d["y"])
        t.anchor_x, t.anchor_y = "LEFT", d["ay"]
        t.alignment_x = "LEFT"
        t.wrap_width = 1.0
        if d["shadow"]:
            t.use_shadow = True
            t.shadow_color = (0.02, 0.01, 0.0, d["shadow"])
            t.shadow_blur = 0.8
            t.shadow_offset = 0.02
            t.shadow_angle = 1.4
    r = sc.render
    r.image_settings.media_type = "IMAGE"
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    r.image_settings.color_depth = "8"
    r.filepath = os.path.join(tmp, "sprite_")
    bpy.ops.render.render(animation=True)
    sprites = []
    for j, d in enumerate(L, start=1):
        px = _load_rgba(os.path.join(tmp, f"sprite_{j:04d}.png"), w, h)
        a = px[..., 3]
        ys, xs = np.nonzero(a > 0.002)
        if len(xs) == 0:
            sprites.append(None)
            continue
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        crop = px[y0:y1, x0:x1].copy()
        crop[..., 3] *= d["color"][3]  # soft letters (e.g. 78% cream) keep their opacity
        sprites.append((crop, int(x0), int(y0)))
    missing = [j for j, sp in enumerate(sprites) if sp is None]
    if missing and _retry:  # never ship a frame with a letter missing: render those again on their own
        print("[poster-studio] re-rendering", len(missing), "letter sprites")
        for j in missing:
            one = type("D", (), {})()
            one.w, one.h, one.font_path, one.letters_ = w, h, design.font_path, [L[j]]
            sub = tempfile.mkdtemp(dir=tmp)
            sprites[j] = render_sprites(one, sub, _retry=False)[0]
    return sprites


# ----------------------------------------------------------------------------- compositor
def _over(dst, src, x, y, opacity):
    """Alpha-composite src (straight RGBA) onto dst (RGB) at top-left (x, y), clipped to the frame."""
    H, W = dst.shape[:2]
    h, w = src.shape[:2]
    if x >= W or y >= H or x + w <= 0 or y + h <= 0 or opacity <= 0:
        return
    sx0, sy0 = max(0, -x), max(0, -y)
    dx0, dy0 = max(0, x), max(0, y)
    cw, ch = min(w - sx0, W - dx0), min(h - sy0, H - dy0)
    s = src[sy0:sy0 + ch, sx0:sx0 + cw]
    a = s[..., 3:4] * opacity
    d = dst[dy0:dy0 + ch, dx0:dx0 + cw]
    d *= 1 - a
    d += s[..., :3] * a


def _letter_state(d, t, still):
    """opacity, dx, dy (pixels) of a letter at time t."""
    if still:
        return (0.0, 0, 0) if d["card"] else (1.0, 0, 0)
    p = (t - d["t_in"]) / d["dur"]
    op = _ease(p)
    dx = dy = 0
    if d["motion"] == "rise":
        dy = round(d["rise"] * (1 - _ease(p)))
    elif d["motion"] == "track":
        dx = round(d["track_dx"] * (1 - _ease((t - d["t_in"]) / (d["dur"] * 1.6))))
    if d["t_out"] is not None:
        op *= 1 - min(1.0, max(0.0, (t - d["t_out"]) / 0.4))
    return op, dx, dy


def _draw_rule(frame, r, t, still, W, H):
    p = 1.0 if still else _ease((t - r["t_in"]) / r["dur"])
    op = r["alpha"] if still else r["alpha"] * min(1.0, max(0.0, (t - r["t_in"]) / 0.2))
    if r["t_out"] is not None and not still:
        op *= 1 - min(1.0, max(0.0, (t - r["t_out"]) / 0.4))
    if still and r["t_in"] > 3.5:  # end-card hairline
        return
    if p <= 0 or op <= 0:
        return
    x0, x1 = r["x0"] * W, r["x1"] * W
    if r["origin"] == "left":
        x1 = x0 + (x1 - x0) * p
    else:
        c, half = (x0 + x1) / 2, (x1 - x0) / 2 * p
        x0, x1 = c - half, c + half
    yc = (1 - r["y"]) * H
    th = r["thick"]
    ya, yb = yc - th / 2, yc + th / 2
    for row in range(int(np.floor(ya)), int(np.ceil(yb))):  # anti-aliased edges
        if 0 <= row < H:
            cover = max(0.0, min(yb, row + 1) - max(ya, row))
            a = op * cover
            xa, xb = max(0, int(np.floor(x0))), min(W, int(np.ceil(x1)))
            if xb > xa:
                seg = frame[row, xa:xb]
                seg *= 1 - a
                seg += np.array(r["color"][:3], np.float32) * a


def _solid_alpha(s, t):
    keys = s["keys"]
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, a0), (t1, a1) in zip(keys, keys[1:]):
        if t <= t1:
            return a0 + (a1 - a0) * _ease((t - t0) / (t1 - t0))
    return keys[-1][1]


def compose(frames, out_path, cfg, fmt, size, cfg_dir, fps=30, audio=""):
    """Overlay one image (still) or a frame sequence (video) and write PNG or MP4."""
    ov = fill_from_catalogue(dict(OVERLAY_DEFAULTS, **cfg.get("overlay", {})))
    w, h = size
    n = len(frames)
    video = n > 1 or out_path.lower().endswith(".mp4")
    still = not video
    design = Design(ov, fmt, w, h, n / fps, video)
    if ov["enabled"]:
        design.build()
    elif video:
        design.solids.append(dict(color=(0, 0, 0), keys=[(0.0, 1.0), (0.7, 0.0)], top=True))
    tmp = tempfile.mkdtemp(prefix="overlay_", dir=os.path.dirname(os.path.abspath(out_path)))
    try:
        sprites = render_sprites(design, tmp) if ov["enabled"] else []
        L = design.L
        yy = np.linspace(0, 1, h, dtype=np.float32)[:, None, None]  # 0 = top row
        shade = (np.maximum(np.clip((L["shade_top"] - yy) / L["shade_top"], 0, 1) ** 2.2,
                            np.clip((yy - (1 - L["shade_bottom"])) / L["shade_bottom"], 0, 1) ** 2.2 * 0.85)
                 * ov["shade"]) if ov["enabled"] else None
        warm = np.array([0.035, 0.022, 0.015], np.float32)
        outs = []
        for i, f in enumerate(frames):
            t = i / fps
            px = _load_rgba(f, w, h)[..., :3].copy()
            if shade is not None:
                fade = 1.0
                if design.t_out is not None:
                    fade = 1 - _ease((t - design.t_out) / 0.7)
                px = px * (1 - shade * fade) + warm * (shade * fade)
            for s in [s for s in design.solids if not s.get("top")]:
                a = _solid_alpha(s, t)
                px = px * (1 - a) + np.array(s["color"], np.float32) * a
            for r in design.rules:
                _draw_rule(px, r, t, still, w, h)
            for d, sp in zip(design.letters_, sprites):
                if sp is None:
                    continue
                op, dx, dy = _letter_state(d, t, still)
                _over(px, sp[0], sp[1] + dx, sp[2] + dy, op)
            for s in [s for s in design.solids if s.get("top")]:
                a = _solid_alpha(s, t)
                px = px * (1 - a) + np.array(s["color"], np.float32) * a
            np.clip(px, 0, 1, out=px)
            if still:
                _save_rgb(px, out_path)
            else:
                p = os.path.join(tmp, f"final_{i + 1:04d}.png")
                _save_rgb(px, p)
                outs.append(p)
        if video:
            _encode(outs, out_path, w, h, fps, audio, cfg_dir)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return out_path


def _encode(frames, out_path, w, h, fps, audio, cfg_dir):
    """Plain image sequence (+ music) -> H.264 MP4. No animated layers in the Sequencer."""
    n = len(frames)
    sc, S = _sequencer_scene(w, h, fps, n)
    base = S.new_image(name="frames", filepath=frames[0], channel=1, frame_start=1, fit_method="FIT")
    for f in frames[1:]:
        base.elements.append(os.path.basename(f))
    base.frame_final_duration = n
    r = sc.render
    r.image_settings.media_type = "VIDEO"
    r.image_settings.file_format = "FFMPEG"
    r.ffmpeg.format = "MPEG4"
    r.ffmpeg.codec = "H264"
    r.ffmpeg.constant_rate_factor = "HIGH"
    r.ffmpeg.ffmpeg_preset = "GOOD"
    r.ffmpeg.gopsize = fps
    if audio:
        ap = audio if os.path.isabs(audio) else os.path.join(cfg_dir, audio)
        snd = S.new_sound(name="music", filepath=ap, channel=2, frame_start=1)
        snd.frame_final_duration = n
        snd.volume = 1.0
        snd.keyframe_insert("volume", frame=max(1, n - int(fps * 0.8)))
        snd.volume = 0.0
        snd.keyframe_insert("volume", frame=n)
        r.ffmpeg.audio_codec = "AAC"
        r.ffmpeg.audio_bitrate = 192
    else:
        r.ffmpeg.audio_codec = "NONE"
    r.filepath = out_path
    bpy.ops.render.render(animation=True)
