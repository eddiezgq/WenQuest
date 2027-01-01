"""J2 大学物理·电磁学 on the physics electrical bench in a real browser (第 217 轮): each lab wired post to post, the
boxed instruments set, pointers read when they have settled, results with the student's own uncertainty checked, the
report saved — plus the consequence each lab is built around (a meter burnt, a galvanometer slammed, a loose electrode)."""
import json
import math

from test_bench_browser import JS, _finish
from test_robot_lab_browser import _Lab

# the physics bench: step it, redraw, record a row typing what the instruments show; settle = let the pointers stop
PHJS = """(() => { const o = () => WQPHYS.PLUGIN.o;
  window.T.ph = (s) => { const P = o().P; for (let k = 0; k < Math.round((s || 0.05) / 0.05); k++) P.step(0.05); o().draw(); return P; };
  window.T.prow = (cond, s) => { T.ph(s == null ? 6 : s); const r = T.rec(cond); const x = T.typeAll(r); return { ok: x.ok, why: x.why, vals: x.vals }; };
  window.T.dial = (id, R) => { const m = o().P.mod(id); let r = Math.round(R * 10); const d = []; for (const st of [100000, 10000, 1000, 100, 10, 1]) { d.push(Math.floor(r / st)); r %= st; } m.st.d = d; o().P.res = null; };
  window.T.tg = (id) => { const P = o().P; P.res = null; return P.targets().get(id); };
  // turn a box, 0.1 Ω at a time, until the pointer target crosses `want` (monotonic in R either way)
  window.T.seekR = (box, id, want, lo, hi) => { const P = o().P, f = (R) => { T.dial(box, R); return T.tg(id) - want; }; const s = Math.sign(f(lo));
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (Math.sign(f(mid)) === s) lo = mid; else hi = mid; }
    const a = Math.round(lo * 10) / 10, b = Math.round(hi * 10) / 10; T.dial(box, Math.abs(f(a)) < Math.abs(f(b)) ? a : b); return WQPHYS.rbNominal(P.mod(box).st); };
  window.T.wires = (pairs) => { for (const [a, b] of pairs) o().P.wire(a, b); o().draw(); };
  window.T.unwire = (a, b) => { const P = o().P, w = P.wires.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); if (w) P.unwire(w.id); };
  window.T.nullPot = (keys) => { const P = o().P, u = P.mod('U').st; let best = null;
    const walk = (i, cur) => { if (i === keys.length) { Object.assign(u, cur); P.res = null; const g = Math.abs(T.tg('G')); if (!best || g < best.g) best = { g, v: { ...cur } }; return; }
      const [k, lo, hi] = keys[i]; for (let v = lo; v <= hi; v++) walk(i + 1, { ...cur, [k]: v }); };
    walk(0, {}); Object.assign(u, best.v); P.res = null; return best; }; })()"""


def _results(ev, vals, us=None):
    ev("(() => { const v = %s, u = %s; for (const k in v) T.result(k, v[k]); for (const k in u) { const i = document.querySelector(`[data-u=\"${k}\"]`); i.value = u[k]; i.dispatchEvent(new Event('change')); } document.querySelector('#lChk').click(); })()"
       % (json.dumps(vals), json.dumps(us or {})))
    return ev("({ all: WQLAB.GEN.res.checked.all, out: document.querySelector('#lOut').textContent })")


def _lab(L):
    ev = L.pg.evaluate
    ev(JS)
    ev(PHJS)
    return ev


