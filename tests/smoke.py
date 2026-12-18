"""Run with python tests/smoke.py after installing Playwright and Chromium."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

extension = Path(__file__).resolve().parents[1] / "extension"
fixture = """
<h1 id="prompt">Name a type of bird</h1>
<div class="pf-seat me"><div class="pf-say"></div></div>
<div class="pf-seat"><div class="pf-say ok">Kea</div></div>
<input aria-label="Your answer">
"""
with sync_playwright() as pw, TemporaryDirectory() as profile:
    shell = os.getenv("HEADLESS_SHELL")
    if shell:
        browser = pw.chromium.launch(executable_path=shell, args=["--single-process"])
        ctx = browser.new_context()
        ctx.add_init_script(path=Path(__file__).with_name("harness.js"))
        settings = ctx.new_page()
        settings.route("https://krillion.io/**", lambda r: r.fulfill(
            content_type="text/html", body=(extension / "popup.html").read_text().split("<script")[0]))
        settings.goto("https://krillion.io/settings")
        settings.add_script_tag(path=extension / "popup.js")
    else:
        ctx = pw.chromium.launch_persistent_context(
            profile, channel="chromium", executable_path=os.getenv("CHROMIUM"),
            ignore_default_args=["--disable-extensions"], args=[f"--disable-extensions-except={extension}", f"--load-extension={extension}", "--no-sandbox"])
        worker = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
        settings = ctx.new_page()
        settings.goto(worker.url.replace("background.js", "popup.html"))
    settings.select_option("#model", "gpt-6.2-sol")
    settings.fill("#apiKey", "sk-test-only")
    settings.click("form button")
    settings.get_by_text("Settings saved").wait_for()
    page = ctx.new_page()
    page.set_default_timeout(4000)
    page.on("pageerror", lambda error: print(error))
    page.route("https://krillion.io/**", lambda route: route.fulfill(content_type="text/html", body=fixture))
    page.goto("https://krillion.io/party/DEMO")
    if shell:
        worker = page
        page.add_script_tag(path=extension / "background.js")
        page.add_script_tag(path=extension / "content.js")
    worker.evaluate("""() => {
      self.requests = [];
      self.fetch = async (url, options) => {
        requests.push(JSON.parse(options.body));
        const names = ['Kea','Kiwi','Ibis','Tern','Skua','Rail','Rook','Wren','Dove','Lark','Owl'];
        if (requests.length === 2) names.push('Finch');
        const lines = names.map(n => n+'|U|Bird species').join('\\n');
        return new Response('data: '+JSON.stringify({type:'response.output_text.delta',delta:lines}));
      };
    }""")
    page.locator("#pickPromptBtn").click()
    page.locator("#prompt").click()
    page.locator("#moreBtn:enabled").wait_for()
    assert worker.evaluate("requests[0].model") == "gpt-6.2-sol"
    assert worker.evaluate("requests[0].reasoning.effort") == "low"
    rows = page.locator(".item")
    assert rows.count() == 11
    for height in (720, 900):
        page.set_viewport_size({"width":1280, "height":height})
        page.wait_for_timeout(100)
        assert page.locator("#results").evaluate("e => e.scrollHeight <= e.clientHeight + 1")
    def bubble(mode, text):
        page.locator(".me .pf-say").evaluate("""(e, pair) => {
            e.className = 'pf-say '+pair[0]; e.textContent = pair[1];
        }""", [mode, text])
    bubble("caret", "Kea")
    bubble("bad", "Kea")
    assert rows.count() == 11
    page.get_by_label("Your answer").fill("Kea")
    bubble("ok", "kiwi")
    page.locator('[data-answer="Kiwi"]').wait_for(state="detached")
    assert rows.count() == 10 and rows.first.get_attribute("data-answer") == "Kea"
    page.click("#undo")
    assert rows.count() == 11
    page.locator(".used").first.click()
    page.click("#moreBtn")
    page.locator("#moreBtn:enabled").wait_for()
    assert "Kea".lower() in worker.evaluate("requests[1].input")
    assert rows.count() == 11 and rows.first.get_attribute("data-answer") == "Finch"
    assert not page.locator('[data-answer="Kea"]').count()
    page.click("#undo")
    page.check("#autoToggle")
    prompt = "Name a bird that migrates across the ocean " * 6
    page.locator("#prompt").evaluate("(e,t) => e.textContent=t", prompt)
    page.wait_for_function("t => document.querySelector('#puffer-ai-host').shadowRoot.querySelector('textarea').value===t",arg=prompt.strip())
    page.set_viewport_size({"width":360,"height":580})
    page.wait_for_timeout(150)
    assert page.locator("textarea").evaluate("e => e.scrollHeight <= e.clientHeight + 1")
    assert page.locator("#panel").evaluate("e => e.getBoundingClientRect().bottom <= innerHeight")
    assert rows.count() == 11
    page.keyboard.press("Alt+q")
    assert not page.locator("#panel").is_visible()
    if shell:
        browser.close()
    else:
        ctx.close()
    print("Chromium smoke test passed")
