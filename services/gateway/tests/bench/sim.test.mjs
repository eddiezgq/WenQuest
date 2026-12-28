// Tests of the bench circuit engine (labkit/benchsim.js, 第 214 轮) against analytic results.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../../app/production/labkit/benchsim.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);

test("RC charging: v(t) = V(1 − e^{−t/RC}) from a step", () => {
  // node 0: source side through 1 kΩ to node 1; C 1 µF to earth; 5 V step at t=0 (DC value 0 so the op point is discharged)
  const c = new S.Circuit(1, [{ t: "N", a: 0, b: -1, g: 1e-3, v: (t, m) => (m === "dc" ? 0 : 5) }, { t: "C", a: 0, b: -1, c: 1e-6 }]);
  c.dcop();
  const dt = 1e-5; let t = 0;
  for (; t < 1e-3 - 1e-12; t += dt) c.step(dt);
  near(c.v[0], 5 * (1 - Math.exp(-1)), 0.015, "v(τ)");
});

test("series RLC from a step rings at ω_d = √(1/LC − (R/2L)²)", () => {
  // EMF 1 V behind R=20 Ω → node0 –L 10 mH– node1 –C 1 µF– earth
  const c = new S.Circuit(2, [{ t: "N", a: 0, b: -1, g: 1 / 20, v: (t, m) => (m === "dc" ? 0 : 1) }, { t: "L", a: 0, b: 1, l: 10e-3 }, { t: "C", a: 1, b: -1, c: 1e-6 }]);
  c.dcop();
  const dt = 1e-6, vs = [];
  for (let k = 0; k < 4000; k++) { c.step(dt); vs.push(c.v[1]); }
  const peaks = []; for (let k = 1; k < vs.length - 1; k++) if (vs[k] > vs[k - 1] && vs[k] >= vs[k + 1] && vs[k] > 1) peaks.push(k);
  const Td = (peaks[1] - peaks[0]) * dt, wd = Math.sqrt(1 / (10e-3 * 1e-6) - (20 / (2 * 10e-3)) ** 2);
  near(Td, 2 * Math.PI / wd, 2e-6, "period");
});

test("silicon diode through 1 kΩ from 5 V drops about 0.65 V", () => {
  const d = Object.assign(S.diode(2.52e-9, 1.752 * S.VT), { nodes: [0, -1] });
  const c = new S.Circuit(1, [{ t: "N", a: 0, b: -1, g: 1e-3, v: 5 }, d]);
  assert.ok(c.dcop()); near(c.v[0], 0.65, 0.08, "Vf");
});

test("common-emitter stage: Q point and small-signal gain ≈ −gm·Rc", () => {
  // Vcc node0 = 12 V (Norton 100 S); Rb1 47k node0–node1(base); Rb2 10k node1–earth; Rc 2.2k node0–node2(collector); Re 470 node3(emitter)–earth, bypassed
  const q = Object.assign(S.bjt(1, 1e-14, 200, 2, 100), { nodes: [2, 1, 3] });
  const els = [{ t: "N", a: 0, b: -1, g: 100, v: 12 }, { t: "G", a: 0, b: 1, g: 1 / 47e3 }, { t: "G", a: 1, b: -1, g: 1 / 10e3 },
    { t: "G", a: 0, b: 2, g: 1 / 2.2e3 }, { t: "G", a: 3, b: -1, g: 1 / 470 }, { t: "C", a: 3, b: -1, c: 100e-6 },
    { t: "N", a: 4, b: -1, g: 1 / 50, v: 0, ac: 1 }, { t: "C", a: 4, b: 1, c: 10e-6 }, q];
  const c = new S.Circuit(5, els); assert.ok(c.dcop());
  const ic = (12 - c.v[2]) / 2.2e3, gm = ic / S.VT;
  assert.ok(ic > 2.5e-3 && ic < 3.2e-3, `Ic ${ic}`);              // Vb ≈ 2.1 V, Ve ≈ 1.45 V, Ie ≈ 3.1 mA
  const r = c.ac(2 * Math.PI * 1000), g = Math.hypot(r.re[2], r.im[2]) / Math.hypot(r.re[1], r.im[1]);
  near(g, gm * 2.2e3 / (1 + 0), gm * 2.2e3 * 0.08, "gain");
});

test("op-amp inverting amplifier: gain −Rf/Rin, output limited by the rails, slew rate 0.5 V/µs", () => {
  const run = (amp, f, steps, dt) => {
    const u = Object.assign(S.opamp(), { nodes: [-1, 1, 2, 3, 4, 5] });
    const c = new S.Circuit(6, [{ t: "N", a: 3, b: -1, g: 100, v: 12 }, { t: "N", a: 4, b: -1, g: 100, v: -12 },
      { t: "N", a: 0, b: -1, g: 1e3, v: (t, m) => (m === "dc" ? 0 : amp * Math.sin(2 * Math.PI * f * t)) },
      { t: "G", a: 0, b: 1, g: 1 / 10e3 }, { t: "G", a: 1, b: 2, g: 1 / 100e3 }, { t: "G", a: 2, b: -1, g: 1 / 10e3 }, u]);
    assert.ok(c.dcop()); let mx = 0, slew = 0, prev = c.v[2];
    for (let k = 0; k < steps; k++) { c.step(dt); if (k > steps / 2) { mx = Math.max(mx, c.v[2]); slew = Math.max(slew, Math.abs(c.v[2] - prev) / dt); } prev = c.v[2]; }
    return { mx, slew };
  };
  near(run(0.2, 1000, 3000, 2e-6).mx, 2.0, 0.05, "gain 10");
  near(run(1.5, 1000, 3000, 2e-6).mx, 10.5, 0.3, "clipped 1.5 V short of the rail");
  const s = run(1.0, 20000, 4000, 5e-8).slew;                     // wants 2π·20k·10 V = 1.26 V/µs
  near(s, 0.5e6, 0.08e6, "slew rate");
});

test("7805 holds 5 V above dropout and lets the input through below it", () => {
  const mk = (vin) => { const r = Object.assign(S.regulator(5, 5e-3, 2, { hs: 5, free: 65 }, true), { nodes: [0, -1, 1] });
    const c = new S.Circuit(2, [{ t: "N", a: 0, b: -1, g: 100, v: vin }, { t: "G", a: 1, b: -1, g: 1 / 50 }, r]); c.dcop(); return c.v[1]; };
  near(mk(9), 5, 0.02, "9 V in"); near(mk(6), 4, 0.05, "6 V in: 2 V dropout");
});

test("half-wave rectifier ripple ≈ I/(f·C)", () => {
  // 12 V peak 50 Hz → diode → 1000 µF ∥ 100 Ω
  const d = Object.assign(S.diode(2.52e-9, 1.752 * S.VT), { nodes: [0, 1] });
  const c = new S.Circuit(2, [{ t: "N", a: 0, b: -1, g: 10, v: (t, m) => (m === "dc" ? 0 : 12 * Math.sin(2 * Math.PI * 50 * t)) }, d,
    { t: "C", a: 1, b: -1, c: 1000e-6 }, { t: "G", a: 1, b: -1, g: 1 / 100 }]);
  c.dcop(); const dt = 5e-5; let lo = 99, hi = -99;
  for (let k = 0; k < 8000; k++) { c.step(dt); if (k > 4000) { lo = Math.min(lo, c.v[1]); hi = Math.max(hi, c.v[1]); } }
  const ripple = hi - lo, want = (hi / 100) / (50 * 1000e-6);
  near(ripple, want, want * 0.2, "ripple");
});
