"""J1 大学物理·力学热学 on the mechanics and heat bench in a real browser (第 218 轮): the instruments read as a student
reads them, the rows checked against what the instrument really showed, results with the student's own uncertainty,
the report saved — plus the consequence each lab is built around."""
import json
import math

from test_bench_browser import JS, _finish
from test_robot_lab_browser import _Lab

MEJS = """(() => { const o = () => WQMECH.PLUGIN.o;
  window.T.me = (s) => { const M = o().M; for (let k = 0; k < Math.round((s || 0.05) / 0.05); k++) M.step(0.05); o().draw(); return M; };
  window.T.mrow = (cond, s) => { T.me(s == null ? 0.1 : s); const r = T.rec(cond); const x = T.typeAll(r); return { ok: x.ok, why: x.why, vals: x.vals }; };
  // approach an edge turning the drum one way, 1 µm a step, until the crosshair is on it
  window.T.seekEdge = (e, dir) => { const M = o().M, m = M.mod('MI'); for (let k = 0; k < 60000; k++) { if (dir > 0 ? m.st.x >= e - 0.0005 : m.st.x <= e + 0.0005) break; M.moveMicro(m, dir * 0.001); } return m.st; };
  // weigh: weights largest first, then the rider to the best 0.01 g, as a student would
  window.T.weigh = (side) => { const M = o().M, b = M.mod('BAL'), s = b.st; s.rel = false; s.obj = side; s.w = s.w.map(() => 0); s.rider = 0;
    WQMECH.WEIGHTS.forEach((v, i) => { s.w[i] = 1; if (M.balTarget(b) * (side === 'L' ? 1 : -1) < 0) s.w[i] = 0; });
    let best = null; for (let r = 0; r <= 1.0001; r += 0.01) { s.rider = Math.round(r * 100) / 100; const t = Math.abs(M.balTarget(b)); if (!best || t < best.t) best = { t, r: s.rider }; }
    s.rider = best.r; s.rel = true; return M.wsum(b); }; })()"""


def _lab(L):
    ev = L.pg.evaluate
    ev(JS)
    ev(MEJS)
    return ev


def _results(ev, vals, us=None):
    ev("(() => { const v = %s, u = %s; for (const k in v) T.result(k, v[k]); for (const k in u) { const i = document.querySelector(`[data-u=\"${k}\"]`); i.value = u[k]; i.dispatchEvent(new Event('change')); } document.querySelector('#lChk').click(); })()"
       % (json.dumps(vals), json.dumps(us or {})))
    return ev("({ all: WQLAB.GEN.res.checked.all, out: document.querySelector('#lOut').textContent })")


def _sdm(a):
    m = sum(a) / len(a)
    return math.sqrt(sum((x - m) ** 2 for x in a) / (len(a) - 1) / len(a))


def test_j1_1_length_and_mass(tmp_path):
    with _Lab(tmp_path, "J1-1") as L:
        ev = _lab(L)
        dims = {}
        for where in ("od", "id", "h"):
            dims[where] = []
            for pos in range(3):
                ev(f"(() => {{ const s = WQLAB.B.mech.mod('CAL').st; s.where = '{where}'; s.pos = {pos}; s.clamp = true; }})()")
                r = ev(f"T.mrow('{where}')")
                assert r["ok"], (where, pos, r)
                dims[where].append(r["vals"]["c"])
                if where == "od" and pos == 0:
                    # read one vernier division off: refused against what the caliper really showed
                    bad = ev(f"(() => {{ const r = T.rec('od'); T.type(r, 'c', {r['vals']['c'] + 0.02}); return {{ ok: r.ok, why: r.why }}; }})()")
                    assert not bad["ok"] and "不符" in bad["why"], bad
            L.until(f"WQLAB.st.done.{where}3", 20)
        # an open caliper has no reading: the row is refused
        ev("(() => { WQLAB.B.mech.mod('CAL').st.clamp = false; })()")
        assert not ev("T.mrow('od')")["ok"]
        ev("(() => { WQLAB.B.mech.mod('MIC').st.mode = 'zero'; const P = window.WQYOUNG3D && WQYOUNG3D.P; if (P) { P.r3.tape = { L: true, D: true }; P.r3.ruleB = true; P.r3.meter.on = true; } })()")
        r = ev("T.mrow('zero')")
        assert r["ok"], r
        z = r["vals"]["k"]
        # without the ratchet the ball is squeezed: the reading is smaller and the row is refused
        ev("(() => { const s = WQLAB.B.mech.mod('MIC').st; s.mode = 'ball'; s.ratchet = false; s.squeezed = true; })()")
        L.until("WQLAB.st.done.squeeze", 20)
        r0 = ev("T.mrow('ball')")
        assert not r0["ok"]
        balls = []
        for pos in range(3):
            ev(f"(() => {{ const s = WQLAB.B.mech.mod('MIC').st; s.mode = 'ball'; s.ratchet = true; s.pos = {pos}; if (window.WQYOUNG3D && WQYOUNG3D.P) WQYOUNG3D.P.r3.mic.at = 'wire'; }})()")
            r = ev("T.mrow('ball')")
            assert r["ok"], (pos, r)
            balls.append(r["vals"]["k"])
        assert r0["vals"]["k"] < balls[0] - 0.003
        L.until("WQLAB.st.done.b3", 20)
        # the microscope: each place, left edge then right edge, both approached turning the drum forward
        # 第 220 轮: J1-1 is a real-lab page — an unfocused microscope gives no reading; the focus wheel is turned by hand
        if ev("!!window.WQJ1_1 && !!WQJ1_1.P"):
            ev("(() => { const M = WQLAB.B.mech, m = M.mod('MI'); M.moveMicro(m, -1.5); M.moveMicro(m, -0.5); })()")
            e = ev("WQLAB.B.mech.edges(WQLAB.B.mech.mod('MI'))")
            ev(f"T.seekEdge({e[0]}, 1)")
            bad = ev("T.mrow('e1')")
            assert not bad["ok"] and "调焦" in bad["why"], bad
            ev("(() => { const P = WQJ1_1.P; P.S3.act('rm_focus', 'drag', (0.62 - P.r3.foc) / 0.001, 0); })()")
            assert ev("WQJ1_1.P.focusOK()")
        wires = []
        for pos in range(3):
            e = ev(f"(() => {{ const M = WQLAB.B.mech, m = M.mod('MI'); m.st.pos = {pos}; M.moveMicro(m, -1.5); M.moveMicro(m, -0.5); return M.edges(m); }})()")
            ev(f"T.seekEdge({e[0]}, 1)")
            a = ev("T.mrow('e1')")
            assert a["ok"], (pos, a)
            if pos == 1:
                # overshoot the right edge and come back to it: the backlash is in the reading, refused
                ev(f"(() => {{ T.seekEdge({e[1]} + 0.1, 1); T.seekEdge({e[1]}, -1); }})()")
                bad = ev("T.mrow('e2')")
                assert not bad["ok"] and "回程" in bad["why"], bad
                ev(f"(() => {{ T.seekEdge({e[0]} - 0.2, -1); T.seekEdge({e[0]}, 1); }})()")
                a = ev("T.mrow('e1')")
                assert a["ok"], a
            ev(f"T.seekEdge({e[1]}, 1)")
            b = ev("T.mrow('e2')")
            assert b["ok"], (pos, b)
            wires.append(abs(b["vals"]["x"] - a["vals"]["x"]))
        L.until("WQLAB.st.done.e3", 20)
        real = ev("WQLAB.B.mech.sample.wire")
        assert all(abs(w - r) < 0.003 for w, r in zip(wires, real, strict=True)), (wires, real)
        # the balance: level, zero with empty pans, then weigh on both pans
        ev("(() => { const s = WQLAB.B.mech.mod('BAL').st; s.tilt = 0; })()")
        L.until("(T.me(0.2), WQLAB.st.done.level)", 20)
        assert not ev("(() => { T.weigh('L'); return T.mrow('w1', 12); })()")["ok"]     # not zeroed yet
        ev("(() => { const s = WQLAB.B.mech.mod('BAL').st; s.rel = false; s.obj = null; s.w = s.w.map(() => 0); s.rider = 0; s.nut = 0; s.rel = true; })()")
        L.until("(T.me(0.5), WQLAB.st.done.bzero)", 30)
        ev("T.weigh('L')")
        r1 = ev("T.mrow('w1', 12)")
        assert r1["ok"], r1
        ev("T.weigh('R')")
        r2 = ev("T.mrow('w2', 12)")
        assert r2["ok"], r2
        m = math.sqrt(r1["vals"]["w"] * r2["vals"]["w"])
        mass = ev("WQLAB.B.mech.sample.mass")
        assert abs(m - mass) < 0.015, (m, mass)
        # the electronic balance: without taring on the paper the row is refused
        ev("(() => { const s = WQLAB.B.mech.mod('EB').st; s.paper = true; s.obj = true; })()")
        assert not ev("T.mrow('e')")["ok"]
        ev("(() => { const s = WQLAB.B.mech.mod('EB').st; s.obj = false; s.tare = 0.35; s.obj = true; })()")
        re = ev("T.mrow('e')")
        assert re["ok"], re
        D, d, H = dims["od"], dims["id"], dims["h"]
        Dm, dm, Hm = sum(D) / 3, sum(d) / 3, sum(H) / 3
        rho = 4 * m / (math.pi * (Dm ** 2 - dm ** 2) * Hm) * 1000
        uB = 0.02 / math.sqrt(3)
        uc = lambda a: math.hypot(_sdm(a), uB)  # noqa: E731
        rel = math.hypot(2 * Dm * uc(D) / (Dm ** 2 - dm ** 2), 2 * dm * uc(d) / (Dm ** 2 - dm ** 2), uc(H) / Hm, uB / m)
        dball = sum(balls) / 3 - z
        real_ball = ev("WQLAB.B.mech.sample.ball")
        assert abs(dball - sum(real_ball) / 3) < 0.0015, (dball, real_ball)
        # forgetting the micrometer's zero: the ball's diameter is judged wrong
        assert abs(z) >= 0.004, z
        wrong = _results(ev, {"dball": round(sum(balls) / 3, 4)})
        assert not wrong["all"] and "dball" in json.dumps(ev("WQLAB.GEN.res.checked")), wrong
        res = _results(ev, {"rho": round(rho, 4), "m": round(m, 3), "dball": round(dball, 4), "dwire": round(sum(wires) / 3, 4), "me": re["vals"]["e"]},
                       {"rho": round(2 * rel * rho, 4), "dball": round(2 * math.hypot(_sdm(balls), 0.004 / math.sqrt(3)), 4)})
        assert res["all"], res
        _finish(L, ev, "J1-1", 15)


