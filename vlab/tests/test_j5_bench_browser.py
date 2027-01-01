"""J5 电工电子基础 on the electronics bench in a real browser (第 215 轮): each lab wired on the breadboard as its schematic,
instruments set, readings taken off the instruments and typed in, results checked, report saved — plus the consequence
each lab is built around (a supply driven into CC, an ohmmeter on a live circuit, distortion, an overloaded load cell)."""
from test_bench_browser import JS, PM12, U741, _finish, _results, _row
from test_robot_lab_browser import _Lab

# turn a pot until fn() reaches the target, whichever way the knob works
SEEK = """(() => { window.T.seek = (p, fn, want) => { p.pos = 0; const a = fn() - want; let lo = 0, hi = 1;
  for (let k = 0; k < 28; k++) { p.pos = (lo + hi) / 2; if ((fn() - want > 0) === (a > 0)) lo = p.pos; else hi = p.pos;
            } return fn(); }; })()"""


# how flat each side of CH2 is: the share of samples within 4 % of the swing from the top and from the bottom
FLAT = """(() => { const v = WQLAB.B.scope.last.ch[2].v, mx = Math.max(...v), mn = Math.min(...v), e = 0.04 * (mx - mn);
  return [v.filter(x => x > mx - e).length / v.length, v.filter(x => x < mn + e).length / v.length]; })()"""


def _settle_row(ev, cond):
    ev("T.settle(6)")
    return _row(ev, cond)


