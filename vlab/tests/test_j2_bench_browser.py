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


def _row(ev, cond):
    return ev(f"(() => {{ const r = T.rec('{cond}'); const x = T.typeAll(r); return {{ ok: x.ok, why: x.why, vals: x.vals }}; }})()")


def test_j2_3_oscilloscope(tmp_path):
    with _Lab(tmp_path, "J2-3") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.clip('genOut','a5'); B.clip('genGnd','TN2'); B.clip('ch1','b5'); B.clip('ch1g','TN3');
          Object.assign(B.gen, { on: true, wave: 'sine', freq: 1000, vpp: 3, offset: 0 });
          s.tdiv = 2e-4; s.ch[1].vdiv = 0.5; s.trig = { src: 1, level: 0.5, slope: 'fall', mode: 'AUTO' }; T.frames(3); })()""")
        L.until("WQLAB.st.done.direct && WQLAB.st.done.gen && WQLAB.st.done.trig", 30)
        # probe on ×10, channel left at ×1: the reading is a tenth and the row is refused
        ev("(() => { const s = WQLAB.B.scope; s.probes[1] = 10; s.ch[1].set = 1; T.frames(2); })()")
        r = _row(ev, "amp")
        assert not r["ok"] and "十倍" in r["why"], r
        ev("(() => { const s = WQLAB.B.scope; s.ch[1].set = s.probes[1]; T.frames(3); })()")
        r = _row(ev, "amp")
        assert r["ok"], r
        assert abs(r["vals"]["vpp"] - 3) < 0.15 and abs(r["vals"]["f"] - 1000) < 25, r
        # RC phase: cursors on the rising zero crossings of CH1 and CH2
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.place('R1k','c5','c10'); B.place('C100n','d10','TN10'); B.clip('ch2','e10'); B.clip('ch2g','TN11');
          s.ch[2].vdiv = 0.5; s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' }; T.frames(4); })()""")
        L.until("WQLAB.st.done.rc", 20)
        ev("""(() => { const s = WQLAB.B.scope, a = s.last, n = a.ch[1].v.length, mid = Math.floor(n / 2);
          const up = (v, from) => { for (let k = from; k < n - 1; k++) if (v[k] < 0 && v[k + 1] >= 0) return k + v[k] / (v[k] - v[k + 1]); return null; };
          const k1 = up(a.ch[1].v, mid - 3), k2 = up(a.ch[2].v, Math.floor(k1));
          const X = (k) => +((k - mid) * a.dt / s.tdiv).toFixed(3); WQLAB.ui.cur = { x1: X(k1), x2: X(k2), y1: 0, y2: 0, k: 'x1' }; T.frames(1); })()""")
        r = _row(ev, "ph")
        assert r["ok"], r
        dt = r["vals"]["dt"]
        ev("(() => { WQLAB.B.scope.xy = true; T.frames(2); })()")
        L.until("WQLAB.st.done.xy", 20)
        # the unknown oscillator on CH1 (X), the generator on CH2 (Y)
        ev("""(() => { const B = WQLAB.B, s = B.scope; WQLAB.ui.cur = null; B.remove(B.parts.find(p => p.type === 'R1k').id); B.remove(B.parts.find(p => p.type === 'C100n').id);
          B.place('OSC','a20','TN20'); B.clip('ch1','b20'); B.clip('ch2','b5'); T.frames(2); })()""")
        L.until("WQLAB.st.done.osc", 20)
        fg = {}
        for k, q in (("l11", 1), ("l12", 2), ("l23", 1.5)):
            ev(f"(() => {{ const B = WQLAB.B; B.gen.freq = Math.round(B.real.OSC * {q} * 10) / 10; T.frames(2); }})()")
            r = _row(ev, k)
            assert r["ok"], (k, r)
            fg[k] = r["vals"]["fg"] / q
        # off by 2 %: still turning, refused
        ev("(() => { const B = WQLAB.B; B.gen.freq = B.real.OSC * 1.02; T.frames(1); })()")
        assert not _row(ev, "l11")["ok"]
        fx = sum(fg.values()) / 3
        th = ev("Math.atan(2 * Math.PI * 1000 * WQLAB.B.real.R1k * WQLAB.B.real.C100n) * 180 / Math.PI")
        res = _results(ev, {"phi": round(360 * 1000 * dt * 1e-6, 2), "phth": round(th, 2), "fx": round(fx, 1)}, {"fx": round(2 * fx * 0.003 / math.sqrt(3), 2)})
        assert res["all"], res
        assert abs(360 * 1000 * dt * 1e-6 - th) < 4, (dt, th)
        _finish(L, ev, "J2-3", 13)


