// M12-6 拓扑优化（设计性，第 207 轮新写）。SIMP 法：单元相对密度 x，E(x) = Emin + x^p(E0 − Emin)；目标是柔度 C = Fᵀu 最小（最刚），约束是体积分数 V*；
// 敏度过滤（半径 rmin）+ 最优准则法更新，仿 Andreassen 等的 88 行程序；网页里逐步迭代。无量纲：E0 = 1，单元边长 1，F = 1。
// 实验台：悬臂梁设计域 60 × 20，左边固定，右边中点向下力。机器人：夹爪安装支架设计域 48 × 24，左边螺栓面固定，右下角挂夹爪，中间留 Φ10 走线孔（不可放材料）；
// 要求柔度不超过 C*（取体积分数 0.4 的最优结果再放宽 3%），求最少用料。生活：桥（MBB 梁，用对称只算一半）。
// ---- 浏览器内平面有限元核心（第 207 轮 M12 共用；矩形网格四边形单元，Q4 或 QM6 非协调元，带宽 Cholesky） ----
// 单位：mm、N、MPa、s、kg（密度用 t/mm³ 即 kg/mm³ ×1e-3，频率按 E 的 MPa 和 ρ 的 t/mm³ 自洽）。节点编号 n = i·(ny+1) + j，单元 e = i·ny + j。
const FE_M126 = (() => {
  const G = [-1 / Math.sqrt(3), 1 / Math.sqrt(3)];
  function Dm(E, nu) { const c = E / (1 - nu * nu); return [c, c * nu, 0, c * nu, c, 0, 0, 0, c * (1 - nu) / 2]; }
  // 单位 E 的单元刚度（8×8，按 dx、dy、nu、厚度 t），qm6 = true 时静力凝聚非协调位移模式
  function KE(dx, dy, nu, t, qm6) {
    const D = Dm(1, nu), n = qm6 ? 12 : 8, K = new Float64Array(n * n), a = dx / 2, b = dy / 2;
    for (const xi of G) for (const et of G) {
      const B = new Float64Array(3 * n);
      const dN = [[-(1 - et) / 4, -(1 - xi) / 4], [(1 - et) / 4, -(1 + xi) / 4], [(1 + et) / 4, (1 + xi) / 4], [-(1 + et) / 4, (1 - xi) / 4]];
      for (let k = 0; k < 4; k++) { const nx = dN[k][0] / a, ny = dN[k][1] / b; B[2 * k] = nx; B[n + 2 * k + 1] = ny; B[2 * n + 2 * k] = ny; B[2 * n + 2 * k + 1] = nx; }
      if (qm6) { const g = [[-2 * xi / a, 0], [0, -2 * et / b]]; for (let k = 0; k < 2; k++) { const nx = g[k][0], ny = g[k][1], c = 8 + 2 * k; B[c] = nx; B[n + c + 1] = ny; B[2 * n + c] = ny; B[2 * n + c + 1] = nx; } }
      const w = a * b * t;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let s = 0; for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) s += B[p * n + i] * D[p * 3 + q] * B[q * n + j]; K[i * n + j] += s * w; }
    }
    if (!qm6) return K;
    // 凝聚：Kc = Kaa − Kab Kbb⁻¹ Kba
    const bb = [], ab = []; for (let i = 0; i < 4; i++) { bb.push([]); for (let j = 0; j < 4; j++) bb[i].push(K[(8 + i) * 12 + 8 + j]); }
    const inv = inv4(bb), Kc = new Float64Array(64);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { let s = K[i * 12 + j]; for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) s -= K[i * 12 + 8 + p] * inv[p][q] * K[(8 + q) * 12 + j]; Kc[i * 8 + j] = s; }
    return Kc;
  }
  function inv4(A) { const n = A.length, M = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; const d = M[c][c]; for (let j = 0; j < 2 * n; j++) M[c][j] /= d; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]; } }
    return M.map((r) => r.slice(n)); }
  // 网格
  function mesh(nx, ny, Lx, Ly, o) { o = o || {}; const m = { nx, ny, Lx, Ly, dx: Lx / nx, dy: Ly / ny, nn: (nx + 1) * (ny + 1), ne: nx * ny, t: o.t || 1, nu: o.nu ?? 0.3, E: o.E || 210000, rho: o.rho || 7.85e-9, alpha: o.alpha || 1.2e-5, qm6: !!o.qm6 };
    m.ndof = 2 * m.nn; m.hb = 2 * (ny + 2) + 1; m.KE = KE(m.dx, m.dy, m.nu, m.t, m.qm6); return m; }
  const node = (m, i, j) => i * (m.ny + 1) + j;
  function edofs(m, e) { const i = Math.floor(e / m.ny), j = e % m.ny, n1 = node(m, i, j), n2 = node(m, i + 1, j), n3 = node(m, i + 1, j + 1), n4 = node(m, i, j + 1); return [2 * n1, 2 * n1 + 1, 2 * n2, 2 * n2 + 1, 2 * n3, 2 * n3 + 1, 2 * n4, 2 * n4 + 1]; }
  // 带宽对称矩阵：A[r][c−r]，0 ≤ c−r ≤ hb
  function band(n, hb) { return { n, hb, a: new Float64Array(n * (hb + 1)) }; }
  function addB(B, r, c, v) { if (c < r) [r, c] = [c, r]; B.a[r * (B.hb + 1) + c - r] += v; }
  function assemble(m, Ee) { const B = band(m.ndof, m.hb), K = m.KE;
    for (let e = 0; e < m.ne; e++) { const s = Ee[e]; if (!s) continue; const d = edofs(m, e); for (let i = 0; i < 8; i++) for (let j = i; j < 8; j++) addB(B, d[i], d[j], K[i * 8 + j] * s); }
    return B; }
  function chol(B) { const n = B.n, hb = B.hb, w = hb + 1, a = B.a;
    for (let i = 0; i < n; i++) { const j0 = Math.max(0, i - hb);
      for (let j = j0; j <= i; j++) { let s = a[j * w + i - j]; const k0 = Math.max(j0, j - hb); for (let k = k0; k < j; k++) s -= a[k * w + i - k] * a[k * w + j - k];
        if (j === i) { a[i * w] = Math.sqrt(Math.max(s, 1e-30)); } else a[j * w + i - j] = s / a[j * w]; } }
    return B; }
  function csolve(L, f) { const n = L.n, hb = L.hb, w = hb + 1, a = L.a, y = Float64Array.from(f);
    for (let i = 0; i < n; i++) { let s = y[i]; for (let k = Math.max(0, i - hb); k < i; k++) s -= a[k * w + i - k] * y[k]; y[i] = s / a[i * w]; }
    for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k <= Math.min(n - 1, i + hb); k++) s -= a[i * w + k - i] * y[k]; y[i] = s / a[i * w]; }
    return y; }
  function matvec(B, x) { const n = B.n, w = B.hb + 1, a = B.a, y = new Float64Array(n);
    for (let r = 0; r < n; r++) { y[r] += a[r * w] * x[r]; for (let k = 1; k <= B.hb && r + k < n; k++) { const v = a[r * w + k]; if (v) { y[r] += v * x[r + k]; y[r + k] += v * x[r]; } } }
    return y; }
  // 约束：罚函数（值 val）
  function fix(B, f, dofs, vals) { let mx = 0; for (let r = 0; r < B.n; r++) mx = Math.max(mx, B.a[r * (B.hb + 1)]); const P = mx * 1e8;
    dofs.forEach((d, k) => { B.a[d * (B.hb + 1)] += P; if (f) f[d] = P * (vals ? vals[k] : 0); }); return P; }
  // 静力：Ee 为各单元弹性模量（MPa），F 为节点力，fixed 为固定自由度
  function solve(m, Ee, F, fixed) { const B = assemble(m, Ee), f = Float64Array.from(F); fix(B, f, fixed); chol(B); return csolve(B, f); }
  // 单元中心应力（eps0：每单元的热应变，可省）
  function stress(m, Ee, u, eps0) { const out = []; const a = m.dx / 2, b = m.dy / 2, dN = [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25]];
    for (let e = 0; e < m.ne; e++) { const d = edofs(m, e); let ex = 0, ey = 0, g = 0;
      for (let k = 0; k < 4; k++) { const nx = dN[k][0] / a, ny = dN[k][1] / b, ux = u[d[2 * k]], uy = u[d[2 * k + 1]]; ex += nx * ux; ey += ny * uy; g += ny * ux + nx * uy; }
      const e0 = eps0 ? eps0[e] : 0; ex -= e0; ey -= e0; const D = Dm(Ee[e], m.nu), sx = D[0] * ex + D[1] * ey, sy = D[3] * ex + D[4] * ey, txy = D[8] * g;
      out.push({ sx, sy, txy, vm: Math.sqrt(sx * sx - sx * sy + sy * sy + 3 * txy * txy) }); }
    return out; }
  // 单位热应变 ε0 = 1 的单元等效节点力（单位 E）：f = ∫ Bᵀ D [1,1,0] t dA
  function thermalFe(m) { const D = Dm(1, m.nu), s = [D[0] + D[1], D[3] + D[4], 0], a = m.dx / 2, b = m.dy / 2, f = new Float64Array(8);
    for (const xi of G) for (const et of G) { const dN = [[-(1 - et) / 4, -(1 - xi) / 4], [(1 - et) / 4, -(1 + xi) / 4], [(1 + et) / 4, (1 + xi) / 4], [-(1 + et) / 4, (1 - xi) / 4]];
      for (let k = 0; k < 4; k++) { const nx = dN[k][0] / a, ny = dN[k][1] / b; f[2 * k] += (nx * s[0] + ny * s[2]) * a * b * m.t; f[2 * k + 1] += (ny * s[1] + nx * s[2]) * a * b * m.t; } }
    return f; }
  // 稳态导热（标量 Q4）：kc 导热系数（W/(mm·K)），Tfix: [[节点, 温度]]，返回节点温度
  function heat(m, kc, Tfix, qn) { const a = m.dx / 2, b = m.dy / 2, Ke = new Float64Array(16);
    for (const xi of G) for (const et of G) { const dN = [[-(1 - et) / 4, -(1 - xi) / 4], [(1 - et) / 4, -(1 + xi) / 4], [(1 + et) / 4, (1 + xi) / 4], [-(1 + et) / 4, (1 - xi) / 4]];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) Ke[i * 4 + j] += (dN[i][0] * dN[j][0] / (a * a) + dN[i][1] * dN[j][1] / (b * b)) * a * b * m.t; }
    const B = band(m.nn, m.ny + 2);
    for (let e = 0; e < m.ne; e++) { const k = kc[e]; if (!k) continue; const i = Math.floor(e / m.ny), j = e % m.ny, nd = [node(m, i, j), node(m, i + 1, j), node(m, i + 1, j + 1), node(m, i, j + 1)];
      for (let p = 0; p < 4; p++) for (let q = p; q < 4; q++) addB(B, nd[p], nd[q], Ke[p * 4 + q] * k); }
    const f = qn ? Float64Array.from(qn) : new Float64Array(m.nn); fix(B, f, Tfix.map((x) => x[0]), Tfix.map((x) => x[1])); chol(B); return csolve(B, f); }
  // 模态：集中质量，子空间迭代，返回前 q 阶频率（Hz）和振型
  function modes(m, Ee, rhoE, fixed, q, madd) { q = q || 3; const p = Math.min(2 * q, q + 8), n = m.ndof, B = assemble(m, Ee); fix(B, null, fixed); const K = { n: B.n, hb: B.hb, a: Float64Array.from(B.a) }; chol(B);
    const M = new Float64Array(n), A = m.dx * m.dy * m.t;
    for (let e = 0; e < m.ne; e++) { const r = rhoE[e]; if (!r) continue; edofs(m, e).forEach((d) => { M[d] += r * A / 4; }); }
    if (madd) for (const [d, v] of madd) M[d] += v;
    fixed.forEach((d) => { M[d] = 0; });
    let X = []; for (let k = 0; k < p; k++) { const x = new Float64Array(n); for (let i = 0; i < n; i++) x[i] = M[i] ? Math.sin((k + 1) * (i + 1) * 0.7) + (k === 0 ? 1 : 0) : 0; X.push(x); }
    let lam = [];
    for (let it = 0; it < 40; it++) {
      const Y = X.map((x) => csolve(B, x.map((v, i) => v * M[i])));
      const KY = Y.map((y) => matvec(K, y)), Kr = [], Mr = [];
      for (let i = 0; i < p; i++) { Kr.push([]); Mr.push([]); for (let j = 0; j < p; j++) { let sk = 0, sm = 0; for (let r = 0; r < n; r++) { sk += Y[i][r] * KY[j][r]; sm += Y[i][r] * M[r] * Y[j][r]; } Kr[i].push(sk); Mr[i].push(sm); } }
      const { val, vec } = geig(Kr, Mr); const ord = val.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
      const nl = ord.map((o) => o[0]); X = ord.map((o) => { const x = new Float64Array(n); for (let j = 0; j < p; j++) { const c = vec[j][o[1]]; if (c) for (let r = 0; r < n; r++) x[r] += c * Y[j][r]; } return x; });
      const conv = lam.length && nl.slice(0, q).every((v, i) => Math.abs(v - lam[i]) / v < 1e-10); lam = nl; if (conv) break; }
    return { f: lam.slice(0, q).map((l) => Math.sqrt(Math.max(l, 0)) / (2 * Math.PI)), phi: X.slice(0, q) }; }
  function geig(K, M) { const n = K.length, L = K.map(() => new Array(n).fill(0));
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = M[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / L[j][j]; }
    const Li = inv(L), A = mm(mm(Li, K), tr(Li)), { val, vec } = jacobi(A); return { val, vec: mm(tr(Li), vec) }; }
  const tr = (A) => A[0].map((_, j) => A.map((r) => r[j]));
  const mm = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  function inv(L) { const n = L.length, X = L.map(() => new Array(n).fill(0)); for (let c = 0; c < n; c++) for (let i = 0; i < n; i++) { let s = i === c ? 1 : 0; for (let k = 0; k < i; k++) s -= L[i][k] * X[k][c]; X[i][c] = s / L[i][i]; } return X; }
  function jacobi(A0) { const n = A0.length, A = A0.map((r) => [...r]), V = A.map((_, i) => A.map((_, j) => (i === j ? 1 : 0)));
    for (let sw = 0; sw < 60; sw++) { let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2; if (off < 1e-24 * (A.reduce((s, r, i) => s + r[i] ** 2, 0) + 1e-300)) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) { if (Math.abs(A[p][q]) < 1e-300) continue; const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
        for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
        for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; } } }
    return { val: A.map((r, i) => r[i]), vec: V }; }
  // 拓扑优化（SIMP + 敏度过滤 + OC，仿 Andreassen 等 88 行程序），返回一个可逐步推进的对象
  function topo(m, F, fixed, o) { const vf = o.vf, pen = o.pen || 3, rmin = o.rmin || 1.5, E0 = 1, Emin = 1e-9, ne = m.ne, x = new Float64Array(ne).fill(vf), passive = o.passive || null;
    if (passive) for (let e = 0; e < ne; e++) if (passive[e] === 1) x[e] = 0.001; else if (passive[e] === 2) x[e] = 1;
    const H = [], R = Math.ceil(rmin) - 1;
    for (let e = 0; e < ne; e++) { const i = Math.floor(e / m.ny), j = e % m.ny, row = [];
      for (let k = Math.max(i - R, 0); k <= Math.min(i + R, m.nx - 1); k++) for (let l = Math.max(j - R, 0); l <= Math.min(j + R, m.ny - 1); l++) { const w = rmin - Math.hypot(i - k, j - l); if (w > 0) row.push([k * m.ny + l, w]); }
      H.push(row); }
    const st = { x, it: 0, c: 0, change: 1, hist: [] };
    st.step = () => { const Ee = Array.from(x, (v) => Emin + v ** pen * (E0 - Emin)), u = solve(m, Ee, F, fixed), ce = new Float64Array(ne); let c = 0;
      for (let e = 0; e < ne; e++) { const d = edofs(m, e); let s = 0; for (let i = 0; i < 8; i++) { let r = 0; for (let j = 0; j < 8; j++) r += m.KE[i * 8 + j] * u[d[j]]; s += u[d[i]] * r; } ce[e] = s; c += Ee[e] * s; }
      const dc = new Float64Array(ne); for (let e = 0; e < ne; e++) dc[e] = -pen * (E0 - Emin) * x[e] ** (pen - 1) * ce[e];
      const dcf = new Float64Array(ne); for (let e = 0; e < ne; e++) { let s = 0, sw = 0; for (const [k, w] of H[e]) { s += w * x[k] * dc[k]; sw += w; } dcf[e] = s / Math.max(1e-3, x[e]) / sw; }
      let l1 = 0, l2 = 1e9; const mv = 0.2, xn = new Float64Array(ne); const free = (e) => !passive || !passive[e]; let nfree = 0; for (let e = 0; e < ne; e++) if (free(e)) nfree++;
      while ((l2 - l1) / (l1 + l2) > 1e-3) { const lm = (l1 + l2) / 2; let sv = 0; for (let e = 0; e < ne; e++) { if (!free(e)) { xn[e] = x[e]; continue; } xn[e] = Math.max(0, Math.max(x[e] - mv, Math.min(1, Math.min(x[e] + mv, x[e] * Math.sqrt(-dcf[e] / lm))))); sv += xn[e]; } if (sv > vf * nfree) l1 = lm; else l2 = lm; }
      let ch = 0; for (let e = 0; e < ne; e++) { ch = Math.max(ch, Math.abs(xn[e] - x[e])); x[e] = xn[e]; }
      st.it++; st.c = c; st.change = ch; st.hist.push(c); return st; };
    return st; }
  // 画网格：box = [x0, y0, W, H]，o.u 位移、o.scale 放大、o.val(e) → 0..1 着色（null 不画）、o.dens(e) → 0..1 灰度、o.edge 画线
  const CM = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  function cmap(v) { v = Math.max(0, Math.min(1, v)) * 4; const i = Math.min(3, Math.floor(v)), f = v - i, a = CM[i], b = CM[i + 1]; return `rgb(${a.map((c, k) => Math.round(c + (b[k] - c) * f)).join(",")})`; }
  function draw(api, m, box, o) { o = o || {}; const ctx = api.ctx, k = Math.min(box[2] / m.Lx, box[3] / m.Ly), X0 = box[0] + (box[2] - m.Lx * k) / 2, Y0 = box[1] + (box[3] + m.Ly * k) / 2, sc = o.scale || 0;
    const P = (n) => { const i = Math.floor(n / (m.ny + 1)), j = n % (m.ny + 1); let x = i * m.dx, y = j * m.dy; if (o.u && sc) { x += o.u[2 * n] * sc; y += o.u[2 * n + 1] * sc; } return [X0 + x * k, Y0 - y * k]; };
    for (let e = 0; e < m.ne; e++) { let col = null; if (o.dens) { const d = o.dens(e); if (d < 0.02) continue; const g = Math.round(255 * (1 - d)); col = `rgb(${g},${g},${g})`; } else if (o.val) { const v = o.val(e); if (v === null) continue; col = cmap(v); } else col = o.fill || "#c9d3e6";
      const i = Math.floor(e / m.ny), j = e % m.ny, nd = [node(m, i, j), node(m, i + 1, j), node(m, i + 1, j + 1), node(m, i, j + 1)].map(P);
      ctx.beginPath(); ctx.moveTo(nd[0][0], nd[0][1]); for (let q = 1; q < 4; q++) ctx.lineTo(nd[q][0], nd[q][1]); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); if (o.edge) { ctx.strokeStyle = o.edge; ctx.lineWidth = 0.5; ctx.stroke(); } else { ctx.strokeStyle = col; ctx.lineWidth = 0.6; ctx.stroke(); } }
    return { k, X0, Y0, P }; }
  // 色标
  function bar(api, x, y, w, h, lo, hi, unit) { const ctx = api.ctx; for (let i = 0; i < w; i++) { ctx.fillStyle = cmap(i / w); ctx.fillRect(x + i, y, 1.2, h); } api.label(lo, x, y + h + 13, api.css("--muted"), 11); api.label(hi + (unit ? " " + unit : ""), x + w, y + h + 13, api.css("--muted"), 11, "right"); }
  return { draw, bar, cmap, mesh, node, edofs, solve, stress, thermalFe, heat, modes, topo, Dm, assemble, chol, csolve };
})();
function setup_M126(sc) {
  if (sc === "robot") { const m = FE_M126.mesh(48, 24, 48, 24, { t: 1, E: 1, nu: 0.3 }), F = new Float64Array(m.ndof), fx = [], pas = new Array(m.ne).fill(0);
    F[2 * FE_M126.node(m, 48, 0) + 1] = -1; for (let j = 0; j <= 24; j++) fx.push(2 * FE_M126.node(m, 0, j), 2 * FE_M126.node(m, 0, j) + 1);
    for (let e = 0; e < m.ne; e++) { const i = Math.floor(e / 24), j = e % 24; if (Math.hypot(i + 0.5 - 26, j + 0.5 - 12) < 5) pas[e] = 1; }
    return { m, F, fx, pas }; }
  if (sc === "life") { const m = FE_M126.mesh(60, 20, 60, 20, { t: 1, E: 1, nu: 0.3 }), F = new Float64Array(m.ndof), fx = [];
    F[2 * FE_M126.node(m, 0, 20) + 1] = -1; for (let j = 0; j <= 20; j++) fx.push(2 * FE_M126.node(m, 0, j)); fx.push(2 * FE_M126.node(m, 60, 0) + 1);
    return { m, F, fx, pas: null }; }
  const m = FE_M126.mesh(60, 20, 60, 20, { t: 1, E: 1, nu: 0.3 }), F = new Float64Array(m.ndof), fx = [];
  F[2 * FE_M126.node(m, 60, 10) + 1] = -1; for (let j = 0; j <= 20; j++) fx.push(2 * FE_M126.node(m, 0, j), 2 * FE_M126.node(m, 0, j) + 1);
  return { m, F, fx, pas: null };
}
const MAXIT_M126 = 120, TOL_M126 = 0.01;
function runAll_M126(sc, vf, pen, rmin) { const g = setup_M126(sc), st = FE_M126.topo(g.m, g.F, g.fx, { vf, pen, rmin, passive: g.pas }); while (st.it < MAXIT_M126 && !(st.it > 5 && st.change < TOL_M126)) st.step(); return st; }
const RUNC_M126 = {};
const robotC_M126 = (vf) => { const k = vf.toFixed(2); return RUNC_M126[k] ?? (RUNC_M126[k] = runAll_M126("robot", vf, 3, 1.5).c); };
const CSTAR_M126 = () => robotC_M126(0.4) * 1.03;
const grey_M126 = (x) => { let n = 0; for (const v of x) if (v > 0.1 && v < 0.9) n++; return n / x.length; };
function uniformC_M126(vf) { const g = setup_M126("bench"), u = FE_M126.solve(g.m, new Array(g.m.ne).fill(vf), g.F, g.fx); let c = 0; for (let i = 0; i < u.length; i++) c += g.F[i] * u[i]; return c; }
const GREY_M126 = {};
// 取整成 0/1（密度最高的 V*·N 个单元为实心）后，按真实材料算柔度——这才是能做出来的零件
function cBW_M126(sc, x, vf) { const g = setup_M126(sc), ord = Array.from(x, (v, e) => [v, e]).filter((q) => !(g.pas && g.pas[q[1]])).sort((a, b) => b[0] - a[0]), n = Math.round(vf * ord.length), Ee = new Array(g.m.ne).fill(1e-9);
  for (let i = 0; i < n; i++) Ee[ord[i][1]] = 1; const u = FE_M126.solve(g.m, Ee, g.F, g.fx); let c = 0; for (let i = 0; i < u.length; i++) c += g.F[i] * u[i]; return c; }

