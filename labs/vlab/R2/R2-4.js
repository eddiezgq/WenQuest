// R2-4 逆运动学（综合性，第 207 轮新写；第二部分取自《机器人学》14.5，UR5e 的八种构型）。规划作品：一个逆运动学求解器，带测试。
// 求解器：UR5e（标准 DH），误差 e = [Δp; ω·θ]（位置差与姿态差的轴角，基座系），几何雅可比 J（基座系）。三种迭代：
//   0 雅可比转置 Δq = α·Jᵀe（按最优步长缩放）；1 牛顿（J 可逆时 Δq = J⁻¹e）；2 阻尼最小二乘 Δq = Jᵀ(JJᵀ + λ²I)⁻¹e。
// 初值是示教器的“准备位”(0, −90, 90, −90, −90, 0)°；“重启”次数 > 0 时，失败后从固定随机种子生成的初值再试。
// 测试集 23 个：20 个随机可达目标（由随机关节角正解得到）、1 个腕部接近奇异（J5 = 0.5°）、1 个肘部接近伸直（J3 = 1°）、1 个超出工作空间（必须报告“无解”，不能误报成功）。
// 通过标准：位置误差 < 0.1 mm 且姿态误差 < 0.1°。效率：全通过时平均每个目标的迭代次数（含重启）≤ 50。
// 注意：牛顿迭代对舍入很敏感，不同浏览器内核在个别设置下迭代次数会差几次，所以效率线留了余量。
const D2R_R24=Math.PI/180;
const UR_R24={d:[0.1625,0,0,0.1333,0.0997,0.0996],a:[0,-0.425,-0.3922,0,0,0],al:[90,0,0,90,-90,0].map(v=>v*D2R_R24)};
const mul_R24=(A,B)=>A.map(r=>B[0].map((_,j)=>r.reduce((s,v,k)=>s+v*B[k][j],0)));
const dh_R24=(th,d,a,al)=>{const ct=Math.cos(th),st=Math.sin(th),ca=Math.cos(al),sa=Math.sin(al);return[[ct,-st*ca,st*sa,a*ct],[st,ct*ca,-ct*sa,a*st],[0,sa,ca,d],[0,0,0,1]];};
function fkf_R24(q){let T=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];const fr=[T];for(let i=0;i<6;i++){T=mul_R24(T,dh_R24(q[i],UR_R24.d[i],UR_R24.a[i],UR_R24.al[i]));fr.push(T);}return fr;}
function err_R24(Tt,T){const p=[0,1,2].map(i=>Tt[i][3]-T[i][3]);const R=[0,1,2].map(i=>[0,1,2].map(j=>Tt[i][0]*T[j][0]+Tt[i][1]*T[j][1]+Tt[i][2]*T[j][2]));// Rt R^T
 const c=Math.max(-1,Math.min(1,(R[0][0]+R[1][1]+R[2][2]-1)/2)),th=Math.acos(c);let w=[R[2][1]-R[1][2],R[0][2]-R[2][0],R[1][0]-R[0][1]];const s=Math.sin(th);
 if(th<1e-9)w=w.map(v=>v/2);else if(Math.PI-th<1e-6){w=[Math.sqrt(Math.max(0,(R[0][0]+1)/2)),Math.sqrt(Math.max(0,(R[1][1]+1)/2)),Math.sqrt(Math.max(0,(R[2][2]+1)/2))].map(v=>v*th);}else w=w.map(v=>v*th/(2*s));return [...p,...w];}
