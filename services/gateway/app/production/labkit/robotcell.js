// WenQuest robot machine-tending cell (第 212 轮，虚拟实验室样板二 R16-2): two vertical CNC lathes, infeed and outfeed
// conveyors, a guard fence with an interlocked door and a light curtain, the cell PLC (WQPLC engine, plc.js) and its
// operator panel, around the WQ-CR5 with a two-finger gripper. robotlab.js hosts it for scenario.station "cell":
//
//   const ext = WQROBOTCELL.create({ robot, THREE, world, G, el, sc })
//   ext.devices [[key, label, element]], ext.checks {name: () => bool}, ext.faultsHTML, ext.bindFaults(dialog),
//   ext.step(dt) on the lab clock (after robot.tick), ext.ui() once a frame, ext.pose(link6Matrix), ext.hud(), ext.views
//
// Everything that happens comes out of this simulation: parts ride the belts, the lathes open, clamp, close, cut and
// open again on the PLC's outputs, the gripper picks only what is really between its fingers, a badly taught point drops
// the part or jams the chuck, the guard door and the light curtain cut the robot through the safety relay. Installation
// offsets, machining time and all other numbers are example values (示例值).
(function (root) {
"use strict";
const PART_H = 60, PART_R = 25, BELT_Z = -40, CHUCK_TOP = -50, CHUCK_R = 95;
const BELT_V = 150;                                       // mm/s
const MACH_S = 32;                                        // machining time per part, s (示例值)
const DOOR_S = 1.5, CLAMP_S = 0.5, GRIP_S = 0.25;
const TAKT = 22.5;                                        // required takt, s (demand)
// drawing positions (base frame, mm) and the as-installed deviations the integrator's offline points do not know (示例值)
const DRAW = { IN: [-560, -180, BELT_Z], OUT: [-560, 180, BELT_Z], L1: [-180, 620, CHUCK_TOP], L2: [-180, -620, CHUCK_TOP] };
const OFF = { IN: [0, 0, 0], OUT: [0, 0, 0], L1: [0.4, -0.3, 0], L2: [2.6, -3.1, -1.0] };
const AT = {}; for (const k in DRAW) AT[k] = DRAW[k].map((v, i) => v + OFF[k][i]);
const TOOL = [0, 0, 175];                                  // grip centre: half the part height above its bottom
const APPROACH = 150;

const IO = [
  ["B_IN", "%IX0.0", "in", "进料到位光电（进料线末端有件）"], ["B_OUT", "%IX0.1", "in", "出料位有件光电"],
  ["L1_OPEN", "%IX0.2", "in", "车床 1 门开到位"], ["L1_CLOSED", "%IX0.3", "in", "车床 1 门关到位"], ["L1_CLAMPED", "%IX0.4", "in", "车床 1 卡盘夹紧到位"],
  ["L1_DONE", "%IX0.5", "in", "车床 1 加工完成"], ["L1_PART", "%IX0.6", "in", "车床 1 卡盘上有件"],
  ["L2_OPEN", "%IX1.0", "in", "车床 2 门开到位"], ["L2_CLOSED", "%IX1.1", "in", "车床 2 门关到位"], ["L2_CLAMPED", "%IX1.2", "in", "车床 2 卡盘夹紧到位"],
  ["L2_DONE", "%IX1.3", "in", "车床 2 加工完成"], ["L2_PART", "%IX1.4", "in", "车床 2 卡盘上有件"],
  ["R_L1_OK", "%IX1.5", "in", "机器人：车床 1 换料完成（机器人 DO3）"], ["R_L2_OK", "%IX1.6", "in", "机器人：车床 2 换料完成（机器人 DO4）"],
  ["SAFE_OK", "%IX1.7", "in", "安全继电器已复位（门关、光幕通、急停没按）"], ["START_PB", "%IX2.0", "in", "启动按钮"], ["STOP_PB", "%IX2.1", "in", "停止按钮（常开，按下为 1）"],
  ["CONV_IN", "%QX0.0", "out", "进料线电机"], ["CONV_OUT", "%QX0.1", "out", "出料线电机"],
  ["L1_DOOR", "%QX0.2", "out", "车床 1 开门（1 开 0 关）"], ["L1_CLAMP", "%QX0.3", "out", "车床 1 卡盘夹紧"], ["L1_START", "%QX0.4", "out", "车床 1 循环启动（上升沿）"],
  ["L2_DOOR", "%QX0.5", "out", "车床 2 开门"], ["L2_CLAMP", "%QX0.6", "out", "车床 2 卡盘夹紧"], ["L2_START", "%QX0.7", "out", "车床 2 循环启动"],
  ["R_L1_READY", "%QX1.0", "out", "给机器人：车床 1 可换料（机器人 DI3）"], ["R_L2_READY", "%QX1.1", "out", "给机器人：车床 2 可换料（DI4）"],
  ["R_PART_IN", "%QX1.2", "out", "给机器人：进料位有毛坯（DI5）"], ["R_OUT_FREE", "%QX1.3", "out", "给机器人：出料位空（DI6）"],
  ["R_L1_HAS", "%QX1.4", "out", "给机器人：车床 1 有件（DI7）"], ["R_L2_HAS", "%QX1.5", "out", "给机器人：车床 2 有件（DI8）"],
  ["LAMP_GREEN", "%QX1.6", "out", "绿灯：生产中"], ["LAMP_RED", "%QX1.7", "out", "红灯：安全回路断开"],
].map(([name, addr, dir, c]) => ({ name, addr, dir, type: "BOOL", comment: [c, c] }));
const R_DI = { R_L1_READY: 3, R_L2_READY: 4, R_PART_IN: 5, R_OUT_FREE: 6, R_L1_HAS: 7, R_L2_HAS: 8 };

const PLC_ST = `PROGRAM Main
VAR
  run : BOOL;          (* 生产中：启动按钮置位；停止或安全回路断开复位 *)
  s1 : INT := 0;       (* 车床 1 步序 *)
  s2 : INT := 0;       (* 车床 2 步序 *)
END_VAR
(* ---------- 运行与安全 ---------- *)
IF START_PB AND SAFE_OK THEN run := TRUE; END_IF;
IF STOP_PB OR NOT SAFE_OK THEN run := FALSE; END_IF;
IF NOT run THEN s1 := 0; s2 := 0; END_IF;        (* 停下来步序回零：门开着等机器人 *)
LAMP_GREEN := run;
LAMP_RED := NOT SAFE_OK;
(* ---------- 输送线：进料线把毛坯送到末端，到位就停；出料线把放好的成品送走 ---------- *)
CONV_IN := run AND NOT B_IN;
CONV_OUT := run AND B_OUT;
R_PART_IN := B_IN;
R_OUT_FREE := NOT B_OUT;
(* ---------- 车床 1 ---------- *)
CASE s1 OF
  0: (* 门开着，等机器人换料（有成品先取走，再装毛坯，机器人给 R_L1_OK） *)
     L1_DOOR := TRUE; L1_CLAMP := FALSE; L1_START := FALSE;
     IF run AND R_L1_OK AND L1_PART THEN s1 := 1; END_IF;
  1: (* 夹紧，夹到位才关门 *)
     L1_CLAMP := TRUE;
     IF L1_CLAMPED THEN L1_DOOR := FALSE; s1 := 2; END_IF;
  2: (* 门关到位就启动 *)
     IF L1_CLOSED THEN L1_START := TRUE; s1 := 3; END_IF;
  3: (* 加工中；完成后开门、松卡盘 *)
     L1_START := FALSE;
     IF L1_DONE THEN L1_DOOR := TRUE; L1_CLAMP := FALSE; s1 := 0; END_IF;
END_CASE;
R_L1_READY := run AND (s1 = 0) AND L1_OPEN AND NOT R_L1_OK;
R_L1_HAS := L1_PART;
(* ---------- 车床 2：照车床 1 写（步序 s2，信号 L2_…、R_L2_…） ---------- *)

END_PROGRAM
`;

const SERVE = n => `; 车床 ${n}：有成品先取出放到出料线，再从进料线取毛坯装上
IF DI${6 + n}=OFF GOTO LOAD
MOVJ PL${n}A V100
MOVL PL${n} V200
SET DO1=ON
WAIT DI1=ON T2
MOVL PL${n}A V500
WAIT DI6=ON T30
MOVJ POUTA V100
MOVL POUT V200
SET DO1=OFF
DELAY 0.3
MOVL POUTA V500
LABEL LOAD
WAIT DI5=ON T30
MOVJ PINA V100
MOVL PIN V200
SET DO1=ON
WAIT DI1=ON T2
MOVL PINA V500
MOVJ PL${n}A V100
MOVL PL${n} V200
SET DO1=OFF
DELAY 0.3
MOVL PL${n}A V500
MOVJ PHOME V100            ; 先退出机床，再告诉 PLC 换料完成（PLC 一收到就夹紧、关门）
SET DO${2 + n}=ON
WAIT DI${2 + n}=OFF T5
SET DO${2 + n}=OFF
RET
`;
const MAIN = `; 上下料主程序（集成商离线编好；点位按图纸算，现场要逐点修正）
LABEL TOP
MOVJ PHOME V100
LABEL IDLE
IF DI3=ON GOTO M1
IF DI4=ON GOTO M2
GOTO IDLE
LABEL M1
CALL SERVE1
GOTO TOP
LABEL M2
CALL SERVE2
GOTO TOP
END
`;

// the functional check of the student's PLC program for lathe 2: drive its inputs as the plant would and watch the outputs
function plcSelfTest(WQPLC, src) {
  let rt;
  try { rt = new WQPLC.Runtime({ io: IO, st: src, cycle: 10 }); } catch (e) { return { ok: false, text: `编译错误：${e.message}` }; }
  const set = (o) => { for (const [k, v] of Object.entries(o)) rt.setInput(k, v); };
  const scan = (n = 3) => { for (let i = 0; i < n; i++) rt.scan(); if (rt.error) throw new Error(rt.error.message); };
  try {
    set({ SAFE_OK: true, START_PB: true, L2_OPEN: true }); scan(); set({ START_PB: false }); scan();
    if (!rt.output("L2_DOOR")) return { ok: false, text: "等换料时车床 2 的门要开着（L2_DOOR）" };
    if (!rt.output("R_L2_READY")) return { ok: false, text: "门开到位、等换料时要给机器人 R_L2_READY" };
    set({ R_L2_OK: true, L2_PART: true }); scan();
    if (!rt.output("L2_CLAMP")) return { ok: false, text: "机器人换完料（R_L2_OK）且卡盘上有件，要夹紧（L2_CLAMP）" };
    if (rt.output("R_L2_READY")) return { ok: false, text: "离开等换料这一步，R_L2_READY 要撤掉" };
    if (!rt.output("L2_DOOR")) return { ok: false, text: "没夹到位就关门了" };
    set({ R_L2_OK: false, L2_CLAMPED: true }); scan();
    if (rt.output("L2_DOOR")) return { ok: false, text: "夹紧到位后要关门（L2_DOOR := FALSE）" };
    set({ L2_OPEN: false }); scan();
    if (rt.output("L2_START")) return { ok: false, text: "门没关到位不能启动" };
    set({ L2_CLOSED: true }); scan(1);
    if (!rt.output("L2_START")) return { ok: false, text: "门关到位要启动（L2_START）" };
    scan();
    if (rt.output("L2_START")) return { ok: false, text: "L2_START 是启动脉冲，启动后要撤掉" };
    set({ L2_DONE: true }); scan();
    if (!rt.output("L2_DOOR") || rt.output("L2_CLAMP")) return { ok: false, text: "加工完成要开门、松卡盘" };
    set({ L2_DONE: false, L2_CLOSED: false, L2_OPEN: true }); scan();
    if (!rt.output("R_L2_READY")) return { ok: false, text: "门开到位后又要给机器人 R_L2_READY" };
    if (!rt.output("R_L2_HAS")) return { ok: false, text: "卡盘上有件要告诉机器人（R_L2_HAS := L2_PART）" };
    set({ SAFE_OK: false }); scan();
    if (rt.output("CONV_IN") || rt.output("R_L2_READY")) return { ok: false, text: "安全回路断开后要停下来" };
  } catch (e) { return { ok: false, text: `运行错误：${e.message}` }; }
  return { ok: true, text: "车床 2 的逻辑通过检查" };
}

// the integrator's offline points (computed from the drawing, so they miss the as-installed offsets), programs and I/O names
function prepare(robot) {
  const R = root.WQROBOT;
  robot.tool = TOOL.slice();
  robot.inputNames = { 1: "夹爪夹到工件", 3: "车床 1 可换料", 4: "车床 2 可换料", 5: "进料位有毛坯", 6: "出料位空", 7: "车床 1 有件", 8: "车床 2 有件" };
  robot.outputNames = { 1: "夹爪夹紧", 3: "车床 1 换料完成", 4: "车床 2 换料完成" };
  // the integrator's offline points (from the drawing) and programs
  const P = (k, dz = 0) => { const p = DRAW[k]; return { x: p[0], y: p[1], z: p[2] + PART_H / 2 + dz, rx: 180, ry: 0, rz: 0 }; };
  let seed = R.HOME.slice();
  for (const [name, k, dz] of [["INA", "IN", APPROACH], ["IN", "IN", 0], ["OUTA", "OUT", APPROACH], ["OUT", "OUT", 0], ["L1A", "L1", APPROACH], ["L1", "L1", 0], ["L2A", "L2", APPROACH], ["L2", "L2", 0]]) {
    const r = R.ik(P(k, dz), name.endsWith("A") ? R.HOME : seed, TOOL, null, { iters: 100 });
    if (r.ok) { robot.points[name] = { q: r.q.map(v => +v.toFixed(3)), note: "离线点位（按图纸）" }; seed = r.q; }
  }
  robot.points.HOME = { q: R.HOME.slice(), note: "原点" };
  robot.programs = { MAIN, SERVE1: SERVE(1), SERVE2: SERVE(2) };
  robot.prog = "MAIN";
}

function create(ctx) {
  const { robot, THREE, world, G, el, sc } = ctx;
  const R = root.WQROBOT, WQPLC = root.WQPLC;
  const D2R = Math.PI / 180;

  // ---------------- cell state
  const C = {
    parts: [], nextId: 1, spawnT: 0,
    lathe: { L1: { door: 1, clamp: 0, part: null, mach: 0, alarm: "", spin: 0, lastStart: false }, L2: { door: 1, clamp: 0, part: null, mach: 0, alarm: "", spin: 0, lastStart: false } },
    fence: 0, fenceCmd: 0, curtain: false, estop: false, safeOk: false,
    grip: { pos: 0, cmd: false, holding: null, off: null, from: null, empty: false },
    faults: { bin: false, drift: false, door: false }, fixed: [], events: [], log: [],
    finished: [], placed: [], loads: [], alarms: [], startPb: 0, stopPb: 0,
  };
  const now = () => robot.time;
  const log = (t, bad) => { C.log.unshift({ t: now(), text: t, bad: !!bad }); C.log.length = Math.min(C.log.length, 40); };
  const newPart = (where, x, y, z, kind = "blank") => { const p = { id: C.nextId++, kind, where, x, y, z }; C.parts.push(p); return p; };
  for (let i = 0; i < 4; i++) newPart("in", AT.IN[0] - i * 160, AT.IN[1], AT.IN[2]);

  // ---------------- PLC
  const PL = { src: PLC_ST, rt: null, run: false, err: "", acc: 0, test: null, downloaded: "" };
  function download() {
    try { PL.rt = new WQPLC.Runtime({ io: IO, st: PL.src, cycle: 10 }); PL.err = ""; PL.downloaded = PL.src; PL.test = plcSelfTest(WQPLC, PL.src); return true; }
    catch (e) { PL.err = String(e.message); PL.rt = null; PL.run = false; return false; }
  }
  download(); PL.run = true;

  // ---------------- 3D: parts, gripper fingers, doors, belts, chucks
  const alu = new THREE.MeshPhysicalMaterial({ color: 0xc9ccd0, metalness: 1.0, roughness: 0.38 });
  const aluBright = new THREE.MeshPhysicalMaterial({ color: 0xe2e4e7, metalness: 1.0, roughness: 0.16, clearcoat: 0.2 });
  const blankGeo = new THREE.CylinderGeometry(PART_R, PART_R, PART_H, 40); blankGeo.rotateX(Math.PI / 2); blankGeo.scale(0.001, 0.001, 0.001);
  const prof = [[0, 0], [25, 0], [25, 26], [24, 27], [18, 27], [18, 58], [17, 60], [0, 60]].map(([r, z]) => new THREE.Vector2(r, z - 30));
  const doneGeo = new THREE.LatheGeometry(prof, 48); doneGeo.rotateX(Math.PI / 2); doneGeo.scale(0.001, 0.001, 0.001);
  const meshes = new Map();
  function partMesh(p) {
    let m = meshes.get(p.id);
    if (!m || m.userData.kind !== p.kind) {
      if (m) world.remove(m);
      m = new THREE.Mesh(p.kind === "done" ? doneGeo : blankGeo, p.kind === "done" ? aluBright : alu); m.castShadow = m.receiveShadow = true;
      m.userData.kind = p.kind; meshes.set(p.id, m); world.add(m);
    }
    return m;
  }
  const grp = k => G[k] || new THREE.Group();
  for (const k of ["grip", "fing_a", "fing_b"]) grp(k).matrixAutoUpdate = false;
  const fA = new THREE.Matrix4(), fB = new THREE.Matrix4();
  function pose(M6) {
    G.grip.matrix.copy(M6);
    const w = 15 * C.grip.pos;                            // fingers travel 15 mm each (inner faces ±40 → ±25)
    G.fing_a.matrix.copy(M6).multiply(fA.makeTranslation(0, -w / 1000, 0));
    G.fing_b.matrix.copy(M6).multiply(fB.makeTranslation(0, w / 1000, 0));
  }

  // ---------------- simulation helpers
  const tcp = () => robot.tcp();
  const holdingPos = () => { const c = tcp(), o = C.grip.off || [0, 0, 0]; return [c.x + o[0], c.y + o[1], c.z - PART_H / 2 + o[2]]; };   // part bottom
  const plcIn = {};
  const out = n => (PL.rt && PL.run && !PL.rt.error ? !!PL.rt.output(n) : false);
  function chuckOf(n) { return AT[n]; }
  function nearChuck(n, x, y) { const c = chuckOf(n); return Math.hypot(x - c[0], y - c[1]); }
  function insideLathe(n, c) { const s = n === "L1" ? 1 : -1; return c.y * s > 400 && c.x > -450 && c.x < 90 && c.z < 420; }

  robot.hooks.collide = (q) => {
    const c = robot.tcp(q), tip = c.z - PART_H / 2;      // finger tips = part bottom when gripping at half height
    const held = C.grip.holding;
    for (const n of ["L1", "L2"]) {
      const L = C.lathe[n];
      if (insideLathe(n, c) && L.door < 0.98) return `撞上车床 ${n.slice(1)} 的防护门（门没开到位）`;
      const d = nearChuck(n, c.x, c.y), top = chuckOf(n)[2];
      if (d < CHUCK_R + 20 && insideLathe(n, c)) {
        if (held && tip < top - 0.5) return `工件压进车床 ${n.slice(1)} 的卡盘（低了 ${(top - tip).toFixed(1)} mm）`;
        if (!held && tip < top - 0.5) return `夹爪撞到车床 ${n.slice(1)} 的卡盘`;
        if (!held && L.part && L.part !== held) {
          const dp = Math.hypot(c.x - L.part.x, c.y - L.part.y);
          if (dp > 8 && dp < PART_R + 30 && tip < top + PART_H - 1) return `夹爪压到车床 ${n.slice(1)} 卡盘上的工件（偏了 ${dp.toFixed(1)} mm）`;
        }
      }
    }
    for (const k of ["IN", "OUT"]) {
      const s = AT[k];
      if (c.x > -1700 && c.x < -480 && Math.abs(c.y - s[1]) < 95 && tip < BELT_Z - 0.5) return `${held ? "工件" : "夹爪"}压到${k === "IN" ? "进料" : "出料"}输送线`;
    }
    if (held && held.from && held.from.clampedAt && robot.motion) {
      const L = C.lathe[held.from.lathe];
      if (L.clamp > 0.5) { const d = Math.hypot(c.x - held.from.x, c.y - held.from.y, c.z - held.from.z); if (d > 1) return "卡盘没松开，工件被拽住"; }
    }
    return null;
  };

  function gripStep(dt) {
    const g = C.grip, cmd = !!robot.do[1];
    if (cmd !== g.cmd) {
      g.cmd = cmd;
      const c = tcp();
      if (cmd) {                                          // closing: is a part really between the fingers?
        g.empty = false;
        const cand = C.parts.filter(p => p.where !== "grip" && p.where !== "floor" && p.where !== "gone").map(p => ({ p, dx: c.x - p.x, dy: c.y - p.y, dz: (c.z - PART_H / 2) - p.z }))
          .filter(o => Math.hypot(o.dx, o.dy) <= 2.5 && Math.abs(o.dz) <= 3).sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0];
        if (cand) {
          const p = cand.p, lathe = p.where === "L1" || p.where === "L2" ? p.where : null;
          g.pending = { p, off: [p.x - c.x, p.y - c.y, p.z - (c.z - PART_H / 2)], from: { lathe, x: c.x, y: c.y, z: c.z, clampedAt: lathe && C.lathe[lathe].clamp > 0.5 } };
        } else { g.pending = null; g.empty = true; }
      } else if (g.holding) release();
      else g.pending = null;
    }
    g.pos += (cmd ? 1 : -1) * dt / GRIP_S; g.pos = Math.max(0, Math.min(1, g.pos));
    if (cmd && g.pos >= 1 && g.pending && !g.holding) {
      const { p, off, from } = g.pending; g.pending = null;
      if (p.where === "L1" || p.where === "L2") { C.lathe[p.where].part = null; }
      p.where = "grip"; g.holding = p; g.off = off; p.from = from;
    }
    robot.setDI(1, !!(g.holding && g.pos >= 1));
  }
  function release() {
    const g = C.grip, p = g.holding;
    const [x, y, z] = holdingPos();                       // where the part is now: the robot may have moved in this very tick
    p.x = x; p.y = y; p.z = z;
    g.holding = null; g.off = null;
    p.from = null;
    for (const n of ["L1", "L2"]) {
      const c = chuckOf(n), d = Math.hypot(x - c[0], y - c[1]), dz = z - c[2];
      if (d < 8 && dz > -0.6 && dz < 6 && !C.lathe[n].part) {
        p.where = n; p.z = c[2]; p.seated = d <= 1.5 && dz < 3; p.dev = d; C.lathe[n].part = p;
        C.loads.push({ t: now(), lathe: n, mode: robot.mode, seated: p.seated });
        if (!p.seated) log(`工件放到车床 ${n.slice(1)} 卡盘上偏了 ${d.toFixed(1)} mm（> 1.5 mm 夹不正）`, true);
        return;
      }
    }
    for (const k of ["IN", "OUT"]) {
      const s = AT[k], dz = z - s[2];
      if (x > -1700 && x < -480 && Math.abs(y - s[1]) < 30 && dz > -0.6 && dz < 8) {
        p.where = k === "IN" ? "in" : "out"; p.z = s[2]; p.y = s[1];
        if (k === "OUT") C.placed.push(now());
        return;
      }
    }
    p.where = "floor"; p.z = -730; log("工件掉落：松爪时下面没有支撑", true);
  }
  function beltStep(dt) {
    const onIn = out("CONV_IN"), onOut = out("CONV_OUT");
    const ins = C.parts.filter(p => p.where === "in").sort((a, b) => b.x - a.x);
    if (onIn) {
      let lim = AT.IN[0];
      for (const p of ins) { p.x = Math.min(p.x + BELT_V * dt, lim); lim = p.x - 2 * PART_R - 6; }
    }
    if ((ins.length === 0 || ins[ins.length - 1].x > -1560) && ins.length < 6 && now() - C.spawnT > 3) { C.spawnT = now(); newPart("in", -1640, AT.IN[1], AT.IN[2]); }   // the operator keeps the infeed full
    if (onOut) for (const p of C.parts.filter(q => q.where === "out")) { p.x -= BELT_V * dt; if (p.x < -1660) { p.where = "gone"; C.finished.push(now()); } }
  }
  function latheStep(n, dt) {
    const L = C.lathe[n], k = n.toLowerCase().replace("l", "L");
    const doorCmd = out(`${n}_DOOR`), clampCmd = out(`${n}_CLAMP`), start = out(`${n}_START`) || !!L.startSeen;
    L.startSeen = false;
    if (L.mach > 0) {                                      // cutting: the door stays locked
      L.mach -= dt; L.spin += dt * 40;
      if (L.mach <= 0) { L.mach = 0; if (L.part) L.part.kind = "done"; log(`车床 ${n.slice(1)} 加工完成`); }
    } else {
      L.door += (doorCmd ? 1 : -1) * dt / DOOR_S; L.door = Math.max(0, Math.min(1, L.door));
    }
    L.clamp += (clampCmd ? 1 : -1) * dt / CLAMP_S; L.clamp = Math.max(0, Math.min(1, L.clamp));
    if (L.clamp >= 1 && L.part && !L.part.seated && !L.alarm) { L.alarm = "工件没放正，卡盘夹不到位"; log(`车床 ${n.slice(1)} 报警：${L.alarm}`, true); }
    if (start && !L.lastStart) {
      if (L.door > 0.01) { L.alarm = "门没关好不能启动"; log(`车床 ${n.slice(1)} 报警：${L.alarm}`, true); }
      else if (!(L.clamp >= 1 && L.part && L.part.seated)) { L.alarm = "没夹紧不能启动"; log(`车床 ${n.slice(1)} 报警：${L.alarm}`, true); }
      else if (L.part.kind === "blank") { L.mach = MACH_S; log(`车床 ${n.slice(1)} 开始加工（${MACH_S} s）`); }
    }
    L.lastStart = start;
    void k;
  }
  function safetyStep() {
    const doorClosed = C.fence <= 0.001;
    robot.safety.door = doorClosed; robot.safety.curtain = !C.curtain;
    const clear = doorClosed && !C.curtain && !C.estop;
    if (!clear && C.safeOk) {
      C.safeOk = false; log(!doorClosed ? "安全门打开：安全回路断开，机器人保护停止" : C.curtain ? "光幕被遮挡：机器人保护停止" : "急停按下", true);
      if (!doorClosed) robot.setSafety("door", false); if (C.curtain) robot.setSafety("curtain", false);
      if (C.estop) robot.setEstop(true);
    }
  }
  function plcStep(dt) {
    if (!PL.rt || !PL.run) return;
    PL.acc += dt * 1000;
    while (PL.acc >= PL.rt.cycle) {
      PL.acc -= PL.rt.cycle;
      const L1 = C.lathe.L1, L2 = C.lathe.L2;
      const binReal = C.parts.some(p => p.where === "in" && p.x >= AT.IN[0] - 2);
      Object.assign(plcIn, {
        B_IN: binReal && !C.faults.bin, B_OUT: C.parts.some(p => p.where === "out" && Math.abs(p.x - AT.OUT[0]) < 40),
        SAFE_OK: C.safeOk, START_PB: C.startPb > 0, STOP_PB: C.stopPb > 0, R_L1_OK: !!robot.do[3], R_L2_OK: !!robot.do[4],
      });
      for (const [n, L] of [["L1", L1], ["L2", L2]]) Object.assign(plcIn, {
        [`${n}_OPEN`]: L.door >= 0.999, [`${n}_CLOSED`]: L.door <= 0.001, [`${n}_CLAMPED`]: L.clamp >= 1 && !!L.part && !!L.part.seated,
        [`${n}_DONE`]: !!L.part && L.part.kind === "done" && L.mach === 0, [`${n}_PART`]: !!L.part,
      });
      for (const [k, v] of Object.entries(plcIn)) PL.rt.setInput(k, v);
      PL.rt.scan();
      if (PL.rt.error) { PL.err = PL.rt.error.message; log(`PLC 停机：${PL.err}`, true); break; }
      for (const [k, di] of Object.entries(R_DI)) robot.setDI(di, !!PL.rt.output(k));
      for (const n of ["L1", "L2"]) if (PL.rt.output(`${n}_START`)) C.lathe[n].startSeen = true;   // a one-scan pulse must not slip between two plant steps
    }
    if (C.startPb > 0) C.startPb -= dt; if (C.stopPb > 0) C.stopPb -= dt;
  }
  function faultStep() {
    for (const e of C.events) {
      if (e.resolved) continue;
      const ok = e.kind === "bin" ? !C.faults.bin : e.kind === "door" ? C.safeOk : e.kind === "drift" ? pointOk("L1") : true;
      if (ok && !e.clearedAt) e.clearedAt = now();
      if (e.clearedAt && C.placed.filter(t => t > e.clearedAt).length >= 1) { e.resolved = true; log(`故障已排除、恢复生产：${FAULT_NAME[e.kind]}`); }
    }
  }
  const FAULT_NAME = { bin: "进料到位光电失效", door: "安全门被打开", drift: "车床 1 点位漂移" };
  function pointOk(n) {
    const pt = robot.points[n]; if (!pt) return false;
    const c = robot.tcp(pt.q), a = AT[n];
    return Math.hypot(c.x - a[0], c.y - a[1], c.z - PART_H / 2 - a[2]) <= 1.0;
  }
  function inject(kind) {
    if (kind === "bin") C.faults.bin = true;
    if (kind === "door") { C.fenceCmd = 1; C.faults.door = true; }
    if (kind === "drift") { const p = robot.points.L1; p.q = R.ik({ ...robot.tcp(p.q), z: robot.tcp(p.q).z - 6, x: robot.tcp(p.q).x + 2 }, p.q, robot.tool, robot.model, { iters: 60 }).q; p.note = "（被改过）"; }
    C.events.push({ kind, t: now() });
  }

  function step(dt) {
    C.fence += (C.fenceCmd ? 1 : -1) * dt / 1.2; C.fence = Math.max(0, Math.min(1, C.fence));
    safetyStep(); plcStep(dt); gripStep(dt); beltStep(dt); latheStep("L1", dt); latheStep("L2", dt);
    const g = C.grip.holding; if (g) { const [x, y, z] = holdingPos(); g.x = x; g.y = y; g.z = z; }
    faultStep();
  }

  // ---------------- devices: PLC programmer and operator panel
  const plcEl = el("div", "trk", `<div class="trk-head"><b>问渠 PLC</b><span>上下料站 · ST 程序（IEC 61131-3）</span><span id="pS" class="trk-st"></span></div>
    <div class="trk-body">
      <section><h4>程序</h4><textarea id="pSrc" class="rc-src" spellcheck="false"></textarea>
        <div class="trk-row"><button id="pDl" class="go">编译并下载</button><button id="pRun">RUN</button><button id="pStop">STOP</button><span id="pErr" class="trk-dim"></span></div>
        <div class="trk-row"><span id="pTest" class="trk-dim"></span></div></section>
      <section><h4>I/O 监视</h4><div id="pIO" class="rc-io"></div><div class="trk-row"><span id="pVars" class="trk-dim"></span></div></section>
    </div>`);
  const panEl = el("div", "trk", `<div class="trk-head"><b>操作面板</b><span>上下料站 · 触摸屏与按钮</span><span id="cS" class="trk-st"></span></div>
    <div class="trk-body">
      <section><h4>按钮</h4><div class="trk-row"><button id="cStart" class="go">启动</button><button id="cStop">停止</button><button id="cReset">安全复位</button>
        <label><input type="checkbox" id="cEstop"> 急停</label><span class="rc-lamp" id="cG">绿</span><span class="rc-lamp" id="cR">红</span></div></section>
      <section><h4>安全</h4><div class="trk-row"><button id="cDoor">开 / 关安全门</button><button id="cCur">人伸手进光幕</button><span id="cSafe" class="trk-dim"></span></div></section>
      <section><h4>生产</h4><div id="cProd"></div></section>
      <section><h4>车床</h4><div id="cLathe"></div></section>
      <section><h4>维修（要先停机、开安全门进去）</h4><div class="trk-row"><button id="cTake1">取走车床 1 里的工件</button><button id="cTake2">取走车床 2 里的工件</button>
        <button id="cPick">捡起掉落的工件</button><button id="cSens">更换进料到位光电</button><button id="cLR">车床报警复位</button></div></section>
      <section><h4>交接记录</h4><div class="trk-row"><button id="cRec">生成并保存交接记录</button></div><div id="cRecV"></div></section>
      <section><h4>报警与事件</h4><div id="cLog" class="rc-log"></div></section>
    </div><div class="trk-msg" id="cMsg"></div>`);
  const $ = (id) => plcEl.querySelector("#" + id) || panEl.querySelector("#" + id);
  const cmsg = (t, bad) => { $("cMsg").textContent = t; $("cMsg").classList.toggle("bad", !!bad); };
  $("pSrc").value = PL.src;
  $("pSrc").oninput = e => { PL.src = e.target.value; };
  $("pDl").onclick = () => { const was = PL.run; if (download()) { PL.run = was; $("pErr").textContent = "已下载"; } else $("pErr").textContent = PL.err; };
  $("pRun").onclick = () => { if (PL.rt) { PL.run = true; if (PL.rt.error) download(); } };
  $("pStop").onclick = () => { PL.run = false; };
  $("cStart").onclick = () => { C.startPb = 0.2; };
  $("cStop").onclick = () => { C.stopPb = 0.2; };
  $("cReset").onclick = () => {
    if (C.fence > 0.001 || C.curtain || C.estop) return cmsg("门没关好、光幕被挡或急停没松，安全回路复位不了", true);
    C.safeOk = true; robot.setSafety("door", true); robot.setSafety("curtain", true); cmsg("安全回路已复位：示教器上复位报警，再启动");
  };
  $("cEstop").onchange = e => { C.estop = e.target.checked; if (!C.estop) robot.setEstop(false); };
  $("cDoor").onclick = () => { if (!C.fenceCmd && robot.run && !robot.run.held && robot.mode === "AUTO") cmsg("自动运行中开门：机器人会保护停止", true); C.fenceCmd = C.fenceCmd ? 0 : 1; };
  $("cCur").onmousedown = () => { C.curtain = true; }; $("cCur").onmouseup = $("cCur").onmouseleave = () => { C.curtain = false; };
  const inside = () => C.fence >= 0.99 && !C.safeOk;
  $("cTake1").onclick = () => take("L1"); $("cTake2").onclick = () => take("L2");
  function take(n) {
    if (!inside()) return cmsg("先停机、打开安全门才能进去", true);
    const L = C.lathe[n]; if (!L.part) return cmsg("卡盘上没有工件");
    if (L.clamp > 0.5) return cmsg("卡盘夹着：PLC 停止后步序回零会松开", true);
    L.part.where = "gone"; L.part = null; L.alarm = ""; cmsg(`车床 ${n.slice(1)} 的工件已取走`);
  }
  $("cPick").onclick = () => { if (!inside()) return cmsg("先停机、打开安全门才能进去", true); const n = C.parts.filter(p => p.where === "floor").length; C.parts.filter(p => p.where === "floor").forEach(p => { p.where = "gone"; }); cmsg(`捡起 ${n} 件`); };
  $("cSens").onclick = () => { if (C.faults.bin) { C.faults.bin = false; C.fixed.push("bin"); cmsg("进料到位光电已更换：对着工件看指示灯亮了"); } else cmsg("这个光电是好的：换下来的是好件（查 I/O 监视再动手）", true); };
  $("cLR").onclick = () => { for (const n of ["L1", "L2"]) { const L = C.lathe[n]; if (L.alarm && !(L.part && !L.part.seated && L.clamp > 0)) L.alarm = ""; } cmsg("车床报警已复位（原因没排除会再报）"); };
  $("cRec").onclick = () => {
    const tk = takt();
    C.record = {
      "工位": "机器人上下料站（WQ-CR5 + 2 台立式车床）", "机器人": sc.serial, "节拍要求 s": TAKT, "实测节拍 s（最近 6 个间隔平均）": tk == null ? "—" : +tk.toFixed(1),
      "产量（件）": C.placed.length, "加工时间 s（示例值）": MACH_S,
      "故障与处理": C.events.length ? C.events.map(e => `${FAULT_NAME[e.kind]}：${e.resolved ? "已排除、恢复生产" : "未排除"}`).join("；") : "无",
      "报警": C.log.filter(l => l.bad).slice(0, 8).map(l => l.text).join("；") || "无",
      "判定": tk != null && tk <= TAKT && C.events.every(e => e.resolved) ? "节拍达标" : "节拍未达标或有故障未排除", "日期": new Date().toISOString().slice(0, 10),
    };
    ctx.post(`/api/records/${sc.item}`, { scene: sc.id, task: "record", values: C.record, at: new Date().toISOString(), complete: C.record["判定"] === "节拍达标" }).catch(() => {});
    cmsg("交接记录已保存");
  };
  function takt() { const t = C.placed; if (t.length < 7) return null; const k = t.slice(-7); return (k[6] - k[0]) / 6; }   // two lathes: an even number of intervals

  const ioRows = IO.map(x => `<span class="rc-b" data-n="${x.name}" title="${x.addr} ${x.comment[0]}">${x.name}</span>`).join("");
  $("pIO").innerHTML = `<div class="rc-iohead">输入</div>${IO.filter(x => x.dir === "in").map(x => `<span class="rc-b" data-n="${x.name}" title="${x.addr} ${x.comment[0]}">${x.name}</span>`).join("")}
    <div class="rc-iohead">输出</div>${IO.filter(x => x.dir === "out").map(x => `<span class="rc-b" data-n="${x.name}" title="${x.addr} ${x.comment[0]}">${x.name}</span>`).join("")}`;
  void ioRows;
  let uiT = 0;
  function ui() {
    if (now() - uiT < 0.15 && uiT) return; uiT = now();
    const rt = PL.rt;
    $("pS").textContent = !rt ? "无程序" : rt.error ? "故障停机" : PL.run ? "RUN" : "STOP"; $("pS").className = "trk-st " + (rt && PL.run && !rt.error ? "tracking" : "lost");
    plcEl.querySelectorAll(".rc-b").forEach(b => { const v = rt ? rt.read(IO.find(x => x.name === b.dataset.n).addr) : false; b.classList.toggle("on", !!v); });
    $("pVars").textContent = rt ? `扫描 ${rt.scans} 次 · 生产 run=${rt.watch("Main.run")} · 车床 1 步序 s1=${rt.watch("Main.s1")} · 车床 2 步序 s2=${rt.watch("Main.s2")}` : "";
    $("pTest").textContent = PL.test ? (PL.test.ok ? "✓ " : "✗ ") + PL.test.text : "";
    $("pTest").classList.toggle("bad", !!(PL.test && !PL.test.ok));
    if (PL.src !== PL.downloaded) $("pErr").textContent = "程序改过还没下载";
    $("cG").classList.toggle("on", out("LAMP_GREEN")); $("cR").classList.toggle("on", out("LAMP_RED") || !C.safeOk);
    $("cS").textContent = out("LAMP_GREEN") ? "生产中" : C.safeOk ? "停止" : "安全回路断开"; $("cS").className = "trk-st " + (out("LAMP_GREEN") ? "tracking" : C.safeOk ? "ready" : "lost");
    $("cSafe").textContent = `安全门${C.fence <= 0.001 ? "关" : C.fence >= 0.999 ? "开" : "动作中"} · 光幕${C.curtain ? "被挡" : "通"} · 安全回路${C.safeOk ? "正常" : "断开（要复位）"}`;
    const tk = takt();
    $("cProd").innerHTML = `出料 ${C.placed.length} 件 · 节拍要求 ${TAKT} s · 实测（最近 6 个间隔）${tk == null ? "—（要 7 件）" : `<b class="${tk <= TAKT ? "ok" : "bad"}">${tk.toFixed(1)} s</b>`} · 加工 ${MACH_S} s（示例值）`;
    $("cLathe").innerHTML = ["L1", "L2"].map(n => { const L = C.lathe[n]; return `车床 ${n.slice(1)}：门${L.door >= 0.999 ? "开" : L.door <= 0.001 ? "关" : "…"} · 卡盘${L.clamp >= 1 ? "夹紧" : L.clamp <= 0 ? "松" : "…"} · ${L.part ? (L.part.kind === "done" ? "成品" : "毛坯") : "空"}${L.mach > 0 ? ` · 加工中 ${L.mach.toFixed(0)} s` : ""}${L.alarm ? ` · <b class="bad">报警：${L.alarm}</b>` : ""}`; }).join("<br>");
    $("cLog").innerHTML = C.log.slice(0, 12).map(l => `<div class="${l.bad ? "bad" : ""}">${l.t.toFixed(0)} s　${l.text}</div>`).join("");
    $("cRecV").innerHTML = C.record ? `<table class="trk-t">${Object.entries(C.record).map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table>` : "";
  }
  function drawParts() {
    const live = new Set();
    for (const p of C.parts) {
      if (p.where === "gone") continue;
      const m = partMesh(p); live.add(p.id);
      m.position.set(p.x / 1000, p.y / 1000, (p.z + PART_H / 2) / 1000);
      if (p.where === "L1" || p.where === "L2") m.rotation.z = C.lathe[p.where].spin; else m.rotation.z = 0;
      if (p.where === "floor") { m.rotation.x = Math.PI / 2; m.position.z = (-730 + PART_R) / 1000; }
    }
    for (const [id, m] of meshes) if (!live.has(id)) { world.remove(m); meshes.delete(id); }
    for (const n of ["L1", "L2"]) {
      const g = n === "L1" ? "lathe1" : "lathe2", L = C.lathe[n];
      if (G[g + "_door"]) G[g + "_door"].position.x = 0.5 * L.door;
      if (G[g + "_chuck"]) { const c = DRAW[n]; const ch = G[g + "_chuck"]; ch.position.set(c[0] / 1000, c[1] / 1000, 0); ch.rotation.z = L.spin; ch.children.forEach(m => { if (!m.userData.c) { m.userData.c = 1; m.position.x -= c[0] / 1000; m.position.y -= c[1] / 1000; } }); }
    }
    if (G.fence_door) G.fence_door.position.y = 0.85 * C.fence;
  }
  // HUD alignment help near a station (what a fitter sees looking closely at the fingers)
  function hud() {
    const c = tcp(); let best = null;
    for (const k of ["IN", "OUT", "L1", "L2"]) { const a = AT[k], d = [c.x - a[0], c.y - a[1], c.z - PART_H / 2 - a[2]]; const n = Math.hypot(...d); if (n < 60 && (!best || n < best.n)) best = { k, d, n }; }
    return best ? `<div>对位（${{ IN: "进料位", OUT: "出料位", L1: "车床 1 卡盘", L2: "车床 2 卡盘" }[best.k]}）：Δx ${best.d[0].toFixed(1)} · Δy ${best.d[1].toFixed(1)} · Δz ${best.d[2].toFixed(1)} mm</div>` : "";
  }
  const faultsHTML = `<p>注入后学生按报警、I/O 监视和现场情况查原因，排除后恢复生产。</p>
    <p><button data-f="bin">进料到位光电失效</button>（工件到了灯不亮，机器人等 DI5 超时）</p>
    <p><button data-f="door">安全门被打开</button>（自动运行中有人开门，机器人保护停止）</p>
    <p><button data-f="drift">车床 1 点位漂移</button>（PL1 被人改低了 6 mm、偏 2 mm）</p>`;
  function bindFaults(dlg) { dlg.querySelectorAll("[data-f]").forEach(b => b.onclick = () => { inject(b.dataset.f); dlg.close(); }); }

  const checks = {
    safety: () => C.safeOk && C.fence <= 0.001,
    plc: () => !!(PL.test && PL.test.ok && PL.src === PL.downloaded),
    plcrun: () => out("LAMP_GREEN"),
    touchup: () => pointOk("L2") && pointOk("L1"),
    t1: () => C.loads.some(l => l.mode !== "AUTO" && l.seated),
    auto: () => C.finished.length + C.parts.filter(p => p.where === "out").length >= 5 && robot.mode === "AUTO",
    takt: () => { const t = takt(); return t != null && t <= TAKT; },
    fault: () => C.events.some(e => e.resolved),
    record: () => C.record && C.record["判定"] === "节拍达标",
  };
    // camera [eye, target] in the scene (y up; base x → x, base y → −z, base z → y)
  const views = { 全景: [[-4.7, 3.7, 2.3], [-0.3, -0.25, 0.0]], 机器人: [[-2.0, 1.3, 1.2], [-0.35, -0.1, 0.0]], 车床1: [[-0.1, 0.28, -0.12], [-0.18, -0.04, -0.62]], 车床2: [[-0.1, 0.28, 0.12], [-0.18, -0.04, 0.62]], 进料: [[-1.1, 0.55, 0.6], [-0.62, -0.05, 0.18]], 俯视: [[-0.2, 7.0, 0.01], [-0.2, 0, 0]] };
  return { C, PL, IO, devices: [["plc", "PLC 编程器", plcEl], ["pan", "操作面板", panEl]], checks, faultsHTML, bindFaults, step, ui, pose, drawParts, hud, views, inject, pointOk, plcSelfTest: (s) => plcSelfTest(WQPLC, s), AT, takt };
}

root.WQROBOTCELL = { create, prepare, IO, PLC_ST, MAIN, SERVE, plcSelfTest, DRAW, OFF, MACH_S, TAKT };
})(typeof window !== "undefined" ? window : globalThis);