def test_j2_1_meter_conversion_and_potentiometer(tmp_path):
    with _Lab(tmp_path, "J2-1") as L:
        ev = _lab(L)
        ev("""(() => { T.wires([['E.+','K.a'], ['K.b','R1.0'], ['R1.99999.9','M.+'], ['M.-','E.-']]); T.dial('R1', 99999.9);
          const P = WQLAB.B.ph; Object.assign(P.mod('E').st, { v: 3, on: true }); P.mod('K').st.on = true; })()""")
        r1 = ev("T.seekR('R1', 'M', 100, 20000, 99999.9)")
        L.until("(T.ph(0.5), WQLAB.st.done.full)", 30)
        r = ev("T.prow('full')")
        assert r["ok"], r
        ev("T.wires([['R2.0','M.+'], ['R2.99999.9','M.-']])")
        r2 = ev("T.seekR('R2', 'M', 50, 100, 9999.9)")
        r = ev("T.prow('half')")
        assert r["ok"], r
        rg = r1 * r2 / (r1 - r2)
        assert abs(rg - ev("WQLAB.B.ph.mod('M').st.rg")) < 0.01 * rg
        # the 5 V voltmeter: R2 = 50 kΩ − R_g in series with the meter
        ev("(() => { for (const [a, b] of [['R2.0','M.+'], ['R2.99999.9','M.-'], ['E.+','K.a'], ['K.b','R1.0'], ['R1.99999.9','M.+'], ['M.-','E.-']]) T.unwire(a, b); })()")
        ev(f"(() => {{ T.dial('R2', {round(50000 - rg, 1)}); T.wires([['R2.99999.9','M.+']]); }})()")
        L.until("WQLAB.st.done.volt", 20)
        # the potentiometer: standardise on the standard cell, coarse key first
        ev("""(() => { const P = WQLAB.B.ph; T.wires([['E2.+','U.E+'], ['E2.-','U.E-'], ['G.+','U.G+'], ['G.-','U.G-']]); Object.assign(P.mod('E2').st, { v: 3, on: true });
          P.mod('G').st.key = true; Object.assign(P.mod('U').st, { k2: 'std', g: 'coarse' }); T.nullPot([['c', 0, 10], ['m', 0, 10]]); T.ph(6); })()""")
        L.until("WQLAB.st.done.coarse", 20)
        ev("(() => { WQLAB.B.ph.mod('U').st.g = 'fine'; T.nullPot([['c', 0, 10], ['m', 0, 10], ['f', 0, 20]]); T.ph(8); })()")
        L.until("WQLAB.st.done.std", 20)
        # calibration: a divider off E, the voltmeter and the potentiometer's "unknown" across the same output, ×10
        ev("""(() => { const P = WQLAB.B.ph; T.wires([['E.+','RH.A'], ['E.-','RH.B'], ['RH.C','R2.0'], ['RH.B','M.-'], ['RH.C','U.X+'], ['RH.B','U.X-']]);
          Object.assign(P.mod('E').st, { v: 6, on: true }); Object.assign(P.mod('U').st, { k1: 10, k2: 'x', g: 'off' }); })()""")
        L.until("WQLAB.st.done.calwire", 20)
        pts = []
        for pos in (0.2, 0.35, 0.5, 0.65, 0.8):
            ev(f"""(() => {{ const P = WQLAB.B.ph, u = P.mod('U').st; u.g = 'off'; P.mod('RH').st.pos = {pos}; P.res = null;
              for (let it = 0; it < 6; it++) {{ P.res = null; const v = P.vb('RH.C', 'RH.B') / 10, c = Math.round(v / 1e-4); Object.assign(u, {{ d1: Math.min(15, Math.floor(c / 1000)), d2: Math.floor((c % 1000) / 100), d3: c % 100 }}); }}
              u.g = 'fine'; const b = u.d3; T.nullPot([['d3', Math.max(0, b - 3), Math.min(105, b + 3)]]); }})()""")
            r = ev("T.prow('cal', 8)")
            assert r["ok"], (pos, r)
            pts.append(r["vals"])
        L.until("WQLAB.st.done.cal5", 20)
        emax = max(abs(p["p"] - p["m"] * 0.05) for p in pts) / 5 * 100
        lim = lambda R: 0.001 * R + 0.012  # noqa: E731
        d2 = math.hypot(lim(r2) / math.sqrt(3), r2 * 0.25 / 50 / math.sqrt(3)) * (r1 / (r1 - r2)) ** 2
        d1 = lim(r1) / math.sqrt(3) * (r2 / (r1 - r2)) ** 2
        res = _results(ev, {"rg": round(rg, 1), "rm": round(50000 - rg, 1), "emax": round(emax, 3)}, {"rg": round(2 * math.hypot(d1, d2), 2)})
        assert res["all"], res
        # a wrong uncertainty is caught: ten times too large
        bad = _results(ev, {"rg": round(rg, 1), "rm": round(50000 - rg, 1), "emax": round(emax, 3)}, {"rg": round(20 * math.hypot(d1, d2), 2)})
        assert not bad["all"] and "不确定度" in bad["out"], bad
        _results(ev, {"rg": round(rg, 1), "rm": round(50000 - rg, 1), "emax": round(emax, 3)}, {"rg": round(2 * math.hypot(d1, d2), 2)})
        _finish(L, ev, "J2-1", 10)