function jac_R24(fr){const pe=[0,1,2].map(i=>fr[6][i][3]);const J=[[],[],[],[],[],[]];for(let i=0;i<6;i++){const z=[0,1,2].map(r=>fr[i][r][2]),p=[0,1,2].map(r=>fr[i][r][3]),d=pe.map((v,k)=>v-p[k]);const v=[z[1]*d[2]-z[2]*d[1],z[2]*d[0]-z[0]*d[2],z[0]*d[1]-z[1]*d[0]];[...v,...z].forEach((x,r)=>J[r][i]=x);}return J;}
function solve6_R24(A,b){const n=6,M=A.map((r,i)=>[...r,b[i]]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];const d=M[c][c];if(Math.abs(d)<1e-14)return null;for(let r=0;r<n;r++)if(r!==c){const f=M[r][c]/d;for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k];}}return M.map((r,i)=>r[n]/r[i]);}
let seed_R24=1;const rnd_R24=()=>{seed_R24=(seed_R24*16807)%2147483647;return seed_R24/2147483647;};
function ik_R24(Tt,o){const H=[0,-90,90,-90,-90,0].map(v=>v*D2R_R24);let tot=0;for(let att=0;att<=o.rs;att++){let q=att===0?H.slice():H.map((v,i)=>v+(rnd_R24()*2-1)*Math.PI*(i<3?0.8:1));
 for(let it=0;it<o.maxit;it++){tot++;const fr=fkf_R24(q),e=err_R24(Tt,fr[6]);const pe=Math.hypot(e[0],e[1],e[2]),oe=Math.hypot(e[3],e[4],e[5]);if(pe<1e-4&&oe<0.1*D2R_R24)return{ok:true,q,it:tot,pe,oe};
  const J=jac_R24(fr);let dq;
  if(o.m===0){dq=[0,1,2,3,4,5].map(i=>J.reduce((s,r,k)=>s+r[i]*e[k],0));const Jd=J.map(r=>r.reduce((s,v,i)=>s+v*dq[i],0));const g=e.reduce((s,v,k)=>s+v*Jd[k],0)/Math.max(1e-12,Jd.reduce((s,v)=>s+v*v,0));dq=dq.map(v=>v*g);}
  else{const l2=o.m===2?o.lam*o.lam:0;const A=J.map((r,i)=>J.map((r2,j)=>r.reduce((s,v,k)=>s+v*r2[k],0)+(i===j?l2:0)));const y=solve6_R24(A,e);if(!y)break;dq=[0,1,2,3,4,5].map(i=>J.reduce((s,r,k)=>s+r[i]*y[k],0));}
  q=q.map((v,i)=>v+o.al*dq[i]);if(q.some(v=>!isFinite(v)))break;}}
 return{ok:false,it:tot};}
const TESTS_R24 = (() => { seed_R24 = 12345; const t = []; for (let k = 0; k < 20; k++) { const q = [(rnd_R24() * 2 - 1) * 170, -30 - rnd_R24() * 120, (rnd_R24() * 2 - 1) * 150, (rnd_R24() * 2 - 1) * 170, (rnd_R24() * 2 - 1) * 170, (rnd_R24() * 2 - 1) * 170].map((v) => v * D2R_R24); t.push({ T: fkf_R24(q)[6], kind: "r" }); }
  t.push({ T: fkf_R24([20, -70, 100, -120, 0.5, 30].map((v) => v * D2R_R24))[6], kind: "wrist" }); t.push({ T: fkf_R24([-40, -60, 1, -90, -80, 10].map((v) => v * D2R_R24))[6], kind: "elbow" });
  const far = fkf_R24([0, -90, 0, -90, -90, 0].map((v) => v * D2R_R24))[6].map((r) => r.slice()); far[0][3] = 1.1; far[1][3] = 0.3; far[2][3] = 0.6; t.push({ T: far, kind: "far" }); return t; })();
