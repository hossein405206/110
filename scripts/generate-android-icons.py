#!/usr/bin/env python3
"""Generate Android launcher icon assets directly from the repository's official logo SVG."""
from pathlib import Path
import io
import cairosvg
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SVG = ROOT / "images" / "halqeh-yar-logo.svg"
RES = ROOT / "android" / "app" / "src" / "main" / "res"

# Render the existing official logo artwork; do not redraw or alter its design.
rendered = Image.open(io.BytesIO(cairosvg.svg2png(url=str(SVG), output_width=505, output_height=593))).convert("RGBA")

# Adaptive foreground: keep the complete mark comfortably inside Android's circular/rounded masks.
foreground = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
logo = rendered.copy()
logo.thumbnail((250, 293), Image.Resampling.LANCZOS)
foreground.alpha_composite(logo, ((512 - logo.width) // 2, (512 - logo.height) // 2))
(RES / "drawable-nodpi").mkdir(parents=True, exist_ok=True)
foreground.save(RES / "drawable-nodpi" / "launcher_logo_foreground.png", optimize=True)

# Legacy launcher icons: reduced mark size prevents clipping in circular launcher masks.
for density, size in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    folder = RES / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    square = Image.new("RGBA", (size, size), (255, 255, 255, 255))
    logo = rendered.copy()
    logo.thumbnail((int(size * 0.62), int(size * 0.62)), Image.Resampling.LANCZOS)
    square.alpha_composite(logo, ((size - logo.width) // 2, (size - logo.height) // 2))
    square.convert("RGB").save(folder / "ic_launcher.png", optimize=True)

# Remove custom-drawn launcher vectors, replaced by generated PNG assets.
for old in [RES / "mipmap-anydpi" / "ic_launcher.xml", RES / "drawable" / "ic_launcher_foreground.xml"]:
    if old.exists():
        old.unlink()
