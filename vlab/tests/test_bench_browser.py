"""E1 / E2 on the electronics bench in a real browser (第 214 轮): each lab wired on the breadboard as its schematic,
instruments set, readings taken off the instruments and typed in, results checked, report saved — plus the mistakes
the bench answers the way a real one does."""
import json
import time
import urllib.request

from test_robot_lab_browser import _Lab

# helpers run in the page: record a row under a condition and type in what the instrument showed at that moment
JS = """
window.T = {
  rec(cond) { const s = document.querySelector('#lCond'); s.value = cond; document.querySelector('#lRec').click();
    const r = WQLAB.GEN.rows[WQLAB.GEN.rows.length - 1]; return r; },
  type(row, col, v) { const i = WQLAB.GEN.rows.indexOf(row), tr = document.querySelectorAll('#lRows tr')[i];
    const inp = tr.querySelector(`input[data-c="${col}"]`); inp.value = String(v); inp.dispatchEvent(new Event('change'));
      return WQLAB.GEN.rows[i]; },
  dmm(row) { const t = row.sn.dmm.text; return parseFloat(t); },
  result(k, v) { const i = document.querySelector(`[data-r="${k}"]`); i.value = String(v); },
  // put the cursors on the step: X1 at the trigger (screen centre), X2 where CH2 has gone frac of the way from its level
  // before the edge to its final level; returns the cursor reading
  stepCursor(frac) { const s = WQLAB.B.scope, a = s.last, v = a.ch[2].v, n = v.length, mid = Math.floor(n / 2);
    const lo = v[mid - 5], hi = v[n - 5]; let k = mid; while (k < n - 1 && (v[k] - lo) / (hi - lo) < frac) k++;
    const div = (k - mid) * a.dt / s.tdiv; WQLAB.ui.cur = { x1: 0, x2: +div.toFixed(2), y1: 0, y2: 0, k: 'x2' }; return div; },
  // cursors on two successive peaks of CH2 after the edge: dt between them, and each peak's height above the final value
  peaks() { const s = WQLAB.B.scope, a = s.last, r = a.ch[2].v, n = r.length, mid = Math.floor(n / 2), pk = [];
    const v = Array.from(r, (_, i) => { let t = 0, c = 0; for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6);
      j++) { t += r[j]; c++; } return t / c; });
    const c1 = a.ch[1].v, fin = c1.slice(n - 60, n - 10).reduce((x, y) => x + y, 0) / 50;   // the step's final level = CH1 after the edge
    for (let k = mid + 8; k < n - 8 && pk.length < 2;
      k++) if (v[k] >= Math.max(...v.slice(k - 8, k + 9)) && v[k] - fin > 0.05) { pk.push(k); k += 40; }
    return { pk, fin, dt: (pk[1] - pk[0]) * a.dt, d1: v[pk[0]] - fin, d2: v[pk[1]] - fin, tdiv: s.tdiv, vdiv: s.ch[2].vdiv }; },
  typeAll(row) { for (const c of WQLAB.S.record.cols) { const cd = WQLAB.S.record.conds.find(x => x.k === row.cond);
    if (cd.cols && !cd.cols.includes(c.k)) continue;
      const t = WQBENCHGEN.truthOf(c, row.sn, WQLAB.B); if (!t) continue; const u = cd.unit || c.unit || '';
        T.type(row, c.k, +(t.v / (WQBENCHGEN.UNIT[u] ?? 1)).toPrecision(6)); }
    return WQLAB.GEN.rows[WQLAB.GEN.rows.indexOf(row)]; },
  frames(n, dt) { for (let k = 0; k < (n || 4); k++) { WQLAB.B.scope.acquire(); WQLAB.B.slow(dt || 0.1); } },
  // V/div for channel c so the trace spans 2–6 divisions without clipping, as a student would turn the knob
  fit(c) { const s = WQLAB.B.scope; for (let k = 0; k < 8; k++) { T.frames(2); const m = s.measure(c);
      const v = WQBENCH.VDIVS.find(x => x * 5 >= m.vpp * (m.clip ? 10 : 1)) || 10;
      if (v === s.ch[c].vdiv && !m.clip) break; s.ch[c].vdiv = v; } },
  settle(n) { for (let k = 0; k < (n || 4); k++) { WQLAB.B.scope.acquire(); WQLAB.B.slow(0.1); } WQLAB.ui.dmmRead = WQLAB.B.dmm.read(); },
};
"""


def _rec(ev, cond, col="x"):
    """record a row, type in the meter's displayed value, return the row as checked"""
    return ev(f"(() => {{ T.settle(); const r = T.rec('{cond}'); T.type(r, '{col}', T.dmm(r)); "
              f"return {{ ok: r.ok, why: r.why, v: r.vals['{col}'] }}; }})()")


