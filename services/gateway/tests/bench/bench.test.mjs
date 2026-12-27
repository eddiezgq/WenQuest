// Tests of the electronics bench (labkit/bench.js, 第 213 轮): node --test services/gateway/tests/bench/
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const B = require("../../app/production/labkit/bench.js");

// series RLC: generator → L → C → R → ground; CH1 on the generator, CH2 across R (both grounds on the ground rail)
function rlc(seed = 7) {
  const b = new B.Bench({ seed });
  b.place("L10m", "b1", "b5"); b.place("C47n", "c5", "c10"); b.place("R100", "d10", "TN10");
  b.clip("genOut", "a1"); b.clip("genGnd", "TN1"); b.clip("ch1", "e1"); b.clip("ch1g", "TN2"); b.clip("ch2", "e10"); b.clip("ch2g", "TN3");
  b.gen.on = true; b.gen.vpp = 2;
  return b;
}
const theory = (b) => {
  const L = b.real.L10m, Cc = b.real.C47n, R = b.real.R100, rl = b.dcr.L10m;
  return { f0: 1 / (2 * Math.PI * Math.sqrt(L * Cc)), Rt: R + rl + B.GEN.rs, R, L, Cc };
};

test("series RLC: the response across R peaks at 1/(2π√LC) with R/(R + R_L + 50 Ω) (the generator's own resistance)", () => {
  const b = rlc(), t = theory(b);
  const H = (f) => B.cabs(b.solve(f).V("e10"));
  let best = 0, fb = 0;
  for (let f = t.f0 * 0.8; f <= t.f0 * 1.2; f += t.f0 / 4000) { const h = H(f); if (h > best) { best = h; fb = f; } }
  assert.ok(Math.abs(fb - t.f0) / t.f0 < 1e-3, `${fb} vs ${t.f0}`);
  assert.ok(Math.abs(best - t.R / t.Rt) < 2e-3, `${best} vs ${t.R / t.Rt}`);
  // −3 dB bandwidth = R_total / (2πL)
  const lo = [t.f0 * 0.5, t.f0], hi = [t.f0, t.f0 * 2], target = best / Math.SQRT2;
  const bis = ([a, c], up) => { for (let i = 0; i < 60; i++) { const m = (a + c) / 2; ((H(m) > target) === up) ? (a = m) : (c = m); } return (a + c) / 2; };
  const bw = bis(hi, true) - bis(lo, false);
  assert.ok(Math.abs(bw - t.Rt / (2 * Math.PI * t.L)) / bw < 0.02, `${bw}`);
});

test("each student's box differs within tolerance; the same seed gives the same parts", () => {
  const a = new B.Bench({ seed: 1 }), b = new B.Bench({ seed: 2 }), c = new B.Bench({ seed: 1 });
  assert.notEqual(a.real.C47n, b.real.C47n); assert.equal(a.real.C47n, c.real.C47n);
  for (const [k, p] of Object.entries(B.PARTS)) assert.ok(Math.abs(a.real[k] / p.nom - 1) <= p.tol + 1e-12, k);
});

test("a ground clip on a node that is not ground shorts it to earth: the reading changes and the circuit is not the same", () => {
  const b = rlc(), t = theory(b);
  b.gen.freq = t.f0;
  const ok = B.cabs(b.solve(t.f0).V("e10"));
  b.clip("ch2g", "a5");                      // ground clip between L and C: C and R are shorted out
  assert.ok(B.cabs(b.solve(t.f0).V("e10")) < 1e-6 && ok > 0.4);
  b.clip("ch2g", "TN3"); b.clip("ch1g", "e1");   // CH1's ground clip on the generator output: the output is shorted
  assert.equal(b.genStatus().overload, true);
});

test("scope: a trace triggered on its own channel stays put; a trigger level outside the signal lets it run", () => {
  const b = rlc(); b.gen.freq = 3000; b.scope.tdiv = 1e-4;
  b.scope.trig = { src: 1, level: 0, slope: "rise", mode: "AUTO" };
  const a1 = b.scope.acquire(), a2 = b.scope.acquire();
  assert.ok(a1.trig && Math.abs(a1.t0 - a2.t0) < 1e-12);
  b.scope.trig.level = 5;                     // above the 2 Vpp signal
  const r1 = b.scope.acquire(), r2 = b.scope.acquire();
  assert.ok(!r1.trig && Math.abs(r1.t0 - r2.t0) > 1e-6);
});

