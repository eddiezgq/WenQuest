// Tests of the example CNC controller (labkit/cnc.js): run with  node --test services/gateway/tests/cnc/
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const N = require("../../app/production/labkit/cnc.js");

const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const run = (c, s, dt = 0.02) => { for (let t = 0; t < s; t += dt) c.tick(dt); };
const type = (c, str) => { for (const ch of str) c.key(ch); };
function ready() {
  const c = new N.Controller();
  c.mcp("PWR_ON");
  c.mcp("REF");
  for (const a of ["Z", "X", "Y", "A", "C"]) { c.mcp("J+" + a, true); run(c, 30); }
  c.path = [];
  return c;
}

test("power-on: not referenced, memory start refused with PS0224; reference return zeroes machine coordinates", () => {
  const c = new N.Controller();
  c.mcp("PWR_ON");
  c.addProgram("O1;G0 X0;M30;");
  c.mcp("MEM"); c.mcp("START");
  assert.equal(c.alarms[0].code, "PS0224");
  c.key("RESET"); assert.equal(c.alarm, false);
  c.mcp("REF");
  for (const a of ["Z", "X", "Y"]) { c.mcp("J+" + a, true); run(c, 30); }
  for (const a of ["X", "Y", "Z"]) { near(c.m[a], 0); assert.ok(c.refed[a]); }
});

test("emergency stop: everything stops, SV0401 until released and RESET", () => {
  const c = ready();
  c.mcp("JOG"); c.mcp("J-X", true); run(c, 0.5);
  c.mcp("ESTOP", true);
  const x = c.m.X; run(c, 1); near(c.m.X, x);
  assert.ok(c.alarms.some(a => a.code === "SV0401"));
  c.key("RESET"); assert.ok(c.alarm, "reset does nothing while the button is pressed");
  c.mcp("ESTOP", false); c.key("RESET"); assert.equal(c.alarm, false);
});

test("jog at 100 % moves 2000 mm/min; soft limit stops the axis with OT0501", () => {
  const c = ready();
  c.mcp("JOG"); c.mcp("J-X", true); run(c, 3); c.mcp("J-X", false);
  near(c.m.X, -100, 0.1);
  c.mcp("J-X", true); run(c, 30);
  assert.equal(c.alarms[0].code, "OT0501");
  near(c.m.X, -600);
});

test("handwheel ×100 moves 0.1 mm per detent; ×1 0.001 mm", () => {
  const c = ready();
  c.mcp("HND"); c.set("hAxis", "Z"); c.set("hMul", 100); c.handle(-50); run(c, 3);
  near(c.m.Z, -5);
  c.set("hMul", 1); c.handle(7); run(c, 1);
  near(c.m.Z, -4.993);
});

test("work offset measurement: G54 = machine − typed value (Z minus active tool length)", () => {
  const c = ready();
  c.mcp("JOG"); c.mcp("J-X", true); run(c, 9); c.mcp("J-X", false);     // X ≈ −300
  c.key("OFS"); c.key("SOFT3");               // 坐标系
  c.screen.cur = 5;                           // G54 X  (rows: EXT XYZAC, G54 XYZAC)
  type(c, "X0"); c.key("SOFT4");              // 测量
  near(c.wo.G54.X, c.m.X);
  c.screen.cur = 6; type(c, "Y12.5"); c.key("SOFT4");
  near(c.wo.G54.Y, c.m.Y - 12.5);
  c.screen.cur = 7; type(c, "-123.4"); c.key("INPUT");
  near(c.wo.G54.Z, -123.4);
  type(c, "1"); c.key("SOFT5");               // +输入
  near(c.wo.G54.Z, -122.4);
});

test("tool length measurement and G43: absolute Z is the tool tip", () => {
  const c = ready();
  c.wo.G54.Z = -300;
  c.mcp("HND"); c.set("hAxis", "Z"); c.set("hMul", 100); c.handle(-1000); run(c, 10);   // Z = −100
  c.key("OFS"); c.key("SOFT1"); c.screen.cur = 1; c.screen.col = 0;
  type(c, "Z0"); c.key("SOFT4");
  near(c.to[1].H, 200);                       // −100 − (−300) − 0
  c.mcp("MDI"); c.key("PROG");
  type(c, "G90G54G43H1Z50."); c.key("INSERT");
  c.mcp("START"); run(c, 5);
  near(c.abs.Z, 50); near(c.m.Z, 50 - 300 + 200);
});