def test_e1_1_superposition_thevenin(tmp_path):
    with _Lab(tmp_path, "E1-1") as L:
        pg, ev = L.pg, L.pg.evaluate
        ev(JS)
        ev("""(() => { const B = WQLAB.B;
          B.place('R1k','a5','a10'); B.place('R2k2','b10','b15'); B.place('R470','c10','TN10');
          B.clip('ps1p','e5'); B.clip('ps1n','TN3'); B.clip('ps2p','e15'); B.clip('ps2n','TN17');
          B.ps.ch[1].v = 12; B.ps.ch[2].v = 6; B.ps.ch[1].i = 0.1; B.ps.ch[2].i = 0.1; B.ps.on = true;
          B.clip('dmmV','d10'); B.clip('dmmCom','TN12'); B.dmm.mode = 'DCV'; })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.psset", 30)
        r = _rec(ev, "both")
        assert r["ok"], r
        # E1 alone, the wrong way first: short CH2's place while CH2 is still on → CH2 goes into CC, the row is refused
        ev("WQLAB.B.wire('d15','TN15')")
        r = _rec(ev, "e1")
        assert not r["ok"] and "CC" in r["why"], r
        ev("(() => { const B = WQLAB.B; B.clip('ps2p', null); B.clip('ps2n', null); })()")
        r = _rec(ev, "e1")
        assert r["ok"], r
        ev("(() => { const B = WQLAB.B; B.remove(B.wires.find(w => w.a === 'd15').id); B.clip('ps2p','e15'); B.clip('ps2n','TN17');"
           " B.clip('ps1p', null); B.clip('ps1n', null); B.wire('d5','TN5'); })()")
        r = _rec(ev, "e2")
        assert r["ok"], r
        L.until("WQLAB.st.done.superpos", 20)
        ev("(() => { const B = WQLAB.B; B.remove(B.wires.find(w => w.a === 'd5').id); B.clip('ps1p','e5'); B.clip('ps1n','TN3');"
           " B.remove(B.parts.find(p => p.type === 'R470').id); })()")
        r = _rec(ev, "open")
        assert r["ok"], r
        # short-circuit current: the meter on the mA jack, but the mode left on volts first → refused; then right
        ev("WQLAB.B.dmm.jack = 'mA'")
        r = _rec(ev, "short")
        assert not r["ok"], r
        ev("WQLAB.B.dmm.mode = 'DCA'")
        r = _rec(ev, "short")
        assert r["ok"], r
        # forgetting to put the red lead back and measuring volts across the supply: with the limit at 0.1 A the supply goes
        # into CC and protects the fuse; with the limit opened up to 1 A the fuse blows
        ev("(() => { const B = WQLAB.B; B.clip('dmmV','TP1'); B.wire('TP2','d5'); })()")
        ev("(() => { for (let k = 0; k < 8; k++) { WQLAB.B.scope.acquire(); WQLAB.B.slow(0.3); } })()")
        assert ev("WQLAB.B.dmm.fuse") is True and ev("WQLAB.B.ps.read[1].cc") is True
        ev("WQLAB.B.ps.ch[1].i = 1")
        ev("(() => { for (let k = 0; k < 8; k++) { WQLAB.B.scope.acquire(); WQLAB.B.slow(0.3); } })()")
        assert ev("WQLAB.B.dmm.fuse") is False
        ev("(() => { const B = WQLAB.B; B.remove(B.wires.find(w => w.a === 'TP2').id); B.replaceFuse(); B.ps.ch[1].i = 0.1;"
           " B.dmm.jack = 'V'; B.dmm.mode = 'OHM'; B.clip('dmmV','d10');"
           " B.ps.on = false; for (const t of ['ps1p','ps1n','ps2p','ps2n']) B.clip(t, null); B.wire('d5','TN5'); "
           "B.wire('d15','TN15'); })()")
        r = _rec(ev, "dead")
        assert r["ok"], r
        ev("(() => { const B = WQLAB.B; B.remove(B.wires.find(w => w.a === 'd5').id); B.remove(B.wires.find(w => w.a === 'd15').id);"
           " B.clip('ps1p','e5'); B.clip('ps1n','TN3'); B.clip('ps2p','e15'); B.clip('ps2n','TN17'); B.ps.on = true; "
           "B.place('R470','c10','TN10'); B.dmm.mode = 'DCV'; })()")
        r = _rec(ev, "load")
        assert r["ok"], r
        # results from the student's own rows: Req = Uoc / Isc
        ev("""(() => { const v = (k) => WQLAB.GEN.ctx.val(k, 'x'); const uoc = v('open'), isc = v('short'), req = uoc / isc * 1000;
          T.result('sum', (v('e1') + v('e2')).toFixed(3)); T.result('uoc', uoc); T.result('isc', isc); T.result('req', req.toFixed(1));
          T.result('ul', (uoc * 470 / (req + 470)).toFixed(3)); document.querySelector('#lChk').click(); })()""")
        out = ev("document.querySelector('#lOut').textContent")
        assert ev("WQLAB.GEN.res.checked.all"), out
        ev("document.querySelector('#lRep').click()")
        L.until("WQLAB.st.done.report", 20)
        pg.screenshot(path=str(tmp_path / "e1_1.png"))
        time.sleep(1)
        recs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{L.port}/api/records/E1-1").read())["records"]
        assert any(r["values"].get("task") == "report" and r["values"].get("complete") == 1 for r in recs)
        assert any(r["values"].get("task") == "event" for r in recs)          # the blown fuse is in the record
        assert ev("Object.keys(WQLAB.st.done).length") == 12, ev("JSON.stringify(WQLAB.st.done)")
        assert L.errors == []


def _row(ev, cond):
    """record a row and type every column as the instruments showed it (a careful reader)"""
    return ev(f"(() => {{ const r = T.rec('{cond}'); const x = T.typeAll(r); return {{ ok: x.ok, why: x.why, vals: x.vals }}; }})()")


def _results(ev, vals):
    ev("(() => { const v = %s; for (const k in v) T.result(k, v[k]); document.querySelector('#lChk').click(); })()" % json.dumps(vals))
    return ev("({ all: WQLAB.GEN.res.checked.all, out: document.querySelector('#lOut').textContent })")


def _finish(L, ev, iid, n_tasks):
    ev("document.querySelector('#lRep').click()")
    L.until("WQLAB.st.done.report", 20)
    time.sleep(1)
    recs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{L.port}/api/records/{iid}").read())["records"]
    assert any(r["values"].get("task") == "report" and r["values"].get("complete") == 1 for r in recs)
    assert ev("Object.keys(WQLAB.st.done).length") == n_tasks, ev("JSON.stringify(WQLAB.st.done)")
    assert L.errors == []


def test_e1_2_first_order_transients(tmp_path):
    with _Lab(tmp_path, "E1-2") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("""(() => { const B = WQLAB.B, s = B.scope;
          B.place('R10k','a5','a10'); B.place('C10n','b10','TN10'); B.clip('genOut','c5'); B.clip('genGnd','TN2');
          B.clip('ch1','d5'); B.clip('ch1g','TN3'); B.clip('ch2','d10'); B.clip('ch2g','TN11');
          Object.assign(B.gen, { on: true, wave: 'square', freq: 500, vpp: 2, offset: 1 });
          s.tdiv = 1e-4; s.ch[1].vdiv = 0.5; s.ch[2].vdiv = 0.5; s.ch[1].off = -1; s.ch[2].off = -1;
            s.trig = { src: 1, level: 1, slope: 'rise', mode: 'AUTO' }; T.frames(3); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.genset && WQLAB.st.done.scope", 30)
        ev("(() => { WQLAB.B.scope.single = 'armed'; T.frames(2); })()")
        L.until("WQLAB.st.done.single", 20)
        ev("(() => { WQLAB.B.scope.single = null; T.frames(2); T.stepCursor(0.632); })()")
        r = _row(ev, "rc")
        assert r["ok"], r
        tau_rc = r["vals"]["tau"]
        ev("(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.type === 'R10k').id); B.place('R4k7','a5','a10'); T.frames(3); "
           "T.stepCursor(0.632); })()")
        r = _row(ev, "rc2")
        assert r["ok"], r
        tau_rc2 = r["vals"]["tau"]
        # RL: generator → 10 mH → 100 Ω → ground, CH2 on the resistor
        ev("""(() => { const B = WQLAB.B, s = B.scope; for (const p of [...B.parts]) B.remove(p.id);
          B.place('L10m','a5','a10'); B.place('R100','b10','TN10'); s.tdiv = 5e-5; s.ch[2].vdiv = 0.2; s.ch[2].off = -0.6;
            T.frames(3); T.stepCursor(0.632); })()""")
        r = _row(ev, "rl")
        assert r["ok"], r
        tau_rl = r["vals"]["tau"]
        # 1 MΩ / 1 nF: ×10 probe, then ×1
        ev("""(() => { const B = WQLAB.B, s = B.scope; for (const p of [...B.parts]) B.remove(p.id);
          B.place('R1M','a5','a10'); B.place('C1n','b10','TN10'); s.tdiv = 1e-3; s.ch[2].vdiv = 0.5; s.ch[2].off = -1; T.frames(4);
            T.stepCursor(0.632); })()""")
        L.until("WQLAB.st.done.rl", 10)
        r = _row(ev, "x10")
        assert not r["ok"] and "100 Hz" in r["why"], r     # still 500 Hz: the capacitor never fills
        ev("(() => { WQLAB.B.gen.freq = 100; T.frames(4); T.stepCursor(0.632); })()")
        r = _row(ev, "x10")
        assert r["ok"], r
        a10 = r["vals"]["vpp"]
        ev("(() => { const s = WQLAB.B.scope; s.probes[2] = 1; s.ch[2].set = 1; s.ch[2].vdiv = 0.2; s.ch[2].off = -0.5; "
           "T.frames(5); T.stepCursor(0.632); })()")
        r = _row(ev, "x1")
        assert r["ok"], r
        tau_x1, a1 = r["vals"]["tau"], r["vals"]["vpp"]
        res = _results(ev, {"trc": tau_rc, "trc2": tau_rc2, "trl": tau_rl, "tx1": tau_x1, "ratio": round(a1 / a10, 3)})
        assert res["all"], res
        _finish(L, ev, "E1-2", 11)


def test_e1_3_second_order_step(tmp_path):
    with _Lab(tmp_path, "E1-3") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("""(() => { const B = WQLAB.B, s = B.scope;
          B.place('R100','a5','a8'); B.place('L10m','b8','b13'); B.place('C10n','c13','TN13'); B.clip('genOut','c5');
            B.clip('genGnd','TN2');
          B.clip('ch1','d5'); B.clip('ch1g','TN3'); B.clip('ch2','d13'); B.clip('ch2g','TN14');
          Object.assign(B.gen, { on: true, wave: 'square', freq: 500, vpp: 2, offset: 1 });
          s.tdiv = 5e-5; s.ch[2].vdiv = 1; s.ch[2].off = -2; s.trig = { src: 1, level: 1, slope: 'rise', mode: 'AUTO' }; T.frames(3);
            })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.genset && WQLAB.st.done.scope", 30)
        p = ev("T.peaks()")
        ev(f"WQLAB.ui.cur = {{ x1: {p['pk'][0]}, x2: {p['pk'][1]}, y1: 0, y2: 0, k: 'x1' }}")
        # cursor positions in divisions from the screen centre
        ev("(() => { const s = WQLAB.B.scope, a = s.last, n = a.ch[2].v.length, mid = Math.floor(n / 2), p = T.peaks();"
           " const X = (k) => +((k - mid) * a.dt / s.tdiv).toFixed(3), Y = (v) => +((v + s.ch[2].off) / s.ch[2].vdiv).toFixed(3);"
           " window._p = p; WQLAB.ui.cur = { x1: X(p.pk[0]), x2: X(p.pk[1]), y1: Y(p.fin), y2: Y(p.fin + p.d1), k: 'x1' }; "
           "T.frames(1); })()")
        r = _row(ev, "td")
        assert r["ok"], r
        td = r["vals"]["dt"]
        ev("(() => { const s = WQLAB.B.scope, p = window._p, Y = (v) => +((v + s.ch[2].off) / s.ch[2].vdiv).toFixed(3); "
           "WQLAB.ui.cur.y2 = Y(p.fin + p.d1); T.frames(1); })()")
        r = _row(ev, "p1")
        assert r["ok"], r
        d1 = r["vals"]["dv"]
        ev("(() => { const s = WQLAB.B.scope, p = window._p, Y = (v) => +((v + s.ch[2].off) / s.ch[2].vdiv).toFixed(3); "
           "WQLAB.ui.cur.y2 = Y(p.fin + p.d2); T.frames(1); })()")
        r = _row(ev, "p2")
        assert r["ok"], r
        d2 = r["vals"]["dv"]
        # critical damping with the pot: set it to 2√(L/C) − 50 − R_L as a student would after a few tries
        ev("""(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.type === 'R100').id); const p = B.place('POT10k','f20');
          const rc = 2 * Math.sqrt(B.real.L10m / B.real.C10n) - 50 - B.dcr.L10m; p.pos = (rc - 0.5) / B.real.POT10k;
          B.wire('g20','e5'); B.wire('g21','d8'); T.frames(3); })()""")
        L.until("WQLAB.st.done.crit", 20)
        ev("""(() => { const B = WQLAB.B; const p = B.parts.find(p => p.type === 'POT10k'); B.gen.on = false;
          B.remove(B.wires.find(w => w.a === 'g20').id); B.remove(B.wires.find(w => w.a === 'g21').id);
          B.remove(p.id); const q = B.place('POT10k','h20'); q.pos = p.pos; B.dmm.mode = 'OHM'; B.clip('dmmV','i20');
            B.clip('dmmCom','i21'); T.settle(); })()""")
        r = _row(ev, "rpot")
        assert r["ok"], r
        rpot = r["vals"]["x"]
        ev("""(() => { const B = WQLAB.B; B.gen.on = true; B.place('R10k','a5','a8'); T.frames(3); })()""")
        L.until("WQLAB.st.done.over", 20)
        import math
        res = _results(ev, {"td": td, "dec": round(math.log(d1 / d2), 4), "rcrit": rpot, "rpot": rpot})
        assert res["all"], res
        _finish(L, ev, "E1-3", 11)


def test_e1_5_two_port(tmp_path):
    with _Lab(tmp_path, "E1-5") as L:
        ev = L.pg.evaluate
        ev(JS)
        # network: port 1 = col 5, m = col 10, port 2 = col 15, common = top − rail
        ev("""(() => { const B = WQLAB.B; B.place('R1k','a5','a10'); B.place('R2k2','b10','TN10'); B.place('R470','c10','c15');
          B.clip('ps1p','e5'); B.clip('ps1n','TN2'); B.ps.ch[1].v = 10; B.ps.ch[1].i = 0.1; B.ps.on = true;
          B.dmm.mode = 'DCV'; B.clip('dmmV','d5'); B.clip('dmmCom','TN6'); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.psset", 30)
        v = {}
        def rec(cond):
            r = ev(f"(() => {{ T.settle(); const r = T.rec('{cond}'); T.type(r, 'x', T.dmm(r)); "
                   f"return {{ ok: r.ok, why: r.why, v: r.vals.x }}; }})()")
            assert r["ok"], (cond, r)
            v[cond] = r["v"]
        rec("o2_u1")
        # I1: supply + to a free column (20), the meter from there to port 1
        ev("(() => { const B = WQLAB.B; B.clip('ps1p','e20'); B.dmm.jack = 'mA'; B.dmm.mode = 'DCA'; B.clip('dmmV','d20'); "
           "B.clip('dmmCom','d5'); })()")
        rec("o2_i1")
        ev("(() => { const B = WQLAB.B; B.clip('ps1p','e5'); B.dmm.jack = 'V'; B.dmm.mode = 'DCV'; B.clip('dmmV','d15'); "
           "B.clip('dmmCom','TN6'); })()")
        rec("o2_u2")
        ev("(() => { const B = WQLAB.B; B.dmm.jack = 'mA'; B.dmm.mode = 'DCA'; })()")
        rec("s2_i2")
        ev("(() => { const B = WQLAB.B; B.wire('e15','TN15'); B.clip('ps1p','e20'); B.clip('dmmV','d20'); B.clip('dmmCom','d5'); })()")
        rec("s2_i1")
        # drive port 2
        ev("(() => { const B = WQLAB.B; B.remove(B.wires.find(w => w.a === 'e15').id); B.clip('ps1p','e15'); B.dmm.jack = 'V'; "
           "B.dmm.mode = 'DCV'; B.clip('dmmV','d15'); B.clip('dmmCom','TN6'); })()")
        rec("o1_u2")
        ev("(() => { const B = WQLAB.B; B.clip('ps1p','e20'); B.dmm.jack = 'mA'; B.dmm.mode = 'DCA'; B.clip('dmmV','d20'); "
           "B.clip('dmmCom','d15'); })()")
        rec("o1_i2")
        ev("(() => { const B = WQLAB.B; B.clip('ps1p','e15'); B.dmm.jack = 'V'; B.dmm.mode = 'DCV'; B.clip('dmmV','d5'); "
           "B.clip('dmmCom','TN6'); })()")
        rec("o1_u1")
        L.until("WQLAB.st.done.recip", 20)
        z = {"z11": v["o2_u1"] / v["o2_i1"], "z21": v["o2_u2"] / v["o2_i1"], "z12": v["o1_u1"] / v["o1_i2"], "z22": v["o1_u2"] / v["o1_i2"]}
        res = _results(ev, {**{k: round(x * 1000, 1) for k, x in z.items()}, "a": round(v["o2_u1"] / v["o2_u2"], 4)})
        assert res["all"], res
        _finish(L, ev, "E1-5", 12)


E21_WIRE = """(() => { const B = WQLAB.B, s = B.scope;
  B.clip('ps1p', 'TP1'); B.clip('ps1n', 'TN1'); B.clip('psG', 'TN2'); B.ps.ch[1].v = 12; B.ps.ch[1].i = 0.1; B.ps.on = true;
  B.place('Q9013', 'a14'); B.place('R47k', 'b15', 'TP15'); B.place('R10k', 'c15', 'TN15');
  B.place('R2k2', 'b16', 'TP16'); B.place('R470', 'b14', 'TN14'); B.place('C100u', 'c14', 'TN13');
  B.place('C10u', 'd15', 'd19'); B.place('C10u', 'd16', 'd22'); B.place('R10k', 'e22', 'TN22');
  B.dmm.mode = 'DCV'; B.clip('dmmV', 'e15'); B.clip('dmmCom', 'TN24'); })()"""


def test_e2_1_common_emitter(tmp_path):
    with _Lab(tmp_path, "E2-1") as L:
        ev = L.pg.evaluate
        ev(JS)
        # the input capacitor in backwards first: it bulges and the bias collapses
        ev("(() => { const B = WQLAB.B; B.clip('ps1p','TP1'); B.clip('ps1n','TN1'); B.clip('psG','TN2');"
           " B.ps.ch[1].v = 12; B.ps.ch[1].i = 0.1; B.ps.on = true; B.place('R47k','b15','TP15'); B.place('R10k','c15','TN15');"
           " B.place('C10u','d19','d15'); B.clip('genOut','e19');"
           " B.clip('genGnd','TN20'); B.gen.on = true; T.frames(12, 0.3); })()")
        assert ev("WQLAB.B.events.some(e => e.kind === 'bulge')")
        ev("(() => { const B = WQLAB.B; for (const p of [...B.parts]) B.remove(p.id); B.gen.on = false; B.clip('genOut', null); })()")
        ev(E21_WIRE)
        L.until("WQLAB.st.done.wire && WQLAB.st.done.psset", 30)
        for cond, hole in (("vb", "e15"), ("ve", "e14"), ("vc", "e16")):
            ev(f"(() => {{ WQLAB.B.clip('dmmV', '{hole}'); T.settle(6); }})()")
            r = _row(ev, cond)
            assert r["ok"], (cond, r)
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.clip('genOut','e19'); B.clip('genGnd','TN20'); B.clip('ch1','a19');
          B.clip('ch1g','TN21');
          B.clip('ch2','c22'); B.clip('ch2g','TN23'); Object.assign(B.gen, { on: true, wave: 'sine', freq: 1000, vpp: 0.01, offset: 0 });
          s.tdiv = 2e-4; s.ch[1].vdiv = 0.002; s.ch[2].vdiv = 0.5; s.ch[1].coup = s.ch[2].coup = 'AC';
            s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' };
          T.frames(10); })()""")
        L.until("WQLAB.st.done.gen", 30)
        r = _row(ev, "amp")
        assert r["ok"], r
        av = r["vals"]["vo"] / r["vals"]["vi"]
        ev("(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.pins.includes('e22')).id); B.scope.ch[2].vdiv = 0.5; "
           "T.frames(8); })()")
        r = _row(ev, "open")
        assert r["ok"], r
        avo = r["vals"]["vo"] / r["vals"]["vi"]
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.place('R10k','e22','TN22'); B.place('R4k7','a25','a19');
          B.clip('genOut','b25'); B.clip('ch1','c25');
          B.clip('ch2','b19'); s.ch[1].vdiv = 0.002; s.ch[2].vdiv = 0.001; T.frames(8); })()""")
        r = _row(ev, "rs")
        assert r["ok"], r
        vs, vi = r["vals"]["vi"], r["vals"]["vo"]
        ri = 4.7 * vi / (vs - vi)
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.remove(B.parts.find(p => p.type === 'R4k7').id); B.clip('genOut','e19');
          B.clip('ch1','a19');
          B.clip('ch2','c22'); B.remove(B.parts.find(p => p.type === 'C100u').id); s.ch[2].vdiv = 0.01; T.frames(8); })()""")
        r = _row(ev, "noce")
        assert r["ok"], r
        avn = r["vals"]["vo"] / r["vals"]["vi"]
        # f_H: back with C_E, sweep up until the output is 0.707 of mid-band (as found from the circuit's sweep)
        ev("(() => { const B = WQLAB.B, s = B.scope; B.place('C100u','c14','TN13'); s.ch[2].vdiv = 0.5; T.frames(10); })()")
        fh = ev("""(() => { const B = WQLAB.B, s = B.scope, g = (f) => { B.gen.freq = f; s.tdiv = W.TDIVS.find(t => t * 10 >= 3 / f);
          T.frames(3);
            return s.measure(2).vpp / s.measure(1).vpp; }; const g0 = g(1000); let lo = 1e4, hi = 2e7;
          for (let k = 0; k < 14; k++) { const m = Math.sqrt(lo * hi); if (g(m) > g0 * 0.707) lo = m; else hi = m;
            } g(Math.sqrt(lo * hi)); return Math.sqrt(lo * hi); })()""".replace("W.", "WQBENCH."))
        ev("(() => { const s = WQLAB.B.scope; s.ch[1].vdiv = 0.001; s.ch[2].vdiv = 0.2; T.frames(4); })()")
        r = _row(ev, "fh")
        assert r["ok"], r
        ev("(() => { const B = WQLAB.B, s = B.scope; B.gen.freq = 1000; B.gen.vpp = 0.15; s.tdiv = 2e-4; s.ch[1].vdiv = 0.05; "
           "s.ch[2].vdiv = 5; T.frames(8); })()")
        L.until("WQLAB.st.done.clip", 30)
        ic = ev("WQLAB.GEN.ctx.val('ve', 'x')") / ev("WQLAB.B.real.R470") * 1000
        res = _results(ev, {"ic": round(ic, 3), "av": round(av, 1), "avo": round(avo, 1), "ro": round(10000 * (avo / av - 1)),
                            "ri": round(ri, 3),
                            "avn": round(avn, 2), "fh": round(fh / 1000, 1)})
        assert res["all"], res
        _finish(L, ev, "E2-1", 12)


PM12 = ("B.clip('ps1p','TP1'); B.clip('ps1n','TN1'); B.clip('ps2p','TN3'); B.clip('ps2n','BN1'); B.clip('psG','TN2');"
        " B.ps.ch[1].v = 12; B.ps.ch[2].v = 12; B.ps.ch[1].i = 0.1; B.ps.ch[2].i = 0.1; B.ps.on = true;")


def test_e2_2_differential(tmp_path):
    with _Lab(tmp_path, "E2-2") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("(() => { const B = WQLAB.B; " + PM12 + """
          B.place('Q9013','a5'); B.place('Q9013','a20'); B.place('R10k','b7','TP7'); B.place('R10k','b22','TP22');
          B.place('POT100','f12'); B.wire('c5','g12'); B.wire('c20','g14'); B.place('R10k','h13','BN13');
          B.place('R10k','c6','TN6'); B.place('R10k','c21','TN21');
          B.dmm.mode = 'DCV'; B.clip('dmmV','d7'); B.clip('dmmCom','d22'); T.frames(6); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.pm12", 30)
        # zero the offset with the fine trim, as a student would: step the pot while watching the meter
        ev("""(() => { const B = WQLAB.B, p = B.parts.find(q => q.type === 'POT100');
          const od = () => { const [a, b] = B.dcVolts(['d7','d22']); return a - b; };
          let lo = 0, hi = 1; for (let k = 0; k < 14; k++) { p.pos = (lo + hi) / 2; if (od() > 0) hi = p.pos; else lo = p.pos; }
          p.pos = +(Math.round(p.pos * 1000) / 1000).toFixed(3); T.frames(4); })()""")
        L.until("WQLAB.st.done.zero", 20)
        r = ev("(() => { T.settle(6); const r = T.rec('off'); T.type(r, 'x', T.dmm(r)); return { ok: r.ok, why: r.why }; })()")
        assert r["ok"], r
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.clip('genOut','d6'); B.clip('genGnd','TN30'); B.clip('ch1','e6');
          B.clip('ch1g','TN29');
          Object.assign(B.gen, { on: true, wave: 'sine', freq: 1000, vpp: 0.02, offset: 0 }); B.dmm.mode = 'ACV';
          s.tdiv = 2e-4; s.ch[1].vdiv = 0.005; s.ch[1].coup = 'AC'; s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' };
            T.frames(8); })()""")
        r = ev("(() => { T.settle(4); const r = T.rec('ad'); T.typeAll(r); return { ok: r.ok, why: r.why, vals: r.vals }; })()")
        assert r["ok"], r
        ad = r["vals"]["x"] * 2 * 2 ** 0.5 / r["vals"]["vi"]
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.wire('e21','b6'); B.gen.vpp = 1; B.clip('ch2','e7'); B.clip('ch2g','TN28');
          s.ch[1].vdiv = 0.2; s.ch[2].vdiv = 0.1; s.ch[2].coup = 'AC'; T.frames(8); })()""")
        r = _row(ev, "ac")
        assert r["ok"], r
        acr = r["vals"]["vo"] / r["vals"]["vi"]
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.remove(B.parts.find(p => p.pins.includes('h13')).id);
          B.place('Q9013','f24'); B.wire('h13','h26'); B.place('R10k','g25','TN25'); B.place('R10k','h25','BN25');
            B.place('R4k7','i24','BN24');
          B.gen.vpp = 8; s.ch[1].vdiv = 2; s.ch[2].vdiv = 0.001; T.frames(10); })()""")
        L.until("WQLAB.st.done.ccwire", 20)
        r = _row(ev, "accc")
        assert r["ok"], r
        acc = r["vals"]["vo"] / r["vals"]["vi"]
        import math
        res = _results(ev, {"ad": round(ad, 2), "acr": round(acr, 4), "cmr": round(20 * math.log10(ad / 2 / acr), 2),
                            "cmc": round(20 * math.log10(ad / 2 / acc), 2)})
        assert res["all"], res
        _finish(L, ev, "E2-2", 10)


E23_WIRE = """(() => { const B = WQLAB.B, s = B.scope;
  B.clip('ps1p','TP1'); B.clip('ps1n','TN1'); B.clip('psG','TN2'); B.ps.ch[1].v = 12; B.ps.ch[1].i = 0.2; B.ps.on = true;
  B.wire('TN4','BN4'); B.place('Q9013','a5'); B.place('Q9013','a20');
  B.place('R47k','b6','TP6'); B.place('R10k','c6','TN6'); B.place('R4k7','b7','TP7');
  B.place('R100','c5','g8'); B.place('R1k','h8','BN8'); B.place('C100u','i8','BN9'); B.place('C10u','d7','d21');
  B.place('R47k','b21','TP21'); B.place('R10k','c21','TN21'); B.place('R2k2','b22','TP22'); B.place('R470','b20','TN20');
  B.place('C100u','c20','TN19'); B.place('C10u','d6','d2'); B.place('C10u','d22','d26'); B.place('R10k','e26','TN26');
  B.clip('genOut','e2'); B.clip('genGnd','TN30'); B.clip('ch1','a2'); B.clip('ch1g','TN29'); B.clip('ch2','b26'); B.clip('ch2g','TN28');
  Object.assign(B.gen, { on: true, wave: 'sine', freq: 1000, vpp: 0.002, offset: 0 });
  s.tdiv = 2e-4; s.ch[1].vdiv = 0.001; s.ch[2].vdiv = 0.5; s.ch[1].coup = s.ch[2].coup = 'AC';
    s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' };
  T.frames(10); })()"""

SWEEP_FH = """(() => { const B = WQLAB.B, s = B.scope, g = (f) => { B.gen.freq = f; s.tdiv = WQBENCH.TDIVS.find(t => t * 10 >= 3 / f);
  T.frames(3);
    return s.measure(2).vpp / s.measure(1).vpp; }; const g0 = g(1000); let lo = 1e4, hi = 2e7;
  for (let k = 0; k < 14; k++) { const m = Math.sqrt(lo * hi); if (g(m) > g0 * 0.707) lo = m; else hi = m; } g(Math.sqrt(lo * hi));
    return Math.sqrt(lo * hi); })()"""


def test_e2_3_negative_feedback(tmp_path):
    with _Lab(tmp_path, "E2-3") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(E23_WIRE)
        L.until("WQLAB.st.done.wire && WQLAB.st.done.psset", 30)
        ev("(() => { const s = WQLAB.B.scope; s.ch[2].vdiv = 1; T.frames(4); })()")
        r = _row(ev, "open")
        assert r["ok"], r
        ao = r["vals"]["vo"] / r["vals"]["vi"]
        fo = ev(SWEEP_FH)
        r = _row(ev, "openh")
        assert r["ok"], r
        ev("(() => { const B = WQLAB.B, s = B.scope; B.gen.freq = 1000; s.tdiv = 2e-4; B.place('R10k','c26','d5'); "
           "s.ch[2].vdiv = 0.05; T.frames(8); })()")
        L.until("WQLAB.st.done.closedw", 20)
        r = _row(ev, "closed")
        assert r["ok"], r
        af = r["vals"]["vo"] / r["vals"]["vi"]
        fc = ev(SWEEP_FH)
        r = _row(ev, "closedh")
        assert r["ok"], r
        # positive feedback: generator off, R_F from the output to the input
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.remove(B.parts.find(p => p.pins.includes('d5')).id); B.gen.on = false;
          B.clip('genOut', null);
          B.place('R10k','c26','a3'); B.wire('b3','b2'); s.tdiv = 1e-4; s.ch[2].vdiv = 2; s.ch[2].coup = 'DC'; s.trig.src = 2;
            T.frames(20); })()""")
        L.until("WQLAB.st.done.posfb", 30)
        res = _results(ev, {"ao": round(ao, 1), "af": round(af, 2), "d": round(ao / af, 2), "af0": 101, "bw": round(fc / fo, 2)})
        assert res["all"], res
        _finish(L, ev, "E2-3", 10)