WQ.lab({
  title: ["M12-6 拓扑优化（设计）", "M12-6 Topology optimisation (design)"],
  goal: ["在网页里一步步跑 SIMP 拓扑优化，看材料怎样从均匀的灰色长成一副“骨架”；比较惩罚因子的作用；给机器人夹爪安装支架找出满足刚度要求的最少用料；看桥梁为什么长成桁架。",
         "Run SIMP topology optimisation step by step and watch uniform grey material grow into a skeleton; compare the effect of the penalty; find the least material for a robot gripper bracket that still meets its stiffness target; see why a bridge turns into a truss."],
  scenes: [
    { id: "bench", name: ["悬臂梁", "Cantilever"], hide: [],
      problem: { title: ["实验台：一半的材料，放在哪里最刚", "Test rig: where should half the material go to be stiffest?"],
                 text: ["60 × 20 的设计域，左边固定，右边中点挂一个向下的力，只准用一半材料。按“开始优化”，看每一步密度怎样变化、柔度怎样下降。", "A 60 × 20 design domain, fixed on the left, with a downward force at mid-height on the right; only half the material may be used. Press Start and watch the densities change and the compliance fall step by step."] } },
    { id: "robot", robot: true, name: ["夹爪安装支架", "Gripper mounting bracket"], hide: ["pen", "rmin"],
      problem: { title: ["机器人问题：支架要轻，但不能软", "Robot problem: the bracket must be light but not soft"],
                 text: ["夹爪安装支架设计域 48 × 24，左边是螺栓安装面，夹爪挂在右下角，中间要留一个 Φ10 的走线孔。柔度不能超过 C*（读数里给出）。体积分数 0.25～0.6 每 0.05 一档，最少用多少材料？", "The bracket's design domain is 48 × 24, bolted on the left, with the gripper hanging at the lower right and a Φ10 cable hole that must stay empty. Compliance must not exceed C* (shown in the readings). With volume fractions 0.25–0.6 in steps of 0.05, what is the least material?"] } },
    { id: "life", name: ["桥", "Bridge"], hide: ["pen", "rmin"],
      problem: { title: ["生活中的例子：铁路桥为什么都是三角形格子", "Everyday example: why are railway bridges made of triangles?"],
                 text: ["经典的 MBB 梁：两端支撑、中间受压的梁，左右对称，只算右半边（左边界按对称只约束水平位移）。跑一遍，看长出来的是什么。", "The classic MBB beam: supported at the ends, loaded at the middle, symmetric, so only the right half is computed (the left edge has only horizontal displacement held by symmetry). Run it and see what grows."] } },
  ],
  params: [
    { id: "vf", name: ["体积分数 V*", "Volume fraction V*"], min: 0.25, max: 0.6, step: 0.05, value: 0.5, unit: "", digits: 2 },
    { id: "pen", name: ["惩罚因子 p", "Penalty p"], min: 1, max: 4, step: 0.5, value: 3, unit: "", digits: 1 },
    { id: "rmin", name: ["过滤半径 rmin", "Filter radius rmin"], min: 1.1, max: 3, step: 0.1, value: 1.5, unit: "", digits: 1 },
  ],
  buttons: [{ id: "start", name: ["开始优化", "Start"], primary: true }, { id: "reset", name: ["重置", "Reset"] }],
  tasks: [
    { id: "base", text: ["悬臂梁：V* = 0.5、p = 3、rmin = 1.5 跑到收敛（最大密度变化 < 0.01）。最优结构比“同样多的材料均匀摊开”（厚度减半的整板）刚几倍？", "Cantilever: run V* = 0.5, p = 3, rmin = 1.5 to convergence (largest density change < 0.01). How many times stiffer is the optimum than the same material spread evenly (a plate of half thickness)?"],
      demo: { scene: "bench", set: { vf: 0.5, pen: 3, rmin: 1.5 }, press: ["start"], wait: 12 } },
    { id: "pen", text: ["悬臂梁：把 p 改成 1 再跑，看灰色（0.1 < x < 0.9）单元的比例和 p = 3 比。为什么要“惩罚”中间密度？", "Cantilever: set p = 1 and run again; compare the share of grey elements (0.1 < x < 0.9) with p = 3. Why penalise intermediate densities?"],
      demo: { scene: "bench", set: { vf: 0.5, pen: 1, rmin: 1.5 }, press: ["start"], wait: 12 } },
    { id: "bracket", robot: true, text: ["夹爪支架：试不同的体积分数，找出柔度 ≤ C* 的最小值（跑到收敛才算）。", "Gripper bracket: try volume fractions and find the least one with compliance ≤ C* (only converged runs count)."],
      demo: { scene: "robot", set: { vf: 0.4 }, press: ["start"], wait: 12 } },
    { id: "bridge", text: ["桥：V* = 0.5 跑到收敛，看结构是不是一副桁架。", "Bridge: run V* = 0.5 to convergence and see whether it is a truss."],
      demo: { scene: "life", set: { vf: 0.5 }, press: ["start"], wait: 12 } },
  ],
  think: ["拓扑优化的结果为什么不能直接拿去加工（锯齿边界、细杆、制造约束）？过滤半径太小会出现什么（棋盘格、网格依赖）？下一步 M12-7 怎样把它变成可以加工的零件？", "Why can't a topology result go straight to the machine shop (jagged edges, thin members, manufacturing limits)? What happens with too small a filter radius (checkerboards, mesh dependence)? How will M12-7 turn it into a part that can be made?"],

  reset(api, s) { s.msg = s.msg || ""; s.st = null; s.done = false; },
  start(api, s) { const p = api.p, g = setup_M126(api.scene); s.g = g; s.st = FE_M126.topo(g.m, g.F, g.fx, { vf: p.vf, pen: api.scene === "bench" ? p.pen : 3, rmin: api.scene === "bench" ? p.rmin : 1.5, passive: g.pas }); s.done = false; s.msg = ""; s.par = { vf: p.vf, pen: api.scene === "bench" ? p.pen : 3, rmin: api.scene === "bench" ? p.rmin : 1.5 }; },
  update(dt, api, s) {
    if (!s.st || s.done) return; const t0 = Date.now();
    do { s.st.step(); } while (Date.now() - t0 < 30 && s.st.it < MAXIT_M126 && !(s.st.it > 5 && s.st.change < TOL_M126));
    if (s.st.it >= MAXIT_M126 || (s.st.it > 5 && s.st.change < TOL_M126)) { s.done = true; api.stop(); this.finish(api, s); }
  },
  finish(api, s) {
    const sc = api.scene, q = s.par, c = s.st.c, gr = grey_M126(s.st.x);
    if (sc === "bench") { GREY_M126[q.pen] = gr;
      if (q.vf === 0.5 && q.pen === 3 && q.rmin === 1.5) { const cu = uniformC_M126(0.5), cb = cBW_M126("bench", s.st.x, 0.5); s.cbw = cb; api.done("base"); s.msg = api.T(`收敛：取整成实心/空后 C = ${cb.toFixed(1)}，均匀摊开 C = ${cu.toFixed(1)}，刚 ${(cu / cb).toFixed(2)} 倍（优化中带惩罚的 C = ${c.toFixed(1)}）。`, `Converged: after rounding to solid/void C = ${cb.toFixed(1)}; spread evenly C = ${cu.toFixed(1)}: ${(cu / cb).toFixed(2)} times stiffer (penalised C during the run ${c.toFixed(1)}).`); }
      else if (q.pen === 1) { api.done("pen"); s.msg = api.T(`p = 1：灰色单元 ${(gr * 100).toFixed(0)}%${GREY_M126[3] !== undefined ? `（p = 3 时 ${(GREY_M126[3] * 100).toFixed(0)}%）` : ""}，到处是“半实心”，没法加工；C = ${c.toFixed(1)}。`, `p = 1: grey ${(gr * 100).toFixed(0)}%${GREY_M126[3] !== undefined ? ` (p = 3: ${(GREY_M126[3] * 100).toFixed(0)}%)` : ""}: half-solid everywhere, impossible to make; C = ${c.toFixed(1)}.`); }
      else s.msg = api.T(`收敛：C = ${c.toFixed(1)}，${s.st.it} 步，灰色 ${(gr * 100).toFixed(0)}%。`, `Converged: C = ${c.toFixed(1)}, ${s.st.it} steps, grey ${(gr * 100).toFixed(0)}%.`); }
    if (sc === "robot") { const k = q.vf.toFixed(2); RUNC_M126[k] = c; const cs = CSTAR_M126(), ok = c <= cs, lower = q.vf - 0.05 >= 0.249 ? robotC_M126(+(q.vf - 0.05).toFixed(2)) : Infinity;
      if (ok && lower > cs) { api.done("bracket"); s.msg = api.T(`对了：V* = ${q.vf.toFixed(2)}，C = ${c.toFixed(1)} ≤ C* = ${cs.toFixed(1)}；少 0.05 就是 ${lower.toFixed(1)}，超了。`, `Correct: V* = ${q.vf.toFixed(2)}, C = ${c.toFixed(1)} ≤ C* = ${cs.toFixed(1)}; 0.05 less gives ${lower.toFixed(1)}, too high.`); }
      else s.msg = ok ? api.T(`C = ${c.toFixed(1)} ≤ C*，满足，但还能再少用料。`, `C = ${c.toFixed(1)} ≤ C*: it passes, but less material would do.`) : api.T(`C = ${c.toFixed(1)} > C* = ${cs.toFixed(1)}，太软。`, `C = ${c.toFixed(1)} > C* = ${cs.toFixed(1)}: too soft.`); }
    if (sc === "life") { if (q.vf === 0.5) api.done("bridge"); s.msg = api.T(`收敛：C = ${c.toFixed(1)}。斜杆受拉压、上下弦杆受弯——就是桁架。`, `Converged: C = ${c.toFixed(1)}. Diagonals in tension and compression, top and bottom chords: a truss.`); }
  },
  results(api, s) { const o = { cstar: CSTAR_M126().toFixed(1) }; if (s.st) Object.assign(o, { vf: s.par.vf.toFixed(2), pen: String(s.par.pen), rmin: String(s.par.rmin), it: String(s.st.it), c: s.st.c.toFixed(2), grey: (grey_M126(s.st.x) * 100).toFixed(0) });
    Object.keys(RUNC_M126).sort().slice(0, 8).forEach((k, i) => { o["v" + (i + 1)] = k; o["k" + (i + 1)] = RUNC_M126[k].toFixed(1); }); return o; },
  readouts(api, s) {
    const f = api.fmt, rows = [];
    if (s.st) rows.push([["迭代 / 最大密度变化", "Iteration / largest change"], `${s.st.it} / ${f(s.st.change, 3)}`], [["柔度 C", "Compliance C"], f(s.st.c, 2)], [["灰色单元", "Grey elements"], `${f(grey_M126(s.st.x) * 100, 0)}%`]);
    else rows.push([["状态", "Status"], api.T("按“开始优化”", "press Start")]);
    if (api.scene === "robot") rows.push([["刚度要求 C*", "Stiffness target C*"], s.cstar || (s.cstar = CSTAR_M126().toFixed(1))]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, g = s.g || setup_M126(api.scene), m = g.m, x = s.st ? s.st.x : null;
    const gg = FE_M126.draw(api, m, [w * 0.05, h * 0.05, w * 0.9, h * 0.62], { dens: (e) => (x ? x[e] : (g.pas && g.pas[e] ? 0 : api.p.vf)) });
    api.rect(gg.X0, gg.Y0 - m.Ly * gg.k, m.Lx * gg.k, m.Ly * gg.k, null, css("--grid"));
    const sc = api.scene, P = (i, j) => [gg.X0 + i * gg.k, gg.Y0 - j * gg.k];
    const ld = sc === "robot" ? P(48, 0) : sc === "life" ? P(0, 20) : P(60, 10); api.arrow(ld[0], ld[1] - 36, ld[0], ld[1], css("--red"), 2.5);
    const sup = sc === "life" ? [P(0, 0), P(0, 20)] : sc === "robot" ? [P(0, 0), P(0, 24)] : [P(0, 0), P(0, 20)];
    api.line(sup[0][0] - 4, sup[0][1], sup[1][0] - 4, sup[1][1], css("--ink"), 4);
    if (sc === "life") { const r = P(60, 0); api.circle(r[0], r[1] + 6, 5, null, css("--ink")); api.label(api.T("对称面", "symmetry"), sup[1][0] + 4, sup[1][1] - 6, css("--muted"), 11); }
    if (s.st && s.st.hist.length > 1) { const hs = s.st.hist, mx = Math.max(...hs); const o = api.plot(w * 0.1, h * 0.76, w * 0.8, h * 0.16, [{ pts: hs.map((c, i) => [i + 1, c]), color: css("--blue") }], { xmin: 1, xmax: Math.max(10, hs.length), ymin: 0, ymax: mx * 1.05, xlabel: api.T("迭代", "iteration"), ylabel: api.T("C（带惩罚）", "C (penalised)") }); void o; }
  },
});