AIRJS = """(() => { const D = WQMECHDYN, M = () => WQLAB.B.mech, m = () => M().mod('AIR');
  window.T.air = (f) => { const s = m().st; if (f) f(s); return s; };
  window.T.run = () => { D.air.launch(M(), m()); if (m().st.run) D.air.finish(M(), m()); WQMECH.PLUGIN.o.draw(); return m().st.run; }; })()"""


def test_j1_2_air_track(tmp_path):
    with _Lab(tmp_path, "J1-2") as L:
        ev = _lab(L)
        ev(AIRJS)
        # pushing with the air off scratches the track
        assert ev("T.run()") is None
        ev("T.air((s) => { s.air = true; })")
        L.until("WQLAB.st.done.air", 20)
        # unlevelled: the row is refused with the bias
        ev("T.air((s) => { s.n = 2; }); T.run()")
        r = ev("T.mrow('f', 0)")
        assert not r["ok"] and "没调平" in r["why"], r
        L.until("WQLAB.st.done.unlevel", 20)
        ev("(() => { WQMECHDYN.air.drift(WQLAB.B.mech, WQLAB.B.mech.mod('AIR')); })()")
        L.until("WQLAB.st.done.drift", 20)
        ev("T.air((s) => { s.tilt = 0; })")
        L.until("WQLAB.st.done.level", 20)
        g, d, s = 9.80, 0.0100, 0.50
        a_of = lambda v: ((d / (v["t2"] / 1000)) ** 2 - (d / (v["t1"] / 1000)) ** 2) / (2 * s)  # noqa: E731
        F, A = [], []
        for n in range(1, 6):
            ev(f"T.air((s) => {{ s.mode = 'force'; s.n = {n}; }}); T.run()")
            r = ev("T.mrow('f', 0)")
            assert r["ok"], (n, r)
            F.append((0.005 + 0.005 * n) * g)
            A.append(a_of(r["vals"]))
        L.until("WQLAB.st.done.f5", 20)
        mf, ma = sum(F) / 5, sum(A) / 5
        k = sum((x - mf) * (y - ma) for x, y in zip(F, A, strict=True)) / sum((x - mf) ** 2 for x in F)
        M1 = ev("T.air().M1")
        assert abs(k - 1 / (M1 + 0.035)) * (M1 + 0.035) < 0.01, (k, M1)
        am = []
        for p in range(4):
            ev(f"T.air((s) => {{ s.mode = 'mass'; s.plates = {p}; }}); T.run()")
            r = ev("T.mrow('m', 0)")
            assert r["ok"], (p, r)
            am.append(a_of(r["vals"]) * (M1 + 0.010 + 0.05 * p) / (0.010 * g))
        L.until("WQLAB.st.done.m4", 20)
        # equal gliders on the spring: glider 1 nearly stops and the row is refused
        ev("T.air((s) => { s.mode = 'spring'; s.p1 = 0; s.p2 = 0; }); T.run()")
        r = ev("T.mrow('el', 0)")
        assert not r["ok"] and "几乎停住" in r["why"], r
        cols = []
        for p1, p2 in ((0, 1), (0, 2)):
            ev(f"T.air((s) => {{ s.p1 = {p1}; s.p2 = {p2}; }}); T.run()")
            r = ev("T.mrow('el', 0)")
            assert r["ok"], r
            R = ev("(() => { const R = T.air().run; return { m1: R.m1, m2: R.m2, g: R.ev.map((e) => e.g), who: R.ev.map((e) => e.who) }; })()")
            v = [d / (r["vals"][c] / 1000) for c in ("t1", "t2", "t3")]
            assert R["who"] == [1, 2, 1] and R["g"][2] == "A", R
            cols.append((R["m1"], R["m2"], v[0], -v[2], v[1]))
        L.until("WQLAB.st.done.el2", 20)
        ev("T.air((s) => { s.mode = 'velcro'; s.p1 = 0; s.p2 = 1; }); T.run()")
        r = ev("T.mrow('in', 0)")
        assert r["ok"], r
        R = ev("(() => { const R = T.air().run; return { m1: R.m1, m2: R.m2 }; })()")
        v0, vv = d / (r["vals"]["t1"] / 1000), d / (r["vals"]["t2"] / 1000)
        lk = 1 - (R["m1"] + R["m2"]) * vv ** 2 / (R["m1"] * v0 ** 2)
        assert abs(lk - R["m2"] / (R["m1"] + R["m2"])) < 0.01, lk
        ev("T.air((s) => { s.mode = 'sensor'; s.p1 = 0; }); T.run()")
        r = ev("T.mrow('sn', 0)")
        assert r["ok"], r
        m1 = ev("T.air().run.m1")
        jr = r["vals"]["j"] / (m1 * (d / (r["vals"]["t1"] / 1000) + d / (r["vals"]["t2"] / 1000)))
        res = _results(ev, {"k": round(k, 4), "am": round(sum(am) / 4, 4),
                            "pr": round(sum((m1_ * v1 + m2 * v2) / (m1_ * v0_) for m1_, m2, v0_, v1, v2 in cols) / 2, 4),
                            "e": round(sum((v2 - v1) / v0_ for _, _, v0_, v1, v2 in cols) / 2, 4), "lk": round(lk, 4), "jr": round(jr, 4)})
        assert res["all"], res
        _finish(L, ev, "J1-2", 12)
        assert "划伤" in ev("WQLAB.GEN.res.report['过程中的损坏']")


ROTJS = """(() => { const D = WQMECHDYN, M = () => WQLAB.B.mech;
  // set up the pendulum, swing it gently (or hard), count the preset periods
  window.T.count = (id, f) => { const m = M().mod(id), s = m.st; if (f) f(s); s.swinging = true; s.phase0 = M().t;
    const P = (id === 'TRI' ? D.tri : D.tor).period(s); Object.assign(s.cnt, { state: 'count', t0: M().t, T: P, key: s.key() }); D.finishCounter(M(), m); return P; };
  window.T.stopwatch = () => { const m = M().mod('TRI'), P = D.tri.period(m.st); D.tri.press(M(), m); M().t += P; D.tri.press(M(), m); return P; }; })()"""


def test_j1_3_moment_of_inertia(tmp_path):
    with _Lab(tmp_path, "J1-3") as L:
        ev = _lab(L)
        ev(ROTJS)
        P2 = 4 * math.pi ** 2
        s = ev("(() => { const s = WQLAB.B.mech.mod('TRI').st; return { m0: s.m0, m1: s.m1, mc: s.mc, R: s.R, r: s.r, H: s.H }; })()")
        Itri = lambda T, m: m * 9.8 * s["R"] * s["r"] * T * T / (P2 * s["H"]) * 1e4  # noqa: E731
        # 第 220 轮: J1-3 is a real-lab page — an unlevelled stand gives no trifilar row; the three foot screws level it
        ev("T.count('TRI', (s) => { s.obj = 'disc'; s.big = false; })")
        bad = ev("T.mrow('t', 0)")
        assert not bad["ok"] and "水平" in bad["why"], bad
        ev("(() => { const P = WQJ1_3.P; ['tri_screw1', 'tri_screw2', 'tri_screw3'].forEach((n, k) => P.S3.act(n, 'drag', -P.r3.lvl[k] / 0.01, 0)); })()")
        assert ev("WQJ1_3.P.levelOK()")
        # the small cylinders put on the lower disc sit on it, symmetric about the axis
        ev(WHERE); ev("(() => { const S = WQJ1_3.P.S3; S.act('tc1', 'click'); S.onFrame(0.02); })()")
        c1, c2, dsk = ev("T.where(WQJ1_3.P.S3, 'tc1')"), ev("T.where(WQJ1_3.P.S3, 'tc2')"), ev("T.where(WQJ1_3.P.S3, 'tri_lower')")
        assert abs((c1[0] + c2[0]) / 2 - (-330)) < 3 and abs(c2[0] - c1[0] - 40) < 3 and abs(c1[2] - 1030) < 5, (c1, c2, dsk)
        ev("(() => { const S = WQJ1_3.P.S3; S.act('tc1', 'click'); S.act('tc1', 'click'); S.act('tc1', 'click'); S.act('tc1', 'click'); })()")
        ev("T.count('TRI', (s) => { s.obj = 'disc'; s.big = false; })")
        r = ev("T.mrow('t', 0)")
        assert r["ok"], r
        Td = r["vals"]["tn"] / 10
        I0 = Itri(Td, s["m0"])
        assert abs(I0 - 0.5 * s["m0"] * 0.08 ** 2 * 1e4) / I0 < 0.003, I0
        L.until("WQLAB.st.done.disc", 20)
        ev("T.count('TRI', (s) => { s.big = true; s.sawBig = true; })")
        bad = ev("T.mrow('t', 0)")
        assert not bad["ok"] and "超过 5°" in bad["why"], bad
        L.until("WQLAB.st.done.big", 20)
        ev("T.count('TRI', (s) => { s.big = false; })")
        ev("T.stopwatch()")
        r = ev("T.mrow('sw', 0)")
        assert r["ok"], r
        swe = 100 * abs(r["vals"]["s"] - Td) / Td
        ev("T.count('TRI', (s) => { s.obj = 'ring'; })")
        r = ev("T.mrow('t', 0)")
        assert r["ok"], r
        Iring = Itri(r["vals"]["tn"] / 10, s["m0"] + s["m1"]) - I0
        xs, ys = [], []
        for xi, d in enumerate((0.02, 0.03, 0.04, 0.05)):
            ev(f"T.count('TRI', (s) => {{ s.obj = 'cyl'; s.xi = {xi}; }})")
            r = ev("T.mrow('t', 0)")
            assert r["ok"], r
            xs.append(d * d)
            ys.append(Itri(r["vals"]["tn"] / 10, s["m0"] + 2 * s["mc"]) * 1e-4)
        L.until("WQLAB.st.done.cyl4", 20)
        lsq = lambda X, Y: sum((x - sum(X) / len(X)) * (y - sum(Y) / len(Y)) for x, y in zip(X, Y, strict=True)) / sum((x - sum(X) / len(X)) ** 2 for x in X)  # noqa: E731
        mc2 = lsq(xs, ys)
        assert abs(mc2 - 2 * s["mc"]) / mc2 < 0.01, (mc2, s["mc"])
        q = ev("(() => { const s = WQLAB.B.mech.mod('TOR').st; return { mcy: s.mcy, k: s.k }; })()")
        T = {}
        for obj in ("tray", "cyl", "sphere"):
            ev(f"T.count('TOR', (s) => {{ s.obj = '{obj}'; }})")
            r = ev("T.mrow('k', 0)")
            assert r["ok"], (obj, r)
            T[obj] = r["vals"]["kn"] / 10
        K = P2 * (q["mcy"] * 0.1 ** 2 / 8) / (T["cyl"] ** 2 - T["tray"] ** 2)
        assert abs(K / q["k"] - 1) < 0.005, (K, q)
        xs, ys = [], []
        for xi, x in enumerate((0.05, 0.10, 0.15, 0.20, 0.25)):
            ev(f"T.count('TOR', (s) => {{ s.obj = 'rod'; s.xi = {xi}; }})")
            r = ev("T.mrow('k', 0)")
            assert r["ok"], r
            xs.append(x * x)
            ys.append((r["vals"]["kn"] / 10) ** 2)
        L.until("WQLAB.st.done.rod5", 20)
        res = _results(ev, {"I0": round(I0, 4), "Iring": round(Iring, 4), "mc2": round(mc2, 5), "swe": round(swe, 2), "K": round(K, 6),
                            "Isph": round(K * T["sphere"] ** 2 / P2 * 1e4, 4), "msl": round(lsq(xs, ys) * K / (2 * P2), 5)})
        assert res["all"], res
        _finish(L, ev, "J1-3", 12)


