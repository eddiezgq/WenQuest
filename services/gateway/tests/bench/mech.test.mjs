// 力学热学实验台（第 218 轮）：量具读数、回程差、天平复称
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const W = require("../../app/production/labkit/mechbench.js");
const mods = [{ id: "CAL", type: "caliper" }, { id: "MIC", type: "micrometer" }, { id: "MI", type: "microscope" }, { id: "BAL", type: "balance" }, { id: "EB", type: "ebalance" }];
const bench = (seed) => W.make({ seed }, mods);

test("caliper reads the sample only when clamped, to the sample's size", () => {
  const M = bench(3), c = M.mod("CAL");
  assert.equal(M.cal(c), null);
  c.st.clamp = true; c.st.where = "id"; c.st.pos = 2;
  assert.equal(M.cal(c), M.sample.id[2]);
  assert.ok(M.sample.od[0] > M.sample.id[0] + 5);
});

test("micrometer: reading = size + zero; without the ratchet the ball is squeezed", () => {
  const M = bench(5), m = M.mod("MIC");
  m.st.mode = "zero"; const z = M.micR(m);
  assert.equal(z, m.st.zero);
  m.st.mode = "ball"; m.st.ratchet = true;
  assert.ok(Math.abs(M.micR(m) - z - M.sample.ball[0]) < 1e-9);
  m.st.ratchet = false;
  assert.ok(Math.abs(M.micR(m) - z - (M.sample.ball[0] - W.K.MIC.SQUEEZE)) < 1e-9);
});

test("microscope: same-direction settings give the true width, a reversal adds the backlash", () => {
  const M = bench(7), m = M.mod("MI"), [e1, e2] = M.edges(m), s = m.st;
  // approach the left edge going +, then the right edge going +
  while (s.x < e1 - 0.0005) M.moveMicro(m, 0.001);
  const r1 = s.r; while (s.x < e2 - 0.0005) M.moveMicro(m, 0.001);
  assert.ok(Math.abs(s.r - r1 - (e2 - e1)) < 0.002);
  // go past, come back to the right edge going −: the reading is off by the backlash
  for (let k = 0; k < 100; k++) M.moveMicro(m, 0.001);
  while (s.x > e2 + 0.0005) M.moveMicro(m, -0.001);
  assert.ok(Math.abs(s.r - r1 - (e2 - e1) - (-s.back)) < 0.003, [s.r - r1, e2 - e1, s.back]);
});

test("balance: level and zero, then double weighing cancels the unequal arms", () => {
  const M = bench(11), b = M.mod("BAL"), s = b.st;
  s.tilt = 0; s.nut = 0; s.rel = true; M.step(10);
  assert.ok(Math.abs(s.th) < 0.2);
  const balance = (side) => { s.obj = side; s.w = s.w.map(() => 0); s.rider = 0;
    let best = null;
    // weights largest first, then the rider
    W.WEIGHTS.forEach((v, i) => { s.w[i] = 1; if (M.balTarget(b) * (side === "L" ? 1 : -1) < 0) s.w[i] = 0; });
    for (let r = 0; r <= 1.0001; r += 0.01) { s.rider = Math.round(r * 100) / 100; const t = Math.abs(M.balTarget(b)); if (!best || t < best.t) best = { t, r: s.rider }; }
    s.rider = best.r; M.step(12); return M.wsum(b); };
  const m1 = balance("L"), m2 = balance("R");
  assert.ok(Math.abs(s.th) <= 1);
  assert.ok(Math.abs(m1 - m2) > 0.002, [m1, m2]);
  assert.ok(Math.abs(Math.sqrt(m1 * m2) - M.sample.mass) < 0.012, [Math.sqrt(m1 * m2), M.sample.mass]);
});

test("electronic balance: tare on the paper gives the net mass", () => {
  const M = bench(13), e = M.mod("EB"), s = e.st;
  s.paper = true; s.tare = M.ebal(e); s.obj = true;
  assert.ok(Math.abs(M.ebal(e) - M.sample.mass) < 1e-9);
});

test("every micrometer has a zero error big enough to matter (at least 0.004 mm)", () => {
  for (let seed = 1; seed <= 200; seed++) { const z = bench(seed).mod("MIC").st.zero; assert.ok(Math.abs(z) >= 0.004 && Math.abs(z) <= 0.012, [seed, z]); }
});
