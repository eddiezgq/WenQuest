// The physics electrical bench (labkit/physbench.js, 第 217 轮 J2): resistance boxes to their class, the moving-coil
// pointers (settling, burning, bending), the half-deflection method, a Wheatstone bridge balance, the potentiometer's
// standardisation and measurement, the conducting-paper field against ln r, a thermistor, and the uncertainty check.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const PH = require("../../app/production/labkit/physbench.js");
const GEN = require("../../app/production/labkit/benchlab.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);
const bench = (mods, seed = 7) => PH.make({ seed, events: [] }, mods.map(([id, type, extra]) => ({ id, type, x: 0, y: 0, ...(extra || {}) })));
const settle = (P, s = 6) => { for (let k = 0; k < s / 0.05; k++) P.step(0.05); };
const dial = (m, R) => { let r = Math.round(R * 10); const d = []; for (const step of [100000, 10000, 1000, 100, 10, 1]) { d.push(Math.floor(r / step)); r %= step; } m.st.d = d; };

test("resistance box: the real value sits within the class-0.1 limit of the dials", () => {
  for (let seed = 1; seed < 20; seed++) {
    const P = bench([["R", "rbox"]], seed), m = P.mod("R");
    for (const R of [12.3, 470.5, 9999.9, 56789]) { dial(m, R); near(P.rboxR(m), R, PH.rbLimit(R), `seed ${seed}`); }
  }
});

test("meter: the pointer overshoots a little, then settles on I / I_fs × 100", () => {
  const P = bench([["E", "ps"], ["R", "rbox"], ["M", "meter"]]);
  P.wire("E.+", "R.0"); P.wire("R.99999.9", "M.+"); P.wire("M.-", "E.-");
  dial(P.mod("R"), 20000); Object.assign(P.mod("E").st, { v: 1.5, on: true });
  let peak = 0; for (let k = 0; k < 120; k++) { P.step(0.05); peak = Math.max(peak, P.mod("M").st.th); }
  const want = 1.5 / (P.rboxR(P.mod("R")) + P.mod("M").st.rg) / 100e-6 * 100;
  near(P.mod("M").st.th, want, 0.05, "settled");
  assert.ok(peak > want * 1.01, "a moving coil overshoots");
});

test("meter: without a series resistor it burns; reversed it bends", () => {
  const P = bench([["E", "ps"], ["M", "meter"]]);
  P.wire("E.+", "M.+"); P.wire("M.-", "E.-"); Object.assign(P.mod("E").st, { v: 1.5, on: true });
  settle(P, 2);
  assert.ok(P.mod("M").st.burnt); assert.ok(P.B.events.some((e) => e.kind === "burn"));
  P.replace("M"); assert.ok(!P.mod("M").st.burnt);
  const Q = bench([["E", "ps"], ["R", "rbox"], ["M", "meter"]]);
  Q.wire("E.+", "R.0"); Q.wire("R.99999.9", "M.-"); Q.wire("M.+", "E.-"); dial(Q.mod("R"), 10000); Object.assign(Q.mod("E").st, { v: 3, on: true });
  settle(Q, 2); assert.ok(Q.mod("M").st.bent > 0);
});

test("half-deflection: R_shunt at half scale gives R_g, to the correction for the finite series resistor", () => {
  const P = bench([["E", "ps"], ["R", "rbox"], ["M", "meter"], ["S", "rbox"]]), rg = P.mod("M").st.rg;
  P.wire("E.+", "R.0"); P.wire("R.99999.9", "M.+"); P.wire("M.-", "E.-");
  Object.assign(P.mod("E").st, { v: 3, on: true });
  dial(P.mod("R"), 3 / 100e-6 - rg); settle(P, 4); near(P.mod("M").st.th, 100, 1.5, "full scale");
  P.wire("S.0", "M.+"); P.wire("S.99999.9", "M.-");
  let lo = 0, hi = 9999; for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; dial(P.mod("S"), mid); P.res = null; const th = P.targets().get("M"); if (th > 50) hi = mid; else lo = mid; }
  const rs = PH.rbNominal(P.mod("S").st), R = PH.rbNominal(P.mod("R").st);
  near(rs * R / (R - rs), rg, 0.004 * rg, "corrected half-deflection");
});