YJS = """(() => { const D = WQMECHDYN, M = () => WQLAB.B.mech, m = () => M().mod('YNG');
  window.T.y = (what, knock) => { const s = m().st; if (what === '+') D.yng.add(M(), m(), !!knock); else if (what === '-') D.yng.remove(M(), m());
    else if (what === 'pre') { s.pre = !s.pre; s.era++; } else if (what === 'zero') s.zeroed = true; return { i: s.i, era: s.era }; }; })()"""


# 第 219 轮: J1-4 is the real-lab page — the apparatus is set up with the student's hands (level, platform, lever, telescope)
R3SETUP = """(() => { const P = WQYOUNG3D.P, S = P.S3, r = P.r3, O = WQYOUNG3D.OPT, knob = { point: { x: 0.15, y: 0, z: 0 } };
  ['screw_foot_f', 'screw_foot_l', 'screw_foot_r'].forEach((n, k) => S.act(n, 'drag', -r.lvl[k] / 0.01, 0));
  S.act('plat_lock', 'click', 0, 0, knob); S.act('plat_lock', 'drag', 0, r.plat / 0.02); S.act('plat_lock', 'click', 0, 0, knob);
  S.act('lever', 'click'); S.act('mirror', 'drag', 0, -r.mirror / 0.01);
  S.act('tel_tube', 'drag', -r.tel.yaw / 0.04, (r.tel.pitch - O.AIM_PITCH) / 0.025);
  S.act('tel_eye', 'drag', (O.EYE - r.tel.eye) / 0.002, 0); S.act('tel_focus', 'drag', (O.FOC - r.tel.foc) / 0.001, 0);
  if (!r.tel.lock) S.act('tel_lock', 'click');
  return P.optics(); })()"""


def test_j1_4_youngs_modulus(tmp_path):
    with _Lab(tmp_path, "J1-4") as L:
        ev = _lab(L)
        ev(YJS)
        # before the apparatus is set up the telescope shows no scale: the reading is refused, saying what is wrong
        bad = ev("T.mrow('up', 0)")
        assert not bad["ok"] and bad["why"], bad
        o = ev(R3SETUP)
        assert o["ok"], o
        raw = []
        for i in range(4):
            r = ev("T.mrow('up', 0)")
            assert r["ok"], (i, r)
            raw.append(r["vals"]["n"])
            if i < 3:
                ev("T.y('+')")
        assert raw[1] - raw[0] > raw[3] - raw[2], raw          # straightening the wire: the first increment is the biggest
        L.until("WQLAB.st.done.nopre", 20)
        for _ in range(3):
            ev("T.y('-')")
        ev("T.y('pre')")
        L.until("WQLAB.st.done.pre", 20)
        # the knock: a new series, and its first reading without a zero-load reading is refused
        r0 = ev("T.mrow('up', 0)")
        assert r0["ok"], r0
        ev("T.y('+', true)")
        L.until("WQLAB.st.done.bump", 20)
        bad = ev("T.mrow('up', 0)")
        assert not bad["ok"] and "零载荷" in bad["why"], bad
        ev("T.y('-')")
        up, dn = {}, {}
        for i in range(8):
            r = ev("T.mrow('up', 0)")
            assert r["ok"], (i, r)
            up[i] = r["vals"]["n"]
            if i < 7:
                ev("T.y('+')")
        L.until("WQLAB.st.done.up8", 20)
        for i in range(7, -1, -1):
            r = ev("T.mrow('down', 0)")
            assert r["ok"], (i, r)
            dn[i] = r["vals"]["n"]
            if i > 0:
                ev("T.y('-')")
        L.until("WQLAB.st.done.down8", 20)
        nb = [(up[i] + dn[i]) / 2 for i in range(8)]
        dn4 = sum(nb[i + 4] - nb[i] for i in range(4)) / 4
        ev("(() => { WQLAB.B.mech.mod('MIC').st.mode = 'zero'; const P = window.WQYOUNG3D && WQYOUNG3D.P; if (P) { P.r3.tape = { L: true, D: true }; P.r3.ruleB = true; P.r3.meter.on = true; } })()")
        z = ev("T.mrow('zero', 0)")["vals"]["k"]
        dw = []
        for pos in range(3):
            ev(f"(() => {{ const s = WQLAB.B.mech.mod('MIC').st; s.mode = 'ball'; s.ratchet = true; s.pos = {pos}; if (window.WQYOUNG3D && WQYOUNG3D.P) WQYOUNG3D.P.r3.mic.at = 'wire'; }})()")
            r = ev("T.mrow('dw', 0)")
            assert r["ok"], r
            dw.append(r["vals"]["k"])
        L.until("WQLAB.st.done.d3", 20)
        d = sum(dw) / 3 - z
        lens = {}
        for w in ("L", "D", "b"):
            ev(f"(() => {{ WQLAB.B.mech.mod('RUL').st.what = '{w}'; }})()")
            r = ev("T.mrow('len', 0)")
            assert r["ok"], r
            lens[w] = r["vals"]["l"]
        L.until("WQLAB.st.done.len3", 20)
        # the strain gauge: not zeroed → refused
        ev("T.y('+'); T.y('+')")
        assert not ev("T.mrow('sg', 0)")["ok"]
        ev("T.y('-'); T.y('-'); T.y('zero')")
        xs, ys = [], []
        A = math.pi * (d / 1000) ** 2 / 4
        for i in range(1, 8):
            ev("T.y('+')")
            if i in (2, 4, 6, 7):
                r = ev("T.mrow('sg', 0)")
                assert r["ok"], r
                xs.append(r["vals"]["e"] * 1e-6)
                ys.append(i * 9.8 / A)
        L.until("WQLAB.st.done.sg4", 20)
        mx, my = sum(xs) / 4, sum(ys) / 4
        esg = sum((x - mx) * (y - my) for x, y in zip(xs, ys, strict=True)) / sum((x - mx) ** 2 for x in xs) / 1e11
        E = 8 * 4 * 9.8 * (lens["L"] / 1000) * (lens["D"] / 1000) / (math.pi * (d / 1000) ** 2 * (lens["b"] / 1000) * (dn4 / 1000)) / 1e11
        Et = ev("WQLAB.B.mech.mod('YNG').st.E") / 1e11
        assert abs(E / Et - 1) < 0.01 and abs(esg / Et - 1) < 0.01, (E, esg, Et)
        res = _results(ev, {"dn": round(dn4, 4), "d": round(d, 4), "E": round(E, 4), "Esg": round(esg, 4)})
        assert res["all"], res
        _finish(L, ev, "J1-4", 13)


SONJS = """(() => { const D = WQMECHDYN, M = () => WQLAB.B.mech, m = () => M().mod('SON');
  // set the load, then step the wedge (or the frequency) the way a student does: coarse, then 0.2 mm (0.1 Hz) to the largest swing
  window.T.son = (f) => { const s = m().st; if (f) f(s); return s; };
  window.T.seekL = (n) => { const s = m().st, half = D.son.v(s) / (2 * s.f); s.L = Math.round((n * half - 0.004) / 0.001) * 0.001; let best = null;
    for (let k = 0; k < 60; k++) { const a = D.son.amp(s).a; if (!best || a > best.a) best = { a, L: s.L }; s.L = Math.round((s.L + 0.0002) * 1e4) / 1e4; }
    s.L = best.L; return D.son.amp(s); };
  window.T.seekF = (n) => { const s = m().st, f0 = n * D.son.v(s) / (2 * s.L); s.f = Math.round((f0 - 3) * 10) / 10; let best = null;
    for (let k = 0; k < 60; k++) { const a = D.son.amp(s).a; if (!best || a > best.a) best = { a, f: s.f }; s.f = Math.round((s.f + 0.1) * 10) / 10; }
    s.f = best.f; return D.son.amp(s); }; })()"""