const KIND_R24 = { r: ["随机", "random"], wrist: ["腕奇异", "wrist sing."], elbow: ["肘伸直", "elbow straight"], far: ["不可达", "unreachable"] };
// 带收敛记录的一次完整求解（与核心 ik 相同的算法，多记一条误差曲线）
function ikTrace_R24(Tt, o) { const H = [0, -90, 90, -90, -90, 0].map((v) => v * D2R_R24); let tot = 0; const hist = [];
  for (let att = 0; att <= o.rs; att++) { let q = att === 0 ? H.slice() : H.map((v, i) => v + (rnd_R24() * 2 - 1) * Math.PI * (i < 3 ? 0.8 : 1));
    for (let it = 0; it < o.maxit; it++) { tot++; const fr = fkf_R24(q), e = err_R24(Tt, fr[6]), pe = Math.hypot(e[0], e[1], e[2]), oe = Math.hypot(e[3], e[4], e[5]); hist.push([tot, Math.log10(Math.max(1e-9, pe)), att]);
      if (pe < 1e-4 && oe < 0.1 * D2R_R24) return { ok: true, q, it: tot, pe, oe, hist };
      const J = jac_R24(fr); let dq;
      if (o.m === 0) { dq = [0, 1, 2, 3, 4, 5].map((i) => J.reduce((s, r, k) => s + r[i] * e[k], 0)); const Jd = J.map((r) => r.reduce((s, v, i) => s + v * dq[i], 0)), g = e.reduce((s, v, k) => s + v * Jd[k], 0) / Math.max(1e-12, Jd.reduce((s, v) => s + v * v, 0)); dq = dq.map((v) => v * g); }
      else { const l2 = o.m === 2 ? o.lam * o.lam : 0, A = J.map((r, i) => J.map((r2, j) => r.reduce((s, v, k) => s + v * r2[k], 0) + (i === j ? l2 : 0))), y = solve6_R24(A, e); if (!y) break; dq = [0, 1, 2, 3, 4, 5].map((i) => J.reduce((s, r, k) => s + r[i] * y[k], 0)); }
      q = q.map((v, i) => v + o.al * dq[i]); if (q.some((v) => !isFinite(v))) break; } }
  return { ok: false, it: tot, hist }; }
function suite_R24(o) { seed_R24 = 777; const rows = TESTS_R24.map((t) => { const r = ikTrace_R24(t.T, o); return { kind: t.kind, ok: t.kind === "far" ? !r.ok : r.ok, solved: r.ok, it: r.it, hist: r.hist }; });
  const pass = rows.filter((r) => r.ok).length, avg = rows.reduce((s, r) => s + r.it, 0) / rows.length; return { rows, pass, avg }; }
const OPT_R24 = (p) => ({ m: p.meth, lam: p.lam, maxit: p.maxit, rs: p.rs, al: p.al });
const RUN_R24 = { last: null, key: "", runs: 0 };
const GOOD_R24 = { meth: 1, lam: 0.05, maxit: 30, rs: 10, al: 1 };   // 在 Chrome 与 Node 里结果一致（23/23，平均约 37 次）