test("Wheatstone bridge: balance gives R_x = R0 R1/R2; a wrong start slams the galvanometer", () => {
  const P = bench([["E", "ps"], ["R1", "rbox"], ["R2", "rbox"], ["R0", "rbox"], ["X", "rx", { r: 470 }], ["G", "galv"], ["K", "sw"]]);
  // E+ → K → a; a–R1–c–R2–b; a–X–d–R0–b; G across c–d; b → E−
  P.wire("E.+", "K.a"); P.wire("K.b", "R1.0"); P.wire("K.b", "X.a"); P.wire("R1.99999.9", "R2.0"); P.wire("X.b", "R0.0");
  P.wire("R2.99999.9", "E.-"); P.wire("R0.99999.9", "E.-"); P.wire("R1.99999.9", "G.+"); P.wire("X.b", "G.-");
  dial(P.mod("R1"), 1000); dial(P.mod("R2"), 1000); dial(P.mod("R0"), 0);
  Object.assign(P.mod("E").st, { v: 3, on: true }); P.mod("K").st.on = true; P.mod("G").st.key = true;
  settle(P, 1);
  assert.ok(P.mod("G").st.bent !== 0, "R0 = 0: the galvanometer is slammed");
  P.replace("G");
  const rx = P.mod("X").st.r, want = rx * P.rboxR(P.mod("R2")) / P.rboxR(P.mod("R1"));
  dial(P.mod("R0"), Math.round(want * 10) / 10); P.res = null; settle(P, 8);
  assert.ok(Math.abs(P.mod("G").st.th) < 0.6, "balanced: " + P.mod("G").st.th);
  dial(P.mod("R0"), Math.round(want * 10) / 10 + 1); P.res = null; settle(P, 8);
  assert.ok(Math.abs(P.mod("G").st.th) > 1, "1 Ω off is seen: " + P.mod("G").st.th);
});

test("potentiometer: standardise the working current on the standard cell, then the dials read the unknown voltage", () => {
  const P = bench([["E", "ps"], ["U", "pot"], ["G", "galv"], ["S", "ps"], ["R", "rbox"], ["D", "dvm"]]);
  P.wire("E.+", "U.E+"); P.wire("E.-", "U.E-"); P.wire("G.+", "U.G+"); P.wire("G.-", "U.G-");
  P.wire("S.+", "R.0"); P.wire("R.99999.9", "U.X+"); P.wire("S.-", "U.X-"); P.wire("D.V", "U.X+"); P.wire("D.COM", "U.X-");
  Object.assign(P.mod("E").st, { v: 3, on: true }); Object.assign(P.mod("S").st, { v: 1.2345, on: true }); dial(P.mod("R"), 1000);
  P.mod("G").st.key = true; const u = P.mod("U").st; u.k2 = "std"; u.g = "fine";
  // the working-current knobs: R_fix + Rp = 3 V / 10 mA = 300 Ω  →  Rp = 60 Ω  (c = 6, m = 0, f = 0), but the supply's own drop shifts it
  let best = null;
  for (let c = 0; c <= 10; c++) for (let mm = 0; mm <= 10; mm++) for (let f = 0; f <= 20; f++) { Object.assign(u, { c, m: mm, f }); P.res = null; const g = Math.abs(P.targets().get("G")); if (!best || g < best.g) best = { c, mm, f, g }; }
  Object.assign(u, { c: best.c, m: best.mm, f: best.f }); P.res = null;
  near(P.solve().I0.get("U"), 0.01, 0.01 * 0.0003, "I0 standardised to 10 mA");
  u.k2 = "x";
  let b2 = null; for (let d1 = 0; d1 <= 15; d1++) for (let d2 = 0; d2 <= 10; d2++) for (let d3 = 0; d3 <= 105; d3 += 1) { Object.assign(u, { d1, d2, d3 }); P.res = null; const g = Math.abs(P.targets().get("G")); if (!b2 || g < b2.g) b2 = { d1, d2, d3, g }; }
  Object.assign(u, { d1: b2.d1, d2: b2.d2, d3: b2.d3 }); P.res = null;
  near(P.potReading(P.mod("U")), 1.2345, 0.0002, "balanced reading = the source's EMF (no current drawn at balance)");
  near(P.dvm(P.mod("D")).v, 1.2345, 0.002, "and the multimeter agrees within its accuracy");
  // not standardised (knobs left wherever): the whole reading is off by I0 / 10 mA
  Object.assign(u, { c: 2, m: 0, f: 0 }); P.res = null; const i0 = P.solve().I0.get("U");
  assert.ok(Math.abs(i0 - 0.01) / 0.01 > 0.05, "knobs off: I0 is not 10 mA");
});

