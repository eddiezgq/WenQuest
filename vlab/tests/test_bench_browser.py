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
