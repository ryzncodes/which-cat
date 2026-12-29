"""Exercise all modes in Chrome. Start the local server first."""

from pathlib import Path
import os, json

scan = os.getenv("AXE")
axe = Path("node_modules/axe-core/axe.min.js").read_text() if scan else ""
reports = {}
from access import configure
from playwright.sync_api import sync_playwright, expect

expect.set_options(timeout=15000)
out = os.getenv("SCREEN_DIR")
base = os.getenv("GAME_URL", "http://127.0.0.1:4387")


def shot(page, name):
    if name == "join":
        expect(page.get_by_label("Your name")).to_be_visible()
    if name in ("wait", "same", "brief-write", "solo", "solo-results"):
        expect(
            page.locator(
                dict(
                    wait=".wait",
                    same="button.card",
                    solo="button.card",
                    **{"brief-write": ".writer", "solo-results": ".results"},
                )[name]
            ).first
        ).to_be_visible()
    if name == "mobile-reveal":
        expect(page.locator(".win")).to_have_count(1)
    page.evaluate("document.fonts.ready")
    page.evaluate(
        '() => Promise.all([...document.images].map(i=>i.complete||new Promise(resolve=>{i.addEventListener("load",()=>resolve(true));i.addEventListener("error",()=>resolve(false))})))'
    )
    page.wait_for_timeout(210)
    if scan:
        if not page.evaluate("Boolean(window.axe)"):
            page.evaluate(axe)
        reports[name] = page.evaluate(
            """async()=>{const result=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,focus:document.activeElement.tagName,violations:result.violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]),manual:result.incomplete.map(v=>v.id)}}"""
        )
        print(
            name,
            reports[name]["overflow"],
            [x[0] for x in reports[name]["violations"]],
            flush=True,
        )
        if out:
            (Path(out) / "axe.json").write_text(json.dumps(reports, indent=2))
    assert page.evaluate(
        "document.documentElement.scrollWidth<=innerWidth && [...document.images].every(i=>i.naturalWidth>0)"
    ), name
    if out:
        page.screenshot(path=Path(out) / (name + ".png"), full_page=True)


def button(page, text):
    page.get_by_role("button", name=text, exact=True).last.click()


def next_game():
    button(A, "See results")
    for t in (A, B, C):
        expect(t.locator(".recap")).to_be_visible()
    button(A, "Back to lobby")
    expect(A.locator(".lobbyGrid")).to_be_visible()


def start(mode):
    A.locator("select").select_option(mode)
    expect(C.locator(".selected h3")).to_have_text(
        dict(
            classic="Which Cat?",
            same="Same Brain",
            phone="Cat Telephone",
            silent="Silent Brief",
            brief="Real Brief",
        )[mode]
    )
    button(A, "Start game")


def match(t, cat):
    t.get_by_alt_text(cat, exact=True).click()


def send(t, text):
    t.locator(".writer input").fill(text)
    button(t, "Send clue")


def pick(t, n=0):
    t.locator("button.card").nth(n).click()