def test_j1_5_sonometer(tmp_path):
    with _Lab(tmp_path, "J1-5") as L:
        ev = _lab(L)
        ev(SONJS)
        f0 = 200.0
        L.until("WQLAB.st.done.m05", 20)
        ln = {0.5: {}, 1.0: {}}
        # off resonance: refused
        ev("T.son((s) => { s.L = 0.30; })")
        assert not ev("T.mrow('ln', 0)")["ok"]
        for n in range(1, 5):
            a = ev(f"T.seekL({n})")
            assert a["n"] == n and a["a"] >= 0.9, a
            if n == 3:
                L.until("WQLAB.st.done.nodes", 20)
            r = ev("T.mrow('ln', 0)")
            assert r["ok"], (n, r)
            ln[0.5][n] = r["vals"]["L"] / 1000
        L.until("WQLAB.st.done.ln4", 20)
        ev("T.son((s) => { s.M = 1.0; })")
        for n in range(1, 4):
            ev(f"T.seekL({n})")
            r = ev("T.mrow('ln', 0)")
            assert r["ok"], (n, r)
            ln[1.0][n] = r["vals"]["L"] / 1000
        L.until("WQLAB.st.done.ln3b", 20)

        def lsq(X, Y):
            mx, my = sum(X) / len(X), sum(Y) / len(Y)
            return sum((x - mx) * (y - my) for x, y in zip(X, Y, strict=True)) / sum((x - mx) ** 2 for x in X)
        l1 = 2 * lsq(list(ln[0.5]), list(ln[0.5].values()))
        l2 = 2 * lsq(list(ln[1.0]), list(ln[1.0].values()))
        mu = ev("T.son().mu")
        assert abs(f0 * l1 / math.sqrt(0.5 * 9.8 / mu) - 1) < 0.004, (l1, mu)
        xs, ys = [], []
        for M_ in (0.5, 1.0, 1.5, 2.0, 2.5):
            ev(f"T.son((s) => {{ s.M = {M_}; }})")
            a = ev("T.seekL(1)")
            r = ev("T.mrow('tm', 0)")
            assert r["ok"], (M_, r)
            xs.append(M_ * 9.8)
            ys.append((2 * f0 * r["vals"]["L"] / 1000 / a["n"]) ** 2)
        L.until("WQLAB.st.done.tm5", 20)
        mu_m = 1000 / lsq(xs, ys)
        assert abs(mu_m / (mu * 1000) - 1) < 0.01, (mu_m, mu)
        # overload: the string breaks (and goes into the report)
        ev("(() => { const M = WQLAB.B.mech, m = M.mod('SON'); m.st.M = 5.0; WQMECHDYN.son.setM(M, m, 5.5); })()")
        assert ev("T.son().broken")
        ev("T.son((s) => { s.broken = false; s.M = 0.5; s.gen = true; s.sawGen = true; s.L = 0.60; })")
        L.until("WQLAB.st.done.gen", 20)
        vg = []
        for n, Ls in ((2, 0.60), (3, 0.60), (2, 0.50)):
            ev(f"T.son((s) => {{ s.L = {Ls}; }})")
            ev(f"T.seekF({n})")
            r = ev("T.mrow('fr', 0)")
            assert r["ok"], (n, r)
            vg.append(2 * Ls * r["vals"]["f"] / n)
        L.until("WQLAB.st.done.fr3", 20)
        res = _results(ev, {"lam": round(l1, 5), "v1": round(f0 * l1, 3), "vr": round(l2 / l1, 4), "mu": round(mu_m, 5), "vg": round(sum(vg) / 3, 3)})
        assert res["all"], res
        _finish(L, ev, "J1-5", 10)
        assert "弦断" in ev("WQLAB.GEN.res.report['过程中的损坏']")


KJS = """(() => { const D = WQMECHDYN, M = () => WQLAB.B.mech, m = () => M().mod('KAT');
  window.T.kat = (f) => { const s = m().st; if (f) f(s); return s; };
  window.T.kcount = (N) => { const s = m().st; s.bal = false; s.swinging = true; s.phase0 = M().t; s.cnt.N = N || 10;
    Object.assign(s.cnt, { state: 'count', t0: M().t, T: D.kat.period(s), key: s.key() }); D.kat.finish(M(), m()); return s.cnt.total; }; })()"""


def test_j1_9_kater_pendulum(tmp_path):
    with _Lab(tmp_path, "J1-9") as L:
        ev = _lab(L)
        ev(KJS)
        a, b = ev("T.kcount(10)"), ev("T.kcount(10)")
        assert a != b
        assert not ev("T.mrow('p', 0)")["ok"]                         # askew: refused
        L.until("WQLAB.st.done.askew", 20)
        ev("T.kat((s) => { s.askew = false; })")
        L.until("WQLAB.st.done.square", 20)
        ev("T.kat((s) => { s.big = true; s.sawBig = true; }); T.kcount(10)")
        bad = ev("T.mrow('p', 0)")
        assert not bad["ok"] and "10°" in bad["why"], bad
        L.until("WQLAB.st.done.big", 20)
        ev("T.kat((s) => { s.big = false; })")

        def pair(zm, N=10):
            out = {}
            for edge in (1, 2):
                ev(f"T.kat((s) => {{ s.zm = {zm}; s.edge = {edge}; s.askew = false; }}); T.kcount({N})")
                r = ev("T.mrow('p', 0)")
                assert r["ok"], (zm, edge, r)
                out[edge] = r["vals"]["t"] / N
            return out
        # a student's search: two positions, then the secant rule on the period difference, then 0.2 mm steps
        za, zb = 0.80, 0.90
        pa, pb = pair(za), pair(zb)
        L.until("WQLAB.st.done.t2", 20)
        for _ in range(12):
            da, db = pa[1] - pa[2], pb[1] - pb[2]
            if abs(db) < 1e-3:
                break
            zc_ = round(round((zb - db * (zb - za) / (db - da)) / 0.0002) * 0.0002, 4)
            if zc_ == zb:
                zc_ = round(zb + (0.0002 if db * (db - da) / (zb - za) < 0 else -0.0002), 4)
            za, pa, zb, pb = zb, pb, zc_, pair(zc_)
        z = zb
        L.until("WQLAB.st.done.adjust", 20)
        p = pair(z, 50)
        L.until("WQLAB.st.done.t50", 20)
        ev("T.kat((s) => { s.bal = true; })")
        rz = ev("T.mrow('zc', 0)")
        assert rz["ok"], rz
        # 第 220 轮: J1-9 is a real-lab page — L is read on the height gauge: zeroed on the upper knife edge, read on the lower
        bad = ev("T.mrow('lk', 0)")
        assert not bad["ok"] and "测高仪" in bad["why"], bad
        ev("(() => { T.kat((s) => { s.bal = false; }); const S = WQJ1_9.P.S3; S.act('hg_slide', 'click'); S.act('hg_slide', 'click'); })()")
        rl = ev("T.mrow('lk', 0)")
        assert rl["ok"], rl
        T1, T2, Lm, h1 = p[1], p[2], rl["vals"]["l"] / 1000, rz["vals"]["z"] / 1000 - 0.150
        g = 8 * math.pi ** 2 / ((T1 ** 2 + T2 ** 2) / Lm + (T1 ** 2 - T2 ** 2) / (2 * h1 - Lm))
        gt = ev("T.kat().g")
        assert abs(g / gt - 1) < 3e-4, (g, gt)                      # 2° swing leaves ~1.5e-4
        gs = 4 * math.pi ** 2 * Lm / ((T1 + T2) / 2) ** 2
        res = _results(ev, {"T1": round(T1, 6), "T2": round(T2, 6), "gs": round(gs, 5), "g": round(g, 5)})
        assert res["all"], res
        _finish(L, ev, "J1-9", 12)


VJS = """(() => { const D = WQMECHDYN, M = () => WQLAB.B.mech, m = () => M().mod('VIS');
  window.T.vis = (f) => { const s = m().st; if (f) f(s);
    const P = window.WQJ1_6 && WQJ1_6.P; if (P) { P.r3.setT = P.r3.Tact = s.T; }      // 第 220 轮: the water bath set and settled (the by-hand test turns its knob)
    return s; };
  window.T.drop = () => { D.vis.drop(M(), m()); D.vis.finish(M(), m()); return m().st.run; }; })()"""


def test_j1_6_falling_ball(tmp_path):
    with _Lab(tmp_path, "J1-6") as L:
        ev = _lab(L)
        ev(VJS)
        ev("(() => { WQLAB.B.mech.mod('MIC').st.mode = 'zero'; const P = window.WQYOUNG3D && WQYOUNG3D.P; if (P) { P.r3.tape = { L: true, D: true }; P.r3.ruleB = true; P.r3.meter.on = true; } })()")
        z = ev("T.mrow('zero', 0)")["vals"]["k"]
        d = {}
        for b in (1, 2):
            ks = []
            for pos in range(3):
                ev(f"(() => {{ T.vis((s) => {{ s.ball = {b}; }}); const s = WQLAB.B.mech.mod('MIC').st; s.mode = 'ball'; s.ratchet = true; s.pos = {pos}; if (window.WQYOUNG3D && WQYOUNG3D.P) WQYOUNG3D.P.r3.mic.at = 'wire'; }})()")
                r = ev("T.mrow('bd', 0)")
                assert r["ok"], r
                ks.append(r["vals"]["k"])
            d[b] = (sum(ks) / 3 - z) / 1000
        L.until("WQLAB.st.done.bd2", 20)
        ev("T.vis((s) => { s.ai = 0; }); T.drop()")
        bad = ev("T.mrow('ft', 0)")
        assert not bad["ok"] and "20 mm" in bad["why"], bad
        L.until("WQLAB.st.done.near", 20)
        ev("T.vis((s) => { s.ai = 2; s.wall = true; }); T.drop()")
        bad = ev("T.mrow('ft', 0)")
        assert not bad["ok"] and "管壁" in bad["why"], bad
        L.until("WQLAB.st.done.wall", 20)
        ev("T.vis((s) => { s.wall = false; s.laser = true; }); T.drop()")
        L.until("(T.me(0.1), WQLAB.st.done.laser)", 20)
        ev("T.vis((s) => { s.laser = false; })")

        def eta(liq, T, b, corr=True):
            ev(f"T.vis((s) => {{ s.liq = '{liq}'; s.T = {T}; s.ball = {b}; s.ai = 1; }}); T.drop()")
            r = ev("T.mrow('ft', 0)")
            assert r["ok"], (liq, T, b, r)
            rho = ev("WQMECHDYN.vis.rho(T.vis())")
            return lambda c: (7800 - rho) * 9.8 * d[b] ** 2 * r["vals"]["t"] / (18 * 0.2 * (1 + 2.4 * d[b] / 0.04 if c else 1))
        e1, e2 = eta("gear", 20, 1), eta("gear", 20, 2)
        L.until("WQLAB.st.done.f2", 20)
        e30 = eta("gear", 30, 2)
        L.until("WQLAB.st.done.f30", 20)
        eg = eta("gly", 20, 1)
        L.until("WQLAB.st.done.fg", 20)
        true20 = ev("T.vis((s) => { s.liq = 'gear'; s.T = 20; }).eta.gear")
        assert abs((e1(True) + e2(True)) / 2 / true20 - 1) < 0.01, ((e1(True) + e2(True)) / 2, true20)
        res = _results(ev, {"e20": round((e1(True) + e2(True)) / 2, 5), "e20n": round((e1(False) + e2(False)) / 2, 5), "e30": round(e30(True), 5), "eg": round(eg(True), 5)})
        assert res["all"], res
        _finish(L, ev, "J1-6", 11)