test("conducting paper, coaxial electrodes: the potential follows ln(b/r)/ln(b/a); a loose screw breaks the symmetry", () => {
  const P = bench([["E", "ps"], ["F", "paper", { loose: false }], ["D", "dvm"]]);
  P.wire("E.+", "F.A"); P.wire("E.-", "F.B"); P.wire("D.COM", "F.B"); P.wire("D.V", "F.P");
  Object.assign(P.mod("E").st, { v: 10, on: true });
  const f = P.mod("F"), a = PH.K.PAPER.A, b = PH.K.PAPER.B;
  for (const r of [15, 25, 40]) for (const ang of [0, 1.3, 2.9, 4.4]) {
    const x = 100 + r * Math.cos(ang), y = 75 + r * Math.sin(ang), want = Math.log(b / r) / Math.log(b / a);
    near(P.phi(f, x, y), want, 0.03, `r ${r} angle ${ang}`);
  }
  f.st.px = 125; f.st.py = 75; P.res = null;
  near(P.dvm(P.mod("D")).v, 10 * Math.log(b / 25) / Math.log(b / a), 0.35, "the multimeter on the probe");
  f.st.loose = true; f.st.grid = null;
  const l = P.phi(f, 80, 75), r = P.phi(f, 120, 75);
  assert.ok(r - l > 0.05, `loose: the far side sits lower (${l} vs ${r})`);
});

test("thermistor: R follows the B-equation and takes its time to follow the bath", () => {
  const P = bench([["T", "therm"]]), m = P.mod("T");
  near(P.thermR(m), 10000, 1, "25 °C");
  m.st.set = 50; P.step(1); assert.ok(m.st.T < 30, "not yet");
  settle(P, 60); near(m.st.T, 50, 0.1);
  near(P.thermR(m), 10000 * Math.exp(3950 * (1 / 323.15 - 1 / 298.15)), 5, "50 °C");
});

test("uncertainty check: 0.5–2× the reference is right, otherwise it says which way", () => {
  assert.equal(GEN.uCheck(1.0, 1.0), "ok"); assert.equal(GEN.uCheck(0.6, 1), "ok"); assert.equal(GEN.uCheck(1.9, 1), "ok");
  assert.equal(GEN.uCheck(3, 1), "big"); assert.equal(GEN.uCheck(0.3, 1), "small"); assert.equal(GEN.uCheck(20, 1), "order");
  assert.equal(GEN.uCheck(NaN, 1), "none"); assert.equal(GEN.uCheck(0, 1), "none");
});

// ---------------------------------------------------------------- magnetics (第 217 轮 第三段)
function hallBench(seed = 5) {
  const P = bench([["HS", "hallsrc"], ["R1", "rev"], ["R2", "rev"], ["HM", "hallmag"], ["D", "dvm"], ["LI", "lockin"]], seed);
  P.wire("HS.Is+", "R1.a"); P.wire("HS.Is-", "R1.b"); P.wire("R1.c", "HM.I+"); P.wire("R1.d", "HM.I-");
  P.wire("HS.IM+", "R2.a"); P.wire("HS.IM-", "R2.b"); P.wire("R2.c", "HM.M+"); P.wire("R2.d", "HM.M-");
  P.wire("D.V", "HM.H+"); P.wire("D.COM", "HM.H-"); P.wire("LI.A", "HM.H+"); P.wire("LI.B", "HM.H-");
  return P;
}
const avg = (P, f, n = 40) => { let s = 0; for (let k = 0; k < n; k++) { P.step(0.05); s += f(); } return s / n; };

