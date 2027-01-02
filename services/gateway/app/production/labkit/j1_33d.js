// J1-3 转动惯量（三线摆、扭摆）· 真实实验室（第 220 轮）。
// 三线摆：拧地脚螺丝调平（下盘上的水准仪）、拨上盘扳手起摆（轻拨约 3°，用力拨约 12° 还会晃）、圆环和小圆柱亲手放到下盘上；
// 扭摆：换载物（空盘、标准圆柱、实心球、细杆 + 滑块），转开放手；光电计时器两路（预置周期数、开始、切换通道）、电子秒表。
// 物理模型不变：mechdyn.js 的 trifilar / torsion。四种故障：一根悬线长度不对（底座调平了下盘还是斜）、三线摆光电门没对准挡杆、
// 扭摆光电门没对准挡片、扭摆载物盘固定螺钉松（每次测的时间对不上）。
(function (root) {
"use strict";
const THREE = root.WQ3D ? root.WQ3D.THREE : null;
const Z = 760, CX = -330, CY = 40, ZU = Z + 755, ZL = ZU - 512, TX = 330, TY = 60;
const SCREW_A = [90, 210, 330].map((a) => a * Math.PI / 180);

function mount(o) {
  const { B, act } = o, M = B.mech, RL = root.WQREAL3D, D = root.WQMECHDYN;
  const tri = M.ofType("trifilar")[0], tor = M.ofType("torsion")[0], KT = D.K.TRI, KO = D.K.TOR;
  const rnd = root.WQMECH.mulberry32(((B.seed || 1) * 97) ^ 0x2333);
  const r3 = { lvl: [0, 1, 2].map(() => (rnd() - 0.5) * 3), ch: "tri", drag: 0 };
  const RG = RL.rig(o, {
    key: 0x13,
    views: { all: { eye: [700, -1500, 1700], at: [-50, 40, 1050] }, tri: { eye: [-250, -750, 1250], at: [-330, 40, 1050] },
      disc: { eye: [-200, -420, 1180], at: [-330, 40, 1003] }, base: { eye: [-250, -560, 1000], at: [-330, 60, 790] },
      tor: { eye: [420, -420, 1060], at: [330, 60, 900] }, timer: { eye: [60, -150, 960], at: [20, 170, 820] } },
    walk: [["all", "全景"], ["tri", "三线摆"], ["disc", "下盘"], ["base", "底座"], ["tor", "扭摆"], ["timer", "计时器与秒表"]],
    faults: {
      tilt: "一根悬线长度不对：底座调平了，下盘上的水准泡还是偏",
      tripg: "三线摆光电门没对准挡杆：开始计时后数字不走",
      torpg: "扭摆光电门没对准挡片：开始计时后数字不走",
      torscrew: "扭摆载物盘固定螺钉松了：同样的摆，每次测出的时间对不上",
    },
    busy: () => tri.st.cnt.state !== "idle" || tor.st.cnt.state !== "idle" || tri.st.obj !== "disc" || tor.st.obj !== "tray",
    next: () => nextPart(),
    frame: () => sync(),
  });
  const { S3, G, say, bad, fix, look } = RG;
  const W = S3.W;
  const done = () => (root.WQLAB && root.WQLAB.st && root.WQLAB.st.done) || {};

  // ---------------------------------------------------------------- level: three foot screws tilt the stand; the lower disc shows it
  const tiltOf = () => { const l = r3.lvl; let x = (l[1] - l[2]) / 294, y = (l[0] - (l[1] + l[2]) / 2) / 255; if (bad("tilt")) { x += 0.006; } return { x, y }; };
  const levelOK = () => { const t = tiltOf(); return Math.hypot(t.x, t.y) < 0.0012; };
  const screws = ["tri_screw1", "tri_screw2", "tri_screw3"];
  screws.forEach((g, k) => S3.touch({ name: g, groups: [g], drag: (dx) => { r3.lvl[k] = Math.max(-4, Math.min(4, r3.lvl[k] + dx * 0.01)); } }));
  // ---------------------------------------------------------------- start the swing with the lever on the upper disc
  const stopTri = () => { tri.st.swinging = false; tri.st.cnt.state = "idle"; };
  const stopTor = () => { tor.st.swinging = false; tor.st.cnt.state = "idle"; };
  S3.touch({ name: "tri_upper", groups: ["tri_upper"],
    down: (d) => { d.sum = 0; },
    drag: (dx, dy, d) => { d.sum = (d.sum || 0) + Math.abs(dx); },
    up: (d) => { if (!d.sum) return; const big = d.sum > 150; Object.assign(tri.st, { big, swinging: true, phase0: M.t }); tri.st.cnt.state = "idle"; if (big) tri.st.sawBig = true;
      act("swing", big ? 12 : 3); say(big ? "用力拨：摆角约 12°，下盘还左右晃" : "轻拨扳手：下盘开始小角度扭摆（约 3°）"); },
    click: (d) => { if (d.point && Math.hypot(d.point.x * 1000 - CX, -d.point.z * 1000 - CY) < 14 && fix("tilt", "调线长旋钮，把那根悬线调到一样长")) return; say("拨一下扳手让下盘扭摆：拨得轻，摆角小"); } });
  // ---------------------------------------------------------------- what is on the lower disc
  S3.touch({ name: "ring_s", groups: ["ring_s"], click: () => {
    if (tri.st.swinging) { say("先让下盘停下再放东西"); stopTri(); }
    if (tri.st.obj === "cyl") { say("先把小圆柱拿下来"); return; }
    tri.st.obj = tri.st.obj === "ring" ? "disc" : "ring"; stopTri(); S3.sound("clunk"); act("obj", tri.st.obj); say(tri.st.obj === "ring" ? "圆环放在下盘上，圆心对准轴" : "圆环拿下来");
  } });
  for (const g of ["tc1", "tc2"]) S3.touch({ name: g, groups: [g], click: () => {
    if (tri.st.swinging) { say("先让下盘停下"); stopTri(); }
    if (tri.st.obj === "ring") { say("先把圆环拿下来"); return; }
    if (tri.st.obj !== "cyl") { tri.st.obj = "cyl"; tri.st.xi = 0; say(`两个小圆柱对称插在下盘的孔里：离轴 ${KT.XS[0] * 100} cm`); }
    else if (tri.st.xi < KT.XS.length - 1) { tri.st.xi++; say(`两个小圆柱外移到离轴 ${KT.XS[tri.st.xi] * 100} cm`); }
    else { tri.st.obj = "disc"; tri.st.xi = 0; say("小圆柱拿下来"); }
    stopTri(); S3.sound("clunk"); act("xi", tri.st.obj === "cyl" ? tri.st.xi : -1);
  } });
  // ---------------------------------------------------------------- torsion pendulum
  const TOBJ = { tcyl: "cyl", tsph: "sphere", rod_s: "rod" };
  for (const g of Object.keys(TOBJ)) S3.touch({ name: g, groups: g === "rod_s" ? ["rod_s"] : [g], click: () => {
    if (tor.st.swinging) stopTor();
    tor.st.obj = tor.st.obj === TOBJ[g] ? "tray" : TOBJ[g]; if (tor.st.obj === "rod") tor.st.xi = 0;
    stopTor(); S3.sound("clunk"); act("tobj", tor.st.obj); say({ tray: "拿下来，载物盘空着", cyl: "标准圆柱放上载物盘", sphere: "换上实心球", rod: "换上细杆，滑块离轴 5 cm" }[tor.st.obj]);
  } });
  for (const g of ["rod_m1", "rod_m2"]) S3.touch({ name: g, groups: [g], click: () => {
    if (tor.st.obj !== "rod") { say("先把细杆装到扭摆上"); return; }
    tor.st.xi = (tor.st.xi + 1) % KO.XS.length; stopTor(); act("txi", tor.st.xi); say(`两个滑块对称移到离轴 ${KO.XS[tor.st.xi] * 100} cm`);
  } });
  S3.touch({ name: "tor_plate", groups: ["tor_plate"],
    down: (d) => { d.sum = 0; }, drag: (dx, dy, d) => { d.sum = (d.sum || 0) + Math.abs(dx); },
    up: (d) => { if (!d.sum) return; Object.assign(tor.st, { swinging: true, phase0: M.t, big: false }); tor.st.cnt.state = "idle"; act("tswing"); say("转开约 35° 放手：扭摆来回摆"); },
    click: () => { if (!tor.st.swinging && fix("torscrew", "拧紧载物盘固定螺钉")) return; say("按住载物盘转开一个角度再放手"); } });
  S3.touch({ name: "tri_pg", groups: ["tri_pg"], drag: (dx) => { if (Math.abs(dx) > 20 && !fix("tripg", "挪正光电门，让挡杆从门缝中间穿过")) say("光电门已经对准了"); } });
  S3.touch({ name: "tor_pg", groups: ["tor_pg"], drag: (dx) => { if (Math.abs(dx) > 20 && !fix("torpg", "挪正光电门，让挡片从门缝中间穿过")) say("光电门已经对准了"); } });
  // ---------------------------------------------------------------- the timer (two channels) and the stopwatch
  const chMod = () => (r3.ch === "tri" ? tri : tor), chPer = () => (r3.ch === "tri" ? D.tri.period(tri.st) : D.tor.period(tor.st));
  S3.touch({ name: "timer_key0", groups: ["timer_key0"], click: () => { const c = chMod().st.cnt; c.N = c.N === 10 ? 20 : c.N === 20 ? 50 : 10; c.state = "idle"; S3.sound("beep"); act("N", c.N); say(`预置 ${c.N} 个周期`); } });
  S3.touch({ name: "timer_key1", groups: ["timer_key1"], click: () => { const m = chMod(), c = m.st.cnt; c.state = "count"; c.t0 = M.t; c.T = chPer(); c.key = m.st.key(); S3.sound("beep"); act("count"); say("开始计时：数完预置的周期数自动停"); } });
  S3.touch({ name: "timer_key2", groups: ["timer_key2"], click: () => { r3.ch = r3.ch === "tri" ? "tor" : "tri"; S3.sound("beep"); say(r3.ch === "tri" ? "计时器切到通道 1（三线摆）" : "计时器切到通道 2（扭摆）"); } });
  S3.touch({ name: "sw", groups: ["sw_crown", "sw"], click: () => { D.tri.press(M, tri); S3.sound("click"); act("sw"); } });
  // faults in the counting: a gate that misses its flag never counts; a loose plate scatters the times
  const step0 = M.step.bind(M);
  M.step = (dt) => {
    const wasT = tor.st.cnt.state;
    step0(dt);
    for (const [m, f] of [[tri, "tripg"], [tor, "torpg"]]) if (bad(f) && m.st.cnt.state === "count") m.st.cnt.t0 = M.t;
    if (wasT === "count" && tor.st.cnt.state === "done" && bad("torscrew")) tor.st.cnt.total = Math.round((tor.st.cnt.total + (rnd() - 0.5) * 0.3) * 1000) / 1000;
  };

  // ---------------------------------------------------------------- scene
  const holder = (names, pivot) => { const g = new THREE.Group(); g.position.copy(W(...pivot)); S3.scene.add(g); for (const n of names) if (G[n]) g.attach(G[n]); return g; };
  const triH = holder(["tri_lower", "tri_level"], [CX, CY, ZL]);
  const torH = holder(["tor_plate"], [TX, TY, Z + 140]);
  const home = {}; for (const n of ["ring_s", "tc1", "tc2", "tcyl", "tsph", "rod_s", "rod_m1", "rod_m2"]) if (G[n]) home[n] = G[n].position.clone();
  // level vial on the lower disc: spirit, black ring, bubble
  const vial = new THREE.Group(); triH.add(vial); vial.position.copy(W(CX - 40, CY - 40, ZL + 18).sub(W(CX, CY, ZL)));
  const mk = (geo, col, op) => new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, transparent: op < 1, opacity: op, roughness: 0.3 }));
  const spirit = mk(new THREE.CylinderGeometry(0.0078, 0.0078, 0.0005, 32), 0xc9d64a, 1); spirit.position.y = -0.0006; vial.add(spirit);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.003, 0.0003, 8, 32), new THREE.MeshStandardMaterial({ color: 0x111111 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.0003; vial.add(ring);
  const bub = mk(new THREE.CylinderGeometry(0.0022, 0.0022, 0.0006, 24), 0xffffff, 0.95); vial.add(bub);
  // displays
  const lcd = RL.panel(0.1, 0.032, 2600, (c, w, h, t) => { c.fillStyle = "#0b120e"; c.fillRect(0, 0, w, h); if (!t) return; c.fillStyle = "#7dff6e"; c.font = `bold ${Math.round(h * 0.34)}px monospace`; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t[0], w * 0.04, h * 0.3); c.fillText(t[1], w * 0.04, h * 0.74); });
  lcd.mesh.position.copy(W(-34, 250 - 83.2, Z + 61)); S3.scene.add(lcd.mesh);
  const swd = RL.panel(0.036, 0.016, 1200, (c, w, h, t) => { c.fillStyle = "#cfd8c9"; c.fillRect(0, 0, w, h); c.fillStyle = "#111"; c.font = `bold ${Math.round(h * 0.75)}px monospace`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(t, w / 2, h * 0.55); });
  swd.mesh.position.copy(W(-60, -260 - 9.5, Z + 40)); S3.scene.add(swd.mesh);
  let lcdKey = "", swKey = "";
  const countShown = (m, T) => { const c = m.st.cnt, now = M.t; const n = c.state === "count" ? Math.min(c.N, Math.floor((now - c.t0) / T)) : c.state === "done" ? c.N : 0;
    const t = c.state === "count" ? Math.min(now - c.t0, c.N * T) : c.state === "done" ? c.total : 0; return [n, t]; };
  const place = (n, dx, dy, dz) => { if (G[n] && home[n]) G[n].position.set(home[n].x + dx / 1000, home[n].y + dy / 1000, home[n].z + dz / 1000); };   // groups under the world group move in model coordinates
  function sync() {
    const t = tiltOf();
    bub.position.set(Math.max(-0.0055, Math.min(0.0055, t.x * 4)), 0, -Math.max(-0.0055, Math.min(0.0055, t.y * 4)));
    const Tt = D.tri.period(tri.st), th = tri.st.swinging ? D.K.TRI && (tri.st.big ? 12 : 3) * Math.PI / 180 * Math.sin(2 * Math.PI * (M.t - tri.st.phase0) / Tt) : 0;
    triH.rotation.y = th;
    triH.position.x = W(CX, CY, ZL).x + (tri.st.swinging && tri.st.big ? 0.006 * Math.sin(2 * Math.PI * (M.t - tri.st.phase0) / (Tt * 0.7)) : 0);
    const To = D.tor.period(tor.st), tho = tor.st.swinging ? 0.6 * Math.sin(2 * Math.PI * (M.t - tor.st.phase0) / To) : 0;
    torH.rotation.y = tho;
    // things placed on the lower disc turn with it
    const onDisc = (n, lx, ly, hx, hy, hz) => { const c = Math.cos(th), s = Math.sin(th); place(n, CX + lx * c - ly * s - hx, CY + lx * s + ly * c - hy, ZL + 12 - hz); };
    if (tri.st.obj === "ring") onDisc("ring_s", 0, 0, CX - 80, CY - 330, Z); else place("ring_s", 0, 0, 0);
    if (tri.st.obj === "cyl") { const x = KT.XS[tri.st.xi] * 1000; onDisc("tc1", -x, 0, CX + 60, CY - 330, Z); onDisc("tc2", x, 0, CX + 100, CY - 330, Z); }
    else { place("tc1", 0, 0, 0); place("tc2", 0, 0, 0); }
    const onTor = (n, lx, ly, hx, hy, hz, z) => { const c = Math.cos(tho), s = Math.sin(tho); place(n, TX + lx * c - ly * s - hx, TY + lx * s + ly * c - hy, z - hz); };
    if (tor.st.obj === "cyl") onTor("tcyl", 0, 0, TX - 60, TY - 330, Z, Z + 152); else place("tcyl", 0, 0, 0);
    if (tor.st.obj === "sphere") onTor("tsph", 0, 0, TX + 110, TY - 310, Z, Z + 152); else place("tsph", 0, 0, 0);
    if (tor.st.obj === "rod") { onTor("rod_s", 0, 0, TX, TY + 260, Z + 10 - 5, Z + 152 + 5); const x = KO.XS[tor.st.xi] * 1000;
      onTor("rod_m1", -x, 0, TX - 50, TY + 260, Z + 10 - 5, Z + 152 + 5); onTor("rod_m2", x, 0, TX + 50, TY + 260, Z + 10 - 5, Z + 152 + 5); }
    else { place("rod_s", 0, 0, 0); place("rod_m1", 0, 0, 0); place("rod_m2", 0, 0, 0); }
    if (tor.st.obj === "sphere" && G.tor_plate) G.tor_plate.visible = true;
    // the timer shows the channel it is on
    const m = chMod(), [n, tt] = countShown(m, chPer()), key = `${r3.ch}${m.st.cnt.N}${n}${tt.toFixed(3)}`;
    if (key !== lcdKey) { lcd.redraw([`CH${r3.ch === "tri" ? 1 : 2}  P=${String(m.st.cnt.N).padStart(2, "0")}  n=${String(n).padStart(2, "0")}`, `t = ${tt.toFixed(3)} s`]); lcdKey = key; }
    const sw = tri.st.sw, swv = sw.run ? Math.max(0, M.t - sw.t0) : sw.shown, sk = swv.toFixed(2);
    if (sk !== swKey) { swd.redraw(sk); swKey = sk; }
  }
  // ---------------------------------------------------------------- learning mode
  function nextPart() {
    const Dn = done();
    if (!levelOK()) { let k = 0; const mean = (r3.lvl[0] + r3.lvl[1] + r3.lvl[2]) / 3; r3.lvl.forEach((v, i) => { if (Math.abs(v - mean) > Math.abs(r3.lvl[k] - mean)) k = i; }); return screws[k]; }
    const need = (obj) => (tri.st.obj !== obj ? (obj === "ring" ? "ring_s" : obj === "cyl" ? "tc1" : tri.st.obj === "ring" ? "ring_s" : "tc1") : !tri.st.swinging || tri.st.big ? "tri_upper" : r3.ch !== "tri" ? "timer_key2" : tri.st.cnt.state === "idle" ? "timer_key1" : null);
    if (!Dn.disc) return need("disc");
    if (!Dn.big) return "tri_upper";
    if (!Dn.sw) return tri.st.obj !== "disc" || !tri.st.swinging || tri.st.big ? need("disc") : "sw";
    if (!Dn.ring) return need("ring");
    if (!Dn.cyl4) return tri.st.obj === "cyl" && tri.st.cnt.state === "done" ? "tc1" : need("cyl");
    const tneed = (obj, g) => (tor.st.obj !== obj ? (obj === "tray" ? ({ cyl: "tcyl", sphere: "tsph", rod: "rod_s" }[tor.st.obj]) : g) : !tor.st.swinging ? "tor_plate" : r3.ch !== "tor" ? "timer_key2" : tor.st.cnt.state === "idle" ? "timer_key1" : null);
    if (!Dn.t0) return tneed("tray");
    if (!Dn.tc) return tneed("cyl", "tcyl");
    if (!Dn.tsph) return tneed("sphere", "tsph");
    if (!Dn.rod5) return tor.st.obj === "rod" && tor.st.cnt.state === "done" ? "rod_m1" : tneed("rod", "rod_s");
    return null;
  }
  const api = { r3, RG, S3, M, levelOK, tiltOf,
    block(k) {
      if ((k === "t" || k === "sw") && !levelOK()) return RG.r3.mode === "exam" ? "装置没调好" : "下盘不水平：调底座的地脚螺丝，让下盘上的水准泡进黑圈";
      return null;
    } };
  root.WQJ1REAL = api;
  void look;
  return api;
}

const PLUGIN = {
  mount(o) { if (!o.INST.includes("j1_3_3d") || !root.WQMECH || !THREE || !root.WQREAL3D) return; this.P = mount(o); root.WQJ1_3 = { P: this.P }; },
  frame() { /* the 3D room runs its own loop */ },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQJ1_3 = { PLUGIN };
})(typeof window !== "undefined" ? window : globalThis);