CJS = """(() => { const D = WQMECHDYN, M = () => WQLAB.B.mech, m = () => M().mod('CAL');
  window.T.cal = (f) => { const s = m().st; if (f) f(s); return s; };
  window.T.cdo = (what) => { const s = m().st; if (what === 'water') D.cal.addWater(M(), m()); else if (what === 'drop') D.cal.drop(M(), m(), false);
    else if (what === 'slow') D.cal.drop(M(), m(), true); else if (what === 'reset') D.cal.reset(M(), m()); return s.clock; }; })()"""


def _fit_at(pts, t):
    n = len(pts)
    mx, my = sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n
    k = sum((p[0] - mx) * (p[1] - my) for p in pts) / sum((p[0] - mx) ** 2 for p in pts)
    return my + k * (t - mx)


def test_j1_7_specific_heat(tmp_path):
    with _Lab(tmp_path, "J1-7") as L:
        ev = _lab(L)
        ev(CJS)
        w = {}
        ev("T.cal((s) => { s.weigh = 'cup'; })")
        w["cup"] = ev("T.mrow('wt', 0)")["vals"]["w"]
        ev("T.cdo('water'); T.cal((s) => { s.weigh = 'cupw'; })")
        w["cupw"] = ev("T.mrow('wt', 0)")["vals"]["w"]
        ev("T.cal((s) => { s.weigh = 'samp'; })")
        w["samp"] = ev("T.mrow('wt', 0)")["vals"]["w"]
        L.until("WQLAB.st.done.samp", 20)
        # a first try dropped slowly: its readings are refused; pour away and start again
        ev("T.cal((s) => { s.weigh = null; s.heat = true; }); T.me(300)")
        ev("T.cal((s) => { s.clock = 0; }); T.me(20); T.cdo('slow')")
        bad = ev("T.mrow('tp', 10)")
        assert not bad["ok"] and "投样品用了" in bad["why"], bad
        ev("T.cdo('reset'); T.cdo('water'); T.cal((s) => { s.weigh = 'cupw'; })")
        w["cupw"] = ev("T.mrow('wt', 0)")["vals"]["w"]
        ev("T.cal((s) => { s.weigh = null; s.heat = true; s.daq = true; s.sawDaq = true; }); T.me(300)")
        L.until("WQLAB.st.done.heat", 20)
        tb = ev("T.mrow('tb', 0)")["vals"]["b"]
        ev("T.cal((s) => { s.clock = 0; s.log = []; })")
        pre, post = [], []
        for _ in range(4):
            r = ev("T.mrow('tp', 15)")
            assert r["ok"], r
            pre.append((ev("T.cal().clock"), r["vals"]["T"]))
        L.until("WQLAB.st.done.pre3", 20)
        t0 = ev("T.cdo('drop')")
        L.until("WQLAB.st.done.drop", 20)
        for _ in range(20):
            r = ev("T.mrow('tp', 15)")
            assert r["ok"], r
            post.append((ev("T.cal().clock"), r["vals"]["T"]))
        L.until("WQLAB.st.done.post", 20)
        L.until("WQLAB.st.done.daq", 20)
        t1 = _fit_at(pre, t0)
        tf = _fit_at([p for p in post if p[0] - t0 >= 120], t0)
        mw, mc, ms = w["cupw"] - w["cup"], w["cup"], w["samp"]

        def cc(T):
            return (mw * 4.18 + mc * 0.9) * (T - t1) / (ms * (tb - T))
        c, cn = cc(tf), cc(max(p[1] for p in post))
        ctrue = ev("T.cal().c.cu")
        assert abs(c / ctrue - 1) < 0.015 and cn < c, (c, cn, ctrue)
        res = _results(ev, {"t1": round(t1, 3), "tf": round(tf, 3), "c": round(c, 5), "cn": round(cn, 5)})
        assert res["all"], res
        _finish(L, ev, "J1-7", 11)


NJS = """(() => { const D = WQMECHDYN, M = () => WQLAB.B.mech, m = () => M().mod('CON');
  window.T.con = (f) => { const s = m().st; if (f) f(s); return s; };
  window.T.run = (sec) => { for (let i = 0; i < sec; i++) M().step(1 / m().st.fast); return m().st.clock; }; })()"""


def test_j1_8_conductivity(tmp_path):
    with _Lab(tmp_path, "J1-8") as L:
        ev = _lab(L)
        ev(NJS)
        ev("T.con((s) => { s.pressed = true; s.heat = true; s.daq = true; s.sawDaq = true; })")
        L.until("WQLAB.st.done.press && WQLAB.st.done.heat && WQLAB.st.done.daq", 20)
        ev("T.run(1200)")
        bad = ev("T.mrow('st', 0)")
        assert not bad["ok"] and "稳态" in bad["why"], bad
        L.until("WQLAB.st.done.early", 20)
        ev("T.run(7000)")
        L.until("WQLAB.st.done.steady", 20)
        r = ev("T.mrow('st', 0)")
        assert r["ok"], r
        e1, e2 = r["vals"]["e1"], r["vals"]["e2"]
        assert 2 < e1 < 4 and 1 < e2 < 3, (e1, e2)          # typed in mV (the instrument reports volts)
        ev(f"(() => {{ const s = T.con((s) => {{ s.phase = 'reheat'; }}); for (let i = 0; i < 4000 && WQMECHDYN.con.E(s, 'e2') < {e2} + 0.4; i++) WQLAB.B.mech.step(1); }})()")
        L.until("WQLAB.st.done.reheat", 20)
        ev("T.con((s) => { s.phase = 'cool'; s.cooled = true; s.coolStart = s.clock; })")
        pts = []
        for _ in range(60):
            ev("T.run(30)")
            r = ev("T.mrow('cl', 0)")
            assert r["ok"], r
            pts.append((ev("T.con().clock"), r["vals"]["e"]))
            if r["vals"]["e"] < e2 - 0.3:
                break
        L.until("WQLAB.st.done.cl8", 20)
        near = [p for p in pts if abs(p[1] - e2) <= 0.15]
        n = len(near)
        mx, my = sum(p[0] for p in near) / n, sum(p[1] for p in near) / n
        rate = -sum((p[0] - mx) * (p[1] - my) for p in near) / sum((p[0] - mx) ** 2 for p in near)
        s = ev("(() => { const s = T.con(); return { mp: s.mp, lam: s.lam }; })()")
        lam = s["mp"] * 385 * rate * (0.065 + 0.014) / (0.13 + 0.014) * 0.008 / ((e1 - e2) * math.pi * 0.065 ** 2)
        assert abs(lam / s["lam"] - 1) < 0.05, (lam, s)
        res = _results(ev, {"e1": e1, "e2": e2, "rate": round(rate, 7), "lam": round(lam, 5)})
        assert res["all"], res
        _finish(L, ev, "J1-8", 10)


def test_j1_4_real_lab_by_hand(tmp_path):
    """第 219 轮: every step by the parts themselves — no step buttons. What each hand does shows in the state and in
    the rows the record accepts or refuses."""
    with _Lab(tmp_path, "J1-4") as L:
        ev = _lab(L)
        ev(YJS)
        # a lever put on a platform that is far off the chuck top falls over
        st = ev("(() => { const P = WQYOUNG3D.P, r = P.r3; r.plat = 5; P.S3.act('lever', 'click'); return r.lever; })()")
        assert st == "fallen"
        ev("(() => { const P = WQYOUNG3D.P; P.S3.act('lever', 'click'); P.r3.plat = 0.0; })()")
        o = ev(R3SETUP)
        assert o["ok"], o
        # an unlocked telescope sinks and the reading is refused
        ev("WQYOUNG3D.P.S3.act('tel_lock', 'click')")
        bad = ev("T.mrow('up', 0)")
        assert not bad["ok"] and "锁紧" in bad["why"], bad
        ev("(() => { const r = WQYOUNG3D.P.r3; WQYOUNG3D.P.S3.act('tel_lock', 'click'); r.tel.sink = 0; })()")
        # preload, then weights laid on gently (a click) and one dropped on (a quick drag): the knock is recorded
        ev("WQYOUNG3D.P.S3.act('preload', 'click')")
        assert ev("WQLAB.B.mech.mod('YNG').st.pre")
        n0 = ev("T.mrow('up', 0)")
        assert n0["ok"], n0
        ev("WQYOUNG3D.P.S3.act('w0', 'click')")
        assert ev("[WQLAB.B.mech.mod('YNG').st.i, WQYOUNG3D.P.r3.tray.length]") == [1, 1]
        n1 = ev("T.mrow('up', 0)")
        assert n1["ok"] and n1["vals"]["n"] > n0["vals"]["n"], (n0, n1)
        assert ev("WQYOUNG3D.P.S3.lastSound") == "clunk"
        ev("WQYOUNG3D.P.S3.act('w1', 'drag', 0, 0)")
        assert ev("WQLAB.B.mech.mod('YNG').st.bumps") > 0
        assert ev("WQYOUNG3D.P.S3.lastSound") == "knock"  # a dropped weight sounds different from one laid on
        L.until("WQLAB.st.done.bump", 20)
        # the micrometer: picked up, put on the middle of the wire, the thimble turned straight onto it squeezes it
        ev("(() => { const S = WQYOUNG3D.P.S3; S.act('mic', 'click'); S.act('wire', 'click', 0, 0, { point: { x: 0, y: 1.46, z: 0 } }); })()")
        assert ev("WQYOUNG3D.P.r3.mic.at") == "wire"
        ev("WQYOUNG3D.P.S3.act('mic_thimble', 'drag', -2000, 0, { ratchet: false })")
        bad = ev("T.mrow('dw', 0)")
        assert not bad["ok"] and "棘轮" in bad["why"], bad
        ev("(() => { const S = WQYOUNG3D.P.S3; S.act('mic_thimble', 'drag', 250, 0, { ratchet: false }); S.act('mic_thimble', 'drag', -2000, 0, { ratchet: true }); })()")
        ok = ev("T.mrow('dw', 0)")
        assert ok["ok"], ok
        assert ev("WQYOUNG3D.P.S3.lastSound") == "ratchet"
        # the tape: pulled from the upper chuck to the chuck below, the length row is then accepted
        assert not ev("(() => { WQLAB.B.mech.mod('RUL').st.what = 'L'; return T.mrow('len', 0); })()")["ok"]
        ev("(() => { const S = WQYOUNG3D.P.S3; S.act('tape', 'click'); S.act('tape_L', 'click'); S.act('tape_L', 'click'); })()")
        assert ev("T.mrow('len', 0)")["ok"]
        # the strain meter: off → refused; on → accepted once zeroed
        bad = ev("T.mrow('sg', 0)")
        assert not bad["ok"] and "电源" in bad["why"], bad
        assert ev("(() => { WQYOUNG3D.P.S3.act('meter_power', 'click'); return WQYOUNG3D.P.r3.meter.on; })()")