def test_j5_1_kirchhoff(tmp_path):
    with _Lab(tmp_path, "J5-1") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("""(() => { const B = WQLAB.B;
          B.place('R470','a5','a10'); B.place('R1k','b10','b15'); B.place('R2k2','c10','TN10');
          B.clip('ps1p','e5'); B.clip('ps1n','TN3'); B.clip('ps2p','e15'); B.clip('ps2n','TN17');
          B.ps.ch[1].v = 12; B.ps.ch[2].v = 9; B.ps.ch[1].i = 0.1; B.ps.ch[2].i = 0.1; B.ps.on = true;
          B.dmm.mode = 'DCV'; B.clip('dmmV','d5'); B.clip('dmmCom','TN12'); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.psset", 30)
        vals = {}
        legs = (("ue1", "d5", "TN12"), ("ue2", "d15", "TN12"), ("ur1", "d5", "d10"), ("ur2", "d15", "d10"), ("ur3", "d10", "TN12"))
        for cond, red, black in legs:
            ev(f"(() => {{ WQLAB.B.clip('dmmV','{red}'); WQLAB.B.clip('dmmCom','{black}'); }})()")
            r = _settle_row(ev, cond)
            assert r["ok"], (cond, r)
            vals[cond] = r["vals"]["x"]
        assert vals["ur2"] < 0                         # A sits above the 9 V battery
        # leads reversed on U_R3: the reading is negative and the row says the reference direction is wrong
        ev("(() => { WQLAB.B.clip('dmmV','TN12'); WQLAB.B.clip('dmmCom','d10'); })()")
        r = _settle_row(ev, "ur3")
        assert not r["ok"] and "反" in r["why"], r
        # the mistake: the meter switched to current and put straight across E1 — the supply drops into CC, the row is refused
        ev("(() => { const B = WQLAB.B; B.dmm.jack = 'mA'; B.dmm.mode = 'DCA'; B.clip('dmmV','d5'); B.clip('dmmCom','TN12'); })()")
        r = _settle_row(ev, "i1")
        assert not r["ok"], r
        assert ev("WQLAB.B.ps.read[1].cc") is True and abs(r["vals"]["x"] - 100) < 10      # the meter shows the limit current
        # I1: open R1 at A and put the meter in the gap, red lead on the R1 side
        ev("""(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.type === 'R470').id); B.place('R470','a5','a8');
          B.clip('dmmV','d8'); B.clip('dmmCom','d10'); })()""")
        r = _settle_row(ev, "i1")
        assert r["ok"], r
        vals["i1"] = r["vals"]["x"]
        ev("""(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.type === 'R470').id); B.place('R470','a5','a10');
          B.remove(B.parts.find(p => p.type === 'R1k').id); B.place('R1k','b15','b18'); B.clip('dmmV','c18');
            B.clip('dmmCom','e10'); })()""")
        r = _settle_row(ev, "i2")
        assert r["ok"], r
        vals["i2"] = r["vals"]["x"]
        assert vals["i2"] < 0                          # current flows back into the backup battery
        ev("""(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.type === 'R1k').id); B.place('R1k','b10','b15');
          B.remove(B.parts.find(p => p.type === 'R2k2').id); B.place('R2k2','c20','TN20'); B.clip('dmmV','e10');
            B.clip('dmmCom','d20'); })()""")
        r = _settle_row(ev, "i3")
        assert r["ok"], r
        vals["i3"] = r["vals"]["x"]
        L.until("WQLAB.st.done.kcl && WQLAB.st.done.kvl", 20)
        R1, R2, R3 = 470, 1000, 2200
        va = (vals["ue1"] / R1 + vals["ue2"] / R2) / (1 / R1 + 1 / R2 + 1 / R3)
        res = _results(ev, {"kcl": round(vals["i1"] + vals["i2"] - vals["i3"], 4),
                            "kvl1": round(vals["ue1"] - vals["ur1"] - vals["ur3"], 4),
                            "kvl2": round(vals["ue2"] - vals["ur2"] - vals["ur3"], 4),
                            "va": round(va, 3), "pb": round(-vals["ue2"] * vals["i2"], 3)})
        assert res["all"], res
        _finish(L, ev, "J5-1", 11)


def test_j5_2_thevenin(tmp_path):
    with _Lab(tmp_path, "J5-2") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev("""(() => { const B = WQLAB.B;
          B.place('R1k','a5','a10'); B.place('R2k2','b10','TN10'); B.place('R470','c10','c15');
          B.clip('ps1p','e5'); B.clip('ps1n','TN3'); B.clip('psG','TN2');
          B.ps.ch[1].v = 12; B.ps.ch[1].i = 0.1; B.ps.on = true;
          B.dmm.mode = 'DCV'; B.clip('dmmV','d15'); B.clip('dmmCom','TN16'); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.psset", 30)
        r = _settle_row(ev, "voc")
        assert r["ok"], r
        uoc = r["vals"]["x"]
        ev("(() => { const B = WQLAB.B; B.dmm.jack = 'mA'; B.dmm.mode = 'DCA'; })()")
        r = _settle_row(ev, "isc")
        assert r["ok"], r
        isc = r["vals"]["x"]
        # the ohmmeter on the live circuit: refused (the meter shows ----); then the source removed and shorted
        ev("(() => { const B = WQLAB.B; B.dmm.jack = 'V'; B.dmm.mode = 'OHM'; B.clip('dmmV','e15'); })()")
        r = _settle_row(ev, "req")
        assert not r["ok"] and "除源" in r["why"], r
        ev("(() => { const B = WQLAB.B; B.ps.on = false; B.clip('ps1p', null); B.clip('ps1n', null); B.wire('d5','TN5'); })()")
        r = _settle_row(ev, "req")
        assert r["ok"], r
        # the load: a 10 kΩ pot as a rheostat, the meter in series, CH1 on the load on DC coupling
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.remove(B.wires.find(w => w.a === 'd5').id); B.clip('ps1p','e5');
            B.clip('ps1n','TN3');
          B.ps.on = true; B.place('POT10k','f20'); B.wire('g21','TN21');
          B.dmm.jack = 'mA'; B.dmm.mode = 'DCA'; B.clip('dmmV','e15'); B.clip('dmmCom','g20');
          B.clip('ch1','h20'); B.clip('ch1g','TN22'); s.ch[1].coup = 'DC'; s.ch[1].vdiv = 2; s.tdiv = 1e-3; })()""")
        L.until("WQLAB.st.done.load", 30)
        for pos in (0.05, 0.12, 0.25, 0.45, 0.8):
            ev(f"(() => {{ WQLAB.B.parts.find(p => p.type === 'POT10k').pos = {pos}; T.frames(3); }})()")
            r = _settle_row(ev, "ext")
            assert r["ok"], (pos, r)
        # half voltage: the pot turned until the load voltage is U_oc / 2
        ev("""(() => { const B = WQLAB.B, p = B.parts.find(q => q.type === 'POT10k'), C = WQLAB.GEN.ctx, want = %f / 2;
          let lo = 0, hi = 1; for (let k = 0; k < 24; k++) { p.pos = (lo + hi) / 2; const m = C.match('load');
            if (B.dcVolts([C.holeOn(m.map.l)])[0] > want) hi = p.pos; else lo = p.pos; }
          T.frames(3); })()""" % uoc)
        r = _settle_row(ev, "half")
        assert r["ok"], r
        u, i = r["vals"]["u"], r["vals"]["im"]
        req = uoc / isc * 1000
        res = _results(ev, {"uoc": uoc, "isc": isc, "req": round(req, 1), "rl": round(u / (i / 1000), 1),
                            "pmax": round(uoc * uoc / (4 * req) * 1000, 3)})
        assert res["all"], res
        assert ev("document.querySelector('#lPlot') !== null")
        _finish(L, ev, "J5-2", 10)


J56_WIRE = ("(() => { const B = WQLAB.B; B.clip('ps1p','TP1'); B.clip('ps1n','TN1'); B.clip('psG','TN2');"
            " B.ps.ch[1].v = 12; B.ps.ch[1].i = 0.1; B.ps.on = true;"
            " B.place('Q9013','a14'); B.place('R10k','TP12','a12'); B.place('POT100k','f11'); B.wire('b12','g11'); B.wire('h12','b15');"
            " B.place('R10k','c15','TN15'); B.place('R2k2','b16','TP16'); B.place('R100','c14','a20'); B.place('R1k','b20','TN20');"
            " B.place('C100u','c20','TN19'); B.place('C10u','d15','d19'); B.place('C10u','d16','d22'); B.place('R2k2','e22','TN22');"
            " B.dmm.mode = 'DCV'; B.clip('dmmCom','TN25'); B.clip('dmmV','e14'); })()")


def test_j5_6_bias_and_distortion(tmp_path):
    with _Lab(tmp_path, "J5-6") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(SEEK)
        ev(J56_WIRE)
        L.until("WQLAB.st.done.wire && WQLAB.st.done.psset", 30)
        # turn R_W until U_E = 2.00 V
        ev("""(() => { const B = WQLAB.B, p = B.parts.find(q => q.type === 'POT100k'), C = WQLAB.GEN.ctx;
          const ue = () => { const m = C.match('base'); return B.dcVolts([C.holeOn(m.map.e)])[0]; };
          let lo = 0, hi = 1; for (let k = 0; k < 22; k++) { p.pos = (lo + hi) / 2; if (ue() > 2.2) lo = p.pos; else hi = p.pos;
            } T.frames(4); })()""")
        L.until("WQLAB.st.done.ic2", 30)
        v = {}
        for cond, hole in (("vb", "e15"), ("ve", "e14"), ("vc", "e16")):
            ev(f"(() => {{ WQLAB.B.clip('dmmV', '{hole}'); }})()")
            r = _settle_row(ev, cond)
            assert r["ok"], (cond, r)
            v[cond] = r["vals"]["x"]
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.clip('genOut','e19'); B.clip('genGnd','TN21'); B.clip('ch1','a19');
            B.clip('ch1g','TN23');
          B.clip('ch2','c22'); B.clip('ch2g','TN24'); Object.assign(B.gen, { on: true, wave: 'sine', freq: 1000, vpp: 0.1, offset: 0 });
          s.tdiv = 2e-4; s.ch[1].vdiv = 0.02; s.ch[2].vdiv = 0.5; s.ch[1].coup = s.ch[2].coup = 'AC';
          s.trig = { src: 1, level: 0, slope: 'rise', mode: 'AUTO' }; T.frames(10); T.fit(2); })()""")
        L.until("WQLAB.st.done.gen", 30)
        r = _row(ev, "amp")
        assert r["ok"], r
        av = r["vals"]["vo"] / r["vals"]["vi"]
        ev("(() => { const B = WQLAB.B; B.remove(B.parts.find(p => p.pins.includes('e22')).id); T.frames(8); T.fit(2); })()")
        r = _row(ev, "open")
        assert r["ok"], r
        avo = r["vals"]["vo"] / r["vals"]["vi"]
        ev("(() => { WQLAB.B.place('R2k2','e22','TN22'); T.frames(6); })()")
        # saturation: R_W turned down, 100 mVpp in, FFT on
        ev("""(() => { const B = WQLAB.B, s = B.scope; WQLAB.ui.fft = true; s.tdiv = 5e-4; B.gen.vpp = 0.4; s.ch[1].vdiv = 0.1;
          const C = WQLAB.GEN.ctx, ue = () => { const m = C.match('amp'); return B.dcVolts([C.holeOn(m.map.e)])[0]; };
          T.seek(B.parts.find(q => q.type === 'POT100k'), ue, 3.65); T.frames(16, 0.3); T.fit(2); })()""")
        r = _row(ev, "sat")
        assert r["ok"], r
        # which side is flattened: saturation clips the bottom of the (inverted) output
        bot = ev(FLAT)
        assert bot[1] > bot[0], bot
        ev("""(() => { const B = WQLAB.B, s = B.scope; B.gen.vpp = 0.4; s.ch[1].vdiv = 0.1;
          B.parts.find(q => q.type === 'POT100k').pos = 1; T.frames(16, 0.3); T.fit(2); })()""")
        r = _row(ev, "cut")
        assert r["ok"], r
        top = ev(FLAT)
        assert top[0] > top[1], top
        # back to the middle and raise the input until THD sits between 1 % and 3 %
        ev("""(() => { const B = WQLAB.B, p = B.parts.find(q => q.type === 'POT100k'), C = WQLAB.GEN.ctx;
          const ue = () => { const m = C.match('amp'); return B.dcVolts([C.holeOn(m.map.e)])[0]; };
          let lo = 0, hi = 1; for (let k = 0; k < 22; k++) { p.pos = (lo + hi) / 2; if (ue() > 2.4) lo = p.pos; else hi = p.pos; }
          T.frames(16, 0.3); })()""")
        vom = ev("""(() => { const B = WQLAB.B, s = B.scope; const thd = () => { T.frames(4); T.fit(2); const t = s.thd(2, 1000);
            return t ? t.thd * 100 : 0; };
          let lo = 0.1, hi = 2; for (let k = 0; k < 14; k++) { B.gen.vpp = +((lo + hi) / 2).toFixed(4);
            s.ch[1].vdiv = WQBENCH.VDIVS.find(x => x * 5 >= B.gen.vpp);
            const t = thd(); if (t < 2) lo = B.gen.vpp; else hi = B.gen.vpp; }
          B.gen.vpp = lo; s.ch[1].vdiv = WQBENCH.VDIVS.find(x => x * 5 >= B.gen.vpp); return [thd(), lo]; })()""")
        vom, amp = vom
        assert 0.8 <= vom <= 3.5, (vom, amp)
        r = _row(ev, "max")
        assert r["ok"], r
        uom = r["vals"]["vo"]
        res = _results(ev, {"ic": round(v["ve"] / 1100 * 1000, 3), "uce": round(v["vc"] - v["ve"], 3), "av": round(av, 1),
                            "avo": round(avo, 1), "ro": round(2200 * (avo / av - 1)), "uom": uom})
        assert res["all"], res
        _finish(L, ev, "J5-6", 12)


