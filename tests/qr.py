"""Verify the lobby QR decodes to the exact join link on a Mac with Swift installed."""

import os, subprocess, tempfile
from pathlib import Path
from access import configure
from playwright.sync_api import sync_playwright, expect

base = os.environ["GAME_URL"]
with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
    b = pw.chromium.launch(channel="chrome")
    tab = b.new_page()
    configure(tab)
    tab.goto(base, wait_until="domcontentloaded")

    def click(label):
        tab.get_by_role("button", name=label, exact=True).last.click()

    click("Create room")
    tab.get_by_label("Your name").fill("Tabby")
    click("Create room")
    code = tab.locator(".lobbyTitle h1").inner_text()
    href = tab.locator(".lobbyTitle a").get_attribute("href")
    assert href == base + "/#join=" + code
    widths = (320, 390, 768, 1280)
    shots = []
    for width in widths:
        tab.set_viewport_size(dict(width=width, height=844))
        tab.evaluate("document.fonts.ready")
        assert tab.evaluate("document.documentElement.scrollWidth<=innerWidth")
        png = str(Path(temp) / f"width-{width}.png")
        tab.screenshot(path=png, full_page=True)
        shots.append(png)
    click("Leave")
    click("Leave")
    expect(tab.locator(".hero")).to_be_visible()
    b.close()
    subprocess.run(
        [
            "swift",
            "-e",
            """
import CoreImage
import Foundation
let expected=ProcessInfo.processInfo.environment["EXPECTED_INVITE"]!
let detector=CIDetector(ofType: CIDetectorTypeQRCode,context: nil,options:[CIDetectorAccuracy:CIDetectorAccuracyHigh])!
for path in CommandLine.arguments.dropFirst(){
 let image=CIImage(contentsOf: URL(fileURLWithPath:path))!
 let links=detector.features(in: image).compactMap{($0 as? CIQRCodeFeature)?.messageString}
 guard links == [expected] else { print("QR failed at",image.extent.width);exit(1) }
 print("QR matched this open lobby at width",Int(image.extent.width))
}
""",
            *shots,
        ],
        env={**os.environ, "EXPECTED_INVITE": href},
        check=True,
    )
