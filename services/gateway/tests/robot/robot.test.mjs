// Tests of the robot controller behind the WQ-TP pendant (labkit/robot.js): node --test services/gateway/tests/robot/
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const R = require("../../app/production/labkit/robot.js");
const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const run = (r, s, dt = 0.01) => { for (let t = 0; t < s; t += dt) r.tick(dt); };
const TOOL = [50, 0, 100];          // calib.TOOL (mm)
function ready(mode = "T1") { const r = new R.Robot({ tool: TOOL }); r.servoOn(); r.setMode(mode); if (mode !== "AUTO") r.setEnable(true); r.speed = 100; return r; }

test("forward kinematics = the factory calibration model (sim/calib.py fk, nominal)", () => {
  let c = R.tcpOf([20, -110, 100, -80, -90, 30], TOOL, null);
  near(c.x, -248.83688, 1e-4); near(c.y, -172.19030, 1e-4); near(c.z, 398.39039, 1e-4);
  c = R.tcpOf(R.HOME, TOOL, null);
  near(c.x, -460, 1e-6); near(c.y, -70, 1e-6); near(c.z, 360, 1e-6);
});

test("inverse kinematics returns to the pose from a nearby seed", () => {
  const q = [15, -100, 95, -85, -80, 20];
  const c = R.tcpOf(q, TOOL, null);
  const s = R.ik(c, [10, -95, 90, -80, -85, 10], TOOL, null);
  assert.ok(s.ok);
  const c2 = R.tcpOf(s.q, TOOL, null);
  near(c2.x, c.x, 0.01); near(c2.y, c.y, 0.01); near(c2.z, c.z, 0.01); near(c2.rz, c.rz, 0.01);
});

test("manual jog needs servo and the enable switch; T1 limits speed; releasing enable stops", () => {
  const r = new R.Robot({ tool: TOOL });
  r.jogKey(0, 1, true); assert.equal(r.jog, null);           // no servo
  r.servoOn(); r.jogKey(0, 1, true); assert.equal(r.jog, null);   // no enable
  r.setEnable(true); r.speed = 100; r.jogKey(0, 1, true); run(r, 1);
  near(r.q[0], 180 * 0.2 * 0.25, 0.2);                         // T1: quarter speed
  r.setEnable(false); const q0 = r.q[0]; run(r, 0.5); near(r.q[0], q0);
});

test("base-frame jog moves the TCP straight along X and keeps orientation", () => {
  const r = ready("T2");
  const c0 = r.tcp();
  r.frame = "BASE"; r.step = 10; r.jogKey(0, 1, true); run(r, 2);
  const c1 = r.tcp();
  near(c1.x - c0.x, 10, 0.02); near(c1.y, c0.y, 0.02); near(c1.z, c0.z, 0.02); near(c1.rz, c0.rz, 0.05);
});

test("program: MOVJ, MOVL with offset, SET, WAIT with timeout alarm, labels and loop cycles", () => {
  const r = ready("AUTO");
  r.q = [0, -90, 90, -90, -90, 0]; r.teach("1");
  r.q = [30, -100, 100, -90, -90, 0]; r.teach("2");
  r.q = [0, -90, 90, -90, -90, 0];
  r.programs.MAIN = "LABEL L1\nMOVJ P2 V100\nMOVL P2 V200 +X0 Y0 Z50\nSET DO1=ON\nWAIT DI2=ON T1\nMOVJ P1 V100\nGOTO L1";
  r.start(); run(r, 3);
  assert.equal(r.do[1], true);
  near(r.tcp().z, R.tcpOf([30, -100, 100, -90, -90, 0], TOOL, null).z + 50, 0.05);
  run(r, 2);
  assert.equal(r.alarms[0].code, "E030");
  r.reset(); r.setDI(2, true); r.start(); run(r, 6);
  assert.ok(r.run.cycles.length >= 1);
});

