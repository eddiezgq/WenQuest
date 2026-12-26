// R16-3 机器人出厂测试（验证性，第 207 轮新写）。
// 实验台：按 ISO 9283 的方法测位姿准确度 AP 和重复性 RP：在测试立方体的 5 个位姿 P1～P5 上各循环 30 次，量实际到达点（示例值，固定种子）。
//   AP = 30 次重心到指令点的距离；RP = l̄ + 3·S_l，l 是每次到达点到重心的距离，S_l 是它的样本标准差。规格：RP ≤ 0.03 mm、AP ≤ 0.50 mm（示例值）。
// 机器人问题：三台下线机器人的出厂测试单（重复性、准确度、噪声、绝缘电阻、抱闸滑移、满载温升），逐台判合格、不合格。1 号机的 RP、AP 用实验台测出的最差值。
// 生活：电子秤重复性：同一个 100 g 砝码称 5 次：100.2、99.9、100.1、100.0、99.8 g，样本标准差多少？
const SIG_R163 = [0.0050, 0.0055, 0.0060, 0.0070, 0.0065], BIAS_R163 = [[0.12, -0.08, 0.05], [0.18, 0.10, -0.06], [-0.05, 0.22, 0.09], [0.25, -0.15, 0.12], [-0.10, -0.12, 0.20]];   // mm（示例值）
function rng_R163(seed) { let s = seed >>> 0 || 5; return () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; }
function pose_R163(k) {                       // ISO 9283：一个位姿循环 30 次，返回 {pts, ap, rp, lbar, sl}
  const u = rng_R163(1009 + 77 * k), g = () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()), pts = [];
  for (let j = 0; j < 30; j++) pts.push(BIAS_R163[k].map((b) => b + SIG_R163[k] * g()));
  const c = [0, 1, 2].map((i) => pts.reduce((a, p) => a + p[i], 0) / 30), l = pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]));
  const lbar = l.reduce((a, b) => a + b, 0) / 30, sl = Math.sqrt(l.reduce((a, b) => a + (b - lbar) ** 2, 0) / 29);
  return { pts, c, ap: Math.hypot(...c), lbar, sl, rp: lbar + 3 * sl };
}
const POSES_R163 = [0, 1, 2, 3, 4].map(pose_R163), RPW_R163 = Math.max(...POSES_R163.map((r) => r.rp)), APW_R163 = Math.max(...POSES_R163.map((r) => r.ap));
const SPEC_R163 = [
  { k: "rp", zh: "重复性 RP / mm", en: "Repeatability RP / mm", max: 0.03, d: 4 }, { k: "ap", zh: "准确度 AP / mm", en: "Accuracy AP / mm", max: 0.5, d: 3 },
  { k: "noise", zh: "噪声 / dB(A)", en: "Noise / dB(A)", max: 70, d: 0 }, { k: "ins", zh: "绝缘电阻 / MΩ", en: "Insulation / MΩ", min: 10, d: 1 },
  { k: "slip", zh: "抱闸滑移 / °", en: "Brake slip / °", max: 0.1, d: 2 }, { k: "temp", zh: "满载温升 / K", en: "Full-load rise / K", max: 40, d: 0 }];
const UNITS_R163 = [{ rp: RPW_R163, ap: APW_R163, noise: 66, ins: 120, slip: 0.02, temp: 31 }, { rp: 0.024, ap: 0.41, noise: 72, ins: 95, slip: 0.03, temp: 35 }, { rp: 0.019, ap: 0.28, noise: 64, ins: 8.5, slip: 0.01, temp: 29 }];   // 示例值
const fails_R163 = (u) => SPEC_R163.filter((sp) => (sp.max != null ? u[sp.k] > sp.max : u[sp.k] < sp.min));
const SCALEW_R163 = [100.2, 99.9, 100.1, 100.0, 99.8], SMEAN_R163 = SCALEW_R163.reduce((a, b) => a + b, 0) / 5, SSTD_R163 = Math.sqrt(SCALEW_R163.reduce((a, b) => a + (b - SMEAN_R163) ** 2, 0) / 4);
const done_R163 = {}, judged_R163 = {};

