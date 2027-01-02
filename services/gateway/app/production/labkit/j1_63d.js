// J1-6 液体黏滞系数（落球法）· 真实实验室（第 220 轮）。
// 两支带水浴夹套的量筒（齿轮油、甘油）：点量筒选用哪支；镊子夹钢球（点培养皿里的 2 / 3 / 4 mm 钢球），点导管口中心放球、点筒口边上是贴壁放；
// 上下拖光电门 A 换深度（B 跟着在它下面 200 mm）；点激光光电门组装上去；恒温水浴拖旋钮设温度、等水温稳定；千分尺量选中的钢球（棘轮）。
// 物理模型不变：mechdyn.js 的 viscometer + mechbench 的 micrometer（obj sball）。两种故障：油里有气泡（时间散）、循环泵没启动（水温上不去）。
(function (root) {
"use strict";
const THREE = root.WQ3D ? root.WQ3D.THREE : null;
const Z = 760, Z0 = Z + 30, H = 400, TOP = Z0 + H, JX = [-250, -90], JY = 80, MICP = [-500, -200, Z], MICZC = Z + 9.6;

function drawTherm(g, w, h, T) {
  g.fillStyle = "#1c2226"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#efeadb"; g.fillRect(w * 0.35, 20, w * 0.3, h - 40);
  const k = (h - 60) / 20, y = (t) => h - 30 - (t - 15) * k;
  g.strokeStyle = "#111"; g.fillStyle = "#111"; g.font = "14px sans-serif"; g.textAlign = "right";
  for (let t = 15; t <= 35; t += 0.5) { const L = t % 5 === 0 ? 30 : t % 1 === 0 ? 20 : 12; g.lineWidth = 1.1; g.beginPath(); g.moveTo(w * 0.35, y(t)); g.lineTo(w * 0.35 + L, y(t)); g.stroke(); if (t % 5 === 0) g.fillText(String(t), w * 0.34, y(t) + 5); }
  g.fillStyle = "#c62828"; g.fillRect(w * 0.5 - 3, y(T), 6, h - 30 - y(T));
  g.fillStyle = "#cfd6da"; g.textAlign = "center"; g.fillText("温度计（℃，自己读）", w / 2, h - 8);
}
function drawLaser(g, w, h, M, s) {
  const D = root.WQMECHDYN, V = D.K.VIS, R = s.run; g.fillStyle = "#1c2226"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#f4f6f7"; g.fillRect(40, 20, w - 60, h - 70);
  const X = (d) => 40 + d / 0.16 * (w - 60), vt = D.vis.vt(M, s), Y = (v) => h - 50 - v / (vt * 1.6) * (h - 90);
  g.strokeStyle = "#999"; g.beginPath(); g.moveTo(40, Y(vt)); g.lineTo(w - 20, Y(vt)); g.stroke();
  g.fillStyle = "#1565c0";
  if (R) for (let i = 1; i < V.LASER.length; i++) if (R.t >= R.laser[i]) { const d = (V.LASER[i] + V.LASER[i - 1]) / 2, v = (V.LASER[i] - V.LASER[i - 1]) / (R.laser[i] - R.laser[i - 1]); g.beginPath(); g.arc(X(d), Y(v), 5, 0, 7); g.fill(); }
  g.fillStyle = "#cfd6da"; g.font = "13px sans-serif"; g.textAlign = "center";
  g.fillText("激光光电门组：各段平均速度 – 深度（虚线 = 最后的匀速）", w / 2, h - 28); g.fillText("深度 0 → 160 mm", w / 2, h - 10);
}

function mount(o) {
  const { B, act } = o, M = B.mech, RL = root.WQREAL3D, D = root.WQMECHDYN;
  const vm = M.ofType("viscometer")[0], s = vm.st, mic = M.ofType("micrometer")[0], KV = D.K.VIS;
  const rnd = root.WQMECH.mulberry32(((B.seed || 1) * 53) ^ 0x2366);
  const r3 = { pick: false, hold: null, mic: { rr: 2.5, ball: false }, setT: s.T, Tact: s.T };
  const RG = RL.rig(o, {
    key: 0x16,
    views: { all: { eye: [500, -1150, 1400], at: [-50, 40, 950] }, jar: { eye: [-120, -520, 1150], at: [-200, 80, 1050] },
      top: { eye: [-180, -260, 1380], at: [-250, 80, 1280] }, dish: { eye: [170, -430, 960], at: [130, -180, 770] },
      bath: { eye: [380, -300, 1000], at: [330, 100, 880] }, mic: { eye: [-440, -380, 880], at: [-470, -200, 775] } },
    walk: [["all", "全景"], ["jar", "量筒与光电门"], ["top", "导管口"], ["dish", "钢球"], ["mic", "千分尺"], ["bath", "恒温水浴与计时器"]],
    faults: {
      bubble: "齿轮油里有气泡：同样的球，几次落下的时间对不上",
      pump: "恒温水浴的循环泵没启动：设了温度，水温却不动",
    },
    busy: () => !!s.run,
    next: () => nextPart(),
    frame: (dt) => sync(dt),
  });
  const { S3, G, say, bad, fix, look, unlook } = RG;
  const W = S3.W, mv = (x, y, z) => new THREE.Vector3(x / 1000, y / 1000, z / 1000);
  const done = () => (root.WQLAB && root.WQLAB.st && root.WQLAB.st.done) || {};
  const stable = () => Math.abs(r3.Tact - r3.setT) < 0.05;
  // ---------------------------------------------------------------- which tube, the ball, the drop
  function drop(wall) {
    if (!r3.pick) { say("先用镊子从培养皿里夹一个钢球"); return; }
    s.wall = wall; D.vis.drop(M, vm); r3.pick = false; act("drop");
    const R = s.run;
    if (bad("bubble") && s.liq === "gear") { const k = 1 + (rnd() - 0.3) * 0.08; R.tB = R.tA + (R.tB - R.tA) * k; }
    S3.sound("click"); say(wall ? "贴着管壁放下去了" : `从导管口中心放下 ${[2, 3, 4][s.ball]} mm 钢球`);
    if (s.laser) look("激光光电门组 · 速度随深度", (g, w, h) => drawLaser(g, w, h, M, s), "laser");
  }
  for (const k of [1, 2]) S3.touch({ name: "jar" + k, groups: ["jar" + k, "oil" + k], click: (d) => {
    const liq = k === 1 ? "gear" : "gly";
    const p = d.point ? [d.point.x * 1000, -d.point.z * 1000, d.point.y * 1000] : null;
    if (p && p[2] > TOP + 50 && s.liq === liq) { drop(Math.hypot(p[0] - JX[k - 1], p[1] - JY) > 7); return; }
    if (k === 1 && bad("bubble") && s.liq === "gear") { fix("bubble", "静置让气泡浮出，用玻璃棒挑掉液面的泡"); return; }
    if (s.liq !== liq) { s.liq = liq; s.run = null; act("liq", liq); say(k === 1 ? "换到齿轮油量筒：光电门夹到这支上" : "换到甘油量筒：光电门夹到这支上"); }
    else say("点导管口放球（中心）；点筒口边上是贴壁放");
  } });
  for (const q of [0, 1, 2]) S3.touch({ name: "bs" + q, groups: ["bs" + q], click: () => {
    s.ball = q; s.run = null; act("ball", q);
    if (r3.hold === "mic") { r3.mic.ball = true; mic.st.pos = (r3.mic.ballq === q ? (mic.st.pos + 1) % 3 : 0); r3.mic.ballq = q; mic.st.mode = "open"; r3.mic.rr = Math.max(r3.mic.rr, q + 4); say(`千分尺夹 ${[2, 3, 4][q]} mm 钢球（方向 ${mic.st.pos + 1}）：拧微分筒，快接触时改拧棘轮`); return; }
    r3.pick = true; say(`镊子夹起一个 ${[2, 3, 4][q]} mm 钢球：点导管口放下去`);
  } });
  S3.touch({ name: "gateA", groups: ["gateA", "gateB"], drag: (dx, dy, d) => { d.acc = (d.acc || 0) + dy; while (Math.abs(d.acc) >= 30) { const st = Math.sign(d.acc); d.acc -= 30 * st; s.ai = Math.max(0, Math.min(2, s.ai + st)); s.run = null; act("gateA", s.ai); say(`光电门 A 移到液面下 ${KV.AS[s.ai] * 1000} mm，B 在它下面 200 mm`); } } });
  S3.touch({ name: "laser", groups: ["laser"], click: () => { s.laser = !s.laser; s.run = null; act("laser", s.laser); if (!s.laser) unlook(); say(s.laser ? "换上激光光电门组：一串激光头记下小球过每一道的时刻" : "换回两道光电门"); } });
  // ---------------------------------------------------------------- the water bath
  let knobAcc = 0;
  S3.touch({ name: "bath_knob", groups: ["bath_knob"], drag: (dx) => { knobAcc += dx; while (Math.abs(knobAcc) >= 40) { const st = Math.sign(knobAcc); knobAcc -= 40 * st; r3.setT = Math.max(20, Math.min(35, r3.setT + 5 * st)); S3.sound("click"); act("T", r3.setT); say(`水浴设定 ${r3.setT} ℃：等水温稳定再测`); } } });
  S3.touch({ name: "bath_power", groups: ["bath_power"], click: () => { if (!fix("pump", "重新启动循环泵")) say("循环泵在转"); } });
  S3.touch({ name: "th", groups: ["th", "th_col"], click: () => look("插在齿轮油里的温度计", (g, w, h) => drawTherm(g, w, h, r3.Tact), "therm") });
  S3.touch({ name: "timer_key1", groups: ["timer_key0", "timer_key1", "timer_key2"], click: () => { s.run = null; S3.sound("beep"); say("计时器清零"); } });
  // ---------------------------------------------------------------- micrometer (the selected ball)
  const MX = MICP[0];
  function turnMic(dmm, ratchet) {
    if (r3.hold !== "mic") { say("先拿起千分尺"); return; }
    const c = r3.mic.ball ? M.sample.sb[s.ball][mic.st.pos] + mic.st.zero : mic.st.zero;
    let rr = r3.mic.rr + dmm;
    if (rr <= c) {
      if (ratchet) { if (mic.st.mode === "open" || !mic.st.ratchet) S3.sound("ratchet"); rr = c; mic.st.ratchet = true; }
      else { rr = c - (r3.mic.ball ? root.WQMECH.K.MIC.SQUEEZE : 0); if (r3.mic.ball) { mic.st.ratchet = false; mic.st.squeezed = true; } }
      mic.st.mode = r3.mic.ball ? "ball" : "zero";
      look(r3.mic.ball ? "千分尺 · 钢球直径读数（自己读）" : "千分尺 · 零点读数（可能是负的）", (g, w, h) => root.WQJ1_1.drawMic(g, w, h, M.micR(mic)), "mic");
    } else { mic.st.mode = "open"; mic.st.ratchet = true; }
    r3.mic.rr = Math.min(25, rr);
  }
  S3.touch({ name: "mic", groups: ["mic"], click: () => { if (r3.hold === "mic") { r3.hold = null; r3.mic.ball = false; mic.st.mode = "open"; unlook(); say("千分尺放下"); return; } r3.hold = "mic"; say("拿起千分尺：先拧棘轮读零点；再点培养皿里的钢球夹住量"); } });
  S3.touch({ name: "mic_thimble", groups: ["mic_thimble"], down: (d) => { d.ratchet = d.ratchet != null ? d.ratchet : !!(d.point && d.point.x * 1000 > MX + 81 + r3.mic.rr); }, drag: (dx, dy, d) => turnMic(dx * 0.004, !!d.ratchet) });

  // ---------------------------------------------------------------- scene
  const home = {}; for (const n of ["gateA", "gateB", "laser"]) if (G[n]) home[n] = G[n].position.clone();
  const put = (n, dx, dy, dz) => { if (G[n] && home[n]) G[n].position.copy(home[n]).add(mv(dx, dy, dz)); };
  const thP = (() => { const g = new THREE.Group(); g.position.copy(W(MICP[0], MICP[1], MICZC)); S3.scene.add(g); if (G.mic_thimble) g.attach(G.mic_thimble); return g; })();
  const ballM = new THREE.Mesh(new THREE.SphereGeometry(0.002, 16, 12), new THREE.MeshStandardMaterial({ color: 0xdadde0, metalness: 1, roughness: 0.2 }));
  S3.scene.add(ballM);
  const bubbles = new THREE.Group(); S3.scene.add(bubbles);
  for (let k = 0; k < 14; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.0008 + 0.0008 * rnd(), 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
    b.position.copy(W(JX[0] + (rnd() - 0.5) * 30, JY + (rnd() - 0.5) * 30, Z0 + 20 + rnd() * (H - 40))); bubbles.add(b); }
  const lcd = RL.panel(0.1, 0.032, 2600, (c, w, h, t) => { c.fillStyle = "#0b120e"; c.fillRect(0, 0, w, h); if (!t) return; c.fillStyle = "#7dff6e"; c.font = `bold ${Math.round(h * 0.34)}px monospace`; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t[0], w * 0.04, h * 0.3); c.fillText(t[1], w * 0.04, h * 0.74); });
  lcd.mesh.position.copy(W(80 - 34, 230 - 83.2, Z + 61)); S3.scene.add(lcd.mesh);
  const bath = RL.panel(0.12, 0.034, 2600, (c, w, h, t) => { c.fillStyle = "#0b120e"; c.fillRect(0, 0, w, h); if (!t) return; c.fillStyle = "#ffb74d"; c.font = `bold ${Math.round(h * 0.34)}px monospace`; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t[0], w * 0.05, h * 0.3); c.fillText(t[1], w * 0.05, h * 0.74); });
  bath.mesh.position.copy(W(330 - 120 + 24 + 60, 170 - 110 - 3.2, Z + 110)); S3.scene.add(bath.mesh);
  let lk = "", bk = "";
  function sync(dt) {
    const d = Math.min(0.1, dt || 0.016);
    if (!bad("pump")) { const e = r3.setT - r3.Tact; r3.Tact += Math.sign(e) * Math.min(Math.abs(e), 0.5 * d); }
    if (stable() && s.T !== r3.setT) { s.T = r3.setT; s.run = null; }
    const jx = s.liq === "gear" ? JX[0] : JX[1], shift = jx - JX[0];
    const zA = TOP - KV.AS[s.ai] * 1000;
    put("gateA", shift, 0, zA - (TOP - 100)); put("gateB", shift, 0, zA - (TOP - 100));
    put("laser", s.laser ? jx - 70 - (-412) : 0, s.laser ? JY - 90 - 68 : 0, 0);
    bubbles.visible = bad("bubble");
    const R = s.run;
    ballM.visible = !!R;
    if (R) { const dep = D.vis.depth(M, s) * 1000, rb = [1.0, 1.5, 2.0][R.ball]; ballM.scale.setScalar(rb / 2); ballM.position.copy(W(jx + (R.wall ? 18.5 - rb : 0), JY, TOP - dep)); }
    thP.position.x = W(MICP[0], MICP[1], MICZC).x + r3.mic.rr / 1000;
    thP.rotation.x = -2 * Math.PI * r3.mic.rr / 0.5;
    const t = R && !s.laser && R.t >= R.tB ? (R.tB - R.tA).toFixed(3) : R && !s.laser && R.t >= R.tA ? (R.t - R.tA).toFixed(3) : "0.000";
    const L1 = s.laser ? "LASER  x8" : `A-B  ${s.liq === "gear" ? "GEAR" : "GLY "}`, L2 = s.laser ? (R && R.done ? "DONE" : R ? "RUN" : "READY") : `t = ${t} s`, key = L1 + L2;
    if (key !== lk) { lcd.redraw([L1, L2]); lk = key; }
    const bt = [`SET ${r3.setT.toFixed(1)} C`, `T   ${r3.Tact.toFixed(1)} C`], bk2 = bt.join();
    if (bk2 !== bk) { bath.redraw(bt); bk = bk2; }
  }
  function nextPart() {
    const Dn = done();
    if (!Dn.zero) return r3.hold !== "mic" ? "mic" : "mic_thimble";
    if (!Dn.bd2) return r3.hold !== "mic" ? "mic" : r3.mic.ball && mic.st.mode === "open" ? "mic_thimble" : "bs" + s.ball;
    const dropAt = () => (r3.pick ? "jar" + (s.liq === "gear" ? 1 : 2) : "bs" + s.ball);
    if (!Dn.near) return s.ai !== 0 ? "gateA" : dropAt();
    if (!Dn.wall) return dropAt();
    if (!Dn.laser) return !s.laser ? "laser" : dropAt();
    if (!Dn.f2) return s.laser ? "laser" : s.ai === 0 ? "gateA" : s.liq !== "gear" ? "jar1" : dropAt();
    if (!Dn.f30) return r3.setT !== 30 ? "bath_knob" : stable() ? dropAt() : null;
    if (!Dn.fg) return r3.setT !== 20 ? "bath_knob" : s.liq !== "gly" ? "jar2" : dropAt();
    return null;
  }
  const api = { r3, RG, S3, M, stable, drop,
    block(k) {
      if (k === "ft" && !stable()) return RG.r3.mode === "exam" ? "温度不对" : "水温还没稳定到设定值：等水浴显示的温度和设定一致再测";
      return null;
    } };
  root.WQJ1REAL = api;
  return api;
}

const PLUGIN = {
  mount(o) { if (!o.INST.includes("j1_6_3d") || !root.WQMECH || !THREE || !root.WQREAL3D) return; this.P = mount(o); root.WQJ1_6 = { P: this.P }; },
  frame() { /* the 3D room runs its own loop */ },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQJ1_6 = { PLUGIN, drawTherm, drawLaser };
})(typeof window !== "undefined" ? window : globalThis);
