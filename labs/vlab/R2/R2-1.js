// R2-1 位姿表示：旋转矩阵、四元数、旋量（验证性，第 207 轮新写；第二部分取自《机器人学》6.4，给定旋量看刚体运动）。
// 同一个转动的几种写法：示教器 ABC（按 Z-Y-X 顺序，R = Rz(A)·Ry(B)·Rx(C)）、旋转矩阵 R、轴角（单位轴 ω、转角 θ）、四元数 q = (w, x, y, z) = (cos θ/2, ω sin θ/2)。
// q 与 −q 表示同一个转动。B = ±90° 时 Z-Y-X 欧拉角奇异（万向节锁）：只有 A ∓ C 起作用，A、C 同时加同一个角（B = +90° 时）R 不变。
// 机器人：一台控制器用四元数报告工具姿态，另一台示教器要输入 ABC，需要换算。生活：手机陀螺仪积分得到的就是四元数。
const D2R_R21 = Math.PI / 180;
const mm_R21 = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
const Rz_R21 = (a) => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
const Ry_R21 = (a) => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const Rx_R21 = (a) => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const Rabc_R21 = (A, B, C) => mm_R21(mm_R21(Rz_R21(A * D2R_R21), Ry_R21(B * D2R_R21)), Rx_R21(C * D2R_R21));
function quat_R21(R) { const t = R[0][0] + R[1][1] + R[2][2]; let w, x, y, z;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; w = s / 4; x = (R[2][1] - R[1][2]) / s; y = (R[0][2] - R[2][0]) / s; z = (R[1][0] - R[0][1]) / s; }
  else if (R[0][0] > R[1][1] && R[0][0] > R[2][2]) { const s = Math.sqrt(1 + R[0][0] - R[1][1] - R[2][2]) * 2; w = (R[2][1] - R[1][2]) / s; x = s / 4; y = (R[0][1] + R[1][0]) / s; z = (R[0][2] + R[2][0]) / s; }
  else if (R[1][1] > R[2][2]) { const s = Math.sqrt(1 + R[1][1] - R[0][0] - R[2][2]) * 2; w = (R[0][2] - R[2][0]) / s; x = (R[0][1] + R[1][0]) / s; y = s / 4; z = (R[1][2] + R[2][1]) / s; }
  else { const s = Math.sqrt(1 + R[2][2] - R[0][0] - R[1][1]) * 2; w = (R[1][0] - R[0][1]) / s; x = (R[0][2] + R[2][0]) / s; y = (R[1][2] + R[2][1]) / s; z = s / 4; }
  if (w < 0) { w = -w; x = -x; y = -y; z = -z; } return [w, x, y, z]; }
const axang_R21 = (q) => { const th = 2 * Math.acos(Math.min(1, q[0])), s = Math.sin(th / 2); return { th: th / D2R_R21, ax: s > 1e-9 ? [q[1] / s, q[2] / s, q[3] / s] : [0, 0, 1] }; };
const fro_R21 = (A, B) => Math.sqrt(A.reduce((s, r, i) => s + r.reduce((t, v, j) => t + (v - B[i][j]) ** 2, 0), 0));
const T0_R21 = { A: 30, B: 45, C: 60 };
const Q0_R21 = quat_R21(Rabc_R21(T0_R21.A, T0_R21.B, T0_R21.C)), TH0_R21 = axang_R21(Q0_R21).th;
const RB_R21 = { A: 20, B: -35, C: 110 }, QRB_R21 = quat_R21(Rabc_R21(RB_R21.A, RB_R21.B, RB_R21.C));
const MEMO_R21 = { R: null, A: 0, B: 0, C: 0 };

