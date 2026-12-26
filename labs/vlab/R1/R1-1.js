// R1-1 机器人分类与构型（验证性，第 207 轮新写；第二部分取自《机器人学》1.3 的三维机器人家族）。
// 按前三个关节（决定位置的“手臂”）分构型：直角坐标 PPP（工作空间长方体）、圆柱坐标 RPP（空心圆柱扇形）、球坐标 RRP（空心球扇形）、
// SCARA（两个平行竖轴转动 + 竖直移动，平面上是圆环，适合高速平面取放）、关节型 RRR（近似空心球，最灵活）、并联 Delta（三条闭链，倒碗形，轻载高速）。
// 圆柱坐标机器人工作空间体积 V = (θ/2)·(R² − r²)·h（θ 用弧度）。生活：塔式起重机 = 回转 + 小车径向 + 吊钩升降，即圆柱坐标。
const CFG_R11 = [
  { zh: "直角坐标", en: "Cartesian", code: "PPP" }, { zh: "圆柱坐标", en: "Cylindrical", code: "RPP" }, { zh: "球坐标", en: "Spherical", code: "RRP" },
  { zh: "SCARA", en: "SCARA", code: "RRP（平行竖轴）" }, { zh: "关节型", en: "Articulated", code: "RRR" }, { zh: "并联 Delta", en: "Delta (parallel)", code: "3 条闭链" },
];
const JOBS_R11 = [
  { zh: "电路板插件：0.5 kg 以内，平面内每分钟 120 次取放", en: "PCB insertion: under 0.5 kg, 120 planar picks a minute", ans: 3 },
  { zh: "汽车车身点焊：焊钳 80 kg，要从各个方向接近焊点", en: "Car-body spot welding: an 80 kg gun reaching spots from every direction", ans: 4 },
  { zh: "仓库码垛：6 m × 4 m × 2 m 范围搬运箱子", en: "Warehouse palletising: moving boxes over 6 m × 4 m × 2 m", ans: 0 },
  { zh: "饼干分拣：传送带上每分钟 200 块、每块 20 g", en: "Biscuit sorting: 200 a minute from a conveyor, 20 g each", ans: 5 },
];
const CYL_R11 = { r: 0.2, R: 0.8, h: 0.6, th: 270 };
const VOL_R11 = CYL_R11.th * Math.PI / 180 / 2 * (CYL_R11.R ** 2 - CYL_R11.r ** 2) * CYL_R11.h;
const PICK_R11 = [-1, -1, -1, -1];

