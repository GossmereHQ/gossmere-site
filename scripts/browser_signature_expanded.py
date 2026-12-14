#!/usr/bin/env python3
"""Extended visual smoke: internal pages excluded from the primary 42 browser checks."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from browser_smoke import local_server

ROOT=Path(__file__).resolve().parents[1]
ROUTES=(
 "/servizi/seo/","/servizi/siti-web/","/servizi/automazioni/",
 "/portfolio/","/approfondimenti/","/approfondimenti/sito-web-bello-ma-non-funziona/",
 "/approfondimenti/duckdb-analisi-sql-file/","/approfondimenti/cyber-supply-chain-security/",
 "/approfondimenti/sito-indicizzato-senza-visite/",
)
VIEWPORTS=(("desktop",1366,768),("mobile-small",320,720))
errors=[]
checked=0
with local_server() as base,sync_playwright() as pw:
    browser=pw.chromium.launch(channel="chrome",headless=True)
    for device,width,height in VIEWPORTS:
        context=browser.new_context(viewport={"width":width,"height":height},device_scale_factor=1)
        for route in ROUTES:
            page=context.new_page()
            js_errors=[]
            page.on("pageerror",lambda exception: js_errors.append(str(exception)))
            response=page.goto(base+route,wait_until="networkidle",timeout=30000)
            if not response or response.status!=200:
                errors.append(f"{device} {route}: HTTP {response.status if response else 'unavailable'}")
                page.close()
                continue
            checked+=1
            if page.locator("h1").count()!=1:
                errors.append(f"{device} {route}: expected exactly one H1")
            if page.locator(".sig-globe,[data-signature-r37]").count():
                errors.append(f"{device} {route}: forbidden internal globe")
            overflow=page.evaluate("document.documentElement.scrollWidth-innerWidth")
            if overflow>2:
                errors.append(f"{device} {route}: horizontal overflow {overflow}px")
            if route=="/portfolio/" and page.locator(".pf-card").count()!=25:
                errors.append(f"{device} {route}: portfolio concept count differs from 25")
            if route=="/approfondimenti/" and page.locator(".v5-editorial-thumb").count()!=4:
                errors.append(f"{device} {route}: four editorial illustrations missing")
            if route.startswith("/approfondimenti/") and route!="/approfondimenti/":
                if page.locator(".v5-article-art img").count()!=1:
                    errors.append(f"{device} {route}: article illustration missing")
            for src in page.locator('img[src^="/assets/visuals/"]').evaluate_all(
                "(nodes)=>nodes.map(n=>n.getAttribute('src'))"
            ):
                check=context.request.get(base+src,timeout=10000)
                if check.status!=200:errors.append(f"{device} {route}: visual {src} HTTP {check.status}")
            errors.extend(f"{device} {route}: JS {error}" for error in js_errors)
            if route in ("/portfolio/","/approfondimenti/","/servizi/siti-web/") and device=="desktop":
                folder=ROOT/"qa-screenshots";folder.mkdir(exist_ok=True)
                name=route.strip("/").replace("/","-")
                page.screenshot(path=str(folder/("review-"+name+".png")),full_page=True)
            page.close()
        context.close()
    browser.close()
print(f"Signature extended QA: {checked}/{len(ROUTES)*len(VIEWPORTS)} responsive route checks; {len(errors)} errors")
for error in errors:print("FAIL:",error)
if errors:raise SystemExit(1)
print("PASS: internal visuals, editorial, portfolio, no globe, responsive and JS")
