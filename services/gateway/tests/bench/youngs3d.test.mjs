// J1-4 真实实验室（第 219 轮）：调平、光杠杆、望远镜 —— 望远镜里看到的读数和装置的物理一致，没调好就看不到
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const D = require("../../app/production/labkit/mechdyn.js");
const W = require("../../app/production/labkit/mechbench.js");
require("../../app/production/labkit/youngs3d.js");
const R = globalThis.WQYOUNG3D;
const setUp = (seed) => {
  const M = W.make({ seed }, [{ id: "YNG", type: "youngs" }]), m = M.mod("YNG"), s = m.st;
  s.r3 = R.initR3(M, s);
  return { M, m, s, r: s.r3 };
};
const tidy = (r) => { r.lvl = [0, 0, 0]; r.plat = 0; r.lever = "placed"; r.mirror = 0; Object.assign(r.tel, { yaw: R.OPT.AIM_YAW, pitch: R.OPT.AIM_PITCH, eye: R.OPT.EYE, foc: R.OPT.FOC, lock: true, sink: 0 }); };

test("a fresh apparatus is not set up: unlevelled, lever off, telescope off the mirror — nothing to read", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const { M, m, r } = setUp(seed);
    assert.equal(R.levelOK(r), false, seed);
    assert.equal(R.optics(M, m).ok, false, seed);
  }
});

test("set up, the crosshair reading moves with the wire exactly as the optical lever says (2D·ΔL/b)", () => {
  const { M, m, s, r } = setUp(7); tidy(r); s.pre = true;
  const o0 = R.optics(M, m), n0 = D.yng.n(M, m);
  assert.ok(o0.ok, o0);
  for (let i = 0; i < 7; i++) D.yng.add(M, m, false);
  const o7 = R.optics(M, m);
  assert.ok(Math.abs((o7.n - o0.n) - (D.yng.n(M, m) - n0)) < 1e-9);
  assert.ok(o7.n - o0.n > 1, [o0.n, o7.n]);
});

test("each thing left undone is what stops the reading", () => {
  const cases = [
    ["unlevelled", (r) => { r.lvl = [1, 0, 0]; }],
    ["lever not on", (r) => { r.lever = "bench"; }],
    ["telescope off the mirror", (r) => { r.tel.yaw = 3; }],
    ["scale blurred", (r) => { r.tel.foc = R.OPT.FOC + 0.1; }],
    ["crosshair blurred", (r) => { r.tel.eye = R.OPT.EYE + 0.2; }],
    ["height unlocked", (r) => { r.tel.lock = false; }],
    ["mirror far off: scale out of the field", (r) => { r.mirror = 25; }],
  ];
  for (const [what, spoil] of cases) { const { M, m, r } = setUp(9); tidy(r); spoil(r); assert.equal(R.optics(M, m).ok, false, what); }
});

test("a mirror tilt of φ moves the scale by D·tan2φ; a sinking telescope by twice its drop", () => {
  const { M, m, s, r } = setUp(11); tidy(r);
  const n0 = R.optics(M, m).n;
  r.mirror = 1; assert.ok(Math.abs(R.optics(M, m).n - n0 - s.D * 1000 * Math.tan(2 * Math.PI / 180)) < 1e-9);
  r.mirror = 0; r.tel.sink = 0.5; assert.ok(Math.abs(n0 - R.optics(M, m).n - 1) < 1e-9);
});