FAULTJS = """(() => { const P = () => WQYOUNG3D.P;
  window.T.run3 = (sec) => { const S = P().S3; S.manual = true; for (let k = 0; k < Math.round(sec * 30); k++) S.onFrame(1 / 30); S.step(1 / 30); };
  window.T.n3 = () => P().optics().n;
  window.T.only = (f) => { const r = P().r3; r.faults = { [f]: 'on' }; }; })()"""


def test_j1_4_modes_and_faults(tmp_path):
    """第 219 轮: 练习 / 考核 hide faults in the apparatus; each shows in what the student sees and is fixed by hand."""
    with _Lab(tmp_path, "J1-4") as L:
        ev = _lab(L)
        ev(YJS)
        ev(FAULTJS)
        # learning mode: the arrow points at what to touch next, no faults
        assert ev("(() => { WQYOUNG3D.P.S3.step(0.1); return [WQYOUNG3D.P.r3.mode, Object.keys(WQYOUNG3D.P.r3.faults).length]; })()") == ["learn", 0]
        # exam: two faults, the refusal no longer says which knob
        ev("document.querySelectorAll('.r3-modes button')[2].click()")
        assert ev("Object.keys(WQYOUNG3D.P.r3.faults).length") == 2
        bad = ev("T.mrow('up', 0)")
        assert not bad["ok"] and "还没调好" in bad["why"], bad
        assert ev("WQLAB.GEN.tasks ? 1 : 1")
        # practice: one fault
        ev("document.querySelectorAll('.r3-modes button')[1].click()")
        assert ev("Object.keys(WQYOUNG3D.P.r3.faults).length") == 1
        o = ev(R3SETUP)
        assert o["ok"], o
        # 1 the mirror screw loose: the mirror tips by itself; a click on it tightens the screw
        ev("T.only('mirror')")
        m0 = ev("WQYOUNG3D.P.r3.mirror"); ev("T.run3(5)")
        assert ev("WQYOUNG3D.P.r3.mirror") - m0 > 0.2
        ev("WQYOUNG3D.P.S3.act('mirror', 'click')")
        assert ev("WQYOUNG3D.P.r3.faults.mirror") == "fixed"
        ev(R3SETUP.replace("S.act('lever', 'click'); ", ""))
        # 2 the telescope lock not home: loaded, the tube sinks though locked; a turn of the knob fixes it
        ev("T.only('lock'); WQYOUNG3D.P.S3.act('preload', 'click'); WQYOUNG3D.P.S3.act('w0', 'click')")
        ev("T.run3(5)")
        assert ev("WQYOUNG3D.P.r3.tel.sink") > 0.05
        ev("(() => { const P = WQYOUNG3D.P; P.S3.act('tel_lock', 'drag', 60, 0); P.r3.tel.sink = 0; })()")
        assert ev("WQYOUNG3D.P.r3.faults.lock") == "fixed"
        # 3 the upper chuck slipping: the reading creeps up under load; tightening the chuck fixes it and starts a new series
        ev("T.only('chuck')")
        n0 = ev("T.n3()"); era = ev("WQLAB.B.mech.mod('YNG').st.era"); ev("T.run3(5)")
        assert ev("T.n3()") - n0 > 0.03
        ev("WQYOUNG3D.P.S3.act('chuck', 'click', 0, 0, { point: { x: 0, y: 1.80, z: 0 } })")
        assert ev("WQYOUNG3D.P.r3.faults.chuck") == "fixed" and ev("WQLAB.B.mech.mod('YNG').st.era") > era
        # 4 the rear foot on the platform: the reading hardly moves with load; lifting and re-placing the lever fixes it
        ev("(() => { T.only('foot'); const P = WQYOUNG3D.P; P.r3.footTried = false; P.r3.footOff = false; P.S3.act('lever', 'click'); P.S3.act('lever', 'click'); })()")
        assert ev("WQYOUNG3D.P.r3.footOff"), ev("[WQYOUNG3D.P.r3.lever, WQYOUNG3D.P.r3.plat, JSON.stringify(WQYOUNG3D.P.r3.faults), WQYOUNG3D.P.r3.footTried]")
        a = ev("T.n3()"); ev("WQYOUNG3D.P.S3.act('w1', 'click')"); b = ev("T.n3()")
        ev("(() => { const P = WQYOUNG3D.P; P.S3.act('lever', 'click'); P.S3.act('lever', 'click'); })()")
        c = ev("T.n3()"); ev("WQYOUNG3D.P.S3.act('w1', 'click')"); d = ev("T.n3()")
        assert abs(b - a) < 0.2 * abs(c - d), (a, b, c, d)
        assert ev("WQYOUNG3D.P.r3.faults.foot") == "fixed"
        # 5 a kinked wire: the first kilograms stretch too much even preloaded; a new wire needs the weights and preload off
        ev("T.only('kink')")
        ev("WQYOUNG3D.P.S3.act('wire_swap', 'click')")
        assert ev("WQYOUNG3D.P.r3.faults.kink") == "on"
        ev("(() => { const P = WQYOUNG3D.P, S = P.S3; while (P.r3.tray.length) S.act('w' + P.r3.tray[P.r3.tray.length - 1], 'click'); S.act('preload', 'click'); S.act('wire_swap', 'click'); })()")
        assert ev("WQYOUNG3D.P.r3.faults.kink") == "fixed"
        L.until("WQLAB.st.done.fault", 20)


WHERE = """(() => { window.T.where = (S, n) => { const T3 = WQ3D.THREE, bb = new T3.Box3().setFromObject(S.G[n]), c = bb.getCenter(new T3.Vector3());
  return [c.x * 1000, -c.z * 1000, c.y * 1000]; }; })()"""   # a part's centre in model mm (x, y, z up)


def test_j1_1_real_lab_by_hand(tmp_path):
    """第 220 轮: J1-1 in the 3D room — every instrument by the hand, and the five faults seen and fixed."""
    with _Lab(tmp_path, "J1-1") as L:
        ev = _lab(L)
        ev(YJS)
        A = "WQJ1_1.P.S3.act"
        M = "WQLAB.B.mech"
        ev("document.querySelectorAll('.r3-modes button')[1].click()")           # practice mode
        # the caliper: picked up, put on the outer wall, the slide pushed shut — the reading is the sample there
        ev("WQJ1_1.P.RG.r3.faults = { calzero: 'on' }")
        ev(f"(() => {{ {A}('cal', 'click'); {A}('cal_slide', 'drag', 3000, 0); }})()")   # shut empty: the zero is off
        assert abs(ev(f"{M}.cal(Object.assign({{}}, {M}.mod('CAL'), {{ st: Object.assign({{}}, {M}.mod('CAL').st, {{ clamp: true }}) }}))") - ev(f"{M}.sample.od[0]") - 0.04) < 1e-9
        ev(f"{A}('cal', 'click', 0, 0, {{ point: {{ x: -0.490, y: 0.77, z: 0.25 }} }})")   # wipe the jaws
        assert ev("WQJ1_1.P.RG.r3.faults.calzero") == "fixed"
        ev(f"(() => {{ {A}('tube', 'click', 0, 0, {{ where: 'od', pos: 1 }}); {A}('cal_slide', 'drag', 3000, 0); }})()")
        r = ev("T.mrow('od')")
        assert r["ok"] and abs(r["vals"]["c"] - ev(f"{M}.sample.od[1]")) < 0.011, r
        ev(f"{A}('cal', 'click')")
        assert not ev(f"{M}.mod('CAL').st.clamp")
        # the micrometer: the lock on, nothing turns; the lock released; zero by the ratchet; the ball squeezed, then by the ratchet
        ev("WQJ1_1.P.RG.r3.faults = { miclock: 'on' }")
        ev(f"(() => {{ {A}('mic', 'click'); {A}('mic_thimble', 'drag', -2000, 0, {{ ratchet: true }}); }})()")
        assert ev(f"{M}.mod('MIC').st.mode") == "open"
        ev(f"{A}('mic', 'click', 0, 0, {{ point: {{ x: -0.158, y: 0.78, z: 0.16 }} }})")
        assert ev("WQJ1_1.P.RG.r3.faults.miclock") == "fixed"
        ev(f"{A}('mic_thimble', 'drag', -2000, 0, {{ ratchet: true }})")
        assert ev(f"{M}.mod('MIC').st.mode") == "zero" and ev("T.mrow('zero')")["ok"]
        assert ev("WQJ1_1.P.S3.lastSound") == "ratchet"
        ev(f"(() => {{ {A}('sball', 'click'); {A}('mic_thimble', 'drag', -3000, 0, {{ ratchet: false }}); }})()")
        bad = ev("T.mrow('ball')")
        assert not bad["ok"] and ev(f"{M}.mod('MIC').st.squeezed"), bad
        ev(f"(() => {{ {A}('mic_thimble', 'drag', 500, 0, {{ ratchet: false }}); {A}('mic_thimble', 'drag', -3000, 0, {{ ratchet: true }}); }})()")
        assert ev("T.mrow('ball')")["ok"]
        ev(f"{A}('mic', 'click')")
        # the microscope: a tilted crosshair cannot be set on an edge until the eyepiece is turned straight
        ev("WQJ1_1.P.RG.r3.faults = { cross: 'on' }")
        ev(f"(() => {{ const P = WQJ1_1.P; {A}('rm_focus', 'drag', (0.62 - P.r3.foc) / 0.001, 0); }})()")
        e = ev(f"(() => {{ const m = {M}.mod('MI'); {M}.moveMicro(m, -1.5); {M}.moveMicro(m, -0.5); return {M}.edges(m); }})()")
        ev(f"T.seekEdge({e[0]}, 1)")
        bad = ev("T.mrow('e1')")
        assert not bad["ok"] and "叉丝" in bad["why"], bad
        ev(f"{A}('rm_eye', 'drag', 60, 0)")
        assert ev("WQJ1_1.P.RG.r3.faults.cross") == "fixed" and ev("T.mrow('e1')")["ok"]
        # the balance: levelled by the two screws; a pan off its knife edge keeps the pointer dead until hung back
        ev("WQJ1_1.P.RG.r3.faults = { hang: 'on' }")
        t0 = ev(f"{M}.mod('BAL').st.tilt")
        ev(f"{A}('bal_screw1', 'drag', {40 * t0}, 0)")
        assert ev(f"{M}.mod('BAL').st.tilt") == 0
        ev(f"(() => {{ {M}.mod('BAL').st.nut = 0.08; {A}('bal_arrest', 'click'); }})()")
        ev(f"(() => {{ WQJ1_1.P.S3.onFrame(0.1); T.me(1.0); WQJ1_1.P.S3.onFrame(0.1); }})()")
        assert abs(ev(f"{M}.mod('BAL').st.th")) < 1e-9                           # stuck
        ev(f"{A}('bal_panL', 'click', 0, 0, {{ point: {{ x: -0.41, y: 1.08, z: -0.18 }} }})")
        assert ev("WQJ1_1.P.RG.r3.faults.hang") == "fixed"
        ev("T.me(1.0)")
        assert abs(ev(f"{M}.mod('BAL').st.th")) > 0.5                              # it swings now
        # the tube put on the pan with the beam released: a knock
        k0 = ev(f"{M}.mod('BAL').st.knocks")
        ev(f"(() => {{ {A}('tube', 'click'); {A}('bal_panL', 'click', 0, 0, {{ point: {{ x: -0.41, y: 0.88, z: -0.18 }} }}); }})()")
        assert ev(f"{M}.mod('BAL').st.obj") == "L" and ev(f"{M}.mod('BAL').st.knocks") > k0
        # and it is really on the left pan in the room (2027-01-02: groups were first moved in scene axes and landed under the bench)
        ev(WHERE); ev("WQJ1_1.P.S3.onFrame(0.02)")
        tp, pan = ev("T.where(WQJ1_1.P.S3, 'tube')"), ev("T.where(WQJ1_1.P.S3, 'bal_panL')")
        assert abs(tp[0] - pan[0]) < 15 and abs(tp[1] - pan[1]) < 15 and abs(tp[2] - (760 + 119 + 20)) < 25, (tp, pan)   # standing on the pan plate (z 879), give or take the swing
        # the electronic balance: paper, tare, sample; a pan that is not seated gives a jumping reading until put straight
        ev("WQJ1_1.P.RG.r3.faults = { ebpan: 'on' }")
        ev(f"(() => {{ {A}('bal_arrest', 'click'); {A}('tube', 'click'); {A}('paper', 'click'); }})()")
        ev(f"{A}('eb', 'click')")                                                  # straighten the pan first
        assert ev("WQJ1_1.P.RG.r3.faults.ebpan") == "fixed"
        ev(f"(() => {{ {A}('paper', 'click'); {A}('eb', 'click'); {A}('eb_tare', 'click'); {A}('tube', 'click'); {A}('eb', 'click'); }})()")
        assert ev(f"{M}.mod('EB').st.obj") and ev(f"{M}.mod('EB').st.paper")
        r = ev("T.mrow('e')")
        assert r["ok"] and abs(r["vals"]["e"] - ev(f"{M}.sample.mass")) < 0.006, r
        assert ev("WQJ1_1.P.S3.lastSound") in ("clunk", "beep")
        L.until("WQLAB.st.done.fault", 20)


