// The lab layer (labkit/benchlab.js, 第 214 轮) and three bugs found while building E1 — each test was red before its fix:
//   · schematic parts written [type, n1, n2] lost their second net (match always failed);
//   · a floating DC circuit fed by the supply did not converge (CV/CC as one tanh had no slope far from the limit);
//   · with the window a whole number of generator periods long, the trigger edge never fell inside it (no trigger).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const L = "../../app/production/labkit/";
const W = require(L + "bench.js"); require(L + "benchsim.js"); require(L + "benchckt.js");
const G = require(L + "benchlab.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);
const SCH = { nets: { gnd: "@ps1n|@ps2n", e1: "@ps1p", e2: "@ps2p" }, parts: { R1: ["R1k", "e1", "a"], R2: ["R2k2", "a", "e2"], R3: ["R470", "a", "gnd"] } };
function e11() {
  const B = new W.Bench({ seed: 5 });
  B.place("R1k", "a5", "a10"); B.place("R2k2", "b10", "b15"); B.place("R470", "c10", "TN10");
  B.clip("ps1p", "e5"); B.clip("ps1n", "TN3"); B.clip("ps2p", "e15"); B.clip("ps2n", "TN17");
  return B;
}

test("schematic match: right, either way round, and what breaks it", () => {
  const B = e11();
  assert.equal(G.match(B, SCH).ok, true);
  const C = new W.Bench({ seed: 5 });                      // R1 turned round: still the same circuit
  C.place("R1k", "a10", "a5"); C.place("R2k2", "b10", "b15"); C.place("R470", "c10", "TN10");
  C.clip("ps1p", "e5"); C.clip("ps1n", "TN3"); C.clip("ps2p", "e15"); C.clip("ps2n", "TN17");
  assert.equal(G.match(C, SCH).ok, true);
  B.wire("d5", "d15");                                     // E1 and E2 shorted together
  assert.equal(G.match(B, SCH).ok, false);
  const D = e11(); D.place("R10k", "d10", "h20");          // an extra part hanging on node A
  assert.match(G.match(D, SCH).why, /多出来/);
  const E = e11(); E.clip("ps2n", null);
  assert.match(G.match(E, SCH).why, /还没接/);
});

test("polar parts must go the right way round; meters as schematic roles", () => {
  const B = new W.Bench({ seed: 1 });
  B.place("D4148", "a5", "a9"); B.place("R1k", "b9", "TN9");
  const sch = { nets: { g: "@E" }, parts: { D1: ["D4148", "x", "y"], R1: ["R1k", "y", "g"] } };
  B.clip("psG", "TN1");
  assert.equal(G.match(B, sch).ok, true);
  const C = new W.Bench({ seed: 1 }); C.place("D4148", "a9", "a5"); C.place("R1k", "b9", "TN9"); C.clip("psG", "TN1");
  assert.equal(G.match(C, sch).ok, false);
  B.clip("dmmV", "c9"); B.clip("dmmCom", "TN12");
  assert.equal(G.match(B, { ...sch, parts: { ...sch.parts, V: ["@VM", "y", "g"] } }).ok, true);
  assert.match(G.match(B, { ...sch, parts: { ...sch.parts, A: ["@AM", "y", "g"] } }).why, /mA/);
});

test("floating two-supply circuit converges to the nodal solution (E1-1)", () => {
  const B = e11(); B.ps.ch[1].v = 12; B.ps.ch[2].v = 6; B.ps.ch[1].i = B.ps.ch[2].i = 0.1; B.ps.on = true;
  B.clip("dmmV", "d10"); B.clip("dmmCom", "TN12"); B.dmm.mode = "DCV";
  const t = Date.now(); for (let k = 0; k < 3; k++) { B.scope.acquire(); B.slow(0.1); }
  assert.ok(Date.now() - t < 3000, "fast");
  const R1 = B.real.R1k, R2 = B.real.R2k2, R3 = B.real.R470, va = (12 / R1 + 6 / R2) / (1 / R1 + 1 / R2 + 1 / R3);
  near(B.dmm.read().value, va, 0.01, "U_A");
  assert.equal(B.ps.read[1].cc, false);
});

test("a ringing RLC at 50 µs/div triggers every sweep (window not locked to the period)", () => {
  const B = new W.Bench({ seed: 2 }), s = B.scope;
  B.place("R100", "a5", "a8"); B.place("L10m", "b8", "b13"); B.place("C10n", "c13", "TN13"); B.clip("genOut", "c5"); B.clip("genGnd", "TN2");
  B.clip("ch1", "d5"); B.clip("ch1g", "TN3"); B.clip("ch2", "d13"); B.clip("ch2g", "TN14");
  Object.assign(B.gen, { on: true, wave: "square", freq: 500, vpp: 2, offset: 1 });
  s.tdiv = 5e-5; s.trig = { src: 1, level: 1, slope: "rise", mode: "AUTO" };
  for (let k = 0; k < 6; k++) { s.acquire(); assert.equal(s.last.trig, true, `sweep ${k}`); }
});
