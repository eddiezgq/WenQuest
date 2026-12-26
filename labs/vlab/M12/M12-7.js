// M12-7 参数优化（设计性，第 207 轮新写）。把 M12-6 拓扑优化长出来的“两根杆”整理成能加工的参数化零件，再在设计空间里找最轻的合格方案。
// 机器人：夹爪安装支架（6061 铝，E = 69 GPa，ρ = 2700 kg/m³，板厚 8 mm），外廓 96 × 48 mm；左边 4 mm 宽的安装面全固定；右下角夹爪挂耳受 200 N 向下。
//   拓扑结果整理为：上斜拉杆（左上角 → 挂耳，宽 t1）+ 下压杆（沿底边，高 t2）。网格 2 mm，t1、t2 取 4～14 mm（2 mm 一档，最小 4 mm 是加工要求）。
//   约束：挂耳竖向位移 ≤ 0.05 mm；目标：质量最小。走线改从支架外侧走（M12-6 的走线孔落在斜拉杆上，评审时改了）。
// 生活：铝合金晾衣杆（E = 69 GPa，ρ = 2700 kg/m³），跨度 1.5 m 两端搁置，湿衣服 6 kg 均布。变量外径 D、壁厚 t；约束：挠度 ≤ L/200，D/t ≤ 40（防局部压瘪），t ≥ 0.8 mm，D ≤ 40 mm；目标：质量最小。
// ---- 浏览器内平面有限元核心（第 207 轮 M12 共用；矩形网格四边形单元，Q4 或 QM6 非协调元，带宽 Cholesky） ----
// 单位：mm、N、MPa、s、kg（密度用 t/mm³ 即 kg/mm³ ×1e-3，频率按 E 的 MPa 和 ρ 的 t/mm³ 自洽）。节点编号 n = i·(ny+1) + j，单元 e = i·ny + j。
const FE_M127 = (() => {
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
const BR_M127 = { nx: 48, ny: 24, s: 2, t: 8, E: 69000, rho: 2.7e-6, P: 200, dmax: 0.05 };
const TS_M127 = [4, 6, 8, 10, 12, 14];
function bracket_M127(t1, t2) {
  const { nx, ny, s } = BR_M127, m = FE_M127.mesh(nx, ny, nx * s, ny * s, { t: BR_M127.t, E: BR_M127.E, nu: 0.33, qm6: true }), Ee = [], X1 = nx * s, Y1 = ny * s, L = Math.hypot(X1, Y1);
  let A = 0;
  for (let e = 0; e < m.ne; e++) { const i = Math.floor(e / ny), j = e % ny, x = (i + 0.5) * s, y = (j + 0.5) * s;
    const dist = Math.abs(Y1 * x + X1 * y - X1 * Y1) / L;   // 到左上角—右下角连线的距离
    const on = i < 2 || y < t2 || dist <= t1 / 2 || (x > X1 - 8 && y < 12); Ee.push(on ? BR_M127.E : 0); if (on) A += s * s; }
  const F = new Float64Array(m.ndof), fx = []; F[2 * FE_M127.node(m, nx, 0) + 1] = -BR_M127.P;
  for (let j = 0; j <= ny; j++) fx.push(2 * FE_M127.node(m, 0, j), 2 * FE_M127.node(m, 0, j) + 1);
  const u = FE_M127.solve(m, Ee, F, fx), st = FE_M127.stress(m, Ee, u);
  return { m, Ee, u, st, d: -u[2 * FE_M127.node(m, nx, 0) + 1], mass: A * BR_M127.t * BR_M127.rho * 1000, vm: Math.max(...st.map((q, e) => (Ee[e] ? q.vm : 0))) };
}
const BC_M127 = {};
const br_M127 = (t1, t2) => BC_M127[t1 + "_" + t2] || (BC_M127[t1 + "_" + t2] = bracket_M127(t1, t2));
const BEST_M127 = () => { let b = null; for (const a of TS_M127) for (const c of TS_M127) { const r = br_M127(a, c); if (r.d <= BR_M127.dmax && (!b || r.mass < b.mass - 1e-9)) b = { t1: a, t2: c, mass: r.mass, d: r.d }; } return b; };
const BV_M127 = (() => { let b = null; for (const a of TS_M127) for (const c of TS_M127) { const r = bracket_M127(a, c); if (r.d <= BR_M127.dmax && (!b || r.mass < b.mass)) b = { t1: a, t2: c, mass: r.mass }; } return b; })();
const SOLID_M127 = () => BR_M127.nx * BR_M127.ny * BR_M127.s ** 2 * BR_M127.t * BR_M127.rho * 1000;
const CL_M127 = { L: 1500, E: 69000, rho: 2.7e-6, kg: 6, Dmax: 40, tmin: 0.8, slend: 40 };
const clI_M127 = (D, t) => Math.PI / 64 * (D ** 4 - Math.max(0, D - 2 * t) ** 4);
const clDef_M127 = (D, t) => 5 * (CL_M127.kg * 9.81 / CL_M127.L) * CL_M127.L ** 4 / (384 * CL_M127.E * clI_M127(D, t));
const clMass_M127 = (D, t) => Math.PI / 4 * (D ** 2 - Math.max(0, D - 2 * t) ** 2) * CL_M127.L * CL_M127.rho;
const clOK_M127 = (D, t) => clDef_M127(D, t) <= CL_M127.L / 200 && D / t <= CL_M127.slend + 1e-9 && t >= CL_M127.tmin - 1e-9 && D <= CL_M127.Dmax + 1e-9;
const CLBEST_M127 = (() => { let b = null; for (let D = 10; D <= 40 + 1e-9; D += 0.5) for (let t = 0.5; t <= 3 + 1e-9; t += 0.1) { const tt = Math.round(t * 10) / 10; if (clOK_M127(D, tt)) { const ms = clMass_M127(D, tt); if (!b || ms < b.m) b = { D, t: tt, m: ms }; } } return b; })();

WQ.lab({
  title: ["M12-7 参数优化（设计）", "M12-7 Parameter optimisation (design)"],
  goal: ["把拓扑优化长出的形状整理成两个尺寸参数的支架，扫描设计空间、找出满足刚度要求的最轻方案，并和实心板比减重；给晾衣杆在外径和壁厚两个变量里找最轻的合格截面。",
         "Turn the topology result into a bracket with two size parameters, scan the design space, find the lightest design meeting the stiffness limit and compare its weight with a solid plate; find the lightest acceptable clothes-rail section in outer diameter and wall thickness."],
  scenes: [
    { id: "robot", robot: true, name: ["夹爪安装支架", "Gripper mounting bracket"], hide: ["D", "tw"],
      problem: { title: ["机器人问题：把拓扑结果变成能加工的零件", "Robot problem: turn the topology result into a part that can be made"],
                 text: ["拓扑优化给出“上斜拉杆 + 下压杆”。铝板厚 8 mm，外廓 96 × 48 mm，挂耳受 200 N，要求挂耳下沉 ≤ 0.05 mm，杆宽 4～14 mm（2 mm 一档）。先扫描全部 36 个方案，再挑最轻的合格方案。", "Topology gave a top tie plus a bottom strut. The aluminium plate is 8 mm thick, 96 × 48 mm overall, with 200 N on the lug; the lug may sink ≤ 0.05 mm, and member widths are 4–14 mm (2 mm steps). Scan all 36 designs, then pick the lightest that passes."] } },
    { id: "life", name: ["晾衣杆", "Clothes rail"], hide: ["t1", "t2"],
      problem: { title: ["生活中的例子：晾衣杆要多粗", "Everyday example: how thick should a clothes rail be?"],
                 text: ["铝合金晾衣杆跨度 1.5 m，两端搁着，挂 6 kg 湿衣服（均布）。挠度不超过 L/200，D/t ≤ 40 防止局部压瘪，壁厚 ≥ 0.8 mm，外径 ≤ 40 mm。外径和壁厚怎么取最轻？", "An aluminium rail spans 1.5 m, resting at both ends, with 6 kg of wet clothes spread along it. Sag ≤ L/200, D/t ≤ 40 against local crushing, wall ≥ 0.8 mm, diameter ≤ 40 mm. Which diameter and wall make it lightest?"] } },
  ],
  params: [
    { id: "t1", name: ["上斜拉杆宽 t1", "Tie width t1"], min: 4, max: 14, step: 2, value: 10, unit: "mm", digits: 0 },
    { id: "t2", name: ["下压杆高 t2", "Strut height t2"], min: 4, max: 14, step: 2, value: 10, unit: "mm", digits: 0 },
    { id: "save", name: ["你算出的减重比例（和实心板比）", "Your weight saving vs a solid plate"], min: 0, max: 100, step: 0.1, value: 0, unit: "%", digits: 1 },
    { id: "D", name: ["外径 D", "Outer diameter D"], min: 10, max: 40, step: 0.5, value: 25, unit: "mm", digits: 1 },
    { id: "tw", name: ["壁厚 t", "Wall thickness t"], min: 0.5, max: 3, step: 0.1, value: 1.5, unit: "mm", digits: 1 },
  ],
  buttons: [{ id: "scan", name: ["扫描设计空间", "Scan design space"], primary: true }, { id: "pick", name: ["提交方案", "Submit design"] }, { id: "ssub", name: ["提交减重比例", "Submit saving"] }, { id: "sub", name: ["提交截面", "Submit section"] }],
  tasks: [
    { id: "scan", robot: true, text: ["支架：扫描 36 个方案，在图上找出合格（绿）里最轻的，把 t1、t2 调到它，提交。", "Bracket: scan the 36 designs, find the lightest passing (green) one on the map, set t1 and t2 to it and submit."],
      demo: { scene: "robot", set: {}, press: ["scan"], steps: [{ set: { t1: BV_M127.t1, t2: BV_M127.t2 }, press: ["pick"] }], wait: 1 } },
    { id: "save", robot: true, text: ["支架：最优方案比同样外廓的实心板（96 × 48 × 8 mm）轻百分之几？提交（差 1 个百分点以内）。", "Bracket: by what percentage is the optimum lighter than a solid plate of the same outline (96 × 48 × 8 mm)? Submit (within 1 point)."],
      demo: { scene: "robot", set: { save: +((1 - BV_M127.mass / SOLID_M127()) * 100).toFixed(1) }, press: ["ssub"], wait: 1 } },
    { id: "rail", text: ["晾衣杆：调外径和壁厚，找出满足全部约束的最轻截面，提交（质量不超过最优的 3%）。哪几个约束“起作用”？", "Clothes rail: adjust diameter and wall to find the lightest section meeting every constraint, and submit (mass within 3% of the optimum). Which constraints are active?"],
      demo: { scene: "life", set: { D: CLBEST_M127.D, tw: CLBEST_M127.t }, press: ["sub"], wait: 1 } },
  ],
  think: ["下压杆受压，细长时会失稳，这里的约束够不够？支架最优时两杆宽度之比和两杆受力之比（约 447 : 400）对得上吗？晾衣杆的最优点为什么总落在约束边界上？", "The strut is in compression and may buckle if slender: are the constraints here enough? At the optimum, does the ratio of member widths match the ratio of member forces (about 447 : 400)? Why does the rail's optimum always sit on a constraint boundary?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "scan" && sc === "robot") { SCAN_M127.done = true; s.msg = api.T("已算完 36 个方案，看右边的设计空间图。", "All 36 designs computed: see the design-space map."); }
    if (id === "pick" && sc === "robot") { if (!SCAN_M127.done) { s.msg = api.T("先扫描设计空间。", "Scan the design space first."); return; } const b = BEST_M127(), r = br_M127(p.t1, p.t2);
      if (p.t1 === b.t1 && p.t2 === b.t2) { api.done("scan"); s.msg = api.T(`对了：t1 = ${b.t1}、t2 = ${b.t2} mm，${b.mass.toFixed(1)} g，下沉 ${b.d.toFixed(4)} mm。`, `Correct: t1 = ${b.t1}, t2 = ${b.t2} mm, ${b.mass.toFixed(1)} g, deflection ${b.d.toFixed(4)} mm.`); }
      else s.msg = r.d > BR_M127.dmax ? api.T("这个方案太软。", "This design is too soft.") : api.T("合格，但不是最轻。", "It passes, but is not the lightest."); }
    if (id === "ssub" && sc === "robot") { const b = BEST_M127(), sv = (1 - b.mass / SOLID_M127()) * 100; if (Math.abs(p.save - sv) <= 1) { api.done("save"); s.msg = api.T(`对了：${b.mass.toFixed(1)} g 对实心 ${SOLID_M127().toFixed(1)} g，轻 ${sv.toFixed(1)}%。`, `Correct: ${b.mass.toFixed(1)} g against ${SOLID_M127().toFixed(1)} g solid, ${sv.toFixed(1)}% lighter.`); } else s.msg = api.T("不对：1 − 最优质量/实心质量。", "Not right: 1 − optimum mass / solid mass."); }
    if (id === "sub" && sc === "life") { const ok = clOK_M127(p.D, p.tw), ms = clMass_M127(p.D, p.tw);
      if (ok && ms <= CLBEST_M127.m * 1.03) { api.done("rail"); s.msg = api.T(`对了：Φ${p.D} × ${p.tw}，${(ms * 1000).toFixed(0)} g（最优 Φ${CLBEST_M127.D} × ${CLBEST_M127.t}，${(CLBEST_M127.m * 1000).toFixed(0)} g）。`, `Correct: Φ${p.D} × ${p.tw}, ${(ms * 1000).toFixed(0)} g (optimum Φ${CLBEST_M127.D} × ${CLBEST_M127.t}, ${(CLBEST_M127.m * 1000).toFixed(0)} g).`); }
      else s.msg = ok ? api.T("合格，但还能更轻。", "It passes, but could be lighter.") : api.T("有约束不满足。", "A constraint is violated."); }
  },
  results(api) { const p = api.p, r = br_M127(p.t1, p.t2), b = BEST_M127(), o = { t1: String(p.t1), t2: String(p.t2), d: r.d.toFixed(4), mass: r.mass.toFixed(1), vm: r.vm.toFixed(1), bt1: String(b.t1), bt2: String(b.t2), bm: b.mass.toFixed(1), solid: SOLID_M127().toFixed(1), save: ((1 - b.mass / SOLID_M127()) * 100).toFixed(1),
    D: String(p.D), tw: String(p.tw), cd: clDef_M127(p.D, p.tw).toFixed(2), cm: (clMass_M127(p.D, p.tw) * 1000).toFixed(0), cbD: String(CLBEST_M127.D), cbt: String(CLBEST_M127.t), cbm: (CLBEST_M127.m * 1000).toFixed(0) };
    return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "robot") { const r = br_M127(p.t1, p.t2); rows.push([["挂耳下沉 / 限值", "Lug deflection / limit"], `${f(r.d, 4)} / ${BR_M127.dmax} mm`], [["质量", "Mass"], `${f(r.mass, 1)} g（${api.T("实心板", "solid")} ${f(SOLID_M127(), 1)} g）`], [["最大冯·米塞斯应力", "Peak von Mises"], `${f(r.vm, 1)} MPa`]); }
    if (sc === "life") { rows.push([["挠度 / 限值", "Sag / limit"], `${f(clDef_M127(p.D, p.tw), 2)} / ${f(CL_M127.L / 200, 1)} mm`], [["D/t（≤ 40）", "D/t (≤ 40)"], f(p.D / p.tw, 1)], [["质量", "Mass"], `${f(clMass_M127(p.D, p.tw) * 1000, 0)} g`], [["是否合格", "Acceptable"], clOK_M127(p.D, p.tw) ? api.T("是", "yes") : api.T("否", "no")]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "robot") { const r = br_M127(p.t1, p.t2), m = r.m, umax = r.d || 1, k0 = Math.min(w * 0.5 / m.Lx, h * 0.7 / m.Ly), scale = h * 0.06 / k0 / umax, vmx = Math.max(1, r.vm);
      FE_M127.draw(api, m, [w * 0.03, h * 0.12, w * 0.5, h * 0.7], { u: r.u, scale, val: (e) => (r.Ee[e] ? r.st[e].vm / vmx : null) });
      api.label(api.T(`冯·米塞斯应力，变形放大 ${scale.toFixed(0)} 倍`, `von Mises, deformation ×${scale.toFixed(0)}`), w * 0.03, h * 0.07, css("--muted"), 12);
      const x0 = w * 0.6, y0 = h * 0.14, cw = w * 0.36 / 6, ch = h * 0.6 / 6;
      api.label(api.T("设计空间（绿：合格）", "Design space (green: passes)"), x0, h * 0.05, css("--muted"), 12); api.label(api.T("格中数字：质量 / g", "numbers: mass / g"), x0, h * 0.09, css("--muted"), 11);
      TS_M127.forEach((a, i) => TS_M127.forEach((c, j) => { const X = x0 + i * cw, Y = y0 + (5 - j) * ch;
        if (SCAN_M127.done) { const q = br_M127(a, c), ok = q.d <= BR_M127.dmax; api.rect(X + 1, Y + 1, cw - 2, ch - 2, ok ? "rgba(46,160,67,0.35)" : "rgba(214,39,40,0.18)"); api.label(q.mass.toFixed(1), X + cw / 2, Y + ch / 2 + 4, css("--ink"), 10, "center"); }
        else api.rect(X + 1, Y + 1, cw - 2, ch - 2, null, css("--grid"));
        if (a === p.t1 && c === p.t2) api.rect(X, Y, cw, ch, null, css("--red")); }));
      TS_M127.forEach((a, i) => { api.label(String(a), x0 + i * cw + cw / 2, y0 + 6 * ch + 14, css("--muted"), 11, "center"); api.label(String(a), x0 - 6, y0 + (5 - i) * ch + ch / 2 + 4, css("--muted"), 11, "right"); });
      api.label("t1 / mm", x0 + 6 * cw, y0 + 6 * ch + 28, css("--muted"), 11, "right"); api.label("t2", x0 - 20, y0 - 6, css("--muted"), 11); }
    else { const o = api.plot(w * 0.1, h * 0.08, w * 0.82, h * 0.78, [], { xmin: 10, xmax: 40, ymin: 0.5, ymax: 3, xlabel: "D / mm", ylabel: "t / mm" }), ctx = api.ctx;
      for (let D = 10; D < 40; D += 0.5) for (let t = 0.5; t < 3; t += 0.05) if (!clOK_M127(D + 0.25, t + 0.025)) { ctx.fillStyle = "rgba(214,39,40,0.12)"; ctx.fillRect(o.X(D), o.Y(t + 0.05), o.X(D + 0.5) - o.X(D) + 0.5, o.Y(t) - o.Y(t + 0.05) + 0.5); }
      [0.1, 0.2, 0.3, 0.4, 0.6].forEach((M) => { let first = true; ctx.beginPath(); ctx.strokeStyle = css("--muted"); ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
        for (let D = 10; D <= 40; D += 0.25) { let lo = 0.01, hi = D / 2; for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (clMass_M127(D, mid) < M) lo = mid; else hi = mid; } if (lo > 3 || lo < 0.5) { first = true; continue; } const X = o.X(D), Y = o.Y(lo); if (first) { ctx.moveTo(X, Y); first = false; } else ctx.lineTo(X, Y); }
        ctx.stroke(); ctx.setLineDash([]); });
      api.circle(o.X(p.D), o.Y(p.tw), 6, clOK_M127(p.D, p.tw) ? css("--green") : css("--red"));
      api.label(api.T("红区：不满足约束；虚线：等质量线（0.1～0.6 kg）", "red: infeasible; dashed: equal mass (0.1–0.6 kg)"), w * 0.1, h * 0.95, css("--muted"), 11); }
  },
});
const SCAN_M127 = { done: false };
