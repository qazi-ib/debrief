# Makes the still photos that sit behind every page but the homepage
# (components/Backdrop, DESIGN.md "Backdrops"). The blur and a base darkening
# are baked into the files, so phones never run a live blur filter.
#
# Run from the project folder:  python3 media/make-backdrops.py
# Needs Pillow with WebP and AVIF. Writes public/room/bd/.
#
# Each photo comes out as:
#   <name>-wide-768 / -1280   for laptops and anything wider than 9:10
#   <name>-tall-480 / -720    for phones and tall screens (9:16)
#   <name>-wide-soft / -tall-soft   a tiny, very blurred copy: what the page
#                             shows first, before the photo "comes into focus"

from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/room/bd"
OUT.mkdir(parents=True, exist_ok=True)

# name: (wide source, tall source or None to crop the middle of the wide one)
PHOTOS = {
    "room": ("public/room/wide.png", "public/room/tall.png"),
    "reasoning": ("media/originals/reasoning.png", None),
    "desk": ("media/originals/desk.png", "public/room/desk-tall-1134.webp"),
    "evening": ("media/originals/evening.webp", None),
    "board": ("public/room/walk/d/95.webp", "public/room/walk/m/63.webp"),
}

# Soft, like the homepage's first screen but a touch more, so text on top
# reads: about 0.45% of the picture's width.
BLUR = 0.0045
# Baked darkening. Pages add their own dark layer on top (lighter for short
# pages, heavier for busy ones), so this stays moderate. The blackboard is
# already nearly black, so it is lifted instead, or its chalk marks vanish.
DARKEN = 0.74
TONE = {"board": 1.45}


def cover(im: Image.Image, w: int, h: int) -> Image.Image:
    """Crop the middle to w:h, then resize to w x h."""
    sw, sh = im.size
    if sw / sh > w / h:
        cw = round(sh * w / h)
        im = im.crop(((sw - cw) // 2, 0, (sw - cw) // 2 + cw, sh))
    else:
        ch = round(sw * h / w)
        im = im.crop((0, (sh - ch) // 2, sw, (sh - ch) // 2 + ch))
    return im.resize((w, h), Image.LANCZOS)


def treat(im: Image.Image, tone: float) -> Image.Image:
    im = im.filter(ImageFilter.GaussianBlur(im.width * BLUR))
    return ImageEnhance.Brightness(im).enhance(tone)


def save(im: Image.Image, stem: str, q: int = 70) -> None:
    im.save(OUT / f"{stem}.webp", quality=q, method=6)
    im.save(OUT / f"{stem}.avif", quality=max(q - 22, 30), speed=4)


for name, (wide_src, tall_src) in PHOTOS.items():
    tone = TONE.get(name, DARKEN)
    wide = Image.open(ROOT / wide_src).convert("RGB")
    tall = Image.open(ROOT / tall_src).convert("RGB") if tall_src else wide

    for w in (768, 1280):
        save(treat(cover(wide, w, round(w * 9 / 16)), tone), f"{name}-wide-{w}")
    for w in (480, 720):
        save(treat(cover(tall, w, round(w * 16 / 9)), tone), f"{name}-tall-{w}")

    # The out-of-focus copies: tiny, so the browser's own scaling blurs them
    soft_w = cover(wide, 64, 36).filter(ImageFilter.GaussianBlur(2.2))
    soft_t = cover(tall, 36, 64).filter(ImageFilter.GaussianBlur(2.2))
    for im, stem in ((soft_w, f"{name}-wide-soft"), (soft_t, f"{name}-tall-soft")):
        ImageEnhance.Brightness(im).enhance(tone).save(OUT / f"{stem}.webp", quality=60)

print("done:", sorted(p.name for p in OUT.iterdir()))