U741 = "B.place('U741','f10'); B.wire('j13','BN13'); B.wire('a11','TP11');"     # 2 = B11, 3 = B12, 6 = T12


def test_e2_4_opamp_linear(tmp_path):
    with _Lab(tmp_path, "E2-4") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("(() => { const B = WQLAB.B, s = B.scope; " + PM12 + U741 + """
          B.wire('j12','TN12'); B.place('R10k','g11','g6'); B.place('R100k','h11','a5'); B.wire('b5','b12');
          B.clip('genOut','h6'); B.clip('genGnd','TN20'); B.clip('ch1','i6'); B.clip('ch1g','TN21'); B.clip('ch2','c12');
            B.clip('ch2g','TN22');
          Object.assign(B.gen, { on: true, wave: 'sine', freq: 1000, vpp: 1, offset: 0 });
          s.tdiv = 2e-4; s.ch[1].vdiv = 0.2; s.ch[2].vdiv = 2; s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' };
            T.frames(6); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.pm12", 30)
        r = _row(ev, "inv")
        assert r["ok"], r
        inv = r["vals"]["vo"] / r["vals"]["vi"]
        ev("(() => { WQLAB.B.ps.on = false; T.frames(6); })()")
        L.until("WQLAB.st.done.dead", 20)
        ev("""(() => { const B = WQLAB.B; B.ps.on = true; B.remove(B.wires.find(w => w.a === 'j12').id); B.wire('j12','j6');
          B.remove(B.parts.find(p => p.type === 'R10k').id); B.place('R10k','g11','TN9'); T.frames(6); })()""")
        r = _row(ev, "non")
        assert r["ok"], r
        non = r["vals"]["vo"] / r["vals"]["vi"]
        ev("""(() => { const B = WQLAB.B, s = B.scope; for (const t of ['R10k','R100k']) B.remove(B.parts.find(p => p.type === t).id);
          B.wire('h11','a5');
          s.ch[2].vdiv = 0.2; T.frames(6); })()""")
        r = _row(ev, "fol")
        assert r["ok"], r
        fol = r["vals"]["vo"] / r["vals"]["vi"]
        # back to inverting ×10, drive it into clipping
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.remove(B.wires.find(w => w.a === 'h11').id);
          B.remove(B.wires.find(w => w.a === 'j12').id);
          B.wire('j12','TN12'); B.place('R10k','g11','g6'); B.place('R100k','h11','a5'); B.gen.vpp = 3; s.ch[1].vdiv = 1;
            s.ch[2].vdiv = 5; T.frames(6); })()""")
        r = _row(ev, "vom")
        assert r["ok"], r
        vom = r["vals"]["vo"] / 2
        # slew: 10 kHz 2 Vpp square; cursors on the output's falling edge between +5 V and −5 V
        ev("""(() => { const B = WQLAB.B, s = B.scope; Object.assign(B.gen, { wave: 'square', freq: 10000, vpp: 2 }); s.tdiv = 1e-5;
          s.ch[2].vdiv = 5; T.frames(6);
          const a = s.last, v = a.ch[2].v, n = v.length, mid = Math.floor(n / 2); let k1 = mid; while (k1 < n - 1 && v[k1] > 5) k1++;
            let k2 = k1; while (k2 < n - 1 && v[k2] > -5) k2++;
          const X = (k) => +((k - mid) * a.dt / s.tdiv).toFixed(3);
            WQLAB.ui.cur = { x1: X(k1), x2: X(k2), y1: 1, y2: -1, k: 'x1', src: 2 }; })()""")
        r = _row(ev, "slew")
        assert r["ok"], r
        sr = r["vals"]["dv"] / r["vals"]["dt"]
        ev("""(() => { const B = WQLAB.B, s = B.scope; WQLAB.ui.cur = null; B.place('C10n','h12','c5');
          B.remove(B.parts.find(p => p.type === 'R100k').id);
          B.place('C10n','h11','a5'); B.remove(B.parts.find(p => p.pins.includes('h12')).id); B.place('R1M','i11','d5');
          Object.assign(B.gen, { wave: 'square', freq: 1000, vpp: 1 }); s.tdiv = 2e-4; s.ch[1].vdiv = 0.2; s.ch[2].vdiv = 1;
            T.frames(10); })()""")
        r = _row(ev, "integ")
        assert r["ok"], r
        ev("""(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.type === 'R1M').id);
          B.gen.on = false; B.clip('genOut', null); B.clip('ch1', null); T.frames(6); })()""")
        L.until("WQLAB.st.done.drift", 30)
        vin = 0.5
        res = _results(ev, {"inv": round(inv, 3), "non": round(non, 3), "fol": round(fol, 3), "vom": round(vom, 2), "sr": round(sr, 3),
                            "tri": round(vin * 0.5e-3 / (1e4 * 1e-8), 3)})
        assert res["all"], res
        _finish(L, ev, "E2-4", 12)


