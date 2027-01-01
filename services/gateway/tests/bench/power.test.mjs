// The electrical panel (labkit/powerbench.js, 第 215 轮): 50 Hz phasor solve of the J5-3 / J5-4 / J5-9 circuits against
// hand calculation, and the consequences — over-compensation, a broken neutral burning a lamp, a short tripping the
// breaker, a residual-current device tripping, a filament burning without a ballast.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const P = require("../../app/production/labkit/powerbench.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);
const B0 = () => ({ seed: 7, events: [] });
const run = (p, s, dt = 0.1) => { for (let k = 0; k < s / dt; k++) p.step(dt); };

function lamp(opt = {}) {         // J5-3: L → jack J → wattmeter I → ballast → tube A; A2 – starter – B1; B2 → N; C across via jack JC
  const p = P.make(B0(), [{ id: "M", type: "mains1", x: 0, y: 0 }, { id: "J", type: "jack", x: 0, y: 0 }, { id: "JL", type: "jack", x: 0, y: 0 },
    { id: "JC", type: "jack", x: 0, y: 0 }, { id: "W", type: "watt", x: 0, y: 0 }, { id: "BL", type: "ballast", x: 0, y: 0 },
    { id: "T", type: "tube", x: 0, y: 0 }, { id: "S", type: "starter", x: 0, y: 0 }, { id: "CB", type: "capbox", x: 0, y: 0 }]);
  p.wire("M.L", "W.I*"); p.wire("W.I", "J.a"); p.wire("W.U*", "W.I*"); p.wire("W.U", "M.N");
  p.wire("J.b", "JL.a"); p.wire("JL.b", opt.noBallast ? "T.A1" : "BL.a"); if (!opt.noBallast) p.wire("BL.b", "T.A1");
  p.wire("T.A2", "S.a"); p.wire("S.b", "T.B1"); p.wire("T.B2", "M.N");
  p.wire("J.b", "JC.a"); p.wire("JC.b", "CB.a"); p.wire("CB.b", "M.N");
  return p;
}
test("fluorescent lamp: the starter glows, closes, opens — the tube strikes; then U, I, P, cos φ are as calculated", () => {
  const p = lamp(); p.on = true;
  run(p, 4);
  assert.equal(p.mod("T").st.lit, true, JSON.stringify(p.B.events));
  p.plug = "J"; p.res = null; const r = p.read();
  const K = P.K, Z = P.C(K.BALLAST.R + K.ARC + 2 * K.FIL_HOT, 2 * Math.PI * 50 * K.BALLAST.L), I = 220 / Math.hypot(Z.re, Z.im);
  near(r.a.v, I, 0.01, "I"); near(r.p.v, I * I * Z.re, 1, "P"); near(r.pf.v, Z.re / Math.hypot(Z.re, Z.im), 0.01, "cos φ");
  assert.ok(r.pf.v < 0.6);
  // pulling the starter out once lit: the lamp stays on
  p.mod("S").st.present = false; run(p, 1); assert.equal(p.mod("T").st.lit, true);
});
test("power-factor compensation: the total current dips to a minimum, then rises again when over-compensated (leading)", () => {
  const p = lamp(); p.on = true; run(p, 4); p.plug = "J";
  const cur = [], pf = [];
  for (const sw of [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]) {
    p.mod("CB").st.sw = sw; p.res = null; const r = p.read(); cur.push(r.a.v); pf.push(r.pf);
  }
  const k = cur.indexOf(Math.min(...cur));
  assert.ok(k > 0 && k < 7, JSON.stringify(cur));
  assert.ok(cur[7] > cur[k] * 1.2, JSON.stringify(cur));                       // 7.9 µF: over-compensated, the current is up again
  assert.ok(pf[7].lead && !pf[0].lead);
  const P0 = p.read().p.v; p.mod("CB").st.sw = [0, 0, 0]; p.res = null; near(p.read().p.v, P0, 0.5, "real power unchanged");
});
test("without the ballast the starter closes onto 220 V: the filaments burn open", () => {
  const p = lamp({ noBallast: true }); p.on = true; run(p, 5);
  assert.ok(p.B.events.some((e) => e.kind === "burn"));
  assert.equal(p.mod("T").st.lit, false);
});
test("the wattmeter's current coil put across the mains is a short: the breaker trips at once", () => {
  const p = P.make(B0(), [{ id: "M", type: "mains1", x: 0, y: 0 }, { id: "W", type: "watt", x: 0, y: 0 }]);
  p.wire("M.L", "W.I*"); p.wire("W.I", "M.N"); p.on = true; p.step(0.1);
  assert.equal(p.on, false); assert.ok(p.B.events.some((e) => e.kind === "trip"));
});
function star(neutral, on) {      // J5-4: three lamp groups in star, line jacks JA JB JC, neutral jack JN
  const p = P.make(B0(), [{ id: "M", type: "mains3", x: 0, y: 0 }, ...["A", "B", "C"].map((k) => ({ id: "G" + k, type: "lamps", x: 0, y: 0 })),
    ...["JA", "JB", "JC", "JN"].map((k) => ({ id: k, type: "jack", x: 0, y: 0 }))]);
  [["L1", "A"], ["L2", "B"], ["L3", "C"]].forEach(([l, k]) => { p.wire("M." + l, "J" + k + ".a"); p.wire("J" + k + ".b", "G" + k + ".a"); });
  p.wire("GA.x", "GB.x"); p.wire("GB.x", "GC.x");
  if (neutral) { p.wire("GC.x", "JN.a"); p.wire("JN.b", "M.N"); }
  ["A", "B", "C"].forEach((k, i) => (p.mod("G" + k).st.on = on[i]));
  p.on = true; return p;
}
test("three-phase star: line voltage = √3 × phase voltage; balanced → no neutral current", () => {
  const p = star(true, [[1, 1, 1], [1, 1, 1], [1, 1, 1]]); p.solve();
  near(P.abs(p.vBetween("M.L1", "M.L2")), 220 * Math.sqrt(3), 1, "U_L");
  near(P.abs(p.vBetween("GA.a", "GA.x")), 220, 1, "U_P");
  p.plug = "JN"; p.res = null; assert.ok(p.read().a.v < 0.002);
  p.plug = "JA"; p.res = null; near(p.read().a.v, 3 * 25 / 220, 0.01, "I_A");
});
test("unbalanced star: with the neutral the phases stay at 220 V; without it the neutral point shifts and a lamp burns", () => {
  const p = star(true, [[1, 1, 1], [1, 1, 0], [1, 0, 0]]); p.solve();
  for (const k of ["A", "B", "C"]) near(P.abs(p.vBetween("G" + k + ".a", "G" + k + ".x")), 220, 1.5, k);
  p.plug = "JN"; p.res = null; assert.ok(p.read().a.v > 0.1);
  const q = star(false, [[1, 1, 1], [1, 1, 0], [1, 0, 0]]); q.solve();
  const uc = P.abs(q.vBetween("GC.a", "GC.x")), ua = P.abs(q.vBetween("GA.a", "GA.x"));
  assert.ok(uc > 280 && ua < 180, `${ua} ${uc}`);
  assert.ok(P.abs(q.vBetween("GA.x", "M.N")) > 60);              // the neutral-point shift
  run(q, 3); assert.ok(!q.B.events.some((e) => e.kind === "burn"));   // time enough to read the meters …
  run(q, 15); assert.ok(q.B.events.some((e) => e.kind === "burn"));  // … but left like that, the over-volted lamp burns
});
function tt(opt) {                // J5-9: L, N → (RCD) → appliance; case PE → earth stake / body
  const mods = [{ id: "M", type: "mains1", x: 0, y: 0 }, { id: "D", type: "load", x: 0, y: 0 }, { id: "G", type: "earth", x: 0, y: 0 }, { id: "H", type: "body", x: 0, y: 0 }, { id: "R", type: "rcd", x: 0, y: 0 }];
  const p = P.make(B0(), mods, { tt: true });
  if (opt.rcd) { p.wire("M.L", "R.Li"); p.wire("M.N", "R.Ni"); p.wire("R.Lo", "D.L"); p.wire("R.No", "D.N"); } else { p.wire("M.L", "D.L"); p.wire("M.N", "D.N"); }
  if (opt.earth) p.wire("D.PE", "G.PE");
  p.wire("D.PE", "H.h"); p.wire("H.f", "M.E");
  p.mod("D").st.fault = true; p.on = true; return p;
}
test("TT system: an unearthed faulty case is at 220 V; earthed through 4 Ω it is still about half of that; an RCD clears it", () => {
  const a = tt({}); a.solve(); near(P.abs(a.vAt("D.PE")), 220 * 1000 / (1000 + 4), 3, "unearthed");
  const b = tt({ earth: true }); b.solve(); const u = P.abs(b.vAt("D.PE")); assert.ok(u > 90 && u < 120, `${u}`);
  b.step(0.1); assert.equal(b.on, true);                            // ~27 A: the 16 A breaker does not trip at once
  const c = tt({ earth: true, rcd: true }); c.step(0.05);
  assert.equal(c.mod("R").st.trip, true); c.solve(); assert.ok(P.abs(c.vAt("D.PE")) < 1);
  const d = tt({}); const r = d.touch(); assert.ok(r.u > 200); assert.ok(d.B.events.some((e) => e.kind === "shock"));
});
test("RCD: its test button trips it; the trip current lies between 18 and 28 mA", () => {
  const p = P.make(B0(), [{ id: "M", type: "mains1", x: 0, y: 0 }, { id: "R", type: "rcd", x: 0, y: 0 }, { id: "D", type: "load", x: 0, y: 0 }], { tt: true });
  p.wire("M.L", "R.Li"); p.wire("M.N", "R.Ni"); p.wire("R.Lo", "D.L"); p.wire("R.No", "D.N"); p.on = true;
  p.step(0.1); assert.equal(p.mod("R").st.trip, false);
  p.mod("R").st.test = true; p.step(0.1); assert.equal(p.mod("R").st.trip, true);
  assert.ok(p.rcdThr >= 0.018 && p.rcdThr <= 0.028);
});
