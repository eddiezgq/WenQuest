// R2-5 雅可比与奇异（验证性，第 207 轮新写；第二部分取自《机器人学》16.3，找出 UR5e 的三类奇异位形）。
// 平面 2R（l1 = l2 = 0.5 m）：J = [[−l1s1 − l2s12, −l2s12], [l1c1 + l2c12, l2c12]]，det J = l1l2·sin θ2，可操作度 w = |det J|；θ2 = 0 或 180° 奇异。末端速度 v → 关节速度 q̇ = J⁻¹v。
// 机器人：UR5e 走直线焊缝，TCP 以 0.1 m/s 沿基座 y 方向平移、姿态不变，途经腕部奇异附近（J5 → 0）。位形 (0, −90, 90, −90, θ5, 0)°；关节速度 q̇ = J⁻¹[v; 0]。控制器关节限速 180°/s。
const D2R_R25=Math.PI/180;
const UR_R25={d:[0.1625,0,0,0.1333,0.0997,0.0996],a:[0,-0.425,-0.3922,0,0,0],al:[90,0,0,90,-90,0].map(v=>v*D2R_R25)};
const mul_R25=(A,B)=>A.map(r=>B[0].map((_,j)=>r.reduce((s,v,k)=>s+v*B[k][j],0)));
const dh_R25=(th,d,a,al)=>{const ct=Math.cos(th),st=Math.sin(th),ca=Math.cos(al),sa=Math.sin(al);return[[ct,-st*ca,st*sa,a*ct],[st,ct*ca,-ct*sa,a*st],[0,sa,ca,d],[0,0,0,1]];};
function fkf_R25(q){let T=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]];const fr=[T];for(let i=0;i<6;i++){T=mul_R25(T,dh_R25(q[i],UR_R25.d[i],UR_R25.a[i],UR_R25.al[i]));fr.push(T);}return fr;}
function err_R25(Tt,T){const p=[0,1,2].map(i=>Tt[i][3]-T[i][3]);const R=[0,1,2].map(i=>[0,1,2].map(j=>Tt[i][0]*T[j][0]+Tt[i][1]*T[j][1]+Tt[i][2]*T[j][2]));// Rt R^T
 const c=Math.max(-1,Math.min(1,(R[0][0]+R[1][1]+R[2][2]-1)/2)),th=Math.acos(c);let w=[R[2][1]-R[1][2],R[0][2]-R[2][0],R[1][0]-R[0][1]];const s=Math.sin(th);
 if(th<1e-9)w=w.map(v=>v/2);else if(Math.PI-th<1e-6){w=[Math.sqrt(Math.max(0,(R[0][0]+1)/2)),Math.sqrt(Math.max(0,(R[1][1]+1)/2)),Math.sqrt(Math.max(0,(R[2][2]+1)/2))].map(v=>v*th);}else w=w.map(v=>v*th/(2*s));return [...p,...w];}
function jac_R25(fr){const pe=[0,1,2].map(i=>fr[6][i][3]);const J=[[],[],[],[],[],[]];for(let i=0;i<6;i++){const z=[0,1,2].map(r=>fr[i][r][2]),p=[0,1,2].map(r=>fr[i][r][3]),d=pe.map((v,k)=>v-p[k]);const v=[z[1]*d[2]-z[2]*d[1],z[2]*d[0]-z[0]*d[2],z[0]*d[1]-z[1]*d[0]];[...v,...z].forEach((x,r)=>J[r][i]=x);}return J;}
function solve6_R25(A,b){const n=6,M=A.map((r,i)=>[...r,b[i]]);for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];const d=M[c][c];if(Math.abs(d)<1e-14)return null;for(let r=0;r<n;r++)if(r!==c){const f=M[r][c]/d;for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k];}}return M.map((r,i)=>r[n]/r[i]);}
let seed_R25=1;const rnd_R25=()=>{seed_R25=(seed_R25*16807)%2147483647;return seed_R25/2147483647;};
function ik_R25(Tt,o){const H=[0,-90,90,-90,-90,0].map(v=>v*D2R_R25);let tot=0;for(let att=0;att<=o.rs;att++){let q=att===0?H.slice():H.map((v,i)=>v+(rnd_R25()*2-1)*Math.PI*(i<3?0.8:1));
 for(let it=0;it<o.maxit;it++){tot++;const fr=fkf_R25(q),e=err_R25(Tt,fr[6]);const pe=Math.hypot(e[0],e[1],e[2]),oe=Math.hypot(e[3],e[4],e[5]);if(pe<1e-4&&oe<0.1*D2R_R25)return{ok:true,q,it:tot,pe,oe};
  const J=jac_R25(fr);let dq;
  if(o.m===0){dq=[0,1,2,3,4,5].map(i=>J.reduce((s,r,k)=>s+r[i]*e[k],0));const Jd=J.map(r=>r.reduce((s,v,i)=>s+v*dq[i],0));const g=e.reduce((s,v,k)=>s+v*Jd[k],0)/Math.max(1e-12,Jd.reduce((s,v)=>s+v*v,0));dq=dq.map(v=>v*g);}
  else{const l2=o.m===2?o.lam*o.lam:0;const A=J.map((r,i)=>J.map((r2,j)=>r.reduce((s,v,k)=>s+v*r2[k],0)+(i===j?l2:0)));const y=solve6_R25(A,e);if(!y)break;dq=[0,1,2,3,4,5].map(i=>J.reduce((s,r,k)=>s+r[i]*y[k],0));}
  q=q.map((v,i)=>v+o.al*dq[i]);if(q.some(v=>!isFinite(v)))break;}}
 return{ok:false,it:tot};}
