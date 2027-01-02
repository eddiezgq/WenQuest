// J1-4 杨氏模量 · real lab (第 219 轮): the apparatus of vlab/models/youngs3d.py brought to life — scales and dials drawn
// on the parts, the student's hands on the screws, knobs, lever, telescope and weights, the telescope view from the
// actual optical path, and the physics of the wire from labkit/mechdyn.js (yng, tested in 第 218 轮).
(function (root) {
"use strict";
// the optics and the setup state are plain functions (tested in Node); everything 3D waits for the wq3d bundle
const THREE = root.WQ3D ? root.WQ3D.THREE : null;
const RL = root.WQREAL3D;
const Y = { TOP: 760, PLAT_Z: 300, UPPER: 1060, TEL_Z: 340, SCALE_Y: -1540, MIRROR_Y: -62, B_ARM: 70, BENCH_B_Y: -1500, SCALE_Z0: 140, SCALE_Z1: 540 };

// the telescope's scale: mm lines, every 5 mm longer, every cm a number (0 at the bottom, 40 cm at the top)
function drawScale(c, w, h) {
  c.fillStyle = "#f4f1e6"; c.fillRect(0, 0, w, h);
  const mm = h / 400;
  c.strokeStyle = "#111"; c.fillStyle = "#111"; c.font = `${Math.round(mm * 6)}px sans-serif`; c.textAlign = "right"; c.textBaseline = "middle";
  for (let v = 0; v <= 400; v++) {
    const y = h - v * mm, L = v % 10 === 0 ? 0.42 : v % 5 === 0 ? 0.3 : 0.18;
    c.lineWidth = v % 10 === 0 ? mm * 0.35 : mm * 0.22; c.beginPath(); c.moveTo(0, y); c.lineTo(w * L, y); c.stroke();
    if (v % 10 === 0 && v > 0 && v < 400) c.fillText(String(v / 10), w * 0.94, y);
  }
}
function drawRule(c, w, h, len) {
  c.fillStyle = "#cfd3d6"; c.fillRect(0, 0, w, h);
  const mm = w / len; c.strokeStyle = "#151515"; c.fillStyle = "#151515"; c.font = `${Math.round(mm * 4)}px sans-serif`; c.textAlign = "center";
  for (let v = 0; v <= len; v++) { const x = v * mm, L = v % 10 === 0 ? 0.42 : v % 5 === 0 ? 0.3 : 0.18; c.lineWidth = mm * 0.18; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h * L); c.stroke(); if (v % 10 === 0) c.fillText(String(v / 10), x, h * 0.75); }
}
function drawTape(c, w, h) {
  c.fillStyle = "#f2d24a"; c.fillRect(0, 0, w, h);
  const mm = w / 100; c.strokeStyle = "#111"; c.fillStyle = "#111"; c.font = `bold ${Math.round(mm * 5)}px sans-serif`; c.textAlign = "center";
  for (let v = 0; v <= 100; v++) { const x = v * mm, L = v % 10 === 0 ? 0.5 : v % 5 === 0 ? 0.35 : 0.2; c.lineWidth = mm * 0.2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h * L); c.stroke(); if (v % 10 === 0) c.fillText(String(v / 10), x, h * 0.85); }
}
// the micrometer: sleeve and thimble are drawn on open cylinders; canvas x runs round the cylinder, canvas y along the
// axis with the frame end at the bottom. Sleeve: the datum line, whole mm above it, half mm below. Thimble: 50 divisions.
const MIC = { X: -330, Y: -230, ZC: 9.6, ZERO: 49, RS: 6.45, RT: 9.56, LEN_S: 35, LEN_T: 32 };
function drawSleeve(c, w, h) {
  c.fillStyle = "#d4d8db"; c.fillRect(0, 0, w, h);
  const mm = h / MIC.LEN_S, x0 = w / 2, y0 = h - (MIC.ZERO - 47) * mm;
  c.strokeStyle = "#111"; c.fillStyle = "#111"; c.lineWidth = Math.max(2, mm * 0.09);
  c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0, h); c.stroke();
  c.font = `${Math.round(mm * 1.5)}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  for (let v = 0; v <= 25; v += 0.5) {
    const y = y0 - v * mm, up = v % 1 === 0, L = up ? (v % 5 === 0 ? mm * 1.4 : mm * 1.0) : mm * 0.8;
    c.beginPath(); if (up) { c.moveTo(x0, y); c.lineTo(x0 - L, y); } else { c.moveTo(x0, y); c.lineTo(x0 + L, y); } c.stroke();
    if (up && v % 5 === 0) { c.save(); c.translate(x0 - mm * 2.6, y); c.rotate(-Math.PI / 2); c.fillText(String(v), 0, 0); c.restore(); }
  }
}
function drawThimble(c, w, h) {
  c.fillStyle = "#dde0e3"; c.fillRect(0, 0, w, h);
  const d = w / 50; c.strokeStyle = "#111"; c.fillStyle = "#111"; c.lineWidth = Math.max(2, d * 0.06);
  c.font = `${Math.round(d * 0.55)}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  for (let k = 0; k < 50; k++) {
    const x = w - k * d, L = k % 5 === 0 ? h * 0.16 : h * 0.1;           // numbers increase as the thimble turns to open
    c.beginPath(); c.moveTo(x, h); c.lineTo(x, h - L); c.stroke();
    if (k % 5 === 0) { c.save(); c.translate(x, h - h * 0.24); c.rotate(-Math.PI / 2); c.fillText(String(k), 0, 0); c.restore(); }
  }
}
function cylPanel(r, len, t0, tl, pxw, pxh, draw, mat) {
  const cv = document.createElement("canvas"); cv.width = pxw; cv.height = pxh; draw(cv.getContext("2d"), pxw, pxh);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 96, 1, true, t0, tl), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.55, roughness: 0.28, ...mat }));
  m.rotation.z = -Math.PI / 2;      // cylinder axis Y → model +x (frame end = canvas bottom)
  return m;
}