WQ.lab({
  title: ["R16-3 机器人出厂测试", "R16-3 Robot end-of-line testing"],
  goal: ["按 ISO 9283 的方法测位姿准确度和重复性，知道为什么要测 5 个位姿、以最差的为准；看三台下线机器人的出厂测试单，逐台判合格；最后算电子秤的重复性。",
         "Measure pose accuracy and repeatability the ISO 9283 way and see why five poses are tested and the worst one counts; read the end-of-line test sheets of three robots and pass or fail each; finally compute a scale's repeatability."],
  scenes: [
    { id: "bench", name: ["准确度与重复性", "Accuracy and repeatability"], hide: ["unit", "pin"],
      problem: { title: ["实验台：同一条指令走 30 次，落点散成一团", "Test rig: the same command 30 times lands in a little cloud"],
                 text: ["在测试立方体的 5 个位姿上各循环 30 次，用测量仪记下实际到达点。每个位姿算 AP（重心离指令点多远）和 RP（l̄ + 3S_l）。5 个位姿都测完，看最差的 RP 是否 ≤ 0.03 mm。", "Cycle 30 times at each of five poses in the test cube and record where the arm actually arrives. For each pose compute AP (how far the barycentre is from the command) and RP (l̄ + 3S_l). Test all five and see whether the worst RP is ≤ 0.03 mm."] } },
    { id: "robot", robot: true, name: ["出厂判定", "Pass or fail"], hide: ["pose", "pin"],
      problem: { title: ["机器人问题：三台下线，哪台能出厂？", "Robot problem: three robots off the line — which may ship?"],
                 text: ["每台测六项：重复性 ≤ 0.03 mm、准确度 ≤ 0.50 mm、噪声 ≤ 70 dB(A)、绝缘电阻 ≥ 10 MΩ、抱闸滑移 ≤ 0.10°、满载温升 ≤ 40 K（规格为示例值）。任何一项不合格就不能出厂。逐台判定。", "Each robot is tested on six items: repeatability ≤ 0.03 mm, accuracy ≤ 0.50 mm, noise ≤ 70 dB(A), insulation ≥ 10 MΩ, brake slip ≤ 0.10°, full-load rise ≤ 40 K (sample specs). Any failed item stops shipment. Judge each robot."] } },
    { id: "life", name: ["电子秤", "Kitchen scale"], hide: ["pose", "unit"],
      problem: { title: ["生活中的例子：秤准不准，先看重复性", "Everyday example: before asking if a scale is right, see if it repeats"],
                 text: ["同一个 100 g 砝码称 5 次：100.2、99.9、100.1、100.0、99.8 g。算样本标准差（除以 n − 1）。", "Weigh the same 100 g weight five times: 100.2, 99.9, 100.1, 100.0, 99.8 g. Compute the sample standard deviation (divide by n − 1)."] } },
  ],
  params: [
    { id: "pose", name: ["测试位姿 P1～P5", "Test pose P1–P5"], min: 1, max: 5, step: 1, value: 1, unit: "", digits: 0 },
    { id: "unit", name: ["机器人编号", "Robot number"], min: 1, max: 3, step: 1, value: 1, unit: "", digits: 0 },
    { id: "pin", name: ["你算出的标准差", "Your standard deviation"], min: 0, max: 1, step: 0.001, value: 0, unit: "g", digits: 3 },
  ],
  buttons: [{ id: "run", name: ["循环 30 次", "Cycle 30 times"], primary: true }, { id: "ok", name: ["判合格", "Pass"] }, { id: "ng", name: ["判不合格", "Fail"] }, { id: "psub", name: ["提交标准差", "Submit"] }],
  tasks: [
    { id: "iso", text: ["实验台：5 个位姿各循环 30 次（表 1），找出最差的 RP 和 AP。", "Rig: cycle 30 times at each of the five poses (Table 1) and find the worst RP and AP."],
      demo: { scene: "bench", steps: [1, 2, 3, 4, 5].map((k) => ({ set: { pose: k }, press: ["run"] })), press: [], wait: 1 } },
    { id: "judge", robot: true, text: ["出厂判定：三台逐台判合格或不合格，三台都判对。", "Pass or fail: judge all three robots correctly."],
      demo: { scene: "robot", steps: [1, 2, 3].map((k) => ({ set: { unit: k }, press: [fails_R163(UNITS_R163[k - 1]).length ? "ng" : "ok"] })), press: [], wait: 1 } },
    { id: "life", text: ["电子秤：算出样本标准差，提交（差 0.002 g 以内）。", "Scale: compute the sample standard deviation and submit (within 0.002 g)."], demo: { scene: "life", set: { pin: +SSTD_R163.toFixed(3) }, press: ["psub"], wait: 1 } },
  ],
  think: ["只在 P1 测一次，RP 看起来很好——为什么标准要 5 个位姿、以最差的为准？重复性好、准确度差的机器人适合做什么（示教编程还是离线编程）？出厂测试里哪几项是安全项，不合格绝不能返修了事？",
          "Tested at P1 alone the RP looks excellent — why does the standard use five poses and take the worst? What is a robot with good repeatability but poor accuracy fit for — teach programming or offline programming? Which end-of-line items are safety items that must never be waved through after rework?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "run" && sc === "bench") { const r = POSES_R163[p.pose - 1]; done_R163[p.pose] = r; s.pose = p.pose; const all = [1, 2, 3, 4, 5].every((k) => done_R163[k]); if (all) api.done("iso");
      s.msg = api.T(`P${p.pose}：AP ${f(r.ap, 3)} mm，l̄ ${f(r.lbar, 4)} mm，S_l ${f(r.sl, 4)} mm，RP ${f(r.rp, 4)} mm。${all ? `5 个位姿最差 RP ${f(RPW_R163, 4)} mm（P${POSES_R163.findIndex((x) => x.rp === RPW_R163) + 1}），${RPW_R163 <= 0.03 ? "合格" : "不合格"}。` : ""}`,
        `P${p.pose}: AP ${f(r.ap, 3)} mm, l̄ ${f(r.lbar, 4)} mm, S_l ${f(r.sl, 4)} mm, RP ${f(r.rp, 4)} mm.${all ? ` Worst RP over five poses ${f(RPW_R163, 4)} mm (P${POSES_R163.findIndex((x) => x.rp === RPW_R163) + 1}) — ${RPW_R163 <= 0.03 ? "pass" : "fail"}.` : ""}`); }
    if ((id === "ok" || id === "ng") && sc === "robot") { const u = UNITS_R163[p.unit - 1], bad = fails_R163(u), right = (id === "ng") === (bad.length > 0);
      if (right) { judged_R163[p.unit] = true; if ([1, 2, 3].every((k) => judged_R163[k])) api.done("judge");
        s.msg = bad.length ? api.T(`对：${p.unit} 号机 ${bad.map((b) => b.zh.split(" /")[0]).join("、")} 不合格，不能出厂。`, `Right: robot ${p.unit} fails ${bad.map((b) => b.en.split(" /")[0]).join(", ")} and may not ship.`) : api.T(`对：${p.unit} 号机六项全部合格，可以出厂。`, `Right: robot ${p.unit} passes all six items and may ship.`); }
      else s.msg = api.T(`不对：再逐项对照规格看 ${p.unit} 号机。`, `Not right: check robot ${p.unit} against each spec again.`); }
    if (id === "psub" && sc === "life") { if (Math.abs(p.pin - SSTD_R163) <= 0.002) { api.done("life"); s.msg = api.T(`对了：平均 100.0 g，偏差平方和 0.10，除以 4 再开方 = ${f(SSTD_R163, 3)} g。`, `Correct: mean 100.0 g, squared deviations sum to 0.10, divide by 4 and take the root: ${f(SSTD_R163, 3)} g.`); } else s.msg = api.T("不对：偏差平方和除以 n − 1 = 4，再开方。", "Not right: sum of squared deviations ÷ (n − 1) = 4, then the square root."); }
  },
  results(api) { const o = { rpw: RPW_R163.toFixed(4), apw: APW_R163.toFixed(3), std: SSTD_R163.toFixed(3) };
    [1, 2, 3, 4, 5].forEach((k) => { const r = done_R163[k]; o["ap" + k] = r ? r.ap.toFixed(3) : ""; o["rp" + k] = r ? r.rp.toFixed(4) : ""; });
    [1, 2, 3].forEach((k) => { o["u" + k] = fails_R163(UNITS_R163[k - 1]).length ? "不合格" : "合格"; }); return o; },
  readouts(api, s) { const rows = [], f = api.fmt;
    if (api.scene === "bench") rows.push([["已测位姿", "Poses done"], [1, 2, 3, 4, 5].filter((k) => done_R163[k]).map((k) => "P" + k).join(" ") || "—"]);
    if (api.scene === "robot") rows.push([["已判对", "Judged right"], [1, 2, 3].filter((k) => judged_R163[k]).map((k) => k + api.T(" 号", "")).join(" ") || "—"]);
    if (s.msg) rows.push([["结果", "Result"], s.msg]); void f; return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), ink = css("--ink"), sc = api.scene;
    if (sc === "life") { const o = api.plot(w * 0.1, h * 0.12, w * 0.6, h * 0.62, [{ pts: SCALEW_R163.map((v, i) => [i + 1, v]), color: "#1e88e5" }], { xmin: 0.5, xmax: 5.5, ymin: 99.6, ymax: 100.4, xlabel: api.T("次", "trial"), ylabel: "g" });
      SCALEW_R163.forEach((v, i) => { api.circle(o.X(i + 1), o.Y(v), 5, "#1e88e5", null); api.label(String(v.toFixed(1)), o.X(i + 1), o.Y(v) - 10, ink, 11, "center"); }); api.line(o.X(0.5), o.Y(100), o.X(5.5), o.Y(100), "#fb8c00", 1, [5, 4]); return; }
    if (sc === "robot") { const x0 = w * 0.05, y0 = h * 0.1, cw = [w * 0.3, w * 0.16, w * 0.14, w * 0.14, w * 0.14], rh = Math.min(30, h * 0.1);
      const cells = [[api.T("项目", "Item"), api.T("规格", "Spec"), api.T("1 号", "No. 1"), api.T("2 号", "No. 2"), api.T("3 号", "No. 3")], ...SPEC_R163.map((sp) => [api.T(sp.zh, sp.en), (sp.max != null ? "≤ " + sp.max : "≥ " + sp.min), ...UNITS_R163.map((u) => api.fmt(u[sp.k], sp.d))])];
      cells.forEach((r, i) => { let x = x0; r.forEach((t, j) => { if (j - 2 === api.p.unit - 1) api.rect(x, y0 + i * rh, cw[j], rh, "rgba(255,183,77,0.25)", null); api.label(t, x + 6, y0 + i * rh + rh * 0.65, i === 0 ? mu : ink, 12); x += cw[j]; }); api.line(x0, y0 + (i + 1) * rh, x, y0 + (i + 1) * rh, css("--grid"), 1); });
      api.label(api.T("出厂测试单（示例值）：高亮的是当前机器人", "End-of-line test sheet (sample values): current robot highlighted"), x0, y0 + 8 * rh, mu, 12); return; }
    const r = s.pose ? POSES_R163[s.pose - 1] : null, cx = w * 0.27, cy = h * 0.47, R = Math.min(w * 0.22, h * 0.38), sc2 = R / 0.04;
    api.circle(cx, cy, R, null, css("--grid")); api.line(cx - R, cy, cx + R, cy, css("--grid"), 1); api.line(cx, cy - R, cx, cy + R, css("--grid"), 1);
    if (r) { r.pts.forEach((p) => api.circle(cx + (p[0] - r.c[0]) * sc2, cy - (p[1] - r.c[1]) * sc2, 3, "#1e88e5", null)); api.circle(cx, cy, r.rp * sc2, null, "#e53935"); api.circle(cx, cy, 0.03 * sc2, null, "#fb8c00");
      api.label(api.T(`P${s.pose} 落点（相对重心，xy 投影）`, `P${s.pose} hits (about barycentre, xy view)`), cx - R, cy - R - 10, mu, 12); api.label(api.T("红圈 RP，橙圈 0.03 mm", "red: RP, orange: 0.03 mm"), cx - R, cy + R + 20, mu, 12); }
    else api.label(api.T("按“循环 30 次”", "press Cycle 30 times"), cx - 60, cy, mu, 13);
    const ks = [1, 2, 3, 4, 5].map((k) => done_R163[k] ? done_R163[k].rp : 0), bx = w * 0.58, by = h * 0.12, bw = w * 0.36, bh = h * 0.56, top = 0.04;
    api.rect(bx, by, bw, bh, null, css("--grid")); ks.forEach((v, i) => { const hh = v / top * bh, x = bx + i * bw / 5 + bw * 0.03; if (v) api.rect(x, by + bh - hh, bw / 5 * 0.74, hh, v <= 0.03 ? "#42a5f5" : "#ef5350", null, 3); api.label("P" + (i + 1), x + bw / 10 * 0.74, by + bh + 16, mu, 12, "center"); if (v) api.label(api.fmt(v, 4), x + bw / 10 * 0.74, by + bh - hh - 5, ink, 11, "center"); });
    const yl = by + bh - 0.03 / top * bh; api.line(bx, yl, bx + bw, yl, "#fb8c00", 1, [5, 4]); api.label("RP ≤ 0.03 mm", bx + 4, yl - 5, "#fb8c00", 11); api.label(api.T("各位姿 RP / mm", "RP per pose / mm"), bx, by - 8, mu, 12);
  },
});