# load cell at a3 (E+ a3, E− a4, S+ a5, S− a6); U1 at f10, U2 at f20 (each: 2 = g?1, 3 = g?2, 6 = d?2, 7 = d?1, 4 = j?3)
J57_WIRE = ("(() => { const B = WQLAB.B; " + PM12 + U741 + " B.place('U741','f20'); B.wire('j23','BN23'); B.wire('a21','TP21');"
            " B.place('LC5','a3'); B.wire('b3','TP3'); B.wire('b4','TN4');"
            " B.place('R1k','c5','g11'); B.place('R100k','h11','c12');"
            " B.place('R1k','c6','g12'); B.place('R100k','h12','TN12');"
            " B.place('POT10k','a26'); B.wire('h10','c26'); B.wire('b13','b28'); B.wire('d27','BN27');"
            " B.place('R4k7','d12','g21'); B.place('R4k7','h21','b18'); B.place('POT10k','c16'); B.wire('d17','b22');"
            " B.wire('i22','TN22');"
            " B.dmm.mode = 'DCV'; })()")


def test_j5_7_weighing_platform(tmp_path):
    with _Lab(tmp_path, "J5-7") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(SEEK)
        ev(J57_WIRE)
        L.until("WQLAB.st.done.wire && WQLAB.st.done.pm12", 30)
        lc = "WQLAB.B.parts.find(p => p.type === 'LC5')"
        rows = {}

        def take(cond, red, black, kg):
            ev(f"(() => {{ const B = WQLAB.B; B.load({lc}.id, {kg}); B.clip('dmmV','{red}'); B.clip('dmmCom','{black}'); }})()")
            r = _settle_row(ev, cond)
            assert r["ok"], (cond, r)
            rows[cond] = r["vals"]["x"]
        take("exc", "c3", "c4", 0)
        take("b0", "d5", "d6", 0)
        take("b5", "d5", "d6", 5)
        # zero: the null pot turned until the empty output is within ±10 mV
        ev(f"""(() => {{ const B = WQLAB.B, C = WQLAB.GEN.ctx; B.load({lc}.id, 0);
          const out = () => {{ const m = C.match('full'); return B.dcVolts([C.holeOn(m.map.out)])[0]; }};
          return T.seek(B.parts.find(p => p.type === 'POT10k' && p.pins.includes('a26')), out, 0); }})()""")
        take("zero", "c22", "TN24", 0)
        take("o1", "b12", "TN24", 5)
        # calibration: R_W turned until 5 kg reads 5.000 V
        ev(f"""(() => {{ const B = WQLAB.B, C = WQLAB.GEN.ctx; B.load({lc}.id, 5);
          const out = () => {{ const m = C.match('full'); return B.dcVolts([C.holeOn(m.map.out)])[0]; }};
          return T.seek(B.parts.find(p => p.type === 'POT10k' && p.pins.includes('c16')), out, 5); }})()""")
        for c, kg in (("cal", 5), ("l05", 0.5), ("l1", 1), ("l2", 2)):
            take(c, "c22", "TN24", kg)
        take("over", "c22", "TN24", 20)
        assert rows["over"] > 9.5                       # the output is stuck near the rail
        assert ev("WQLAB.B.events.some(e => e.kind === 'bent')")
        # a row "before overload" can no longer be taken
        ev(f"(() => {{ WQLAB.B.load({lc}.id, 0); }})()")
        r = _settle_row(ev, "zero")
        assert not r["ok"] and "超载" in r["why"], r
        take("after", "c22", "TN24", 0)
        assert abs(rows["after"]) > 0.05
        sens = (rows["b5"] - rows["b0"]) / rows["exc"]
        lin = max(abs(rows[k] - kg) * 1000 for k, kg in (("l05", 0.5), ("l1", 1), ("l2", 2)))
        res = _results(ev, {"sens": round(sens, 4), "ad": round(abs(rows["o1"]) / (abs(rows["b5"] - rows["b0"]) / 1000), 2),
                            "a2": round(rows["cal"] / abs(rows["o1"]), 4), "lin": round(lin, 1),
                            "shift": round(abs(rows["after"]) * 1000, 1)})
        assert res["all"], res
        _finish(L, ev, "J5-7", 13)