test("MDI with M03 then a feed move; feed move without spindle raises EX1001; without F raises PS0011", () => {
  const c = ready();
  c.mcp("MDI"); c.key("PROG");
  type(c, "G91G01X-10."); c.key("INSERT"); c.mcp("START"); run(c, 1);
  assert.equal(c.alarms[0].code, "PS0011");
  c.key("RESET"); c.key("PROG");            // the alarm switched the screen to MESSAGE
  type(c, "G91G01X-10.F600"); c.key("INSERT"); c.mcp("START"); run(c, 1);
  assert.equal(c.alarms[0].code, "EX1001");
  c.key("RESET"); c.key("PROG");
  type(c, "M03S1000;G91G01X-10.F600"); c.key("INSERT"); c.mcp("START"); run(c, 0.5);
  near(c.spindle.rpm, 1000, 1);
  run(c, 2);
  near(c.m.X, -10);
});

test("feed time follows F and the override; 50 % takes twice as long", () => {
  const c = ready();
  c.addProgram("O100;G90G54G00X0Y0;M03S2000;G01X-60.F1200;M30;");
  c.mcp("MEM"); c.mcp("START");
  run(c, 0.2);                                // rapid to X0 (machine 0 → already there)
  const t0 = c.cycleTime;
  c.set("feedOv", 50);
  while (c.exec) c.tick(0.01);
  assert.ok(c.cycleTime - t0 > 5.4 && c.cycleTime - t0 < 5.8, `${c.cycleTime - t0}`);   // 55.6 mm left at 600 mm/min
  assert.equal(c.parts, 1);
});

test("single block stops after each block; cycle start goes on", () => {
  const c = ready();
  c.addProgram("O200;G91G00X-10.;X-10.;X-10.;M30;");
  c.mcp("MEM"); c.mcp("SBK"); c.mcp("START"); run(c, 2);
  near(c.m.X, -10); assert.equal(c.status, "STOP");
  c.mcp("START"); run(c, 2); near(c.m.X, -20);
  c.mcp("SBK"); c.mcp("START"); run(c, 3); near(c.m.X, -30);
  assert.equal(c.exec, null);
});

test("block skip, optional stop, M00", () => {
  const c = ready();
  c.addProgram("O300;G91G00X-10.;/X-10.;M01;X-10.;M00;X-10.;M30;");
  c.mcp("MEM"); c.mcp("BDT"); c.mcp("START"); run(c, 3);
  near(c.m.X, -20); assert.equal(c.status, "STOP");       // skipped one, M01 ignored, stopped at M00
  c.mcp("START"); run(c, 3); near(c.m.X, -30); assert.equal(c.exec, null);
  c.mcp("OPS"); c.mcp("START"); run(c, 3);
  near(c.m.X, -40); assert.equal(c.status, "STOP");       // block skip still on; optional stop now stops
});

test("arc G02 with R and with I J ends on the commanded point; bad radius → PS0033", () => {
  const c = ready();
  c.addProgram("O400;G90G54G00X0Y0;M03S1000;G02X-20.Y0R10.F2000;G03X0Y0I10.J0;M30;");
  c.wo.G54.X = -300; c.wo.G54.Y = -200;
  c.mcp("MEM"); c.mcp("START"); run(c, 20);
  near(c.abs.X, 0); near(c.abs.Y, 0);
  const ys = c.path.filter(p => p.cut).map(p => p.Y);
  near(Math.min(...ys), -10, 0.3);            // centre (−10,0): G02 from (0,0) to (−20,0) clockwise goes under, through Y −10
  c.addProgram("O401;G00X0Y0;M03S1000;G02X-30.Y0R10.F2000;M30;");
  type(c, "O401"); c.key("PROG"); c.key("SOFT4"); c.mcp("START"); run(c, 2);
  assert.equal(c.alarms[0].code, "PS0033");
});

