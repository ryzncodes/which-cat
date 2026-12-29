"""Hold a room over a controlled restart. Touch WC_RELEASE_MARK when the runtime is back."""

import os, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from access import configure

origin = os.environ["GAME_URL"]
release = Path(os.environ["WC_RELEASE_MARK"])
assert not release.exists()


def click(page, label):
    page.get_by_role("button", name=label, exact=True).last.click()


with sync_playwright() as pw:
    expect.set_options(timeout=18000)
    b = pw.chromium.launch(channel="chrome")
    host, guest = b.new_page(), b.new_page()
    for page in (host, guest):
        configure(page)
    host.goto(origin, wait_until="domcontentloaded")
    click(host, "Create room")
    host.get_by_label("Your name").fill("Tiger")
    click(host, "Create room")
    link = host.locator(".lobbyTitle a").get_attribute("href")
    guest.goto(link, wait_until="domcontentloaded")
    guest.get_by_label("Your name").fill("Panda")
    click(guest, "Join room")
    expect(host.locator(".person")).to_have_count(2)
    click(host, "1")
    expect(guest.locator(".settings p")).to_contain_text("1 round")
    click(host, "Start game")
    target = host.locator(".writer img").get_attribute("alt")
    host.locator(".writer input").fill("Persistent clue")
    click(host, "Send clue")
    expect(guest.locator(".question")).to_have_text("“Persistent clue”")
    seats = [t.evaluate("sessionStorage.getItem('seat')") for t in (host, guest)]
    assert all(seats)
    print("Ready for restart", flush=True)
    end = time.monotonic() + 180
    while not release.exists() and time.monotonic() < end:
        guest.wait_for_timeout(250)
    assert release.exists()

    def rotated():
        return all(
            t.evaluate("sessionStorage.getItem('seat')") not in (None, old)
            for t, old in zip((host, guest), seats)
        )

    end = time.monotonic() + 14
    while not rotated() and time.monotonic() < end:
        guest.wait_for_timeout(300)
    print("Automatic seat rotation before page reload:", rotated(), flush=True)
    for page in (host, guest):
        page.reload(wait_until="domcontentloaded")
    expect(guest.locator(".question")).to_have_text("“Persistent clue”")
    assert rotated()
    guest.get_by_alt_text(target, exact=True).click()
    expect(host.locator(".win")).to_have_count(1)
    click(host, "See results")
    expect(guest.locator(".recap")).to_be_visible()
    for page in (guest, host):
        click(page, "Leave")
        click(page, "Leave")
        expect(page.locator(".hero")).to_be_visible()
    print(
        "Persistent room, private clue, correct target, results and both seats restored"
    )
    b.close()