def test_j2_1_meter_without_series_resistor_burns(tmp_path):
    with _Lab(tmp_path, "J2-1") as L:
        ev = _lab(L)
        ev("""(() => { T.wires([['E.+','K.a'], ['K.b','R1.0'], ['R1.99999.9','M.+'], ['M.-','E.-']]);
          const P = WQLAB.B.ph; Object.assign(P.mod('E').st, { v: 3, on: true }); P.mod('K').st.on = true; T.ph(1.5); })()""")
        assert ev("WQLAB.B.ph.mod('M').st.burnt") is True
        L.until("document.querySelector('.bn-events') && document.querySelector('.bn-events').textContent.includes('烧')", 10)
        assert L.errors == []


def test_j2_2_wheatstone_bridge(tmp_path):
    with _Lab(tmp_path, "J2-2") as L:
        ev = _lab(L)
        ev("""(() => { T.wires([['E.+','K.a'], ['K.b','R1.0'], ['K.b','X1.a'], ['R1.99999.9','R2.0'], ['X1.b','R0.0'], ['R2.99999.9','E.-'],
          ['R0.99999.9','E.-'], ['R1.99999.9','G.+'], ['G.-','RP.A'], ['RP.C','X1.b']]); T.dial('R1', 1000); T.dial('R2', 1000); T.dial('R0', 470); })()""")
        L.until("WQLAB.st.done.bridge && WQLAB.st.done.ratio", 20)
        ev("(() => { const P = WQLAB.B.ph; Object.assign(P.mod('E').st, { v: 3, on: true }); P.mod('K').st.on = true; P.mod('G').st.key = true; T.ph(6); })()")
        L.until("WQLAB.st.done.coarse", 20)
        ev("(() => { WQLAB.B.ph.mod('RP').st.pos = 0; })()")
        r0 = ev("T.seekR('R0', 'G', 0, 400, 560)")
        r = ev("T.prow('bal', 10)")
        assert r["ok"], r
        for d in (1, 2, 4, 6):
            ev(f"T.dial('R0', {round(r0 + d, 1)})")
            g = ev("T.ph(10).mod('G').st.th")
            if 2 <= abs(g) <= 25:
                break
        r = ev("T.prow('sens', 0.05)")
        assert r["ok"], r
        S = abs(r["vals"]["g"] / (d / r0))
        # exchange X1 and R0
        ev("""(() => { const P = WQLAB.B.ph; P.mod('K').st.on = false; P.mod('RP').st.pos = 1;
          for (const [a, b] of [['K.b','X1.a'], ['X1.b','R0.0'], ['R0.99999.9','E.-'], ['RP.C','X1.b']]) T.unwire(a, b);
          T.wires([['K.b','R0.0'], ['R0.99999.9','X1.a'], ['X1.b','E.-'], ['RP.C','R0.99999.9']]); P.mod('K').st.on = true; P.mod('RP').st.pos = 0; })()""")
        r0s = ev("T.seekR('R0', 'G', 0, 400, 560)")
        r = ev("T.prow('swap', 10)")
        assert r["ok"], r
        rx = math.sqrt(r0 * r0s)
        assert abs(rx - ev("WQLAB.B.ph.mod('X1').st.r")) < 0.001 * rx
        # the strain gauge in X1's place (back to the first layout)
        ev("""(() => { WQLAB.B.ph.mod('RP').st.pos = 1; for (const [a, b] of [['K.b','R0.0'], ['R0.99999.9','X1.a'], ['X1.b','E.-'], ['RP.C','R0.99999.9']]) T.unwire(a, b);
          T.wires([['K.b','X2.a'], ['X2.b','R0.0'], ['R0.99999.9','E.-'], ['RP.C','X2.b']]); })()""")
        ev("T.seekR('R0', 'G', 0, 100, 140)")
        ev("(() => { WQLAB.B.ph.mod('RP').st.pos = 0; })()")
        r = ev("T.prow('sg', 10)")
        assert r["ok"], r
        # the thermistor at three bath temperatures
        ev("""(() => { WQLAB.B.ph.mod('RP').st.pos = 1; for (const [a, b] of [['K.b','X2.a'], ['X2.b','R0.0'], ['RP.C','X2.b']]) T.unwire(a, b);
          T.wires([['K.b','TH.a'], ['TH.b','R0.0'], ['RP.C','TH.b']]); })()""")
        th = []
        for t in (25, 45, 65):
            ev(f"(() => {{ WQLAB.B.ph.mod('RP').st.pos = 1; WQLAB.B.ph.mod('TH').st.set = {t}; T.ph(60); }})()")
            ev("T.seekR('R0', 'G', 0, 500, 15000)")
            ev("(() => { WQLAB.B.ph.mod('RP').st.pos = 0; })()")
            r0t = ev("T.seekR('R0', 'G', 0, 500, 15000)")
            r = ev("T.prow('th', 10)")
            assert r["ok"], (t, r)
            th.append((ev("WQLAB.B.ph.mod('TH').st.T"), r0t))
        L.until("WQLAB.st.done.th3", 20)
        (t1, a), (t2, b) = th[0], th[-1]
        B = math.log(a / b) / (1 / (t1 + 273.15) - 1 / (t2 + 273.15))
        lim = lambda R: 0.001 * R + 0.012  # noqa: E731
        U = 2 * rx * math.hypot(math.hypot(lim(r0) / math.sqrt(3) / r0, lim(r0s) / math.sqrt(3) / r0s) / 2, 0.2 / S / math.sqrt(3))
        res = _results(ev, {"rx": round(rx, 2), "S": round(S, 0), "B": round(B, 0)}, {"rx": round(U, 3)})
        assert res["all"], res
        _finish(L, ev, "J2-2", 10)