WQ.lab({
  title: ["R2-4 逆运动学：做一个带测试的求解器", "R2-4 Inverse kinematics: a solver with tests"],
  goal: ["调一个 UR5e 数值逆解求解器的算法和参数，用 23 个测试目标（含接近奇异和不可达）检验它，直到全部通过，再追求平均迭代次数少。第二部分看 UR5e 解析解的八种构型。",
         "Tune a numeric inverse-kinematics solver for UR5e, its algorithm and settings, against 23 test targets (including near-singular and unreachable ones) until it passes them all, then make it fast. Part 2 shows the eight configurations of UR5e's analytic solution."],
  scenes: [
    { id: "bench", robot: true, name: ["求解器与测试集", "Solver and test suite"], hide: [],
      problem: { title: ["机器人问题：离线编程软件给出的点，机器人有时“够不着”", "Robot problem: points from offline programming sometimes come out unreachable"],
                 text: ["离线编程软件要把每个目标位姿换成 UR5e 的关节角。先用默认设置（雅可比转置）按“运行测试”，看 23 个目标有几个通过；再换算法、调参数，直到全部通过（不可达的那个要老老实实报告无解）。", "The offline programming tool must turn every target pose into UR5e joint angles. Run the tests with the default settings (Jacobian transpose) and see how many of the 23 pass; then change the algorithm and settings until all pass (the unreachable one must honestly report no solution)."] } },
  ],
  params: [
    { id: "meth", name: ["算法：0 雅可比转置 / 1 牛顿 / 2 阻尼最小二乘", "Method: 0 Jacobian transpose / 1 Newton / 2 damped least squares"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "lam", name: ["阻尼 λ（只对方法 2）", "Damping λ (method 2 only)"], min: 0.005, max: 0.5, step: 0.005, value: 0.1, unit: "", digits: 3 },
    { id: "maxit", name: ["每次最多迭代", "Max iterations per try"], min: 10, max: 500, step: 10, value: 100, unit: "", digits: 0 },
    { id: "rs", name: ["失败后重启次数", "Restarts after failure"], min: 0, max: 10, step: 1, value: 0, unit: "", digits: 0 },
    { id: "al", name: ["步长系数 α", "Step factor α"], min: 0.1, max: 1, step: 0.1, value: 1, unit: "", digits: 1 },
    { id: "sel", name: ["看第几个测试的收敛曲线", "Show convergence of test no."], min: 1, max: 23, step: 1, value: 21, unit: "", digits: 0 },
  ],
  buttons: [{ id: "run", name: ["运行测试", "Run tests"], primary: true }],
  tasks: [
    { id: "base", robot: true, text: ["用默认设置（雅可比转置、100 次、不重启）运行一次测试，看哪些失败。雅可比转置为什么慢？", "Run the tests once with the defaults (Jacobian transpose, 100 iterations, no restarts) and see which fail. Why is the Jacobian transpose slow?"],
      demo: { scene: "bench", set: { meth: 0, lam: 0.1, maxit: 100, rs: 0, al: 1 }, press: ["run"], wait: 1 } },
    { id: "all", robot: true, text: ["调算法和参数，让 23 个测试全部通过（求解器交付的最低要求）。", "Adjust the method and settings until all 23 tests pass (the minimum for delivering the solver)."],
      demo: { scene: "bench", set: GOOD_R24, press: ["run"], wait: 1 } },
    { id: "fast", robot: true, text: ["全部通过的同时，平均每个目标的迭代次数不超过 50。", "Pass all tests with no more than 50 iterations per target on average."],
      demo: { scene: "bench", set: GOOD_R24, press: ["run"], wait: 1 } },
  ],
  think: ["牛顿法在奇异点附近为什么会跳飞？阻尼最小二乘为什么稳，却很难精确到 0.1 mm？重启为什么有用？实际控制器怎样选初值（当前位置）？解析解和数值解各适合什么场合？", "Why does Newton's method jump wildly near a singularity? Why is damped least squares stable yet hard to make accurate to 0.1 mm? Why do restarts help? How does a real controller pick the initial guess (the current pose)? Where does each of analytic and numeric solutions fit?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p; if (id !== "run") return;
    const t0 = Date.now(), r = suite_R24(OPT_R24(p)); r.ms = Date.now() - t0; RUN_R24.last = r; RUN_R24.key = JSON.stringify(OPT_R24(p)); RUN_R24.runs++;
    if (p.meth === 0 && p.maxit === 100 && p.rs === 0) api.done("base");
    if (r.pass === TESTS_R24.length) { api.done("all"); if (r.avg <= 50) api.done("fast"); }
    const fails = r.rows.map((x, i) => (x.ok ? null : i + 1)).filter((x) => x);
    s.msg = r.pass === TESTS_R24.length ? api.T(`全部通过，平均 ${r.avg.toFixed(1)} 次迭代${r.avg <= 50 ? "（达到效率要求）" : "，还能更快"}。`, `All pass, ${r.avg.toFixed(1)} iterations on average${r.avg <= 50 ? " (fast enough)" : "; it could be faster"}.`) : api.T(`通过 ${r.pass}/23，失败：${fails.join("、")}。`, `${r.pass}/23 pass; failed: ${fails.join(", ")}.`);
  },
  results(api) { const p = api.p, r = RUN_R24.last, o = { meth: ["雅可比转置", "牛顿", "阻尼最小二乘"][p.meth], lam: String(p.lam), maxit: String(p.maxit), rs: String(p.rs), al: String(p.al) };
    if (r) { o.pass = String(r.pass); o.avg = r.avg.toFixed(1); r.rows.forEach((x, i) => { o["k" + (i + 1)] = KIND_R24[x.kind][0]; o["p" + (i + 1)] = x.ok ? "通过" : "失败"; o["i" + (i + 1)] = String(x.it); }); } return o; },
  readouts(api, s) {
    const p = api.p, f = api.fmt, r = RUN_R24.last, rows = [];
    if (r) { rows.push([["通过", "Passed"], `${r.pass} / 23`], [["平均迭代次数", "Average iterations"], f(r.avg, 1)], [["用时", "Time"], `${r.ms} ms`]); if (RUN_R24.key !== JSON.stringify(OPT_R24(p))) rows.push([["注意", "Note"], api.T("设置改了，重新运行测试", "settings changed: run the tests again")]); }
    else rows.push([["状态", "Status"], api.T("按“运行测试”", "press Run tests")]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, r = RUN_R24.last, mu = css("--muted");
    const x0 = w * 0.06, cw = (w * 0.88) / 23, y0 = h * 0.08;
    api.label(api.T("测试集（绿：通过  红：失败）", "Test suite (green: pass   red: fail)"), x0, y0, mu, 12);
    TESTS_R24.forEach((t, i) => { const ok = r ? r.rows[i].ok : null, X = x0 + i * cw; api.rect(X + 2, y0 + 10, cw - 4, 26, ok === null ? "rgba(150,150,150,0.2)" : ok ? "rgba(46,160,67,0.6)" : "rgba(214,39,40,0.6)", i + 1 === p.sel ? css("--ink") : null, 3);
      api.label(String(i + 1), X + cw / 2, y0 + 50, i + 1 === p.sel ? css("--ink") : mu, 10, "center"); if (t.kind !== "r") api.label(api.T({ wrist: "腕", elbow: "肘", far: "远" }[t.kind], { wrist: "W", elbow: "E", far: "F" }[t.kind]), X + cw / 2, y0 + 64, mu, 10, "center"); });
    api.label(api.T("21 腕奇异  22 肘伸直  23 不可达（应报告无解）", "21 wrist  22 elbow  23 unreachable"), x0, y0 + 82, mu, 11);
    if (!r) return; const row = r.rows[p.sel - 1], hs = row.hist, mx = Math.max(10, hs.length);
    const o = api.plot(w * 0.1, h * 0.34, w * 0.82, h * 0.5, [{ pts: hs.map((q) => [q[0], q[1]]), color: "#1e88e5" }], { xmin: 1, xmax: mx, ymin: -6, ymax: 1, xlabel: api.T("迭代（含重启）", "iteration (incl. restarts)"), ylabel: "lg |Δp| / m" });
    api.line(o.X(1), o.Y(-4), o.X(mx), o.Y(-4), css("--red"), 1, [5, 4]); api.label("0.1 mm", o.X(mx) - 4, o.Y(-4) - 5, css("--red"), 11, "right");
    hs.forEach((q, i) => { if (i && q[2] !== hs[i - 1][2]) api.line(o.X(q[0]), o.Y(1), o.X(q[0]), o.Y(-6), mu, 1, [2, 3]); });
    api.label(api.T(`测试 ${p.sel}（${KIND_R24[row.kind][0]}）：${row.ok ? "通过" : "失败"}，${row.it} 次`, `Test ${p.sel} (${KIND_R24[row.kind][1]}): ${row.ok ? "pass" : "fail"}, ${row.it} iterations`), w * 0.1, h * 0.93, css("--ink"), 12);
  },
});