WQ.lab({
  title: ["R2-1 位姿表示：旋转矩阵、四元数、旋量", "R2-1 Pose representations: rotation matrix, quaternion, screw"],
  goal: ["把同一个转动分别写成示教器 ABC、旋转矩阵、轴角和四元数，互相换算；在 B = 90° 处找到万向节锁；把一台控制器报告的四元数换成另一台示教器要的 ABC。第二部分在三维里看旋量运动。",
         "Write one rotation as pendant ABC angles, a rotation matrix, axis–angle and a quaternion, and convert between them; find gimbal lock at B = 90°; convert one controller's quaternion into the ABC another pendant needs. Part 2 shows screw motion in 3D."],
  scenes: [
    { id: "bench", name: ["一个转动，四种写法", "One rotation, four forms"], hide: [],
      problem: { title: ["实验台：示教器上的 A、B、C 到底是什么", "Test rig: what exactly are A, B, C on the pendant?"],
                 text: ["调 A、B、C（Z-Y-X 顺序），看工具坐标系怎样转、矩阵和四元数怎样变。A = 30°、B = 45°、C = 60° 时，四元数和转角各是多少？再把 B 调到 90°，试试万向节锁。", "Adjust A, B, C (Z-Y-X order) and watch the tool frame turn and the matrix and quaternion change. At A = 30°, B = 45°, C = 60°, what are the quaternion and the rotation angle? Then set B to 90° and try gimbal lock."] } },
    { id: "robot", robot: true, name: ["两台控制器之间换算", "Converting between controllers"], hide: ["qw", "qx", "qy", "qz", "th"],
      problem: { title: ["机器人问题：把程序从一台机器人搬到另一台", "Robot problem: moving a program from one robot to another"],
                 text: ["旧机器人的程序里工具姿态写成四元数（读数栏给出），新机器人的示教器只认 ABC（Z-Y-X）。把 A、B、C 调到和这个四元数一样的姿态，提交。", "The old robot's program stores the tool orientation as a quaternion (shown in the readings); the new robot's pendant only takes ABC (Z-Y-X). Set A, B, C to the same orientation and submit."] } },
  ],
  params: [
    { id: "A", name: ["A（绕 Z）", "A (about Z)"], min: -180, max: 180, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "B", name: ["B（绕 Y）", "B (about Y)"], min: -90, max: 90, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "C", name: ["C（绕 X）", "C (about X)"], min: -180, max: 180, step: 1, value: 0, unit: "°", digits: 0 },
    { id: "qw", name: ["你算出的 w", "Your w"], min: -1, max: 1, step: 0.001, value: 0, unit: "", digits: 3 },
    { id: "qx", name: ["你算出的 x", "Your x"], min: -1, max: 1, step: 0.001, value: 0, unit: "", digits: 3 },
    { id: "qy", name: ["你算出的 y", "Your y"], min: -1, max: 1, step: 0.001, value: 0, unit: "", digits: 3 },
    { id: "qz", name: ["你算出的 z", "Your z"], min: -1, max: 1, step: 0.001, value: 0, unit: "", digits: 3 },
    { id: "th", name: ["你算出的转角 θ", "Your rotation angle θ"], min: 0, max: 180, step: 0.1, value: 0, unit: "°", digits: 1 },
  ],
  buttons: [{ id: "qsub", name: ["提交四元数", "Submit quaternion"], primary: true }, { id: "tsub", name: ["提交转角", "Submit angle"] }, { id: "memo", name: ["记下这个姿态", "Remember this pose"] }, { id: "cmp", name: ["和记下的比较", "Compare"] }, { id: "sub", name: ["提交 ABC", "Submit ABC"] }],
  tasks: [
    { id: "q", text: ["实验台：A = 30°、B = 45°、C = 60°，由旋转矩阵算四元数（w 取正），提交（每个分量差 0.003 以内）。", "Rig: at A = 30°, B = 45°, C = 60°, compute the quaternion from the matrix (w positive) and submit (each component within 0.003)."],
      demo: { scene: "bench", set: { A: 30, B: 45, C: 60, qw: +Q0_R21[0].toFixed(3), qx: +Q0_R21[1].toFixed(3), qy: +Q0_R21[2].toFixed(3), qz: +Q0_R21[3].toFixed(3) }, press: ["qsub"], wait: 1 } },
    { id: "th", text: ["实验台：同一姿态，算总转角 θ（轴角表示），提交（差 0.3° 以内）。三个角加起来是 135°，θ 为什么不是 135°？", "Rig: at the same pose, compute the total angle θ (axis–angle) and submit (within 0.3°). The three angles add to 135°: why is θ not 135°?"],
      demo: { scene: "bench", set: { A: 30, B: 45, C: 60, th: +TH0_R21.toFixed(1) }, press: ["tsub"], wait: 1 } },
    { id: "lock", text: ["实验台：B = 90°，按“记下”，再把 A、C 都加上同一个角度（至少 20°），按“比较”：姿态没变就是万向节锁。", "Rig: at B = 90° press Remember, then add the same angle (at least 20°) to both A and C and press Compare: an unchanged pose is gimbal lock."],
      demo: { scene: "bench", set: { A: 10, B: 90, C: 20 }, press: ["memo"], steps: [{ set: { A: 50, C: 60 }, press: ["cmp"] }], wait: 1 } },
    { id: "conv", robot: true, text: ["换算：把 A、B、C 调到与旧程序四元数相同的姿态，提交（姿态差 0.5° 以内）。", "Convert: set A, B, C to the same orientation as the old program's quaternion and submit (within 0.5°)."],
      demo: { scene: "robot", set: { A: RB_R21.A, B: RB_R21.B, C: RB_R21.C }, press: ["sub"], wait: 1 } },
  ],
  think: ["为什么机器人控制器内部多用四元数，而示教器给人看的是 ABC？两个姿态之间插值，用四元数球面插值和直接插 ABC 有什么区别？旋量和轴角是什么关系？", "Why do controllers use quaternions internally while pendants show ABC? When interpolating between two orientations, how does quaternion slerp differ from interpolating ABC? How is a screw related to axis–angle?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, R = Rabc_R21(p.A, p.B, p.C), q = quat_R21(R);
    if (id === "qsub" && sc === "bench") { if (p.A !== 30 || p.B !== 45 || p.C !== 60) { s.msg = api.T("先设 A = 30°、B = 45°、C = 60°。", "Set A = 30°, B = 45°, C = 60° first."); return; } const g = [p.qw, p.qx, p.qy, p.qz], ok = g.every((v, i) => Math.abs(v - q[i]) <= 0.003) || g.every((v, i) => Math.abs(v + q[i]) <= 0.003);
      if (ok) { api.done("q"); s.msg = api.T(`对了：q = (${q.map((v) => v.toFixed(4)).join(", ")})。`, `Correct: q = (${q.map((v) => v.toFixed(4)).join(", ")}).`); } else s.msg = api.T("不对：w = ½√(1 + r₁₁ + r₂₂ + r₃₃)，x = (r₃₂ − r₂₃)/(4w) …", "Not right: w = ½√(1 + r₁₁ + r₂₂ + r₃₃), x = (r₃₂ − r₂₃)/(4w) …"); }
    if (id === "tsub" && sc === "bench") { if (p.A !== 30 || p.B !== 45 || p.C !== 60) { s.msg = api.T("先设 A = 30°、B = 45°、C = 60°。", "Set A = 30°, B = 45°, C = 60° first."); return; } const th = axang_R21(q).th; if (Math.abs(p.th - th) <= 0.3) { api.done("th"); s.msg = api.T(`对了：θ = 2·arccos(w) = ${th.toFixed(2)}°。`, `Correct: θ = 2·arccos(w) = ${th.toFixed(2)}°.`); } else s.msg = api.T("不对：θ = 2·arccos(w)，或 cos θ = (tr R − 1)/2。", "Not right: θ = 2·arccos(w), or cos θ = (tr R − 1)/2."); }
    if (id === "memo" && sc === "bench") { MEMO_R21.R = R; MEMO_R21.A = p.A; MEMO_R21.B = p.B; MEMO_R21.C = p.C; s.msg = api.T(`记下了：A ${p.A}°、B ${p.B}°、C ${p.C}°。`, `Remembered: A ${p.A}°, B ${p.B}°, C ${p.C}°.`); }
    if (id === "cmp" && sc === "bench") { if (!MEMO_R21.R) { s.msg = api.T("先记下一个姿态。", "Remember a pose first."); return; } const d = fro_R21(R, MEMO_R21.R), moved = Math.abs(p.A - MEMO_R21.A) >= 20 || Math.abs(p.C - MEMO_R21.C) >= 20;
      if (d < 1e-6 && moved && Math.abs(MEMO_R21.B) === 90) { api.done("lock"); s.msg = api.T(`姿态完全没变（差 ${d.toExponential(1)}）：B = ±90° 时只有 ${MEMO_R21.B > 0 ? "A − C" : "A + C"} 起作用，少了一个自由度——万向节锁。`, `The pose is unchanged (difference ${d.toExponential(1)}): at B = ±90° only ${MEMO_R21.B > 0 ? "A − C" : "A + C"} matters; one freedom is lost: gimbal lock.`); }
      else s.msg = d < 1e-6 ? api.T("姿态没变，但 A、C 改得不够多。", "Unchanged, but A and C were not changed enough.") : api.T(`姿态变了（差 ${d.toFixed(3)}）。`, `The pose changed (difference ${d.toFixed(3)}).`); }
    if (id === "sub" && sc === "robot") { const qq = q, dot = Math.abs(qq.reduce((t, v, i) => t + v * QRB_R21[i], 0)), ang = 2 * Math.acos(Math.min(1, dot)) / D2R_R21; if (ang <= 0.5) { api.done("conv"); s.msg = api.T(`对了：A ${p.A}°、B ${p.B}°、C ${p.C}°，姿态差 ${ang.toFixed(2)}°。`, `Correct: A ${p.A}°, B ${p.B}°, C ${p.C}°, difference ${ang.toFixed(2)}°.`); } else s.msg = api.T(`还差 ${ang.toFixed(1)}°。`, `Still ${ang.toFixed(1)}° off.`); }
  },
  results(api) { const p = api.p, R = Rabc_R21(p.A, p.B, p.C), q = quat_R21(R), aa = axang_R21(q), o = { A: String(p.A), B: String(p.B), C: String(p.C), qw: q[0].toFixed(4), qx: q[1].toFixed(4), qy: q[2].toFixed(4), qz: q[3].toFixed(4), th: aa.th.toFixed(2), ax: aa.ax.map((v) => v.toFixed(3)).join(", "), q0: Q0_R21.map((v) => v.toFixed(4)).join(", "), th0: TH0_R21.toFixed(2), qrb: QRB_R21.map((v) => v.toFixed(4)).join(", ") };
    R.forEach((r, i) => r.forEach((v, j) => { o[`r${i + 1}${j + 1}`] = v.toFixed(4); })); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, R = Rabc_R21(p.A, p.B, p.C), q = quat_R21(R), aa = axang_R21(q), rows = [];
    if (sc === "robot") rows.push([["旧程序的四元数 (w, x, y, z)", "Old program's quaternion (w, x, y, z)"], QRB_R21.map((v) => v.toFixed(4)).join(", ")]);
    rows.push([["旋转矩阵 R", "Rotation matrix R"], R.map((r) => r.map((v) => f(v, 3)).join("  ")).join(" | ")]);
    if (sc === "bench") rows.push([["四元数 (w, x, y, z)", "Quaternion (w, x, y, z)"], api.T("提交后显示", "shown after you submit")], [["轴角", "Axis–angle"], api.T("提交后显示", "shown after you submit")]);
    else rows.push([["当前姿态的四元数", "Quaternion of this pose"], q.map((v) => f(v, 4)).join(", ")], [["轴角", "Axis–angle"], `θ = ${f(aa.th, 1)}°, ω = (${aa.ax.map((v) => f(v, 3)).join(", ")})`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, R = Rabc_R21(p.A, p.B, p.C), O = [w * 0.42, h * 0.58], S = Math.min(w, h) * 0.3;
    const P = (v) => [O[0] + S * (v[1] - 0.5 * v[0] * 0.7), O[1] - S * (v[2] - 0.35 * v[0] * 0.7)];   // 斜二测：x 朝左下
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((e, i) => { const q = P(e.map((v) => v * 1.15)); api.line(O[0], O[1], q[0], q[1], css("--grid"), 1.5, [4, 4]); api.label(["X₀", "Y₀", "Z₀"][i], q[0] + 4, q[1] - 4, css("--muted"), 12); });
    const cols = ["#e53935", "#43a047", "#1e88e5"];
    [0, 1, 2].forEach((j) => { const v = [R[0][j], R[1][j], R[2][j]], q = P(v); api.arrow(O[0], O[1], q[0], q[1], cols[j], 3.5); api.label(["x", "y", "z"][j], q[0] + 6, q[1] - 6, cols[j], 14); });
    const box = [[-0.15, -0.25, -0.1], [0.15, 0.25, 0.1]], corners = []; for (const a of [0, 1]) for (const b of [0, 1]) for (const c of [0, 1]) { const v = [box[a][0], box[b][1], box[c][2]]; corners.push(P([0, 1, 2].map((i) => R[i][0] * v[0] + R[i][1] * v[1] + R[i][2] * v[2]))); }
    [[0, 1], [0, 2], [1, 3], [2, 3], [4, 5], [4, 6], [5, 7], [6, 7], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b]) => api.line(corners[a][0], corners[a][1], corners[b][0], corners[b][1], css("--ink"), 1.2));
    api.label(api.T(`工具坐标系：A ${p.A}°  B ${p.B}°  C ${p.C}°`, `Tool frame: A ${p.A}°  B ${p.B}°  C ${p.C}°`), w * 0.05, h * 0.07, css("--ink"), 14);
    if (Math.abs(p.B) === 90) api.label(api.T("B = ±90°：万向节锁", "B = ±90°: gimbal lock"), w * 0.05, h * 0.13, css("--red"), 13);
  },
});
