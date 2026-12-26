// R9-3 整机布置与干涉（综合性，第 207 轮新写；第二部分取自《机器人学》30.1 调连杆长度满足工作空间）。
// 侧视平面工位（示例值，单位 m）：机器人看成平面 2R（大臂 0.40、小臂 0.36，肘关节 ±150°），肩关节装在底座上，位置 X、高度 H 由学生定。
// 三个目标点：输送带取件 (0.20, 0.85)、机床卡盘 (1.20, 0.95)、料架上层 (0.62, 1.50)。障碍：防护立柱 [0.42, 0.50] × [0, 0.90]、机床床身 [1.05, 1.75] × [0, 0.80]、
//   机床顶罩 [1.05, 1.75] × [1.25, 1.40]、输送带 [−0.2, 0.25] × [0, 0.70]；两根连杆离障碍至少 0.04 m，不碰地面、不碰自己的底座；底座不能落在障碍上（左右各留 0.12 m）。
// 每个目标两种肘部朝向里有一种不干涉即可（逆解）。本程序按 1 cm 网格搜索：可行布置 473 个，最矮底座 H = 0.75 m（X 0.64～0.73 m）。
// 生活：车库里开车门：门长 1.1 m、开到 65°，车身旁边至少要留 1.1 × sin 65° = 0.997 m（示例值）。
const ARM_R93 = { l1: 0.40, l2: 0.36, q2lim: 150 }, CLR_R93 = 0.04;
const TGT_R93 = [[0.20, 0.85, "输送带取件", "conveyor pick"], [1.20, 0.95, "机床卡盘", "machine chuck"], [0.62, 1.50, "料架上层", "upper shelf"]];
const OBS_R93 = [[0.42, 0.0, 0.50, 0.90, "防护立柱", "guard post"], [1.05, 0.0, 1.75, 0.80, "机床床身", "machine bed"], [1.05, 1.25, 1.75, 1.40, "机床顶罩", "machine hood"], [-0.2, 0.0, 0.25, 0.70, "输送带", "conveyor"]];
function ik_R93(dx, dy, up) { const A = ARM_R93, r2 = dx * dx + dy * dy, c = (r2 - A.l1 ** 2 - A.l2 ** 2) / (2 * A.l1 * A.l2); if (c < -1 || c > 1) return null; const q2 = (up ? -1 : 1) * Math.acos(c), q1 = Math.atan2(dy, dx) - Math.atan2(A.l2 * Math.sin(q2), A.l1 + A.l2 * Math.cos(q2)); if (Math.abs(q2) > A.q2lim * Math.PI / 180) return null; return [q1, q2]; }
const inBox_R93 = (x, y, b, m) => x > b[0] - m && x < b[2] + m && y > b[1] - m && y < b[3] + m;
function segHits_R93(a, b, base) { for (let k = 0; k <= 40; k++) { const t = k / 40, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t; if (y < 0.03) return "floor"; for (const o of OBS_R93) if (inBox_R93(x, y, o, CLR_R93)) return o; if (base && x > base[0] - 0.12 && x < base[0] + 0.12 && y < base[1] - 0.05) return "pedestal"; } return null; }
function pose_R93(X, H, tgt) {                // 两种肘部朝向里找一种不干涉的；返回 {ok, q, E, why}
  const S = [X, H]; let best = null;
  for (const up of [true, false]) { const q = ik_R93(tgt[0] - X, tgt[1] - H, up); if (!q) { best = best || { ok: false, why: "reach" }; continue; }
    const E = [X + ARM_R93.l1 * Math.cos(q[0]), H + ARM_R93.l1 * Math.sin(q[0])], T = [tgt[0], tgt[1]], hit = segHits_R93(S, E, S) || segHits_R93(E, T, S);
    if (!hit) return { ok: true, q, E, up }; best = { ok: false, why: "hit", hit, q, E, up }; }
  return best;
}
function layout_R93(X, H) {
  const base = [X, H]; for (const o of OBS_R93) if (inBox_R93(X, H, o, 0.1) || (X > o[0] - 0.12 && X < o[2] + 0.12 && o[1] < 0.01)) return { ok: false, base: true, poses: [] };
  const poses = TGT_R93.map((t) => pose_R93(X, H, t)); return { ok: poses.every((p) => p.ok), poses, base: false };
}
const OKS_R93 = (() => { const o = []; for (let i = 0; i <= 140; i++) for (let j = 20; j <= 130; j++) { const X = i / 100, H = j / 100; if (layout_R93(X, H).ok) o.push([X, H]); } return o; })();
const HMIN_R93 = Math.min(...OKS_R93.map((v) => v[1])), XHMIN_R93 = OKS_R93.find((v) => v[1] === HMIN_R93)[0];
const DOOR_R93 = { L: 1.1, a: 65 }, DCLR_R93 = DOOR_R93.L * Math.sin(DOOR_R93.a * Math.PI / 180);