MAJ = ("(() => { const B = WQLAB.B; B.clip('lgV','TP1'); B.clip('lgG','TN1');"
       " B.place('U7400','f5'); B.wire('a5','TP5'); B.wire('j11','TN11'); B.wire('h6','h8'); B.wire('i9','b10'); B.wire('h5','c9');"
       " B.place('U7420','f20'); B.wire('a20','TP20'); B.wire('g26','TN26'); B.wire('g24','TP24');"
       " B.wire('i7','g20'); B.wire('j10','g21'); B.wire('c11','g23');"
       " B.clip('sw1','i5'); B.clip('sw2','i6'); B.clip('sw3','h9'); B.clip('led1','h25'); WQLOGIC.L(B).on = true;"
           " WQLOGIC.step(B, 0.02); })()")
CNT = ("(() => { const B = WQLAB.B; for (const p of [...B.parts]) B.remove(p.id); for (const w of [...B.wires]) B.remove(w.id);"
       " for (const t of Object.keys(B.clips)) if (t !== 'lgV' && t !== 'lgG') B.clip(t, null);"
       " B.place('U74161','f3'); B.wire('a3','TP3'); B.wire('j10','TN10'); B.wire('j9','TP9'); B.wire('a10','TP10'); B.wire('a9','TP19');"
       " B.place('U7400','f14'); B.wire('a14','TP14'); B.wire('j20','TN20'); B.wire('c6','g14'); B.wire('c7','g15'); B.wire('h16','g3');"
       " B.clip('cp','g4');"
       " B.place('U7448','f22'); B.wire('a22','TP22'); B.wire('j29','TN29'); B.wire('b5','g28'); B.wire('b6','g22');"
           " B.wire('b7','g23'); B.wire('b8','g27');"
       " for (const [s, h] of [['a','c25'],['b','c26'],['c','c27'],['d','c28'],['e','c29'],['f','c23'],['g','c24']]) B.clip('sg' + s, h);"
       " WQLOGIC.step(B, 0.02); })()")
# put the analyzer's cursors on the first span (low pulse, or rising edge to rising edge) of channel k in a frozen capture
CUR = """((k, kind) => { const la = WQLAB.ui.la; la.cap = WQLOGIC.capture(WQLAB.B, la); la.run = false; const cap = la.cap;
  let sp; if (kind === 'low') sp = WQLOGIC.pulses(cap, k, 0)[0];
  else { const ed = cap.rows[k].filter((x, i) => i > 0 && x[1] === 1).map(x => x[0]); sp = [ed[0], ed[1]]; }
  la.cur = { x1: +((sp[0] - cap.t0) / cap.tdiv).toFixed(4), x2: +((sp[1] - cap.t0) / cap.tdiv).toFixed(4), k: 'x1' };
  WQLAB.ui.laRead = WQLOGIC.cursors(cap, la.cur.x1, la.cur.x2); return [cap.trig, WQLAB.ui.laRead.dt]; })"""


