"""Real HTTPS/WSS checks. Host in Chrome, independent guest in a mobile WebKit context."""

import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.environ["GAME_URL"].rstrip("/")
out = os.getenv("SCREEN_DIR")


def click(page, name):
    page.get_by_role("button", name=name, exact=True).last.click()


with sync_playwright() as p:
    expect.set_options(timeout=15000)
    chrome = p.chromium.launch(channel="chrome")
    webkit = p.webkit.launch()
    host = chrome.new_page()
    guest = webkit.new_page(**p.devices["iPhone 14"])
    errors = []
    for page in (host, guest):
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.set_default_timeout(18000)
    host.goto(base)
    expect(host.locator(".hero")).to_be_visible()
    assert host.request.get(base + "/healthz").text() == "ok"
    click(host, "Create room")
    host.get_by_label("Your name").fill("Robin")
    click(host, "Create room")
    invite = host.locator(".lobbyTitle a").get_attribute("href")
    assert invite.startswith(base + "/#join=") and len(invite) == len(base) + 13
    expect(host.locator(".inviteHelp svg")).to_be_visible()
    guest.goto(invite, wait_until="domcontentloaded")
    guest.get_by_label("Your name").fill("Kit")
    click(guest, "Join room")
    expect(host.locator(".person")).to_have_count(2)
    expect(guest.locator(".person")).to_have_count(2)
    assert guest.url == base + "/"
    assert guest.evaluate("document.documentElement.scrollWidth<=innerWidth")
    if out:
        guest.screenshot(path=str(Path(out) / "webkit-lobby.png"), full_page=True)
    print("Public entry, room invite and independent WebKit join passed", flush=True)
    click(host, "1")
    expect(guest.locator(".settings p")).to_contain_text("1 round")
    click(host, "Start game")
    target = host.locator(".writer img").get_attribute("alt")
    host.locator(".writer input").fill("Round trip")
    click(host, "Send clue")
    expect(guest.locator(".question")).to_have_text("“Round trip”")
    old = guest.evaluate("sessionStorage.getItem('seat')")
    guest.reload(wait_until="domcontentloaded")
    expect(guest.locator(".question")).to_have_text("“Round trip”")
    expect(guest.locator("button.card img")).to_have_count(4)
    guest.evaluate(
        "Promise.all([...document.querySelectorAll('button.card img')].map(i=>i.decode()))"
    )
    assert old and old != guest.evaluate("sessionStorage.getItem('seat')")
    if out:
        guest.screenshot(path=str(Path(out) / "webkit-vote.png"), full_page=True)
    guest.get_by_alt_text(target, exact=True).tap()
    expect(host.locator(".win")).to_have_count(1)
    click(host, "See results")
    expect(guest.locator(".recap")).to_be_visible()
    click(host, "Back to lobby")
    expect(guest.locator(".lobbyGrid")).to_be_visible()
    print("Mobile reload, seat rotation, touch vote and recap passed", flush=True)
    host.close()
    expect(guest.get_by_text("Offline", exact=True)).to_be_visible()
    expect(guest.locator("select")).to_be_visible(timeout=28000)
    click(guest, "Remove Robin")
    click(guest, "Remove")
    expect(guest.locator(".person")).to_have_count(1)
    click(guest, "Leave")
    click(guest, "Leave")
    expect(guest.locator(".hero")).to_be_visible()
    assert not errors, errors
    print("Host handoff, remove offline player, room cleanup passed", flush=True)
    guest.close()
    chrome.close()
    webkit.close()
