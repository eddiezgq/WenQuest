// J1-1 长度与质量 · 真实实验室（第 220 轮，照第 219 轮 J1-4 样板）。
// 三维台面上的游标卡尺、千分尺、读数显微镜、物理天平、电子天平都用手操作；读数在角上的“近看”里自己读。
// 物理模型不变：mechbench.js 的 caliper / micrometer / microscope / balance / ebalance 五个模块，这里只改它们的状态。
// 学习 / 练习 / 考核三种模式；五种故障（卡尺量爪脏、千分尺锁紧没松、目镜叉丝歪、天平秤盘吊架没挂上刀口、电子天平秤盘没放正）。
(function (root) {
"use strict";
const THREE = root.WQ3D ? root.WQ3D.THREE : null;
const Z = 760;                                   // bench top (mm)
const P = {                                       // where things are on the bench (mm, model coordinates; see vlab/models/j1real3d.py j1_1)
  TUBE: [-430, -130, Z + 2], ROD: [-360, -130], BALL: [-300, -120, Z + 2], BALL_R: 4,
  CAL: [-500, -250, Z + 2], MIC: [-200, -160, Z + 2], RM: [120, 110, Z], BAL: [-260, 180, Z], EB: [430, 80, Z], WBOX: [-560, 200, Z], PAPER: [380, -220],
};
const MICZC = P.MIC[2] + 9.6, BEAM_Z = P.BAL[2] + 330;
const FOCUS = 0.62;                               // the microscope focus wheel setting that gives a sharp image (0–1)

// ---------------------------------------------------------------- what the eye reads (drawn in the close look)
function drawVernier(g, w, h, R, u, off) {
  // main scale 1 mm, vernier 50 divisions over 49 mm; the window follows the mouse along the vernier (u 0–1)
  g.fillStyle = "#1c2226"; g.fillRect(0, 0, w, h);
  if (R == null) { g.fillStyle = "#cfd6da"; g.font = "16px sans-serif"; g.textAlign = "center"; g.fillText("量爪没夹上", w / 2, h / 2); return; }
  const span = 12, k = w / span, c = R + 3 + u * 46, x0 = c - span / 2, X = (mm) => (mm - x0) * k;
  const top = h * 0.18, mid = h * 0.5, bot = h * 0.82;
  g.fillStyle = "#cfd3d6"; g.fillRect(0, top, w, mid - top); g.fillStyle = "#b9bec2"; g.fillRect(0, mid, w, bot - mid);
  g.strokeStyle = "#111"; g.fillStyle = "#111"; g.textAlign = "center"; g.font = `${Math.round(h * 0.05)}px sans-serif`;
  for (let mm = Math.floor(x0); mm <= x0 + span + 1; mm++) {
    const L = mm % 10 === 0 ? 0.55 : mm % 5 === 0 ? 0.4 : 0.28;
    g.lineWidth = 1.6; g.beginPath(); g.moveTo(X(mm), mid); g.lineTo(X(mm), mid - (mid - top) * L); g.stroke();
    if (mm % 10 === 0) g.fillText(String(mm / 10), X(mm), top + 4);
  }
  for (let n = 0; n <= 50; n++) {
    const x = R + n * 0.98; if (x < x0 - 1 || x > x0 + span + 1) continue;
    const L = n % 5 === 0 ? 0.5 : 0.3;
    g.lineWidth = 1.3; g.beginPath(); g.moveTo(X(x), mid); g.lineTo(X(x), mid + (bot - mid) * L); g.stroke();
    if (n % 5 === 0) g.fillText(String(n / 5), X(x), mid + (bot - mid) * 0.58);
  }
  void off;
}
function drawMic(g, w, h, R) {
  // sleeve: mm above the line, half mm below; thimble 50 divisions = 0.5 mm; the student estimates the last digit
  g.fillStyle = "#1c2226"; g.fillRect(0, 0, w, h);
  const yl = h * 0.5, ex = w * 0.62, k = 26;              // thimble edge at x = ex; 1 mm = k px on the sleeve
  g.fillStyle = "#d9dcdf"; g.fillRect(0, yl - h * 0.12, ex, h * 0.24);
  g.strokeStyle = "#111"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, yl); g.lineTo(ex, yl); g.stroke();
  g.fillStyle = "#111"; g.font = `${Math.round(h * 0.05)}px sans-serif`; g.textAlign = "center";
  for (let q = 0; q <= 50; q++) {
    const mm = q / 2, x = ex - (R - mm) * k; if (x > ex + 0.5 || x < 0) continue;
    const up = q % 2 === 0;
    g.beginPath(); g.moveTo(x, yl); g.lineTo(x, yl + (up ? -1 : 1) * h * 0.07); g.stroke();
    if (up && mm % 5 === 0) g.fillText(String(mm), x, yl - h * 0.09);
  }
  // thimble: drum surface seen from the front, divisions moving past the reading line
  g.fillStyle = "#c8ccd0"; g.fillRect(ex, yl - h * 0.3, w - ex - 10, h * 0.6);
  g.strokeStyle = "#555"; g.strokeRect(ex, yl - h * 0.3, w - ex - 10, h * 0.6);
  const frac = ((R % 0.5) + 0.5) % 0.5 / 0.5 * 50, dv = h * 0.6 / 14;       // divisions on show
  g.strokeStyle = "#111"; g.fillStyle = "#111"; g.textAlign = "left"; g.font = `${Math.round(h * 0.045)}px sans-serif`;
  for (let j = -8; j <= 8; j++) {
    const n = Math.floor(frac) + j, y = yl + (frac - n) * dv; if (y < yl - h * 0.29 || y > yl + h * 0.29) continue;
    const nn = ((n % 50) + 50) % 50, L = nn % 5 === 0 ? 0.32 : 0.18;
    g.beginPath(); g.moveTo(ex, y); g.lineTo(ex + (w - ex) * L, y); g.stroke();
    if (nn % 5 === 0) g.fillText(String(nn), ex + (w - ex) * 0.36, y + 5);
  }
}
function drawField(g, w, h, M, m, focusErr, tilt) {
  g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
  g.save(); g.beginPath(); g.arc(w / 2, h / 2, w * 0.46, 0, 7); g.clip();
  g.fillStyle = "#f4efe0"; g.fillRect(0, 0, w, h);
  const K = M.constructor && root.WQMECH.K.MICRO.FIELD, k = w / (2 * K), [a, b] = M.edges(m), x = m.st.x;
  const blur = Math.min(14, Math.abs(focusErr) * 60);
  g.filter = blur > 0.6 ? `blur(${blur.toFixed(1)}px)` : "none";
  g.fillStyle = "#8a5a2a"; g.fillRect(w / 2 + (a - x) * k, 0, (b - a) * k, h);       // the copper wire, edges sharp when focused
  g.filter = "none";
  g.strokeStyle = "#111"; g.lineWidth = 1.2;
  g.save(); g.translate(w / 2, h / 2); g.rotate(tilt);
  g.beginPath(); g.moveTo(0, -h); g.lineTo(0, h); g.moveTo(-w, 0); g.lineTo(w, 0); g.stroke(); g.restore();
  g.restore();
}
function drawDrum(g, w, h, r) {
  // main scale 0–50 mm beside the carriage index, drum 100 divisions = 1 mm
  g.fillStyle = "#1c2226"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#e9e4d6"; g.fillRect(20, 30, w - 40, 90);
  const k = (w - 40) / 12, c = r, X = (mm) => w / 2 + (mm - c) * k;
  g.strokeStyle = "#111"; g.fillStyle = "#111"; g.textAlign = "center"; g.font = "15px sans-serif";
  for (let mm = Math.floor(c - 6); mm <= c + 6; mm++) { if (mm < 0 || mm > 50) continue; const x = X(mm);
    g.beginPath(); g.moveTo(x, 120); g.lineTo(x, mm % 5 === 0 ? 80 : 95); g.stroke(); if (mm % 5 === 0) g.fillText(String(mm), x, 60); }
  g.strokeStyle = "#c22"; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 24); g.lineTo(w / 2, 126); g.stroke();
  g.fillStyle = "#cfd3d6"; g.fillRect(20, 170, w - 40, 200); g.strokeStyle = "#111"; g.lineWidth = 1.3;
  const frac = ((r % 1) + 1) % 1 * 100, dv = 22;
  for (let j = -9; j <= 9; j++) { const n = Math.floor(frac) + j, x = w / 2 + (n - frac) * dv; if (x < 24 || x > w - 24) continue;
    const nn = ((n % 100) + 100) % 100, L = nn % 5 === 0 ? 60 : 36;
    g.beginPath(); g.moveTo(x, 170); g.lineTo(x, 170 + L); g.stroke(); if (nn % 5 === 0) { g.fillStyle = "#111"; g.fillText(String(nn), x, 170 + L + 20); } }
  g.strokeStyle = "#c22"; g.lineWidth = 2; g.beginPath(); g.moveTo(w / 2, 160); g.lineTo(w / 2, 250); g.stroke();
  g.fillStyle = "#cfd6da"; g.font = "13px sans-serif"; g.fillText("上：主尺与指标    下：测微鼓轮（每格 0.01 mm）", w / 2, h - 18);
}
function drawPointer(g, w, h, th) {
  g.fillStyle = "#1c2226"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#e9e4d6"; g.fillRect(30, h * 0.55, w - 60, h * 0.2);
  g.strokeStyle = "#111"; g.fillStyle = "#111"; g.textAlign = "center"; g.font = "14px sans-serif";
  const k = (w - 80) / 20;
  for (let d = -10; d <= 10; d++) { const x = w / 2 + d * k; g.lineWidth = d === 0 ? 2.5 : 1.2;
    g.beginPath(); g.moveTo(x, h * 0.55); g.lineTo(x, h * 0.55 + (d % 5 === 0 ? 28 : 16)); g.stroke(); if (d % 5 === 0) g.fillText(String(d), x, h * 0.55 + 46); }
  const x = w / 2 + Math.max(-11, Math.min(11, th)) * k;
  g.strokeStyle = "#c22"; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2 + (x - w / 2) * 0.1, 10); g.lineTo(x, h * 0.6); g.stroke();
}