function decorate(S) {
  const W = S.W, add = (m, p, ry = 0, rx = 0, rz = 0) => { m.position.copy(p); m.rotation.set(rx, ry, rz); S.scene.add(m); m.receiveShadow = true; return m; };
  // telescope scale: face toward +y (model) = −z (three)
  const sc = RL.panel(0.044, 0.4, 4000, drawScale);
  add(sc.mesh, W(-150, Y.SCALE_Y + 0.6, Y.TOP + (Y.SCALE_Z0 + Y.SCALE_Z1) / 2), Math.PI);
  // steel rule 300 mm lying on bench A (y 250–275), tape blade (the first 100 mm out of the case)
  const ru = RL.panel(0.3, 0.025, 6000, (c, w, h) => drawRule(c, w, h, 300));
  add(ru.mesh, W(0, 277.5, Y.TOP + 1.3), 0, -Math.PI / 2);
  const tp = RL.panel(0.1, 0.014, 8000, drawTape);
  add(tp.mesh, W(-246, 60, Y.TOP + 2.1), 0, -Math.PI / 2);
  // micrometer: sleeve marks facing up (the reference line on top), thimble divisions all round; both move with the reading
  const TC = 3 * Math.PI / 2;
  const sl = cylPanel(MIC.RS / 1000, MIC.LEN_S / 1000, TC - 0.8, 1.6, 512, 2048, drawSleeve);
  sl.position.copy(W(MIC.X + 47 + MIC.LEN_S / 2, MIC.Y, Y.TOP + MIC.ZC)); S.scene.add(sl);
  const th = cylPanel(MIC.RT / 1000, MIC.LEN_T / 1000, 0, 2 * Math.PI, 4096, 512, drawThimble);
  const thG = new THREE.Group(); thG.position.copy(W(MIC.X + MIC.ZERO + MIC.LEN_T / 2, MIC.Y, Y.TOP + MIC.ZC)); thG.add(th); S.scene.add(thG);
  th.rotation.set(0, 0, -Math.PI / 2);
  S.parts = { scale: sc, rule: ru, tape: tp, sleeve: sl, thimble: th, thimbleG: thG };
  // the micrometer reading R (mm): the thimble, ratchet and spindle move out by R and turn 2π per 0.5 mm
  S.setMic = (R) => {
    const dx = R / 1000, base = W(MIC.X + MIC.ZERO + MIC.LEN_T / 2, MIC.Y, Y.TOP + MIC.ZC);
    thG.position.set(base.x + dx, base.y, base.z); th.rotation.set(-2 * Math.PI * (R / 0.5), 0, -Math.PI / 2, "XYZ");
    if (S.G.mic_thimble) S.G.mic_thimble.position.x = dx;
  };
}


// ================================================================= the student's hands on the apparatus
// r3 (kept on the youngs instrument's state, so the lab logic and the record see it):
//   lvl[3] screw heights (mm), platLock, plat (mm off the chuck-top plane), lever "bench"|"hand"|"placed"|"fallen",
//   mirror φ (deg off vertical), tel {yaw, pitch, lock, sink, eye, foc}, view, eyeDy, preload "bench"|"tray",
//   tray [weight ids], mic {at "bench"|"wire", pos, rr}, tape {L, D}, feet, ruleB, meter {on, off}
const D2R = Math.PI / 180;
const OPT = { EYE: 0.62, FOC: 0.47, AIM_YAW: 0, AIM_PITCH: -0.12 };
const rackPos = (k) => [-300 + (k < 5 ? -58 : 58), 210, Y.TOP + 20 + (k % 5) * 16];
const TRAY_TOP = Y.TOP + 80;

function initR3(M, s) {
  const r = M.B && M.B.seed ? root.WQMECH.mulberry32(M.B.seed ^ 0x2193) : Math.random;
  const pm = () => (r() < 0.5 ? -1 : 1);
  return { lvl: [pm() * (0.8 + r()), pm() * (0.8 + r()), pm() * (0.8 + r())], platLock: true, plat: pm() * (3 + 3 * r()), lever: "bench",
    mirror: pm() * (3.5 + 1.5 * r()), tel: { yaw: pm() * (4 + 4 * r()), pitch: pm() * (2 + 2 * r()), lock: true, sink: 0, eye: 0.15 + 0.2 * r(), foc: 0.15 + 0.2 * r() },
    view: false, eyeDy: 0, preload: "bench", tray: [], mic: { at: "bench", pos: 0, rr: 2.5 }, tape: {}, feet: false, ruleB: false, meter: { on: false, off: Math.round(pm() * (30 + 30 * r())) },
    rnd: r, faults: {}, mode: "learn" };
}
// level: the three screws tilt the base; the bubble sits at the tilt (mm of bubble travel per mm of screw)
function tiltOf(r3) { const [f, l, rr] = r3.lvl; return { x: (rr - l) / 400, y: (f - (l + rr) / 2) / 360 }; }
function levelOK(r3) { const t = tiltOf(r3); return Math.hypot(t.x, t.y) < 0.0008; }
function optics(M, m) {
  const s = m.st, r3 = s.r3, t = r3.tel, D = s.D * 1000;
  const aimed = Math.abs(t.yaw - OPT.AIM_YAW) < 1.2 && Math.abs(t.pitch - OPT.AIM_PITCH) < 0.8 && r3.lever === "placed";
  const Y_ = root.WQMECHDYN.yng, f = r3.faults || {};
  let n = Y_.n(M, m) + 180 + D * Math.tan(2 * r3.mirror * D2R) - t.sink * 2;     // mm on the scale at the crosshair
  if (f.kink === "on") n += 0.9 * (1 - Math.exp(-s.i / 1.2));                     // the kink straightening under the first kilograms
  if (r3.footOff) n -= 0.93 * 2 * s.D / s.b * Y_.dL(M, s, s.i) * 1000;           // rear foot on the platform: hardly follows the wire
  const onScale = aimed && n > 12 && n < 388;
  const fe = Math.abs(t.foc - OPT.FOC), ee = Math.abs(t.eye - OPT.EYE);
  return { aimed, n, onScale, fe, ee, sharp: fe < 0.02, cross: ee < 0.05, ok: onScale && fe < 0.02 && ee < 0.05 && levelOK(r3) && r3.lever === "placed" && t.lock };
}