with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    errors = []

    def new(page, w):
        page.set_viewport_size({"width": w, "height": 844})
        page.set_default_timeout(4100)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console", lambda c: errors.append(c.text) if c.type == "error" else None
        )
        configure(page)
        return page

    A = new(b.new_page(), 1280)
    A.goto(base, wait_until="networkidle")
    if scan:
        shot(A, "home")
        A.locator("header .help").click()
        shot(A, "help")
        A.locator(".helpList button").nth(2).click()
        shot(A, "instructions")
        A.keyboard.press("Escape")
        A.set_viewport_size(dict(width=320, height=700))
        shot(A, "narrow")
        A.set_viewport_size(dict(width=1280, height=844))
    button(A, "Create room")
    if scan:
        shot(A, "create")
    A.locator("dialog input").fill("Faiz")
    button(A, "Create room")
    code = A.locator(".lobbyTitle h1").inner_text()
    with A.expect_popup() as popup:
        A.locator("a.btn").click()
    B = new(popup.value, 390)
    if scan:
        shot(B, "join")
    B.get_by_label("Your name").fill("Hana")
    button(B, "Join room")
    C = new(b.new_page(), 800)
    C.goto(base)
    button(C, "Join room")
    C.get_by_label("Room code").fill(code)
    C.get_by_label("Your name").fill("Lee")
    button(C, "Join room")
    expect(A.locator(".person")).to_have_count(3)
    button(A, "1")
    expect(B.locator(".settings p")).to_contain_text("1 round")
    shot(A, "lobby")
    shot(B, "mobile-lobby")
    button(A, "Start game")
    if scan:
        shot(B, "wait")
    cat = A.locator(".writer img").get_attribute("alt")
    shot(A, "write")
    send(A, "Time to shine")
    expect(B.locator(".question")).to_have_text("“Time to shine”")
    B.reload()
    expect(B.locator(".question")).to_have_text("“Time to shine”")
    shot(B, "mobile-guess")
    match(B, cat)
    expect(B.locator(".wait")).to_be_visible()
    if scan:
        shot(B, "locked")
    pick(C)
    expect(A.locator(".win")).to_have_count(1)
    shot(A, "reveal")
    shot(B, "mobile-reveal")
    next_game()
    print("classic + rejoin ok", flush=True)
    start("same")
    if scan:
        shot(A, "same")
    common = A.locator("button.card img").first.get_attribute("alt")
    for t in A, B, C:
        match(t, common)
    expect(B.locator(".win")).to_have_count(1)
    expect(B.locator(".question")).to_have_text("All on the same page!")
    next_game()
    print("same brain ok", flush=True)
    start("silent")
    for i in [1, 13, 19]:
        A.locator(".keyboard button").nth(i).click()
    shot(A, "silent")
    button(A, "Send clue")
    pick(B)
    pick(C)
    next_game()
    print("silent ok", flush=True)
    start("phone")
    send(A, "My cat is orange")
    pick(B)
    expect(B.locator(".writer")).to_be_visible()
    shot(B, "mobile-writer")
    send(B, "New clue")
    pick(C)
    expect(A.locator(".chain .card")).to_have_count(3)
    shot(A, "phone")
    next_game()
    print("telephone ok", flush=True)
    start("brief")
    if scan:
        shot(A, "brief-write")
    for t, s in zip(
        (A, B, C),
        (
            "Show costs earlier",
            "Display estimated delivery time",
            "Use one address form",
        ),
    ):
        t.locator(".writer textarea").fill(s)
        button(t, "Send proposal")
    expect(C.locator(".proposals")).to_be_visible()
    shot(B, "mobile-vote")
    for t in A, B, C:
        t.get_by_text("Show costs earlier", exact=True).click()
    A.locator(".next textarea").fill("Show shipping in cart")
    shot(A, "brief")
    button(A, "See results")
    expect(B.locator(".recap")).to_contain_text("Show shipping in cart")
    shot(B, "mobile-results")
    print("brief ok", flush=True)
    for peer in (B, C):
        button(peer, "Leave")
        button(peer, "Leave")
        expect(peer.locator(".hero")).to_be_visible()
    button(A, "Leave")
    if scan:
        shot(A, "leave")
    button(A, "Leave")
    expect(A.locator(".hero")).to_be_visible()
    button(A, "Try solo practice")
    if scan:
        shot(A, "solo")
    for i in range(5):
        pick(A)
        expect(A.locator(".win")).to_have_count(1)
        button(A, "Next round" if i < 4 else "See results")
    expect(A.locator(".results")).to_be_visible()
    if scan:
        shot(A, "solo-results")
    button(A, "Play again")
    expect(A.locator("button.card")).to_have_count(4)
    button(A, "Exit practice")
    button(A, "Leave")
    expect(A.locator(".hero")).to_be_visible()
    print("solo ok", flush=True)
    assert not errors, errors
    b.close()
    if scan:
        assert not [k for k, v in reports.items() if v["violations"]]
