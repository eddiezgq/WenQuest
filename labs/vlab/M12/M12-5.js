// M12-5 热与热应力（综合性，第 207 轮新写）。先解稳态导热（标量四边形单元），再把温度变成热应变 ε₀ = α(T − T₀) 算热应力（平面应力）。
// 实验台：钢板 100 × 50 mm、厚 10 mm（k = 50 W/(m·K)，E = 210 GPa，ν = 0.3，α = 12×10⁻⁶ /K）。
//   ① 左边 100 °C、右边 20 °C、上下绝热：一维导热 Q = kA·ΔT/L；② 四周全约束、均匀升温 ΔT：σx = σy = −EαΔT/(1 − ν)；③ 只防刚体运动的自由板、线性温度场：热应变协调，没有热应力。
// 机器人：直线模组的铝合金导轨梁（6061，E = 69 GPa，α = 23×10⁻⁶ /K，长 1000 mm、截面 40 × 20 mm）装在钢底座上。两端都固定时升温产生 σ = −EαΔT；
//   一端改腰形孔滑动，装配 20 °C、工作 10～40 °C，腰形孔的总行程至少 αL·(40 − 10)。
// 生活：无缝以外的普通钢轨 25 m 一根（α = 11.8×10⁻⁶ /K），铺轨 15 °C，夏天轨温最高 60 °C，接头留缝至少 αLΔT。
// ---- 浏览器内平面有限元核心（第 207 轮 M12 共用；矩形网格四边形单元，Q4 或 QM6 非协调元，带宽 Cholesky） ----
// 单位：mm、N、MPa、s、kg（密度用 t/mm³ 即 kg/mm³ ×1e-3，频率按 E 的 MPa 和 ρ 的 t/mm³ 自洽）。节点编号 n = i·(ny+1) + j，单元 e = i·ny + j。
const FE_M125 = (() => {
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
const PL_M125 = { L: 100, H: 50, t: 10, k: 0.05, E: 210000, nu: 0.3, alpha: 1.2e-5, Th: 100, Tc: 20 };
const QTH_M125 = PL_M125.k * PL_M125.H * PL_M125.t * (PL_M125.Th - PL_M125.Tc) / PL_M125.L;
const SCON_M125 = (dT) => -PL_M125.E * PL_M125.alpha * dT / (1 - PL_M125.nu);
function thermo_M125(m, Tn, T0, fixed, alpha, E) {
  const fe = FE_M125.thermalFe(m), F = new Float64Array(m.ndof), eps0 = [], Ee = new Array(m.ne).fill(E);
  for (let e = 0; e < m.ne; e++) { const i = Math.floor(e / m.ny), j = e % m.ny, nd = [FE_M125.node(m, i, j), FE_M125.node(m, i + 1, j), FE_M125.node(m, i + 1, j + 1), FE_M125.node(m, i, j + 1)];
    const Te = nd.reduce((s, n) => s + Tn[n], 0) / 4, e0 = alpha * (Te - T0); eps0.push(e0); FE_M125.edofs(m, e).forEach((d, q) => { F[d] += fe[q] * E * e0; }); }
  const u = FE_M125.solve(m, Ee, F, fixed); return { u, st: FE_M125.stress(m, Ee, u, eps0) };
}
function bench_M125(cs, dT) {
  const nx = 20, ny = 10, m = FE_M125.mesh(nx, ny, PL_M125.L, PL_M125.H, { t: PL_M125.t, E: PL_M125.E, nu: PL_M125.nu, qm6: true }), r = { m, cs };
  if (cs === 0 || cs === 2) {
    const fixT = []; for (let j = 0; j <= ny; j++) { fixT.push([FE_M125.node(m, 0, j), PL_M125.Th], [FE_M125.node(m, nx, j), PL_M125.Tc]); }
    r.T = FE_M125.heat(m, new Array(m.ne).fill(PL_M125.k), fixT);
    let Q = 0; for (let j = 0; j < ny; j++) { const e = (nx / 2) * ny + j, i = nx / 2; const g = (r.T[FE_M125.node(m, i + 1, j)] + r.T[FE_M125.node(m, i + 1, j + 1)] - r.T[FE_M125.node(m, i, j)] - r.T[FE_M125.node(m, i, j + 1)]) / 2 / m.dx; Q += -PL_M125.k * g * m.dy * m.t; void e; }
    r.Q = Q;
  } else { r.T = new Array(m.nn).fill(20 + dT); }
  if (cs >= 1) {
    const fx = []; if (cs === 1) { for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) if (i === 0 || i === nx || j === 0 || j === ny) { const n = FE_M125.node(m, i, j); fx.push(2 * n, 2 * n + 1); } }
    else fx.push(0, 1, 2 * FE_M125.node(m, nx, 0) + 1);
    Object.assign(r, thermo_M125(m, r.T, 20, fx, PL_M125.alpha, PL_M125.E));
    const c = (nx / 2) * ny + ny / 2; r.sc = r.st[c]; r.vmax = Math.max(...r.st.map((x) => x.vm));
  }
  return r;
}
const BC_M125 = {};
const bc_M125 = (cs, dT) => BC_M125[cs + "_" + dT] || (BC_M125[cs + "_" + dT] = bench_M125(cs, dT));
const RL_M125 = { L: 1000, h: 40, t: 20, E: 69000, alpha: 2.3e-5 };
function rail_M125(end, dT) {
  const nx = 50, ny = 2, m = FE_M125.mesh(nx, ny, RL_M125.L, RL_M125.h, { t: RL_M125.t, E: RL_M125.E, nu: 0.33, qm6: true }), fx = [];
  for (let j = 0; j <= ny; j++) { const a = FE_M125.node(m, 0, j), b = FE_M125.node(m, nx, j); fx.push(2 * a); if (end === 0) fx.push(2 * b); }
  fx.push(1);   // 防竖向刚体移动
  const r = thermo_M125(m, new Array(m.nn).fill(20 + dT), 20, fx, RL_M125.alpha, RL_M125.E); r.m = m;
  r.sx = r.st[(nx / 2) * ny].sx; r.tip = r.u[2 * FE_M125.node(m, nx, 1)]; return r;
}
const TRAVEL_M125 = RL_M125.alpha * RL_M125.L * 30;
const GAP_M125 = 11.8e-6 * 25000 * 45;

WQ.lab({
  title: ["M12-5 热与热应力", "M12-5 Heat and thermal stress"],
  goal: ["用有限元解钢板的稳态导热，对标一维公式；把温度场变成热应变算热应力，验证全约束板的 −EαΔT/(1 − ν)，发现线性温度场的自由板没有热应力；给机器人直线模组的铝导轨定腰形孔行程；算钢轨接头的缝。",
         "Solve steady conduction in a steel plate by FE and check it against the 1-D formula; turn the temperature field into thermal strain to get thermal stress, verify −EαΔT/(1 − ν) for a fully restrained plate, and find that a free plate under a linear temperature field has no thermal stress; size the slot travel for a robot linear module's aluminium rail; find the gap at a rail joint."],
  scenes: [
    { id: "bench", name: ["钢板导热与热应力", "Steel plate: heat and thermal stress"], hide: ["end", "trv", "gap"],
      problem: { title: ["实验台：同样是热，为什么有的会产生应力、有的不会", "Test rig: why does heat cause stress in some cases and not others?"],
                 text: ["钢板 100 × 50 × 10 mm。① 左 100 °C、右 20 °C、上下绝热，求热流；② 四周卡死、整体升温 ΔT，求热应力；③ 还是 ① 的温度场，但板只防刚体运动、可以自由伸长，有没有热应力？", "A steel plate 100 × 50 × 10 mm. ① Left 100 °C, right 20 °C, upper and lower edges insulated: find the heat flow. ② All edges held, uniform rise ΔT: find the thermal stress. ③ The field of ①, but the plate is free to expand (only rigid motion stopped): is there thermal stress?"] } },
    { id: "robot", robot: true, name: ["直线模组导轨梁", "Linear-module rail beam"], hide: ["cs", "qin", "sin", "gap"],
      problem: { title: ["机器人问题：下午模组走起来发卡", "Robot problem: the linear module binds in the afternoon"],
                 text: ["1 m 长的铝合金导轨梁两端都用螺栓紧固在钢底座上，车间下午比早上热十几度，导轨受压微微拱起、滑块发卡。比较两端固定和一端腰形孔滑动；装配 20 °C、工作 10～40 °C，腰形孔总行程至少多少？", "A 1 m aluminium rail beam is bolted tight at both ends to a steel base. The shop is over ten degrees warmer in the afternoon; the rail goes into compression, bows slightly and the carriage binds. Compare both ends fixed with one end in a slot; assembled at 20 °C and working at 10–40 °C, what slot travel is needed?"] } },
    { id: "life", name: ["钢轨接头的缝", "Gap at a rail joint"], hide: ["cs", "qin", "sin", "end", "trv"],
      problem: { title: ["生活中的例子：老式铁路“咣当咣当”", "Everyday example: the clickety-clack of old railways"],
                 text: ["普通钢轨一根 25 m，15 °C 时铺设，夏天轨温最高 60 °C。接头处至少留多宽的缝才不会顶死？（α = 11.8×10⁻⁶ /K）", "Standard rails are 25 m long, laid at 15 °C; in summer rail temperature reaches 60 °C. How wide must the joint gap be so the rails do not jam? (α = 11.8×10⁻⁶ /K)"] } },
  ],
  params: [
    { id: "cs", name: ["工况：0 导热 / 1 全约束均匀升温 / 2 自由板 + 线性温度场", "Case: 0 conduction / 1 restrained, uniform rise / 2 free plate, linear field"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "dT", name: ["升温 ΔT", "Temperature rise ΔT"], min: -20, max: 60, step: 1, value: 50, unit: "°C", digits: 0 },
    { id: "qin", name: ["你算出的热流", "Your heat flow"], min: 0, max: 50, step: 0.01, value: 0, unit: "W", digits: 2 },
    { id: "sin", name: ["你算出的热应力", "Your thermal stress"], min: -400, max: 400, step: 0.1, value: 0, unit: "MPa", digits: 1 },
    { id: "end", name: ["端部：0 两端固定 / 1 一端滑动", "Ends: 0 both fixed / 1 one sliding"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "trv", name: ["你算出的腰形孔总行程", "Your slot travel"], min: 0, max: 2, step: 0.01, value: 0, unit: "mm", digits: 2 },
    { id: "gap", name: ["你算出的接头缝宽", "Your joint gap"], min: 0, max: 30, step: 0.1, value: 0, unit: "mm", digits: 1 },
  ],
  buttons: [{ id: "qsub", name: ["提交热流", "Submit heat flow"], primary: true }, { id: "ssub", name: ["提交热应力", "Submit stress"] }, { id: "free", name: ["判断：没有热应力", "Verdict: no thermal stress"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "q", text: ["实验台工况 0：按 Q = kA·ΔT/L 算热流，提交（差 1% 以内），和有限元比较。", "Rig case 0: compute Q = kA·ΔT/L, submit (within 1%) and compare with FE."],
      demo: { scene: "bench", set: { cs: 0, qin: +QTH_M125.toFixed(2) }, press: ["qsub"], wait: 1 } },
    { id: "s", text: ["实验台工况 1：ΔT = 50 °C，算全约束板的热应力，提交（差 1% 以内）。", "Rig case 1: with ΔT = 50 °C, compute the stress in the restrained plate and submit (within 1%)."],
      demo: { scene: "bench", set: { cs: 1, dT: 50, sin: +SCON_M125(50).toFixed(1) }, press: ["ssub"], wait: 1 } },
    { id: "free", text: ["实验台工况 2：看自由板在线性温度场下的应力，按“判断”。为什么会这样？", "Rig case 2: look at the stress in the free plate under the linear field and press Verdict. Why is it so?"],
      demo: { scene: "bench", set: { cs: 2 }, press: ["free"], wait: 1 } },
    { id: "rail", robot: true, text: ["导轨梁：先看两端固定升温 20 °C 的应力，和 −EαΔT 对照；再改一端滑动，求腰形孔总行程，提交（不小于它，且大不超过 5%）。", "Rail beam: first see the stress with both ends fixed and a 20 °C rise, compared with −EαΔT; then let one end slide and find the slot travel, and submit (not below it, at most 5% above)."],
      demo: { scene: "robot", set: { end: 1, dT: 20, trv: Math.ceil(TRAVEL_M125 * 100) / 100 }, press: ["sub"], wait: 1 } },
    { id: "gap", text: ["钢轨：算接头最小缝宽，提交（不小于它，且大不超过 5%）。", "Rail: compute the least joint gap and submit (not below it, at most 5% above)."],
      demo: { scene: "life", set: { gap: Math.ceil(GAP_M125 * 10) / 10 }, press: ["sub"], wait: 1 } },
  ],
  think: ["热应力和板的厚薄、大小无关，只和约束有关，为什么？发动机缸盖、焊缝为什么容易热裂？无缝钢轨没有缝，靠什么不顶弯？", "Why does thermal stress depend on restraint, not on the plate's size or thickness? Why do cylinder heads and welds crack from heat? Continuous welded rail has no gaps: what keeps it from buckling?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "qsub" && sc === "bench") { const r = bc_M125(0, 0); if (Math.abs(p.qin / QTH_M125 - 1) <= 0.01) { api.done("q"); s.msg = api.T(`对了：理论 ${QTH_M125.toFixed(2)} W，有限元 ${r.Q.toFixed(2)} W。`, `Correct: theory ${QTH_M125.toFixed(2)} W, FE ${r.Q.toFixed(2)} W.`); } else s.msg = api.T("不对：A = 50 × 10 mm²，k = 0.05 W/(mm·K)。", "Not right: A = 50 × 10 mm², k = 0.05 W/(mm·K)."); }
    if (id === "ssub" && sc === "bench") { if (p.cs !== 1) { s.msg = api.T("先切到工况 1。", "Switch to case 1 first."); return; } const th = SCON_M125(p.dT), r = bc_M125(1, p.dT); if (Math.abs(p.sin - th) <= 0.01 * Math.abs(th) + 0.05) { api.done("s"); s.msg = api.T(`对了：理论 ${th.toFixed(1)} MPa，有限元板中心 ${r.sc.sx.toFixed(1)} MPa。`, `Correct: theory ${th.toFixed(1)} MPa, FE at the centre ${r.sc.sx.toFixed(1)} MPa.`); } else s.msg = api.T("不对：平面应力、两个方向都受约束，要除以 (1 − ν)。", "Not right: plane stress restrained both ways, divide by (1 − ν)."); }
    if (id === "free" && sc === "bench") { if (p.cs !== 2) { s.msg = api.T("先切到工况 2 看一看。", "Switch to case 2 and look first."); return; } const r = bc_M125(2, 0); api.done("free"); s.msg = api.T(`对：最大只有 ${r.vmax.toFixed(1)} MPa（每个单元取平均温度带来的离散误差），若卡死会有 ${Math.abs(SCON_M125(80)).toFixed(0)} MPa。线性温度场的热应变处处协调，板自由伸长、弯曲，不产生应力。`, `Right: the peak is only ${r.vmax.toFixed(1)} MPa (discretisation: one mean temperature per element), against ${Math.abs(SCON_M125(80)).toFixed(0)} MPa if it were held. A linear field gives compatible thermal strain; the free plate just stretches and bends without stress.`); }
    if (id === "sub" && sc === "robot") { if (p.trv >= TRAVEL_M125 && p.trv <= TRAVEL_M125 * 1.05) { api.done("rail"); s.msg = api.T(`对了：αL × 30 = ${TRAVEL_M125.toFixed(3)} mm。`, `Correct: αL × 30 = ${TRAVEL_M125.toFixed(3)} mm.`); } else s.msg = p.trv < TRAVEL_M125 ? api.T("不够，温度一变就顶住。", "Not enough: it will jam.") : api.T("够了，但留得太多，定位不稳。", "Enough, but too loose to locate well."); }
    if (id === "sub" && sc === "life") { if (p.gap >= GAP_M125 && p.gap <= GAP_M125 * 1.05) { api.done("gap"); s.msg = api.T(`对了：≥ ${GAP_M125.toFixed(1)} mm。`, `Correct: ≥ ${GAP_M125.toFixed(1)} mm.`); } else s.msg = p.gap < GAP_M125 ? api.T("太窄，夏天会顶死。", "Too narrow: it jams in summer.") : api.T("太宽了，咣当得厉害。", "Too wide: very bumpy."); }
  },
  results(api) { const p = api.p, b0 = bc_M125(0, 0), b1 = bc_M125(1, p.dT), b2 = bc_M125(2, 0), rf = rail_M125(0, 20), rs = rail_M125(1, 20);
    return { Qth: QTH_M125.toFixed(2), Qfe: b0.Q.toFixed(2), dT: String(p.dT), sth: SCON_M125(p.dT).toFixed(1), sfe: b1.sc.sx.toFixed(1), s2: b2.vmax.toFixed(1), rsx: rf.sx.toFixed(1), rth: (-RL_M125.E * RL_M125.alpha * 20).toFixed(1), rtip: rs.tip.toFixed(3), trv: TRAVEL_M125.toFixed(3), gap: GAP_M125.toFixed(1) }; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const r = bc_M125(p.cs, p.dT); if (p.cs === 0) rows.push([["热流（有限元，中截面）", "Heat flow (FE, mid-section)"], `${f(r.Q, 2)} W`], [["板中心温度", "Centre temperature"], `${f(r.T[FE_M125.node(r.m, 10, 5)], 1)} °C`]);
      else rows.push([["板中心 σx / σy", "Centre σx / σy"], `${f(r.sc.sx, 1)} / ${f(r.sc.sy, 1)} MPa`], [["最大冯·米塞斯应力", "Peak von Mises"], `${f(r.vmax, 1)} MPa`]); }
    if (sc === "robot") { const r = rail_M125(p.end, p.dT); rows.push([["导轨中段 σx（有限元）", "Mid-rail σx (FE)"], `${f(r.sx, 1)} MPa`], [["−EαΔT", "−EαΔT"], `${f(-RL_M125.E * RL_M125.alpha * p.dT, 1)} MPa`], [["滑动端位移", "Sliding-end movement"], p.end ? `${f(r.tip, 3)} mm` : "0"]); }
    if (sc === "life") rows.push([["钢轨 / 温差", "Rail / temperature change"], "25 m / 15 → 60 °C"]);
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "bench") { const r = bc_M125(p.cs, p.dT), m = r.m;
      if (p.cs === 0) { FE_M125.draw(api, m, [w * 0.1, h * 0.08, w * 0.8, h * 0.7], { val: (e) => { const i = Math.floor(e / m.ny), j = e % m.ny; return ((r.T[FE_M125.node(m, i, j)] + r.T[FE_M125.node(m, i + 1, j + 1)]) / 2 - 20) / 80; } }); FE_M125.bar(api, w * 0.55, h * 0.86, w * 0.35, 9, "20", "100", "°C"); api.label(api.T("温度场", "temperature"), w * 0.1, h * 0.05, css("--muted"), 12); }
      else { const umax = Math.max(...Array.from(r.u, Math.abs)) || 1, scl = Math.min(w * 0.8 / m.Lx, h * 0.7 / m.Ly), scale = h * 0.05 / scl / umax, vtop = p.cs === 1 ? Math.max(1, Math.abs(SCON_M125(p.dT)) * 1.2) : Math.abs(SCON_M125(80));
        FE_M125.draw(api, m, [w * 0.1, h * 0.08, w * 0.8, h * 0.7], { fill: "rgba(150,160,180,0.25)" });
        FE_M125.draw(api, m, [w * 0.1, h * 0.08, w * 0.8, h * 0.7], { u: r.u, scale, val: (e) => r.st[e].vm / vtop }); FE_M125.bar(api, w * 0.55, h * 0.86, w * 0.35, 9, "0", vtop.toFixed(0), "MPa");
        api.label(api.T(p.cs === 1 ? "冯·米塞斯应力（四周卡死，看不出变形）" : `冯·米塞斯应力，变形放大 ${scale.toFixed(0)} 倍`, p.cs === 1 ? "von Mises (edges held, no visible deformation)" : `von Mises, deformation ×${scale.toFixed(0)}`), w * 0.1, h * 0.05, css("--muted"), 12); } }
    if (sc === "robot") { const r = rail_M125(p.end, p.dT), m = r.m, vtop = Math.max(1, RL_M125.E * RL_M125.alpha * 40);
      FE_M125.draw(api, m, [w * 0.05, h * 0.3, w * 0.9, h * 0.2], { val: (e) => Math.abs(r.st[e].sx) / vtop });
      api.rect(w * 0.03, h * 0.52, w * 0.94, h * 0.05, css("--muted"));
      api.label(api.T("钢底座", "steel base"), w * 0.05, h * 0.62, css("--muted"), 12);
      api.label(p.end ? api.T(`一端滑动：伸长 ${r.tip.toFixed(3)} mm，没有应力`, `one end sliding: grows ${r.tip.toFixed(3)} mm, no stress`) : api.T(`两端固定：σx = ${r.sx.toFixed(1)} MPa`, `both fixed: σx = ${r.sx.toFixed(1)} MPa`), w * 0.05, h * 0.24, css("--ink"), 14);
      FE_M125.bar(api, w * 0.55, h * 0.8, w * 0.38, 9, "0", vtop.toFixed(0), "MPa |σx|"); }
    if (sc === "life") { const y = h * 0.5; api.rect(w * 0.05, y, w * 0.42, 14, "#8d6e63"); api.rect(w * 0.53, y, w * 0.42, 14, "#8d6e63"); api.line(w * 0.47, y - 14, w * 0.47, y + 28, css("--red"), 1); api.line(w * 0.53, y - 14, w * 0.53, y + 28, css("--red"), 1);
      api.label(api.T("接头缝", "joint gap"), w * 0.5, y - 20, css("--red"), 13, "center"); api.label("25 m", w * 0.26, y + 34, css("--muted"), 12, "center"); }
  },
});
