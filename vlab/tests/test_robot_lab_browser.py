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


R16_2_L2 = """CASE s2 OF
  0: L2_DOOR := TRUE; L2_CLAMP := FALSE; L2_START := FALSE;
     IF run AND R_L2_OK AND L2_PART THEN s2 := 1; END_IF;
  1: L2_CLAMP := TRUE;
     IF L2_CLAMPED THEN L2_DOOR := FALSE; s2 := 2; END_IF;
  2: IF L2_CLOSED THEN L2_START := TRUE; s2 := 3; END_IF;
  3: L2_START := FALSE;
     IF L2_DONE THEN L2_DOOR := TRUE; L2_CLAMP := FALSE; s2 := 0; END_IF;
END_CASE;
R_L2_READY := run AND (s2 = 0) AND L2_OPEN AND NOT R_L2_OK;
R_L2_HAS := L2_PART;
"""


def test_r16_2_machine_tending_cell(tmp_path):
    """R16-2 上下料站: the PLC check rejects the integrator's program until lathe 2 is written; the offline point (from the
    drawing) puts the part 4 mm off in lathe 2's chuck and the lathe alarms; after the touch-up the cell meets the 22.5 s
    takt at 100 %; a drifted point at lathe 1 crashes the held part into the chuck, and after re-teaching the part is
    seated (found in 第 212 轮: the release used the part's position from the step before, so a part put down right after
    a move landed off; and a protective stop skipped the cut-off move on resume)."""
    E = "WQLAB.ext"
    fix = """(n => { const R = WQROBOT, a = WQLAB.ext.AT[n], r = WQLAB.robot;
      const s = R.ik({x: a[0], y: a[1], z: a[2] + 30, rx: 180, ry: 0, rz: 0}, r.points[n].q, r.tool, r.model, {iters: 100});
      r.points[n] = {q: s.q, note: "现场修正"}; })"""
    with _Lab(tmp_path, "R16-2") as L:
        pg, ev, until = L.pg, L.pg.evaluate, L.until
        ev("WQLAB.setSpeed(20); const r = WQLAB.robot; r.setEstop(false); r.reset(); r.servoOn()")
        pg.click(".rl-sw[data-k=pan]"); pg.click("#cReset"); ev("WQLAB.robot.reset()")             # noqa: E702
        assert ev("WQLAB.st.done.safety") is not False
        pg.click(".rl-sw[data-k=plc]"); pg.click("#pDl")                                          # noqa: E702
        assert ev(f"{E}.PL.test.ok") is False
        src = ev(f"{E}.PL.src").replace("(* ---------- 车床 2：照车床 1 写（步序 s2，信号 L2_…、R_L2_…） ---------- *)\n", R16_2_L2)
        pg.fill("#pSrc", src); pg.click("#pDl")                                                   # noqa: E702
        assert ev(f"{E}.PL.test.ok") is True
        pg.click(".rl-sw[data-k=pan]"); pg.click("#cStart")                                       # noqa: E702
        ev("const r = WQLAB.robot; r.setEnable(true); r.speed = 100; r.prog = 'MAIN'; r.pc = 0; r.start()")   # T1 trial
        until(f"{E}.C.lathe.L2.alarm !== ''", 400)
        assert "没放正" in ev(f"{E}.C.lathe.L2.alarm") and ev("WQLAB.st.done.t1") is True
        pg.click("#cStop"); ev("WQLAB.robot.abort()")                                             # noqa: E702
        pg.click("#cDoor"); until(f"{E}.C.fence >= 0.99", 60); pg.click("#cTake2")              # noqa: E702
        ev(f"{fix}('L2')")
        pg.click("#cDoor"); until(f"{E}.C.fence <= 0.001", 60); pg.click("#cReset"); pg.click("#cLR")   # noqa: E702
        ev("const r = WQLAB.robot; r.reset(); r.servoOn(); r.setMode('AUTO'); r.speed = 100; r.pc = 0; r.start()")
        pg.click("#cStart")
        assert ev("WQLAB.st.done.touchup") is True
        # inject at the moment the robot carries a blank to lathe 1 (polled in the page: the test's own polling is too coarse at 20×)
        ev("""window._w = setInterval(() => { const r = WQLAB.robot;
              if (r.run && r.run.name === 'SERVE1' && r.pc + 1 === 21 && WQLAB.ext.C.grip.holding) {
                WQLAB.ext.inject('drift'); clearInterval(window._w); } }, 2)""")
        until(f"{E}.C.events.length === 1", 400)
        until("WQLAB.robot.alarms.some(a => a.code === 'E040')", 120)
        assert "工件压进车床 1" in ev("WQLAB.robot.alarms[0].text")
        ev(f"{fix}('L1')")
        ev("const r = WQLAB.robot; r.reset(); r.servoOn(); r.start()")
        until(f"{E}.C.lathe.L1.part && {E}.C.lathe.L1.part.kind === 'blank' && {E}.C.lathe.L1.mach > 0", 200)
        assert ev(f"{E}.C.lathe.L1.alarm") == ""
        until(f"{E}.C.placed.length >= 9", 600)
        assert ev(f"{E}.takt()") <= 22.5 and ev("WQLAB.st.done.takt") is True and ev("WQLAB.st.done.fault") is True
        assert L.errors == []


