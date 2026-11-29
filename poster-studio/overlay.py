"""
Text and logo overlays for Poster Studio, built with Blender's Video Sequencer so it runs
inside Blender with nothing else to install. Produces finished stills (PNG) and videos (MP4).

Layout follows the Creative Dimensions Christmas posters: brand line on top, then at the
bottom an eyebrow, the product name, a short line, a coral price pill, a coral
"Shop now" pill and the Instagram handle, over a soft dark gradient for legibility.
The 9:16 story layout keeps clear of TikTok/Reels buttons and captions.
"""
import glob
import json
import os

import bpy
import numpy as np

import fetch_assets

OVERLAY_DEFAULTS = {
    "enabled": True,
    "product": "",  # catalogue SKU such as "CH012": fills title, price and colours from catalog/*.json
    "brand": "CREATIVE DIMENSIONS",
    "tag": "CHRISTMAS '26",
    "eyebrow": "NEW · CHRISTMAS COLLECTION",
    "title": "",
    "subtitle": "",
    "price": "",
    "cta": "Shop now · link in bio",
    "handle": "@creativedimensions.lb",
    "logo": "../app/icon.png",
    "accent": "#ff8b64",
    "gradient": 0.8,  # darkness of the bottom fade behind the text
}

HERE = os.path.dirname(os.path.abspath(__file__))


def _rgba(h, a=1.0):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)] + [a]


def fill_from_catalogue(ov):
    """Product name, price and colour names from the shop catalogue, unless set by hand."""
    if not ov["product"]:
        return ov
    for path in glob.glob(os.path.join(HERE, "..", "catalog", "*.json")):
        try:
            data = json.load(open(path, encoding="utf-8"))
        except (OSError, ValueError):
            continue
        for p in data.get("products", []) if isinstance(data, dict) else []:
            if p.get("SKU") == ov["product"]:
                ov = dict(ov)
                ov["title"] = ov["title"] or p["Name"]
                ov["price"] = ov["price"] or f"${p['priceUSD']:g}"
                labels = [v.get("label") for v in p.get("variants", []) if v.get("label")]
                if not ov["subtitle"] and len(labels) > 1:
                    ov["subtitle"] = " · ".join(labels)
                return ov
    print("[poster-studio] product", ov["product"], "not found in catalog/*.json")
    return ov


def _layout(fmt):
    """Normalised positions (x, y from bottom-left) per format."""
    if fmt == "story":
        return dict(margin=0.065, right=0.85, top=0.875, eyebrow=0.405, title=0.392, subtitle=0.318,
                    price=0.282, price_x=0.065, price_anchor=("LEFT", "TOP"), cta=0.205, cta_anchor="TOP",
                    handle=None, fade_from=0.55, scale=1.12)
    return dict(margin=0.065, right=0.935, top=0.955, eyebrow=0.265, title=0.255, subtitle=0.158,
                price=0.205, price_x=0.935, price_anchor=("RIGHT", "CENTER"), cta=0.06, cta_anchor="BOTTOM",
                handle=0.06, fade_from=0.47, scale=1.0)


def _gradient_png(w, h, fade_from, strength, out):
    """Bottom (and slight top) dark fade so white text stays readable on any render."""
    y = np.linspace(1, 0, h, dtype=np.float32)[:, None]  # 1 at top row, 0 at bottom
    bottom = np.clip((fade_from - y) / fade_from, 0, 1) ** 1.6 * strength
    top = np.clip((y - 0.9) / 0.1, 0, 1) ** 1.5 * strength * 0.55
    a = np.maximum(bottom, top) * np.ones((1, w), np.float32)
    px = np.zeros((h, w, 4), np.float32)
    px[..., 0:3] = 0.03
    px[..., 3] = a
    img = bpy.data.images.new("overlay gradient", w, h, alpha=True)
    img.pixels.foreach_set(px[::-1].ravel())  # Blender rows start at the bottom
    img.filepath_raw = out
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    return out