def test_j5_8_logic_and_counters(tmp_path):
    with _Lab(tmp_path, "J5-8") as L:
        ev = L.pg.evaluate
        ev(JS)
        assert ev("!!document.querySelector('.lgbox') && !!document.querySelector('.labox')")
        ev(MAJ)
        L.until("WQLAB.st.done.maj", 30)
        for m in range(8):
            ev(f"(() => {{ const lg = WQLOGIC.L(WQLAB.B); lg.sw = [{(m >> 2) & 1}, {(m >> 1) & 1}, {m & 1}, 0];"
                f" WQLOGIC.step(WQLAB.B, 0.02); }})()")
            r = ev("(() => { const r = T.rec('tt'); return T.type(r, 'y', WQLOGIC.state(WQLAB.B).led[0]); })()")
            assert r["ok"], r
        L.until("WQLAB.st.done.tt8", 20)
        # the mistake: an output tied to +5 V — the chip heats up, then burns
        ev("(() => { const B = WQLAB.B; B.wire('j7','TP7'); WQLOGIC.L(B).sw = [1, 1, 0, 0]; for (let k = 0; k < 25;"
            " k++) WQLOGIC.step(B, 0.1); })()")
        assert ev("WQLAB.B.events.some(e => e.kind === 'dead')")
        ev(CNT)
        L.until("WQLAB.st.done.m6", 30)
        digits = []
        for _ in range(7):
            r = ev("(() => { const B = WQLAB.B; WQLOGIC.pulse(B); WQLOGIC.step(B, 0.05); const r = T.rec('seq');"
                " return T.type(r, 'd', WQLOGIC.state(B).digit); })()")
            assert r["ok"], r
            digits.append(r["vals"]["d"])
        assert digits == [1, 2, 3, 4, 5, 0, 1], digits
        ev("(() => { const B = WQLAB.B; B.remove(B.wires.find(w => w.a === 'a22').id); WQLOGIC.step(B, 0.02); })()")
        L.until("WQLAB.st.done.nopwr", 20)
        ev("(() => { const B = WQLAB.B; B.wire('a22','TP22');"
           " B.clip('la0','h4'); B.clip('la1','d5'); B.clip('la2','d6'); B.clip('la3','d7'); B.clip('la4','i3'); B.clip('laG','TN3'); })()")
        L.until("WQLAB.st.done.la", 20)
        ev("(() => { const B = WQLAB.B, la = WQLAB.ui.la; WQLOGIC.L(B).clk = '1000';"
            " Object.assign(la, { tdiv: 1e-8, src: 4, edge: 'fall', run: true }); WQLOGIC.step(B, 0.03); })()")
        L.until("WQLAB.st.done.run", 20)
        trig, dt = ev(f"({CUR})(4, 'low')")
        assert trig and abs(dt - 30e-9) < 1e-12, dt
        r = ev("(() => { const r = T.rec('glitch'); return T.typeAll(r); })()")
        assert r["ok"], r
        w = r["vals"]["w"]
        # modulo 12: the NAND's QB input moved to QD; the analyzer's D3 onto QD
        ev("(() => { const B = WQLAB.B, la = WQLAB.ui.la; B.remove(B.wires.find(w => w.a === 'c6').id); B.wire('c8','g14');"
           " B.clip('la3','d8'); Object.assign(la, { tdiv: 5e-3, src: 3, edge: 'rise', run: true, cur: null });"
               " WQLOGIC.step(B, 0.12); })()")
        L.until("WQLAB.st.done.m12", 20)
        trig, dt = ev(f"({CUR})(3, 'period')")
        assert trig and abs(dt - 12e-3) < 1e-6, dt
        r = ev("(() => { const r = T.rec('p12'); return T.typeAll(r); })()")
        assert r["ok"], r
        p = r["vals"]["p"]
        res = _results(ev, {"ones": 4, "w": w, "gates": round(w / 10, 2), "n12": round(p, 2)})
        assert res["all"], res
        _finish(L, ev, "J5-8", 12)


# the electrical panel: settle the circuit, redraw the instruments, then record a row typing what they show
PW = """(() => { window.T.pw = (dt) => { const o = WQPOWER.PLUGIN.o; o.P.step(dt || 0.01); o.draw(); return o.P; };
  window.T.prow = (cond) => { T.pw(); const r = T.rec(cond); const x = T.typeAll(r); return { ok: x.ok, why: x.why, vals: x.vals }; }; })()"""


def _prow(ev, cond, setup=""):
    if setup:
        ev("(() => { const P = WQLAB.B.pw; " + setup + "; P.res = null; })()")
    return ev(f"T.prow('{cond}')")


def test_j5_3_fluorescent_power_factor(tmp_path):
    with _Lab(tmp_path, "J5-3") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(PW)
        ev("""(() => { const P = WQLAB.B.pw;
          for (const [a, b] of [['M.L','W.I*'], ['W.I','J.a'], ['W.U*','W.I*'], ['W.U','M.N'], ['J.b','JL.a'], ['JL.b','BL.a'], ['BL.b','T.A1'],
            ['T.A2','S.a'], ['S.b','T.B1'], ['T.B2','M.N'], ['J.b','JC.a'], ['JC.b','CB.a'], ['CB.b','M.N']]) P.wire(a, b);
          P.on = true; for (let k = 0; k < 40; k++) P.step(0.1); })()""")
        L.until("WQLAB.st.done.wire && WQLAB.st.done.lit", 30)
        v = {}
        for cond, a, b in (("u0", "M.L", "M.N"), ("ul", "T.A1", "T.B2"), ("ub", "BL.a", "BL.b")):
            r = _prow(ev, cond, f"P.vm = {{ r: '{a}', b: '{b}' }}")
            assert r["ok"], (cond, r)
            v[cond] = r["vals"]["u"]
        assert v["ul"] + v["ub"] > v["u0"] * 1.2                  # not an arithmetic sum: the phasors are out of step
        r = _prow(ev, "i0", "P.plug = 'J'")
        assert r["ok"], r
        i0, p0 = r["vals"]["i"], r["vals"]["p"]
        cur = {}
        for sw in ([1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1]):
            r = _prow(ev, "cc", f"P.mod('CB').st.sw = {sw}")
            assert r["ok"], (sw, r)
            cur[sum(c * s for c, s in zip((1, 2.2, 4.7), sw))] = r["vals"]["i"]
        L.until("WQLAB.st.done.cc6", 20)
        ev("(() => { const P = WQLAB.B.pw; P.mod('CB').st.sw = [1, 1, 1]; P.res = null; T.pw(); })()")
        L.until("WQLAB.st.done.over", 20)
        r = _prow(ev, "comp", "P.mod('CB').st.sw = [0, 0, 1]")
        assert r["ok"], r
        assert abs(r["vals"]["p"] - p0) < 1                       # the real power does not change
        r = _prow(ev, "ic", "P.plug = 'JC'")
        assert r["ok"], r
        ev("(() => { const P = WQLAB.B.pw; P.mod('S').st.present = false; for (let k = 0; k < 10; k++) P.step(0.1); })()")
        L.until("WQLAB.st.done.nostarter", 20)
        import math
        pf1 = p0 / (v["u0"] * i0)
        tan = lambda c: math.sqrt(1 - c * c) / c  # noqa: E731
        cmin = min(cur, key=cur.get)
        res = _results(ev, {"pf1": round(pf1, 4), "cneed": round(p0 * (tan(pf1) - tan(0.9)) / (2 * math.pi * 50 * v["u0"] ** 2) * 1e6, 3),
                            "cmin": round(cmin, 1), "icth": round(2 * math.pi * 50 * 4.7e-6 * v["u0"] * 1000, 2)})
        assert res["all"], res
        _finish(L, ev, "J5-3", 11)


