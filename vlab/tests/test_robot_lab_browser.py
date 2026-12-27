"""R16-1 整机标定 in a real browser (第 212 轮): the whole flow by the page's own buttons — pendant, tracker, base frame,
automatic measurement, identification, compensation, verification, record. Catches mistakes the server tests cannot see,
such as pairing each reading with the joint angles of the previous pose (found and fixed in 第 212 轮)."""
import socket
import threading
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


def _free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close()   # noqa: E702
    return p


def test_r16_1_calibration_flow(tmp_path):
    pw = pytest.importorskip("playwright.sync_api")
    uvicorn = pytest.importorskip("uvicorn")
    from wqlab import app as A
    port = _free_port()
    server = uvicorn.Server(uvicorn.Config(A.create(ROOT, tmp_path), host="127.0.0.1", port=port, log_level="warning"))
    th = threading.Thread(target=server.run, daemon=True); th.start()       # noqa: E702
    for _ in range(100):
        if server.started:
            break
        time.sleep(0.1)
    try:
        with pw.sync_playwright() as p:
            try:
                b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
            except Exception as e:  # noqa: BLE001
                pytest.skip(f"no Chromium: {e}")
            pg = b.new_page(viewport={"width": 1400, "height": 800}, bypass_csp=True)
            errors = []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(f"http://127.0.0.1:{port}/lab/R16-1")
            pg.wait_for_function("!!window.WQLAB", timeout=120000)

            def until(js, t=300):
                pg.wait_for_function(js, timeout=t * 1000, polling=300)
            pg.evaluate("WQLAB._fast = setInterval(() => { for (let i = 0; i < 4; i++) WQLAB.robot.tick(0.05); }, 20)")
            pg.evaluate("const r = WQLAB.robot; r.setEstop(false); r.reset(); r.servoOn()")
            pg.click(".rl-sw[data-k=trk]")
            pg.click("#tOn"); pg.evaluate("WQLAB.T.warm = 29.9"); until("WQLAB.T.state === 'ready'"); pg.click("#tInit")   # noqa: E702
            for n in ("N1", "N2", "N3"):
                pg.click(f"text=靶球放 {n} 测一点"); until(f"!!WQLAB.T.nests.{n}")   # noqa: E702
            pg.click("#tFit"); pg.click("#tToTool")   # noqa: E702
            pg.evaluate("WQLAB.robot.tool = [50, 0, 100]; WQLAB.robot.setMode('AUTO'); WQLAB.robot.speed = 100")
            pg.select_option("#tN", "12"); pg.click("#tGen"); until("WQLAB.T.poses.length === 12")   # noqa: E702
            pg.click("#tRun"); until("WQLAB.T.busy === '' && WQLAB.T.meas.length === 12")   # noqa: E702
            pg.click("#tId"); until("!!WQLAB.T.ident"); pg.click("#tWrite")   # noqa: E702
            assert pg.evaluate("WQLAB.T.ident.fit_after_mm") < 0.2, "readings paired with the wrong joint angles"
            pg.click("#tVer"); until("WQLAB.T.busy === '' && !!WQLAB.T.verify")   # noqa: E702
            after, before = pg.evaluate("[WQLAB.T.verify.mean_mm, WQLAB.T.verifyBefore.mean_mm]")
            assert pg.evaluate("WQLAB.T.verify.pass") and after < before / 3
            pg.click("#tRec"); until("Object.keys(WQLAB.st.done).length === 11")   # noqa: E702
            assert errors == []
            b.close()
    finally:
        server.should_exit = True
        th.join(timeout=10)
