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
        ev("(() => { WQLAB.B.mech.mod('MIC').st.mode = 'zero'; })()")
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
            ev(f"(() => {{ const s = WQLAB.B.mech.mod('MIC').st; s.mode = 'ball'; s.ratchet = true; s.pos = {pos}; }})()")
            r = ev("T.mrow('ball')")
            assert r["ok"], (pos, r)
            balls.append(r["vals"]["k"])
        assert r0["vals"]["k"] < balls[0] - 0.003
        L.until("WQLAB.st.done.b3", 20)
        # the microscope: each place, left edge then right edge, both approached turning the drum forward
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
        _finish(L, ev, "J1-1", 14)
