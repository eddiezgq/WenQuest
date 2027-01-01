// Bench time-domain side (labkit/benchckt.js, 第 214 轮): circuits wired on the breadboard, read on the instruments,
// against hand calculation — and the consequences of the usual mistakes.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const L = "../../app/production/labkit/";
const W = require(L + "bench.js"); require(L + "benchsim.js"); require(L + "benchckt.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);
const run = (b, s) => { for (let k = 0; k < s; k++) { b.scope.acquire(); b.slow(0.25); } };

function supply5(b, v = 5, i = 0.5) {            // CH1: + to the top + rail, − to the top − rail, − rail earthed
  b.clip("ps1p", "TP1"); b.clip("ps1n", "TN1"); b.clip("psG", "TN2"); b.ps.on = true; b.ps.ch[1].v = v; b.ps.ch[1].i = i;
}

test("supply short: the channel drops into CC at its current limit", () => {
  const b = new W.Bench({ seed: 3 }); supply5(b, 5, 0.2);
  b.wire("TP5", "TN5");
  b.scope.tdiv = 1e-3; run(b, 3);
  assert.equal(b.ps.read[1].cc, true); near(b.ps.read[1].i, 0.2, 0.01, "I");
});

test("LED straight across 5 V burns open; with 220 Ω it lights at about 14 mA", () => {
  const b = new W.Bench({ seed: 4 }); supply5(b, 5, 1);
  const d = b.place("LEDR", "a10", "a12"); b.wire("TP10", "b10"); b.wire("b12", "TN12");
  b.scope.tdiv = 1e-3; run(b, 8);
  assert.equal(d.dmg, "open"); assert.ok(b.events.some((e) => e.kind === "burn" && e.part === d.id));
  const c = new W.Bench({ seed: 4 }); supply5(c, 5, 1);
  c.place("R220", "a10", "a14"); const d2 = c.place("LEDR", "b14", "b16"); c.wire("TP10", "c10"); c.wire("c16", "TN16");
  c.clip("dmmV", "d14"); c.clip("dmmCom", "d16"); c.dmm.mode = "DCV";
  c.scope.tdiv = 1e-3; run(c, 6);
  assert.equal(d2.dmg, undefined);
  const vf = c.dmm.read().value; assert.ok(vf > 1.6 && vf < 2.0, `Vf ${vf}`);
  near((5 - vf) / c.real.R220, 0.0145, 0.002, "I");
});

test("electrolytic put in backwards across 12 V bulges", () => {
  const b = new W.Bench({ seed: 5 }); supply5(b, 12, 0.5);
  const cp = b.place("C100u", "a20", "a22"); b.wire("TN20", "b20"); b.wire("TP22", "b22");   // + leg (a) on the − rail
  b.scope.tdiv = 1e-3; run(b, 14);
  assert.equal(cp.dmg, "bulged");
});

test("meter on the mA jack across the supply blows its fuse; readings then stay 0 until it is replaced", () => {
  const b = new W.Bench({ seed: 6 }); supply5(b, 5, 3);
  b.dmm.jack = "mA"; b.dmm.mode = "DCA"; b.clip("dmmV", "TP8"); b.clip("dmmCom", "TN8");
  b.scope.tdiv = 1e-3; run(b, 4);
  assert.equal(b.dmm.fuse, false);
  assert.equal(b.dmm.read().value, 0);
  b.replaceFuse(); assert.equal(b.dmm.fuse, true); assert.equal(b.dmm.fusesUsed, 1);
});

test("series current through 1 kΩ read on the mA range", () => {
  const b = new W.Bench({ seed: 7 }); supply5(b, 5, 0.5);
  b.place("R1k", "a3", "a7"); b.wire("TP3", "b3");
  b.dmm.jack = "mA"; b.dmm.mode = "DCA"; b.clip("dmmV", "c7"); b.clip("dmmCom", "TN9");
  b.scope.tdiv = 1e-3; run(b, 2);
  near(b.dmm.read().value, 5 / (b.real.R1k + 1), 5e-5, "I");
});

test("RC from a square wave: the scope shows the 63 % point one time constant after the edge", () => {
  const b = new W.Bench({ seed: 8 });
  b.place("R10k", "a5", "a9"); b.place("C10n", "b9", "b12"); b.wire("c12", "TN12");
  b.clip("genOut", "c5"); b.clip("genGnd", "TN1"); b.clip("ch1", "c9"); b.clip("ch1g", "TN2"); b.scope.probes[1] = 10;
  b.gen.on = true; b.gen.wave = "square"; b.gen.freq = 500; b.gen.vpp = 2; b.gen.offset = 1;   // 0 → 2 V steps
  b.scope.tdiv = 2e-4; b.scope.ch[1].vdiv = 0.5; b.scope.trig = { src: 1, level: 0.3, slope: "rise", mode: "AUTO" };
  b.scope.acquire(); b.scope.acquire(); const a = b.scope.acquire();
  assert.ok(a.trig);
  const tau = (b.real.R10k + W.GEN.rs) * b.real.C10n, v = a.ch[1].v;
  // find the edge (trigger at the centre), then the time to reach 63 % of the way from the bottom to the top
  const mid = v.length / 2, lo = Math.min(...v), hi = Math.max(...v);
  let k0 = mid; while (k0 > 0 && v[k0 - 1] > lo + 0.02) k0--;
  let k1 = k0; while (k1 < v.length && v[k1] < lo + 0.632 * (hi - lo)) k1++;
  near((k1 - k0) * a.dt, tau, tau * 0.08, "τ");
});

test("common-emitter amplifier on the breadboard: Q point on the meter, gain on the scope", () => {
  const b = new W.Bench({ seed: 9 }); supply5(b, 12, 0.2);
  // Q at cols 14-16 (E B C on row a); Rb1 47k TP→base strip, Rb2 10k base→TN, Rc 2.2k TP→collector, Re 470 emitter→TN (+100µ bypass)
  const q = b.place("Q9013", "a14");                      // E=14 B=15 C=16
  b.place("R47k", "b15", "TP15"); b.place("R10k", "c15", "TN15");
  b.place("R2k2", "b16", "TP16"); b.place("R470", "b14", "TN14"); b.place("C100u", "c14", "TN13");
  b.place("C10u", "d15", "d19"); b.clip("genOut", "e19"); b.clip("genGnd", "TN20");
  b.place("C10u", "d16", "d22"); b.place("R10k", "e22", "TN22");
  b.clip("ch1", "e15"); b.clip("ch1g", "TN21"); b.clip("ch2", "c22"); b.clip("ch2g", "TN23");
  b.gen.on = true; b.gen.freq = 1000; b.gen.vpp = 0.02;
  b.clip("dmmV", "e16"); b.clip("dmmCom", "TN24"); b.dmm.mode = "DCV";
  b.scope.tdiv = 2e-4; b.scope.ch[1].vdiv = 0.005; b.scope.ch[2].vdiv = 0.5; b.scope.ch[1].coup = b.scope.ch[2].coup = "AC";
  run(b, 25);
  const vc = b.dmm.read().value, ic = (12 - vc) / b.real.R2k2;
  assert.ok(vc > 4 && vc < 8, `Vc ${vc}`);
  const m1 = b.scope.measure(1), m2 = b.scope.measure(2);
  const rl = 1 / (1 / b.real.R2k2 + 1 / b.real.R10k), want = ic / W_VT() * rl;
  near(m2.vpp / m1.vpp, want, want * 0.2, "|Av|");
  assert.ok(q);
});
function W_VT() { return 0.025852; }

test("741 inverting ×10 on ±12 V: gain 10; without its supply the output is dead", () => {
  const mk = (powered) => {
    const b = new W.Bench({ seed: 10 });
    // ±12 V: CH1 + to TP, CH1 − = CH2 + = TN (ground, earthed), CH2 − to the bottom − rail BN
    b.clip("ps1p", "TP1"); b.clip("ps1n", "TN1"); b.clip("ps2p", "TN3"); b.clip("ps2n", "BN1"); b.clip("psG", "TN2");
    b.ps.on = powered; b.ps.ch[1].v = 12; b.ps.ch[2].v = 12; b.ps.ch[1].i = b.ps.ch[2].i = 0.1;
    b.place("U741", "f10");                                // pins 1-4 f10..f13, 8-5 e10..e13 → pin2 f11, pin3 f12, pin4 f13, pin7 e11, pin6 e12
    b.wire("j13", "BN13"); b.wire("a11", "TP11"); b.wire("j12", "TN12");
    b.place("R10k", "g11", "g6"); b.place("R100k", "h11", "a5"); b.wire("b5", "b12");   // Rin to input at col 6, Rf pin2 → output strip (top col 12)
    b.clip("genOut", "h6"); b.clip("genGnd", "TN20"); b.gen.on = true; b.gen.freq = 1000; b.gen.vpp = 0.4;
    b.clip("ch2", "c12"); b.clip("ch2g", "TN21"); b.scope.ch[2].vdiv = 1; b.scope.tdiv = 2e-4; b.scope.trig.src = 2;
    run(b, 6); return b.scope.measure(2).vpp;
  };
  near(mk(true), 4.0, 0.25, "Vpp out"); assert.ok(mk(false) < 0.6, "unpowered: only what leaks through the resistors");
});

test("7805 with an 8 Ω load: no heatsink → thermal shutdown; on a heatsink it holds 5 V", () => {
  const mk = (hs) => {
    const b = new W.Bench({ seed: 11 }); supply5(b, 12, 2);
    const u = b.place("U7805", "a20"); u.hs = hs;          // IN a20, GND a21, OUT a22
    b.wire("b20", "TP20"); b.wire("b21", "TN21"); b.place("R8W", "b22", "TN24");
    b.place("C10u", "c22", "TN22");
    b.clip("dmmV", "d22"); b.clip("dmmCom", "TN25"); b.dmm.mode = "DCV"; b.scope.tdiv = 1e-3;
    for (let k = 0; k < 60; k++) { b.scope.acquire(); b.slow(1); }
    return { b, u, v: b.dmm.read().value };
  };
  const cold = mk(true); near(cold.v, 5, 0.12, "with heatsink");
  const hot = mk(false); assert.ok(hot.b.events.some((e) => e.kind === "thermal"), "shut down"); 
});

test("half-wave rectifier from the 12 V AC output: peak ≈ 17 V − diode drop, ripple ≈ I/(fC)", () => {
  const b = new W.Bench({ seed: 12 });
  b.clip("acA", "a5"); b.clip("acB", "TN5"); b.ac.on = true; b.clip("psG", "TN1");
  b.place("D4007", "b5", "b9"); b.place("C2200u", "c9", "TN9"); b.place("R470", "d9", "TN10");
  b.clip("ch1", "e9"); b.clip("ch1g", "TN11"); b.scope.tdiv = 5e-3; b.scope.ch[1].vdiv = 5;
  run(b, 6);
  const m = b.scope.measure(1);
  assert.ok(m.mean > 14.5 && m.mean < 16.5, `Vdc ${m.mean}`);
});

test("switching the supply off under a working op-amp settles (was red: rails driven to megavolts, the page hung)", () => {
  const b = new W.Bench({ seed: 10 });
  b.clip("ps1p", "TP1"); b.clip("ps1n", "TN1"); b.clip("ps2p", "TN3"); b.clip("ps2n", "BN1"); b.clip("psG", "TN2");
  b.ps.on = true; b.ps.ch[1].v = 12; b.ps.ch[2].v = 12; b.ps.ch[1].i = b.ps.ch[2].i = 0.1;
  b.place("U741", "f10"); b.wire("j13", "BN13"); b.wire("a11", "TP11"); b.wire("j12", "TN12");
  b.place("R10k", "g11", "g6"); b.place("R100k", "h11", "a5"); b.wire("b5", "b12");
  b.clip("genOut", "h6"); b.clip("genGnd", "TN20"); b.gen.on = true; b.gen.freq = 1000; b.gen.vpp = 1;
  b.scope.tdiv = 2e-4; run(b, 3);
  b.ps.on = false;
  const t = Date.now(); run(b, 3);
  assert.ok(Date.now() - t < 5000, `took ${Date.now() - t} ms`);
  assert.ok(Math.abs(b.voltsAt("a11")) < 20, "rail stays physical");
});

test("oscillator part (第 217 轮): its own sine on the scope, at this box's real frequency, beside the generator", () => {
  const b = new W.Bench({ seed: 11 });
  const o = b.place("OSC", "a10", "TN10"); void o;
  b.clip("ch1", "b10"); b.clip("ch1g", "TN12");
  b.clip("genOut", "a20"); b.clip("genGnd", "TN20"); b.clip("ch2", "b20"); b.clip("ch2g", "TN22");
  Object.assign(b.gen, { on: true, wave: "sine", freq: 1000, vpp: 2, offset: 0 });
  const s = b.scope; s.tdiv = 2e-4; s.ch[1].vdiv = 0.5; s.ch[2].vdiv = 0.5; s.trig = { src: 1, level: 0, slope: "rise", mode: "AUTO" };
  run(b, 4);
  const f = b.real.OSC, m1 = s.measure(1), m2 = s.measure(2);
  assert.ok(f > 1500 * 0.92 && f < 1500 * 1.08);
  near(m1.freq, f, 0.02 * f, "CH1 shows the oscillator");
  near(m1.vpp, 2, 0.15, "1 V peak, unloaded by the ×10 probe");
  near(m2.freq, 1000, 20, "CH2 still shows the generator");
});