def compose(frames, out_path, cfg, fmt, size, cfg_dir, fps=30, audio=""):
    """Put the overlay on one image (still) or a frame sequence (video) and write the result."""
    ov = fill_from_catalogue(dict(OVERLAY_DEFAULTS, **cfg.get("overlay", {})))
    w, h = size
    video = len(frames) > 1 or out_path.lower().endswith(".mp4")
    L = _layout(fmt)
    k = w / 1080 * L["scale"]
    fonts = {n: bpy.data.fonts.load(fetch_assets.local_path("font:Ubuntu-" + n), check_existing=True)
             for n in ("Bold", "Medium", "Regular")}

    sc = bpy.data.scenes.new("Compose")
    r = sc.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100
    r.fps = fps
    sc.view_settings.view_transform = "Standard"  # images are already graded: pass them through
    sc.view_settings.look = "None"
    sc.display_settings.display_device = "sRGB"
    sc.sequencer_colorspace_settings.name = "sRGB"
    sc.frame_start, sc.frame_end = 1, len(frames)
    ed = sc.sequence_editor_create()
    S = ed.strips
    n = len(frames)

    base = S.new_image(name="render", filepath=frames[0], channel=1, frame_start=1, fit_method="FIT")
    for f in frames[1:]:
        base.elements.append(os.path.basename(f))
    base.frame_final_duration = n

    grad = None
    items = []
    ch = [3]
    if ov["enabled"]:
        grad = _gradient_png(w, h, L["fade_from"], ov["gradient"], os.path.splitext(out_path)[0] + "_gradient.png")
        g = S.new_image(name="gradient", filepath=grad, channel=2, frame_start=1, fit_method="FIT")
        g.frame_final_duration = n
        g.blend_type = "ALPHA_OVER"


        def text(name, body, x, y, size, font, color, anchor=("LEFT", "BOTTOM"), box=None, shadow=True, appear=0.0):
            if not body:
                return None
            t = S.new_effect(name=name, type="TEXT", channel=ch[0], frame_start=1, length=n)
            ch[0] += 1
            t.text = body
            t.font = fonts[font]
            t.font_size = size * k
            t.color = color
            t.location = (x, y)
            t.anchor_x, t.anchor_y = anchor
            t.alignment_x = anchor[0] if anchor[0] != "CENTER" else "CENTER"
            t.wrap_width = 0.9
            t.blend_type = "ALPHA_OVER"
            if box:
                t.use_box = True
                t.box_color = box
                t.box_margin = 0.014
                t.box_roundness = 1.0
            if shadow and not box:
                t.use_shadow = True
                t.shadow_color = (0, 0, 0, 0.55)
                t.shadow_blur = 0.35
                t.shadow_offset = 0.04
            items.append((t, appear))
            return t

        acc, ink, white, soft = _rgba(ov["accent"]), _rgba("#0d0d0d"), _rgba("#ffffff"), _rgba("#ebe4db")
        m, right = L["margin"], L["right"]

        # Logo + brand line on top
        logo_w = 0
        lp = ov["logo"] if os.path.isabs(ov["logo"]) else os.path.normpath(os.path.join(HERE, ov["logo"]))
        if ov["logo"] and os.path.isfile(lp):
            logo_px = 62 * k
            lg = S.new_image(name="logo", filepath=lp, channel=ch[0], frame_start=1, fit_method="ORIGINAL")
            ch[0] += 1
            lg.frame_final_duration = n
            lg.blend_type = "ALPHA_OVER"
            src_w = lg.elements[0].orig_width or 256
            sc_ = logo_px / src_w
            lg.transform.scale_x = lg.transform.scale_y = sc_
            lg.transform.offset_x = (m * w + logo_px / 2) - w / 2
            lg.transform.offset_y = (L["top"] * h - logo_px * 0.38) - h / 2
            items.append((lg, 0.15))
            logo_w = (logo_px + 14 * k) / w
        text("brand", ov["brand"], m + logo_w, L["top"], 27, "Bold", acc, ("LEFT", "TOP"), appear=0.15)
        text("tag", ov["tag"], right, L["top"], 25, "Medium", soft, ("RIGHT", "TOP"), appear=0.25)

        # Product block
        title = ov["title"]
        tsize = 86 if len(title) <= 16 else 72 if len(title) <= 22 else 60
        text("eyebrow", ov["eyebrow"], m, L["eyebrow"], 28, "Bold", acc, ("LEFT", "BOTTOM"), appear=0.5)
        text("title", title, m, L["title"], tsize, "Bold", white, ("LEFT", "TOP"), appear=0.7)
        text("subtitle", ov["subtitle"], m, L["subtitle"], 34, "Regular", soft, ("LEFT", "TOP"), appear=0.9)
        if ov["price"]:
            text("price", f" {ov['price']} ", L["price_x"], L["price"], 62, "Bold", ink, L["price_anchor"], box=acc, appear=1.1)
        text("cta", f" {ov['cta']} ", m, L["cta"], 33, "Bold", ink, ("LEFT", L["cta_anchor"]), box=acc, appear=1.35)
        if L["handle"] is not None:
            text("handle", ov["handle"], right, L["handle"], 29, "Medium", white, ("RIGHT", "BOTTOM"), appear=1.5)

    if video:  # staggered fade + slide up
        fade = max(1, int(fps * 0.45))
        for strip, t0 in items:
            f0 = 1 + int(t0 * fps)
            strip.blend_alpha = 0.0
            strip.keyframe_insert("blend_alpha", frame=f0)
            strip.blend_alpha = 1.0
            strip.keyframe_insert("blend_alpha", frame=f0 + fade)
            if strip.type == "TEXT":
                x, y = strip.location
                strip.location = (x, y - 0.018)
                strip.keyframe_insert("location", frame=f0)
                strip.location = (x, y)
                strip.keyframe_insert("location", frame=f0 + fade)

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
            fade_n = int(fps * 0.8)  # fade the music out at the end
            snd.volume = 1.0
            snd.keyframe_insert("volume", frame=n - fade_n)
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
    if grad:
        os.remove(grad)
    bpy.data.scenes.remove(sc)
    return out_path