def test_j5_4_three_phase_star(tmp_path):
    with _Lab(tmp_path, "J5-4") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(PW)
        ev("""(() => { const P = WQLAB.B.pw;
          for (const [a, b] of [['M.L1','JA.a'], ['JA.b','GA.a'], ['M.L2','JB.a'], ['JB.b','GB.a'], ['M.L3','JC.a'], ['JC.b','GC.a'],
            ['GA.x','GB.x'], ['GB.x','GC.x'], ['GC.x','JN.a'], ['JN.b','M.N']]) P.wire(a, b);
          P.on = true; T.pw(); })()""")
        L.until("WQLAB.st.done.star && WQLAB.st.done.bal", 30)
        v = {}

        def take(cond, setup):
            r = _prow(ev, cond, setup)
            assert r["ok"], (cond, r)
            v[cond] = r["vals"].get("u", r["vals"].get("i"))
        take("ul", "P.vm = { r: 'M.L1', b: 'M.L2' }")
        take("up", "P.vm = { r: 'M.L1', b: 'M.N' }")
        take("bal_u", "P.vm = { r: 'GA.a', b: 'GA.x' }")
        take("bal_i", "P.plug = 'JA'")
        take("bal_in", "P.plug = 'JN'")
        ev("(() => { const P = WQLAB.B.pw; P.mod('GB').st.on = [1, 1, 0]; P.mod('GC').st.on = [1, 0, 0]; P.res = null; T.pw(); })()")
        L.until("WQLAB.st.done.unb", 20)
        for ph in "abc":
            take("unb_u" + ph, f"P.vm = {{ r: 'G{ph.upper()}.a', b: 'G{ph.upper()}.x' }}")
            take("unb_i" + ph, f"P.plug = 'J{ph.upper()}'")
        take("unb_in", "P.plug = 'JN'")
        assert all(abs(v["unb_u" + ph] - 220) < 3 for ph in "abc")
        ev("(() => { const P = WQLAB.B.pw; P.on = false; P.unwire(P.wires.find(w => w.a === 'GC.x' && w.b === 'JN.a').id); P.on = true; T.pw(); })()")
        L.until("WQLAB.st.done.non", 20)
        for ph in "abc":
            take("nn_u" + ph, f"P.vm = {{ r: 'G{ph.upper()}.a', b: 'G{ph.upper()}.x' }}")
        take("nn_u0", "P.vm = { r: 'GA.x', b: 'M.N' }")
        assert v["nn_uc"] > 260 and v["nn_ua"] < 190, v
        # left like that, the over-volted C-phase lamp burns out
        ev("(() => { const P = WQLAB.B.pw; for (let k = 0; k < 200; k++) P.step(0.1); })()")
        assert ev("WQLAB.B.events.some(e => e.kind === 'burn')")
        import math
        ia, ib, ic = v["unb_ia"], v["unb_ib"], v["unb_ic"]
        inc = math.hypot(ia - 0.5 * ib - 0.5 * ic, math.sqrt(3) / 2 * (ic - ib)) * 1000
        res = _results(ev, {"r3": round(v["ul"] / v["up"], 4), "inb": round(v["bal_in"] * 1000, 2), "inc": round(inc, 1), "shift": v["nn_u0"]})
        assert res["all"], res
        _finish(L, ev, "J5-4", 11)


J59_DIRECT = ("for (const [a, b] of [['M.L','D.L'], ['M.N','D.N'], ['H.h','D.PE'], ['H.f','J.a'], ['J.b','M.E']]) P.wire(a, b);")