test("Hall: four reversals cancel the misalignment voltage and leave V_H = R_H I_s B / d", () => {
  const P = hallBench(), hs = P.mod("HS").st, m = P.mod("HM");
  hs.is = 5e-3; hs.im = 0.5;
  const v = {};
  for (const [k, a, b] of [["1", 1, 1], ["2", 1, -1], ["3", -1, -1], ["4", -1, 1]]) { P.mod("R1").st.s = a; P.mod("R2").st.s = b; P.res = null; v[k] = avg(P, () => P.dvm(P.mod("D")).v); }
  const vh = (v[1] - v[2] + v[3] - v[4]) / 4, H = PH.K.HALL, B = P.gapB(m, 0.5), RH = -1 / (H.N * PH.K.E);
  near(vh, RH * 5e-3 * B / H.D + H.VE * 5e-3 * B, 1e-5, "V_H");
  assert.ok(Math.abs(v[1] - vh) > 0.5e-3, "one reading alone carries the misalignment voltage");
  assert.ok(vh < 0, "n-type: negative");
});

test("Hall: over 10 mA the element heats and the reading drifts; over 15 mA it burns", () => {
  const P = hallBench(), hs = P.mod("HS").st; P.mod("R1").st.s = 1; P.mod("R2").st.s = 1; hs.im = 0.5;
  hs.is = 12e-3; for (let k = 0; k < 100; k++) P.step(0.05);
  assert.ok(P.mod("HM").st.T > 5 && P.B.events.some((e) => e.kind === "hot"));
  hs.is = 18e-3; for (let k = 0; k < 100; k++) P.step(0.05);
  assert.ok(P.mod("HM").st.burnt && P.B.events.some((e) => e.kind === "burn"));
});

test("lock-in: in a weak field the multimeter's noise hides V_H; the lock-in with B reversed measures it", () => {
  const P = hallBench(9), hs = P.mod("HS").st, m = P.mod("HM"), li = P.mod("LI").st; P.mod("R1").st.s = 1;
  hs.is = 5e-3; hs.im = 0.002; hs.ac = true; li.tau = 3;
  const H = PH.K.HALL, vh = -1 / (H.N * PH.K.E) * 5e-3 * P.gapB(m, 0.002) / H.D;
  assert.ok(Math.abs(vh) < H.NOISE, "the signal is below the noise");
  P.mod("R2").st.s = 1; P.res = null; for (let k = 0; k < 1200; k++) P.step(0.05); const a = li.x;
  P.mod("R2").st.s = -1; P.res = null; for (let k = 0; k < 1200; k++) P.step(0.05); const b = li.x;
  near((a - b) / 2 * Math.SQRT2, vh + H.VE * 5e-3 * P.gapB(m, 0.002), 0.1 * Math.abs(vh), "lock-in");
});

test("Helmholtz + compass: tan θ = B_coil / B_h with the axis east–west; misaligned or a phone nearby it is wrong", () => {
  const P = bench([["E", "ps"], ["HC", "helm", { alpha: 90 }]]);
  P.wire("E.+", "HC.I+"); P.wire("E.-", "HC.I-"); Object.assign(P.mod("E").st, { v: 0.25, on: true });
  const m = P.mod("HC"); settle(P, 20);
  const I = P.iOf("HC"), Bc = 0.7155 * PH.K.MU0 * 200 * I / 0.1, want = Math.atan(Bc / PH.K.LOC.sh.H) * 180 / Math.PI;
  near(m.st.th, want, 0.3, "aligned");
  m.st.alpha = 70; settle(P, 20); assert.ok(Math.abs(m.st.th - want) > 2, "misaligned");
  m.st.alpha = 90; m.st.phone = true; settle(P, 20); assert.ok(Math.abs(m.st.th - want) > 2, "phone");
  m.st.phone = false; m.st.loc = "gv"; settle(P, 20); near(m.st.th, Math.atan(Bc / PH.K.LOC.gv.H) * 180 / Math.PI, 0.3, "Gainesville");
});

