#!/usr/bin/env python3
"""Public homepage gate: approved Europa/Italia image, no globe changes."""
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
html=(ROOT/"index.html").read_text(encoding="utf-8")
css=(ROOT/"assets/signature-globe-europe.css").read_text(encoding="utf-8")
asset=ROOT/"assets/signature-globe-europe-overlay.webp"
assert html.count('href="/assets/signature-globe-europe.css?v=europe-r2"') == 1, "Europe CSS not linked exactly once"
assert html.count('href="/assets/signature-globe-europe-overlay.webp"') == 1, "Europe overlay not preloaded exactly once"
assert asset.is_file() and asset.stat().st_size>50000, "Europe artwork missing or unexpectedly small"
with asset.open("rb") as fp: head=fp.read(12)
assert head[:4]==b"RIFF" and head[8:12]==b"WEBP", "Europe artwork is not WebP"
assert "html:lang(it) .hero .hero-art" in css
assert "signature-hero-approved.webp" in css
assert not any("signature-globe-europe.css" in p.read_text(encoding="utf-8") for p in (ROOT/"en/index.html",ROOT/"fr.html",ROOT/"de.html",ROOT/"es.html",ROOT/"pt.html")), "Overlay leaked to other languages"
print("PASS: approved Europe/Italy image exclusively on Italian homepage")