const L_R25 = 0.5, D2_R25 = Math.PI / 180;
const J2_R25 = (q1, q2) => { const a = q1 * D2_R25, b = (q1 + q2) * D2_R25; return [[-L_R25 * Math.sin(a) - L_R25 * Math.sin(b), -L_R25 * Math.sin(b)], [L_R25 * Math.cos(a) + L_R25 * Math.cos(b), L_R25 * Math.cos(b)]]; };
const det2_R25 = (J) => J[0][0] * J[1][1] - J[0][1] * J[1][0];
const DET0_R25 = det2_R25(J2_R25(30, 60));
const NEAR_R25 = (() => { const x = 0.98, q2 = Math.acos((x * x - 2 * L_R25 * L_R25) / (2 * L_R25 * L_R25)) / D2_R25, q1 = -q2 / 2, J = J2_R25(q1, q2), d = det2_R25(J), v = [0.2, 0], qd2 = (-J[1][0] * v[0] + J[0][0] * v[1]) / d; return { q1, q2, qd2: qd2 / D2_R25 }; })();
const wristSpeed_R25 = (q5) => { const q = [0, -90, 90, -90, q5, 0].map((v) => v * D2R_R25), dq = solve6_R25(jac_R25(fkf_R25(q)), [0, 0.1, 0, 0, 0, 0]); return dq ? Math.max(...dq.map(Math.abs)) / D2R_R25 : Infinity; };
const Q5MIN_R25 = (() => { let lo = 0.1, hi = 30; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (wristSpeed_R25(m) > 180) lo = m; else hi = m; } return hi; })();