WQ.lab({
  title: ["R1-1 机器人分类与构型", "R1-1 Robot types and configurations"],
  goal: ["看六种构型的关节组合和工作空间形状，算圆柱坐标机器人的工作空间体积；为四种任务各选一种构型并说出理由；认出塔吊是哪种构型。",
         "Look at six configurations' joint sets and workspace shapes and compute a cylindrical robot's workspace volume; pick a configuration for each of four jobs and give the reason; identify the configuration of a tower crane."],
  scenes: [
    { id: "bench", name: ["构型与工作空间", "Configurations and workspaces"], hide: ["job", "pick"],
      problem: { title: ["实验台：前三个关节决定机器人“长什么样”", "Test rig: the first three joints decide what a robot is like"],
                 text: ["逐一选六种构型，看俯视和侧视的工作空间形状。再算一台圆柱坐标机器人的工作空间：半径 0.2～0.8 m、升降 0.6 m、回转 270°。", "Select the six configurations in turn and look at the workspace from above and the side. Then work out the workspace of a cylindrical robot: radius 0.2–0.8 m, lift 0.6 m, slewing 270°."] } },
    { id: "robot", robot: true, name: ["为任务选构型", "Choose a configuration for a job"], hide: ["cfg", "vol"],
      problem: { title: ["机器人问题：四个车间来要机器人", "Robot problem: four workshops want robots"],
                 text: ["插件、点焊、码垛、分拣四个任务，各选最合适的构型（每个任务一种）。选的时候想清楚负载、速度、范围、接近方向哪个最要紧。", "Insertion, spot welding, palletising and sorting: choose the best configuration for each. Think about which matters most: payload, speed, reach or approach direction."] } },
    { id: "life", name: ["塔式起重机", "Tower crane"], hide: ["job", "vol"],
      problem: { title: ["生活中的例子：工地上的塔吊是机器人吗", "Everyday example: is a tower crane a robot?"],
                 text: ["塔吊的塔臂能回转，小车沿塔臂前后跑，吊钩上下升降。它的“手臂”是哪种构型？选定后按“提交构型”。", "A tower crane's jib slews, a trolley runs along it and the hook rises and falls. Which configuration is its \"arm\"? Choose and press Submit configuration."] } },
  ],
  params: [
    { id: "cfg", name: ["构型：0 直角 / 1 圆柱 / 2 球 / 3 SCARA / 4 关节 / 5 Delta", "Configuration: 0 Cartesian / 1 cyl. / 2 sph. / 3 SCARA / 4 articulated / 5 Delta"], min: 0, max: 5, step: 1, value: 0, unit: "", digits: 0 },
    { id: "vol", name: ["你算出的工作空间体积", "Your workspace volume"], min: 0, max: 2, step: 0.001, value: 0, unit: "m³", digits: 3 },
    { id: "job", name: ["任务：0 插件 / 1 点焊 / 2 码垛 / 3 分拣", "Job: 0 insertion / 1 welding / 2 palletising / 3 sorting"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "pick", name: ["给这个任务选的构型（同上 0～5）", "Configuration for this job (0–5 as above)"], min: 0, max: 5, step: 1, value: 0, unit: "", digits: 0 },
  ],
  buttons: [{ id: "vsub", name: ["提交体积", "Submit volume"], primary: true }, { id: "assign", name: ["选定", "Assign"] }, { id: "csub", name: ["提交构型", "Submit configuration"] }],
  tasks: [
    { id: "vol", text: ["实验台：算圆柱坐标机器人的工作空间体积，提交（差 2% 以内）。", "Rig: compute the cylindrical robot's workspace volume and submit (within 2%)."],
      demo: { scene: "bench", set: { cfg: 1, vol: +VOL_R11.toFixed(3) }, press: ["vsub"], wait: 1 } },
    { id: "jobs", robot: true, text: ["为四个任务各选一种构型，四个都选对即完成。每个选择说出一条理由（写进报告）。", "Assign a configuration to each of the four jobs; done when all four are right. Give one reason for each choice (in the report)."],
      demo: { scene: "robot", steps: JOBS_R11.map((j, i) => ({ set: { job: i, pick: j.ans }, press: ["assign"] })), wait: 1 } },
    { id: "crane", text: ["塔吊：选出它的构型，提交。", "Tower crane: choose its configuration and submit."],
      demo: { scene: "life", set: { cfg: 1 }, press: ["csub"], wait: 1 } },
  ],
  think: ["同样的前三个关节，后面再加三个腕部关节，工作空间形状变不变？为什么关节型机器人最常见？Delta 为什么不适合搬重物？", "With the same first three joints plus three wrist joints, does the workspace shape change? Why are articulated robots the most common? Why is a Delta unsuited to heavy loads?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "vsub" && sc === "bench") { if (Math.abs(p.vol / VOL_R11 - 1) <= 0.02) { api.done("vol"); s.msg = api.T(`对了：V = (θ/2)(R² − r²)h = ${VOL_R11.toFixed(3)} m³。`, `Correct: V = (θ/2)(R² − r²)h = ${VOL_R11.toFixed(3)} m³.`); } else s.msg = api.T("不对：θ 换成弧度，V = (θ/2)(R² − r²)h。", "Not right: θ in radians, V = (θ/2)(R² − r²)h."); }
    if (id === "assign" && sc === "robot") { PICK_R11[p.job] = p.pick; const ok = JOBS_R11[p.job].ans === p.pick;
      const why = [["SCARA 竖直方向刚、水平方向快，平面取放最合适。", "SCARA is stiff vertically and fast horizontally: ideal for planar picking."], ["关节型能从各个方向接近，负载也大。", "An articulated arm approaches from any direction and carries heavy loads."], ["直角坐标（龙门）范围大、结构简单、精度好。", "A Cartesian gantry covers a large range simply and accurately."], ["Delta 运动部分很轻，适合轻载超高速分拣。", "A Delta's moving parts are very light: ideal for light, very fast sorting."]][[3, 4, 0, 5].indexOf(JOBS_R11[p.job].ans)];
      if (PICK_R11.every((v, i) => v === JOBS_R11[i].ans)) { api.done("jobs"); s.msg = api.T("四个都对了。", "All four right."); } else s.msg = ok ? api.T("这个选对了：" + why[0], "Right: " + why[1]) : api.T("这个不太合适，再想想负载、速度和范围。", "Not the best fit: think about payload, speed and range."); }
    if (id === "csub" && sc === "life") { if (p.cfg === 1) { api.done("crane"); s.msg = api.T("对：回转（R）+ 小车径向（P）+ 升降（P），圆柱坐标。", "Right: slew (R) + trolley (P) + hoist (P): cylindrical."); } else s.msg = api.T("再看看三个运动各是转动还是移动。", "Look again: is each motion a rotation or a translation?"); }
  },
  results(api) { const p = api.p, o = { cfg: CFG_R11[p.cfg].zh, code: CFG_R11[p.cfg].code, vol: VOL_R11.toFixed(3) }; JOBS_R11.forEach((j, i) => { o["j" + (i + 1)] = PICK_R11[i] >= 0 ? CFG_R11[PICK_R11[i]].zh : ""; o["a" + (i + 1)] = CFG_R11[j.ans].zh; }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, rows = [];
    if (sc !== "robot") rows.push([["构型 / 前三个关节", "Configuration / first three joints"], `${api.T(CFG_R11[p.cfg].zh, CFG_R11[p.cfg].en)} / ${CFG_R11[p.cfg].code}`]);
    if (sc === "robot") { rows.push([["任务", "Job"], api.T(JOBS_R11[p.job].zh, JOBS_R11[p.job].en)], [["你选的构型", "Your choice"], api.T(CFG_R11[p.pick].zh, CFG_R11[p.pick].en)], [["已选", "Assigned"], PICK_R11.map((v) => (v >= 0 ? api.T(CFG_R11[v].zh, CFG_R11[v].en) : "—")).join(" / ")]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, ctx = api.ctx, sc = api.scene, k = sc === "robot" ? p.pick : p.cfg;
    const top = [w * 0.27, h * 0.42], side = [w * 0.73, h * 0.62], R = Math.min(w * 0.18, h * 0.3), fill = "rgba(30,136,229,0.18)", ink = css("--ink");
    api.label(api.T("俯视", "top view"), top[0], h * 0.07, css("--muted"), 12, "center"); api.label(api.T("侧视", "side view"), side[0], h * 0.07, css("--muted"), 12, "center");
    api.line(w * 0.5, h * 0.1, w * 0.5, h * 0.9, css("--grid"), 1);
    const ring = (cx, cy, r1, r2, a0, a1) => { ctx.beginPath(); ctx.arc(cx, cy, r2, a0, a1); ctx.arc(cx, cy, r1, a1, a0, true); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = "#1e88e5"; ctx.lineWidth = 1.5; ctx.stroke(); };
    if (k === 0) { api.rect(top[0] - R, top[1] - R * 0.7, 2 * R, 1.4 * R, fill, "#1e88e5"); api.rect(side[0] - R, side[1] - R, 2 * R, R, fill, "#1e88e5");
      api.line(top[0] - R, top[1] - R * 0.7, top[0] + R, top[1] - R * 0.7, ink, 4); api.line(top[0], top[1] - R * 0.7, top[0], top[1] + R * 0.7, ink, 3); }
    if (k === 1) { ring(top[0], top[1], R * 0.25, R, Math.PI * 0.75, Math.PI * 2.25); api.rect(side[0] + R * 0.25 * 0.5, side[1] - R, R * 0.75, R, fill, "#1e88e5");
      api.rect(side[0] - 6, side[1] - R * 1.15, 12, R * 1.15, ink); api.line(side[0], side[1] - R * 0.6, side[0] + R * 0.8, side[1] - R * 0.6, ink, 4); }
    if (k === 2) { ring(top[0], top[1], R * 0.3, R, Math.PI * 0.6, Math.PI * 2.4); ring(side[0], side[1] - R * 0.3, R * 0.3, R, Math.PI * 1.05, Math.PI * 1.95);
      api.circle(side[0], side[1] - R * 0.3, 8, ink); api.line(side[0], side[1] - R * 0.3, side[0] + R * 0.7, side[1] - R * 0.75, ink, 4); }
    if (k === 3) { ring(top[0], top[1], R * 0.3, R, Math.PI * 0.7, Math.PI * 2.3); api.rect(side[0] - R, side[1] - R * 0.35, 2 * R, R * 0.35, fill, "#1e88e5");
      api.line(top[0], top[1], top[0] + R * 0.55, top[1] - R * 0.2, ink, 5); api.line(top[0] + R * 0.55, top[1] - R * 0.2, top[0] + R * 0.85, top[1] + R * 0.25, ink, 4); }
    if (k === 4) { ring(top[0], top[1], R * 0.2, R, 0, Math.PI * 2); ctx.beginPath(); ctx.arc(side[0], side[1] - R * 0.35, R, Math.PI * 0.95, Math.PI * 2.4); ctx.lineTo(side[0], side[1] - R * 0.35); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = "#1e88e5"; ctx.stroke();
      api.line(side[0], side[1], side[0], side[1] - R * 0.35, ink, 6); api.line(side[0], side[1] - R * 0.35, side[0] + R * 0.45, side[1] - R * 0.8, ink, 5); api.line(side[0] + R * 0.45, side[1] - R * 0.8, side[0] + R * 0.85, side[1] - R * 0.55, ink, 4); }
    if (k === 5) { ctx.beginPath(); ctx.arc(top[0], top[1], R * 0.75, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = "#1e88e5"; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(side[0] - R * 0.75, side[1] - R * 0.55); ctx.quadraticCurveTo(side[0], side[1] + R * 0.1, side[0] + R * 0.75, side[1] - R * 0.55); ctx.lineTo(side[0] + R * 0.5, side[1] - R * 0.25); ctx.quadraticCurveTo(side[0], side[1] - R * 0.05, side[0] - R * 0.5, side[1] - R * 0.25); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = "#1e88e5"; ctx.stroke();
      api.rect(side[0] - R * 0.6, side[1] - R * 1.2, R * 1.2, 10, ink); [-1, 0, 1].forEach((d) => api.line(side[0] + d * R * 0.5, side[1] - R * 1.15, side[0] + d * 10, side[1] - R * 0.45, ink, 2)); }
    api.label(`${api.T(CFG_R11[k].zh, CFG_R11[k].en)}  ${CFG_R11[k].code}`, w * 0.5, h * 0.95, ink, 15, "center");
  },
});