// ---------------------------------------------------------------- the page
function mount(o) {
  const { B, act } = o, M = B.mech, RL = root.WQREAL3D;
  const cal = M.ofType("caliper")[0], mic = M.ofType("micrometer")[0], mi = M.ofType("microscope")[0], bal = M.ofType("balance")[0], eb = M.ofType("ebalance")[0];
  const W0 = root.WQMECH.WEIGHTS;
  const r3 = { hold: null, calOn: null, gap: 35, mic: { rr: 2.5, ball: false }, foc: 0.2 + 0.6 * ((B.seed || 1) % 7) / 7, tube: "mat", paper: "bench", u: 0.5, looked: null };
  if (Math.abs(r3.foc - FOCUS) < 0.08) r3.foc = FOCUS - 0.25;
  const RG = RL.rig(o, {
    key: 0x11,
    views: { all: { eye: [250, -1150, 1400], at: [-60, 20, 820] }, mat: { eye: [-380, -520, 980], at: [-380, -170, 770] },
      mic: { eye: [-130, -330, 880], at: [-170, -160, 775] }, rm: { eye: [230, -200, 1060], at: [120, 90, 900] },
      bal: { eye: [-250, -430, 1050], at: [-260, 180, 930] }, eb: { eye: [470, -330, 940], at: [430, 60, 800] } },
    walk: [["all", "全景"], ["mat", "卡尺与样品"], ["mic", "千分尺"], ["rm", "读数显微镜"], ["bal", "物理天平"], ["eb", "电子天平"]],
    faults: {
      calzero: "卡尺量爪上有脏东西：空着合拢，游标零线对不上主尺零线",
      miclock: "千分尺锁紧手柄没松开：微分筒拧不动",
      cross: "显微镜目镜里的叉丝歪了：竖丝和细丝边缘不平行，边缘对不准",
      hang: "天平左盘吊架没挂在刀口上：释放横梁，指针一动不动",
      ebpan: "电子天平秤盘没放正、碰着机壳：读数跳来跳去",
    },
    busy: () => bal.st.w.some((n) => n > 0) || bal.st.obj != null || eb.st.obj || cal.st.clamp,
    next: () => nextPart(),
    frame: (dt) => sync(dt),
  });
  const { S3, G, say, bad, fix, look, unlook } = RG;
  const W = S3.W, mv = (x, y, z) => new THREE.Vector3(x / 1000, y / 1000, z / 1000);   // offsets of groups under the world group are in model coordinates
  const done = () => (root.WQLAB && root.WQLAB.st && root.WQLAB.st.done) || {};

  // ---------------------------------------------------------------- faults change what the instruments show
  const cal0 = M.cal.bind(M), eb0 = M.ebal.bind(M);
  M.cal = (m) => { const v = cal0(m); return v == null ? v : v + (bad("calzero") ? 0.04 : 0); };
  const step0 = M.step.bind(M);
  M.step = (dt) => { step0(dt); if (bad("hang")) { bal.st.th = 0; bal.st.om = 0; } };
  M.ebal = (m) => { const v = eb0(m); return v == null ? v : v + (bad("ebpan") ? (Math.random() - 0.5) * 0.08 : 0); };

  // ---------------------------------------------------------------- holders: parts that move as one body
  const holder = (names, pivotMm) => { const g = new THREE.Group(); g.position.copy(W(...pivotMm)); S3.scene.add(g); for (const n of names) if (G[n]) g.attach(G[n]); return g; };
  const calH = holder(["cal", "cal_slide"], [P.CAL[0] + 12, P.CAL[1], P.CAL[2] + 6]);
  const calHome = calH.position.clone();
  const slide0 = G.cal_slide ? G.cal_slide.position.clone() : null;
  const thH = holder(["mic_thimble"], [P.MIC[0], P.MIC[1], MICZC]);
  const beamH = holder(["bal_beam", "bal_rider"], [P.BAL[0], P.BAL[1], BEAM_Z]);
  const rider0 = G.bal_rider ? G.bal_rider.position.clone() : null;
  const carr0 = G.rm_carriage ? G.rm_carriage.position.clone() : null;
  const tubeG = G.tube, tube0 = tubeG ? tubeG.position.clone() : null;
  const ballG = G.sball, ball0 = ballG ? ballG.position.clone() : null;
  const paperG = G.paper, paper0 = paperG ? paperG.position.clone() : null;
  const wG = W0.map((_, i) => G["wbox_w" + i]), w0pos = wG.map((g) => (g ? g.position.clone() : null));
  // the electronic balance display
  const lcd = RL.panel(0.058, 0.016, 2400, (c, w, h, txt) => { c.fillStyle = "#0b120e"; c.fillRect(0, 0, w, h); if (!txt) return; c.fillStyle = "#7dff6e"; c.font = `bold ${Math.round(h * 0.68)}px monospace`; c.textAlign = "right"; c.textBaseline = "middle"; c.fillText(txt, w * 0.95, h * 0.55); });
  lcd.mesh.position.copy(W(P.EB[0] - 10, P.EB[1] - 125 - 1.2, P.EB[2] + 26)); S3.scene.add(lcd.mesh);
  let lcdTxt = null;

  // ---------------------------------------------------------------- caliper
  const R_OUT = 15, R_IN = 10, TUBE_H = 40;
  function calPose() {                               // put the caliper on the tube for the chosen measurement
    const [tx, ty, tz] = P.TUBE, w = r3.calOn;
    calH.rotation.set(0, 0, 0);
    if (!w) { calH.position.copy(calHome); return; }
    if (w === "od") calH.position.copy(W(tx - R_OUT, ty + 28, tz + TUBE_H / 2));
    else if (w === "id") { calH.rotation.set(-Math.PI / 2, 0, 0); calH.position.copy(W(tx - R_IN - 8, ty, tz + TUBE_H + 10)); }
    else { calH.rotation.set(0, 0, -Math.PI / 2); calH.position.copy(W(tx + R_OUT + 20, ty + 28, tz)); }
  }
  const sample = () => M.sample[cal.st.where][cal.st.pos];
  function calSlide(dx) {
    if (!r3.hold === "cal" && !r3.calOn) return;
    const target = r3.calOn ? sample() : 0;
    r3.gap = Math.max(target, Math.min(150, r3.gap + dx * 0.05));
    const shut = r3.gap <= target + 1e-6;
    if (shut && !cal.st.clamp && r3.calOn) { cal.st.clamp = true; S3.sound("click"); act("cal", cal.st.where); look("游标卡尺 · 自己找哪条游标线和主尺对齐（左右移动鼠标看整条游标）", (g, w, h) => drawVernier(g, w, h, M.cal(cal), r3.u)); }
    if (!shut) cal.st.clamp = false;
    if (shut && !r3.calOn && r3.hold === "cal") { r3.calZero = true; look("游标卡尺 · 空着合拢看零点", (g, w, h) => drawVernier(g, w, h, bad("calzero") ? 0.04 : 0, 0)); }
  }
  S3.touch({ name: "cal", groups: ["cal"], click: (d) => {
    if (r3.calOn) { r3.calOn = null; cal.st.clamp = false; r3.hold = null; r3.gap = 35; calPose(); unlook(); say("卡尺放回绒布上"); return; }
    if (r3.hold === "cal" && r3.calZero && r3.gap <= 0.001 && d.point && d.point.x * 1000 < P.CAL[0] + 30) { if (fix("calzero", "擦净量爪")) { unlook(); return; } }
    if (r3.hold === "cal") { r3.hold = null; say("卡尺放下"); return; }
    r3.hold = "cal"; say("拿起卡尺：先空着推拢尺框看零点；再点空心圆柱的外壁（外径）、内孔口（内径）或顶面外圈（高度）");
  } });
  S3.touch({ name: "cal_slide", groups: ["cal_slide"], drag: (dx) => calSlide(-dx), click: () => say("左右拖尺框（拇指推轮）开合量爪") });
  // ---------------------------------------------------------------- the samples
  S3.touch({ name: "tube", groups: ["tube"], click: (d) => {
    if (r3.hold === "cal") {
      if (r3.tube !== "mat") { say("圆柱不在绒布上"); return; }
      const p = d.point ? [d.point.x * 1000, -d.point.z * 1000, d.point.y * 1000] : [P.TUBE[0] + R_OUT, P.TUBE[1], P.TUBE[2] + 20];
      const rx = p[0] - P.TUBE[0], ry = p[1] - P.TUBE[1], rr = Math.hypot(rx, ry), top = p[2] > P.TUBE[2] + TUBE_H - 2;
      const where = d.where || (top ? (rr < (R_IN + R_OUT) / 2 ? "id" : "h") : "od");
      const pos = d.pos != null ? d.pos : Math.floor(((Math.atan2(ry, rx) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI / 3));
      cal.st.where = where; cal.st.pos = pos; cal.st.clamp = false; r3.calOn = where; r3.gap = sample() + 6; calPose();
      say(`卡尺放到${{ od: "外壁", id: "内孔", h: "两端面" }[where]}（第 ${pos + 1} 处）：拖尺框把量爪合到贴住，再读数`); return;
    }
    if (r3.hold === "tube") { r3.hold = null; say("圆柱还在手上：点天平秤盘、电子天平秤盘或绒布放下"); return; }
    if (r3.calOn) { say("先把卡尺拿开"); return; }
    if (r3.tube === "balL" || r3.tube === "balR") { if (bal.st.rel) { bal.st.knocks++; M.ev("warn", "横梁没止动就从秤盘上拿东西：刀口受冲击"); } bal.st.obj = null; }
    if (r3.tube === "eb") eb.st.obj = false;
    r3.tube = "hand"; r3.hold = "tube"; say("拿起空心圆柱：放到物理天平左盘或右盘、电子天平上，或放回绒布");
  } });
  S3.touch({ name: "mat", groups: ["mat"], click: () => { if (r3.hold === "tube") { r3.tube = "mat"; r3.hold = null; say("圆柱放回绒布"); } } });
  S3.touch({ name: "sball", groups: ["sball"], click: () => {
    if (r3.hold !== "mic") { say("先拿起千分尺"); return; }
    if (!r3.mic.ball) { r3.mic.ball = true; mic.st.pos = 0; r3.mic.rr = Math.max(r3.mic.rr, 9); mic.st.mode = "open"; say("钢球放进测砧和测微螺杆之间：拧微分筒，快接触时改拧棘轮"); }
    else { mic.st.pos = (mic.st.pos + 1) % 3; mic.st.mode = "open"; r3.mic.rr = Math.max(r3.mic.rr, 9); mic.st.ratchet = true; say(`退开，钢球换一个方向（方向 ${mic.st.pos + 1}）`); }
  } });
  // ---------------------------------------------------------------- micrometer
  const MX = P.MIC[0];
  function turnMic(dmm, ratchet) {
    if (bad("miclock")) { say("微分筒拧不动"); return; }
    if (r3.hold !== "mic") { say("先拿起千分尺"); return; }
    const c = r3.mic.ball ? M.sample.ball[mic.st.pos] + mic.st.zero : mic.st.zero;
    let rr = r3.mic.rr + dmm;
    if (rr <= c) {
      if (ratchet) { if (mic.st.mode === "open" || !mic.st.ratchet) S3.sound("ratchet"); rr = c; mic.st.ratchet = true; }
      else { rr = c - (r3.mic.ball ? root.WQMECH.K.MIC.SQUEEZE : 0); if (r3.mic.ball) { mic.st.ratchet = false; mic.st.squeezed = true; M.ev("warn", "不用棘轮直接拧紧：测杆把钢球压紧，读数偏小"); } }
      mic.st.mode = r3.mic.ball ? "ball" : "zero";
      look(r3.mic.ball ? "千分尺 · 钢球直径读数（自己读：套管 + 微分筒，估读一位）" : "千分尺 · 零点读数（可能是负的）", (g, w, h) => drawMic(g, w, h, M.micR(mic) == null ? 0 : (mic.st.mode === "open" ? r3.mic.rr : M.micR(mic))));
    } else { mic.st.mode = "open"; mic.st.ratchet = true; }
    r3.mic.rr = Math.min(25, rr);
  }
  S3.touch({ name: "mic", groups: ["mic"], click: (d) => {
    if (bad("miclock") && d.point && Math.abs(d.point.x * 1000 - (MX + 42)) < 14) { fix("miclock", "松开锁紧手柄"); return; }
    if (r3.hold === "mic") { r3.hold = null; r3.mic.ball = false; mic.st.mode = "open"; r3.mic.rr = Math.max(r3.mic.rr, 2.5); unlook(); say("千分尺放回绒布"); return; }
    r3.hold = "mic"; say("拿起千分尺：先让测杆直接碰上测砧（拧棘轮）读零点；再点小钢球夹住它量");
  } });
  S3.touch({ name: "mic_thimble", groups: ["mic_thimble"], down: (d) => { d.ratchet = d.ratchet != null ? d.ratchet : !!(d.point && d.point.x * 1000 > MX + 81 + r3.mic.rr); },
    drag: (dx, dy, d) => turnMic(dx * 0.004, !!d.ratchet), click: () => say("左右拖微分筒转动；快接触时改拧右端的棘轮，听到“咔咔”就停") });
  // ---------------------------------------------------------------- reading microscope
  const focusErr = () => r3.foc - FOCUS, focusOK = () => Math.abs(focusErr()) < 0.04;
  const tilt = () => (bad("cross") ? 0.09 : 0);
  const lookField = () => look("读数显微镜 · 目镜（拖测微鼓轮让竖叉丝压到细丝边缘）", (g, w, h) => drawField(g, w, h, M, mi, focusErr(), tilt()), "field");
  S3.touch({ name: "rm_focus", groups: ["rm_focus"], drag: (dx) => { r3.foc = Math.max(0, Math.min(1, r3.foc + dx * 0.001)); if (!RG.isLooking("field")) lookField(); }, click: () => say("左右拖调焦手轮，直到细丝边缘清楚") });
  S3.touch({ name: "rm_eye", groups: ["rm_carriage"], drag: (dx) => { if (Math.abs(dx) > 30 && !fix("cross", "转正目镜，让竖叉丝竖直")) say("目镜已经是正的"); }, click: () => lookField() });
  S3.touch({ name: "rm_drum", groups: ["rm_drum"], drag: (dx) => { M.moveMicro(mi, dx * 0.0015); if (!RG.isLooking("field")) lookField(); },
    click: () => look("读数显微镜 · 主尺与测微鼓轮读数（自己读，估读到 0.001 mm）", (g, w, h) => drawDrum(g, w, h, mi.st.r)) });
  S3.touch({ name: "wire", groups: ["wire", "rm_stage"], click: () => { mi.st.pos = (mi.st.pos + 1) % 3; say(`细丝挪到第 ${mi.st.pos + 1} 处`); } });
  // ---------------------------------------------------------------- physical balance
  const B0 = P.BAL;
  S3.touch({ name: "bal_screw1", groups: ["bal_screw1"], drag: (dx) => turnFoot(dx, 1) });
  S3.touch({ name: "bal_screw2", groups: ["bal_screw2"], drag: (dx) => turnFoot(dx, -1) });
  let footAcc = 0;
  function turnFoot(dx, sgn) { footAcc += dx * sgn; while (Math.abs(footAcc) >= 40) { const s = Math.sign(footAcc); footAcc -= 40 * s; bal.st.tilt = Math.max(-5, Math.min(5, bal.st.tilt - s)); S3.sound("click"); } }
  S3.touch({ name: "bal_arrest", groups: ["bal_arrest"], click: () => { bal.st.rel = !bal.st.rel; S3.sound("click"); act("arrest", bal.st.rel ? 1 : 0); say(bal.st.rel ? "释放横梁：看指针摆动的中心" : "止动横梁"); } });
  S3.touch({ name: "bal_beam", groups: ["bal_beam"], drag: (dx, dy, d) => {
    const x = d.point ? d.point.x * 1000 - B0[0] : 170;
    if (Math.abs(x) > 140) { bal.st.nut = Math.round((bal.st.nut + dx * 0.0002) * 1e4) / 1e4; } },
    click: () => look("物理天平 · 指针标尺（看指针左右摆动的中心）", (g, w, h) => drawPointer(g, w, h, bal.st.th)) });
  S3.touch({ name: "bal_scale", groups: ["bal"], click: () => look("物理天平 · 指针标尺（看指针左右摆动的中心）", (g, w, h) => drawPointer(g, w, h, bal.st.th)) });
  S3.touch({ name: "bal_rider", groups: ["bal_rider"], drag: (dx) => { if (bal.st.rel) { bal.st.knocks++; } bal.st.rider = Math.round(Math.max(0, Math.min(1, bal.st.rider + dx * 0.002)) * 1000) / 1000; } });
  for (const side of ["L", "R"]) S3.touch({ name: "bal_pan" + side, groups: ["bal_pan" + side], click: (d) => {
    if (side === "L" && bad("hang") && (!d.point || d.point.y * 1000 > BEAM_Z - 30)) { fix("hang", "把左盘吊架挂回刀口"); return; }
    if (r3.hold === "tube") { if (bal.st.rel) { bal.st.knocks++; M.ev("warn", "横梁没止动就往秤盘上放东西：刀口受冲击"); } bal.st.obj = side; r3.tube = "bal" + side; r3.hold = null; S3.sound("clunk"); say(`圆柱放在${side === "L" ? "左" : "右"}盘；砝码放另一个盘`); return; }
    say("秤盘");
  } });
  wG.forEach((g, i) => { if (g) S3.touch({ name: "w" + i, groups: ["wbox_w" + i], click: () => {
    if (bal.st.rel) { bal.st.knocks++; M.ev("warn", "横梁没止动就加减砝码：刀口受冲击"); say("先止动横梁再加减砝码"); }
    bal.st.w[i] = bal.st.w[i] ? 0 : 1; S3.sound("clunk"); act("w", i);
  } }); });
  // ---------------------------------------------------------------- electronic balance
  S3.touch({ name: "eb_on", groups: ["eb_on"], click: () => { eb.st.on = !eb.st.on; S3.sound("beep"); } });
  S3.touch({ name: "eb_tare", groups: ["eb_tare"], click: () => { if (!eb.st.on) return; eb.st.tare = (eb.st.paper ? root.WQMECH.K.EBAL.PAPER : 0) + (eb.st.obj ? M.sample.mass : 0); S3.sound("beep"); act("tare", 1); say("去皮：显示归零"); } });
  S3.touch({ name: "eb", groups: ["eb"], click: () => {
    if (bad("ebpan")) { fix("ebpan", "把秤盘放正"); return; }
    if (r3.hold === "tube") { eb.st.obj = true; r3.tube = "eb"; r3.hold = null; S3.sound("clunk"); say("圆柱放上电子天平"); return; }
    if (r3.hold === "paper") { eb.st.paper = true; r3.paper = "eb"; r3.hold = null; say("称量纸放上秤盘"); return; }
    say("电子天平：按绿键去皮，红键开关");
  } });
  S3.touch({ name: "paper", groups: ["paper"], click: () => { if (r3.paper === "eb") { if (eb.st.obj) { say("先拿下圆柱"); return; } eb.st.paper = false; r3.paper = "bench"; say("拿下称量纸"); return; } r3.hold = "paper"; say("拿起称量纸：点电子天平秤盘放上去"); } });

  // ---------------------------------------------------------------- learning mode: the next part
  function nextPart() {
    const D = done();
    if (!D.od3 || !D.id3 || !D.h3) return r3.calOn ? (cal.st.clamp ? null : "cal_slide") : r3.hold === "cal" ? "tube" : "cal";
    if (!D.zero || !D.b3) return r3.hold !== "mic" ? "mic" : (r3.mic.ball || !D.zero) ? "mic_thimble" : "sball";
    if (!D.e3) return focusOK() ? "rm_drum" : "rm_focus";
    if (!D.level) return "bal_screw1";
    if (!D.bzero) return bal.st.rel ? "bal_beam" : "bal_arrest";
    if (!D.w1 || !D.w2) return r3.hold === "tube" ? (D.w1 ? "bal_panR" : "bal_panL") : bal.st.obj ? "wbox_w0" : "tube";
    if (!D.e) return !eb.st.paper ? "paper" : !eb.st.obj ? (eb.st.tare ? "tube" : "eb_tare") : null;
    return null;
  }

  // ---------------------------------------------------------------- keep the scene in step with the instruments
  function sync() {
    if (bad("hang")) { bal.st.th = 0; bal.st.om = 0; }
    // caliper slide
    if (G.cal_slide && slide0) G.cal_slide.position.x = slide0.x + (r3.gap - 0) / 1000 * 1;
    // micrometer thimble: out along the axis and turned
    thH.position.x = W(P.MIC[0], P.MIC[1], MICZC).x + r3.mic.rr / 1000;
    thH.rotation.x = -2 * Math.PI * r3.mic.rr / 0.5;
    if (ballG && ball0) { if (r3.mic.ball) { const d = M.sample.ball[mic.st.pos]; ballG.position.copy(ball0).add(mv(MX + 4 + d / 2 - P.BALL[0], P.MIC[1] - P.BALL[1], MICZC - P.BALL_R - P.BALL[2])); } else ballG.position.copy(ball0); }
    // microscope carriage rides the screw
    if (G.rm_carriage && carr0) G.rm_carriage.position.x = carr0.x + (mi.st.r - 18) / 1000 * 2;
    // the balance beam swings about its knife edge
    const phi = -bal.st.th * 4 / 268;
    beamH.rotation.z = -phi;
    if (G.bal_rider && rider0) G.bal_rider.position.x = rider0.x + bal.st.rider * 0.13;
    const panDz = 150 * Math.sin(phi) / 1000;
    if (G.bal_panL) G.bal_panL.position.z = panDz; if (G.bal_panR) G.bal_panR.position.z = -panDz;
    // the tube wherever it was put
    if (tubeG && tube0) {
      const at = { mat: [0, 0, 0], hand: [0, 0, 30], balL: [B0[0] - 150 - P.TUBE[0], B0[1] - P.TUBE[1], P.BAL[2] + 119 - P.TUBE[2]], balR: [B0[0] + 150 - P.TUBE[0], B0[1] - P.TUBE[1], P.BAL[2] + 119 - P.TUBE[2]], eb: [P.EB[0] - P.TUBE[0], P.EB[1] + 5 - P.TUBE[1], P.EB[2] + 73.4 - P.TUBE[2]] }[r3.tube];
      tubeG.position.set(tube0.x + at[0] / 1000, tube0.y + at[1] / 1000, tube0.z + at[2] / 1000 + (r3.tube === "balL" ? panDz : r3.tube === "balR" ? -panDz : 0));
    }
    // weights on the pan opposite the sample
    const wPan = bal.st.obj === "R" ? -1 : 1;
    let k = 0;
    wG.forEach((g, i) => { if (!g || !w0pos[i]) return; if (!bal.st.w[i]) { g.position.copy(w0pos[i]); return; }
      const bx = -560 - 88 + (i % 5) * 44, by = 200 - 24 + Math.floor(i / 5) * 48, tx = B0[0] + wPan * 150 + ((k % 3) - 1) * 28, ty = B0[1] + (Math.floor(k / 3) - 0.5) * 28; k++;
      g.position.set(w0pos[i].x + (tx - bx) / 1000, w0pos[i].y + (ty - by) / 1000, w0pos[i].z + (P.BAL[2] + 116 - (Z + 40)) / 1000 + (wPan > 0 ? -panDz : panDz)); });
    if (paperG && paper0) { if (r3.paper === "eb") paperG.position.set(paper0.x + (P.EB[0] - P.PAPER[0]) / 1000, paper0.y + (P.EB[1] + 5 - P.PAPER[1]) / 1000, paper0.z + 0.0735); else paperG.position.copy(paper0); }
    const v = M.ebal(eb), txt = v == null ? "" : v.toFixed(2) + " g";
    if (txt !== lcdTxt) { lcd.redraw(txt); lcdTxt = txt; }
  }
  // the inset follows the mouse along the vernier
  const inset = RG.host.querySelector(".r3-inset canvas");
  if (inset) inset.addEventListener("pointermove", (e) => { const rc = inset.getBoundingClientRect(); r3.u = Math.max(0, Math.min(1, (e.clientX - rc.left) / rc.width)); });
  // the record: a microscope reading needs the image sharp and the crosshair upright
  const api = { r3, RG, S3, M, focusOK, lookField,
    block(k) {
      if ((k === "e1" || k === "e2") && !focusOK()) return RG.r3.mode === "exam" ? "目镜里看不清" : "显微镜没调焦：转调焦手轮，直到细丝边缘清楚";
      if ((k === "e1" || k === "e2") && bad("cross")) return "竖叉丝和细丝边缘不平行：对不准边缘";
      if ((k === "w1" || k === "w2") && bad("hang")) return "指针不摆：天平有毛病";
      if (k === "e" && bad("ebpan")) return "读数跳来跳去、稳不住";
      return null;
    } };
  root.WQJ1REAL = api;
  return api;
}

const PLUGIN = {
  mount(o) { if (!o.INST.includes("j1_1_3d") || !root.WQMECH || !THREE || !root.WQREAL3D) return; this.P = mount(o); root.WQJ1_1 = { P: this.P }; },
  frame() { /* the 3D room runs its own loop */ },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQJ1_1 = { PLUGIN, drawVernier, drawMic, drawField, drawDrum, drawPointer, P };
})(typeof window !== "undefined" ? window : globalThis);
