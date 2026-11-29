"""
Editorial overlay for Poster Studio: typography laid over the render like a printed holiday
catalogue page, built with Blender's Video Sequencer (stills -> PNG, animation -> MP4).

Design
  - One headline, centred in the dark space above the product, in a display serif
    (Cormorant Garamond): an upright first line and an italic second line.
  - A small letter-spaced kicker above it between two short hairlines, and a quiet
    detail line (colours) under it.
  - A footer like a catalogue page: one hairline across, then price (serif italic),
    brand (spaced capitals) and the call to action, on a shared baseline.
  - Cream type, no boxes or pills; only soft edge shading so it reads on any render.
  - Video: type fades up gently in order and the hairlines draw outwards from the centre.
"""
import glob
import json
import os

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
    "ink": "#f3e9da",  # cream type
    "accent": "#ff8b64",  # used sparingly: the kicker hairlines
    "shade": 0.55,  # strength of the soft top/bottom shading behind the type
}

HERE = os.path.dirname(os.path.abspath(__file__))
HAIR = " "


def _rgba(h, a=1.0):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [a]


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
                    side=0.085, side_r=0.83, shade_top=0.30, shade_bottom=0.42)
    if fmt == "square":
        return dict(kicker=0.93, h1=0.91, h1_size=132, h2_size=94, footer_rule=0.098, footer=0.048,
                    side=0.075, side_r=0.925, shade_top=0.34, shade_bottom=0.2)
    return dict(kicker=0.935, h1=0.915, h1_size=150, h2_size=104, footer_rule=0.088, footer=0.042,
                side=0.075, side_r=0.925, shade_top=0.36, shade_bottom=0.18)


def _shade_png(w, h, top, bottom, strength, out):
    """Very soft darkening at the top and bottom edges (like a vignetted print), not a UI gradient."""
    y = np.linspace(1, 0, h, dtype=np.float32)[:, None]  # 1 = top row
    a_top = np.clip((y - (1 - top)) / top, 0, 1) ** 2.2 * strength
    a_bot = np.clip((bottom - y) / bottom, 0, 1) ** 2.2 * strength * 0.85
    a = np.maximum(a_top, a_bot) * np.ones((1, w), np.float32)
    px = np.zeros((h, w, 4), np.float32)
    px[..., 0], px[..., 1], px[..., 2] = 0.035, 0.022, 0.015  # warm black, not grey
    px[..., 3] = a
    img = bpy.data.images.new("overlay shade", w, h, alpha=True)
    img.pixels.foreach_set(px[::-1].ravel())
    img.filepath_raw = out
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    return out