def _gain_rows(ev, cond, freqs):
    """record a row at each frequency, the V/div set so CH2 reads 2–8 divisions (as a student would); returns (f, gain)"""
    out = []
    for f in freqs:
        r = ev(f"""(() => {{ const B = WQLAB.B, s = B.scope; B.gen.freq = {f}; s.tdiv = WQBENCH.TDIVS.find(t => t * 10 >= 3 / {f});
          T.frames(3);
          for (let k = 0; k < 6; k++) {{ const m = s.measure(2);
            const v = WQBENCH.VDIVS.find(x => x * 6 >= m.vpp * (m.clip ? 10 : 1)) || 10; if (v === s.ch[2].vdiv && !m.clip) break;
            s.ch[2].vdiv = v; T.frames(2); }}
          const r = T.rec('{cond}'); const x = T.typeAll(r); return {{ ok: x.ok, why: x.why, vals: x.vals }}; }})()""")
        assert r["ok"], (cond, f, r)
        out.append((f, r["vals"]["vo"] / r["vals"]["vi"]))
    return out


def test_e2_5_active_filters(tmp_path):
    import math
    with _Lab(tmp_path, "E2-5") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("(() => { const B = WQLAB.B, s = B.scope; " + PM12 + U741 + """
          B.wire('g11','c12'); B.place('R10k','a3','a7'); B.place('R10k','b7','g12'); B.place('C10n','h12','TN14');
            B.place('C10n','c7','b12');
          B.clip('genOut','d3'); B.clip('genGnd','TN20'); B.clip('ch1','e3'); B.clip('ch1g','TN21'); B.clip('ch2','d12');
            B.clip('ch2g','TN22');
          Object.assign(B.gen, { on: true, wave: 'sine', freq: 200, vpp: 1, offset: 0 });
          s.ch[1].vdiv = 0.2; s.ch[2].vdiv = 0.2; s.ch[1].coup = s.ch[2].coup = 'AC';
            s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' }; T.frames(6); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.pm12", 30)
        f0 = ev("1 / (2 * Math.PI * WQLAB.B.real.R10k * WQLAB.B.real.C10n)")
        lp = _gain_rows(ev, "lp", [100, 200, 400])
        # find the −3 dB point by bisection on the screen readings, then record it
        fc = ev("""(() => { const B = WQLAB.B, s = B.scope, g = (f) => { B.gen.freq = f;
          s.tdiv = WQBENCH.TDIVS.find(t => t * 10 >= 3 / f); T.frames(3); return s.measure(2).vpp / s.measure(1).vpp; };
          const g0 = g(100); let lo = 200, hi = 5000; for (let k = 0; k < 12; k++) { const m = Math.sqrt(lo * hi);
            if (g(m) > 0.707 * g0) lo = m; else hi = m; } return Math.round(Math.sqrt(lo * hi)); })()""")
        lp += _gain_rows(ev, "lp", [fc])
        L.until("WQLAB.st.done.lpc", 20)
        hi = _gain_rows(ev, "lp", [round(6 * f0), round(20 * f0)])
        L.until("WQLAB.st.done.lps", 20)
        slope = (20 * math.log10(hi[1][1]) - 20 * math.log10(hi[0][1])) / math.log10(hi[1][0] / hi[0][0])
        ev("""(() => { const B = WQLAB.B; for (const p of [...B.parts].filter(p => p.type !== 'U741')) B.remove(p.id);
          B.place('C10n','a3','a7'); B.place('C10n','b7','g12'); B.place('R10k','h12','TN14'); B.place('R10k','c7','b12');
            T.frames(4); })()""")
        L.until("WQLAB.st.done.wireh", 20)
        _gain_rows(ev, "hp", [100000, 20000, 10000, 5000])
        fh = ev("""(() => { const B = WQLAB.B, s = B.scope, g = (f) => { B.gen.freq = f;
          s.tdiv = WQBENCH.TDIVS.find(t => t * 10 >= 3 / f); T.frames(3); return s.measure(2).vpp / s.measure(1).vpp; };
          const g0 = g(50000); let lo = 300, hi = 20000; for (let k = 0; k < 12; k++) { const m = Math.sqrt(lo * hi);
            if (g(m) > 0.707 * g0) hi = m; else lo = m; } return Math.round(Math.sqrt(lo * hi)); })()""")
        _gain_rows(ev, "hp", [fh])
        L.until("WQLAB.st.done.hpc", 20)
        res = _results(ev, {"fcl": round(fc / 1000, 3), "fch": round(fh / 1000, 3), "f0": round(f0 / 1000, 3), "slope": round(slope, 1)})
        assert res["all"], res
        _finish(L, ev, "E2-5", 10)


WIEN = """B.place('R10k','h11','a4'); B.wire('b4','TN4'); B.place('R10k','i11','c8'); B.place('R4k7','d8','b18'); B.wire('c18','c20');
  const pot = B.place('POT10k','a20'); B.wire('b21','b12'); B.place('R10k','c12','c16'); B.place('C10n','d16','g12');
  B.place('R10k','h12','TN12'); B.place('C10n','i12','TN14'); B.clip('ch2','a12'); B.clip('ch2g','TN25');"""


def test_e2_6_oscillators(tmp_path):
    with _Lab(tmp_path, "E2-6") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("(() => { const B = WQLAB.B, s = B.scope; " + PM12 + U741 + WIEN + """
          pot.pos = 0.3; s.tdiv = 5e-4; s.ch[2].vdiv = 0.05; s.trig = { src: 2, level: 0, slope: 'rise', mode: 'AUTO' }; T.frames(10);
            })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.pm12 && WQLAB.st.done.nostart", 40)
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.parts.find(p => p.type === 'POT10k').pos = 1; s.ch[2].vdiv = 5;
          WQLAB.ui.fft = true;
          for (let k = 0; k < 40; k++) { s.acquire(); B.slow(0.1); } })()""")
        r = _row(ev, "clip")
        assert r["ok"], r
        thd_clip = r["vals"]["thd"]
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.place('D4148','j11','e8'); B.place('D4148','a8','g11');
          B.parts.find(p => p.type === 'POT10k').pos = 0.6; s.ch[2].vdiv = 0.5;
          for (let k = 0; k < 40; k++) { s.acquire(); B.slow(0.1); } })()""")
        L.until("WQLAB.st.done.diodes", 20)
        r = _row(ev, "wien")
        assert r["ok"], r
        assert r["vals"]["thd"] < thd_clip / 3, (r, thd_clip)
        f_w = r["vals"]["f"]
        # square / triangle generator with two 741s
        ev("""(() => { const B = WQLAB.B, s = B.scope; WQLAB.ui.fft = false; for (const p of [...B.parts]) B.remove(p.id);
          for (const w of [...B.wires]) B.remove(w.id);
          B.place('U741','f5'); B.wire('j8','BN8'); B.wire('a6','TP6'); B.place('U741','f20'); B.wire('j23','BN23'); B.wire('a21','TP21');
          B.wire('h6','TN9'); B.place('R10k','i7','c22'); B.place('R22k','j7','b7'); B.wire('h22','TN24'); B.place('R10k','c7','g21');
            B.place('C100n','h21','d22');
          B.clip('ch1','d7'); B.clip('ch1g','TN26'); B.clip('ch2','a22'); s.tdiv = 5e-4; s.ch[1].vdiv = 5; s.ch[2].vdiv = 2; s.trig.src = 1;
          for (let k = 0; k < 20; k++) { s.acquire(); B.slow(0.1); } })()""")
        L.until("WQLAB.st.done.sq", 30)
        r = _row(ev, "sq")
        assert r["ok"], r
        res = _results(ev, {"f0": round(f_w), "gain": 3, "fsq": round(r["vals"]["f1"]), "tri": round(r["vals"]["vo"], 2)})
        assert res["all"], res
        _finish(L, ev, "E2-6", 10)