def test_j1_3_real_lab_by_hand(tmp_path):
    """第 220 轮: J1-3 in the 3D room — levelling, starting the swing by the lever, the timer's keys, the stopwatch, and the four faults."""
    with _Lab(tmp_path, "J1-3") as L:
        ev = _lab(L)
        ev(ROTJS)
        A, M = "WQJ1_3.P.S3.act", "WQLAB.B.mech"
        ev("document.querySelectorAll('.r3-modes button')[2].click()")           # exam mode: two faults
        assert ev("Object.keys(WQJ1_3.P.RG.r3.faults).length") == 2
        # a line of the wrong length: the base levelled, the bubble still off; the line-length knob on the upper disc fixes it
        ev("WQJ1_3.P.RG.r3.faults = { tilt: 'on' }")
        ev(f"(() => {{ const P = WQJ1_3.P; ['tri_screw1', 'tri_screw2', 'tri_screw3'].forEach((n, k) => {A}(n, 'drag', -P.r3.lvl[k] / 0.01, 0)); }})()")
        assert not ev("WQJ1_3.P.levelOK()")
        ev(f"{A}('tri_upper', 'click', 0, 0, {{ point: {{ x: -0.330, y: 1.53, z: -0.040 }} }})")
        assert ev("WQJ1_3.P.RG.r3.faults.tilt") == "fixed" and ev("WQJ1_3.P.levelOK()")
        # a gentle flick swings 3°, a hard one 12° (and is seen)
        ev(f"{A}('tri_upper', 'drag', 40, 0)")
        assert ev(f"{M}.mod('TRI').st.swinging") and not ev(f"{M}.mod('TRI').st.big")
        ev(f"{A}('tri_upper', 'drag', 400, 0)")
        assert ev(f"{M}.mod('TRI').st.big") and ev(f"{M}.mod('TRI').st.sawBig")
        ev(f"{A}('tri_upper', 'drag', 40, 0)")
        # the photogate missing its flag: the count never runs; moved straight, it counts
        ev("WQJ1_3.P.RG.r3.faults = { tripg: 'on' }")
        ev(f"{A}('timer_key1', 'click')")
        ev(f"(() => {{ for (let i = 0; i < 40; i++) {M}.step(0.1); }})()")
        assert ev(f"{M}.mod('TRI').st.cnt.state") == "count" and ev(f"{M}.t - {M}.mod('TRI').st.cnt.t0") < 0.2
        ev(f"{A}('tri_pg', 'drag', 40, 0)")
        assert ev("WQJ1_3.P.RG.r3.faults.tripg") == "fixed"
        ev(f"{A}('timer_key1', 'click')")
        ev(f"(() => {{ for (let i = 0; i < 300; i++) {M}.step(0.1); }})()")
        assert ev(f"{M}.mod('TRI').st.cnt.state") == "done"
        assert ev("T.mrow('t', 0)")["ok"]
        # the stopwatch: pressed twice
        ev(f"(() => {{ {A}('sw', 'click'); for (let i = 0; i < 15; i++) {M}.step(0.1); {A}('sw', 'click'); }})()")
        assert 1.0 < ev(f"{M}.mod('TRI').st.sw.shown") < 2.0
        # the torsion pendulum: the rod put on, the sliders moved out, a loose plate screw scatters the times until tightened
        ev("WQJ1_3.P.RG.r3.faults = { torscrew: 'on', torpg: 'on' }")
        ev(f"(() => {{ {A}('rod_s', 'click'); {A}('rod_m1', 'click'); {A}('tor_plate', 'drag', 50, 0); {A}('timer_key2', 'click'); {A}('timer_key1', 'click'); }})()")
        assert ev(f"{M}.mod('TOR').st.obj") == "rod" and ev(f"{M}.mod('TOR').st.xi") == 1
        ev(f"(() => {{ for (let i = 0; i < 40; i++) {M}.step(0.1); }})()")
        assert ev(f"{M}.mod('TOR').st.cnt.state") == "count"                       # the gate misses the flag
        ev(f"(() => {{ {A}('tor_pg', 'drag', 40, 0); {A}('timer_key1', 'click'); for (let i = 0; i < 400; i++) {M}.step(0.1); }})()")
        t1 = ev(f"{M}.mod('TOR').st.cnt.total")
        exact = ev(f"10 * WQMECHDYN.tor.period({M}.mod('TOR').st)")
        assert abs(t1 - exact) > 0.001, (t1, exact)                                 # scattered by the loose screw
        ev(f"(() => {{ {A}('tor_plate', 'drag', 50, 0); {M}.mod('TOR').st.swinging = false; {A}('tor_plate', 'click'); }})()")
        assert ev("WQJ1_3.P.RG.r3.faults.torscrew") == "fixed"
        ev(f"(() => {{ {A}('tor_plate', 'drag', 50, 0); {A}('timer_key1', 'click'); for (let i = 0; i < 400; i++) {M}.step(0.1); }})()")
        assert abs(ev(f"{M}.mod('TOR').st.cnt.total") - ev(f"10 * WQMECHDYN.tor.period({M}.mod('TOR').st)")) < 1e-6
        L.until("WQLAB.st.done.fault", 20)


def test_j1_9_real_lab_by_hand(tmp_path):
    """第 220 轮: J1-9 in the 3D room — swing, flip, square the knife edge, the movable bob, the knife-edge stand, the height gauge, and three faults."""
    with _Lab(tmp_path, "J1-9") as L:
        ev = _lab(L)
        ev(KJS)
        A, K = "WQJ1_9.P.S3.act", "WQLAB.B.mech.mod('KAT').st"
        ev("document.querySelectorAll('.r3-modes button')[1].click()")
        ev("WQJ1_9.P.RG.r3.faults = { pgmiss: 'on', bearing: 'on', masslock: 'on' }")
        # a short pull swings 2°, a long one 10°
        ev(f"{A}('pend', 'drag', 40, 0)")
        assert ev(f"{K}.swinging") and not ev(f"{K}.big")
        ev(f"{A}('pend', 'drag', 400, 0)")
        assert ev(f"{K}.big") and ev(f"{K}.sawBig")
        ev(f"{A}('pend', 'drag', 40, 0)")
        # squaring the knife edge on the bearing
        ev(f"{K}.askew = true")
        ev(f"{A}('bearing', 'click', 0, 0, {{ point: {{ x: -0.35, y: 2.105, z: -0.04 }} }})")
        assert not ev(f"{K}.askew")
        # the gate misses: the count never runs; moved straight it counts
        ev(f"(() => {{ {A}('timer_key1', 'click'); for (let i = 0; i < 40; i++) WQLAB.B.mech.step(0.1); }})()")
        assert ev(f"{K}.cnt.state") == "count" and ev(f"WQLAB.B.mech.t - {K}.cnt.t0") < 0.2
        ev(f"{A}('pg', 'drag', 40, 0)")
        assert ev("WQJ1_9.P.RG.r3.faults.pgmiss") == "fixed"
        # a dirty bearing stops the swing before 50 periods; cleaned, it counts them
        ev(f"(() => {{ {A}('timer_key0', 'click'); {A}('timer_key0', 'click'); {A}('pend', 'drag', 40, 0); {A}('timer_key1', 'click'); for (let i = 0; i < 1200; i++) WQLAB.B.mech.step(0.1); }})()")
        assert ev(f"{K}.cnt.N") == 50 and ev(f"{K}.cnt.state") == "count" and not ev(f"{K}.swinging")
        ev(f"{A}('bearing', 'click', 0, 0, {{ point: {{ x: -0.35, y: 2.105, z: -0.04 }} }})")
        assert ev("WQJ1_9.P.RG.r3.faults.bearing") == "fixed"
        ev(f"(() => {{ {A}('pend', 'drag', 40, 0); {A}('timer_key1', 'click'); for (let i = 0; i < 1200; i++) WQLAB.B.mech.step(0.1); }})()")
        assert ev(f"{K}.cnt.state") == "done"
        # a loose bob slides when the pendulum is turned over; tightened, it stays
        z0 = ev(f"{K}.zm")
        ev(f"{A}('pend', 'click')")
        assert ev(f"{K}.edge") == 2 and abs(ev(f"{K}.zm") - z0 - 0.002) < 1e-9
        ev(f"{A}('mass_mov', 'click')")
        assert ev("WQJ1_9.P.RG.r3.faults.masslock") == "fixed"
        z1 = ev(f"{K}.zm"); ev(f"{A}('pend', 'click')")
        assert ev(f"{K}.zm") == z1 and ev(f"{K}.edge") == 1
        # the bob: coarse by the bob, fine by the ring below it
        ev(f"{A}('mass_mov', 'drag', 100, 0)")
        assert abs(ev(f"{K}.zm") - z1 - 0.05) < 1e-6
        ev(f"{A}('mass_fine', 'drag', 20, 0)")
        assert abs(ev(f"{K}.zm") - z1 - 0.0502) < 1e-6
        # the knife-edge stand and the height gauge
        ev(f"{A}('kstand', 'click')")
        assert ev(f"{K}.bal") and ev("T.mrow('zc', 0)")["ok"]
        ev(f"(() => {{ {A}('kstand', 'click'); {A}('hg_slide', 'click'); {A}('hg_slide', 'click'); }})()")
        assert ev("T.mrow('lk', 0)")["ok"]
        L.until("WQLAB.st.done.fault", 20)


