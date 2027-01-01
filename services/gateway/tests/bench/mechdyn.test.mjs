// 力学热学台 · 装置（第 218 轮第二段）：气垫导轨、三线摆 / 扭摆、杨氏模量仪、弦音计、凯特摆
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const D = require("../../app/production/labkit/mechdyn.js");
const W = require("../../app/production/labkit/mechbench.js");
const make = (seed, mods) => W.make({ seed }, mods);

test("air track: with the air off a push scratches the track and nothing moves", () => {
  const M = make(2, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR");
  D.air.launch(M, m);
  assert.equal(m.st.run, null);
  assert.equal(M.B.events.filter((e) => e.kind === "scratch").length, 1);
});

test("air track: levelled, the gate times give a = F/(M+m); unlevelled, a carries g·sinθ", () => {
  const M = make(3, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st, A = D.K.AIR;
  s.air = true; s.n = 3;
  const aOf = () => { D.air.launch(M, m); D.air.finish(M, m); const [e1, e2] = s.run.ev, v1 = A.D / e1.dt, v2 = A.D / e2.dt; return (v2 * v2 - v1 * v1) / (2 * (A.XB - A.XA)); };
  const tilted = aOf(), tilt = s.tilt; s.tilt = 0; const level = aOf(), { F, Mt } = D.air.masses(s);
  assert.ok(Math.abs(level - F / Mt) / (F / Mt) < 0.003, [level, F / Mt]);
  assert.ok(Math.abs(tilted - level - D.G * tilt * A.TILT) < 0.002, [tilted, level, tilt]);
});

test("air track: the drift test stands still only when levelled", () => {
  const M = make(4, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st;
  s.air = true; D.air.drift(M, m); D.air.finish(M, m);
  assert.ok(Math.abs(D.air.xAt(m)[0] - 0.60) > 0.005);
  s.tilt = 0; D.air.drift(M, m); D.air.finish(M, m);
  assert.equal(D.air.xAt(m)[0], 0.60);
});

test("air track: collisions conserve momentum; equal gliders on the spring leave glider 1 too slow to time", () => {
  const M = make(5, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st, A = D.K.AIR;
  s.air = true; s.tilt = 0; s.mode = "spring";
  D.air.launch(M, m); D.air.finish(M, m);
  assert.equal(s.run.ev.length, 2);                       // glider 1 nearly stops
  s.p2 = 1; D.air.launch(M, m); D.air.finish(M, m);
  const R = s.run, [e1, e2, e3] = R.ev, v = (e) => A.D / e.dt;
  assert.deepEqual(R.ev.map((e) => e.who), [1, 2, 1]);
  assert.equal(e3.g, "A");                                 // the lighter glider 1 comes back through A
  const p = R.m1 * v(e1), p2 = R.m2 * v(e2) - R.m1 * v(e3);
  assert.ok(Math.abs(p2 / p - 1) < 1e-9, p2 / p);
  assert.ok(Math.abs((v(e2) + v(e3)) / v(e1) - s.e) < 1e-9);
  s.mode = "velcro"; s.p2 = 0; D.air.launch(M, m); D.air.finish(M, m);
  const [, b2, b3] = s.run.ev; assert.equal(b2.dt, b3.dt);
});

test("air track: the force sensor's impulse equals m₁(v + v′)", () => {
  const M = make(6, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st, A = D.K.AIR;
  s.air = true; s.tilt = 0; s.mode = "sensor";
  D.air.launch(M, m); D.air.finish(M, m);
  const R = s.run, [a, b] = R.ev, dp = R.m1 * (A.D / a.dt + A.D / b.dt);
  assert.ok(Math.abs(R.J / dp - 1) < 1e-9);
  let area = 0; for (let t = R.tc - 0.01; t < R.tc + A.TAU + 0.01; t += 1e-5) area += D.air.force(R, t) * 1e-5;
  assert.ok(Math.abs(area / R.J - 1) < 1e-3, area / R.J);
});

test("air track: a run lasts until the last flag has cleared its gate (slow glider 1 after a spring collision)", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const M = make(seed, [{ id: "AIR", type: "airtrack" }]), m = M.mod("AIR"), s = m.st;
    s.air = true; s.tilt = 0; s.mode = "spring"; s.p2 = 1; D.air.launch(M, m); D.air.finish(M, m);
    assert.equal(D.air.shown(m).length, s.run.ev.length, seed);
  }
});