def test_e2_7_power_amp(tmp_path):
    with _Lab(tmp_path, "E2-7") as L:
        ev = L.pg.evaluate
        ev(JS)
        pm = PM12.replace("B.ps.ch[1].i = 0.1; B.ps.ch[2].i = 0.1;", "B.ps.ch[1].i = 1.5; B.ps.ch[2].i = 1.5;")
        ev("(() => { const B = WQLAB.B, s = B.scope; " + pm + U741 + """
          B.wire('j12','TN12'); B.place('R10k','g11','g6'); B.place('R47k','h11','c12');
          B.place('TIP41','a20'); B.wire('b21','TP21'); B.place('R1W','c22','c25');
          B.place('TIP42','f20'); B.wire('h21','BN21'); B.place('R1W','h22','b25');
          B.wire('g20','e20'); B.wire('d12','d20'); B.place('R8W','d25','TN25');
          B.clip('genOut','h6'); B.clip('genGnd','TN20'); B.clip('ch1','i6'); B.clip('ch1g','TN21'); B.clip('ch2','a25');
            B.clip('ch2g','TN22');
          Object.assign(B.gen, { on: true, wave: 'sine', freq: 1000, vpp: 0.4, offset: 0 }); WQLAB.ui.fft = true;
          s.tdiv = 1e-3; s.ch[1].vdiv = 0.1; s.ch[2].vdiv = 0.2; s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' };
            T.frames(8); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.pm12", 30)
        r = _row(ev, "xlocal")
        assert r["ok"], r
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.remove(B.parts.find(p => p.type === 'R47k').id); B.place('R47k','h11','e25');
          s.ch[2].vdiv = 0.5; T.frames(8); })()""")
        L.until("WQLAB.st.done.global", 20)
        r = _row(ev, "xglobal")
        assert r["ok"], r
        ev("""(() => { const B = WQLAB.B; B.remove(B.wires.find(w => w.a === 'g20').id); B.remove(B.wires.find(w => w.a === 'd12').id);
          B.place('R470','TP20','c20'); B.place('D4148','d20','d12'); B.place('D4148','a12','j20'); B.place('R470','i20','BN20');
            T.frames(8); })()""")
        L.until("WQLAB.st.done.bias", 20)
        r = _row(ev, "xbias")
        assert r["ok"], r
        L.until("WQLAB.st.done.better", 20)
        # drive up to just below clipping; the transistors get hot without heatsinks
        ev("(() => { const B = WQLAB.B, s = B.scope; B.gen.vpp = 2.2; s.ch[1].vdiv = 0.5; s.ch[2].vdiv = 2; T.frames(20, 0.5); })()")
        assert ev("WQLAB.B.events.some(e => e.kind === 'hot')"), ev("JSON.stringify(WQLAB.B.events)")
        ev("(() => { for (const p of WQLAB.B.parts) if (p.type.startsWith('TIP')) p.hs = true; T.frames(4); })()")
        L.until("WQLAB.st.done.hs", 20)
        ev("(() => { T.frames(6); })()")
        r = _row(ev, "pmax")
        assert r["ok"], r
        sn = ev("(() => { const r = WQLAB.GEN.rows[WQLAB.GEN.rows.length - 1]; "
                "return { i1: r.sn.ps1i, i2: r.sn.ps2i, rl: WQLAB.B.real.R8W }; })()")
        po = (r["vals"]["vo"] / 2 / 2 ** 0.5) ** 2 / sn["rl"]
        pv = 12 * (sn["i1"] + sn["i2"])
        res = _results(ev, {"po": round(po, 3), "pv": round(pv, 3), "eta": round(po / pv * 100, 1)})
        assert res["all"], res
        _finish(L, ev, "E2-7", 12)