def test_e1_4_rlc_on_the_bench(tmp_path):
    """E1-4 on the electronics bench (第 213 轮): wire the series RLC on the breadboard, set the generator and the scope,
    sweep and read Vpp off the screen, find f0 in XY mode, f_L, f_H and Q, and save the report. The bench's own mistakes
    happen: a ground clip on the generator's output overloads it; a trigger level outside the signal lets the trace run;
    a meter range too small reads OL; a reading off the screen's resolution is refused. The report reaches the lab server
    (the machine pages' records had a shape the server refused until 第 213 轮)."""
    import json
    import urllib.request
    type_last = """(v => { const i = document.querySelector('#dRows tr:last-child input'); i.value = v;
                     i.dispatchEvent(new Event('change')); })"""
    with _Lab(tmp_path, "E1-4") as L:
        pg, ev, until = L.pg, L.pg.evaluate, L.until
        ev("""(() => { const B = WQLAB.B; B.place('L10m','b3','b8'); B.place('C47n','c8','c13'); B.place('R100','d13','BN13');
              B.clip('genOut','a3'); B.clip('genGnd','BN3'); B.clip('ch1','e3'); B.clip('ch1g','e3');
              B.clip('ch2','e13'); B.clip('ch2g','BN15'); B.gen.on = true; WQLAB.drawBoard(); })()""")
        until("WQLAB.B.genStatus().overload === true", 10)                 # CH1's ground clip on the output: shorted
        ev("WQLAB.B.clip('ch1g', 'BN5'); WQLAB.autoset()")
        until("WQLAB.st.done.scope === true", 20)
        assert all(ev(f"WQLAB.st.done.{k}") for k in ("parts", "gen", "ch1", "ch2", "genset"))
        ev("WQLAB.B.scope.trig.level = 9")
        until("WQLAB.B.scope.last && !WQLAB.B.scope.last.trig", 10)
        ev("""(() => { const B = WQLAB.B; B.scope.trig.level = 0; B.clip('dmmV','a13'); B.clip('dmmCom','BN20');
              B.dmm.range = 0.2; B.gen.freq = WQLAB.circuitTruth().f0; })()""")
        assert ev("WQLAB.B.dmm.read().text") == "OL"
        f0 = ev("WQLAB.circuitTruth().f0")
        for k in (0.4, 0.5, 0.6, 0.75, 0.9, 0.97, 1.0, 1.03, 1.1, 1.3, 1.7, 2.2, 2.8):
            vpp = ev(f"""(() => {{ const B = WQLAB.B, f = {f0 * k}, s = B.scope; B.gen.freq = f;
                  s.tdiv = WQBENCH.TDIVS.find(x => x * 10 >= 3 / f); const want = 2 * WQBENCH.cabs(B.solve(f).V('e13'));
                  s.ch[2].vdiv = WQBENCH.VDIVS.find(v => v * 6 >= want); s.acquire(); return s.measure(2).vpp; }})()""")
            pg.click("#dRec")
            ev(f"{type_last}({vpp:.4f})")
        rows = ev("WQLAB.rows.map(r => r.ok)")
        assert all(rows) and len(rows) == 13, rows
        until("WQLAB.st.done.sweep === true", 10)
        pg.click("#dRec")                                                  # a misread value is refused
        ev(f"{type_last}(9.99)")
        assert ev("WQLAB.rows[WQLAB.rows.length - 1].ok") is False
        ev(f"WQLAB.B.gen.freq = {f0}; WQLAB.B.scope.xy = true")
        until("WQLAB.st.done.xy === true", 10)
        t = ev("WQLAB.circuitTruth()")
        for sel, v in (("#rF0", t["f0"]), ("#rFl", t["fl"]), ("#rFh", t["fh"]), ("#rQ", t["f0"] / (t["fh"] - t["fl"]))):
            pg.fill(sel, f"{v:.3f}")
        pg.click("#rChk")
        until("WQLAB.st.done.result === true", 10)
        pg.click("#rRep")
        until("WQLAB.st.done.report === true", 10)
        recs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{L.port}/api/records/E1-4").read())["records"]
        assert any(r["values"].get("task") == "report" and r["values"].get("complete") == 1 for r in recs)
        assert L.errors == []
