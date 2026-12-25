// J2-6 地磁场的测量（第 207 轮新写；对标仪器“亥姆霍兹线圈”）。
// 亥姆霍兹线圈：每个 N = 50 匝，半径 R = 0.150 m，中心磁场 Bc = (4/5)^{3/2}·μ0·N·I/R ≈ 299.7 μT/A × I，线圈轴沿东西方向。
// 罗盘在中心，偏角 θ 满足 tan θ = (Bc + B_local)/Bh；实验桌附近铁件沿线圈轴有 0.6 μT 的附加磁场，电流换向取平均消去。读数到 0.5°。
// 磁倾针在磁子午面内读磁倾角 I（读到 0.5°），总磁场 B = Bh / cos I。
// 真值：上海 Bh = 33.4 μT、I = 46.6°；美国佛罗里达州盖恩斯维尔 Bh = 24.6 μT、I = 59.0°。
const K_J26 = Math.pow(0.8, 1.5) * 4 * Math.PI * 1e-7 * 50 / 0.150 * 1e6;      // μT/A
const SITE_J26 = { robot: { Bh: 33.4, dip: 46.6 }, life: { Bh: 24.6, dip: 59.0 } }, LOCAL_J26 = 0.6;
const half_J26 = (x) => Math.round(x * 2) / 2;
const theta_J26 = (sc, I, dir) => half_J26(Math.atan2((dir ? -1 : 1) * K_J26 * I / 1000 + LOCAL_J26, SITE_J26[sc].Bh) * 180 / Math.PI);
const rec_J26 = { robot: [], life: [] };