test("scope: V/div too small clips the trace and the measurement says so; probe ×10 with the channel set ×1 reads ten times low", () => {
  const b = rlc(); b.gen.freq = 1000; b.scope.tdiv = 2e-4;
  b.scope.ch[1].vdiv = 0.5; let m = (b.scope.acquire(), b.scope.measure(1));
  assert.ok(!m.clip && Math.abs(m.vpp - 2 * B.cabs(b.solve(1000).V("e1"))) < b.scope.tolerance(1, m.vpp));
  b.scope.ch[1].vdiv = 0.05; m = (b.scope.acquire(), b.scope.measure(1));
  assert.ok(m.clip);
  b.scope.ch[1].vdiv = 0.5; b.scope.ch[1].set = 1; m = (b.scope.acquire(), b.scope.measure(1));
  const want = 0.2 * B.cabs(b.solve(1000).V("e1"));
  assert.ok(Math.abs(m.vpp - want) < b.scope.tolerance(1, want), `${m.vpp} vs ${want}`);
});

test("multimeter: AC volts across R match the RMS; a manual range too small shows OL", () => {
  const b = rlc(), t = theory(b); b.gen.freq = t.f0;
  b.clip("dmmV", "a10"); b.clip("dmmCom", "TN5");
  const r = b.dmm.read(), want = b.gen.vpp / 2 * B.cabs(b.solve(t.f0).V("e10")) / Math.SQRT2;
  assert.ok(Math.abs(r.value - want) <= r.acc + r.res * 3, `${r.value} vs ${want}`);
  b.dmm.range = 0.2; assert.equal(b.dmm.read().text, "OL");
});

test("multimeter ohms: R alone reads its value; with the circuit powered it refuses", () => {
  const b = new B.Bench({ seed: 3 }); b.place("R100", "a3", "a8"); b.dmm.mode = "OHM"; b.clip("dmmV", "b3"); b.clip("dmmCom", "b8");
  assert.ok(Math.abs(b.dmm.read().value - b.real.R100) < 0.02);
  b.place("C47n", "c8", "c12"); assert.ok(Math.abs(b.dmm.read().value - b.real.R100) < 0.02, "a capacitor is open at DC");
});

test("the scope and meter parameters are the digital factory's (sensors.json)", () => {
  const S = JSON.parse(fs.readFileSync(new URL("../../../../factory/digital/web/src/lib/sensors.json", import.meta.url), "utf8"));
  for (const k of ["bw_hz", "bits", "points", "noise_div", "divs_x", "divs_y"]) assert.equal(B.SCOPE[k], S.scope[k], k);
  for (const k of ["counts", "dcv_pct", "dcv_dig", "noise_dig"]) assert.equal(B.DMM[k], S.dmm[k], k);
  assert.deepEqual(B.DMM.ranges_v, S.dmm.ranges_v);
});

test("scope phase: CH2 (current) leads CH1 by atan of the reactance below resonance, ≈ 0 at f0, lags above", () => {
  const b = rlc(), t = theory(b); b.scope.ch[1].vdiv = 0.5; b.scope.ch[2].vdiv = 0.05;
  for (const k of [0.4, 1, 2.5]) {
    const f = t.f0 * k, w = 2 * Math.PI * f; b.gen.freq = f; b.scope.tdiv = B.TDIVS.find((x) => x * 10 >= 3 / f);
    b.scope.ch[2].vdiv = B.VDIVS.find((v) => v * 6 >= 2 * B.cabs(b.solve(f).V("e10")));
    b.scope.acquire();
    const want = Math.atan2(1 / (w * t.Cc) - w * t.L, t.Rt) * 180 / Math.PI - B.carg(b.solve(f).V("e1")) * 180 / Math.PI;
    assert.ok(Math.abs(b.scope.phase() - want) < 3, `k=${k}: ${b.scope.phase()} vs ${want}`);
  }
});

test("scope frequency measurement ignores noise on the edges (a trace only two divisions tall)", () => {
  const b = rlc(); b.gen.freq = 1000; b.scope.tdiv = 5e-4; b.scope.ch[1].vdiv = 1; b.scope.acquire();
  const m = b.scope.measure(1);
  assert.ok(Math.abs(m.freq - 1000) < 5, `${m.freq}`);
});
