// M12-1 静力分析（验证性，第 207 轮新写）。浏览器内平面应力有限元（矩形网格，Q4 或 QM6 非协调元），对标梁理论。
// 实验台：钢悬臂板 200 × 20 mm、厚 10 mm，E = 210 GPa、ν = 0.3，端部向下力 P（沿端面均布）。理论：δ = PL³/(3EI) + PL/(κGA)，κ = 5/6；σx = M·y/I。
// 机器人：夹爪手指（6061 铝，E = 69 GPa，长 80 mm、厚 8 mm），端部夹持力 40 N，要求端部挠度 ≤ 0.05 mm、最大冯·米塞斯应力 ≤ 100 MPa，求手指最小高度（0.5 mm 一档）。
// 生活：书架隔板（松木 E = 10 GPa，跨度 800 mm、厚 18 mm、深 250 mm，两端简支），书均匀压在上面，要求中点挠度 ≤ 2 mm，最多放多少 kg 书。
// ---- 浏览器内平面有限元核心（第 207 轮 M12 共用；矩形网格四边形单元，Q4 或 QM6 非协调元，带宽 Cholesky） ----
// 单位：mm、N、MPa、s、kg（密度用 t/mm³ 即 kg/mm³ ×1e-3，频率按 E 的 MPa 和 ρ 的 t/mm³ 自洽）。节点编号 n = i·(ny+1) + j，单元 e = i·ny + j。
const FE_M121 = (() => {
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
  function modes(m, Ee, rhoE, fixed, q) { q = q || 3; const p = Math.min(2 * q, q + 8), n = m.ndof, B = assemble(m, Ee); fix(B, null, fixed); const K = { n: B.n, hb: B.hb, a: Float64Array.from(B.a) }; chol(B);
    const M = new Float64Array(n), A = m.dx * m.dy * m.t;
    for (let e = 0; e < m.ne; e++) { const r = rhoE[e]; if (!r) continue; edofs(m, e).forEach((d) => { M[d] += r * A / 4; }); }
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
const B_M121 = { L: 200, h: 20, t: 10, E: 210000, nu: 0.3 }, MESH_M121 = [[10, 1], [20, 2], [40, 4], [80, 8]];
const I_M121 = B_M121.t * B_M121.h ** 3 / 12;
const dTh_M121 = (P) => P * B_M121.L ** 3 / (3 * B_M121.E * I_M121) + P * B_M121.L / (5 / 6 * B_M121.E / (2 * (1 + B_M121.nu)) * B_M121.t * B_M121.h);
function cant_M121(L, h, t, E, P, nx, ny, qm6) {
  const m = FE_M121.mesh(nx, ny, L, h, { t, E, nu: 0.3, qm6 }), F = new Float64Array(m.ndof), fx = [];
  for (let j = 0; j <= ny; j++) { F[2 * FE_M121.node(m, nx, j) + 1] = -P / ny * (j === 0 || j === ny ? 0.5 : 1); fx.push(2 * FE_M121.node(m, 0, j), 2 * FE_M121.node(m, 0, j) + 1); }
  const Ee = new Array(m.ne).fill(E), u = FE_M121.solve(m, Ee, F, fx), st = FE_M121.stress(m, Ee, u); let tip = 0; for (let j = 0; j <= ny; j++) tip += u[2 * FE_M121.node(m, nx, j) + 1];
  return { m, u, st, tip: -tip / (ny + 1), vm: Math.max(...st.map((x) => x.vm)) };
}
const FG_M121 = { L: 80, t: 8, E: 69000, P: 40, dmax: 0.05, smax: 100 };
const finger_M121 = (h) => cant_M121(FG_M121.L, h, FG_M121.t, FG_M121.E, FG_M121.P, 40, 4, true);
const HMIN_M121 = (() => { for (let h = 4; h <= 30; h += 0.5) { const r = finger_M121(h); if (r.tip <= FG_M121.dmax && r.vm <= FG_M121.smax) return h; } return 30; })();
const SH_M121 = { L: 800, h: 18, t: 250, E: 10000, dmax: 2 };
function shelf_M121(kg) {
  const nx = 80, ny = 4, m = FE_M121.mesh(nx, ny, SH_M121.L, SH_M121.h, { t: SH_M121.t, E: SH_M121.E, nu: 0.3, qm6: true }), F = new Float64Array(m.ndof), W = kg * 9.81;
  for (let i = 0; i <= nx; i++) F[2 * FE_M121.node(m, i, ny) + 1] = -W / nx * (i === 0 || i === nx ? 0.5 : 1);
  const fx = [0, 1, 2 * FE_M121.node(m, nx, 0) + 1], Ee = new Array(m.ne).fill(SH_M121.E), u = FE_M121.solve(m, Ee, F, fx);
  return { m, u, st: FE_M121.stress(m, Ee, u), mid: -u[2 * FE_M121.node(m, nx / 2, 0) + 1] };
}
const KG_M121 = 30 * SH_M121.dmax / shelf_M121(30).mid;

function solve_M121(api, s) {
    const p = api.p, sc = api.scene, key = sc + JSON.stringify(p); if (s.key === key) return s.r; s.key = key;
    if (sc === "bench") { const [nx, ny] = MESH_M121[p.mesh], r = cant_M121(B_M121.L, B_M121.h, B_M121.t, B_M121.E, p.P, nx, ny, p.el === 1), ix = Math.min(nx - 1, Math.floor(p.x / r.m.dx)), e = ix * ny + ny - 1;
      r.probe = { e, xc: (ix + 0.5) * r.m.dx, yc: (ny - 0.5) * r.m.dy - B_M121.h / 2 }; r.probe.th = p.P * (B_M121.L - r.probe.xc) * r.probe.yc / I_M121; r.probe.fe = r.st[e].sx; s.r = r; }
    if (sc === "robot") s.r = finger_M121(p.h);
    if (sc === "life") s.r = shelf_M121(p.kg);
    return s.r;
}
const STH_M121 = (() => { const r = cant_M121(B_M121.L, B_M121.h, B_M121.t, B_M121.E, 500, 40, 4, true), xc = (Math.floor(100 / r.m.dx) + 0.5) * r.m.dx, yc = 3.5 * r.m.dy - B_M121.h / 2; return 500 * (B_M121.L - xc) * yc / I_M121; })();

WQ.lab({
  title: ["M12-1 静力分析", "M12-1 Static analysis"],
  goal: ["用平面应力有限元算悬臂板的挠度和应力，和梁理论逐项对照；用有限元给机器人夹爪手指定截面高度；算书架隔板能放多少书。",
         "Compute a cantilever plate's deflection and stress with plane-stress finite elements and check them against beam theory; size a robot gripper finger by FE; find how many books a shelf can hold."],
  scenes: [
    { id: "bench", name: ["悬臂板对标", "Cantilever benchmark"], hide: ["h", "kg"],
      problem: { title: ["实验台：有限元算得对不对，先拿有解析解的题考它", "Test rig: before trusting FE, test it on a problem with a known answer"],
                 text: ["钢悬臂板 200 × 20 mm、厚 10 mm，左端固定，右端面向下均布力 P。先用梁理论手算端部挠度（含剪切变形）和某截面外层的弯曲应力，再用有限元算，看差多少。", "A steel cantilever plate 200 × 20 mm, 10 mm thick, clamped at the left, with a downward force P spread over the right end. Work out the tip deflection (with shear) and the bending stress at an outer point by beam theory, then by FE, and compare."] } },
    { id: "robot", robot: true, name: ["夹爪手指", "Gripper finger"], hide: ["mesh", "el", "P", "x", "dth", "sth", "kg"],
      problem: { title: ["机器人问题：夹爪夹不准，手指一夹就弯", "Robot problem: the gripper finger bends when it grips"],
                 text: ["夹爪手指用 6061 铝，长 80 mm、厚 8 mm，端部夹持力 40 N。要求端部挠度 ≤ 0.05 mm、最大应力 ≤ 100 MPa。高度越小越轻，最小取多少（0.5 mm 一档）？", "The 6061 aluminium finger is 80 mm long and 8 mm thick, with 40 N at the tip. Tip deflection must be ≤ 0.05 mm and peak stress ≤ 100 MPa. Lower is lighter: what is the least height (0.5 mm steps)?"] } },
    { id: "life", name: ["书架隔板", "Bookshelf board"], hide: ["mesh", "el", "P", "x", "dth", "sth", "h"],
      problem: { title: ["生活中的例子：书架隔板压弯了", "Everyday example: the shelf sags"],
                 text: ["松木隔板跨度 800 mm、厚 18 mm、深 250 mm，两端搁在侧板上。书均匀压在上面，要求中点挠度不超过 2 mm，最多能放多少 kg 书？", "A pine board spans 800 mm, 18 mm thick and 250 mm deep, resting on the side panels. With books spread evenly, midspan sag must not exceed 2 mm. How many kg of books at most?"] } },
  ],
  params: [
    { id: "mesh", name: ["网格：0 10×1 / 1 20×2 / 2 40×4 / 3 80×8", "Mesh: 0 10×1 / 1 20×2 / 2 40×4 / 3 80×8"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "el", name: ["单元：0 Q4 / 1 QM6 非协调元", "Element: 0 Q4 / 1 QM6 incompatible"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "P", name: ["端部力", "Tip force"], min: 100, max: 1000, step: 50, value: 500, unit: "N", digits: 0 },
    { id: "x", name: ["应力探针截面位置", "Stress probe section"], min: 10, max: 190, step: 5, value: 100, unit: "mm", digits: 0 },
    { id: "dth", name: ["你算出的理论挠度", "Your theoretical deflection"], min: 0, max: 3, step: 0.001, value: 0, unit: "mm", digits: 3 },
    { id: "sth", name: ["你算出的探针处理论应力", "Your theoretical stress at the probe"], min: -300, max: 300, step: 0.1, value: 0, unit: "MPa", digits: 1 },
    { id: "h", name: ["手指高度", "Finger height"], min: 4, max: 30, step: 0.5, value: 6, unit: "mm", digits: 1 },
    { id: "kg", name: ["书的质量", "Mass of books"], min: 0, max: 120, step: 0.5, value: 30, unit: "kg", digits: 1 },
  ],
  buttons: [{ id: "dsub", name: ["提交挠度", "Submit deflection"], primary: true }, { id: "ssub", name: ["提交应力", "Submit stress"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "defl", text: ["实验台：按梁理论（弯曲 + 剪切，κ = 5/6）手算端部挠度，提交（差 1% 以内）；再看 40×4 QM6 有限元算的差多少。", "Rig: work out the tip deflection by beam theory (bending + shear, κ = 5/6) and submit (within 1%); then see how far the 40×4 QM6 FE result is."],
      demo: { scene: "bench", set: { mesh: 2, el: 1, P: 500, dth: +dTh_M121(500).toFixed(3) }, press: ["dsub"], wait: 1 } },
    { id: "str", text: ["实验台：读出探针单元的中心位置（x、y），按 σ = M·y/I 算该点的理论应力，提交（差 1% 以内），和有限元值比较。", "Rig: read the probe element's centre (x, y), compute the theoretical stress there by σ = M·y/I, submit (within 1%) and compare with FE."],
      demo: { scene: "bench", set: { mesh: 2, el: 1, P: 500, x: 100, sth: +STH_M121.toFixed(1) }, press: ["ssub"], wait: 1 } },
    { id: "fin", robot: true, text: ["夹爪手指：用有限元找出同时满足挠度和应力要求的最小高度，提交。", "Gripper finger: use FE to find the least height meeting both the deflection and stress limits, and submit."],
      demo: { scene: "robot", set: { h: HMIN_M121 }, press: ["sub"], wait: 1 } },
    { id: "shelf", text: ["书架：求中点挠度 2 mm 时书的质量，提交（不超过它，且少不超过 3%）。", "Shelf: find the mass of books giving 2 mm midspan sag and submit (not above it, at most 3% below)."],
      demo: { scene: "life", set: { kg: Math.floor(KG_M121 * 2) / 2 }, press: ["sub"], wait: 1 } },
  ],
  think: ["有限元比理论挠度稍小，为什么（固定端的约束方式、单元偏“硬”）？靠近固定端的应力为什么和 M·y/I 对不上？换成粗网格 Q4，结果离谱在哪里？", "Why is the FE deflection slightly below theory (the clamped end, elements being too stiff)? Why does the stress near the clamp disagree with M·y/I? With a coarse Q4 mesh, what goes badly wrong?"],

  reset(api, s) { s.msg = s.msg || ""; s.key = ""; },
  change(api, s) { s.msg = ""; },

  action(id, api, s) {
    const p = api.p, sc = api.scene, r = solve_M121(api, s);
    if (id === "dsub" && sc === "bench") { const th = dTh_M121(p.P); if (Math.abs(p.dth - th) <= 0.01 * th) { api.done("defl"); s.msg = api.T(`对了：理论 ${th.toFixed(4)} mm，有限元 ${r.tip.toFixed(4)} mm，差 ${((r.tip / th - 1) * 100).toFixed(2)}%。`, `Correct: theory ${th.toFixed(4)} mm, FE ${r.tip.toFixed(4)} mm, off by ${((r.tip / th - 1) * 100).toFixed(2)}%.`); } else s.msg = api.T("不对：δ = PL³/(3EI) + PL/(κGA)，G = E/(2(1+ν))。", "Not right: δ = PL³/(3EI) + PL/(κGA), G = E/(2(1+ν))."); }
    if (id === "ssub" && sc === "bench") { const th = r.probe.th; if (Math.abs(p.sth - th) <= 0.01 * Math.abs(th)) { api.done("str"); s.msg = api.T(`对了：理论 ${th.toFixed(1)} MPa，有限元 ${r.probe.fe.toFixed(1)} MPa。`, `Correct: theory ${th.toFixed(1)} MPa, FE ${r.probe.fe.toFixed(1)} MPa.`); } else s.msg = api.T("不对：M = P(L − x)，y 从中性轴量起，用单元中心坐标。", "Not right: M = P(L − x), y from the neutral axis, at the element centre."); }
    if (id === "sub" && sc === "robot") { if (p.h === HMIN_M121) { api.done("fin"); s.msg = api.T(`对了：${p.h} mm，挠度 ${r.tip.toFixed(4)} mm，应力 ${r.vm.toFixed(1)} MPa。`, `Correct: ${p.h} mm, deflection ${r.tip.toFixed(4)} mm, stress ${r.vm.toFixed(1)} MPa.`); } else s.msg = (r.tip > FG_M121.dmax || r.vm > FG_M121.smax) ? api.T("不满足要求。", "Does not meet the limits.") : api.T("满足，但还能再矮一点。", "It passes, but could be lower."); }
    if (id === "sub" && sc === "life") { if (p.kg <= KG_M121 && p.kg >= KG_M121 * 0.97) { api.done("shelf"); s.msg = api.T(`对了：最多约 ${KG_M121.toFixed(1)} kg。`, `Correct: about ${KG_M121.toFixed(1)} kg at most.`); } else s.msg = p.kg > KG_M121 ? api.T("挠度超过 2 mm。", "Sag exceeds 2 mm.") : api.T("还能再放一些。", "It can hold more."); }
  },
  results(api, s) { const p = api.p, r = solve_M121(api, s), o = { P: String(p.P), dth: dTh_M121(p.P).toFixed(4), h: String(p.h), kg: p.kg.toFixed(1) };
    if (api.scene === "bench") Object.assign(o, { mesh: MESH_M121[p.mesh].join("×"), el: p.el ? "QM6" : "Q4", dfe: r.tip.toFixed(4), err: ((r.tip / dTh_M121(p.P) - 1) * 100).toFixed(2), xc: r.probe.xc.toFixed(1), yc: r.probe.yc.toFixed(2), sth: r.probe.th.toFixed(1), sfe: r.probe.fe.toFixed(1) });
    if (api.scene === "robot") Object.assign(o, { ftip: r.tip.toFixed(4), fvm: r.vm.toFixed(1) });
    if (api.scene === "life") o.mid = r.mid.toFixed(3);
    return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, r = solve_M121(api, s), rows = [];
    if (sc === "bench") rows.push([["端部挠度（有限元）", "Tip deflection (FE)"], `${f(r.tip, 4)} mm`], [["探针单元中心", "Probe element centre"], `x = ${f(r.probe.xc, 1)}, y = ${f(r.probe.yc, 2)} mm`], [["探针处 σx（有限元）", "σx at probe (FE)"], `${f(r.probe.fe, 1)} MPa`], [["自由度", "DOF"], String(r.m.ndof)]);
    if (sc === "robot") rows.push([["端部挠度 / 限值", "Tip deflection / limit"], `${f(r.tip, 4)} / ${FG_M121.dmax} mm`], [["最大冯·米塞斯应力 / 限值", "Peak von Mises / limit"], `${f(r.vm, 1)} / ${FG_M121.smax} MPa`]);
    if (sc === "life") rows.push([["中点挠度 / 限值", "Midspan sag / limit"], `${f(r.mid, 3)} / ${SH_M121.dmax} mm`]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, r = solve_M121(api, s), m = r.m;
    const umax = Math.max(...Array.from(r.u, Math.abs)) || 1, k0 = Math.min(w * 0.86 / m.Lx, h * 0.5 / m.Ly), scale = Math.min(h * 0.18, 60) / k0 / umax;
    const vmx = Math.max(...r.st.map((x) => x.vm)) || 1;
    api.label(api.T(`冯·米塞斯应力（变形放大 ${scale.toFixed(0)} 倍）`, `von Mises stress (deformation ×${scale.toFixed(0)})`), w * 0.07, h * 0.08, css("--muted"), 12);
    FE_M121.draw(api, m, [w * 0.07, h * 0.12, w * 0.86, h * 0.62], { u: r.u, scale, edge: m.ne <= 400 ? "rgba(0,0,0,0.25)" : null });
    const g = FE_M121.draw(api, m, [w * 0.07, h * 0.12, w * 0.86, h * 0.62], { u: r.u, scale, val: (e) => r.st[e].vm / vmx, edge: m.ne <= 400 ? "rgba(255,255,255,0.35)" : null });
    FE_M121.bar(api, w * 0.55, h * 0.84, w * 0.36, 10, "0", vmx.toFixed(api.scene === "life" ? 2 : 1), "MPa");
    if (api.scene === "bench" && r.probe) { const x = g.X0 + r.probe.xc * g.k, y = g.Y0 - (r.probe.yc + B_M121.h / 2) * g.k; api.circle(x, y - 14, 4, css("--red")); api.line(x, y - 10, x, y - 2, css("--red"), 1.5); }
  },
});
