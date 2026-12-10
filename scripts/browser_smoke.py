#!/usr/bin/env python3
"""Browser smoke test of the local static site. No outbound emails or live deployment."""
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ROUTES = ["/", "/en/", "/fr.html", "/de.html", "/es.html", "/pt.html",
          "/servizi/", "/services/", "/services/fr/", "/services/de/",
          "/services/es/", "/services/pt/", "/chi-siamo/", "/services/seo/"]
VIEWPORTS = [("desktop", {"width": 1366, "height": 768}),
             ("mobile", {"width": 390, "height": 844}),
             ("mobile-small", {"width": 320, "height": 720})]

@contextmanager
def local_server():
    import functools
    handler = functools.partial(SimpleHTTPRequestHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield "http://127.0.0.1:" + str(server.server_port)
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)

def run():
    problems = []
    pages_tested = 0
    with local_server() as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", headless=True)
        for device, viewport in VIEWPORTS:
            context = browser.new_context(viewport=viewport, device_scale_factor=1)
            for route in ROUTES:
                page = context.new_page()
                js_errors = []
                page.on("pageerror", lambda exc: js_errors.append(str(exc)))
                response = page.goto(base + route, wait_until="networkidle", timeout=25000)
                if not response or response.status != 200:
                    problems.append(f"{device} {route}: HTTP {response.status if response else 'no response'}")
                else:
                    pages_tested += 1
                    if route in ("/", "/servizi/", "/chi-siamo/"):
                        shot_dir = ROOT / "qa-screenshots"
                        shot_dir.mkdir(exist_ok=True)
                        page.screenshot(path=str(shot_dir / (device + ("-home" if route == "/" else "-services" if route == "/servizi/" else "-identity") + ".png")), full_page=True)
                    if device.startswith("mobile") and route != "/":
                        font_px = page.locator(".site-header.single-header .brand-lockup span").evaluate(
                            "(el) => parseFloat(getComputedStyle(el).fontSize)")
                        minimum = 16.0 if device == "mobile-small" else 18.5
                        if font_px < minimum:
                            problems.append(f"{device} {route}: wordmark font only {font_px:.2f}px")
                    header = page.locator(".site-header.single-header")
                    if header.count():
                        rect = header.bounding_box()
                        if rect and rect["height"] > (76 if device.startswith("mobile") else 92):
                            problems.append(f"{device} {route}: header enlarged to {rect['height']:.0f}px")
                    if route in ("/servizi/", "/services/", "/services/fr/", "/services/de/", "/services/es/", "/services/pt/"):
                        headline = page.locator("h1").inner_text().lower()
                        if "websites, seo" in headline or headline.startswith("siti web"):
                            problems.append(f"{device} {route}: generic web-design-first heading")
                        if not page.locator("#offer .sv-card").first.inner_text().lower().find("web") == -1:
                            problems.append(f"{device} {route}: web card still leads services")
                    if page.locator("h1").count() != 1:
                        problems.append(f"{device} {route}: expected exactly one H1")
                    overflow = page.evaluate("document.documentElement.scrollWidth - window.innerWidth")
                    if overflow > 2:
                        problems.append(f"{device} {route}: horizontal overflow {overflow}px")
                        offenders = page.evaluate("""() => [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 2).slice(0, 5).map(el => el.tagName + '.' + el.className + ':' + el.textContent.trim().slice(0, 40))""")
                        print(f"OVERFLOW DETAIL {device} {route}: {offenders}")
                    if not page.locator(".brand-lockup, .topbar .brand").count():
                        problems.append(f"{device} {route}: missing brand")
                    if route in ("/", "/en/", "/fr.html", "/de.html", "/es.html", "/pt.html"):
                        if not page.locator(".hero-feature, .hero-art").count():
                            problems.append(f"{device} {route}: hero showcase missing")
                        if not page.locator(".language-select, #language").count():
                            problems.append(f"{device} {route}: missing language selector")
                    elif route == "/chi-siamo/":
                        if not page.locator(".identity-page").count():
                            problems.append(f"{device} {route}: identity page wrapper missing")
                        if not page.locator("#attivita").count() or not page.locator("#riferimenti").count():
                            problems.append(f"{device} {route}: identity sections missing")
                        if page.locator('a[href="https://www.linkedin.com/company/gossmere/"]').count() != 1:
                            problems.append(f"{device} {route}: company LinkedIn reference missing or duplicated")
                        if not page.locator('a[href="/servizi/#contact"]').count():
                            problems.append(f"{device} {route}: missing contact route")
                        if not page.locator('link[rel="canonical"][href="https://gossmere.com/chi-siamo/"]').count():
                            problems.append(f"{device} {route}: incorrect identity canonical")
                    elif route == "/services/seo/":
                        if not page.locator("#audit").count() or not page.locator("h1").count():
                            problems.append(f"{device} {route}: SEO landing structure missing")
                        if not page.locator('link[rel="canonical"][href="https://gossmere.com/services/seo/"]').count():
                            problems.append(f"{device} {route}: SEO landing canonical missing")
                        if not page.locator('a[href="/services/#contact"]').count():
                            problems.append(f"{device} {route}: SEO conversion path missing")
                    else:
                        if not page.locator(".sv-creative").count():
                            problems.append(f"{device} {route}: creative services missing")
                        if not page.locator("#sv-form").count() or not page.locator("#sv-status").count():
                            problems.append(f"{device} {route}: form or status missing")
                    if route == "/":
                        try:
                            globe = page.locator(".hero-globe")
                            assert globe.count() == 1
                            page.wait_for_function("document.querySelector('.hero-globe').dataset.plate === 'clean'", timeout=10000)
                            assert globe.locator("canvas").count() == 1
                            assert globe.is_visible()
                            assert page.locator(".hero-art").evaluate("(e) => getComputedStyle(e).backgroundImage.includes('signature-hero-clean.webp')")
                            a = float(globe.get_attribute("data-angle"))
                            page.wait_for_timeout(250)
                            b = float(globe.get_attribute("data-angle"))
                            assert 0 < (b-a) % (2*3.141592653589793) < 0.1
                            # Advance the actual browser animation clock across the wrap.
                            page.clock.install()
                            page.clock.run_for(100)
                            phase = float(globe.get_attribute("data-angle"))
                            milliseconds = int(((2*3.141592653589793-phase)/0.000035)) + 150
                            page.clock.run_for(milliseconds)
                            previous = float(globe.get_attribute("data-angle"))
                            wrapped = previous
                            # Observe actual phase crossing with bounded simulated time.
                            crossed = previous < 0.1
                            for _ in range(40):
                                if crossed:
                                    break
                                page.clock.run_for(100)
                                wrapped = float(globe.get_attribute("data-angle"))
                                assert 0 <= wrapped < 2*3.141592653589793
                                delta = (wrapped-previous) % (2*3.141592653589793)
                                assert 0 <= delta <= 0.0045, f"phase discontinuity {delta}"
                                crossed = wrapped < previous
                                previous = wrapped
                            assert crossed and 0 <= wrapped < 0.1, f"360 wrap phase {wrapped}"
                            assert globe.is_visible()
                            rect = globe.bounding_box()
                            assert rect and abs(rect["width"]-rect["height"]) < 1
                            assert rect["width"] > 50
                            page.screenshot(path=str(ROOT / "qa-screenshots" / (device + "-globe-active.png")))
                        except Exception as exc:
                            problems.append(f"{device} globe: {exc}")
                    for e in js_errors:
                        problems.append(f"{device} {route}: JS: {e}")
                page.close()
            context.close()
        # Contact must remain accessible when JavaScript is disabled:
        # the JS-controlled form is hidden but a direct email link remains visible.
        no_js_context = browser.new_context(
            viewport={"width": 390, "height": 844},
            java_script_enabled=False
        )
        for route in ("/servizi/", "/services/", "/services/fr/",
                      "/services/de/", "/services/es/", "/services/pt/"):
            page = no_js_context.new_page()
            response = page.goto(base + route, wait_until="domcontentloaded")
            if not response or response.status != 200:
                problems.append(f"No-JS contact {route}: HTTP failure")
            else:
                email = page.locator(
                    '.sv-contact > p.sv-intro a[href="mailto:info@gossmere.com"]'
                )
                if email.count() != 1 or not email.is_visible():
                    problems.append(f"No-JS contact {route}: visible direct email missing")
                if page.locator("#sv-form").is_visible():
                    problems.append(f"No-JS contact {route}: unusable form still shown")
            page.close()
        no_js_context.close()
        # Run the contact journey without letting an email client launch or sending a message.
        context = browser.new_context(viewport={"width": 1366, "height": 768})
        page = context.new_page()
        page.goto(base + "/servizi/", wait_until="networkidle")
        page.locator("#sv-name").fill("QA locale")
        page.locator("#sv-email").fill("qa@example.org")
        page.locator("#sv-message").fill("Richiesta di prova non inviata: controllo browser locale.")
        page.locator("#sv-form button[type=submit]").click(timeout=10000)
        try:
            page.wait_for_function("document.querySelector('#sv-status').textContent.trim().length > 0", timeout=3000)
        except Exception:
            problems.append("Italian contact form did not show honest mailto message")
        # Service landing CTA links must preselect the matching service, with a safe fallback.
        for route, expected_index in (
            ("/servizi/seo/", 2),
            ("/servizi/siti-web/", 0),
            ("/servizi/automazioni/", 3),
        ):
            page.goto(base + route, wait_until="networkidle")
            target = page.locator('a.sv-cta.primary[href*="?service="]').first.get_attribute("href")
            if not target:
                problems.append(f"{route}: no service-specific CTA link")
                continue
            page.goto(base + target, wait_until="networkidle")
            selected = page.locator("#sv-service").evaluate("(el) => el.selectedIndex")
            if selected != expected_index:
                problems.append(f"{route}: contact service index {selected}, expected {expected_index}")
        page.goto(base + "/servizi/?service=unknown#contact", wait_until="networkidle")
        if page.locator("#sv-service").evaluate("(el) => el.selectedIndex") != 0:
            problems.append("Unknown contact service parameter changes default option")
        page.close()
        context.close()
        browser.close()
    print(f"Browser QA: {pages_tested}/{len(ROUTES) * len(VIEWPORTS)} responsive page loads checked; {len(problems)} errors")
    for problem in problems:
        print("FAIL:", problem)
    if problems:
        raise SystemExit(1)
    print("PASS: desktop/mobile smoke and local email-draft UI (NOT actual email delivery)")

if __name__ == "__main__":
    run()
