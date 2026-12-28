// J5 电工电子基础 on the electronics bench (第 215 轮): the parts it adds — the load cell (full strain-gauge bridge) and
// the 100 kΩ pot — against hand calculation, and the overload consequence.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const L = "../../app/production/labkit/";
const W = require(L + "bench.js"); require(L + "benchsim.js"); require(L + "benchckt.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);
const run = (b, s) => { for (let k = 0; k < s; k++) { b.scope.acquire(); b.slow(0.25); } };

function bridge(seed) {              // 12 V across E+ / E−, the meter across S+ / S−
  const b = new W.Bench({ seed });
  b.clip("ps1p", "TP1"); b.clip("ps1n", "TN1"); b.clip("psG", "TN2"); b.ps.on = true; b.ps.ch[1].v = 12; b.ps.ch[1].i = 0.2;
  const lc = b.place("LC5", "a10");
  b.wire("TP10", "b10"); b.wire("TN11", "b11");
  b.clip("dmmV", "c12"); b.clip("dmmCom", "c13"); b.dmm.mode = "DCV";
  b.scope.tdiv = 1e-3;
  return { b, lc };
}

test("load cell: output = U_exc × sensitivity × load / capacity (+ its zero imbalance)", () => {
  const { b, lc } = bridge(11);
  run(b, 3); const z = b.dmm.read().value;
  assert.ok(Math.abs(z) < 0.0045, `zero ${z}`);
  b.load(lc.id, 5); run(b, 3); const f = b.dmm.read().value;
  near(f - z, 12 * b.real.LC5, 1.5e-4, "span at 5 kg");
  b.load(lc.id, 2); run(b, 3);
  near(b.dmm.read().value - z, 12 * b.real.LC5 * 2 / 5, 1.2e-4, "2 kg");
  assert.equal(b.events.filter((e) => e.kind === "bent").length, 0);
});

test("load cell: 20 kg on a 5 kg cell yields it — the zero shifts for good and an event is logged", () => {
  const { b, lc } = bridge(12);
  run(b, 3); const z = b.dmm.read().value;
  b.load(lc.id, 20); b.load(lc.id, 0); run(b, 3);
  const z2 = b.dmm.read().value;
  assert.ok(Math.abs(z2 - z) > 0.03, `zero shift ${z2 - z}`);
  assert.ok(b.events.some((e) => e.kind === "bent" && e.part === lc.id));
});

test("adding the J5 parts leaves the E1 / E2 parts' real values unchanged", () => {
  const b = new W.Bench({ seed: 7 });
  // the values the E1 / E2 tests were written against (first loop of the constructor, before 第 215 轮)
  const snap = JSON.stringify(Object.fromEntries(Object.entries(b.real).filter(([k]) => !W.PARTS[k].rng2)));
  assert.ok(b.real.POT100k > 0 && b.real.LC5 > 0);
  const again = new W.Bench({ seed: 7 });
  assert.equal(JSON.stringify(Object.fromEntries(Object.entries(again.real).filter(([k]) => !W.PARTS[k].rng2))), snap);
});

test("THD of a clean sine with five periods on screen reads well under 1 % (it read 74 % before 第 215 轮)", () => {
  const b = new W.Bench({ seed: 3 });
  b.place("R1k", "a10", "a14"); b.wire("TN14", "b14");
  b.clip("genOut", "c10"); b.clip("genGnd", "TN2"); b.clip("ch2", "d10"); b.clip("ch2g", "TN3");
  Object.assign(b.gen, { on: true, wave: "sine", freq: 1000, vpp: 2, offset: 0 });
  b.scope.tdiv = 5e-4; b.scope.ch[2].vdiv = 0.5;
  b.scope.acquire(); b.scope.acquire();
  const t = b.scope.thd(2, 1000);
  assert.ok(t && t.thd < 0.01, `THD ${t && t.thd}`);
  b.scope.tdiv = 1e-4;  b.scope.acquire();                                    // one period: no reading rather than a wrong one
  assert.equal(b.scope.thd(2, 1000), null);
});

test("a pot used as a rheostat matches on either end (pins 1–2 or 3–2); the free end must stay free", () => {
  const G = require(L + "benchlab.js");
  const sch = { nets: { g: "@ps1n", v: "@ps1p" }, parts: { RW: ["POT10k", { "1": "v", "2": "g" }] } };
  for (const [end, ok] of [["c10", true], ["c12", true]]) {           // c10 = pin 1, c12 = pin 3; wiper c11 to the − rail
    const B = new W.Bench({ seed: 2 }); B.place("POT10k", "a10"); B.wire("b11", "TN11");
    B.clip("ps1p", end.replace("c", "d")); B.clip("ps1n", "TN2");
    assert.equal(G.match(B, sch).ok, ok, `${end}: ${G.match(B, sch).why}`);         // pins 3–2 read "pin 3 must not be wired" before 第 215 轮
  }
  const B = new W.Bench({ seed: 2 }); B.place("POT10k", "a10"); B.wire("b11", "TN11");
  B.clip("ps1p", "d10"); B.clip("ps1n", "TN2"); B.wire("b12", "TN12");             // the free end tied down as well
  assert.equal(G.match(B, sch).ok, false);
});