def test_j1_2_real_lab_by_hand(tmp_path):
    """第 220 轮: J1-2 in the 3D room — air, levelling, drift, weights moved between glider and hook, plates, collision pieces, and three faults."""
    with _Lab(tmp_path, "J1-2") as L:
        ev = _lab(L)
        ev(YJS)
        A, S = "WQJ1_2.P.S3.act", "WQLAB.B.mech.mod('AIR').st"
        fin = "(() => { for (let i = 0; i < 80; i++) WQLAB.B.mech.step(0.05); })()"
        ev("document.querySelectorAll('.r3-modes button')[1].click()")
        ev("WQJ1_2.P.RG.r3.faults = { hose: 'on', pg: 'on', flag: 'on' }")
        # air on at the blower, but the hose is off: the glider scrapes the track
        ev(f"(() => {{ {A}('blower_power', 'click'); {A}('slider1', 'drag', 60, 0); }})()")
        assert ev(f"{S}.air") and ev(f"{S}.scratches") == 1
        ev(f"{A}('hose', 'click')")
        assert ev("WQJ1_2.P.RG.r3.faults.hose") == "fixed" and ev("WQJ1_2.P.airOn()")
        # level by the single foot screw: the drift test tells which way
        t0 = ev(f"{S}.tilt")
        ev(f"(() => {{ {A}('hanger', 'click'); {A}('slider1', 'click'); }})()")
        assert ev(f"{S}.drifted")
        ev(f"{A}('screw_a', 'drag', {-40 * t0}, 0)")
        assert ev(f"{S}.tilt") == 0
        # weights from the glider to the hook, a release: gate A is too high and records nothing until lowered
        ev(f"(() => {{ {A}('hanger', 'click'); {A}('w2', 'click'); {A}('slider1', 'drag', 60, 0); }})()")
        assert ev(f"{S}.n") == 3 and ev(f"{S}.run.kind") == "pull"
        ev(fin)
        assert all(e["g"] != "A" for e in ev(f"{S}.run.ev"))
        assert not ev("T.mrow('f')")["ok"]
        ev(f"{A}('pg1', 'drag', 0, 40)")
        assert ev("WQJ1_2.P.RG.r3.faults.pg") == "fixed"
        ev(f"(() => {{ {A}('slider1', 'drag', 60, 0); }})()"); ev(fin)
        r = ev("T.mrow('f')")
        assert r["ok"], r
        # plates: the mass experiment
        ev(f"(() => {{ {A}('plate0', 'click'); {A}('plate1', 'click'); }})()")
        assert ev(f"{S}.mode") == "mass" and ev(f"{S}.plates") == 2
        # the spring piece: a collision; glider 2's flag has fallen so it is not timed until set upright
        ev(f"(() => {{ {A}('plate0', 'click'); {A}('plate1', 'click'); {A}('spring_pc', 'click'); {A}('plate2', 'click'); {A}('slider1', 'drag', 60, 0); }})()")
        assert ev(f"{S}.mode") == "spring" and ev(f"{S}.p2") == 1
        ev(fin)
        assert all(e["who"] != 2 for e in ev(f"{S}.run.ev"))
        ev(f"{A}('slider2', 'click')")
        assert ev("WQJ1_2.P.RG.r3.faults.flag") == "fixed"
        ev(f"{A}('slider1', 'drag', 60, 0)"); ev(fin)
        assert any(e["who"] == 2 for e in ev(f"{S}.run.ev"))
        # velcro and the force sensor
        ev(f"{A}('velcro_pc', 'click')")
        assert ev(f"{S}.mode") == "velcro"
        ev(f"(() => {{ {A}('fsensor', 'click'); {A}('slider1', 'drag', 60, 0); }})()"); ev(fin); ev(fin)
        r = ev("T.mrow('sn')")
        assert ev(f"{S}.mode") == "sensor" and r["ok"], r
        L.until("WQLAB.st.done.fault", 20)


def test_j1_6_real_lab_by_hand(tmp_path):
    """第 220 轮: J1-6 in the 3D room — the ball picked and dropped at the centre or the wall, gate A moved, the laser gates, the bath, and two faults."""
    with _Lab(tmp_path, "J1-6") as L:
        ev = _lab(L)
        ev(VJS)
        A, S = "WQJ1_6.P.S3.act", "WQLAB.B.mech.mod('VIS').st"
        centre, wall = "{ point: { x: -0.25, y: 1.25, z: -0.08 } }", "{ point: { x: -0.235, y: 1.25, z: -0.08 } }"
        fin = "(() => { for (let i = 0; i < 300; i++) WQLAB.B.mech.step(0.1); })()"
        ev("document.querySelectorAll('.r3-modes button')[1].click()")
        ev("WQJ1_6.P.RG.r3.faults = { bubble: 'on', pump: 'on' }")
        # no ball in the tweezers: nothing falls
        ev(f"{A}('jar1', 'click', 0, 0, {centre})")
        assert not ev(f"{S}.run")
        # gate A moved to 60 mm; a 3 mm ball from the centre: with bubbles in the oil the times scatter
        ev(f"(() => {{ {A}('gateA', 'drag', 0, -60); {A}('gateA', 'drag', 0, 30); }})()")
        assert ev(f"{S}.ai") == 1
        ts = []
        for _ in range(3):
            ev(f"(() => {{ {A}('bs1', 'click'); {A}('jar1', 'click', 0, 0, {centre}); }})()"); ev(fin)
            ts.append(ev(f"{S}.run.tB - {S}.run.tA"))
        assert max(ts) - min(ts) > 0.01, ts
        ev(f"{A}('jar1', 'click')")
        assert ev("WQJ1_6.P.RG.r3.faults.bubble") == "fixed"
        ev(f"(() => {{ {A}('bs1', 'click'); {A}('jar1', 'click', 0, 0, {centre}); }})()"); ev(fin)
        r = ev("T.mrow('ft')")
        assert r["ok"], r
        # at the wall: refused
        ev(f"(() => {{ {A}('bs1', 'click'); {A}('jar1', 'click', 0, 0, {wall}); }})()"); ev(fin)
        assert ev(f"{S}.run.wall") and not ev("T.mrow('ft')")["ok"]
        # the laser gate set
        ev(f"(() => {{ {A}('laser', 'click'); {A}('bs2', 'click'); {A}('jar1', 'click', 0, 0, {centre}); }})()"); ev(fin)
        assert ev(f"{S}.laser") and ev("WQLAB.st.done.laser") is not False
        ev(f"{A}('laser', 'click')")
        # the bath: set to 30 °C; the pump does not run until restarted; then the water warms and settles
        ev(f"{A}('bath_knob', 'drag', 80, 0)")
        ev("(() => { for (let i = 0; i < 40; i++) WQJ1_6.P.S3.onFrame(0.1); })()")
        assert ev("WQJ1_6.P.r3.setT") == 30 and ev("WQJ1_6.P.r3.Tact") == 20
        ev(f"(() => {{ {A}('bs1', 'click'); {A}('jar1', 'click', 0, 0, {centre}); }})()"); ev(fin)
        bad = ev("T.mrow('ft')")
        assert not bad["ok"] and "水温" in bad["why"], bad
        ev(f"{A}('bath_power', 'click')")
        assert ev("WQJ1_6.P.RG.r3.faults.pump") == "fixed"
        ev("(() => { for (let i = 0; i < 300; i++) WQJ1_6.P.S3.onFrame(0.1); })()")
        assert ev("WQJ1_6.P.stable()") and ev(f"{S}.T") == 30
        ev(f"(() => {{ {A}('bs1', 'click'); {A}('jar1', 'click', 0, 0, {centre}); }})()"); ev(fin)
        assert ev("T.mrow('ft')")["ok"]
        # the micrometer measures the ball picked in the dish
        ev(f"(() => {{ {A}('mic', 'click'); {A}('mic_thimble', 'drag', -2000, 0, {{ ratchet: true }}); }})()")
        assert ev("T.mrow('zero')")["ok"]
        ev(f"(() => {{ {A}('bs2', 'click'); {A}('mic_thimble', 'drag', -3000, 0, {{ ratchet: true }}); }})()")
        r = ev("T.mrow('bd')")
        assert r["ok"] and abs(r["vals"]["k"] - ev("WQLAB.B.mech.sample.sb[2][0]") - ev("WQLAB.B.mech.mod('MIC').st.zero")) < 0.002, r
        L.until("WQLAB.st.done.fault", 20)
