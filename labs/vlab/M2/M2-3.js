// M2-3 渐开线齿轮范成（第 207 轮新写；对标仪器“齿轮范成仪”）。
// 标准齿条刀具：α = 20°，齿顶高系数 ha* = 1，顶隙系数 c* = 0.25（刀具齿顶部分高 1.25m，不计刀尖圆角）。
// 齿坯中心在原点，分度圆半径 r = mz/2；刀具分度线离中心 r + xm（变位量 xm）；齿坯转 φ，刀具平移 rφ（分度圆在节线上纯滚动）。
// 在齿坯坐标里，把每个位置的刀具齿形用背景色“挖掉”，剩下的就是范成出来的齿廓。不根切的最少齿数 z_min = 2ha*/sin²α ≈ 17，最小变位系数 x_min = ha*(17 − z)/17。
const AL_M23 = 20 * Math.PI / 180, HA_M23 = 1, CS_M23 = 0.25;
const xmin_M23 = (z) => HA_M23 * (17 - z) / 17;
const dims_M23 = (m, z, x) => ({ d: m * z, db: m * z * Math.cos(AL_M23), da: m * (z + 2 * HA_M23 + 2 * x), df: m * (z - 2 * HA_M23 - 2 * CS_M23 + 2 * x), s: m * (Math.PI / 2 + 2 * x * Math.tan(AL_M23)) });
const range_M23 = (z) => Math.min(1.7, Math.max(0.6, 3.6 * 2 * Math.PI / z));
function rack_M23(z, x, phi, N) {             // 以 m = 1 计：返回刀具外形（齿坯坐标），最后两点在上方把多边形封口
  const r = z / 2, Y0 = r + x, p = Math.PI, t = Math.tan(AL_M23), pts = [];
  const top = Y0 + HA_M23, bot = Y0 - (HA_M23 + CS_M23);
  for (let k = -N; k <= N; k++) {
    const uc = k * p + r * phi;
    pts.push([uc - (p / 4 + HA_M23 * t), top], [uc - (p / 4 - (HA_M23 + CS_M23) * t), bot], [uc + (p / 4 - (HA_M23 + CS_M23) * t), bot], [uc + (p / 4 + HA_M23 * t), top]);
  }
  pts.push([pts[pts.length - 1][0], top + 3], [pts[0][0], top + 3]);
  const c = Math.cos(phi), s = Math.sin(phi);
  return pts.map(([X, Y]) => [X * c - Y * s, X * s + Y * c]);
}
const runs_M23 = { robot: null, life: null };