def test_j5_9_earthing_and_rcd(tmp_path):
    with _Lab(tmp_path, "J5-9") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(PW)
        ev("(() => { const P = WQLAB.B.pw; " + J59_DIRECT + " T.pw(); })()")
        L.until("WQLAB.st.done.w1", 30)
        ev("(() => { const P = WQLAB.B.pw; P.on = true; P.mod('D').st.fault = true; P.res = null; T.pw(); })()")
        L.until("WQLAB.st.done.fault", 20)
        v = {}

        def take(cond, setup):
            r = _prow(ev, cond, setup)
            assert r["ok"], (cond, r)
            v[cond] = r["vals"].get("u", r["vals"].get("i"))
        take("un_u", "P.vm = { r: 'D.PE', b: 'M.E' }")
        take("un_i", "P.plug = 'J'")
        assert v["un_u"] > 200 and v["un_i"] > 0.2
        ev("(() => { const P = WQLAB.B.pw; P.on = false; P.wire('D.PE','G.PE'); P.on = true; T.pw(); })()")
        L.until("WQLAB.st.done.w2", 20)
        take("pe_u", "P.vm = { r: 'D.PE', b: 'M.E' }")
        take("pe_i", "P.plug = 'J'")
        assert 90 < v["pe_u"] < 120
        ev("""(() => { const P = WQLAB.B.pw; P.on = false; for (const w of P.wires.filter(w => (w.a === 'M.L' && w.b === 'D.L') || (w.a === 'M.N' && w.b === 'D.N'))) P.unwire(w.id);
          for (const [a, b] of [['M.L','R.Li'], ['M.N','R.Ni'], ['R.Lo','D.L'], ['R.No','D.N']]) P.wire(a, b); P.on = true; T.pw(0.1); })()""")
        L.until("WQLAB.st.done.trip", 20)
        take("rcd_u", "P.vm = { r: 'D.PE', b: 'M.E' }")
        assert v["rcd_u"] < 1
        ev("(() => { const P = WQLAB.B.pw, R = P.mod('R').st; P.mod('D').st.fault = false; R.trip = false; P.res = null; T.pw(0.1); R.test = true; T.pw(0.1); })()")
        L.until("WQLAB.st.done.test", 20)
        take("um", "P.mod('R').st.trip = false; P.vm = { r: 'M.L', b: 'M.N' }")
        ev("(() => { const P = WQLAB.B.pw; for (const [a, b] of [['K.a','R.Lo'], ['K.b','JK.a'], ['JK.b','M.E']]) P.wire(a, b); P.plug = 'JK'; P.mod('K').st.i = 0; T.pw(0.1); })()")
        n = 0
        for _ in range(12):
            if ev("WQLAB.B.pw.mod('R').st.trip"):
                break
            r = _prow(ev, "lk", "")
            assert r["ok"], r
            n += 1
            ev("(() => { const P = WQLAB.B.pw, K = P.mod('K').st; K.i = Math.min(11, K.i + 1); P.res = null; T.pw(0.1); })()")
        assert n >= 3, n
        L.until("WQLAB.st.done.lk", 20)
        rtrip = ev("WQPOWER.K.LEAK[WQLAB.B.pw.mod('K').st.i]")
        itrip = v["um"] / rtrip * 1000
        assert 17 < itrip < 30, itrip
        res = _results(ev, {"ib": round(v["un_i"] * 1000, 1), "ratio": round(v["pe_u"] / v["um"], 4), "itrip": round(itrip, 2)})
        assert res["all"], res
        _finish(L, ev, "J5-9", 12)


def test_j5_9_bare_hand_is_a_shock_and_fails_the_lab(tmp_path):
    with _Lab(tmp_path, "J5-9") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(PW)
        ev("(() => { const P = WQLAB.B.pw; " + J59_DIRECT + " P.on = true; P.mod('D').st.fault = true; P.res = null; T.pw(); })()")
        L.pg.click("#pwTouch")
        L.until("WQLAB.B.events.some(e => e.kind === 'shock')", 10)
        L.until("document.querySelector('.bn-events').textContent.includes('触电')", 10)
        assert L.errors == []


# the control cabinet: step the relay logic, redraw, record a row typing what the instruments show; T.ctl(level) rewires
# the control circuit (and KM2's main contacts from "nolock" on) the way the guide builds it up, with QF off
CAB = """(() => { const o = () => WQCABINET.PLUGIN.o;
  window.T.cab = (s) => { o().C.step(s || 0.01); o().draw(); return o().C; };
  window.T.crow = (cond) => { T.cab(); const r = T.rec(cond); const x = T.typeAll(r); return { ok: x.ok, why: x.why, vals: x.vals }; };
  window.T.push = (id, hold, after) => { const C = o().C; C.press(id, true); T.cab(hold || 0.6); C.press(id, false); T.cab(after || 0.6); };
  window.T.ctl = (lvl) => { const C = o().C; C.ofType('qf')[0].st.on = false;
    C.wires.filter((w) => !w.main).forEach((w) => C.unwire(w.id));
    const w = (a, b) => C.wire(a, b), rev = lvl !== 'jog' && lvl !== 'hold';
    if (rev) { w('KM1.1','KM2.1'); w('KM1.3','KM2.3'); w('KM1.5','KM2.5'); w('KM2.2','FR.5'); w('KM2.4','FR.3'); w('KM2.6','FR.1'); }
    w('FU1.2','FU2.1'); w('FU2.2','FR.95'); w('FR.96','SB1.1'); w('KM1.A2','SUP.N');
    const lock = ['lock','double','auto'].includes(lvl), dbl = lvl === 'double' || lvl === 'auto', auto = lvl === 'auto';
    w('SB1.2','SB2.3'); if (lvl !== 'jog') { w('KM1.13','SB2.3'); w('KM1.14','SB2.4'); }
    let p = 'SB2.4'; if (auto) { w('SQ1.3','SB2.3'); w('SQ1.4','SB2.4'); }
    if (dbl) { w(p,'SB3.1'); p = 'SB3.2'; } if (auto) { w(p,'SQ2.1'); p = 'SQ2.2'; } if (lock) { w(p,'KM2.21'); p = 'KM2.22'; } w(p,'KM1.A1');
    if (rev) { w('SB1.2','SB3.3'); w('KM2.13','SB3.3'); w('KM2.14','SB3.4'); w('KM2.A2','SUP.N'); let q = 'SB3.4';
      if (auto) { w('SQ2.3','SB3.3'); w('SQ2.4','SB3.4'); }
      if (dbl) { w(q,'SB2.1'); q = 'SB2.2'; } if (auto) { w(q,'SQ1.1'); q = 'SQ1.2'; } if (lock) { w(q,'KM1.21'); q = 'KM1.22'; } w(q,'KM2.A1'); }
    o().draw(); }; })()"""


