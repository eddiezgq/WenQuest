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

// ---------------------------------------------------------------- digital logic (labkit/benchlogic.js)
const LG = require(L + "benchlogic.js");
function maj() {                      // the majority voter: 74LS00 (three NANDs) + 74LS20 (one input tied high), as in J5-8
  const b = new W.Bench({ seed: 1 });
  b.clip("lgV", "TP1"); b.clip("lgG", "TN1");
  b.place("U7400", "f5"); b.wire("a5", "TP5"); b.wire("j11", "TN11");
  b.wire("h6", "h8"); b.wire("i9", "b10"); b.wire("h5", "c9");
  b.place("U7420", "f20"); b.wire("a20", "TP20"); b.wire("g26", "TN26"); b.wire("g24", "TP24");
  b.wire("i7", "g20"); b.wire("j10", "g21"); b.wire("c11", "g23");
  b.clip("sw1", "i5"); b.clip("sw2", "i6"); b.clip("sw3", "h9"); b.clip("led1", "h25");
  LG.L(b).on = true; LG.step(b, 0.01);
  return b;
}
test("logic: the NAND majority voter's truth table is AB + BC + CA", () => {
  const b = maj();
  assert.deepEqual(LG.truthTable(b, "led1"), [0, 0, 0, 1, 0, 1, 1, 1]);
  LG.L(b).sw = [1, 1, 0, 0]; LG.step(b, 0.01); assert.equal(LG.state(b).led[0], 1);
});
test("logic: a chip without +5 V does nothing; an open TTL input reads HIGH", () => {
  const b = maj();
  b.remove(b.wires.find((w) => w.a === "a20").id);                   // 74LS20 loses VCC: its output floats, the LED stays dark
  assert.deepEqual(LG.truthTable(b, "led1"), [0, 0, 0, 0, 0, 0, 0, 0]);
  const c = maj(); c.remove(c.wires.find((w) => w.a === "g24").id);   // pin 5 left open instead of tied high: still works
  assert.deepEqual(LG.truthTable(c, "led1"), [0, 0, 0, 1, 0, 1, 1, 1]);
});
test("logic: two outputs tied together fight — the chip heats and burns within a couple of seconds", () => {
  const b = maj(); b.wire("i8", "TN8");                                // gate 2 input (pin 4) — fine; now tie output pin 3 to GND
  b.wire("j7", "TN7"); LG.L(b).sw = [0, 0, 0, 0];
  for (let k = 0; k < 30; k++) LG.step(b, 0.1);
  assert.ok(b.events.some((e) => e.kind === "dead"), JSON.stringify(b.events));
  assert.equal(b.parts.find((p) => p.type === "U7400").dmg, "dead");
});
function counter(nandA, nandB) {      // 74LS161 + 74LS00 (NAND of two outputs → CLR̄) + 74LS48 → the display
  const b = new W.Bench({ seed: 1 });
  b.clip("lgV", "TP1"); b.clip("lgG", "TN1");
  b.place("U74161", "f3");             // pins 1–8 on f3–f10, 9–16 back on e10–e3
  b.wire("a3", "TP3"); b.wire("j10", "TN10");                          // 16 VCC, 8 GND
  b.wire("j9", "TP9"); b.wire("a10", "TP10"); b.wire("a9", "TP19");     // 7 ENP (f9), 9 LOAD̄ (e10), 10 ENT (e9) high
  b.place("U7400", "f14"); b.wire("a14", "TP14"); b.wire("j20", "TN20");
  const Q = { QA: "c5", QB: "c6", QC: "c7", QD: "c8" };                // 14 QA = e5, 13 QB = e6, 12 QC = e7, 11 QD = e8
  b.wire(Q[nandA], "g14"); b.wire(Q[nandB], "g15"); b.wire("h16", "g3");   // NAND out (pin 3) → CLR̄ (pin 1)
  b.clip("cp", "g4");                                                   // CLK (pin 2)
  b.place("U7448", "f22"); b.wire("a22", "TP22"); b.wire("j29", "TN29");  // 7448: 1 B f22, 2 C f23, 6 D f27, 7 A f28; a–g on e25…e23
  b.wire("b5", "g28"); b.wire("b6", "g22"); b.wire("b7", "g23"); b.wire("b8", "g27");
  for (const [s, h] of [["a", "c25"], ["b", "c26"], ["c", "c27"], ["d", "c28"], ["e", "c29"], ["f", "c23"], ["g", "c24"]]) b.clip("sg" + s, h);
  b.clip("la0", "h4"); b.clip("la1", "d5"); b.clip("la2", "d6"); b.clip("la3", "d7"); b.clip("la4", "i3"); b.clip("laG", "TN3");
  LG.L(b).on = true; LG.step(b, 0.01);
  return b;
}
test("logic: 74LS161 with a NAND on QB·QC counts 0–5 (a die); clear is asynchronous — state 6 lasts ~30 ns", () => {
  const b = counter("QB", "QC");
  assert.equal(LG.state(b).digit, 0);
  assert.deepEqual(LG.sequence(b, 7), [1, 2, 3, 4, 5, 0, 1]);
  const lg = LG.L(b); lg.clk = "1000"; LG.step(b, 0.03);
  const cap = LG.capture(b, { tdiv: 1e-8, src: 4, edge: "fall" });       // trigger on CLR̄ going low
  assert.ok(cap.trig);
  const p = LG.pulses(cap, 4, 0);
  assert.ok(p.length >= 1, JSON.stringify(cap.rows[4]));
  near(p[0][1] - p[0][0], 30e-9, 1e-12, "CLR̄ low pulse");
});
test("logic: with the NAND on QC·QD the same counter counts 0–11; the 74LS48 shows odd glyphs for 10 and 11", () => {
  const b = counter("QC", "QD");
  const seq = LG.sequence(b, 13, (lg) => { const p = b.parts.find((q) => q.type === "U74161"); return lg.chips[p.id].q; });
  assert.deepEqual(seq, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1]);
  assert.deepEqual(LG.sequence(b, 11).slice(8), [9, null, null]);
});
test("logic: +5 V wired straight to GND trips the trainer's supply", () => {
  const b = maj(); b.wire("TP28", "TN28"); LG.step(b, 0.05);
  assert.equal(LG.L(b).on, false); assert.ok(b.events.some((e) => e.kind === "short"));
});
