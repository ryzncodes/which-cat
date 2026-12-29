"""Review keyboard navigation, mobile widths, long content and recovery on loopback."""

from access import configure
from playwright.sync_api import sync_playwright, expect
import os

base = os.getenv("GAME_URL", "http://127.0.0.1:4387")


def width(page, step):
    page.wait_for_timeout(260)
    result = page.evaluate("""() => ({w:innerWidth,scroll:document.documentElement.scrollWidth,
        boxes:[...document.querySelectorAll('main button, main input,main textarea, dialog button,main .person,main .panel, main .caption, .roomBar,dialog .sheet')].filter(e=>e.scrollWidth>e.clientWidth+4).map(e=>[e.tagName,e.className])})""")
    print(step, result, flush=True)
    if result["scroll"] > result["w"] or result["boxes"]:
        failures.append(step)


def go(page, name):
    page.get_by_role("button", name=name, exact=True).last.click()


failures = []
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    a = b.new_page(
        viewport={"width": 320, "height": 650},
        has_touch=True,
        is_mobile=True,
        reduced_motion="reduce",
    )
    c = b.new_page(viewport={"width": 393, "height": 800})
    for t in [a, c]:
        t.set_default_timeout(3500)
        configure(t)
        t.on("pageerror", lambda e: failures.append(str(e)))
    a.goto(base, wait_until="networkidle")
    a.locator(".box").last.focus()
    a.keyboard.press("Enter")
    expect(a.locator("dialog")).to_be_visible()
    width(a, "rules")
    a.keyboard.press("Escape")
    expect(a.locator(".box").last).to_be_focused()
    go(a, "Join room")
    a.get_by_label("Room code").fill("ABCDEF")
    a.get_by_label("Your name").fill("Kim")
    a.keyboard.press("Enter")
    expect(a.locator("[role=alert]")).to_be_visible()
    a.keyboard.press("Escape")
    go(a, "Create room")
    a.get_by_label("Your name").fill("W" * 20)
    a.keyboard.press("Enter")
    code = a.locator(".lobbyTitle h1").inner_text()
    c.goto(base + "/#join=" + code)
    c.get_by_label("Your name").fill("W" * 20)
    c.keyboard.press("Enter")
    expect(c.locator("[role=alert]")).to_contain_text("in use")
    c.get_by_label("Your name").fill("M" * 20)
    c.keyboard.press("Enter")
    expect(a.locator(".person")).to_have_count(2)
    width(a, "lobby")
    a.locator("select").select_option("brief")
    a.locator("textarea").fill("p" * 140)
    go(a, "Start game")
    width(a, "request")
    for t in a, c:
        t.locator("textarea").fill("X" * 180)
        go(t, "Send proposal")
    expect(a.locator(".proposals")).to_be_visible()
    width(a, "proposals")
    c.keyboard.press("a")
    expect(c.locator("button.card")).to_have_count(2)
    c.keyboard.press("Shift+A")
    expect(c.locator(".wait")).to_be_visible()
    a.locator("button.card").last.click()
    expect(a.locator(".next")).to_be_visible()
    width(a, "split")
    go(a, "Next round")
    expect(c.locator(".writer")).to_be_visible()
    go(c, "Leave")
    go(c, "Leave")
    expect(a.locator(".recap")).to_be_visible()
    width(a, "recap")
    go(a, "Back to lobby")
    go(a, "Leave")
    go(a, "Leave")
    expect(a.locator(".hero")).to_be_visible()
    a.evaluate("sessionStorage.setItem('seat','invalid')")
    a.reload(wait_until="networkidle")
    expect(a.locator("[role=alert]")).to_be_visible()
    go(a, "Try solo practice")
    expect(a.locator("button.card")).to_have_count(4)
    width(a, "practice")
    go(a, "Exit practice")
    go(a, "Leave")
    b.close()
assert not failures, failures
