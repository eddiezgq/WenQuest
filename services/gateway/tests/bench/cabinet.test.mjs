// The electrical control cabinet (labkit/cabinet.js, 第 215 轮 J5-5): relay logic and motor against what the circuit
// should do — jog, self-holding, the phase-to-phase short without an interlock, the contactor interlock refusing, the
// button interlock reversing directly, limit-switch back-and-forth, the thermal relay on a stall, the multimeter's
// resistance range dead and live, a coil put across 380 V.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const CB = require("../../app/production/labkit/cabinet.js");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} vs ${b} (±${tol})`);
const MODS = [["SUP", "supply"], ["QF", "qf"], ["FU1", "fu3"], ["FU2", "fu1"], ["KM1", "km"], ["KM2", "km"], ["FR", "fr"],
  ["SB1", "stop"], ["SB2", "start"], ["SB3", "start"], ["SQ1", "sq", "L"], ["SQ2", "sq", "R"], ["M", "motor"]];

// lvl: "jog" | "hold" | "nolock" | "lock" | "double" | "auto"; opt.noSwap: KM2 without the phase swap; opt.coil380: coils to L2
function cab(lvl, opt = {}) {
  const c = CB.make({ seed: 3, events: [] }, MODS.map(([id, type, end]) => ({ id, type, end, x: 0, y: 0 })));
  const w = (a, b) => c.wire(a, b);
  w("SUP.L1", "QF.1"); w("SUP.L2", "QF.3"); w("SUP.L3", "QF.5");
  w("QF.2", "FU1.1"); w("QF.4", "FU1.3"); w("QF.6", "FU1.5");
  w("FU1.2", "KM1.1"); w("FU1.4", "KM1.3"); w("FU1.6", "KM1.5");
  w("KM1.2", "FR.1"); w("KM1.4", "FR.3"); w("KM1.6", "FR.5");
  w("FR.2", "M.U"); w("FR.4", "M.V"); w("FR.6", "M.W");
  const rev = lvl !== "jog" && lvl !== "hold";
  if (rev) {
    w("KM1.1", "KM2.1"); w("KM1.3", "KM2.3"); w("KM1.5", "KM2.5");
    if (opt.noSwap) { w("KM2.2", "FR.1"); w("KM2.4", "FR.3"); w("KM2.6", "FR.5"); }
    else { w("KM2.2", "FR.5"); w("KM2.4", "FR.3"); w("KM2.6", "FR.1"); }
  }
  // control: FU1.2 (L1) → FU2 → FR 95-96 → SB1 → …
  w("FU1.2", "FU2.1"); w("FU2.2", "FR.95"); w("FR.96", "SB1.1");
  w("KM1.A2", opt.coil380 ? "FU1.4" : "SUP.N");
  const lock = lvl === "lock" || lvl === "double" || lvl === "auto", dbl = lvl === "double" || lvl === "auto";
  // forward branch: SB1.2 → SB2 (3-4) [∥ KM1 13-14] → [SB3 NC] → [SQ2 NC] → [KM2 21-22] → KM1.A1
  w("SB1.2", "SB2.3"); if (lvl !== "jog") { w("KM1.13", "SB2.3"); w("KM1.14", "SB2.4"); }
  let p = "SB2.4";
  if (lvl === "auto") { w("SQ1.3", "SB2.3"); w("SQ1.4", "SB2.4"); }
  if (dbl) { w(p, "SB3.1"); p = "SB3.2"; }
  if (lvl === "auto") { w(p, "SQ2.1"); p = "SQ2.2"; }
  if (lock) { w(p, "KM2.21"); p = "KM2.22"; }
  w(p, "KM1.A1");
  if (rev) {
    w("SB1.2", "SB3.3"); w("KM2.13", "SB3.3"); w("KM2.14", "SB3.4"); w("KM2.A2", "SUP.N");
    let q = "SB3.4";
    if (lvl === "auto") { w("SQ2.3", "SB3.3"); w("SQ2.4", "SB3.4"); }
    if (dbl) { w(q, "SB2.1"); q = "SB2.2"; }
    if (lvl === "auto") { w(q, "SQ1.1"); q = "SQ1.2"; }
    if (lock) { w(q, "KM1.21"); q = "KM1.22"; }
    w(q, "KM2.A1");
  }
  return c;
}
const run = (c, s) => c.step(s);
const push = (c, id, hold = 0.6, after = 0.6) => { c.press(id, true); run(c, hold); c.press(id, false); run(c, after); };
const K1 = (c) => c.mod("KM1").st.closed, K2 = (c) => c.mod("KM2").st.closed, M = (c) => c.mod("M").st;

test("jog: the motor runs forward only while SB2 is held", () => {
  const c = cab("jog"); c.mod("QF").st.on = true;
  c.press("SB2", true); run(c, 1);
  assert.ok(K1(c)); assert.equal(M(c).dir, 1); near(M(c).i, CB.K.I0, 0.05, "no-load current");
  c.press("SB2", false); run(c, 0.6);
  assert.ok(!K1(c)); assert.equal(M(c).dir, 0); assert.ok(c.flags.jog);
});

test("self-holding: it keeps running after release; SB1 stops it", () => {
  const c = cab("hold"); c.mod("QF").st.on = true;
  push(c, "SB2");
  assert.ok(K1(c) && M(c).dir === 1); assert.ok(c.flags.hold);
  push(c, "SB1", 0.3, 0.3);
  assert.ok(!K1(c)); assert.ok(c.flags.stopped);
});