function mount(o) {
  const { B, S, deskEl, act } = o, M = B.mech, m = M.ofType("youngs")[0], s = m.st, mic = M.ofType("micrometer")[0], rul = M.ofType("ruler")[0];
  const yng = root.WQMECHDYN.yng;
  s.r3 = s.r3 || initR3(M, s);
  const r3 = s.r3;
  let glb = ""; try { glb = JSON.parse(document.getElementById("lab-data").textContent).glb; } catch (e) { /* tests pass it */ }
  glb = o.glb || glb;
  const host = document.createElement("div"); host.className = "r3-host"; deskEl.appendChild(host);
  const hud = document.createElement("div"); hud.className = "r3-hud"; deskEl.appendChild(hud);
  const eye = document.createElement("div"); eye.className = "r3-eye"; eye.innerHTML = `<canvas width="560" height="560"></canvas><div class="r3-eye-t">望远镜目镜 · 上下移动鼠标看有没有视差 · 点外面离开</div>`; deskEl.appendChild(eye);
  const S3 = RL.stage(host, glb);
  decorate(S3);
  const { G, W } = S3;
  S3.views = { all: { eye: [1500, -2900, 1750], at: [0, -700, 1000] }, tester: { eye: [700, -900, 1250], at: [0, 0, 1020] }, base: { eye: [260, -700, 1050], at: [0, -60, 800] },
    lever: { eye: [280, -430, 1240], at: [0, -40, 1070] }, tel: { eye: [360, -1950, 1180], at: [-40, -1500, 1100] }, mic: { eye: [-290, -330, 860], at: [-285, -230, 768] },
    rack: { eye: [-120, -180, 1050], at: [-300, 200, 800] }, meter: { eye: [420, -620, 960], at: [330, -200, 830] }, scale: { eye: [-100, -1330, 1130], at: [-150, -1540, 1100] } };
  S3.view("all", 0);
  // a row of places to walk to (not steps: the student still does everything with the hand)
  const walk = document.createElement("div"); walk.className = "r3-walk";
  [["all", "全景"], ["tester", "测定仪"], ["base", "底座"], ["lever", "平台与光杠杆"], ["tel", "望远镜"], ["scale", "标尺"], ["rack", "砝码"], ["mic", "千分尺"], ["meter", "应变仪"]].forEach(([k, t]) => {
    const b = document.createElement("button"); b.textContent = t; b.onclick = () => S3.view(k); walk.appendChild(b); });
  deskEl.appendChild(walk);
  // modes: 学习 (an arrow shows the next part, no faults), 练习 (one fault, hints), 考核 (two faults, no hints)
  const modes = document.createElement("div"); modes.className = "r3-walk r3-modes";
  const MODES = [["learn", "学习模式"], ["practice", "练习模式"], ["exam", "考核模式"]];
  const paintModes = () => modes.querySelectorAll("button.r3-mode").forEach((b, i) => b.classList.toggle("on", MODES[i][0] === r3.mode));
  MODES.forEach(([k, t]) => { const b = document.createElement("button"); b.className = "r3-mode"; b.textContent = t; b.onclick = () => setMode(k); modes.appendChild(b); });
  deskEl.insertBefore(modes, walk);
  const mute = document.createElement("button"); mute.className = "r3-mute"; const paintMute = () => { mute.textContent = S3.muted ? "声音：关" : "声音：开"; };
  mute.onclick = () => { S3.muted = !S3.muted; paintMute(); }; paintMute(); modes.appendChild(mute);
  const say = (t, always) => { if (r3.mode === "exam" && !always) return; hud.textContent = t; };
  const ev = (k, t) => M.ev(k, t);
  // ---------------------------------------------------------------- faults (练习 one, 考核 two): each shows in what the student sees, and is fixed by hand
  const FAULTS = {
    chuck: "上夹头螺钉没拧紧：加载后钢丝慢慢滑，望远镜里读数一直往上爬",
    kink: "钢丝上有弯折：加了预载，头几千克的读数增量还是偏大",
    foot: "光杠杆后足没落在管制器上、搭在了平台上：加砝码读数几乎不动",
    mirror: "镜子的固定螺钉松了：镜面自己慢慢往下倒，标尺像跑出视场",
    lock: "望远镜锁紧手轮没拧到位：加砝码一震，镜筒一点一点往下沉",
  };
  function setMode(k) {
    if (s.pre || r3.tray.length) { say("做到一半不能换模式：刷新页面重新开始", true); return; }
    r3.mode = k; r3.faults = {};
    const keys = Object.keys(FAULTS), nf = k === "practice" ? 1 : k === "exam" ? 2 : 0, rr = root.WQMECH.mulberry32(((M.B.seed || 1) * 7919) ^ (k === "exam" ? 0x2b : 0x1f));
    while (Object.keys(r3.faults).length < nf) r3.faults[keys[Math.floor(rr() * keys.length)]] = "on";
    act("mode", k); paintModes();
    say({ learn: "学习模式：绿色箭头指着下一步要动的部件", practice: "练习模式：装置里藏着一处毛病，做的时候留心读数和现象", exam: "考核模式：装置里有两处毛病；没有提示，操作全部记进报告" }[k], true);
  }
  const bad = (f) => r3.faults[f] === "on";
  const fix = (f, how) => { if (!bad(f)) return false; r3.faults[f] = "fixed"; s.era++; ev("warn", `发现并排除：${FAULTS[f].split("：")[0]}（${how}）——之前这一组读数作废，从零载荷重读`); say(`排除了：${how}`, true); act("fix", f); return true; };
  s.faultsClear = () => Object.values(r3.faults).every((v) => v !== "on");

  // ---------------------------------------------------------------- base: the three levelling screws and the bubble
  const screws = ["screw_foot_f", "screw_foot_l", "screw_foot_r"];
  screws.forEach((gname, k) => S3.touch({ name: gname, groups: [gname], drag: (dx) => { r3.lvl[k] += dx * 0.01; act("level", r3.lvl.map((v) => v.toFixed(2)).join(",")); },
    click: () => say("按住滚花手轮左右拖：拧调平螺丝，看水准泡") }));
  // ---------------------------------------------------------------- platform: lock knob, then drag it up and down
  S3.touch({ name: "plat_lock", groups: ["platform"], drag: (dx, dy) => { if (r3.platLock) { say("平台锁着：先点右边的锁紧手轮松开"); return; } r3.plat += -dy * 0.02; act("plat", r3.plat.toFixed(2)); },
    click: (d) => { if (d.point && d.point.x > 0.125) { r3.platLock = !r3.platLock; act("platlock", r3.platLock); say(r3.platLock ? "平台锁紧了" : "平台松开了：上下拖平台，让管制器顶面和平台面平齐"); } },
  });
  // ---------------------------------------------------------------- the optical lever: pick it up, put it on the platform; tilt the mirror
  S3.touch({ name: "lever", groups: ["lever"], click: () => {
    if (r3.lever === "placed" || r3.lever === "fallen") { if (r3.footOff) { r3.footOff = false; fix("foot", "重新放光杠杆，后足落进管制器顶面"); } r3.lever = "hand"; say("拿起了光杠杆：点平台放上去（后足放进管制器顶面，两前足放进凹槽）"); act("lever", "hand"); return; }
    if (r3.lever === "bench" || r3.lever === "hand") { placeLever(); }
  } });
  function placeLever() {
    if (Math.abs(r3.plat) > 2) { r3.lever = "fallen"; S3.sound("fall"); ev("warn", "管制器顶面和平台面差得太多：光杠杆一放就倒了"); say("光杠杆放不稳倒了：先把平台调到和管制器顶面平齐"); }
    else { r3.lever = "placed"; r3.footOff = bad("foot") && !r3.footTried; r3.footTried = true; say(Math.abs(r3.plat) > 0.5 ? "放上了，但后足比前足高出一截：光杠杆是斜的（调平台再放）" : "光杠杆放好了：后足在管制器顶面，两前足在凹槽里"); }
    act("lever", r3.lever);
  }
  S3.touch({ name: "mirror", groups: ["mirror"], drag: (dx, dy) => { if (r3.lever !== "placed") return; r3.mirror += dy * 0.01; act("mirror", r3.mirror.toFixed(2)); }, click: () => { if (!fix("mirror", "拧紧镜子的固定螺钉")) say("上下拖镜子：改变镜面俯仰"); } });
  // ---------------------------------------------------------------- telescope: aim, lock, eyepiece, focus; look through it
  S3.touch({ name: "tel_tube", groups: ["tel_tube"], drag: (dx, dy) => { r3.tel.yaw += dx * 0.04; r3.tel.pitch -= dy * 0.025; act("aim", `${r3.tel.yaw.toFixed(2)},${r3.tel.pitch.toFixed(2)}`); },
    click: () => say("拖镜筒：左右、上下转动望远镜。先沿镜筒上的豁口和准星看过去，让准星对准光杠杆的镜子（三点一线）") });
  S3.touch({ name: "tel_eye", groups: ["tel_eye"], drag: (dx) => { r3.tel.eye = Math.max(0, Math.min(1, r3.tel.eye + dx * 0.002)); act("eyepiece", r3.tel.eye.toFixed(3)); },
    click: () => { r3.view = true; act("look"); } });
  S3.touch({ name: "tel_focus", groups: ["tel_focus"], drag: (dx) => { r3.tel.foc = Math.max(0, Math.min(1, r3.tel.foc + dx * 0.001)); act("focus", r3.tel.foc.toFixed(3)); }, click: () => say("左右拖物镜调焦手轮：把标尺的像调清楚") });
  S3.touch({ name: "tel_lock", groups: ["tel_slide"], drag: (dx) => { if (r3.tel.lock && Math.abs(dx) > 20 && !fix("lock", "把锁紧手轮再拧紧一圈")) say("锁紧手轮已经拧紧了"); }, click: () => { r3.tel.lock = !r3.tel.lock; S3.sound("click"); act("tellock", r3.tel.lock); say(r3.tel.lock ? "高度锁紧了" : "高度手轮松开了"); } });
  // ---------------------------------------------------------------- weights: preload first, then 1 kg each; a careless drop knocks the lever
  const onTray = () => r3.tray.length;
  S3.touch({ name: "preload", groups: ["preload"], click: () => {
    if (r3.preload === "bench") { if (onTray()) { say("先把槽码都取下来，再挂预载砝码"); return; } S3.sound("clunk"); r3.preload = "tray"; s.pre = true; s.era++; const dm = (M.sample.yw[0] + M.sample.yw[1] + M.sample.yw[2]) / 3000; s.off += 2 * s.D / s.b * (2 * 9.8 * s.L / (s.E * Math.PI * dm * dm / 4)) * 1000; act("preload", 1); say("挂上预载砝码（2 kg）：钢丝拉直了"); }
    else { if (onTray()) { say("先把槽码取下来"); return; } r3.preload = "bench"; s.pre = false; s.era++; act("preload", 0); }
  } });
  for (let k = 0; k < 10; k++) S3.touch({ name: "w" + k, groups: ["w" + k],
    click: () => { const at = r3.tray.indexOf(k); if (at < 0) addW(k, false); else if (at === r3.tray.length - 1) { r3.tray.pop(); yng.remove(M, m); S3.sound("clunk"); act("w-", s.i); } else say("先取最上面的那块"); },
    up: (d) => { if (r3.tray.indexOf(k) < 0) addW(k, performance.now() - d.t0 < 350); } });
  function addW(k, rough) {
    if (s.i >= root.WQMECHDYN.K.YNG.NMAX) { say("最多加 7 块"); return; }
    r3.tray.push(k); yng.add(M, m, rough); S3.sound(rough ? "knock" : "clunk"); act(rough ? "w+!" : "w+", s.i);
    if (rough) say("砝码是甩上去的：托盘一晃，光杠杆被碰动了");
  }
  // ---------------------------------------------------------------- micrometer: on the bench for the zero, on the wire at three places
  S3.touch({ name: "mic", groups: ["mic"], click: () => { if (r3.mic.at === "bench") { r3.mic.hold = !r3.mic.hold; say(r3.mic.hold ? "拿着千分尺：点钢丝的上、中、下段去量；再点千分尺放回台面" : "千分尺放在台面上"); } else { r3.mic.at = "bench"; r3.mic.hold = false; mic.st.mode = "open"; r3.mic.rr = Math.max(r3.mic.rr, 1); S3.views.mic = micHome; say("千分尺放回台面"); } act("mic", r3.mic.at); } });
  S3.touch({ name: "wire", groups: ["wire"], when: () => r3.mic.hold, click: (d) => { const z = d.point ? (d.point.y * 1000 - Y.TOP) : 700; r3.mic.pos = z > 900 ? 0 : z > 600 ? 1 : 2; r3.mic.at = "wire"; r3.mic.hold = false; mic.st.pos = r3.mic.pos; mic.st.mode = "open"; r3.mic.rr = Math.max(r3.mic.rr, 2); S3.views.mic = micViewAt(); S3.view("mic"); say(`钢丝的${["上", "中", "下"][r3.mic.pos]}段夹进了测砧和测微螺杆之间：拧棘轮（右端）让测杆靠上去`); act("micpos", r3.mic.pos); } });
  const micHome = S3.views.mic;
  const micViewAt = () => { if (r3.mic.at !== "wire") return micHome; const z = Y.TOP + [960, 760, 560][r3.mic.pos] - 90; return { eye: [60, -110, z + 60], at: [-10, 0, z] }; };
  const contact = () => (r3.mic.at === "wire" ? M.sample.yw[r3.mic.pos] : 0) + mic.st.zero;
  const turnMic = (d, ratchet) => {
    const c = contact(), before = r3.mic.rr; let rr = before + d;
    if (rr <= c) { if (ratchet) { if (rr < c - 1e-6 || !mic.st.ratchet) S3.sound("ratchet"); rr = c; mic.st.ratchet = true; } else { rr = Math.max(c - root.WQMECH.K.MIC.SQUEEZE, rr); if (!mic.st.squeezed || mic.st.ratchet) { mic.st.squeezed = true; ev("warn", "没用棘轮直接拧微分筒：测杆把钢丝压紧了，读数偏小几微米"); } mic.st.ratchet = false; } mic.st.mode = r3.mic.at === "wire" ? "ball" : "zero"; }
    else { mic.st.mode = "open"; if (ratchet) mic.st.ratchet = true; }
    r3.mic.rr = Math.min(25, rr); act("micturn", r3.mic.rr.toFixed(3));
  };
  S3.touch({ name: "mic_thimble", groups: ["mic_thimble"], down: (d) => { d.ratchet = d.ratchet != null ? d.ratchet : !!(d.point && d.point.x * 1000 > MIC.X + 81 + r3.mic.rr); }, drag: (dx, dy, d) => turnMic(dx * 0.004, !!d.ratchet), click: () => say("左右拖微分筒转动；快接触时改拧右端的棘轮（听到“咔咔”就停）") });
  // ---------------------------------------------------------------- the upper chuck screw, and a new wire
  S3.touch({ name: "chuck", groups: ["frame"], when: () => tapeFrom == null, click: (d) => {
    if (d.point && d.point.y * 1000 < Y.TOP + Y.UPPER - 60) return;
    if (!fix("chuck", "拧紧上夹头螺钉")) say("上夹头：钢丝上端夹在这里");
  } });
  S3.touch({ name: "wire_swap", groups: ["wire"], when: () => !r3.mic.hold, click: () => {
    if (!bad("kink")) { say("钢丝是直的"); return; }
    if (r3.tray.length || s.pre) { say("换钢丝先把砝码和预载都取下来"); return; }
    fix("kink", "换上一根新钢丝");
  } });
  // ---------------------------------------------------------------- tape measure (L, D), footprints and rule (b)
  let tapeFrom = null;
  S3.touch({ name: "tape", groups: ["tape"], click: () => { tapeFrom = "pick"; say("拉出卷尺：点上夹头再点管制器量钢丝长 L；或者点镜子再点标尺量 D"); } });
  S3.touch({ name: "tape_L", groups: ["frame", "hanger"], when: () => tapeFrom != null, click: () => { if (tapeFrom === "L1") { r3.tape.L = true; rul.st.what = "L"; tapeFrom = null; showTape("L"); } else tapeFrom = "L1"; } });
  S3.touch({ name: "tape_D", groups: ["scale"], when: () => tapeFrom != null, click: () => { r3.tape.D = true; rul.st.what = "D"; tapeFrom = null; showTape("D"); } });
  S3.touch({ name: "paper", groups: ["paper"], click: () => { if (r3.lever === "hand" || r3.lever === "bench") { r3.feet = true; say("光杠杆在白纸上压出了三个足印：拿钢直尺来量后足到两前足连线的距离"); act("feet"); } } });
  S3.touch({ name: "rule", groups: ["rule"], click: () => { if (!r3.feet) { say("先把光杠杆在白纸上压出足印"); return; } r3.ruleB = true; rul.st.what = "b"; showTape("b"); act("ruleb"); } });
  function showTape(w) { act("tape", w); say({ L: "卷尺拉在钢丝两端：凑近看尺上的读数（估读到 0.5 mm）", D: "卷尺从镜面拉到标尺：凑近读数", b: "钢直尺压在足印上：读后足到前足连线的距离（估读到 0.1 mm）" }[w]); tapeShow = w; r3.view = w; }
  let tapeShow = null;
  // ---------------------------------------------------------------- strain meter: power, zero knob
  S3.touch({ name: "meter_power", groups: ["meter_power"], click: () => { r3.meter.on = !r3.meter.on; act("meter", r3.meter.on); } });
  S3.touch({ name: "meter_zero", groups: ["meter_zero"], drag: (dx) => { if (!r3.meter.on) return; r3.meter.off += dx * 0.5; s.sgz = Math.round(r3.meter.off); s.zeroed = Math.abs(s.sgz) < 1 && s.i === 0; act("sgz", s.sgz); } });

  // ---------------------------------------------------------------- learning mode: which part to touch next
  function nextPart() {
    if (!levelOK(r3)) { let k = 0; r3.lvl.forEach((v, i) => { if (Math.abs(v - (r3.lvl[0] + r3.lvl[1] + r3.lvl[2]) / 3) > Math.abs(r3.lvl[k] - (r3.lvl[0] + r3.lvl[1] + r3.lvl[2]) / 3)) k = i; }); return screws[k]; }
    if (r3.lever !== "placed" && Math.abs(r3.plat) > 0.5) return "platform";
    if (r3.lever !== "placed") return "lever";
    const O = optics(M, m);
    if (!O.aimed) return "tel_tube";
    if (!O.onScale) return "mirror";
    if (!O.cross) return "tel_eye";
    if (!O.sharp) return "tel_focus";
    if (!r3.tel.lock) return "tel_slide";
    if (!s.pre) return "preload";
    return null;
  }
  // ---------------------------------------------------------------- what the eye sees in the telescope
  const ecv = eye.querySelector("canvas"), eg = ecv.getContext("2d");
  eye.addEventListener("pointermove", (e2) => { const rc = ecv.getBoundingClientRect(); r3.eyeDy = ((e2.clientY - rc.top) / rc.height - 0.5) * 2; });
  eye.addEventListener("click", (e2) => { if (e2.target === eye) { r3.view = false; act("look", 0); } });
  // a close look at the tape or the steel rule where it is read: the student reads it, nothing is printed for them
  const CLOSE = { L: ["卷尺 · 上夹头下沿到管制器上沿（钢丝长 L）", 30, "#f2c11d"], D: ["卷尺 · 镜面到标尺面（镜尺距 D）", 30, "#f2c11d"], b: ["钢直尺 · 后足尖到两前足连线（臂长 b）", 8, "#d8dadb"] };
  function drawClose(w0) {
    const v = root.WQMECHDYN && M.ofType("ruler")[0] ? ({ L: s.L, D: s.D, b: s.b }[w0] * 1000) : 0, [cap, half, col] = CLOSE[w0];
    const w = ecv.width, h = ecv.height, P = w / (2 * half), x0 = v - half;
    eg.save(); eg.clearRect(0, 0, w, h); eg.fillStyle = "#2a2c2d"; eg.fillRect(0, 0, w, h);
    const ty = h * 0.36, th = h * 0.26; eg.fillStyle = col; eg.fillRect(0, ty, w, th);
    eg.strokeStyle = "#111"; eg.fillStyle = "#111"; eg.textAlign = "center"; eg.textBaseline = "top"; eg.font = `${Math.round(h * 0.05)}px sans-serif`;
    const step = w0 === "b" ? 0.5 : 1;
    for (let k = Math.ceil(x0 / step) * step; k <= v + half; k += step) { const X = (k - x0) * P, mm = Math.round(k * 2) / 2; const big = Math.abs(mm % 10) < 1e-6, mid = Math.abs(mm % 5) < 1e-6, whole = Math.abs(mm % 1) < 1e-6;
      eg.lineWidth = big ? 2.4 : 1.3; eg.beginPath(); eg.moveTo(X, ty); eg.lineTo(X, ty + th * (big ? 0.5 : mid ? 0.38 : whole ? 0.26 : 0.15)); eg.stroke();
      if (big) eg.fillText(w0 === "b" ? String(Math.round(mm)) : String(Math.round(mm / 10)), X, ty + th * 0.56); }
    // the far end being measured: the edge the tape is read against
    const X = (v - x0) * P; eg.fillStyle = "rgba(60,60,60,0.88)"; eg.fillRect(X, ty - h * 0.12, w - X, h * 0.12);
    eg.strokeStyle = "#e33"; eg.lineWidth = 2; eg.beginPath(); eg.moveTo(X, ty - h * 0.14); eg.lineTo(X, ty + th + h * 0.04); eg.stroke();
    eg.restore();
    eye.querySelector(".r3-eye-t").textContent = cap + " · 自己估读 · 点外面离开";
  }
  function drawEye() {
    if (typeof r3.view === "string") { drawClose(r3.view); return; }
    eye.querySelector(".r3-eye-t").textContent = "望远镜目镜 · 上下移动鼠标看有没有视差 · 点外面离开";
    const O = optics(M, m), w = ecv.width, h = ecv.height, cx = w / 2, cy = h / 2, R = w / 2 - 6;
    eg.save(); eg.clearRect(0, 0, w, h); eg.beginPath(); eg.arc(cx, cy, R, 0, 2 * Math.PI); eg.clip();
    if (!O.aimed) { const gr = eg.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#d9dcd6"); gr.addColorStop(1, "#9aa3a6"); eg.fillStyle = gr; eg.fillRect(0, 0, w, h); eg.filter = "blur(6px)"; }
    else {
      eg.fillStyle = "#1a1c1c"; eg.fillRect(0, 0, w, h);                       // the mirror frame around the image
      eg.fillStyle = "#cfd2cb"; eg.fillRect(cx - R * 0.78, 0, R * 1.56, h);
      if (O.onScale) {
        const px = 9, par = r3.eyeDy * (r3.tel.foc - OPT.FOC) * 160;          // parallax: the image is not in the crosshair plane
        eg.save(); eg.filter = `blur(${Math.min(12, O.fe * 180).toFixed(1)}px)`;
        eg.translate(cx, cy + par); eg.rotate(Math.PI);                          // the telescope shows the scale upside down
        eg.fillStyle = "#f3f0e4"; eg.fillRect(-60, -h, 160, 2 * h);
        eg.strokeStyle = "#111"; eg.fillStyle = "#111"; eg.font = "22px sans-serif"; eg.textAlign = "left"; eg.textBaseline = "middle";
        for (let v = Math.floor(O.n - 40); v <= O.n + 40; v++) { const y = (v - O.n) * px; if (v < 0 || v > 400) continue; const L = v % 10 === 0 ? 70 : v % 5 === 0 ? 50 : 32; eg.lineWidth = v % 10 === 0 ? 2.2 : 1.4; eg.beginPath(); eg.moveTo(-60, -y); eg.lineTo(-60 + L, -y); eg.stroke(); if (v % 10 === 0) eg.fillText(String(v / 10), 20, -y); }
        eg.restore();
      } else { eg.fillStyle = "#b9bdb6"; eg.fillRect(cx - R * 0.78, 0, R * 1.56, h); }
    }
    eg.filter = `blur(${Math.min(8, O.ee * 60).toFixed(1)}px)`; eg.strokeStyle = "#101010"; eg.lineWidth = 1.6;
    eg.beginPath(); eg.moveTo(cx - R, cy); eg.lineTo(cx + R, cy); eg.moveTo(cx, cy - R); eg.lineTo(cx, cy + R); eg.stroke();
    eg.restore(); eg.filter = "none";
    eg.strokeStyle = "#000"; eg.lineWidth = 10; eg.beginPath(); eg.arc(cx, cy, R, 0, 2 * Math.PI); eg.stroke();
  }
  // ---------------------------------------------------------------- keep the 3D scene in step with the apparatus
  // parts that turn about their own axes are moved under pivot groups (model mm → m, Z up)
  const world = S3.world;
  const pivot = (names, P) => { const g = new THREE.Group(); g.position.set(P[0] / 1000, P[1] / 1000, P[2] / 1000); world.add(g);
    for (const n of names) if (G[n]) { world.remove(G[n]); G[n].position.set(-P[0] / 1000, -P[1] / 1000, -P[2] / 1000); g.add(G[n]); } return g; };
  const leverHold = new THREE.Group(); world.add(leverHold);
  const mirP = [0, Y.MIRROR_Y + 1, Y.TOP + Y.PLAT_Z + 40];
  const mirPivot = new THREE.Group(); mirPivot.position.set(mirP[0] / 1000, mirP[1] / 1000, mirP[2] / 1000); leverHold.add(mirPivot);
  if (G.lever) { world.remove(G.lever); leverHold.add(G.lever); }
  if (G.mirror) { world.remove(G.mirror); G.mirror.position.set(-mirP[0] / 1000, -mirP[1] / 1000, -mirP[2] / 1000); mirPivot.add(G.mirror); }
  const telP = [0, Y.BENCH_B_Y, Y.TOP + Y.TEL_Z];
  const telPivot = pivot(["tel_tube", "tel_eye", "tel_focus"], telP);
  const slide = G.tel_slide;
  // the bubble under the glass, and the wire between the micrometer's faces when it measures the wire
  const bub = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.0008, 32), new THREE.MeshStandardMaterial({ color: 0xf4fbf2, roughness: 0.1, transparent: true, opacity: 0.85 }));
  bub.rotation.x = Math.PI / 2; const bubBase = new THREE.Vector3(0, -0.150, (Y.TOP + 18 + 30 + 9.6) / 1000); world.add(bub);
  // the level vial: yellow-green spirit with a black ring in the middle; the bubble must sit inside the ring
  const spirit = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0155, 0.0006, 48), new THREE.MeshStandardMaterial({ color: 0xc9d64a, roughness: 0.25 }));
  spirit.rotation.x = Math.PI / 2; spirit.position.set(0, -0.150, (Y.TOP + 18 + 30 + 8.5) / 1000); world.add(spirit);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0058, 0.0004, 8, 48), new THREE.MeshStandardMaterial({ color: 0x111111 }));
  ring.position.set(0, -0.150, (Y.TOP + 18 + 30 + 10.6) / 1000); world.add(ring);
  bub.material.color.set(0xffffff); bub.material.opacity = 0.95; bub.scale.set(1, 1, 1);
  // the micrometer as one body: frame, spindle, thimble and its printed scales move together onto the wire
  const micMove = new THREE.Group(); S3.scene.add(micMove);
  for (const g of [G.mic, G.mic_thimble, S3.parts && S3.parts.sleeve, S3.parts && S3.parts.thimbleG]) if (g) micMove.attach(g);
  const micWire = new THREE.Mesh(new THREE.CylinderGeometry(0.0003, 0.0003, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.3 }));
  micWire.position.set((MIC.X + 4 + 0.3) / 1000, MIC.Y / 1000, (Y.TOP + MIC.ZC) / 1000); world.add(micWire);
  // the strain meter's display
  const lcd = RL.panel(0.108, 0.030, 3000, (c, w, h, txt) => { c.fillStyle = "#0b120e"; c.fillRect(0, 0, w, h); if (!txt) return; c.fillStyle = "#ff4a3a"; c.font = `bold ${Math.round(h * 0.78)}px monospace`; c.textAlign = "right"; c.textBaseline = "middle"; c.fillText(txt, w * 0.93, h * 0.54); });
  lcd.mesh.position.copy(W(330 - 15, -180 - 93.6, Y.TOP + 76)); S3.scene.add(lcd.mesh);
  let lcdTxt = null;
  function sync(dt) {
    const t = tiltOf(r3);
    bub.position.set(bubBase.x + Math.max(-0.011, Math.min(0.011, t.x * 14)), bubBase.y + Math.max(-0.011, Math.min(0.011, t.y * 14)), bubBase.z);
    screws.forEach((g, k) => { if (G[g]) G[g].position.z = r3.lvl[k] / 1000; });
    if (G.platform) G.platform.position.z = r3.plat / 1000;
    const dL = yng.dL(M, s, s.i);
    if (G.hanger) G.hanger.position.z = -dL;
    const L = r3.lever;
    leverHold.visible = L !== "hand";
    if (L === "placed") { leverHold.position.set(r3.footOff ? 0.016 : 0, 0, (Math.max(-2, Math.min(2, r3.plat)) - (r3.footOff ? 0 : dL * 500)) / 1000); leverHold.rotation.set(0, 0, 0); }
    else if (L === "fallen") { leverHold.position.set(0.0, -0.03, r3.plat / 1000 - 0.004); leverHold.rotation.set(0.45, 0, 0.2); }
    else { leverHold.position.set(0.09, -0.27, -Y.PLAT_Z / 1000); leverHold.rotation.set(0, 0, 0); }
    mirPivot.rotation.x = r3.mirror * D2R;
    telPivot.rotation.set(-r3.tel.pitch * D2R, 0, r3.tel.yaw * D2R, "ZXY");
    telPivot.position.z = (telP[2] - r3.tel.sink) / 1000; if (slide) slide.position.z = -r3.tel.sink / 1000;
    if (G.preload) { const on = r3.preload === "tray"; G.preload.position.set(on ? 0.13 : 0, on ? 0.29 : 0, on ? (TRAY_TOP - Y.TOP) / 1000 - dL : 0); }
    for (let k = 0; k < 10; k++) { const g = G["w" + k]; if (!g) continue; const at = r3.tray.indexOf(k), [x, y, z] = rackPos(k);
      if (at < 0) g.position.set(0, 0, 0); else { const zt = TRAY_TOP + (r3.preload === "tray" ? 31.4 : 0) + at * 16 - dL * 1000; g.position.set(-x / 1000, -y / 1000, (zt - z) / 1000); } }
    if (!r3.tel.lock) r3.tel.sink = Math.min(40, r3.tel.sink + dt * 0.6);
    if (bad("lock") && r3.tel.lock && s.i > 0) r3.tel.sink = Math.min(40, r3.tel.sink + dt * 0.02 * s.i);
    if (bad("chuck") && s.i > 0) s.off = (s.off || 0) + dt * 0.012 * s.i;
    if (bad("mirror") && r3.lever === "placed") r3.mirror = Math.min(12, r3.mirror + dt * 0.06);
    if (r3.mode === "learn") S3.point(nextPart()); else S3.point(null);
    S3.setMic(r3.mic.rr);
    micWire.visible = false;
    const onW = r3.mic.at === "wire", zW = [960, 760, 560][r3.mic.pos || 0] - 90;   // mm above the bench top: upper, middle, lower
    micMove.position.copy(onW ? S3.W(-(MIC.X + 4 + 0.6), -MIC.Y, zW - MIC.ZC) : S3.W(0, 0, 0));
    const txt = r3.meter.on ? String(yng.eps(M, m)) : ""; if (txt !== lcdTxt) { lcd.redraw(txt); lcdTxt = txt; }
  }
  // the reading the record checks against: only when the telescope really shows the scale
  const snap0 = B.snap;
  B.snap = () => {
    const sn = snap0(), O = optics(M, m);
    if (O.ok) sn.inst["mc.n"] = { v: Math.round(O.n * 1000) / 1000, tol: 0.06, how: "望远镜里标尺像估读到 0.1 mm" }; else delete sn.inst["mc.n"];
    if (!r3.meter.on) delete sn.inst["mc.eps"];
    if (!(rul.st.what === "L" ? r3.tape.L : rul.st.what === "D" ? r3.tape.D : r3.ruleB)) delete sn.inst["mc.len"];
    if (!(r3.mic.at === "wire" || mic.st.mode === "zero")) delete sn.inst["mc.mic"];
    return sn;
  };
  m.st.r3opt = () => optics(M, m);
  paintModes();
  S3.onFrame = (dt) => { sync(dt); if (!s.setupOK && optics(M, m).ok) { s.setupOK = true; act("setup", 1); say("装置调好了：底座水平、光杠杆放好、望远镜里标尺清楚无视差", true); } if (r3.view) drawEye(); eye.style.display = r3.view ? "flex" : "none"; };
  const P = { S3, r3, optics: () => optics(M, m), sync, drawEye, levelOK: () => levelOK(r3), M, m, mic, rul };
  o.P = P;
  return P;
}
const PLUGIN = {
  mount(o) { if (!o.INST.includes("real3d") || !root.WQMECH || !THREE) return; this.P = mount(o); root.WQYOUNG3D.P = this.P; },
  frame() { /* the 3D room runs its own loop (lab3d.js): see S3.onFrame in mount */ },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQYOUNG3D = { Y, decorate, drawScale, optics, levelOK, tiltOf, initR3, OPT, PLUGIN };
})(typeof window !== "undefined" ? window : globalThis);