def test_j2_4_rc_rlc_transients(tmp_path):
    with _Lab(tmp_path, "J2-4") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.place('R10k','a5','a10'); B.place('C47n','b10','TN10'); B.clip('genOut','c5'); B.clip('genGnd','TN2');
          B.clip('ch1','d5'); B.clip('ch1g','TN3'); B.clip('ch2','d10'); B.clip('ch2g','TN11');
          Object.assign(B.gen, { on: true, wave: 'square', freq: 100, vpp: 2, offset: 1 });
          s.tdiv = 5e-4; s.ch[1].vdiv = 0.5; s.ch[2].vdiv = 0.5; s.ch[1].off = -1; s.ch[2].off = -1; s.trig = { src: 1, level: 1, slope: 'rise', mode: 'AUTO' }; T.frames(4); })()""")
        L.until("WQLAB.st.done.rc && WQLAB.st.done.gen && WQLAB.st.done.scope", 30)
        ev("(() => { T.stepCursor(0.632); T.frames(1); })()")
        r = _row(ev, "tau")
        assert r["ok"], r
        tau = r["vals"]["dt"]
        ev("""(() => { const B = WQLAB.B, s = B.scope; WQLAB.ui.cur = null; B.remove(B.parts.find(p => p.type === 'R10k').id); B.remove(B.parts.find(p => p.type === 'C47n').id);
          B.place('R100','a5','a8'); B.place('L33m','b8','b13'); B.place('C10n','c13','TN13'); B.clip('ch2','d13'); B.clip('ch2g','TN14');
          B.gen.freq = 500; s.tdiv = 1e-4; s.ch[2].vdiv = 1; s.ch[2].off = -2; T.frames(4); })()""")
        L.until("WQLAB.st.done.under && WQLAB.st.done.gen2", 20)
        ev("(() => { const s = WQLAB.B.scope, a = s.last, n = a.ch[2].v.length, mid = Math.floor(n / 2), p = T.peaks();"
           " const X = (k) => +((k - mid) * a.dt / s.tdiv).toFixed(3); WQLAB.ui.cur = { x1: X(p.pk[0]), x2: X(p.pk[1]), y1: 0, y2: 0, k: 'x1' }; T.frames(1); })()")
        r = _row(ev, "td")
        assert r["ok"], r
        ev("""(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.type === 'R100').id); const p = B.place('POT10k','f20');
          const rc = 2 * Math.sqrt(B.real.L33m / B.real.C10n) - 50 - B.dcr.L33m; p.pos = (rc - 0.5) / B.real.POT10k;
          B.wire('g20','e5'); B.wire('g21','d8'); T.frames(3); })()""")
        L.until("WQLAB.st.done.crit", 20)
        ev("(() => { const p = WQLAB.B.parts.find(p => p.type === 'POT10k'); p.pos = Math.min(1, p.pos * 2); T.frames(3); })()")
        L.until("WQLAB.st.done.over", 20)
        cx = tau * 1e-6 / 10050 * 1e9
        real = ev("({ c: WQLAB.B.real.C47n * 1e9, l: WQLAB.B.real.L33m * 1000, rc: 2 * Math.sqrt(WQLAB.B.real.L33m / WQLAB.B.real.C10n) })")
        lx = (r["vals"]["dt"] * 1e-6) ** 2 / (4 * math.pi ** 2 * 10e-9) * 1000
        assert abs(cx / real["c"] - 1) < 0.03, (cx, real)
        assert abs(lx / real["l"] - 1) < 0.06, (lx, real)
        res = _results(ev, {"cx": round(cx, 2), "lx": round(lx, 2), "rcrit": round(real["rc"], 0)}, {"cx": round(2 * cx * math.hypot(0.01, 0.01) / math.sqrt(3), 3)})
        assert res["all"], res
        _finish(L, ev, "J2-4", 11)


def test_j2_5_hall_effect(tmp_path):
    with _Lab(tmp_path, "J2-5") as L:
        ev = _lab(L)
        ev("""T.wires([['HS.Is+','R1.a'], ['HS.Is-','R1.b'], ['R1.c','H.I+'], ['R1.d','H.I-'],
          ['HS.IM+','R2.a'], ['HS.IM-','R2.b'], ['R2.c','H.M+'], ['R2.d','H.M-'], ['D.V','H.H+'], ['D.COM','H.H-']])""")
        ev("(() => { const P = WQLAB.B.ph; P.mod('D').st.mode = 'V'; Object.assign(P.mod('HS').st, { is: 0.005, im: 0.5, ac: false }); P.mod('R1').st.s = 1; P.mod('R2').st.s = 1; P.res = null; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.wire)", 20)
        v = {}
        for k, a, b in (("v1", 1, 1), ("v2", 1, -1), ("v3", -1, -1), ("v4", -1, 1)):
            ev(f"(() => {{ const P = WQLAB.B.ph; P.mod('R1').st.s = {a}; P.mod('R2').st.s = {b}; P.res = null; }})()")
            r = ev(f"T.prow('{k}', 1)")
            assert r["ok"], (k, r)
            v[k] = r["vals"]["v"]
        # the misalignment voltage is bigger than the Hall voltage: one direction alone is far off
        vh = (v["v1"] - v["v2"] + v["v3"] - v["v4"]) / 4
        assert abs(v["v1"] - vh) > 0.3 * abs(vh), v
        ev("(() => { const P = WQLAB.B.ph; P.mod('R1').st.s = 1; P.mod('R2').st.s = 1; P.res = null; })()")
        for x in (-25, -15, 0, 15, 25):
            ev(f"(() => {{ WQLAB.B.ph.mod('H').st.x = {x}; WQLAB.B.ph.res = null; }})()")
            assert ev("T.prow('x', 1)")["ok"], x
        L.until("WQLAB.st.done.prof", 20)
        ev("(() => { WQLAB.B.ph.mod('H').st.x = 0; })()")
        ims = {}
        for im in (0.1, 0.3, 0.5, 0.7, 0.9):
            ev(f"(() => {{ WQLAB.B.ph.mod('HS').st.im = {im}; WQLAB.B.ph.res = null; }})()")
            r = ev("T.prow('im', 1)")
            assert r["ok"], im
            ims[im] = r["vals"]["v"]
        L.until("WQLAB.st.done.sat", 20)
        # the iron starts to saturate: each further 200 mA adds less field than the one before
        steps = [abs(ims[b] - ims[a]) for a, b in ((0.1, 0.3), (0.3, 0.5), (0.5, 0.7), (0.7, 0.9))]
        assert all(x > y for x, y in zip(steps, steps[1:], strict=False)), ims
        # weak field on the lock-in; a reading before it has settled is refused
        ev("""(() => { const P = WQLAB.B.ph; T.wires([['LI.A','H.H+'], ['LI.B','H.H-']]); Object.assign(P.mod('HS').st, { ac: true, im: 0.004 }); P.mod('LI').st.tau = 1; P.mod('LI').st.x = 0; P.res = null; })()""")
        assert not ev("T.prow('l1', 0.5)")["ok"]
        li = {}
        for k, s in (("l1", 1), ("l2", -1)):
            ev(f"(() => {{ WQLAB.B.ph.mod('R2').st.s = {s}; WQLAB.B.ph.res = null; }})()")
            r = ev(f"T.prow('{k}', 12)")
            assert r["ok"], (k, r)
            li[k] = r["vals"]["li"]
        kb = ev("WQLAB.B.ph.mod('H').st.kb")
        vs = [v[k] / 1000 for k in ("v1", "v2", "v3", "v4")]
        vh = (vs[0] - vs[1] + vs[2] - vs[3]) / 4
        U = 2 * math.sqrt(sum(((0.0005 * abs(x) + 2e-5) / math.sqrt(3)) ** 2 + 0.000025 ** 2 for x in vs)) / 4
        rh = vh * 0.0002 / (0.005 * kb * 0.5)
        n = 1 / (1.602176634e-19 * abs(rh)) / 1e21
        assert rh < 0 and abs(abs(rh) / (1 / (6.2e21 * 1.602176634e-19)) - 1) < 0.05, rh
        res = _results(ev, {"vh": round(vh * 1000, 4), "rh": round(rh * 1000, 4), "n": round(n, 3), "vw": round((li["l1"] - li["l2"]) / 2 * math.sqrt(2), 2)},
                       {"vh": round(U * 1000, 4)})
        assert res["all"], res
        _finish(L, ev, "J2-5", 11)


def test_j2_5_hall_element_burns_above_15_ma(tmp_path):
    with _Lab(tmp_path, "J2-5") as L:
        ev = _lab(L)
        ev("""T.wires([['HS.Is+','R1.a'], ['HS.Is-','R1.b'], ['R1.c','H.I+'], ['R1.d','H.I-']])""")
        ev("(() => { const P = WQLAB.B.ph; P.mod('R1').st.s = 1; P.mod('HS').st.is = 0.018; P.res = null; })()")
        assert ev("(T.ph(30), WQLAB.B.ph.mod('H').st.burnt)")


def test_j2_6_earth_field(tmp_path):
    with _Lab(tmp_path, "J2-6") as L:
        ev = _lab(L)
        ev("(() => { WQLAB.B.ph.mod('C').st.alpha = 90; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.align)", 20)
        ev("T.wires([['E.+','RH.A'], ['RH.C','D.mA'], ['D.COM','RV.a'], ['E.-','RV.b'], ['RV.c','C.I+'], ['RV.d','C.I-']])")
        ev("(() => { const P = WQLAB.B.ph; P.mod('D').st.mode = 'mA'; Object.assign(P.mod('E').st, { v: 10, on: true }); P.mod('RH').st.pos = 0.55; P.mod('RV').st.s = 1; P.res = null; })()")
        L.until("(T.ph(0.5), WQLAB.st.done.wire)", 20)
        # a phone beside the compass drags the needle
        th0 = ev("(T.ph(8), WQLAB.B.ph.mod('C').st.th)")
        th1 = ev("(() => { WQLAB.B.ph.mod('C').st.phone = true; return (T.ph(8), WQLAB.B.ph.mod('C').st.th); })()")
        assert abs(th1 - th0) > 3, (th0, th1)
        L.until("(T.ph(0.2), !!WQLAB.B.ph.mod('C').st.sawPhone)", 20)
        ev("(() => { WQLAB.B.ph.mod('C').st.phone = false; })()")
        L.until("(T.ph(0.5), WQLAB.st.done.phone)", 20)
        rows = []
        for pos in (0.4, 0.55, 0.75):
            for s in (1, -1):
                ev(f"(() => {{ const P = WQLAB.B.ph; P.mod('RH').st.pos = {pos}; P.mod('RV').st.s = {s}; P.res = null; }})()")
                r = ev("T.prow('c', 10)")
                assert r["ok"], (pos, s, r)
                rows.append((s, r["vals"]))
        L.until("WQLAB.st.done.pairs && WQLAB.st.done.first", 20)
        ev("(() => { WQLAB.B.ph.mod('DP').st.beta = 0; })()")
        L.until("(T.ph(0.5), WQLAB.st.done.dipalign)", 20)
        r = ev("T.prow('dip', 10)")
        assert r["ok"], r
        incl = r["vals"]["d"]
        ev("(() => { WQLAB.B.ph.mod('C').st.loc = 'gv'; })()")
        gv = []
        for s in (1, -1):
            ev(f"(() => {{ const P = WQLAB.B.ph; P.mod('RH').st.pos = 0.55; P.mod('RV').st.s = {s}; P.res = null; }})()")
            r = ev("T.prow('c', 10)")
            assert r["ok"], ("gv", s, r)
            gv.append(r["vals"])
        L.until("WQLAB.st.done.gv", 20)
        bc = lambda i: 0.7155 * 4e-7 * math.pi * 200 * abs(i) / 1000 / 0.1  # noqa: E731
        def pair(p, m):
            i = (abs(p["i"]) + abs(m["i"])) / 2
            t = (abs(math.tan(math.radians(p["th"]))) + abs(math.tan(math.radians(m["th"])))) / 2
            return bc(i) / t, math.atan(t)
        prs = [pair(rows[k][1], rows[k + 1][1]) for k in (0, 2, 4)]
        bh = sum(p[0] for p in prs) / 3
        th = sum(p[1] for p in prs) / 3
        rel = math.hypot((0.5 * math.pi / 180 / math.sqrt(3)) / (math.sin(th) * math.cos(th)) / math.sqrt(2), 0.002) / math.sqrt(3)
        assert abs(bh / 33.5e-6 - 1) < 0.02, bh
        bgv = pair(gv[0], gv[1])[0]
        res = _results(ev, {"bh": round(bh * 1e6, 3), "incl": round(incl, 2), "bt": round(bh * 1e6 / math.cos(math.radians(incl)), 2), "bgv": round(bgv * 1e6, 3)},
                       {"bh": round(2 * rel * bh * 1e6, 3)})
        assert res["all"], res
        _finish(L, ev, "J2-6", 10)


def test_j2_8_hysteresis_loop(tmp_path):
    with _Lab(tmp_path, "J2-8") as L:
        ev = _lab(L)
        ev("T.wires([['SC.X','HY.X'], ['SC.Y','HY.Y'], ['SC.G','HY.G']])")
        L.until("(T.ph(0.2), WQLAB.st.done.wire)", 20)
        ev("(() => { const P = WQLAB.B.ph; Object.assign(P.mod('SC').st, { mode: 'xy', vx: 0.1, vy: 0.01 }); P.mod('HY').st.u = 10; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.xy)", 20)
        ev("(() => { WQLAB.B.ph.mod('HY').st.c = 0.1e-6; })()")
        L.until("(T.ph(0.2), !!WQLAB.B.ph.mod('HY').st.sawC)", 20)
        ev("(() => { WQLAB.B.ph.mod('HY').st.c = 10e-6; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.small)", 20)
        # not demagnetised yet: the row is refused
        assert not ev("T.prow('tip', 0.1)")["ok"]
        ev("(() => { WQLAB.B.ph.mod('HY').st.demag = true; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.demag)", 20)
        PTS = """((what) => { const P = WQLAB.B.ph, s = P.mod('SC').st, w = P.hystWave(P.mod('HY')), n = w.x.length, xm = Math.max(...w.x), ym = w.y[w.x.indexOf(xm)];
          let x = xm, y = ym; for (let i = 0; i < n; i++) { const j = (i + 1) % n;
            if (what === 'hc' && w.y[i] < 0 !== w.y[j] < 0 && w.x[i] > 0) { x = w.x[i] + (w.x[j] - w.x[i]) * (0 - w.y[i]) / (w.y[j] - w.y[i]); y = 0; }
            if (what === 'br' && w.x[i] < 0 !== w.x[j] < 0 && w.y[i] > 0) { y = w.y[i] + (w.y[j] - w.y[i]) * (0 - w.x[i]) / (w.x[j] - w.x[i]); x = 0; } }
          s.cx = Math.round(x / s.vx * 100) / 100; s.cy = Math.round(y / s.vy * 100) / 100; return { x, y }; })"""
        vals = {}
        for k in ("tip", "hc", "br"):
            ev(f"{PTS}('{'tip' if k == 'tip' else k}')")
            r = ev(f"T.prow('{k}', 0.1)")
            assert r["ok"], (k, r)
            vals[k] = r["vals"]
        for u in (2, 4, 6, 8, 10):
            ev(f"(() => {{ WQLAB.B.ph.mod('HY').st.u = {u}; }})()")
            ev(f"{PTS}('tip')")
            assert ev("T.prow('mc', 0.1)")["ok"], u
        L.until("WQLAB.st.done.mc", 20)
        ev("(() => { const h = WQLAB.B.ph.mod('HY').st; h.mat = 'fe'; h.demag = false; h.u = 10; WQLAB.B.ph.mod('SC').st.vy = 0.005; })()")
        ev(f"{PTS}('hc')")
        assert not ev("T.prow('fhc', 0.1)")["ok"]          # ferrite not demagnetised
        ev("(() => { WQLAB.B.ph.mod('HY').st.demag = true; })()")
        ev(f"{PTS}('hc')")
        r = ev("T.prow('fhc', 0.1)")
        assert r["ok"], r
        fhc = r["vals"]
        toH = lambda x: 100 * x / (2 * 0.075)  # noqa: E731
        toB = lambda y: 50000 * 10e-6 * y / (150 * 0.00012)  # noqa: E731
        hc = abs(toH(vals["hc"]["sx"]))
        assert 30 < hc < 60, hc
        assert toH(abs(fhc["sx"])) < hc
        res = _results(ev, {"hm": round(toH(vals["tip"]["sx"]), 2), "bm": round(toB(vals["tip"]["sy"]), 4), "hc": round(hc, 2),
                            "br": round(abs(toB(vals["br"]["sy"])), 4), "hcf": round(toH(abs(fhc["sx"])), 2)},
                       {"hc": round(2 * math.hypot(toH(0.02 * 0.1) / math.sqrt(3), 0.03 * hc), 2)})
        assert res["all"], res
        _finish(L, ev, "J2-8", 11)


def test_j2_9_nuclear_magnetic_resonance(tmp_path):
    with _Lab(tmp_path, "J2-9") as L:
        ev = _lab(L)
        ev("T.wires([['SC.X','NM.X'], ['SC.Y','NM.Y'], ['SC.G','NM.G']])")
        L.until("(T.ph(0.2), WQLAB.st.done.wire)", 20)
        ev("(() => { WQLAB.B.ph.mod('SC').st.mode = 'yt'; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.yt)", 20)
        b0 = ev("WQLAB.B.ph.mod('NM').st.b0")
        fp = round(42.577478 * b0, 3)
        ev(f"(() => {{ WQLAB.B.ph.mod('NM').st.f = {round(fp + 0.01, 3)}; }})()")
        L.until("(T.ph(0.2), WQLAB.st.done.seen)", 20)
        assert not ev("T.prow('fp', 0.1)")["ok"]             # a peak, but not evenly spaced yet
        ev("(() => { WQLAB.B.ph.mod('NM').st.amp = 9; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.bigamp)", 20)
        ev("(() => { const s = WQLAB.B.ph.mod('NM').st; s.amp = 5; s.rf = 9; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.sat)", 20)
        ev(f"(() => {{ const s = WQLAB.B.ph.mod('NM').st; s.rf = 4; s.f = {fp}; }})()")
        r = ev("T.prow('fp', 0.1)")
        assert r["ok"], r
        ev("(() => { const s = WQLAB.B.ph.mod('NM').st; s.sample = 'pure'; s.rf = 2; })()")
        L.until("(T.ph(0.2), WQLAB.st.done.pure)", 20)
        ff = round(40.078 * b0, 3)
        ev(f"(() => {{ const s = WQLAB.B.ph.mod('NM').st; s.sample = 'f'; s.rf = 4; s.f = {ff}; }})()")
        r2 = ev("T.prow('ff', 0.1)")
        assert r2["ok"], r2
        B0 = r["vals"]["f"] / 42.577478
        assert abs(B0 / b0 - 1) < 1e-4
        res = _results(ev, {"b0": round(B0, 5), "gf": round(r2["vals"]["f"] / B0, 3)}, {"b0": round(2 * 0.0015 / math.sqrt(3) / 42.577478, 6)})
        assert res["all"], res
        _finish(L, ev, "J2-9", 10)
