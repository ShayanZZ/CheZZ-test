"""Screenshots of every screen on a phone (390 x 844) and a desktop (1440 x 900) viewport.

    pnpm build && pnpm --filter @chezz/web preview --port 4173 &
    python3 -u tools/e2e/screens.py            # writes docs/design/<screen>-<phone|desktop>.png

Used to compare the app with the original CheZZ.html side by side (see docs/DESIGN.md). Set OUT to write elsewhere
and URL to point at another server.
"""

import os
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(os.environ.get("OUT", ROOT / "docs" / "design"))
URL = os.environ.get("URL", "http://localhost:4173/")
VIEWPORTS = {"phone": (390, 844), "desktop": (1440, 900)}


# Scholar's mate: 3... Nf6 is a blunder, so the review has something to show.
REVIEW_PGN = """[Event "Casual game"]
[Date "2026.11.25"]
[White "Ada"]
[Black "Bob"]
[WhiteElo "1500"]
[BlackElo "1320"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0"""


def shot(page: Page, name: str, kind: str, full: bool = False) -> None:
    page.wait_for_timeout(450)  # let entrance animations finish
    page.screenshot(path=str(OUT / f"{name}-{kind}.png"), full_page=full)
    print("saved", f"{name}-{kind}", flush=True)


def square_center(page: Page, square: str) -> tuple[float, float]:
    box = page.locator(".board").bounding_box()
    assert box
    file, rank = "abcdefgh".index(square[0]), int(square[1]) - 1
    return box["x"] + (file + 0.5) * box["width"] / 8, box["y"] + (7 - rank + 0.5) * box["height"] / 8


def click_move(page: Page, src: str, dst: str) -> None:
    for square in (src, dst):
        x, y = square_center(page, square)
        page.mouse.click(x, y)
        page.wait_for_timeout(120)


def run(kind: str, size: tuple[int, int]) -> None:
    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--no-sandbox"])
        # A phone reports a touch screen, so the 44 px touch targets apply there.
        context = browser.new_context(
            viewport={"width": size[0], "height": size[1]}, has_touch=(kind == "phone")
        )
        page = context.new_page()
        page.goto(URL)
        page.wait_for_selector("dialog[open]")
        shot(page, "home-new-game", kind)

        page.locator("dialog[open] .close-x").click()
        page.wait_for_timeout(300)
        shot(page, "home-idle", kind, full=True)

        page.get_by_role("button", name="New game").first.click()
        page.get_by_role("button", name="Start game").click()
        page.wait_for_selector(".board .piece")
        shot(page, "play-start", kind, full=True)

        click_move(page, "e2", "e4")
        page.wait_for_function("document.querySelectorAll('.mv').length >= 2", timeout=30000)
        shot(page, "play-moves", kind, full=True)

        page.locator(".menu-btn").first.click()
        shot(page, "menu-appearance", kind)
        page.keyboard.press("Escape")

        page.get_by_role("button", name="Flip board").hover()
        page.wait_for_timeout(600)
        shot(page, "tooltip", kind)

        page.get_by_role("button", name="Settings").click()
        shot(page, "dialog-settings", kind)
        page.get_by_role("button", name="Close").click()

        page.get_by_role("button", name="Resign").first.click()
        shot(page, "dialog-resign", kind)
        page.locator("dialog[open] .btn.primary").click()
        page.wait_for_selector(".result-mark")
        shot(page, "dialog-result", kind)

        page.locator("dialog[open] .btn").nth(1).click()
        page.wait_for_selector(".analysis", timeout=15000)
        shot(page, "analysis", kind, full=True)

        # Engine options folded out, then the "open another game" flow.
        page.locator(".engine-card .icon-btn[aria-expanded]").click()
        shot(page, "analysis-options", kind, full=True)
        page.locator(".engine-card .icon-btn[aria-expanded]").click()

        page.get_by_role("button", name="Open game…").click()
        page.wait_for_selector("dialog[open]")
        shot(page, "dialog-replace", kind)
        page.locator("dialog[open] .btn.primary").click()
        page.wait_for_selector("dialog[open] textarea")
        shot(page, "dialog-import", kind)
        page.fill("dialog[open] textarea", REVIEW_PGN)
        shot(page, "dialog-import-filled", kind)
        page.locator("dialog[open] .btn.primary").click()
        page.wait_for_selector(".tree .move")
        page.keyboard.press("End")

        # A finished game review, then the mistake it found.
        page.locator(".review-panel .btn.primary").click()
        page.wait_for_selector(".review-progress", timeout=5000)
        shot(page, "analysis-reviewing", kind, full=True)
        page.wait_for_selector("[data-testid=verdict]", timeout=90000)
        shot(page, "analysis-review", kind, full=True)
        page.get_by_role("button", name="Previous mistake").click()
        shot(page, "analysis-mistake", kind, full=True)

        # Settings from the analysis screen, including the Engine tab (level, download, live analysis, review).
        page.get_by_role("button", name="Settings").click()
        page.wait_for_selector("dialog[open]")
        shot(page, "dialog-settings-analysis", kind)
        page.get_by_role("tab", name="Engine").click()
        shot(page, "dialog-settings-engine-tab", kind)
        browser.close()


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for kind, size in VIEWPORTS.items():
        run(kind, size)