test("G83 peck drilling reaches Z and returns to the initial level (G98)", () => {
  const c = ready();
  c.wo.G54.Z = -300;
  c.addProgram("O500;G90G54G00X0Y0Z50.;M03S1500;G98G83X0Y0Z-20.R2.Q5.F300;G80;M30;");
  c.mcp("MEM"); c.mcp("START"); run(c, 60);
  const zs = c.path.map(p => p.Z);
  near(Math.min(...zs), -20, 0.25); near(c.abs.Z, 50);
});

test("program editing: new program, insert, alter, delete words; EOB splits blocks", () => {
  const c = ready();
  c.mcp("EDIT"); c.key("PROG");
  type(c, "O1234"); c.key("INSERT");
  type(c, "G00X10.Y20."); c.key("EOB"); type(c, "M30"); c.key("INSERT");
  assert.deepEqual(c.programs[1234].blocks, [["G00", "X10.", "Y20."], ["M30"]]);
  c.key("UP"); c.key("RIGHT");               // cursor on X10.
  type(c, "X15."); c.key("ALTER");
  c.key("RIGHT"); c.key("DELETE");           // delete Y20.
  assert.deepEqual(c.programs[1234].blocks, [["G00", "X15."], ["M30"]]);
  type(c, "O1234"); c.key("INSERT");
  assert.equal(c.alarms[0].code, "PS0073");
});

test("machine lock: absolute position runs, machine position stays", () => {
  const c = ready();
  c.addProgram("O600;G91G00X-50.;M30;");
  c.mcp("MEM"); c.mcp("MLK"); c.mcp("START"); run(c, 2);
  near(c.m.X, 0); near(c.abs.X - c.woSum("X"), -50);
});

test("door open blocks memory start (EX1000); tool change needs T (PS1101) and swaps the tool", () => {
  const c = ready();
  c.addProgram("O700;M06;M30;");
  c.mcp("DOOR"); c.mcp("MEM"); c.mcp("START");
  assert.equal(c.alarms[0].code, "EX1000");
  c.mcp("DOOR"); c.key("RESET"); c.mcp("START"); run(c, 1);
  assert.equal(c.alarms[0].code, "PS1101");
  c.key("RESET");
  c.addProgram("O701;T3M06;M30;"); type(c, "O701"); c.key("PROG"); c.key("SOFT4"); c.mcp("START"); run(c, 8);
  assert.equal(c.tool, 3);
});

test("cam entries map the operator's G54 and tool length into the CAM frame", () => {
  const c = ready();
  c.wo.G54.X = -300; c.wo.G54.Y = -250; c.wo.G54.Z = -450; c.to[1].H = 120; c.tool = 1;
  const e = c.camEntries();
  assert.deepEqual(e.g54_mm, [0, 0, 100]);
  assert.deepEqual(e.tool_len_mm, { 1: 120 });
});

test("parser rejects bad words with the right alarm", () => {
  assert.throws(() => N.tokenizeBlock("G01 X"), e => e.code === "PS0005");
  assert.throws(() => N.tokenizeBlock("G01 W10"), e => e.code === "PS0009");
  assert.throws(() => N.tokenizeBlock("X123456789"), e => e.code === "PS0003");
  assert.deepEqual(N.parseProgram("%\nO0012(TEST)\nG90 G54;\nM30\n%").blocks, [["G90", "G54"], ["M30"]]);
});