test("no interlock: forward running, press reverse — both contactors close, a phase-to-phase short blows two FU1 fuses", () => {
  const c = cab("nolock"); c.mod("QF").st.on = true;
  push(c, "SB2"); assert.ok(K1(c));
  push(c, "SB3", 0.3, 0.3);
  assert.ok(c.flags.short); assert.equal(c.mod("FU1").st.ok.filter((x) => !x).length, 2, JSON.stringify(c.mod("FU1").st));
  assert.ok(c.B.events.some((e) => e.kind === "fuse" && /互锁/.test(e.text)));
  assert.equal(M(c).dir, 0);
  assert.equal(c.replaceFuses(), false);                      // not with QF on
  c.mod("QF").st.on = false; assert.equal(c.replaceFuses(), true);
});

test("contactor interlock: while KM1 holds, pressing SB3 does nothing — stop first, then reverse", () => {
  const c = cab("lock"); c.mod("QF").st.on = true;
  push(c, "SB2");
  push(c, "SB3", 0.3, 0.3);
  assert.ok(K1(c) && !K2(c)); assert.ok(c.flags.ilock); assert.ok(!c.flags.short);
  push(c, "SB1", 0.3, 0.3); push(c, "SB3");
  assert.ok(K2(c)); assert.equal(M(c).dir, -1); assert.ok(c.flags.rev);
});

test("button + contactor interlock: SB3 during forward goes straight to reverse", () => {
  const c = cab("double"); c.mod("QF").st.on = true;
  push(c, "SB2"); run(c, 1);
  push(c, "SB3", 0.3, 1);
  assert.ok(!K1(c) && K2(c)); assert.equal(M(c).dir, -1); assert.ok(c.flags.direct); assert.ok(!c.flags.short);
});

test("main circuit without the phase swap: KM2 turns the motor the same way as KM1", () => {
  const c = cab("lock", { noSwap: true }); c.mod("QF").st.on = true;
  push(c, "SB3"); assert.ok(K2(c)); assert.equal(M(c).dir, 1);
});

test("limit switches: the table reverses at each end by itself; the travel time is 380 mm at 40 mm/s plus the start", () => {
  const c = cab("auto"); c.mod("QF").st.on = true;
  push(c, "SB2");
  run(c, 30);
  assert.ok((c.flags.autoRev || 0) >= 2, JSON.stringify(c.flags));
  const tr = M(c).travel; assert.ok(tr, "travel time");
  near(tr, 380 / CB.K.SPEED, 1.2, "travel");
  assert.ok(!c.flags.short && !c.mod("FR").st.trip);
});

test("stall: a jammed table draws locked-rotor current and the thermal relay trips in a few seconds", () => {
  const c = cab("hold"); c.mod("QF").st.on = true;
  push(c, "SB2"); run(c, 1);
  M(c).jam = true; run(c, 0.5);
  near(M(c).i, CB.K.ILR, 0.1, "locked-rotor current");
  run(c, 10);
  const fr = c.mod("FR").st;
  assert.ok(fr.trip, "FR tripped"); assert.ok(fr.tripT > 3 && fr.tripT < 8, String(fr.tripT));
  assert.ok(!K1(c)); assert.equal(M(c).i, 0);
  assert.ok(c.B.events.some((e) => e.kind === "fr"));
});

test("a table without limit switches runs into the end stop: stall, FR trips", () => {
  const c = cab("hold"); c.mod("QF").st.on = true;
  push(c, "SB2"); run(c, 20);
  assert.equal(M(c).x, CB.K.XMAX); assert.ok(c.mod("FR").st.trip);
});

test("multimeter: dead, a coil reads 480 Ω and the control loop with SB2 held reads the coil; live it refuses", () => {
  const c = cab("lock");
  c.dmm = { r: "KM1.A1", b: "KM1.A2" }; near(c.read().r.v, CB.K.COIL_R, 0.5);
  c.dmm = { r: "FU2.2", b: "SUP.N" }; assert.equal(c.read().r.v, Infinity, "open loop: OL");
  c.press("SB2", true); near(c.read().r.v, CB.K.COIL_R, 0.5, "loop closed through SB2"); c.press("SB2", false);
  c.dmm = { r: "M.U", b: "M.V" }; near(c.read().r.v, 2 * CB.K.WIND_R, 0.1);
  c.mod("QF").st.on = true; c.dmm = { r: "FU2.2", b: "SUP.N" }; assert.ok(c.read().r.live);
});

test("a coil across two phases (380 V) burns in about 3 s", () => {
  const c = cab("hold", { coil380: true }); c.mod("QF").st.on = true;
  c.press("SB2", true); run(c, 4); c.press("SB2", false);
  assert.ok(c.mod("KM1").st.burnt); assert.ok(c.B.events.some((e) => e.kind === "burn"));
});

test("the interlock step still counts after an earlier no-interlock short (the usual order of the lab)", () => {
  const c = cab("lock"); c.flags.short = true; c.mod("QF").st.on = true;   // red before the fix: the old short flag hid it
  push(c, "SB2"); push(c, "SB3", 0.3, 0.3);
  assert.ok(c.flags.ilock);
});
