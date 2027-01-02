// J1-2 气垫导轨（牛顿第二定律、动量守恒）· 真实实验室（第 220 轮）。
// 开气源（开关在气源箱上）、拧单脚端调平螺丝、滑块放中间看漂不漂；变力：点小砝码在滑块和挂钩之间挪；变质量：点加重片放上滑块；
// 碰撞：点弹簧片 / 尼龙搭扣装到滑块 1 前端，点力传感器装到导轨末端；拖滑块释放或推出（拖得长是重推）。毫秒计照实显示挡光时间。
// 物理模型不变：mechdyn.js 的 airtrack。三种故障：气管脱落（开了气源也没气，一推就划伤导轨）、光电门 A 装得太高（遮光片过不去挡光）、
// 滑块 2 的遮光片松了倒下（滑块 2 过光电门不计时）。
(function (root) {
"use strict";
const THREE = root.WQ3D ? root.WQ3D.THREE : null;
const Z = 760, Z1 = Z + 95, X0M = -900, TRACK = 1800;
const XM = (x) => -700 + 1250 * x;               // physics track position (m) → model x (mm)
const S1X = -350, S2X = 150;                      // where the gliders were modelled

function mount(o) {
  const { B, act } = o, M = B.mech, RL = root.WQREAL3D, D = root.WQMECHDYN;
  const at = M.ofType("airtrack")[0], s = at.st, KA = D.K.AIR;
  const r3 = { hook: s.mode === "force" || s.mode === "mass", onHook: [0, 1, 2, 3, 4, 5].map((k) => k < s.n), plates: [0, 0, 0, 0] };
  const RG = RL.rig(o, {
    key: 0x12,
    views: { all: { eye: [900, -1500, 1450], at: [-100, 0, 850] }, start: { eye: [-300, -600, 1050], at: [-450, 0, 860] },
      gates: { eye: [150, -650, 1080], at: [100, 0, 880] }, end: { eye: [1050, -450, 1000], at: [850, 0, 820] },
      blower: { eye: [-500, -350, 1050], at: [-700, 200, 850] }, bench: { eye: [300, -750, 1050], at: [300, -150, 780] } },
    walk: [["all", "全景"], ["start", "起点与调平螺丝"], ["gates", "光电门"], ["end", "滑轮端"], ["blower", "气源"], ["bench", "砝码与附件"]],
    faults: {
      hose: "气管从导轨进气口上脱落：开了气源导轨也不出气，一推滑块就划伤导轨",
      pg: "光电门 A 装得太高：遮光片从门缝下面过去，A 不计时",
      flag: "滑块 2 的遮光片松了、倒下来：滑块 2 过光电门不计时",
    },
    busy: () => !!s.last,
    next: () => nextPart(),
    frame: () => sync(),
  });
  const { S3, G, say, bad, fix } = RG;
  const W = S3.W, mv = (x, y, z) => new THREE.Vector3(x / 1000, y / 1000, z / 1000);
  const done = () => (root.WQLAB && root.WQLAB.st && root.WQLAB.st.done) || {};
  const airOn = () => s.air && !bad("hose");
  function launch() {
    const keep = s.air; if (bad("hose")) s.air = false;
    D.air.launch(M, at);
    s.air = keep;
    const R = s.run; if (!R || !R.ev) return;
    if (bad("pg")) R.ev = R.ev.filter((e) => e.g !== "A");
    if (bad("flag")) R.ev = R.ev.filter((e) => e.who !== 2);
    if (R.kind === "pull" || R.kind === "hit" || R.kind === "sensor") S3.sound("click");
  }
  // ---------------------------------------------------------------- air, level, drift
  S3.touch({ name: "blower_power", groups: ["blower_power", "blower"], click: () => { s.air = !s.air; S3.sound("click"); act("air", s.air); say(s.air ? (bad("hose") ? "气源开了（嗡嗡响）" : "气源开了：导轨喷气，滑块浮起来") : "气源关了"); } });
  S3.touch({ name: "hose", groups: ["hose"], click: () => { if (!fix("hose", "把气管插回导轨进气口")) say("气管接在导轨进气口上"); } });
  let footAcc = 0;
  S3.touch({ name: "screw_a", groups: ["screw_a"], drag: (dx) => { footAcc += dx; while (Math.abs(footAcc) >= 40) { const d = Math.sign(footAcc); footAcc -= 40 * d; s.tilt = Math.max(-4, Math.min(4, s.tilt + d)); S3.sound("click"); act("tilt", s.tilt); } } });
  // ---------------------------------------------------------------- the gliders
  const pulled = () => s.mode === "force" || s.mode === "mass";
  S3.touch({ name: "slider1", groups: ["slider1"],
    down: (d) => { d.sum = 0; }, drag: (dx, dy, d) => { d.sum = (d.sum || 0) + Math.abs(dx); },
    up: (d) => { if (!d.sum) return;
      if (pulled()) { if (!r3.hook) { say("先把细线挂上滑块（点挂钩）"); return; } launch(); act("release"); say(airOn() ? "松手：滑块被砝码拉着加速，先后过光电门 A、B" : "没有气，滑块在导轨上拖着走"); }
      else { s.push = d.sum > 150 ? 1 : 0; launch(); act("push!"); say(s.push ? "重推滑块 1" : "轻推滑块 1"); } },
    click: () => { if (pulled() && r3.hook) { say("挂着线：拖滑块拉到起点再松手。要看漂不漂，先点挂钩把线摘下"); return; } D.air.drift(M, at); act("drift"); say(airOn() ? "滑块放在导轨中间，不挂线：看它往哪边漂（漂向哪边，哪边就低）" : "没有气，滑块放上去就擦着导轨"); } });
  S3.touch({ name: "hanger", groups: ["hanger", "pulley"], click: () => {
    r3.hook = !r3.hook; if (r3.hook && !pulled()) s.mode = "force"; s.run = null; act("hook", r3.hook ? 1 : 0);
    say(r3.hook ? "细线挂上滑块，跨过滑轮，挂钩上挂着小砝码" : "细线摘下");
  } });
  for (let k = 0; k < 6; k++) S3.touch({ name: "w" + k, groups: ["w" + k], click: () => {
    if (!pulled()) s.mode = "force";
    const n = r3.onHook.filter(Boolean).length;
    if (r3.onHook[k] && n <= 1) { say("挂钩上至少留一个小砝码"); return; }
    r3.onHook[k] = !r3.onHook[k]; s.n = r3.onHook.filter(Boolean).length; s.mode = "force"; s.run = null; S3.sound("clunk"); act("n", s.n);
    say(`挂钩上 ${s.n} 个小砝码，其余 ${6 - s.n} 个放在滑块上（系统总质量不变）`);
  } });
  for (let k = 0; k < 4; k++) S3.touch({ name: "plate" + k, groups: ["plate" + k], click: () => {
    r3.plates[k] = r3.plates[k] ? 0 : 1;
    if (pulled()) { s.mode = "mass"; s.plates = r3.plates.reduce((a, b) => a + b, 0); act("plates", s.plates); say(`变质量：滑块上 ${s.plates} 块加重片，挂钩上 1 个小砝码`); }
    else { s.p1 = r3.plates[0] + r3.plates[1]; s.p2 = r3.plates[2] + r3.plates[3]; act("p", s.p1 * 10 + s.p2); say(`滑块 1 上 ${s.p1} 块加重片，滑块 2 上 ${s.p2} 块`); }
    s.run = null; S3.sound("clunk");
  } });
  const mountPiece = (mode, text) => { s.mode = s.mode === mode ? "force" : mode; r3.hook = s.mode === "force"; s.run = null; S3.sound("clunk"); act("airmode", s.mode); say(s.mode === mode ? text : "拆下来，回到拉力实验"); };
  S3.touch({ name: "spring_pc", groups: ["spring_pc"], click: () => mountPiece("spring", "弹簧片碰撞头装到滑块 1 前端：推滑块 1 去碰静止的滑块 2") });
  S3.touch({ name: "velcro_pc", groups: ["velcro_pc"], click: () => mountPiece("velcro", "尼龙搭扣装到滑块 1 前端：碰上就粘在一起（完全非弹性）") });
  S3.touch({ name: "fsensor", groups: ["fsensor"], click: () => mountPiece("sensor", "力传感器装到导轨末端：推滑块 1 去撞它") });
  S3.touch({ name: "pg1", groups: ["pg1"], drag: (dx, dy) => { if (Math.abs(dy) + Math.abs(dx) > 20 && !fix("pg", "把光电门 A 降到遮光片正好从门缝中间过")) say("光电门 A 高度合适"); } });
  S3.touch({ name: "slider2", groups: ["slider2"], click: () => { if (!fix("flag", "把滑块 2 的遮光片扶正、拧紧")) say("滑块 2：碰撞时静止放在两个光电门之间"); } });
  // ---------------------------------------------------------------- timer: key 1 clears
  S3.touch({ name: "timer_key1", groups: ["timer_key1", "timer_key0", "timer_key2"], click: () => { s.run = null; S3.sound("beep"); say("毫秒计清零"); } });

  // ---------------------------------------------------------------- scene
  const home = {}; for (const n of ["slider1", "slider2", "hanger", "spring_pc", "velcro_pc", "fsensor", "pg1", "w0", "w1", "w2", "w3", "w4", "w5", "plate0", "plate1", "plate2", "plate3", "screw_a", "hose"]) if (G[n]) home[n] = G[n].position.clone();
  const put = (n, dx, dy, dz) => { if (G[n] && home[n]) G[n].position.copy(home[n]).add(mv(dx, dy, dz)); };
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.0004, 0.0004, 1, 6), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  S3.scene.add(thread);
  const lcd = RL.panel(0.1, 0.032, 2600, (c, w, h, t) => { c.fillStyle = "#0b120e"; c.fillRect(0, 0, w, h); if (!t) return; c.fillStyle = "#7dff6e"; c.font = `bold ${Math.round(h * 0.32)}px monospace`; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(t[0], w * 0.04, h * 0.3); c.fillText(t[1], w * 0.04, h * 0.74); });
  lcd.mesh.position.copy(W(300 - 84 + 50, 230 - 83.2, Z + 61)); S3.scene.add(lcd.mesh);
  let lcdKey = "";
  function sync() {
    const [x1, x2] = D.air.xAt(at), start = s.run ? 0 : 0;
    void start;
    const p1 = XM(x1) - S1X;
    put("slider1", p1, 0, 0);
    if (x2 != null && !pulled() && s.mode !== "sensor") { put("slider2", XM(x2) - S2X, 0, 0); if (G.slider2) G.slider2.visible = true; }
    else put("slider2", 0, 0, 0);
    if (G.slider2 && G.slider2.children) { /* the fallen flag: tip it over */ }
    // the thread from the glider's hook over the pulley, the hanger below it
    const pull = pulled() && r3.hook, drop = pull && s.run && s.run.kind === "pull" ? (x1 - KA.X0) * 1250 : 0;
    put("hanger", 0, 0, -drop);
    thread.visible = pull;
    if (pull) { const a = W(XM(x1) + 60 + 10, 0, Z1 + 14), b = W(X0M + TRACK + 50, 0, Z1 + 32); thread.position.copy(a).add(b).multiplyScalar(0.5); thread.scale.set(1, a.distanceTo(b), 1); thread.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); }
    // small weights: on the hook's pan or riding on the glider
    let kh = 0, ks = 0;
    for (let k = 0; k < 6; k++) {
      const hx = 520 + k * 40, hy = -230;
      if (!pull && !pulled()) { put("w" + k, 0, 0, 0); continue; }
      if (r3.onHook[k]) { put("w" + k, X0M + TRACK + 68 - hx, 0 - hy, Z1 - 180 - Z + kh * 5 - drop); kh++; }
      else { put("w" + k, XM(x1) - 40 + (ks % 3) * 26 - hx, (Math.floor(ks / 3) - 0.5) * 26 - hy, Z1 + 10 - Z); ks++; }
    }
    // plates on the gliders
    for (let k = 0; k < 4; k++) {
      const px = 322 + k * 55;
      if (!r3.plates[k]) { put("plate" + k, 0, 0, 0); continue; }
      const onTwo = !pulled() && k >= 2, gx = onTwo && x2 != null ? XM(x2) : XM(x1), lvl = onTwo ? k - 2 : pulled() ? k : k;
      put("plate" + k, gx - px, 280, Z1 + 10 + 6 * lvl + (pulled() ? 30 : 0) - Z);
    }
    // collision pieces and the sensor
    put("spring_pc", s.mode === "spring" ? XM(x1) + 60 + 100 : 0, s.mode === "spring" ? 285 : 0, s.mode === "spring" ? Z1 + 6 - Z : 0);
    put("velcro_pc", s.mode === "velcro" ? XM(x1) + 60 - 20 : 0, s.mode === "velcro" ? 285 : 0, s.mode === "velcro" ? Z1 + 6 - Z : 0);
    put("fsensor", s.mode === "sensor" ? XM(KA.END) + 40 - 100 : 0, s.mode === "sensor" ? 285 : 0, s.mode === "sensor" ? Z1 - 10 - Z : 0);
    put("pg1", 0, 0, bad("pg") ? 60 : 0);
    put("hose", 0, 0, bad("hose") ? -60 : 0);
    put("screw_a", 0, 0, s.tilt * 1.5);
    // the millisecond meter: the gate times in order
    const sh = s.run ? D.air.shown(at) : [], f = (i) => (sh[i] ? (sh[i].dt * 1000).toFixed(2) : "--.--");
    const J = s.run && s.run.kind === "sensor" && s.run.t > s.run.tc + KA.TAU ? ` J=${s.run.J.toFixed(4)}` : "";
    const lines = [`1:${f(0)}  2:${f(1)}`, `3:${f(2)}${J}`], key = lines.join("|");
    if (key !== lcdKey) { lcd.redraw(lines); lcdKey = key; }
  }
  function nextPart() {
    const Dn = done();
    if (!Dn.air) return bad("hose") ? "hose" : "blower_power";
    if (!Dn.unlevel) return r3.hook ? "slider1" : "hanger";
    if (!Dn.drift) return r3.hook ? "hanger" : "slider1";
    if (!Dn.level) return "screw_a";
    if (!Dn.f5) return !r3.hook ? "hanger" : s.run && s.run.done ? "w" + r3.onHook.findIndex((v) => !v) : "slider1";
    if (!Dn.m4) return s.mode !== "mass" || (s.run && s.run.done) ? "plate" + r3.plates.findIndex((v) => !v) : "slider1";
    if (!Dn.el2) return s.mode !== "spring" ? "spring_pc" : s.run && s.run.done ? "plate2" : "slider1";
    if (!Dn.in) return s.mode !== "velcro" ? "velcro_pc" : "slider1";
    if (!Dn.sn) return s.mode !== "sensor" ? "fsensor" : "slider1";
    return null;
  }
  const api = { r3, RG, S3, M, launch, airOn, block() { return null; } };
  root.WQJ1REAL = api;
  return api;
}

const PLUGIN = {
  mount(o) { if (!o.INST.includes("j1_2_3d") || !root.WQMECH || !THREE || !root.WQREAL3D) return; this.P = mount(o); root.WQJ1_2 = { P: this.P }; },
  frame() { /* the 3D room runs its own loop */ },
};
root.WQBENCHPLUGINS = (root.WQBENCHPLUGINS || []).concat([PLUGIN]);
root.WQJ1_2 = { PLUGIN, XM };
})(typeof window !== "undefined" ? window : globalThis);