WQ.lab({
  title: ["M2-3 渐开线齿轮范成", "M2-3 Generating involute gear teeth"],
  goal: ["用齿条刀具范成渐开线齿轮，看清根切怎样发生；用变位避免根切，算出变位齿轮的尺寸。",
         "Generate involute teeth with a rack cutter, see how undercutting happens, avoid it by profile shift and compute the dimensions of a shifted gear."],
  scenes: [
    { id: "robot", robot: true, name: ["舵机减速器小齿轮", "Servo gearbox pinion"], params: { m: { value: 0.5 }, z: { value: 10 }, x: { value: 0 } },
      problem: { title: ["机器人问题：舵机里的 10 齿小齿轮", "Robot problem: a 10-tooth pinion in a servo"],
                 text: ["小型舵机的减速器要做得很紧凑，第一级小齿轮只有 10 个齿、模数 0.5 mm。用标准刀具直接加工会根切，齿根被挖细，容易断。用变位解决。",
                        "A small servo's gearbox must be compact: the first pinion has only 10 teeth, module 0.5 mm. Cut with a standard rack it is undercut, its roots thinned and prone to break. Fix it with a profile shift."] } },
    { id: "life", name: ["机械钟表齿轮", "Clock gear"], params: { m: { value: 1 }, z: { value: 40 }, x: { value: 0 } },
      problem: { title: ["生活中的例子：钟表里的负变位齿轮", "Everyday example: negative shift in a clock"],
                 text: ["齿数多的齿轮可以负变位：齿变薄一点，中心距变小，正好凑出钟表机芯里规定的轴距。", "A gear with many teeth can take a negative shift: thinner teeth and a smaller centre distance, just right for the fixed shaft spacing of a clock movement."] } },
  ],
  params: [
    { id: "m", name: ["模数 m", "Module m"], min: 0.5, max: 4, step: 0.5, value: 0.5, unit: "mm", digits: 1 },
    { id: "z", name: ["齿数 z", "Teeth z"], min: 6, max: 60, step: 1, value: 10, unit: "", digits: 0 },
    { id: "x", name: ["变位系数 x", "Shift coefficient x"], min: -1, max: 1, step: 0.01, value: 0, unit: "", digits: 2 },
    { id: "sin", name: ["你算出的分度圆齿厚 s", "Your tooth thickness s"], min: 0, max: 8, step: 0.001, value: 0, unit: "mm", digits: 3 },
  ],
  buttons: [{ id: "start", name: ["开始范成", "Generate"], primary: true }, { id: "reset", name: ["重置", "Reset"] }, { id: "submit", name: ["提交齿厚", "Submit thickness"] }],
  tasks: [
    { id: "undercut", robot: true, text: ["z = 10、x = 0 范成一次，看齿根的根切；再找出不根切的最小变位系数（取到 0.01，往上取），范成一次。", "Generate z = 10 with x = 0 and see the undercut root; then find the smallest shift (to 0.01, rounded up) that avoids undercutting, and generate again."],
      demo: { scene: "robot", set: { z: 10, x: 0.42 }, press: ["start"], wait: 4 } },
    { id: "s", robot: true, text: ["按上一题的变位（m = 0.5 mm、z = 10），算分度圆齿厚 s = m(π/2 + 2x tan α)，调到“你算出的分度圆齿厚”提交（相差 1% 以内）。比较标准齿轮的齿厚。",
                                   "With that shift (m = 0.5 mm, z = 10), compute s = m(π/2 + 2x tan α), set it and submit (within 1%). Compare with a standard gear."],
      demo: { scene: "robot", set: { z: 10, x: 0.42, sin: 0.938 }, press: ["submit"], wait: 1 } },
    { id: "neg", text: ["钟表齿轮 z = 40：负变位到 x ≤ −0.6 并范成，确认仍不根切，看齿形怎样变化。", "Clock gear z = 40: shift down to x ≤ −0.6 and generate; confirm there is still no undercut and see how the tooth changes."],
      demo: { scene: "life", set: { z: 40, x: -0.65 }, press: ["start"], wait: 4 } },
  ],
  think: ["为什么齿数少的齿轮会根切？正变位后，齿顶为什么会变尖？一对正、负变位的齿轮装在一起，中心距变不变？",
          "Why are gears with few teeth undercut? Why does a positive shift make the tip pointed? If a positive-shift gear meshes with a negative-shift one, does the centre distance change?"],

  reset(api, s) { s.phi = -range_M23(api.p.z); s.msg = s.msg || ""; },
  start(api, s) { s.phi = -range_M23(api.p.z); runs_M23[api.scene] = null; },
  change(api, s) { s.msg = ""; },
  update(dt, api, s) {
    const R = range_M23(api.p.z);
    s.phi = Math.min(R, s.phi + dt * 0.25);
    if (s.phi >= R) {
      const { z, x } = api.p, ok = x >= xmin_M23(z) - 1e-9;
      runs_M23[api.scene] = { z, x, ok };
      if (api.scene === "robot" && z === 10 && ok && x <= Math.ceil(xmin_M23(10) * 100) / 100 + 1e-9) api.done("undercut");
      if (api.scene === "life" && z === 40 && x <= -0.6 && ok) api.done("neg");
      api.stop();
    }
  },
  action(id, api, s) {
    if (id !== "submit") return;
    const { m, z, x } = api.p, D = dims_M23(m, z, x);
    if (Math.abs(api.p.sin / D.s - 1) <= 0.01) {
      if (api.scene === "robot" && m === 0.5 && z === 10 && Math.abs(x - 0.42) < 1e-6) api.done("s");
      s.msg = api.T("对了。", "Correct.");
    } else s.msg = api.T("不对：s = m(π/2 + 2x tan 20°)。", "Not quite: s = m(π/2 + 2x tan 20°).");
  },
  results(api) { const { m, z, x } = api.p, D = dims_M23(m, z, x), f = (v) => v.toFixed(3); return { m, z, x: x.toFixed(2), d: f(D.d), db: f(D.db), da: f(D.da), df: f(D.df), s: f(D.s), xmin: xmin_M23(z).toFixed(3) }; },
  readouts(api, s) {
    const { m, z, x } = api.p, D = dims_M23(m, z, x), f = api.fmt, xm = xmin_M23(z);
    const rows = [[["分度圆 d / 基圆 db", "Pitch d / base db"], `${f(D.d, 3)} / ${f(D.db, 3)} mm`],
                  [["齿顶圆 da / 齿根圆 df", "Tip da / root df"], `${f(D.da, 3)} / ${f(D.df, 3)} mm`],
                  [["不根切最小变位系数", "Min. shift without undercut"], f(xm, 3)],
                  [["根切？", "Undercut?"], x >= xm - 1e-9 ? api.T("不根切", "no") : api.T("根切（刀具切进了基圆以内的齿根）", "yes (the cutter digs into the root inside the base circle)")]];
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, { z, x } = api.p, r = z / 2;
    const view = 3.2 * Math.PI, sc = Math.min(w * 0.9 / view, h * 0.8 / 9);
    const cx = w * 0.5, cy = h * 0.42 + r * sc;          // 齿坯中心在画面下方；只看顶部几个齿
    const P = (q) => [cx + q[0] * sc, cy - q[1] * sc];
    const ctx = api.ctx, bg = css("--panel") || "#fff";
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    const ra = r + HA_M23 + x;
    ctx.beginPath(); ctx.arc(cx, cy, ra * sc, 0, 2 * Math.PI); ctx.fillStyle = "#b0bec5"; ctx.fill();
    const R = range_M23(z), N = Math.ceil((r * R + 3 * Math.PI) / Math.PI) + 2, cur = s.phi == null ? -R : s.phi;
    const started = api.running || runs_M23[api.scene];
    const last = api.running ? cur : (runs_M23[api.scene] && runs_M23[api.scene].z === z && runs_M23[api.scene].x === x ? R : -R - 1);
    if (started) for (let ph = -R; ph <= last + 1e-9; ph += 0.012) {
      const pts = rack_M23(z, x, ph, N).map(P);
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.fillStyle = bg; ctx.fill();
    }
    [[r, css("--accent"), api.T("分度圆", "pitch circle")], [r * Math.cos(AL_M23), "#2e7d32", api.T("基圆", "base circle")], [r - HA_M23 - CS_M23 + x, css("--muted"), api.T("齿根圆", "root circle")]].forEach(([rad, col, nm], i) => {
      ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(cx, cy, rad * sc, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
      const a = Math.PI * 1.9; api.label(nm, cx + Math.cos(a) * rad * sc + 4, cy + Math.sin(a) * rad * sc + 4 + 12 * (i - 1), col, 11, "left");
    });
    // 当前刀具
    const now = api.running ? cur : (started && last >= R ? R : -R);
    const pts = rack_M23(z, x, now, N).map(P);
    ctx.beginPath(); pts.slice(0, -2).forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.strokeStyle = css("--red"); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    api.label(api.T(`z = ${z}，x = ${x.toFixed(2)}${x < xmin_M23(z) - 1e-9 ? "：根切" : ""}`, `z = ${z}, x = ${x.toFixed(2)}${x < xmin_M23(z) - 1e-9 ? ": undercut" : ""}`), 12, 20, x < xmin_M23(z) - 1e-9 ? css("--red") : css("--ink"), 13);
    api.label(api.T("红线：齿条刀具；灰色：范成出的齿形", "red: rack cutter; grey: generated teeth"), 12, 38, css("--muted"), 11);
  },
});