test("dip needle: reads the inclination only in the magnetic meridian", () => {
  const P = bench([["HC", "helm"], ["DP", "dip", { beta: 0 }]]); settle(P, 20);
  near(P.mod("DP").st.th, PH.K.LOC.sh.I, 0.3);
  P.mod("DP").st.beta = 30; settle(P, 20); assert.ok(P.mod("DP").st.th > PH.K.LOC.sh.I + 3);
});

test("hysteresis: tip, coercivity and remanence read off the loop convert back to the material; undemagnetised it sits off centre; a small integrator capacitor distorts it", () => {
  const P = bench([["HY", "hyst"]]), m = P.mod("HY"), Hy = PH.K.HYST; m.st.u = 10; m.st.demag = true;
  const w = P.hystWave(m), k = Hy.N2 * Hy.S / (Hy.R2 * m.st.c), n = w.x.length;
  const toH = (x) => Hy.N1 * x / (Hy.R1 * Hy.L), toB = (y) => y / k;
  near(toH(Math.max(...w.x)), w.Hm, 1, "H_m");
  let hc = null, br = null;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (w.y[i] < 0 && w.y[j] >= 0) hc = toH(w.x[i] + (w.x[j] - w.x[i]) * (-w.y[i]) / (w.y[j] - w.y[i])); if (w.x[i] < 0 && w.x[j] >= 0) br = toB(w.y[i] + (w.y[j] - w.y[i]) * (-w.x[i]) / (w.x[j] - w.x[i])); }
  const M = Hy.MAT.si;
  assert.ok(Math.abs(Math.abs(hc) - M.Hc) < 0.2 * M.Hc, `Hc ${hc}`);
  assert.ok(Math.abs(br) > 0.5 && Math.abs(br) < M.Bs, `Br ${br}`);
  m.st.demag = false; const w2 = P.hystWave(m), mean = w2.y.reduce((a, v) => a + v, 0) / n;
  assert.ok(Math.abs(toB(mean)) > 0.1, "off centre");
  m.st.demag = true; m.st.c = 0.1e-6; const w3 = P.hystWave(m), k3 = Hy.N2 * Hy.S / (Hy.R2 * m.st.c);
  assert.ok(Math.abs(Math.max(...w3.y) / k3 / (Math.max(...w.y) / k) - 1) > 0.1, "the 0.1 µF integrator distorts the loop");
});

test("NMR: the peaks are evenly spaced when f = γB0/2π; too much RF saturates; fluorine resonates at its own γ", () => {
  const P = bench([["NM", "nmr"]]), m = P.mod("NM"), N = PH.K.NMR;
  const fp = N.GP * m.st.b0; m.st.f = Math.round(fp * 1000) / 1000;
  const peaks = (w) => { const out = []; for (let i = 1; i < w.y.length - 1; i++) if (w.y[i] > w.y[i - 1] && w.y[i] >= w.y[i + 1] && w.y[i] > 0.5 * Math.max(...w.y)) out.push(i); return out; };
  const p = peaks(P.nmrWave(m)); assert.equal(p.length, 2, JSON.stringify(p));
  near(p[1] - p[0], N.NS / 2, 0.03 * N.NS / 2, "half a sweep apart");
  m.st.f = Math.round((fp + 0.004) * 1000) / 1000; const q = peaks(P.nmrWave(m));
  assert.ok(Math.abs(q[1] - q[0] - N.NS / 2) > 0.05 * N.NS / 2, "off resonance: unequal");
  m.st.f = Math.round(fp * 1000) / 1000;
  const h = (rf) => { m.st.rf = rf; return Math.max(...P.nmrWave(m).y); };
  assert.ok(h(4) > h(1) && h(4) > h(10), "RF: rises, then saturates");
  m.st.sample = "f"; m.st.f = Math.round(N.GF * m.st.b0 * 1000) / 1000; m.st.rf = 4;
  const r = peaks(P.nmrWave(m)); assert.equal(r.length, 2); near(r[1] - r[0], N.NS / 2, 0.04 * N.NS / 2, "fluorine");
});
