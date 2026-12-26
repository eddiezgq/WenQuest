// M12-4 疲劳寿命（综合性，第 207 轮新写；第二部分取自《机械设计》11.6）。有限元给应力，S–N 曲线给寿命。
// S–N（与《机械设计》第 11 章、实验 11.6 同一套）：S_D = σ₋₁·β·ε；σa > S_D 时 N = N_D·(S_D/σa)^k，否则无限寿命。45 钢调质 σ₋₁ = 275 MPa、R_m = 640 MPa、N_D = 10⁷、k = 9；精车 β = 0.85，尺寸 ε = 0.85。
// 平均应力用古德曼修正：σa,eq = σa/(1 − σm/R_m)。
// 实验台：四点弯曲疲劳试验，钢板 200 × 20 × 10 mm，两端简支，x = 60、140 mm 处各加 P，对称循环（R = −1）。中段纯弯，上表面应力由最外两层单元外推：σ表 = 1.5σ₁ − 0.5σ₂。
// 机器人：取放机器人的钢连杆（45 钢，长 250 mm、高 15 mm、厚 8 mm，悬臂），末端每次抓取负载（脉动循环 R = 0），动载系数 2；危险截面在离根部 25 mm 的过渡圆角，Kt = 1.6。
// ---- 浏览器内平面有限元核心（第 207 轮 M12 共用；矩形网格四边形单元，Q4 或 QM6 非协调元，带宽 Cholesky） ----
// 单位：mm、N、MPa、s、kg（密度用 t/mm³ 即 kg/mm³ ×1e-3，频率按 E 的 MPa 和 ρ 的 t/mm³ 自洽）。节点编号 n = i·(ny+1) + j，单元 e = i·ny + j。
const FE_M124 = (() => {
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
const MAT_M124 = { s1: 275, Rm: 640, ND: 1e7, k: 9, beta: 0.85, eps: 0.85 };
const SD_M124 = MAT_M124.s1 * MAT_M124.beta * MAT_M124.eps;
const life_M124 = (sa) => (sa <= SD_M124 ? Infinity : MAT_M124.ND * (SD_M124 / sa) ** MAT_M124.k);
const SP_M124 = { L: 200, h: 20, t: 10, a: 60 };
const FPC_M124 = {}, LKC_M124 = {};
const fourpt_M124 = (P) => FPC_M124[P] || (FPC_M124[P] = fourpt0_M124(P));
const link_M124 = (kg) => LKC_M124[kg] || (LKC_M124[kg] = link0_M124(kg));
function fourpt0_M124(P) {
  const nx = 40, ny = 4, m = FE_M124.mesh(nx, ny, SP_M124.L, SP_M124.h, { t: SP_M124.t, E: 210000, nu: 0.3, qm6: true }), F = new Float64Array(m.ndof);
  F[2 * FE_M124.node(m, 12, ny) + 1] = -P; F[2 * FE_M124.node(m, 28, ny) + 1] = -P;
  const fx = [0, 1, 2 * FE_M124.node(m, nx, 0) + 1], Ee = new Array(m.ne).fill(210000), u = FE_M124.solve(m, Ee, F, fx), st = FE_M124.stress(m, Ee, u);
  const c = 20 * ny, s1 = st[c + ny - 1].sx, s2 = st[c + ny - 2].sx;
  return { m, u, st, surf: Math.abs(1.5 * s1 - 0.5 * s2) };
}
const P0_M124 = 3000;
const SA0_M124 = fourpt_M124(P0_M124).surf, N0_M124 = life_M124(SA0_M124);
const PINF_M124 = P0_M124 * SD_M124 / SA0_M124;   // 线弹性：应力与 P 成正比
const LK_M124 = { L: 250, h: 15, t: 8, x: 25, Kt: 1.6, dyn: 2 };
function link0_M124(kg) {
  const nx = 25, ny = 4, m = FE_M124.mesh(nx, ny, LK_M124.L, LK_M124.h, { t: LK_M124.t, E: 210000, nu: 0.3, qm6: true }), F = new Float64Array(m.ndof), fx = [], W = kg * 9.81;
  for (let j = 0; j <= ny; j++) { F[2 * FE_M124.node(m, nx, j) + 1] = -W / ny * (j === 0 || j === ny ? 0.5 : 1); fx.push(2 * FE_M124.node(m, 0, j), 2 * FE_M124.node(m, 0, j) + 1); }
  const Ee = new Array(m.ne).fill(210000), u = FE_M124.solve(m, Ee, F, fx), st = FE_M124.stress(m, Ee, u), c = 2 * ny;   // 第 3 列单元中心 x = 25
  const nom = Math.abs(1.5 * st[c + ny - 1].sx - 0.5 * st[c + ny - 2].sx);
  return { m, u, st, nom, peak: nom * LK_M124.Kt * LK_M124.dyn };
}
const PER_KG_M124 = link_M124(1).peak;
const SMAX_M124 = 2 / (1 / SD_M124 + 1 / MAT_M124.Rm);   // R = 0：σa = σm = σmax/2，古德曼 σa/(1 − σm/Rm) = S_D
const KG_M124 = SMAX_M124 / PER_KG_M124;

WQ.lab({
  title: ["M12-4 疲劳寿命 第一部分 有限元应力 + S–N 曲线", "M12-4 Fatigue life, part 1: FE stress + S–N curve"],
  goal: ["用有限元算四点弯曲试样的表面应力幅，按 S–N 曲线估寿命、求无限寿命的载荷；给取放机器人的钢连杆定最大负载（脉动循环，古德曼修正）。",
         "Compute the surface stress amplitude of a four-point-bend specimen by FE, estimate its life from the S–N curve and find the load for infinite life; set the largest payload for a pick-and-place robot's steel link (pulsating cycle, Goodman)."],
  scenes: [
    { id: "bench", name: ["四点弯曲疲劳试样", "Four-point-bend specimen"], hide: ["kg"],
      problem: { title: ["实验台：试样能转多少万次", "Test rig: how many cycles will the specimen last?"],
                 text: ["45 钢调质试样 200 × 20 × 10 mm，两端简支，x = 60、140 mm 处加 ±P 对称循环。中段是纯弯，用有限元求上表面应力幅，按 S–N 曲线估寿命。", "A quenched-and-tempered 1045 specimen 200 × 20 × 10 mm, simply supported, with ±P fully reversed at x = 60 and 140 mm. The middle is in pure bending: find the surface stress amplitude by FE and estimate life from the S–N curve."] } },
    { id: "robot", robot: true, name: ["取放机器人连杆", "Pick-and-place link"], hide: ["P", "Nin", "Pin"],
      problem: { title: ["机器人问题：连杆用了半年在圆角处裂了", "Robot problem: the link cracked at the fillet after six months"],
                 text: ["取放机器人的 45 钢连杆长 250 mm、高 15 mm、厚 8 mm，末端每次抓起负载又放下（应力 0 → 最大，脉动循环），启停加速度使动载系数为 2。危险截面在离根部 25 mm 的过渡圆角，Kt = 1.6。要无限寿命，负载最大多少 kg？", "The 1045 link of a pick-and-place robot is 250 mm long, 15 mm high, 8 mm thick; each pick loads it from zero to maximum (pulsating), with a dynamic factor of 2 from acceleration. The critical section is the fillet 25 mm from the root, Kt = 1.6. For infinite life, what is the largest payload in kg?"] } },
  ],
  params: [
    { id: "P", name: ["每点载荷幅 P", "Load amplitude P per point"], min: 1000, max: 4000, step: 10, value: P0_M124, unit: "N", digits: 0 },
    { id: "Nin", name: ["你算出的寿命（万次）", "Your life (×10⁴ cycles)"], min: 0, max: 2000, step: 0.1, value: 0, unit: "×10⁴", digits: 1 },
    { id: "Pin", name: ["你算出的无限寿命最大载荷", "Your largest load for infinite life"], min: 1000, max: 4000, step: 1, value: 1000, unit: "N", digits: 0 },
    { id: "kg", name: ["负载", "Payload"], min: 1, max: 40, step: 0.1, value: 5, unit: "kg", digits: 1 },
  ],
  buttons: [{ id: "nsub", name: ["提交寿命", "Submit life"], primary: true }, { id: "psub", name: ["提交载荷", "Submit load"] }, { id: "sub", name: ["提交负载", "Submit payload"] }],
  tasks: [
    { id: "life", text: ["实验台：P = 3000 N 时，读有限元表面应力幅，算 S_D 和寿命，提交（差 5% 以内）。", "Rig: at P = 3000 N read the FE surface stress amplitude, compute S_D and the life, and submit (within 5%)."],
      demo: { scene: "bench", set: { P: P0_M124, Nin: +(N0_M124 / 1e4).toFixed(1) }, press: ["nsub"], wait: 1 } },
    { id: "inf", text: ["实验台：求无限寿命（σa = S_D）的最大载荷 P，提交（不超过它，且小不超过 2%）；在网页上把 P 调到这个值验证。", "Rig: find the largest P for infinite life (σa = S_D) and submit (not above it, at most 2% below); set P to it on the page to check."],
      demo: { scene: "bench", set: { P: Math.floor(PINF_M124), Pin: Math.floor(PINF_M124) }, press: ["psub"], wait: 1 } },
    { id: "kg", robot: true, text: ["取放连杆：有限元求圆角截面名义应力，乘 Kt 和动载系数，按古德曼求无限寿命的最大负载，提交（不超过它，且小不超过 3%）。", "Pick-and-place link: get the nominal stress at the fillet by FE, multiply by Kt and the dynamic factor, find the largest payload for infinite life by Goodman, and submit (not above it, at most 3% below)."],
      demo: { scene: "robot", set: { kg: Math.floor(KG_M124 * 10) / 10 }, press: ["sub"], wait: 1 } },
  ],
  think: ["试样寿命对应力非常敏感（k = 9）：应力高 10%，寿命大约变成几分之一？表面从磨削改成锻造黑皮，S_D 会怎样？机器人连杆最省事的改法是什么？", "Life is very sensitive to stress (k = 9): 10% more stress cuts life by roughly what factor? What happens to S_D if the surface goes from ground to as-forged? What is the easiest fix for the robot link?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "nsub" && sc === "bench") { if (p.P !== P0_M124) { s.msg = api.T("先把 P 调回 3000 N。", "Set P back to 3000 N first."); return; } if (Math.abs(p.Nin * 1e4 / N0_M124 - 1) <= 0.05) { api.done("life"); s.msg = api.T(`对了：σa = ${SA0_M124.toFixed(1)} MPa，S_D = ${SD_M124.toFixed(1)} MPa，N = ${(N0_M124 / 1e4).toFixed(1)} 万次。`, `Correct: σa = ${SA0_M124.toFixed(1)} MPa, S_D = ${SD_M124.toFixed(1)} MPa, N = ${N0_M124.toExponential(3)}.`); } else s.msg = api.T("不对：N = N_D·(S_D/σa)^k。", "Not right: N = N_D·(S_D/σa)^k."); }
    if (id === "psub" && sc === "bench") { if (p.Pin <= PINF_M124 && p.Pin >= PINF_M124 * 0.98) { api.done("inf"); s.msg = api.T(`对了：P ≤ ${PINF_M124.toFixed(0)} N。`, `Correct: P ≤ ${PINF_M124.toFixed(0)} N.`); } else s.msg = p.Pin > PINF_M124 ? api.T("超过了，应力幅大于 S_D。", "Too high: the amplitude exceeds S_D.") : api.T("偏保守了。", "Too conservative."); }
    if (id === "sub" && sc === "robot") { if (p.kg <= KG_M124 && p.kg >= KG_M124 * 0.97) { api.done("kg"); s.msg = api.T(`对了：σmax ≤ ${SMAX_M124.toFixed(1)} MPa，负载 ≤ ${KG_M124.toFixed(2)} kg。`, `Correct: σmax ≤ ${SMAX_M124.toFixed(1)} MPa, payload ≤ ${KG_M124.toFixed(2)} kg.`); } else s.msg = p.kg > KG_M124 ? api.T("会疲劳断。", "It will fail in fatigue.") : api.T("还能再重一点。", "It can take more."); }
  },
  results(api) { const p = api.p, b = fourpt_M124(p.P), l = link_M124(p.kg), N = life_M124(b.surf);
    return { P: String(p.P), sa: b.surf.toFixed(1), SD: SD_M124.toFixed(1), N: isFinite(N) ? N.toExponential(3) : "∞", Pinf: PINF_M124.toFixed(0), kg: p.kg.toFixed(1), nom: l.nom.toFixed(1), pk: l.peak.toFixed(1), smax: SMAX_M124.toFixed(1), kgmax: KG_M124.toFixed(2) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const b = fourpt_M124(p.P), N = life_M124(b.surf); rows.push([["上表面应力幅（有限元外推）", "Surface stress amplitude (FE)"], `${f(b.surf, 1)} MPa`], [["S–N 参数", "S–N data"], `σ₋₁ 275, β 0.85, ε 0.85, N_D 1e7, k 9`], [["寿命", "Life"], isFinite(N) ? `${f(N / 1e4, 1)} ×10⁴` : api.T("无限", "infinite")]); }
    if (sc === "robot") { const l = link_M124(p.kg), sm = l.peak; rows.push([["圆角截面名义应力（有限元）", "Nominal stress at fillet (FE)"], `${f(l.nom, 1)} MPa`], [["最大局部应力（×Kt×动载）", "Peak local stress (×Kt×dyn)"], `${f(sm, 1)} MPa`], [["古德曼当量应力幅 / S_D", "Goodman equivalent / S_D"], `${f(sm / 2 / (1 - sm / 2 / MAT_M124.Rm), 1)} / ${f(SD_M124, 1)} MPa`]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, r = sc === "bench" ? fourpt_M124(p.P) : link_M124(p.kg), m = r.m;
    const umax = Math.max(...Array.from(r.u, Math.abs)) || 1, k0 = Math.min(w * 0.86 / m.Lx, h * 0.3 / m.Ly), scale = Math.min(40, h * 0.08) / k0 / umax, vmx = Math.max(...r.st.map((x) => x.vm));
    FE_M124.draw(api, m, [w * 0.07, h * 0.06, w * 0.86, h * 0.3], { u: r.u, scale, val: (e) => r.st[e].vm / vmx });
    const sa = sc === "bench" ? r.surf : r.peak / 2 / (1 - r.peak / 2 / MAT_M124.Rm), pts = [];
    for (let lg = 4; lg <= 8.5; lg += 0.05) { const N = 10 ** lg, S = N >= MAT_M124.ND ? SD_M124 : SD_M124 * (MAT_M124.ND / N) ** (1 / MAT_M124.k); pts.push([lg, S]); }
    const o = api.plot(w * 0.12, h * 0.5, w * 0.8, h * 0.38, [{ pts, color: css("--blue") }], { xmin: 4, xmax: 8.5, ymin: 150, ymax: 450, xlabel: "lg N", ylabel: api.T("应力幅 / MPa", "amplitude / MPa") });
    const N = life_M124(sa), x = isFinite(N) ? Math.max(4, Math.min(8.5, Math.log10(N))) : 8.3;
    api.line(o.X(4), o.Y(Math.min(450, sa)), o.X(8.5), o.Y(Math.min(450, sa)), css("--red"), 1); api.circle(o.X(x), o.Y(Math.min(450, Math.max(150, sa))), 5, css("--red"));
    api.label(isFinite(N) ? `N = ${N.toExponential(2)}` : api.T("无限寿命", "infinite life"), o.X(x) + 8, o.Y(Math.min(450, sa)) - 6, css("--red"), 12);
  },
});
