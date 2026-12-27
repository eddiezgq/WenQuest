"""The example CNC controller of the virtual lab (第 210 轮): its Node tests, and the operator panel driven by clicks in Chromium."""
import shutil
import subprocess
from pathlib import Path

import pytest

HERE = Path(__file__).parent
KIT = HERE.parent / "app" / "production" / "labkit"


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
def test_cnc_engine():
    r = subprocess.run(["node", "--test", str(HERE / "cnc" / "cnc.test.mjs")], check=False, capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stdout[-4000:] + r.stderr[-2000:]


def test_cnc_panel_by_clicks():
    """Power on, release the emergency stop, reset, reference-return Z by holding +Z, handwheel, MDI spindle start — all by clicking."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        pytest.skip("needs Playwright")
    with sync_playwright() as p:
        try:
            b = p.chromium.launch()
        except Exception as e:  # noqa: BLE001 - no browser on this machine
            pytest.skip(f"no Chromium: {e}")
        pg = b.new_page(viewport={"width": 1600, "height": 1000})
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto((KIT / "cnc_demo.html").as_uri())
        pg.wait_for_timeout(300)

        def mk(label):
            return pg.locator(".mk", has=pg.locator(f"span:text-is('{label}')"))

        def hold(label, ms):
            k = mk(label)
            k.dispatch_event("pointerdown")
            pg.wait_for_timeout(ms)
            k.dispatch_event("pointerup")

        pg.click(".pb.green")
        pg.click(".estop")
        pg.click(".k.ed.reset")
        assert pg.evaluate("c.power && !c.estop && !c.alarm")
        assert pg.locator("#tl li").first.get_attribute("class") == "done"
        hold("回零", 50)
        pg.evaluate("c.m.Z = -2; c.m.X = -3; c.m.Y = -1; Object.assign(c.mv, c.m)")    # start near the reference to keep the test short
        for a in ("Z", "X", "Y"):
            hold("+" + a, 1500)
        assert pg.evaluate("['X','Y','Z'].every(a => c.refed[a] && Math.abs(c.m[a]) < 1e-9)")
        hold("手轮", 50)
        pg.evaluate("c.set('hAxis', 'Z'); c.set('hMul', 100)")
        pg.locator(".mpg-wheel").dispatch_event("wheel", {"deltaY": 100})       # one detent counter-clockwise: −0.1 mm
        pg.wait_for_timeout(300)
        assert abs(pg.evaluate("c.m.Z") + 0.1) < 1e-9
        hold("MDI", 50)
        pg.click(".k.fnk[data-k=PROG]")
        pg.keyboard.type("M03S1000")
        pg.click(".k.ed.insert")
        pg.click(".cyc-start")
        pg.wait_for_timeout(600)
        assert pg.evaluate("c.spindle.dir === 1 && c.spindle.rpm > 900")
        assert errors == []
        b.close()