def test_j5_5_motor_forward_reverse(tmp_path):
    with _Lab(tmp_path, "J5-5") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(CAB)
        ev("""(() => { const C = WQLAB.B.cab;
          for (const [a, b] of [['SUP.L1','QF.1'], ['SUP.L2','QF.3'], ['SUP.L3','QF.5'], ['QF.2','FU1.1'], ['QF.4','FU1.3'], ['QF.6','FU1.5'],
            ['FU1.2','KM1.1'], ['FU1.4','KM1.3'], ['FU1.6','KM1.5'], ['KM1.2','FR.1'], ['KM1.4','FR.3'], ['KM1.6','FR.5'],
            ['FR.2','M.U'], ['FR.4','M.V'], ['FR.6','M.W']]) C.wire(a, b).main = true; T.cab(); })()""")
        L.until("WQLAB.st.done.main", 20)
        ev("T.ctl('jog')")
        v = {}
        for cond, a, b in (("rcoil", "KM1.A1", "KM1.A2"), ("rwind", "M.U", "M.V")):
            ev(f"(() => {{ WQLAB.B.cab.dmm = {{ r: '{a}', b: '{b}' }}; }})()")
            r = ev(f"T.crow('{cond}')")
            assert r["ok"], (cond, r)
            v[cond] = r["vals"]["r"]
        assert abs(v["rcoil"] - 480) < 2 and abs(v["rwind"] - 16.4) < 0.2, v
        # live: the ohmmeter refuses, and a row is not taken
        ev("(() => { const C = WQLAB.B.cab; C.dmm = { r: 'KM1.A1', b: 'KM1.A2' }; C.ofType('qf')[0].st.on = true; T.cab(); })()")
        assert not ev("T.crow('rcoil')")["ok"]
        assert ev("WQLAB.B.cab.read().r.live") is True
        ev("(() => { WQLAB.B.cab.dmm = { r: null, b: null }; T.push('SB2'); })()")
        L.until("WQLAB.st.done.jog", 20)
        ev("(() => { T.ctl('hold'); WQLAB.B.cab.ofType('qf')[0].st.on = true; T.push('SB2'); T.cab(1); })()")
        L.until("WQLAB.st.done.hold", 20)
        r = ev("T.crow('i0')")
        assert r["ok"], r
        v["i0"] = r["vals"]["i"]
        ev("T.push('SB1', 0.3, 0.3)")
        L.until("WQLAB.st.done.stop", 20)
        # no interlock: reverse while running forward — a phase-to-phase short, FU1 blows
        ev("(() => { T.ctl('nolock'); WQLAB.B.cab.ofType('qf')[0].st.on = true; T.push('SB2'); T.push('SB3', 0.3, 0.3); })()")
        L.until("WQLAB.st.done.short", 20)
        assert ev("WQLAB.B.cab.ofType('fu3')[0].st.ok.filter(x => !x).length") == 2
        ev("(() => { WQLAB.B.cab.ofType('qf')[0].st.on = false; document.querySelector('#cbFuse').click(); })()")
        L.until("WQLAB.st.done.fuses", 20)
        ev("(() => { T.ctl('lock'); WQLAB.B.cab.ofType('qf')[0].st.on = true; T.push('SB2'); T.push('SB3', 0.3, 0.3); })()")
        L.until("WQLAB.st.done.ilock", 20)
        ev("(() => { T.push('SB1', 0.3, 0.3); T.push('SB3'); T.cab(0.5); })()")
        L.until("WQLAB.st.done.rev", 20)
        ev("(() => { T.ctl('double'); WQLAB.B.cab.ofType('qf')[0].st.on = true; T.push('SB2'); T.cab(1); T.push('SB3', 0.3, 1); })()")
        L.until("WQLAB.st.done.direct", 20)
        ev("(() => { T.ctl('auto'); WQLAB.B.cab.ofType('qf')[0].st.on = true; T.push('SB2'); T.cab(30); })()")
        L.until("WQLAB.st.done.auto", 20)
        r = ev("T.crow('tt')")
        assert r["ok"], r
        v["tt"] = r["vals"]["t"]
        assert abs(v["tt"] - 9.5) < 1.2, v
        assert not ev("T.crow('fr')")["ok"]
        # stall: jam the table, the thermal relay opens the control circuit
        ev("(() => { document.querySelector('#cbJam').click(); T.cab(10); })()")
        assert ev("WQLAB.B.cab.ofType('fr')[0].st.trip") is True
        r = ev("T.crow('fr')")
        assert r["ok"], r
        assert 3 < r["vals"]["t"] < 8, r
        res = _results(ev, {"speed": round(380 / v["tt"], 2), "pct": round(v["i0"] / 2.0 * 100, 1), "rph": round(v["rwind"] / 2, 2)})
        assert res["all"], res
        _finish(L, ev, "J5-5", 16)


def test_j5_5_coil_on_380v_burns(tmp_path):
    """a coil wired between two phases (380 V) burns in a few seconds — caught as damage in the report"""
    with _Lab(tmp_path, "J5-5") as L:
        ev = L.pg.evaluate
        ev(JS)
        ev(CAB)
        ev("""(() => { const C = WQLAB.B.cab;
          for (const [a, b] of [['SUP.L1','QF.1'], ['SUP.L2','QF.3'], ['SUP.L3','QF.5'], ['QF.2','FU1.1'], ['QF.4','FU1.3'], ['QF.6','FU1.5'],
            ['FU1.2','FU2.1'], ['FU2.2','SB2.3'], ['SB2.4','KM1.A1'], ['KM1.A2','FU1.4']]) C.wire(a, b);
          C.ofType('qf')[0].st.on = true; C.press('SB2', true); T.cab(4); C.press('SB2', false); T.cab(0.2); })()""")
        assert ev("WQLAB.B.cab.mod('KM1').st.burnt") is True
        assert ev("WQLAB.B.events.some(e => e.kind === 'burn')") is True
        assert L.errors == []
