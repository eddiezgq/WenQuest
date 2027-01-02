// J1-9 凯特可逆摆 · 真实实验室（第 220 轮）。
// 落地支架上的可逆摆：拉开放手（拖得短约 2°，拖得长约 10°）、点摆杆换正挂 / 倒挂、点刀承放正刀口、拖活动摆锤粗调、拖它下面的细调环微调；
// 平放到台上的单刀口支座上找重心（近看杆上刻度）；数显测高仪的滑座点两下：对上刀口清零、对下刀口读 L；计时器预置、开始、复位。
// 物理模型不变：mechdyn.js 的 kater。三种故障：光电门没对准（计时器不走）、刀承玛瑙面脏（摆很快停，数不满）、活动摆锤锁紧螺钉松（一换挂法摆锤就往下滑）。
(function (root) {
"use strict";
const THREE = root.WQ3D ? root.WQ3D.THREE : null;
const Z = 760, FX = -350, FY = 80, AX = FY - 40, KZ = 2105, HX = FX + 280;
const KST = [160, -260, Z + 66];                 // the single knife edge on the bench

function drawRod(g, w, h, zc) {
  // the scale on the bar (mm from the top end) where it rests on the knife edge
  g.fillStyle = "#1c2226"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#ece6d4"; g.fillRect(10, h * 0.3, w - 20, h * 0.3);
  const span = 40, k = (w - 20) / span, c = zc * 1000, X = (mm) => w / 2 + (mm - c) * k;
  g.strokeStyle = "#111"; g.fillStyle = "#111"; g.textAlign = "center"; g.font = "15px sans-serif";
  for (let mm = Math.floor(c - span / 2); mm <= c + span / 2; mm++) { const L = mm % 10 === 0 ? 0.6 : mm % 5 === 0 ? 0.42 : 0.26; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(X(mm), h * 0.3); g.lineTo(X(mm), h * 0.3 + h * 0.3 * L); g.stroke(); if (mm % 10 === 0) g.fillText(String(mm), X(mm), h * 0.27); }
  g.fillStyle = "#5b6268"; g.beginPath(); g.moveTo(w / 2, h * 0.62); g.lineTo(w / 2 - 22, h * 0.9); g.lineTo(w / 2 + 22, h * 0.9); g.closePath(); g.fill();
  g.fillStyle = "#cfd6da"; g.font = "13px sans-serif"; g.fillText("摆杆平放在刀口上刚好平衡：读刀口对着的刻度（mm，从杆的上端量起）", w / 2, h - 12);
}

function mount(o) {
  const { B, act } = o, M = B.mech, RL = root.WQREAL3D, D = root.WQMECHDYN;
  const kat = M.ofType("kater")[0], s = kat.st, KK = D.K.KAT;
  const rnd = root.WQMECH.mulberry32(((B.seed || 1) * 131) ^ 0x2399);
  const r3 = { hg: 0 };
  const RG = RL.rig(o, {
    key: 0x19,
    views: { all: { eye: [1100, -2600, 1700], at: [-100, 0, 1200] }, top: { eye: [-120, -480, 2250], at: [-350, 40, 2110] },
      bob: { eye: [-120, -700, 1500], at: [-350, 40, 1400] }, gate: { eye: [-160, -520, 1150], at: [-350, 40, 1020] },
      bench: { eye: [520, -900, 1250], at: [350, -150, 800] }, hg: { eye: [60, -520, 2150], at: [-70, 40, 2100] } },
    walk: [["all", "全景"], ["top", "刀口与刀承"], ["bob", "摆锤"], ["gate", "光电门"], ["hg", "测高仪"], ["bench", "计时器与刀口支座"]],
    faults: {
      pgmiss: "光电门没对准摆杆下端：开始计时后数字不走",
      bearing: "刀承玛瑙面上有脏东西：摆几下就停了，数不满预置的周期",
      masslock: "活动摆锤锁紧螺钉松了：一换挂法，摆锤就往下滑一点",
    },
    busy: () => s.cnt.state !== "idle" || s.zm !== KK.ZM0 || s.edge !== 1,
    next: () => nextPart(),
    frame: () => sync(),
  });
  const { S3, G, say, bad, fix, look, unlook } = RG;
  const W = S3.W;
  const done = () => (root.WQLAB && root.WQLAB.st && root.WQLAB.st.done) || {};
  const stop = () => { s.swinging = false; s.cnt.state = "idle"; };

  // ---------------------------------------------------------------- the pendulum: swing, flip, square the knife edge
  S3.touch({ name: "pend", groups: ["pend", "mass_big"],
    down: (d) => { d.sum = 0; }, drag: (dx, dy, d) => { d.sum = (d.sum || 0) + Math.abs(dx); },
    up: (d) => { if (!d.sum || s.bal) return; const big = d.sum > 150; Object.assign(s, { big, swinging: true, phase0: M.t }); s.cnt.state = "idle"; if (big) s.sawBig = true;
      act("kswing", big ? 10 : 2); say(big ? "拉开约 10° 放手" : "拉开约 2° 放手：小角度摆动"); },
    click: () => {
      if (s.bal) { say("摆平放在刀口支座上：点支座挂回去"); return; }
      s.edge = 3 - s.edge; stop(); s.askew = s.askew || rnd() < 0.3;
      if (bad("masslock")) s.zm = Math.round(Math.min(KK.ZMAX, s.zm + (s.edge === 2 ? 0.002 : -0.002)) * 1e4) / 1e4;
      S3.sound("clunk"); act("edge", s.edge); say(s.edge === 1 ? "换成正挂：上刀口落在刀承上" : "换成倒挂：下刀口落在刀承上（看看刀口正不正）");
    } });
  S3.touch({ name: "bearing", groups: ["frame"], click: (d) => {
    const z = d.point ? d.point.y * 1000 : KZ;
    if (Math.abs(z - KZ) > 80) { say("支架"); return; }
    if (s.askew) { s.askew = false; s.cnt.state = "idle"; S3.sound("click"); act("square"); say("刀口放正：刀刃和刀承垂直，落在玛瑙面中间"); return; }
    if (fix("bearing", "擦净刀承玛瑙面")) return;
    say("刀口是正的");
  } });
  S3.touch({ name: "mass_mov", groups: ["mass_mov"], drag: (dx) => { s.zm = Math.round(Math.max(KK.ZMIN, Math.min(KK.ZMAX, s.zm + dx * 0.0005)) * 1e4) / 1e4; stop(); act("zm", s.zm); },
    click: () => { if (!fix("masslock", "拧紧活动摆锤的锁紧螺钉")) say(`活动摆锤离上端 ${(s.zm * 1000).toFixed(1)} mm：上下拖粗调，拖下面的细调环微调`); } });
  S3.touch({ name: "mass_fine", groups: ["mass_fine"], drag: (dx) => { s.zm = Math.round(Math.max(KK.ZMIN, Math.min(KK.ZMAX, s.zm + dx * 0.00001)) * 1e4) / 1e4; stop(); act("zm", s.zm); } });
  S3.touch({ name: "kstand", groups: ["kstand"], click: () => {
    s.bal = !s.bal; stop(); act("bal", s.bal);
    if (s.bal) { say("摆取下来平放在单刀口上，挪到刚好平衡：读刀口对着的刻度"); look("找重心 · 杆上刻度（自己读，估读到 0.5 mm）", (g, w, h) => drawRod(g, w, h, D.kat.geo(s).zc), "rod"); }
    else { unlook(); say("摆挂回支架"); }
  } });
  S3.touch({ name: "pg", groups: ["pg"], drag: (dx) => { if (Math.abs(dx) > 20 && !fix("pgmiss", "挪正光电门，让摆杆下端从门缝中间过")) say("光电门已经对准了"); } });
  // ---------------------------------------------------------------- the height gauge: zero on the upper knife edge, read on the lower
  S3.touch({ name: "hg_slide", groups: ["hg_slide", "hg"], click: () => {
    if (s.bal) { say("先把摆挂回去"); return; }
    r3.hg = (r3.hg + 1) % 3; act("hg", r3.hg);
    say(["测高仪滑座退开", "滑座的测量爪对准刀承上的刀刃，按清零", "滑座下移，对准下面那个刀口的刀刃：显示的就是刀口间距 L"][r3.hg]);
  } });
  // ---------------------------------------------------------------- timer
  S3.touch({ name: "timer_key0", groups: ["timer_key0"], click: () => { const c = s.cnt; c.N = c.N === 10 ? 20 : c.N === 20 ? 50 : 10; c.state = "idle"; S3.sound("beep"); act("N", c.N); say(`预置 ${c.N} 个周期`); } });
  S3.touch({ name: "timer_key1", groups: ["timer_key1"], click: () => { const c = s.cnt; c.state = "count"; c.t0 = M.t; c.T = D.kat.period(s); c.key = s.key(); S3.sound("beep"); act("count"); say("开始计时"); } });
  S3.touch({ name: "timer_key2", groups: ["timer_key2"], click: () => { s.cnt.state = "idle"; S3.sound("beep"); say("计时器复位"); } });
  const step0 = M.step.bind(M);
  M.step = (dt) => { step0(dt);
    const c = s.cnt;
    if (c.state === "count" && (bad("pgmiss") || !s.swinging || s.bal || (bad("bearing") && M.t - s.phase0 > 12))) c.t0 = M.t;
    if (bad("bearing") && s.swinging && M.t - s.phase0 > 16) s.swinging = false;
  };

  // ---------------------------------------------------------------- scene
  const outer = new THREE.Group(); outer.position.copy(W(FX, AX, KZ)); S3.scene.add(outer);
  const inner = new THREE.Group(); inner.position.copy(W(FX, AX, KZ)); S3.scene.add(inner);
  for (const n of ["pend", "mass_big", "mass_mov", "mass_fine"]) if (G[n]) inner.attach(G[n]);
  S3.scene.remove(inner); outer.add(inner); inner.position.set(0, 0, 0);
  const mov0 = G.mass_mov ? G.mass_mov.position.clone() : null, fine0 = G.mass_fine ? G.mass_fine.position.clone() : null;
  const slide0 = G.hg_slide ? G.hg_slide.position.clone() : null;
  const lcd = RL.panel(0.1, 0.032, 2600, (c, w, h, t) => { c.fillStyle = "#0b120e"; c.fillRect(0, 0, w, h); if (!t) return; c.fillStyle = "#7dff6e"; c.font = `bold ${Math.round(h * 0.34)}px monospace`; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t[0], w * 0.04, h * 0.3); c.fillText(t[1], w * 0.04, h * 0.74); });
  lcd.mesh.position.copy(W(416, -50 - 83.2, Z + 61)); S3.scene.add(lcd.mesh);
  const hgd = RL.panel(0.042, 0.026, 1400, (c, w, h, t) => { c.fillStyle = "#0b120e"; c.fillRect(0, 0, w, h); if (!t) return; c.fillStyle = "#ff5a44"; c.font = `bold ${Math.round(h * 0.6)}px monospace`; c.textAlign = "right"; c.textBaseline = "middle"; c.fillText(t, w * 0.95, h * 0.55); });
  S3.scene.add(hgd.mesh);
  let lcdKey = "", hgKey = "";
  function sync() {
    const Tp = D.kat.period(s), age = M.t - s.phase0;
    const decay = bad("bearing") ? Math.exp(-age / 5) : 1;
    const th = s.swinging && !s.bal ? (s.big ? 10 : 2) * Math.PI / 180 * decay * Math.sin(2 * Math.PI * age / Tp) : 0;
    if (s.bal) {
      const zc = D.kat.geo(s).zc, a = 0.15 - zc;
      inner.rotation.set(0, 0, 0); inner.position.set(0, 0, 0);
      outer.rotation.set(0, 0, -Math.PI / 2);
      outer.position.copy(W(KST[0], KST[1], KST[2] + 14)).sub(new THREE.Vector3(a, 0, 0));
    } else {
      outer.position.copy(W(FX, AX, KZ));
      outer.rotation.set(0, s.askew ? 0.05 + 0.02 * Math.sin(M.t * 3) : 0, -th);
      inner.rotation.set(0, 0, s.edge === 2 ? Math.PI : 0);
      inner.position.set(0, s.edge === 2 ? -s.L : 0, 0);
    }
    if (G.mass_mov && mov0) G.mass_mov.position.y = mov0.y - (s.zm - KK.ZM0);
    if (G.mass_fine && fine0) G.mass_fine.position.y = fine0.y - (s.zm - KK.ZM0);
    // the height gauge slide
    const zS = [KZ + 60, KZ, KZ - s.L * 1000][r3.hg];
    if (G.hg_slide && slide0) G.hg_slide.position.z = slide0.z + (zS - KZ) / 1000;      // a group under the world group: model coordinates
    hgd.mesh.position.copy(W(HX - 3, AX - 31.5, zS - 7));
    const ht = r3.hg === 0 ? "" : (r3.hg === 1 ? 0 : s.L * 1000).toFixed(2), hk = ht;
    if (hk !== hgKey) { hgd.redraw(ht); hgKey = hk; }
    const c = s.cnt, now = M.t, n = c.state === "count" ? Math.min(c.N, Math.floor((now - c.t0) / c.T)) : c.state === "done" ? c.N : 0;
    const t = c.state === "count" ? Math.min(now - c.t0, c.N * c.T) : c.state === "done" ? c.total : 0, key = `${c.N}${n}${t.toFixed(3)}`;
    if (key !== lcdKey) { lcd.redraw([`P=${String(c.N).padStart(2, "0")}   n=${String(n).padStart(2, "0")}`, `t = ${t.toFixed(3)} s`]); lcdKey = key; }
  }
  function nextPart() {
    const Dn = done(), c = s.cnt;
    const run = (edge) => (s.bal ? "kstand" : s.edge !== edge ? "pend" : s.askew && Dn.square ? "frame" : !s.swinging || s.big ? "pend" : c.state === "idle" ? "timer_key1" : null);
    if (!Dn.askew) return !s.swinging ? "pend" : c.state === "idle" ? "timer_key1" : null;
    if (!Dn.square) return "frame";
    if (!Dn.big) return "pend";
    if (!Dn.t1) return run(1);
    if (!Dn.t2) return run(2);
    if (!Dn.adjust) return c.state === "done" ? "mass_mov" : run(s.edge);
    if (!Dn.t50) return c.N !== 50 ? "timer_key0" : run(s.edge);
    if (!Dn.zc) return s.bal ? null : "kstand";
    if (!Dn.lk) return s.bal ? "kstand" : r3.hg !== 2 ? "hg_slide" : null;
    return null;
  }
  const api = { r3, RG, S3, M,
    block(k) {
      if (k === "lk" && r3.hg !== 2) return RG.r3.mode === "exam" ? "测高仪没对好" : "测高仪滑座先对准上刀口清零，再对准下刀口读数";
      return null;
    } };
  root.WQJ1REAL = api;
  return api;
}

const PLUGIN = {
  mount(o) { if (!o.INST.includes("j1_9_3d") || !root.WQMECH || !THREE || !root.WQREAL3D) return; this.P = mount(o); root.WQJ1_9 = { P: this.P }; },
  frame() { /* the 3D room runs its own loop */ },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQJ1_9 = { PLUGIN, drawRod };
})(typeof window !== "undefined" ? window : globalThis);