WQ.lab({
  title: ["R9-3 整机布置与干涉", "R9-3 Cell layout and interference"],
  goal: ["在一个有立柱、机床和输送带的工位里给机器人定安装位置和底座高度：三个目标点都要够得着，两根连杆在每个姿态都不碰障碍、不碰地面；再找最矮（最省钱）的底座；最后算车库里开车门要留多宽。第二部分按工位调连杆长度。",
         "In a cell with a guard post, a machine tool and a conveyor, choose the robot's mounting position and pedestal height so all three targets are reachable and neither link touches an obstacle or the floor in any pose; then find the lowest (cheapest) pedestal; finally work out how much room a car door needs in a garage. Part 2 tunes the link lengths to the cell."],
  scenes: [
    { id: "bench", name: ["定安装位置", "Placing the robot"], hide: ["din"],
      problem: { title: ["实验台：机器人放哪儿，三个点都够得着又不撞", "Test rig: where can the robot stand so it reaches all three points without hitting anything?"],
                 text: ["侧视图。改底座位置 X 和高度 H，看三个目标点各自能不能到、哪根连杆撞了什么（离障碍至少 4 cm）。肘部朝上、朝下两种解有一种不撞就行。", "Side view. Change the base position X and height H and see, for each target, whether it is reachable and which link hits what (at least 4 cm clearance). Either elbow-up or elbow-down may be used, whichever is clear."] } },
    { id: "robot", robot: true, name: ["最矮的底座", "The lowest pedestal"], hide: ["din"],
      problem: { title: ["机器人问题：底座做矮一点，省材料、更稳", "Robot problem: a lower pedestal saves material and is stiffer"],
                 text: ["同一个工位。在所有可行的布置里，底座最矮能做到多高？找出来（不高于最矮值 2 cm）。", "The same cell. Of all workable layouts, how low can the pedestal be? Find it (within 2 cm of the lowest)."] } },
    { id: "life", name: ["车库开车门", "Opening a car door in a garage"], hide: ["X", "H"],
      problem: { title: ["生活中的例子：车停多靠墙，门才打得开", "Everyday example: how close to the wall can you park and still open the door?"],
                 text: ["车门长 1.1 m（铰链到门边），要开到 65° 才方便下车（示例值）。车身和墙之间至少要留多宽？", "The door is 1.1 m from hinge to edge and must open to 65° to get out comfortably (sample values). How much room is needed between car and wall?"] } },
  ],
  params: [
    { id: "X", name: ["底座位置 X", "Base position X"], min: 0, max: 1.4, step: 0.01, value: 0.3, unit: "m", digits: 2 },
    { id: "H", name: ["肩关节高度 H（底座高）", "Shoulder height H (pedestal)"], min: 0.2, max: 1.3, step: 0.01, value: 0.5, unit: "m", digits: 2 },
    { id: "din", name: ["你算出的车门间距", "Your door clearance"], min: 0, max: 2, step: 0.001, value: 0, unit: "m", digits: 3 },
  ],
  buttons: [{ id: "chk", name: ["检查布置", "Check layout"], primary: true }, { id: "dsub", name: ["提交间距", "Submit clearance"] }],
  tasks: [
    { id: "place", text: ["实验台：找一个布置，三个点都够得着、不干涉，按“检查布置”。", "Rig: find a layout reaching all three points without interference and press Check layout."], demo: { scene: "bench", set: { X: 0.7, H: 0.95 }, press: ["chk"], wait: 1 } },
    { id: "low", robot: true, text: ["最矮底座：可行且 H 不高于最矮值 2 cm，按“检查布置”。", "Lowest pedestal: workable, with H within 2 cm of the lowest; press Check layout."], demo: { scene: "robot", set: { X: XHMIN_R93, H: HMIN_R93 }, press: ["chk"], wait: 1 } },
    { id: "life", text: ["车门：算车身与墙至少要留的距离，提交（差 1% 以内）。", "Car door: compute the least room between car and wall and submit (within 1%)."], demo: { scene: "life", set: { din: +DCLR_R93.toFixed(3) }, press: ["dsub"], wait: 1 } },
  ],
  think: ["为什么底座放在立柱和机床之间才行？两种肘部朝向各在什么时候更好？只检查目标点的姿态够不够——两个目标之间的运动路径会不会撞（要做路径检查）？",
          "Why must the base go between the post and the machine? When is each elbow configuration better? Is checking the target poses enough, or could the motion between targets still collide (a path check is needed)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "chk" && sc !== "life") { const L = layout_R93(p.X, p.H);
      if (L.ok) { api.done("place"); if (sc === "robot" && p.H <= HMIN_R93 + 0.02) api.done("low"); }
      const why = (q, t) => q.ok ? api.T("可以", "OK") : q.why === "reach" ? api.T("够不着", "out of reach") : api.T(`撞${typeof q.hit === "string" ? (q.hit === "floor" ? "地面" : "底座") : q.hit[4]}`, `hits ${typeof q.hit === "string" ? q.hit : q.hit[5]}`);
      s.msg = L.base ? api.T("底座落在障碍上了。", "The base sits on an obstacle.") : TGT_R93.map((t, i) => `${api.T(t[2], t[3])}：${why(L.poses[i], t)}`).join(api.T("；", "; ")) + (L.ok ? (sc === "robot" ? (p.H <= HMIN_R93 + 0.02 ? api.T(` 可行，最矮约 ${f(HMIN_R93, 2)} m。`, ` Workable; the lowest is about ${f(HMIN_R93, 2)} m.`) : api.T(" 可行，但底座还能更矮。", " Workable, but the pedestal could be lower.")) : api.T(" 可行。", " Workable.")) : ""); }
    if (id === "dsub" && sc === "life") { if (Math.abs(p.din - DCLR_R93) <= 0.01 * DCLR_R93) { api.done("life"); s.msg = api.T(`对了：1.1 × sin 65° = ${f(DCLR_R93, 3)} m。`, `Correct: 1.1 × sin 65° = ${f(DCLR_R93, 3)} m.`); } else s.msg = api.T("不对：门边离车身的垂直距离 = 门长 × sin 开角。", "Not right: the door edge's distance from the car = door length × sin(opening angle)."); }
  },
  results(api) { const p = api.p, L = layout_R93(p.X, p.H); return { X: p.X.toFixed(2), H: p.H.toFixed(2), ok: L.ok ? "可行 workable" : "不可行 not workable", n: String(OKS_R93.length), hmin: HMIN_R93.toFixed(2), xh: XHMIN_R93.toFixed(2), door: DCLR_R93.toFixed(3),
    p1: L.poses[0] && L.poses[0].ok ? (L.poses[0].up ? "肘上 up" : "肘下 down") : "—", p2: L.poses[1] && L.poses[1].ok ? (L.poses[1].up ? "肘上 up" : "肘下 down") : "—", p3: L.poses[2] && L.poses[2].ok ? (L.poses[2].up ? "肘上 up" : "肘下 down") : "—" }; },
  readouts(api, s) { const rows = []; if (api.scene !== "life") rows.push([["连杆", "Links"], api.T("大臂 0.40 m、小臂 0.36 m，肘 ±150°，离障碍 ≥ 4 cm", "upper 0.40 m, fore 0.36 m, elbow ±150°, clearance ≥ 4 cm")]); if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p;
    if (sc === "life") { const wx = w * 0.15, cy = h * 0.55; api.rect(wx - 14, h * 0.1, 14, h * 0.8, "#bdbdbd", ink); const cx = wx + 160, L = 140, a = DOOR_R93.a * Math.PI / 180;
      api.rect(cx, cy - 20, 260, 40, "#90caf9", ink, 8);
      api.line(cx + L, cy - 20, cx + L - L * Math.cos(a), cy - 20 - L * Math.sin(a), "#1565c0", 4); api.label("65°", cx + L - 36, cy - 30, ink, 12); api.label("1.1 m", cx + L - 70, cy - 70, mu, 12);
      api.arrow(cx + L - L * Math.cos(a), cy - 20 - L * Math.sin(a) - 0, wx, cy - 20 - L * Math.sin(a), css("--red"), 1); api.label(api.T("铰链在门的前端", "hinge at the door's front edge"), cx + 120, cy + 40, mu, 11); return; }
    const S = Math.min(w / 2.2, h / 1.85), ox = w * 0.1, oy = h * 0.93, X = (x) => ox + x * S, Y = (y) => oy - y * S;
    api.line(X(-0.25), Y(0), X(1.85), Y(0), ink, 2);
    OBS_R93.forEach((o) => { api.rect(X(o[0]), Y(o[3]), (o[2] - o[0]) * S, (o[3] - o[1]) * S, "#cfd8dc", ink); api.label(api.T(o[4], o[5]), X((o[0] + o[2]) / 2), Y(o[3]) - 4, mu, 10, "center"); });
    api.rect(X(p.X - 0.1), Y(p.H - 0.05), 0.2 * S, (p.H - 0.05) * S, "#ffe0b2", ink);
    const L = layout_R93(p.X, p.H);
    TGT_R93.forEach((t, i) => { const q = L.poses[i]; const col = q && q.ok ? "#43a047" : css("--red");
      if (q && q.E) { api.line(X(p.X), Y(p.H), X(q.E[0]), Y(q.E[1]), col, 4); api.line(X(q.E[0]), Y(q.E[1]), X(t[0]), Y(t[1]), col, 3); api.circle(X(q.E[0]), Y(q.E[1]), 3, "#fff", col); }
      api.circle(X(t[0]), Y(t[1]), 5, col); const lf = t[0] < 0.4; api.label(api.T(t[2], t[3]), X(t[0]) + (lf ? -7 : 7), Y(t[1]) - 8, col, 11, lf ? "right" : "left"); });
    api.circle(X(p.X), Y(p.H), 5, "#fff", ink);
    const ctx = api.ctx; ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = css("--line"); ctx.beginPath(); ctx.arc(X(p.X), Y(p.H), 0.76 * S, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    api.label(api.T("绿：到得了且不撞　红：够不着或撞上　虚线圆：最大伸长 0.76 m", "green: reached and clear   red: out of reach or colliding   dashed: full reach 0.76 m"), w * 0.03, h * 0.05, mu, 11);
  },
});