def test_j2_2_galvanometer_slammed_without_protection(tmp_path):
    with _Lab(tmp_path, "J2-2") as L:
        ev = _lab(L)
        ev("""(() => { T.wires([['E.+','K.a'], ['K.b','R1.0'], ['K.b','X1.a'], ['R1.99999.9','R2.0'], ['X1.b','R0.0'], ['R2.99999.9','E.-'],
          ['R0.99999.9','E.-'], ['R1.99999.9','G.+'], ['G.-','X1.b']]); T.dial('R1', 1000); T.dial('R2', 1000);
          const P = WQLAB.B.ph; Object.assign(P.mod('E').st, { v: 3, on: true }); P.mod('K').st.on = true; P.mod('G').st.key = true; T.ph(1); })()""")
        assert ev("WQLAB.B.ph.mod('G').st.bent") != 0
        assert ev("WQLAB.B.events.some(e => e.kind === 'bent')") is True
        assert L.errors == []


def test_j2_7_mapping_the_field(tmp_path):
    with _Lab(tmp_path, "J2-7") as L:
        ev = _lab(L)
        ev("T.wires([['E.+','F.A'], ['E.-','F.B'], ['D.COM','F.B'], ['D.V','F.P']])")
        L.until("WQLAB.st.done.wire", 20)
        ev("(() => { Object.assign(WQLAB.B.ph.mod('E').st, { v: 10, on: true }); })()")
        L.until("WQLAB.st.done.v10", 20)
        # loose screw: the same radius reads differently on the two sides
        left = ev("(() => { const f = WQLAB.B.ph.mod('F').st; f.px = 80; f.py = 75; WQLAB.B.ph.res = null; return WQLAB.B.ph.dvm(WQLAB.B.ph.mod('D')).v; })()")
        right = ev("(() => { const f = WQLAB.B.ph.mod('F').st; f.px = 120; f.py = 75; WQLAB.B.ph.res = null; return WQLAB.B.ph.dvm(WQLAB.B.ph.mod('D')).v; })()")
        assert right - left > 0.4, (left, right)
        ev("(() => { WQLAB.B.ph.mod('F').st.loose = false; })()")
        L.until("WQLAB.st.done.screw", 20)
        radii = {}
        for u, key in ((8, "e8"), (6, "e6"), (4, "e4"), (2, "e2")):
            rr = []
            for k in range(7):
                ang = 2 * math.pi * k / 7 + 0.2
                # walk out along the ray until the reading passes the target, then take the nearer 0.5 mm point
                p = ev(f"""(() => {{ const P = WQLAB.B.ph, f = P.mod('F').st, D = P.mod('D'); let best = null;
                  for (let r = 9; r < 59; r += 0.1) {{ const x = Math.round((100 + r * Math.cos({ang})) * 5) / 5, y = Math.round((75 + r * Math.sin({ang})) * 5) / 5;
                    f.px = x; f.py = y; P.res = null; const v = P.dvm(D).v; if (!best || Math.abs(v - {u}) < Math.abs(best.v - {u})) best = {{ x, y, v }}; }}
                  f.px = best.x; f.py = best.y; P.res = null; return best; }})()""")
                r = ev(f"T.prow('{key}', 0.05)")
                assert r["ok"], (u, k, p, r)
                rr.append(math.hypot(p["x"] - 100, p["y"] - 75))
            radii[u] = rr
        L.until("WQLAB.st.done.ring", 20)
        # plates: along horizontal lines; tip: along rays from the tip
        ev("(() => { WQLAB.B.ph.mod('F').st.shape = 'plates'; WQLAB.B.ph.mod('F').st.px = null; })()")
        for y0 in (45, 60, 75, 90, 105):
            ev(f"""(() => {{ const P = WQLAB.B.ph, f = P.mod('F').st, D = P.mod('D'); let best = null;
              for (let x = 45; x <= 155; x += 0.2) {{ x = Math.round(x * 5) / 5; f.px = x; f.py = {y0}; P.res = null; const v = P.dvm(D).v; if (!best || Math.abs(v - 5) < Math.abs(best.v - 5)) best = {{ x, v }}; }}
              f.px = best.x; f.py = {y0}; P.res = null; }})()""")
            r = ev("T.prow('pl', 0.05)")
            assert r["ok"], ("plates", y0, r)
        ev("(() => { WQLAB.B.ph.mod('F').st.shape = 'tip'; WQLAB.B.ph.mod('F').st.px = null; })()")
        for a in (-1.2, -0.6, 0, 0.6, 1.2):
            ev(f"""(() => {{ const P = WQLAB.B.ph, f = P.mod('F').st, D = P.mod('D'); let best = null;
              for (let r = 3; r <= 90; r += 0.1) {{ const x = Math.round((60 + r * Math.cos({a})) * 5) / 5, y = Math.round((75 + r * Math.sin({a})) * 5) / 5;
                if (!P.inPaper(f.shape, x, y)) continue; f.px = x; f.py = y; P.res = null; const v = P.dvm(D).v; if (!best || Math.abs(v - 5) < Math.abs(best.v - 5)) best = {{ x, y, v }}; }}
              f.px = best.x; f.py = best.y; P.res = null; }})()""")
            r = ev("T.prow('tp', 0.05)")
            assert r["ok"], ("tip", a, r)
        r6 = radii[6]
        n = len(r6)
        mean = sum(r6) / n
        sd = math.sqrt(sum((x - mean) ** 2 for x in r6) / (n - 1))
        U = 2 * math.hypot(sd / math.sqrt(n), 0.2 / math.sqrt(3))
        th = 60 * (8 / 60) ** 0.6
        res = _results(ev, {"r6": round(mean, 2), "dev": round((mean - th) / th * 100, 2)}, {"r6": round(U, 2)})
        assert res["all"], res
        _finish(L, ev, "J2-7", 12)
