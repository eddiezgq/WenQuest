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


class _Lab:
    """the lab server on a free port and a headless Chromium on one lab page"""
    def __init__(self, tmp_path, iid):
        self.pw_mod = pytest.importorskip("playwright.sync_api")
        uvicorn = pytest.importorskip("uvicorn")
        from wqlab import app as A
        self.port = _free_port()
        self.server = uvicorn.Server(uvicorn.Config(A.create(ROOT, tmp_path), host="127.0.0.1", port=self.port, log_level="warning"))
        self.th = threading.Thread(target=self.server.run, daemon=True)
        self.th.start()
        for _ in range(100):
            if self.server.started:
                break
            time.sleep(0.1)
        self.iid = iid

    def __enter__(self):
        self.p = self.pw_mod.sync_playwright().start()
        try:
            self.b = self.p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        except Exception as e:  # noqa: BLE001
            self.__exit__()
            pytest.skip(f"no Chromium: {e}")
        pg = self.b.new_page(viewport={"width": 1400, "height": 800}, bypass_csp=True)
        self.errors = []
        pg.on("pageerror", lambda e: self.errors.append(str(e)))
        pg.goto(f"http://127.0.0.1:{self.port}/lab/{self.iid}")
        pg.wait_for_function("!!window.WQLAB", timeout=120000)
        self.pg = pg
        return self

    def until(self, js, t=300):
        self.pg.wait_for_function(js, timeout=t * 1000, polling=300)

    def __exit__(self, *a):
        for f in (lambda: self.b.close(), lambda: self.p.stop()):
            try:
                f()
            except Exception:  # noqa: BLE001, S110
                pass
        self.server.should_exit = True
        self.th.join(timeout=10)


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


def test_r16_3_factory_test_flow(tmp_path):
    """R16-3 出厂测试 by the page's own controls: a short dwell throws every static reading away (the capture runs on the
    lab clock — found in 第 212 轮 when it ran once per drawn frame and caught almost nothing at 20×), single shots fail RP,
    static averaging passes; the run-in trips the torque monitor without the payload; a worn brake fails until replaced."""
    with _Lab(tmp_path, "R16-3") as L:
        pg, ev, until = L.pg, L.pg.evaluate, L.until
        ev("WQLAB.setSpeed(20); const r = WQLAB.robot; r.setEstop(false); r.reset(); r.servoOn()")
        pg.click(".rl-sw[data-k=run]"); pg.click("#rLoad")                                      # noqa: E702
        pg.click(".rl-sw[data-k=trk]"); pg.click("#tOn"); until("WQLAB.T.state === 'ready'"); pg.click("#tInit")   # noqa: E702
        for n in ("N1", "N2", "N3"):
            pg.click(f"text=靶球放 {n} 测一点"); until(f"!!WQLAB.T.nests.{n}")                  # noqa: E702
        pg.click("#tFit"); pg.click("#tToTool"); ev("WQLAB.robot.tool = [50, 0, 100]")         # noqa: E702
        pg.click("#iPts"); pg.click("#iProg")                                                   # noqa: E702
        assert not ev("WQLAB.st.done.isoprog || false"), "the imported program dwells 0.5 s: too short for static averaging"
        pg.select_option("#iN", "10"); pg.click("#iArm")                                        # noqa: E702
        ev("const r = WQLAB.robot; r.setMode('AUTO'); r.speed = 100; r.prog = 'ISO9283'; r.pc = 0; r.start()")
        until("WQLAB.I.missed >= 5", 120)
        assert ev("WQLAB.I.reads.every(r => r.length === 0)")
        ev("WQLAB.robot.abort(); WQLAB.robot.programs.ISO9283 = WQLAB.robot.programs.ISO9283.replace(/DELAY 0.5/g, 'DELAY 1.2')")
        until("WQLAB.st.done.isoprog === true", 30)
        for mode, ok, n in (("single", False, 10), ("static", True, 30)):    # ISO 9283 asks 30 cycles: 10 scatter too much
            pg.check(f"[name=im][value={mode}]"); pg.select_option("#iN", str(n)); pg.click("#iArm")   # noqa: E702
            ev("const r = WQLAB.robot; r.pc = 0; r.start()")
            until("!WQLAB.I.armed && WQLAB.I.pending === 0 && !!WQLAB.I.result", 400)
            res = ev("WQLAB.I.result")
            assert all(r["n"] == n for r in res["rows"]) and (res["RP"] <= res["rpLimit"]) is ok, (mode, res)
        pg.click(".rl-sw[data-k=run]"); pg.click("#rRun"); until("WQLAB.RN.res && !WQLAB.RN.playing", 120)   # noqa: E702
        assert ev("WQLAB.RN.res.trip.joint") == "J2" and ev("WQLAB.robot.alarms[0].code") == "E042"
        ev("const r = WQLAB.robot; r.reset(); r.servoOn(); r.payload.kg = 5; r.payload.com = [0, 0, 60]")
        pg.click("#rRun"); until("WQLAB.RN.res && !WQLAB.RN.playing", 120)                     # noqa: E702
        assert ev("WQLAB.RN.res.trip") is None and ev("WQLAB.st.done.runin") is True
        ev("WQLAB.robot.setQ(WQLAB.robot.points.HOME.q.slice())")
        pg.click("text=老师：注入故障"); pg.select_option("#fB", "2"); pg.click("dialog[open] button.x")   # noqa: E702
        pg.click("#rBrake"); until("Object.keys(WQLAB.RN.brakes).length === 6 && !WQLAB.RN.testing", 120)    # noqa: E702
        assert ev("WQLAB.RN.brakes[2].pass") is False and not ev("WQLAB.st.done.brake || false")
        pg.click("[data-fix='2']"); pg.click("#rBrake")                                          # noqa: E702
        until("Object.keys(WQLAB.RN.brakes).length === 6 && !WQLAB.RN.testing", 120)
        assert ev("WQLAB.st.done.brake") is True
        assert L.errors == []