WQ.lab({
  title: ["R2-5 雅可比与奇异", "R2-5 Jacobian and singularities"],
  goal: ["算平面 2R 臂的雅可比行列式和可操作度，看速度椭圆在奇异位形处压扁；算接近伸直时末端直线运动要多大的关节速度；给 UR5e 直线焊缝定离腕部奇异至少多远。第二部分在三维里找 UR5e 的三类奇异。",
         "Compute a planar 2R arm's Jacobian determinant and manipulability and watch the velocity ellipse collapse at singularities; work out the joint speed needed for straight-line motion near full stretch; decide how far a UR5e weld seam must stay from the wrist singularity. Part 2 finds UR5e's three kinds of singularity in 3D."],
  scenes: [
    { id: "bench", name: ["平面 2R 的雅可比", "Planar 2R Jacobian"], hide: ["q5"],
      problem: { title: ["实验台：手臂伸直时，末端为什么“推不动”", "Test rig: why can't the tip be pushed outward when the arm is straight?"],
                 text: ["两段臂各 0.5 m。改关节角，看末端速度椭圆：越圆越灵活，压成一条线就是奇异。手算 (30°, 60°) 的 det J，找可操作度最大的 θ2，再算末端在 x = 0.98 m 处沿 x 以 0.2 m/s 外推时 θ2 的转速。", "Two 0.5 m links. Change the joints and watch the tip's velocity ellipse: rounder means more dexterous, a line means singular. Compute det J at (30°, 60°), find the θ2 of greatest manipulability, then the θ2 speed needed to push the tip outward along x at 0.2 m/s at x = 0.98 m."] } },
    { id: "robot", robot: true, name: ["UR5e 走直线经过腕奇异", "UR5e line through the wrist singularity"], hide: ["q1", "q2", "det", "qd"],
      problem: { title: ["机器人问题：焊到某一段，J4、J6 突然猛转报警", "Robot problem: midway along the seam J4 and J6 suddenly spin and trip"],
                 text: ["UR5e 以 0.1 m/s 走一段直线焊缝，姿态不变，途中 J5 接近 0（腕部奇异）。J5 离 0 越近，J4、J6 转得越快。控制器限速 180°/s，焊缝要让 J5 至少离 0 多少度？", "UR5e runs a straight seam at 0.1 m/s with fixed orientation; on the way J5 nears 0 (wrist singularity). The closer J5 is to 0, the faster J4 and J6 must turn. With a 180°/s limit, how far from 0 must J5 stay?"] } },
  ],
  params: [
    { id: "q1", name: ["θ1", "θ1"], min: -180, max: 180, step: 1, value: 30, unit: "°", digits: 0 },
    { id: "q2", name: ["θ2", "θ2"], min: -180, max: 180, step: 1, value: 60, unit: "°", digits: 0 },
    { id: "det", name: ["你算出的 det J", "Your det J"], min: -0.3, max: 0.3, step: 0.0001, value: 0, unit: "m²", digits: 4 },
    { id: "qd", name: ["你算出的 θ2 转速", "Your θ2 speed"], min: -200, max: 200, step: 0.1, value: 0, unit: "°/s", digits: 1 },
    { id: "q5", name: ["J5 与 0 的距离", "J5 distance from 0"], min: 0.5, max: 20, step: 0.1, value: 2, unit: "°", digits: 1 },
  ],
  buttons: [{ id: "dsub", name: ["提交 det J", "Submit det J"], primary: true }, { id: "wsub", name: ["这里最灵活", "Most dexterous here"] }, { id: "vsub", name: ["提交转速", "Submit speed"] }, { id: "sub", name: ["提交 J5 最小距离", "Submit least J5"] }],
  tasks: [
    { id: "det", text: ["实验台：(30°, 60°) 时算 det J，提交（差 1% 以内）。", "Rig: compute det J at (30°, 60°) and submit (within 1%)."], demo: { scene: "bench", set: { q1: 30, q2: 60, det: +DET0_R25.toFixed(4) }, press: ["dsub"], wait: 1 } },
    { id: "w", text: ["实验台：改 θ2，找可操作度最大的位形，按“这里最灵活”。", "Rig: change θ2 to the most dexterous pose and press Most dexterous here."], demo: { scene: "bench", set: { q2: 90 }, press: ["wsub"], wait: 1 } },
    { id: "qd", text: ["实验台：末端在 (0.98, 0) m（肘部朝上那组解），沿 x 以 0.2 m/s 外推，算 θ2 的转速，提交（差 2% 以内）。", "Rig: with the tip at (0.98, 0) m (elbow-up solution) pushed outward along x at 0.2 m/s, compute θ2's speed and submit (within 2%)."],
      demo: { scene: "bench", set: { q1: Math.round(NEAR_R25.q1), q2: Math.round(NEAR_R25.q2), qd: +NEAR_R25.qd2.toFixed(1) }, press: ["vsub"], wait: 1 } },
    { id: "wrist", robot: true, text: ["UR5e：找出关节最高速度刚好 180°/s 时 J5 离 0 的度数，提交（不小于它，且大不超过 0.3°）。", "UR5e: find how far J5 must be from 0 for the fastest joint to be exactly 180°/s and submit (not below it, at most 0.3° above)."],
      demo: { scene: "robot", set: { q5: Math.ceil(Q5MIN_R25 * 10) / 10 }, press: ["sub"], wait: 1 } },
  ],
  think: ["奇异位形下末端在哪个方向失去了速度？在奇异点附近，末端能不能反过来产生很大的力（τ = Jᵀ F）？实际编程怎样绕开腕部奇异（改姿态、改路径、关节插补）？", "At a singularity, in which direction does the tip lose speed? Near it, can the tip exert a very large force instead (τ = Jᵀ F)? How do programmers avoid the wrist singularity in practice (change orientation, path, or use joint interpolation)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, J = J2_R25(p.q1, p.q2), d = det2_R25(J);
    if (id === "dsub" && sc === "bench") { if (p.q1 !== 30 || p.q2 !== 60) { s.msg = api.T("先设 (30°, 60°)。", "Set (30°, 60°) first."); return; } if (Math.abs(p.det - d) <= 0.01 * Math.abs(d)) { api.done("det"); s.msg = api.T(`对了：det J = l1l2 sin θ2 = ${d.toFixed(4)} m²。`, `Correct: det J = l1l2 sin θ2 = ${d.toFixed(4)} m².`); } else s.msg = api.T("不对：det J = l1·l2·sin θ2。", "Not right: det J = l1·l2·sin θ2."); }
    if (id === "wsub" && sc === "bench") { if (Math.abs(Math.abs(p.q2) - 90) < 0.5) { api.done("w"); s.msg = api.T(`对：θ2 = ±90° 时 w = ${Math.abs(d).toFixed(3)} 最大，和 θ1 无关。`, `Right: at θ2 = ±90° w = ${Math.abs(d).toFixed(3)} is largest, whatever θ1.`); } else s.msg = api.T(`w = ${Math.abs(d).toFixed(3)}，还不是最大。`, `w = ${Math.abs(d).toFixed(3)}, not the largest.`); }
    if (id === "vsub" && sc === "bench") { if (Math.abs(p.q2 - NEAR_R25.q2) > 1 || Math.abs(p.q1 - NEAR_R25.q1) > 1) { s.msg = api.T(`先把臂摆到 x = 0.98 m（θ1 ≈ ${NEAR_R25.q1.toFixed(0)}°、θ2 ≈ ${NEAR_R25.q2.toFixed(0)}°）。`, `Place the arm at x = 0.98 m first (θ1 ≈ ${NEAR_R25.q1.toFixed(0)}°, θ2 ≈ ${NEAR_R25.q2.toFixed(0)}°).`); return; } if (Math.abs(p.qd / NEAR_R25.qd2 - 1) <= 0.02) { api.done("qd"); s.msg = api.T(`对了：θ̇2 = ${NEAR_R25.qd2.toFixed(1)}°/s——末端才 0.2 m/s，越接近伸直越大。`, `Correct: θ̇2 = ${NEAR_R25.qd2.toFixed(1)}°/s for a tip speed of only 0.2 m/s; it grows towards full stretch.`); } else s.msg = api.T("不对：在精确位形 x = 0.98 m 上算 q̇ = J⁻¹v。", "Not right: compute q̇ = J⁻¹v at the exact pose x = 0.98 m."); }
    if (id === "sub" && sc === "robot") { if (p.q5 >= Q5MIN_R25 && p.q5 <= Q5MIN_R25 + 0.3) { api.done("wrist"); s.msg = api.T(`对了：J5 至少离 0 ${Q5MIN_R25.toFixed(2)}°（这时最快关节 ${wristSpeed_R25(p.q5).toFixed(0)}°/s）。`, `Correct: J5 at least ${Q5MIN_R25.toFixed(2)}° from 0 (fastest joint then ${wristSpeed_R25(p.q5).toFixed(0)}°/s).`); } else s.msg = p.q5 < Q5MIN_R25 ? api.T(`最快关节要 ${wristSpeed_R25(p.q5).toFixed(0)}°/s，超限。`, `The fastest joint needs ${wristSpeed_R25(p.q5).toFixed(0)}°/s: over the limit.`) : api.T("够安全，但离得比需要的远。", "Safe, but further than needed."); }
  },
  results(api) { const p = api.p, J = J2_R25(p.q1, p.q2); return { q1: String(p.q1), q2: String(p.q2), det: det2_R25(J).toFixed(4), det0: DET0_R25.toFixed(4), nq1: NEAR_R25.q1.toFixed(2), nq2: NEAR_R25.q2.toFixed(2), qd: NEAR_R25.qd2.toFixed(1), q5: String(p.q5), ws: wristSpeed_R25(p.q5).toFixed(0), q5m: Q5MIN_R25.toFixed(2) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const J = J2_R25(p.q1, p.q2); rows.push([["末端位置", "Tip"], `(${f(L_R25 * (Math.cos(p.q1 * D2_R25) + Math.cos((p.q1 + p.q2) * D2_R25)), 3)}, ${f(L_R25 * (Math.sin(p.q1 * D2_R25) + Math.sin((p.q1 + p.q2) * D2_R25)), 3)}) m`], [["可操作度 w", "Manipulability w"], api.T("提交 det J 后显示", "shown after you submit det J")]); }
    if (sc === "robot") rows.push([["当前 J5 下最快的关节速度", "Fastest joint speed at this J5"], `${f(wristSpeed_R25(p.q5), 0)} °/s`], [["限速", "Limit"], "180 °/s"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, ink = css("--ink"), ctx = api.ctx;
    if (sc === "bench") { const O = [w * 0.35, h * 0.55], S = Math.min(w * 0.3, h * 0.4), a = p.q1 * D2_R25, b = (p.q1 + p.q2) * D2_R25, E = [O[0] + L_R25 * S * Math.cos(a), O[1] - L_R25 * S * Math.sin(a)], T = [E[0] + L_R25 * S * Math.cos(b), E[1] - L_R25 * S * Math.sin(b)];
      api.line(...O, ...E, ink, 6); api.line(...E, ...T, ink, 4); api.circle(...O, 6, "#fff", ink); api.circle(...E, 6, "#fff", ink);
      const J = J2_R25(p.q1, p.q2), A = [[J[0][0] ** 2 + J[0][1] ** 2, J[0][0] * J[1][0] + J[0][1] * J[1][1]], [0, J[1][0] ** 2 + J[1][1] ** 2]]; A[1][0] = A[0][1];
      const tr = A[0][0] + A[1][1], dt = A[0][0] * A[1][1] - A[0][1] ** 2, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - dt)), l2 = Math.max(0, tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - dt))), ang = 0.5 * Math.atan2(2 * A[0][1], A[0][0] - A[1][1]), k = S * 0.35;
      ctx.save(); ctx.translate(T[0], T[1]); ctx.rotate(-ang); ctx.beginPath(); ctx.ellipse(0, 0, Math.max(1, Math.sqrt(l1) * k), Math.max(1, Math.sqrt(l2) * k), 0, 0, Math.PI * 2); ctx.fillStyle = "rgba(30,136,229,0.2)"; ctx.fill(); ctx.strokeStyle = "#1e88e5"; ctx.stroke(); ctx.restore();
      api.label(api.T("末端速度椭圆（关节速度单位圆映过来）", "tip velocity ellipse (image of the unit joint-speed circle)"), w * 0.05, h * 0.07, css("--muted"), 12);
      const pts = []; for (let q = -180; q <= 180; q += 2) pts.push([q, Math.abs(L_R25 * L_R25 * Math.sin(q * D2_R25))]); const o = api.plot(w * 0.66, h * 0.15, w * 0.3, h * 0.3, [{ pts, color: "#1e88e5" }], { xmin: -180, xmax: 180, ymin: 0, ymax: 0.3, xlabel: "θ2 / °", ylabel: "w" }); api.circle(o.X(p.q2), o.Y(Math.abs(det2_R25(J))), 4, css("--red")); }
    else { const pts = []; for (let q = 0.5; q <= 20; q += 0.1) pts.push([q, Math.log10(wristSpeed_R25(q))]); const o = api.plot(w * 0.1, h * 0.1, w * 0.82, h * 0.7, [{ pts, color: "#1e88e5" }], { xmin: 0.5, xmax: 20, ymin: 1, ymax: 3.5, xlabel: api.T("J5 与 0 的距离 / °", "J5 from 0 / °"), ylabel: "lg(max |q̇|) / (°/s)" });
      api.line(o.X(0.5), o.Y(Math.log10(180)), o.X(20), o.Y(Math.log10(180)), css("--red"), 1.5); api.label("180°/s", o.X(19.5), o.Y(Math.log10(180)) - 6, css("--red"), 11, "right"); api.circle(o.X(p.q5), o.Y(Math.log10(wristSpeed_R25(p.q5))), 5, css("--red")); }
  },
});
