"""Browser-only failure simulation on a disposable private game."""

import os, time
from playwright.sync_api import sync_playwright, expect
from access import configure

base = os.environ["GAME_URL"]
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome")
    tab = b.new_page()
    configure(tab)
    tab.add_init_script("""window.WebSocket=class extends WebSocket{
      constructor(...args){super(...args);window.testDisconnect=()=>this.close(1000)}
    }""")

    # Simulate an image delivery failure in this browser only.
    def route_image(route):
        if "retry=1" in route.request.url:
            route.continue_()
        else:
            route.abort()

    tab.route("**/cats/**", route_image)
    tab.goto(base, wait_until="networkidle")
    tab.evaluate("Promise.all(Array.from(document.images,i=>i.decode()))")
    assert (
        tab.evaluate(
            'Array.from(document.images).filter(i=>i.src.includes("retry=1")).length'
        )
        == 4
    )
    print("Four interrupted photos recovered on retry", flush=True)
    tab.unroute("**/cats/**")

    def click(label):
        tab.get_by_role("button", name=label, exact=True).last.click()

    click("Try solo practice")
    expect(tab.locator(".question")).to_be_visible(timeout=12000)
    clue = tab.locator(".question").inner_text()
    seat = tab.evaluate("sessionStorage.getItem('seat')")
    assert seat
    tab.evaluate("window.testDisconnect()")
    expect(tab.locator("[role=alert]")).to_contain_text("Rejoining")
    expect(tab.locator("[role=alert]")).to_have_count(0, timeout=15000)
    assert tab.locator(".question").inner_text() == clue
    deadline = time.monotonic() + 12
    while tab.evaluate("sessionStorage.getItem('seat')") in (None, seat):
        assert time.monotonic() < deadline, "Seat failed to rotate"
        tab.wait_for_timeout(100)
    tab.locator("button.card").first.click()
    expect(tab.locator(".win")).to_have_count(1)
    click("Exit practice")
    click("Leave")
    expect(tab.locator(".hero")).to_be_visible()
    print(
        "Socket close, automatic browser resume without reload and next action passed"
    )
    b.close()
