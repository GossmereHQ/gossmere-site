#!/usr/bin/env python3
"""Signature V5 regression: globe scope, illustration assets and portfolio."""
from pathlib import Path
from html.parser import HTMLParser
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]
HOMES={"index.html","en/index.html","en.html","fr.html","de.html","es.html","pt.html"}
SERVICES={
"servizi/index.html":"systems","services/index.html":"systems",
"services/fr/index.html":"systems","services/de/index.html":"systems",
"services/es/index.html":"systems","services/pt/index.html":"systems",
"servizi/siti-web/index.html":"web","servizi/automazioni/index.html":"automation",
"servizi/seo/index.html":"search","services/seo/index.html":"search"}
ARTICLES={
"approfondimenti/sito-web-bello-ma-non-funziona/index.html":"web",
"approfondimenti/duckdb-analisi-sql-file/index.html":"data",
"approfondimenti/cyber-supply-chain-security/index.html":"security",
"approfondimenti/sito-indicizzato-senza-visite/index.html":"search"}
errors=[]
class Scan(HTMLParser):
    def __init__(self):
        super().__init__();self.globe=0;self.cards=0;self.images=[];self.heroes=0
    def handle_starttag(self,tag,attrs):
        a=dict(attrs);classes=set(a.get("class","").split())
        if "sig-globe" in classes:self.globe+=1
        if "pf-card" in classes:self.cards+=1
        if "v5-hero" in classes:self.heroes+=1
        if tag=="img":self.images.append(a.get("src",""))

for path in ROOT.rglob("*.html"):
    if set(path.parts)&{".git","node_modules"}:continue
    name=path.relative_to(ROOT).as_posix()
    s=path.read_text(encoding="utf-8")
    d=Scan();d.feed(s)
    if name in HOMES:
        expected=0 if name=="index.html" else 1
        if d.globe!=expected:errors.append(f"{name}: globe {d.globe} expected {expected}")
        if name=="index.html" and 'class="hero-art"' not in s:errors.append("Italian homepage approved visual missing")
    else:
        if d.globe:errors.append(f"{name}: internal globe")
        if "signature-r37.js" in s or "signature-r37.css" in s:
            errors.append(f"{name}: globe dependency on internal page")
    if name in SERVICES:
        if d.heroes!=1:errors.append(f"{name}: thematic hero absent")
        if d.images.count("/assets/visuals/"+SERVICES[name]+".svg")!=1:
            errors.append(f"{name}: service graphic missing")
    if name in ARTICLES and d.images.count("/assets/visuals/"+ARTICLES[name]+".svg")!=1:
        errors.append(f"{name}: article graphic missing")
    if name=="chi-siamo/index.html":
        if "v5-about-text" not in s:errors.append("About does not have full-width content")
        if "v5-identity-art" in s or "v5-brand-halo" in s:
            errors.append("unapproved boxed logo reintroduced on About")
    if name=="servizi/index.html" and "24 concept dimostrativi" in s:errors.append("outdated service portfolio count")
    if name=="portfolio/index.html" and d.cards!=25:errors.append(f"portfolio cards {d.cards} != 25")
    if name=="approfondimenti/index.html":
        for visual in ("web","data","security","search"):
            if d.images.count("/assets/visuals/"+visual+".svg")!=1:
                errors.append(f"editorial card missing {visual}")

for visual in ("systems","web","automation","search","data","security"):
    p=ROOT/"assets/visuals"/(visual+".svg")
    if not p.is_file():errors.append(f"visual absent {visual}");continue
    try:root=ET.parse(p).getroot()
    except ET.ParseError as exc:errors.append(f"invalid SVG {visual}: {exc}");continue
    if not root.tag.endswith("svg"):errors.append(f"not svg {visual}")
    text=p.read_text(encoding="utf-8")
    if "<script" in text or "<foreignObject" in text:errors.append(f"disallowed SVG content {visual}")

if errors:
    for issue in errors:print("FAIL:",issue)
    raise SystemExit(1)
print("PASS: home-only globe, six topic assets, services/articles mapping, 25 concept cards")
