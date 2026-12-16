"""Build an AVIF copy of every photo in assets/img/ (photo.jpg -> photo.avif).

Why: the photos are most of the page weight. AVIF is about 60% smaller than the
JPEGs at the same visible quality. index.html offers the AVIF in a <picture>
and keeps the JPEG as the fallback for browsers without AVIF (Safari before 16.4).

Run after adding or changing a photo:
    pip install pillow                     # Pillow 11.2 or later (AVIF support)
    python3 scripts/build-photos.py        # writes missing or outdated .avif files
    python3 scripts/build-photos.py --all  # rebuilds every .avif (after changing QUALITY)
    python3 scripts/build-photos.py --check  # fails if a photo has no .avif

og.jpg is skipped: it is the social preview image, and link previews need JPEG.
"""
import glob, os, sys
from PIL import Image, features

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "assets", "img")
SKIP = {"og.jpg"}
QUALITY = 50  # libavif scale: 50 looks like the JPEGs at about 40% of their size
SPEED = 4     # 0 is slowest and smallest, 10 fastest

photos = sorted(p for p in glob.glob(os.path.join(IMG, "*.jpg")) if os.path.basename(p) not in SKIP)
avif = lambda p: p[:-4] + ".avif"

if "--check" in sys.argv:
    missing = [os.path.basename(p) for p in photos if not os.path.exists(avif(p))]
    if missing:
        sys.exit("No .avif for: " + ", ".join(missing) + ". Run: python3 scripts/build-photos.py")
    print(f"All {len(photos)} photos have an .avif.")
    sys.exit(0)

if not features.check("avif"):
    sys.exit("This Pillow has no AVIF support. Run: pip install --upgrade pillow")

rebuild_all = "--all" in sys.argv
before = after = 0
for src in photos:
    out = avif(src)
    if not rebuild_all and os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(src):
        continue
    with Image.open(src) as im:
        im.save(out, "AVIF", quality=QUALITY, speed=SPEED)
    a, b = os.path.getsize(src), os.path.getsize(out)
    before, after = before + a, after + b
    print(f"{os.path.basename(out):28} {a / 1024:5.0f} KB -> {b / 1024:5.0f} KB")

print(f"Done: {before / 1024:.0f} KB of JPEG -> {after / 1024:.0f} KB of AVIF." if before else "All .avif files are up to date.")