WQ.lab({
  title: ["J2-6 地磁场的测量", "J2-6 Measuring the Earth's magnetic field"],
  goal: ["用亥姆霍兹线圈产生已知磁场，和地磁水平分量合成，由罗盘偏角求地磁水平分量；用磁倾针测磁倾角，算出地磁场总强度。",
         "Use a Helmholtz coil to make a known field, combine it with the Earth's horizontal component, get that component from the compass deflection; measure the dip with a dip needle and find the total field."],
  scenes: [
    { id: "robot", robot: true, name: ["电子罗盘校准（上海）", "Compass calibration (Shanghai)"],
      problem: { title: ["机器人问题：巡检机器人的电子罗盘", "Robot problem: an inspection robot's compass"],
                 text: ["室外巡检机器人用电子罗盘定方向，出厂前要知道当地地磁场的水平分量和磁倾角来校准。在上海的实验室里测出这两个量。",
                        "An outdoor inspection robot steers by an electronic compass, which must be calibrated with the local horizontal field and dip. Measure both in a Shanghai lab."] } },
    { id: "life", name: ["盖恩斯维尔的地磁场", "The field in Gainesville"],
      problem: { title: ["生活中的例子：手机指南针", "Everyday example: a phone compass"],
                 text: ["手机指南针靠的也是地磁场。在美国佛罗里达州盖恩斯维尔测一测地磁水平分量，和上海比一比。", "A phone compass also relies on the Earth's field. Measure the horizontal component in Gainesville, Florida, and compare with Shanghai."] } },
  ],
  params: [
    { id: "I", name: ["线圈电流 I", "Coil current I"], min: 0, max: 300, step: 0.5, value: 0, unit: "mA", digits: 1 },
    { id: "dir", name: ["电流方向：0 正 / 1 反", "Current direction: 0 + / 1 −"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "needle", name: ["用：0 罗盘（水平）/ 1 磁倾针（竖直）", "Use: 0 compass / 1 dip needle"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "Bin", name: ["你算出的 Bh", "Your Bh"], min: 0, max: 60, step: 0.1, value: 0, unit: "μT", digits: 1 },
    { id: "Btot", name: ["你算出的总磁场 B", "Your total field B"], min: 0, max: 80, step: 0.1, value: 0, unit: "μT", digits: 1 },
  ],
  buttons: [{ id: "rec", name: ["记录偏角", "Record the angle"], primary: true }, { id: "pair", name: ["正反电流各测一次", "Both directions"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "bh", robot: true, text: ["上海：调电流使罗盘偏 45° 左右，正、反电流各记一次偏角，由 Bh = Bc / tan θ（θ 取两次平均）算出 Bh 并提交（相差 3% 以内）。", "Shanghai: set the current for about 45°, record the angle for both directions, compute Bh = Bc / tan θ with θ averaged, and submit (within 3%)."],
      demo: { scene: "robot", set: { I: 111.5, Bin: 33.4 }, press: ["pair", "submit"], wait: 1 } },
    { id: "total", robot: true, text: ["上海：换磁倾针读磁倾角，算出总磁场 B = Bh / cos I 并提交（相差 3% 以内）。", "Shanghai: read the dip with the dip needle, compute B = Bh / cos I and submit (within 3%)."],
      demo: { scene: "robot", set: { needle: 1, Btot: 48.6 }, press: ["submit"], wait: 1 } },
    { id: "life", text: ["盖恩斯维尔：同样测出 Bh 并提交（相差 3% 以内）。", "Gainesville: measure Bh the same way and submit (within 3%)."],
      demo: { scene: "life", set: { I: 82, Bin: 24.6 }, press: ["pair", "submit"], wait: 1 } },
  ],
  think: ["为什么偏角取 45° 附近误差最小？电流换向消去的是什么？为什么线圈轴要放在东西方向？", "Why is the error smallest near 45°? What does reversing the current cancel? Why must the coil axis lie east–west?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, r = rec_J26[api.scene];
    if (id === "rec") r.push([p.I, p.dir, theta_J26(api.scene, p.I, p.dir)]);
    if (id === "pair") [0, 1].forEach((d) => r.push([p.I, d, theta_J26(api.scene, p.I, d)]));
    if (id === "submit") {
      const site = SITE_J26[api.scene];
      if (p.needle) {
        if (api.scene !== "robot") { s.msg = api.T("这一题在上海场景做。", "Do this in the Shanghai scene."); return; }
        const B = site.Bh / Math.cos(site.dip * Math.PI / 180);
        if (Math.abs(p.Btot / B - 1) <= 0.03) { api.done("total"); s.msg = api.T("对了。", "Correct."); } else s.msg = api.T("不对：B = Bh / cos I。", "Not quite: B = Bh / cos I.");
        return;
      }
      const both = r.some((a) => a[1] === 0) && r.some((a) => a[1] === 1);
      if (!both) { s.msg = api.T("正、反电流都要测。", "Measure with both current directions."); return; }
      if (Math.abs(p.Bin / site.Bh - 1) <= 0.03) { api.done(api.scene === "robot" ? "bh" : "life"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T(`不对：Bc = ${K_J26.toFixed(1)} μT/A × I，Bh = Bc / tan θ。`, `Not quite: Bc = ${K_J26.toFixed(1)} μT/A × I, Bh = Bc / tan θ.`);
    }
  },
  results(api) { const o = {}; rec_J26[api.scene].slice(-6).forEach(([I, d, t], i) => { o[`I${i + 1}`] = I.toFixed(1); o[`d${i + 1}`] = d ? "−" : "+"; o[`th${i + 1}`] = t.toFixed(1); }); return o; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, site = SITE_J26[api.scene];
    const rows = p.needle ? [[["磁倾针读数", "Dip needle"], `${f(half_J26(site.dip), 1)}°`]]
      : [[["线圈中心磁场 Bc", "Coil field Bc"], `${f(K_J26 * p.I / 1000, 2)} μT（${f(K_J26, 1)} μT/A）`], [["罗盘偏角", "Compass deflection"], `${f(theta_J26(api.scene, p.I, p.dir), 1)}°`]];
    const r = rec_J26[api.scene];
    if (r.length) rows.push([["已记录（I, 方向, θ）", "Recorded (I, dir, θ)"], r.slice(-6).map(([I, d, t]) => `${I.toFixed(1)} mA ${d ? "−" : "+"} ${t.toFixed(1)}°`).join("；")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, cx = w * 0.4, cy = h * 0.5, R = Math.min(w, h) * 0.3;
    if (!p.needle) {
      api.rect(cx - R * 1.25, cy - R * 0.9, 10, R * 1.8, "#b87333", css("--ink"), 3); api.rect(cx + R * 1.25 - 10, cy - R * 0.9, 10, R * 1.8, "#b87333", css("--ink"), 3);
      api.label(api.T("线圈（轴沿东西）", "coils (axis east–west)"), cx, cy + R * 1.05, css("--muted"), 12, "center");
    }
    api.circle(cx, cy, R * 0.8, css("--panel"), css("--ink"));
    for (let k = 0; k < 36; k++) { const a = k * Math.PI / 18; api.line(cx + Math.sin(a) * R * 0.8, cy - Math.cos(a) * R * 0.8, cx + Math.sin(a) * R * (k % 9 ? 0.75 : 0.68), cy - Math.cos(a) * R * (k % 9 ? 0.75 : 0.68), css("--ink"), 1); }
    const th = (p.needle ? SITE_J26[api.scene].dip : theta_J26(api.scene, p.I, p.dir)) * Math.PI / 180;
    const ctx = api.ctx; ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.needle ? Math.PI / 2 + th : th);
    ctx.fillStyle = css("--red"); ctx.beginPath(); ctx.moveTo(0, -R * 0.66); ctx.lineTo(8, 0); ctx.lineTo(-8, 0); ctx.fill();
    ctx.fillStyle = "#455a64"; ctx.beginPath(); ctx.moveTo(0, R * 0.66); ctx.lineTo(8, 0); ctx.lineTo(-8, 0); ctx.fill(); ctx.restore();
    api.circle(cx, cy, 4, css("--ink"));
    api.label(p.needle ? api.T("磁倾针（磁子午面内，水平为 0°）", "dip needle (in the meridian, horizontal = 0°)") : api.T("N（磁北）", "N (magnetic north)"), cx, cy - R * 0.86, css("--ink"), 12, "center");
  },
});