// ---- whole-machine simulation playback (the host's camHook stands in for cam_api here)
const GCODE = "%\nO7101 (CONE)\nG21 G17 G90\nT1 M06\nG54 S6000 M03\nG43.4 H01\nG00 X100. Z10.\nG01 X80. F600.\nX70.\nM30\n%";
function fakeRun(crashLine) {
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const fr = (t, line, X, rapid = false) => ({ t, line, rapid, q: { X, Y: 0, Z: -100, A: -15, C: 90 }, work: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 100, 0, 0, 0, 1], tool: [1, 0, 0, X, 0, 1, 0, 0, 0, 0, 1, -100, 0, 0, 0, 1] });
  void I;
  return { status: crashLine ? "error" : "ok", checks: crashLine ? [{ level: "error", text: "刀杆碰到夹具“夹具底板”", line: crashLine }] : [{ level: "unknown", text: "x", line: null }],
    frames: [fr(0, 7, 100, true), fr(1, 7, 100, true), fr(2, 8, 80), fr(3, 9, 70), fr(4, 9, 70)], machine: { tip0: [0, 0, 280] } };
}
async function camReady(crashLine) {
  const c = ready();
  c.to[1].H = 120; c.tool = 1;
  c.camHook = (job, req) => { c.lastReq = { job, req }; return fakeRun(crashLine); };
  c.addProgram(GCODE, { cam: { job: "cone5x" } });
  c.mcp("MEM");
  return c;
}

test("CAM program: start asks the simulation with the operator's offsets, plays the frames to the end", async () => {
  const c = await camReady(null);
  c.mcp("START"); await new Promise(r => setTimeout(r, 0));
  assert.equal(c.lastReq.job.job, "cone5x");
  assert.deepEqual(c.lastReq.req.tool_len_mm, { 1: 120 });
  const t0 = c.exec.play.res.frames[c.exec.play.lead].t;   // lead-in from where the machine is to the first move
  assert.ok(t0 > 1 && t0 < 2, `lead-in ${t0}`);
  run(c, t0 + 2.5);                                 // frames: t 2 → X80, t 3 → X70; at 2.5 halfway
  near(c.m.X, 75 - 300, 0.5);                       // machine = q − reference
  near(c.abs.X, 75, 0.5);                           // program point from work⁻¹·tool·tip0
  near(c.abs.Z, 180 - 100, 0.5);
  near(c.spindle.rpm, 6000, 1);                     // the program's S6000 M03 turns the spindle during playback
  run(c, 3);
  assert.equal(c.exec, null); assert.equal(c.parts, 1);
});

test("CAM program: a crash in the simulation stops the machine at that line with EX2000", async () => {
  const c = await camReady(9);
  c.mcp("START"); await new Promise(r => setTimeout(r, 0));
  run(c, 5);
  assert.equal(c.alarms[0].code, "EX2000");
  assert.match(c.alarms[0].text, /夹具底板/);
  near(c.m.X, 70 - 300, 3);
  assert.equal(c.programs[7101].blocks[c.cur.block].join(" "), "X70.");
});

test("CAM program: single block stops at each new line; feed override 0 holds it", async () => {
  const c = await camReady(null);
  c.mcp("SBK"); c.mcp("START"); await new Promise(r => setTimeout(r, 0));
  const seen = [];
  for (let k = 0; k < 10; k++) {
    run(c, 6);
    assert.equal(c.status, "STOP");
    seen.push(c.programs[7101].blocks[c.cur.block].join(" "));
    if (seen[seen.length - 1] === "G01 X80. F600.") break;
    c.mcp("START");
  }
  assert.equal(seen[seen.length - 1], "G01 X80. F600.", seen.join(" | "));   // the first block (lead-in + G00) ran, then it stopped
  c.mcp("SBK"); c.set("feedOv", 0); c.mcp("START");
  const x = c.m.X; run(c, 2); near(c.m.X, x);
  c.set("feedOv", 100); run(c, 4); assert.equal(c.parts, 1);
});

test("CAM program: no tool length → EX2002, never sent to the simulation", async () => {
  const c = await camReady(null);
  c.to[1].H = 0; c.mcp("START");
  assert.equal(c.alarms[0].code, "EX2002"); assert.equal(c.lastReq, undefined);
});

test("G54 Z measurement takes off the length of the tool in the spindle (with or without G43)", () => {
  const c = ready();
  c.to[1].H = 120; c.tool = 1;
  c.mcp("HND"); c.set("hAxis", "Z"); c.set("hMul", 100); c.handle(-2800); run(c, 30);   // Z = −280
  c.key("OFS"); c.key("SOFT3"); c.screen.cur = 7;
  type(c, "Z50."); c.key("SOFT4");
  near(c.wo.G54.Z, -280 - 50 - 120);
});