def compose(frames, out_path, cfg, fmt, size, cfg_dir, fps=30, audio=""):
    """Lay the overlay over one image (still) or a frame sequence (video) and write it out."""
    ov = fill_from_catalogue(dict(OVERLAY_DEFAULTS, **cfg.get("overlay", {})))
    w, h = size
    video = len(frames) > 1 or out_path.lower().endswith(".mp4")
    L = _layout(fmt)
    k = w / 1080
    font = {
        "serif": fetch_assets.local_path("gfont:Cormorant Garamond:600"),
        "serif_i": fetch_assets.local_path("gfont:Cormorant Garamond:600i"),
        "sans": fetch_assets.local_path("font:Ubuntu-Medium"),
    }
    font_path = dict(font)
    font = {kk: bpy.data.fonts.load(v, check_existing=True) for kk, v in font.items()}
    blf_id = {}

    sc = bpy.data.scenes.new("Compose")
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.fps = fps
    sc.view_settings.view_transform = "Standard"  # the render is already graded: pass it through
    sc.view_settings.look = "None"
    sc.display_settings.display_device = "sRGB"
    sc.sequencer_colorspace_settings.name = "sRGB"
    n = len(frames)
    sc.frame_start, sc.frame_end = 1, n
    S = sc.sequence_editor_create().strips

    base = S.new_image(name="render", filepath=frames[0], channel=1, frame_start=1, fit_method="FIT")
    for f in frames[1:]:
        base.elements.append(os.path.basename(f))
    base.frame_final_duration = n

    ch = [2]
    anim = []  # (strip, appear_seconds, kind)
    shade = None
    if ov["enabled"]:
        shade = _shade_png(w, h, L["shade_top"], L["shade_bottom"], ov["shade"],
                           os.path.splitext(out_path)[0] + "_shade.png")
        g = S.new_image(name="shade", filepath=shade, channel=ch[0], frame_start=1, fit_method="FIT")
        ch[0] += 1
        g.frame_final_duration = n
        g.blend_type = "ALPHA_OVER"

        ink = _rgba(ov["ink"])
        ink_soft = _rgba(ov["ink"], 0.78)

        def text(body, x, y, size, f, color, ax="CENTER", ay="TOP", appear=0.0, shadow=0.35):
            if not body:
                return None
            t = S.new_effect(name=body[:20], type="TEXT", channel=ch[0], frame_start=1, length=n)
            ch[0] += 1
            t.text, t.font, t.font_size, t.color = body, font[f], size * k, color
            t.location = (x, y)
            t.anchor_x, t.anchor_y = ax, ay
            t.alignment_x = ax
            t.wrap_width = 1.0
            t.blend_type = "ALPHA_OVER"
            if shadow:  # soft contact shadow so the type sits in the photo rather than on top of it
                t.use_shadow = True
                t.shadow_color = (0.02, 0.01, 0.0, shadow)
                t.shadow_blur = 0.8
                t.shadow_offset = 0.02
                t.shadow_angle = 1.4
            anim.append((t, appear, "text"))
            return t

        def rule(x0, x1, y, alpha, appear, color=None):
            """Hairline made from a colour strip scaled down to one or two pixels."""
            c = S.new_effect(name="rule", type="COLOR", channel=ch[0], frame_start=1, length=n)
            ch[0] += 1
            c.color = (color or ink)[:3]
            c.blend_type = "ALPHA_OVER"
            c.blend_alpha = alpha
            c.transform.scale_x = x1 - x0
            c.transform.scale_y = max(1.2 * k, 1) / h
            c.transform.offset_x = ((x0 + x1) / 2 - 0.5) * w
            c.transform.offset_y = (y - 0.5) * h
            anim.append((c, appear, "rule"))
            return c

        def spaced(body, x, y, size, f, color, align="CENTER", tracking=0.22, appear=0.0, shadow=0.25):
            """Letter-spaced capitals: each letter is placed from measured advances (kerning kept)
            plus tracking in ems, the way a layout app does it. Returns the label's width (0-1)."""
            body = body.upper()
            if f not in blf_id:
                blf_id[f] = blf.load(font_path[f])
            fid = blf_id[f]
            px = size * k
            blf.size(fid, px)
            ref = blf.dimensions(fid, "I")[0]
            pos = [blf.dimensions(fid, body[:i] + "I")[0] - ref for i in range(len(body) + 1)]
            track = tracking * px
            total = pos[-1] + track * (len(body) - 1)
            x0 = x * w - {"CENTER": total / 2, "RIGHT": total, "LEFT": 0}[align]
            for i, ch_ in enumerate(body):
                if ch_ == " ":
                    continue
                text(ch_, (x0 + pos[i] + track * i) / w, y, size, f, color, "LEFT", "BOTTOM", appear, shadow)
            return total / w

        # Kicker between two short hairlines
        ky = L["kicker"]
        kw = spaced(ov["kicker"], 0.5, ky, 20, "sans", ink_soft, "CENTER", 0.3, appear=0.2)
        acc = _rgba(ov["accent"], 1.0)
        mid = ky + (20 * k * 0.36) / h  # hairlines sit at the capitals' mid-height
        rule(0.5 - kw / 2 - 0.085, 0.5 - kw / 2 - 0.025, mid, 0.85, 0.2, acc)
        rule(0.5 + kw / 2 + 0.025, 0.5 + kw / 2 + 0.085, mid, 0.85, 0.2, acc)

        # Headline: upright line, then italic line tucked close beneath it
        lines = (list(ov["headline"]) + ["", ""])[:2]
        h1 = L["h1_size"] * (1.0 if len(lines[0]) <= 10 else 0.8)
        h2 = L["h2_size"] * (1.0 if len(lines[1]) <= 16 else 0.82)
        y1 = L["h1"] - 0.03
        text(lines[0], 0.5, y1, h1, "serif", ink, "CENTER", "TOP", appear=0.55)
        y2 = y1 - (h1 * k * 0.9) / h
        text(lines[1], 0.5, y2, h2, "serif_i", ink, "CENTER", "TOP", appear=0.85)
        y3 = y2 - (h2 * k * 1.08) / h
        if ov["detail"]:
            spaced(ov["detail"], 0.5, y3 - 0.03, 17, "sans", ink_soft, "CENTER", 0.28, appear=1.2)

        # Footer: one hairline, then price / brand / call to action on a shared baseline
        rule(L["side"], L["side_r"], L["footer_rule"], 0.45, 1.5)
        fy = L["footer"]
        if ov["price"]:
            text(ov["price"], L["side"], fy - 0.004, 46, "serif_i", ink, "LEFT", "BOTTOM", appear=1.8)
            if ov["price_note"]:
                fid = blf_id.setdefault("serif_i", blf.load(font_path["serif_i"]))
                blf.size(fid, 46 * k)
                pw = blf.dimensions(fid, ov["price"])[0] / w
                spaced(ov["price_note"], L["side"] + pw + 0.016, fy + 0.002, 13, "sans", ink_soft, "LEFT", 0.3, appear=1.85)
        spaced(ov["brand"], (L["side"] + L["side_r"]) / 2, fy + 0.002, 15, "sans", ink_soft, "CENTER", 0.3, appear=1.9)
        spaced(ov["cta"], L["side_r"], fy + 0.002, 15, "sans", ink, "RIGHT", 0.22, appear=2.0)

    if video and anim:  # gentle fade-up for type, hairlines draw outwards from their centre
        dur = max(2, int(fps * 0.9))
        for strip, t0, kind in anim:
            f0 = 1 + int(t0 * fps)
            target = strip.blend_alpha if kind == "rule" else 1.0
            strip.blend_alpha = 0.0
            strip.keyframe_insert("blend_alpha", frame=f0)
            strip.blend_alpha = target
            strip.keyframe_insert("blend_alpha", frame=f0 + dur)
            if kind == "text":
                x, y = strip.location
                strip.location = (x, y - 0.008)
                strip.keyframe_insert("location", frame=f0)
                strip.location = (x, y)
                strip.keyframe_insert("location", frame=f0 + dur)
            else:
                sx = strip.transform.scale_x
                strip.transform.scale_x = 0.0001
                strip.transform.keyframe_insert("scale_x", frame=f0)
                strip.transform.scale_x = sx
                strip.transform.keyframe_insert("scale_x", frame=f0 + int(dur * 1.4))

    if video:
        r.image_settings.media_type = "VIDEO"
        r.image_settings.file_format = "FFMPEG"
        r.ffmpeg.format = "MPEG4"
        r.ffmpeg.codec = "H264"
        r.ffmpeg.constant_rate_factor = "HIGH"
        r.ffmpeg.ffmpeg_preset = "GOOD"
        r.ffmpeg.gopsize = fps
        if audio:
            ap = audio if os.path.isabs(audio) else os.path.join(cfg_dir, audio)
            snd = S.new_sound(name="music", filepath=ap, channel=ch[0], frame_start=1)
            snd.frame_final_duration = n
            fade_n = int(fps * 0.8)
            snd.volume = 1.0
            snd.keyframe_insert("volume", frame=max(1, n - fade_n))
            snd.volume = 0.0
            snd.keyframe_insert("volume", frame=n)
            r.ffmpeg.audio_codec = "AAC"
            r.ffmpeg.audio_bitrate = 192
        else:
            r.ffmpeg.audio_codec = "NONE"
        r.filepath = out_path
        bpy.ops.render.render(animation=True, scene=sc.name)
    else:
        r.image_settings.media_type = "IMAGE"
        r.image_settings.file_format = "PNG"
        r.image_settings.color_mode = "RGB"
        r.image_settings.color_depth = "8"
        sc.frame_set(1)
        r.filepath = out_path
        bpy.ops.render.render(write_still=True, scene=sc.name)
    if shade:
        os.remove(shade)
    bpy.data.scenes.remove(sc)
    return out_path
