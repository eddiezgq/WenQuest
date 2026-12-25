// J8-4 常微分方程数值解（第 207 轮新写；第二部分“时间常数与欧拉法”取自物理 3.5）。
// 三个问题，三种方法（欧拉、改进欧拉、四阶龙格-库塔）：
//   关节摆动：θ″ = −(g/L) sin θ，L = 0.50 m，θ0 = 60°，算 10 s，看机械能的相对误差。
//   电机电流环：di/dt = (u − R·i)/L，R/L = 500 s⁻¹，u/L = 5000 A/s（稳态 10 A）；显式欧拉 h > 2/500 = 4 ms 时发散。
//   传染病 SIR：S′ = −βSI/N，I′ = βSI/N − γI，R′ = γI，β = 0.30 /天，γ = 0.10 /天，N = 10⁶，I0 = 10；找感染人数的峰值日。
const G_J84 = 9.81, L_J84 = 0.5;
const F_J84 = {
  robot: (t, y) => [y[1], -G_J84 / L_J84 * Math.sin(y[0])],
  stiff: (t, y) => [5000 - 500 * y[0]],
  life: (t, y) => { const N = 1e6, b = 0.3 * y[0] * y[1] / N; return [-b, b - 0.1 * y[1], 0.1 * y[1]]; },
};
const Y0_J84 = { robot: [Math.PI / 3, 0], stiff: [0], life: [1e6 - 10, 10, 0] };
const TEND_J84 = { robot: 10, stiff: 0.05, life: 200 };
function step_J84(f, t, y, h, m) {
  const add = (a, b, k) => a.map((v, i) => v + k * b[i]);
  const k1 = f(t, y);
  if (m === 0) return add(y, k1, h);
  if (m === 1) { const k2 = f(t + h, add(y, k1, h)); return y.map((v, i) => v + h / 2 * (k1[i] + k2[i])); }
  const k2 = f(t + h / 2, add(y, k1, h / 2)), k3 = f(t + h / 2, add(y, k2, h / 2)), k4 = f(t + h, add(y, k3, h));
  return y.map((v, i) => v + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}
function solve_J84(sc, m, h) {
  const f = F_J84[sc], out = [[0, Y0_J84[sc]]]; let y = Y0_J84[sc], t = 0;
  const n = Math.round(TEND_J84[sc] / h);
  for (let k = 0; k < n && k < 200000; k++) { y = step_J84(f, t, y, h, m); t += h; if (!y.every(isFinite) || Math.abs(y[0]) > 1e9) { out.push([t, y]); break; } if (k % Math.max(1, Math.floor(n / 400)) === 0 || k === n - 1) out.push([t, y]); }
  return out;
}
const energy_J84 = (y) => 0.5 * L_J84 * L_J84 * y[1] * y[1] + G_J84 * L_J84 * (1 - Math.cos(y[0]));
const eErr_J84 = (m, h) => { const s = solve_J84("robot", m, h), e0 = energy_J84(Y0_J84.robot), e1 = energy_J84(s[s.length - 1][1]); return Math.abs(e1 / e0 - 1); };
const peak_J84 = (m, h) => { const s = solve_J84("life", m, h); let best = s[0]; s.forEach((q) => { if (q[1][1] > best[1][1]) best = q; }); return best; };
const rec_J84 = [];

WQ.lab({
  title: ["J8-4 第一部分 常微分方程数值解", "J8-4 Part 1 Numerical solution of ODEs"],
  goal: ["用欧拉、改进欧拉、四阶龙格-库塔法解三个实际问题，比较精度和步长；找显式欧拉法的稳定步长上限；用数值解找传染病峰值。",
         "Solve three real problems by Euler, improved Euler and fourth-order Runge–Kutta, compare accuracy and step size, find the explicit Euler stability limit, and find an epidemic's peak numerically."],
  scenes: [
    { id: "robot", robot: true, name: ["关节自由摆动", "Free swing of a joint"], hide: ["hin", "dayin"], params: { h: { min: 0.001, max: 0.2, step: 0.001, value: 0.05 } },
      problem: { title: ["机器人问题：仿真里机械臂怎么越摆越高", "Robot problem: why does the simulated arm swing higher and higher"],
                 text: ["机器人断电后手臂像单摆一样摆动。用欧拉法仿真，能量不守恒，手臂会越摆越高；换方法、减步长，看能量误差。", "With power off the arm swings like a pendulum. Simulated with Euler's method energy is not conserved and the swing grows; change method and step and watch the energy error."] } },
    { id: "stiff", robot: true, name: ["电机电流环（刚性方程）", "Motor current loop (stiff equation)"], hide: ["dayin"], params: { h: { min: 0.0005, max: 0.01, step: 0.0001, value: 0.002 }, method: { value: 0 } },
      problem: { title: ["机器人问题：驱动器仿真为什么一放大步长就发散", "Robot problem: why the drive simulation blows up with a larger step"],
                 text: ["关节电机的电流变化很快（电气时间常数 2 ms）。显式欧拉法的步长超过一定值，数值解就来回振荡发散。", "A joint motor's current changes fast (2 ms electrical time constant). Beyond a certain step, explicit Euler oscillates and diverges."] } },
    { id: "life", name: ["传染病 SIR 模型", "SIR epidemic model"], hide: ["hin"], params: { h: { min: 0.1, max: 10, step: 0.1, value: 1 }, method: { value: 2 } },
      problem: { title: ["生活中的例子：流感什么时候到高峰", "Everyday example: when does the flu peak"],
                 text: ["一座百万人口的城市出现 10 个病例。传播率 0.30/天、康复率 0.10/天，第几天感染人数最多？", "A city of a million people has 10 cases. With transmission 0.30/day and recovery 0.10/day, on which day do infections peak?"] } },
  ],
  params: [
    { id: "method", name: ["方法：0 欧拉 / 1 改进欧拉 / 2 四阶龙格-库塔", "Method: 0 Euler / 1 improved Euler / 2 RK4"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "h", name: ["步长 h", "Step h"], min: 0.001, max: 0.2, step: 0.001, value: 0.05, unit: "", digits: 4 },
    { id: "hin", name: ["你找到的欧拉法稳定步长上限", "Your Euler stability limit"], min: 0, max: 10, step: 0.01, value: 0, unit: "ms", digits: 2 },
    { id: "dayin", name: ["你算出的峰值日", "Your peak day"], min: 0, max: 200, step: 0.5, value: 0, unit: "天 days", digits: 1 },
  ],
  buttons: [{ id: "solve", name: ["求解并记录", "Solve and record"], primary: true }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "energy", robot: true, text: ["关节摆动：欧拉法 h = 0.05 s 看能量怎样变；再找出四阶龙格-库塔法能量误差 < 0.1% 时尽量大的步长（误差合格且步长不小于最大可用值的一半），求解记录。", "Swing: see the energy with Euler at h = 0.05 s; then find a large RK4 step with energy error < 0.1% (at least half the largest acceptable step) and record."],
      demo: { scene: "robot", set: { method: 2, h: 0.05 }, press: ["solve"], wait: 1 } },
    { id: "stable", robot: true, text: ["电流环：用欧拉法改步长，找出解开始发散的步长上限，提交（相差 5% 以内），和 2/(R/L) 比较。", "Current loop: vary the Euler step to find where the solution starts to diverge and submit it (within 5%); compare with 2/(R/L)."],
      demo: { scene: "stiff", set: { method: 0, hin: 4 }, press: ["submit"], wait: 1 } },
    { id: "sir", text: ["SIR：用四阶龙格-库塔法（h ≤ 1 天）求解，找感染人数峰值日，提交（相差 1 天以内）。", "SIR: solve with RK4 (h ≤ 1 day), find the peak day and submit (within 1 day)."],
      demo: { scene: "life", set: { method: 2, h: 0.5, dayin: 61.5 }, press: ["solve", "submit"], wait: 1 } },
  ],
  think: ["为什么欧拉法让摆的能量越来越大？方法的阶数和每步计算量怎么权衡？刚性方程为什么常用隐式方法？", "Why does Euler's method make the pendulum gain energy? How do you trade order against work per step? Why are implicit methods used for stiff equations?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "solve") {
      if (sc === "robot") {
        const e = eErr_J84(p.method, p.h); rec_J84.push({ sc, m: p.method, h: p.h, v: e });
        let hmax = 0; for (let h = 0.2; h >= 0.001; h -= 0.005) if (eErr_J84(2, h) < 0.001) { hmax = h; break; }
        if (p.method === 2 && e < 0.001 && p.h >= hmax / 2) api.done("energy");
        s.msg = api.T(`能量相对误差 ${(e * 100).toFixed(3)}%`, `energy error ${(e * 100).toFixed(3)}%`);
      } else if (sc === "life") {
        const pk = peak_J84(p.method, p.h); rec_J84.push({ sc, m: p.method, h: p.h, v: pk[0] });
        s.msg = api.T(`峰值约在第 ${pk[0].toFixed(1)} 天，感染 ${Math.round(pk[1][1])} 人`, `peak near day ${pk[0].toFixed(1)}, ${Math.round(pk[1][1])} infected`);
      } else { const sol = solve_J84("stiff", p.method, p.h), y = sol[sol.length - 1][1][0]; rec_J84.push({ sc, m: p.method, h: p.h, v: y }); s.msg = api.T(`t = 50 ms 时 i = ${isFinite(y) ? y.toFixed(3) : "∞"} A`, `i(50 ms) = ${isFinite(y) ? y.toFixed(3) : "∞"} A`); }
    }
    if (id === "submit") {
      if (sc === "stiff") { if (Math.abs(p.hin / 4 - 1) <= 0.05) { api.done("stable"); s.msg = api.T("对了：h < 2/(R/L) = 4 ms。", "Correct: h < 2/(R/L) = 4 ms."); } else s.msg = api.T("不对：看解在哪个步长开始来回振荡、越来越大。", "Not quite: find the step where the solution starts to oscillate and grow."); }
      else if (sc === "life") {
        if (!(p.method === 2 && p.h <= 1)) { s.msg = api.T("要用四阶龙格-库塔法、h ≤ 1 天。", "Use RK4 with h ≤ 1 day."); return; }
        const pk = peak_J84(2, 0.1)[0];
        if (Math.abs(p.dayin - pk) <= 1) { api.done("sir"); s.msg = api.T(`对了（第 ${pk.toFixed(1)} 天）。`, `Correct (day ${pk.toFixed(1)}).`); } else s.msg = api.T("不对：看曲线 I(t) 最高点的横坐标。", "Not quite: read the time of the highest point of I(t).");
      }
    }
  },
  results(api) { const o = {}; rec_J84.filter((q) => q.sc === api.scene).slice(-6).forEach((q, i) => { o[`m${i + 1}`] = ["欧拉", "改进欧拉", "RK4"][q.m]; o[`h${i + 1}`] = String(q.h); o[`v${i + 1}`] = api.scene === "robot" ? (q.v * 100).toFixed(3) + "%" : isFinite(q.v) ? q.v.toFixed(2) : "∞"; }); return o; },
  readouts(api, s) {
    const p = api.p, unit = api.scene === "life" ? api.T("天", "days") : "s";
    const rows = [[["方法 / 步长", "Method / step"], `${api.T(["欧拉", "改进欧拉", "四阶龙格-库塔"][p.method], ["Euler", "improved Euler", "RK4"][p.method])} / ${p.h} ${unit}`]];
    const r = rec_J84.filter((q) => q.sc === api.scene); if (r.length) rows.push([["记录", "Records"], r.slice(-4).map((q) => `${["E", "IE", "RK4"][q.m]} h=${q.h}: ${api.scene === "robot" ? (q.v * 100).toFixed(3) + "%" : isFinite(q.v) ? q.v.toFixed(2) : "∞"}`).join("；")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, sol = solve_J84(sc, p.method, p.h);
    if (sc === "robot") {
      const pts = sol.map(([t, y]) => [t, y[0] * 180 / Math.PI]), ep = sol.map(([t, y]) => [t, energy_J84(y) / energy_J84(Y0_J84.robot)]);
      api.plot(w * 0.07, h * 0.06, w * 0.86, h * 0.4, [{ pts }], { xmin: 0, xmax: 10, ymin: -120, ymax: 120, xlabel: "t / s", ylabel: "θ / °" });
      api.plot(w * 0.07, h * 0.56, w * 0.86, h * 0.34, [{ pts: ep, color: css("--red") }], { xmin: 0, xmax: 10, ymin: 0.8, ymax: 1.4, xlabel: "t / s", ylabel: api.T("能量 E/E0", "energy E/E0") });
    } else if (sc === "stiff") {
      const pts = sol.map(([t, y]) => [t * 1000, Math.max(-30, Math.min(50, y[0]))]), ex = []; for (let k = 0; k <= 100; k++) { const t = k * 0.0005; ex.push([t * 1000, 10 * (1 - Math.exp(-500 * t))]); }
      api.plot(w * 0.07, h * 0.08, w * 0.86, h * 0.76, [{ pts: ex, color: css("--muted") }, { pts }], { xmin: 0, xmax: 50, ymin: -30, ymax: 50, xlabel: "t / ms", ylabel: api.T("i / A（灰：准确解）", "i / A (grey: exact)") });
    } else {
      const cols = ["#2e7d32", css("--red"), css("--accent")], ser = [0, 1, 2].map((j) => ({ pts: sol.map(([t, y]) => [t, y[j] / 1e6]), color: cols[j] }));
      api.plot(w * 0.07, h * 0.08, w * 0.86, h * 0.76, ser, { xmin: 0, xmax: 200, ymin: 0, ymax: 1.05, xlabel: api.T("t / 天", "t / days"), ylabel: api.T("占人口比例（绿 S、红 I、蓝 R）", "fraction (green S, red I, blue R)") });
    }
  },
});
