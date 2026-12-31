"""Playwright worker for a synthetic offline page. All inputs and outputs travel via pipes."""
import importlib.metadata
import json
import sys

from playwright.sync_api import sync_playwright


def run(payload):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        try:
            page = browser.new_page(offline=True, service_workers="block")
            page.route("**/*", lambda route: route.abort())
            page.on("pageerror", lambda error: print(error, file=sys.stderr))
            page.add_script_tag(content=payload["code"])
            data = page.evaluate("(options) => window.runExperiment(options)", payload["options"])
            return {"chromium": browser.version,
                    "playwright": importlib.metadata.version("playwright"), "data": data}
        finally:
            browser.close()


if __name__ == "__main__":
    json.dump(run(json.load(sys.stdin)), sys.stdout, ensure_ascii=False, separators=(",", ":"))