E28 = """B.clip('acA','a3'); B.clip('acB','a8'); B.ac.on = true;
  B.place('D4007','b3','b12'); B.place('D4007','b8','c12'); B.place('D4007','TN3','c3'); B.place('D4007','TN8','c8');"""


def test_e2_8_regulated_supply(tmp_path):
    with _Lab(tmp_path, "E2-8") as L:
        ev = L.pg.evaluate
        ev(JS)
        # the filter capacitor in backwards first: it bulges
        ev("(() => { const B = WQLAB.B; " + E28 + " B.clip('ch1','a12'); B.clip('ch1g','TN25'); B.place('C470u','TN12','d12'); "
           "T.frames(12, 0.4); })()")
        assert ev("WQLAB.B.events.some(e => e.kind === 'bulge')")
        ev("""(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.type === 'C470u').id);
          B.place('C470u','d12','TN12'); T.frames(4); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.acon", 30)
        ev("""(() => { const B = WQLAB.B, s = B.scope; const u = B.place('U7805','a20'); B.wire('d13','b20'); B.wire('e12','e13');
          B.wire('b21','TN21');
          B.place('C10u','c22','TN22'); B.place('R5W','d22','TN23'); B.clip('ch2','e22'); B.clip('ch2g','TN26');
          s.ch[1].coup = s.ch[2].coup = 'AC'; s.ch[1].vdiv = 5; s.ch[2].vdiv = 1; s.tdiv = 5e-3;
            s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' };
          u.hs = true; T.frames(10, 0.5); })()""")
        L.until("WQLAB.st.done.full", 20)
        ev("T.fit(1); T.fit(2)")
        r = _row(ev, "small")
        assert r["ok"], r
        assert r["vals"]["ro"] > 10, r                      # 470 µF: the input dips below the dropout, the output ripples
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.remove(B.parts.find(p => p.type === 'C470u').id); B.place('C2200u','d12','TN12');
          s.ch[1].vdiv = 1; s.ch[2].vdiv = 0.002; T.frames(14, 0.5); })()""")
        r = _row(ev, "final")
        assert r["ok"], (r, ev("JSON.stringify(WQLAB.B.events.map(e => e.text))"))
        ev("(() => { const B = WQLAB.B; B.dmm.mode = 'DCV'; B.clip('dmmV','b22'); B.clip('dmmCom','TN27'); T.settle(4); })()")
        r = ev("(() => { const r = T.rec('vo'); T.type(r, 'x', T.dmm(r)); return { ok: r.ok, why: r.why }; })()")
        assert r["ok"], r
        L.until("WQLAB.st.done.cool && WQLAB.st.done.spec", 30)
        w = ev("(() => { const B = WQLAB.B, iL = 5 / B.real.R5W, rip = iL / (100 * 2200e-6), vin = 12 * Math.SQRT2 - 1.7 - rip / 2; "
               "return { rip, vin, pd: (vin - 5) * iL }; })()")
        res = _results(ev, {"rip": round(w["rip"], 2), "vin": round(w["vin"], 2), "pd": round(w["pd"], 2), "tj": round(25 + w["pd"] * 10)})
        assert res["all"], res
        _finish(L, ev, "E2-8", 10)