test("AUTO: opening the door is a protective stop; reset needs the door closed", () => {
  const r = ready("AUTO");
  r.q = [0, -90, 90, -90, -90, 0]; r.teach("1"); r.q = [60, -90, 90, -90, -90, 0]; r.teach("2");
  r.programs.MAIN = "MOVJ P1 V20\nMOVJ P2 V20";
  r.start(); run(r, 0.5);
  r.setSafety("door", false);
  assert.equal(r.alarms[0].code, "E002");
  const q = r.q.slice(); run(r, 1); assert.deepEqual(r.q, q);
  r.reset(); assert.ok(r.alarm, "still open");
  r.setSafety("door", true); r.reset(); assert.equal(r.alarm, false);
  r.start(); run(r, 10); assert.equal(r.run, null);
});

test("emergency stop cuts the servo; joint limit and collision raise alarms", () => {
  const r = ready("T2");
  r.setEstop(true); assert.equal(r.servo, false); assert.equal(r.alarms[0].code, "E001");
  r.setEstop(false); r.reset(); r.servoOn(); r.setEnable(true);
  r.q = [174, -90, 90, -90, -90, 0]; r.jogKey(0, 1, true); run(r, 1);
  assert.equal(r.alarms[0].code, "E020");
  r.reset(); r.hooks.collide = q => q[1] > -80 ? "夹爪碰到卡盘" : null;
  r.q = [0, -85, 90, -90, -90, 0]; r.jogKey(1, 1, true); run(r, 1);
  assert.equal(r.alarms[0].code, "E040"); assert.equal(r.servo, false);
});

test("program errors name the line", () => {
  const r = ready("AUTO");
  r.programs.MAIN = "MOVJ P1\nFLY P2";
  r.start(); assert.equal(r.alarms[0].code, "E031"); assert.match(r.alarms[0].text, /第 2 行/);
});

test("the unit's true deviations move the real tool away from where the controller thinks", () => {
  const dev = new Array(24).fill(0); dev[4] = 0.001; dev[6] = 0.3;   // J2 zero 0.057°, J2 link +0.3 mm
  const r = new R.Robot({ tool: TOOL, truth: dev });
  const a = r.tcp(), b = r.tcpTrue();
  const e = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  assert.ok(e > 0.3 && e < 2, `${e}`);
});

test("controller deviations are kept in rad and mm: the factory's SI deviations ×1000 on Δd, Δa give the factory's tool point", () => {
  // calib.truth("CR5-2612-0007") (rad, m) and calib.fk at q = (20, −110, 100, −80, −90, 30)° → mm
  const pSI = [0.00013676879896962812, 0.0004360918880352385, 0.00042398838722912467, -0.001092094340469016, 0.00020442750322350608, -0.000462856564779782, -0.00017829635240125105, 0.0003266668199551369, 4.214739968100194e-05, -0.00017342178487710598, -5.505321586450853e-05, -0.0015225057446693426, 0.00011576827314826935, 0.00021104604571603607, 0.0005560228860171702, 0.0010369754735450128, 0.0002089822254284728, -0.00014940815968955874, 0.0003379173232319688, -0.00021268389195052518, 0.00047041580888714315, -5.373931625624422e-05, -1.5519351707198e-06, 0.00029698959224271174];
  const dev = pSI.map((v, i) => (i % 4 === 1 || i % 4 === 2 ? v * 1000 : v));
  const c = R.tcpOf([20, -110, 100, -80, -90, 30], TOOL, dev);
  near(c.x, -248.52149491661953, 1e-6); near(c.y, -171.17523479172348, 1e-6); near(c.z, 398.6174519652862, 1e-6);
});

test("a move cut off by a protective stop is driven to its target on resume, not skipped (第 212 轮 R16-2)", () => {
  const r = ready("AUTO");
  r.q = [0, -90, 90, -90, -90, 0]; r.teach("1"); r.q = [60, -90, 90, -90, -90, 0]; r.teach("2"); r.q = [30, -90, 90, -90, -90, 0];
  r.programs.MAIN = "MOVJ P1 V20\nSET DO2=ON\nMOVJ P2 V20";
  let atSet = null; r.hooks.io = (i, v, rb) => { if (i === 2 && v) atSet = rb.q.slice(); };
  r.start(); run(r, 0.3);
  r.setSafety("door", false); assert.equal(r.alarms[0].code, "E002");
  r.setSafety("door", true); r.reset(); r.start(); run(r, 10);
  assert.ok(atSet, "the program went on");
  near(atSet[0], 0, 1e-6);           // the gripper (DO2) acted only once the robot had really reached P1
});
