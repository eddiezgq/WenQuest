// M12-3 模态（验证性，第 207 轮新写）。平面应力有限元 + 集中质量 + 子空间迭代，求前几阶固有频率和振型，对标欧拉梁与杆的理论。
// 实验台：钢悬臂板 200 × 20 × 10 mm（E = 210 GPa，ρ = 7850 kg/m³）。弯曲 fn = (βnL)²/(2π)·√(EI/(ρAL⁴))，β1L = 1.875；轴向 f = √(E/ρ)/(4L)。
// 机器人：铝合金小臂（6061，E = 69 GPa，ρ = 2700 kg/m³，长 300 mm、宽 20 mm），末端带 0.5 kg 负载；伺服带宽 25 Hz，要求一阶频率 ≥ 3 倍带宽即 75 Hz，求臂高最小值（1 mm 一档）。
// 生活：音叉（钢，叉股截面 4 × 4 mm，看成悬臂），要发 440 Hz 的 A 音，叉股多长。
// ---- 浏览器内平面有限元核心（第 207 轮 M12 共用；矩形网格四边形单元，Q4 或 QM6 非协调元，带宽 Cholesky） ----
// 单位：mm、N、MPa、s、kg（密度用 t/mm³ 即 kg/mm³ ×1e-3，频率按 E 的 MPa 和 ρ 的 t/mm³ 自洽）。节点编号 n = i·(ny+1) + j，单元 e = i·ny + j。
const FE_M123 = (() => {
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
const ST_M123 = { L: 200, h: 20, t: 10, E: 210000, rho: 7.85e-9 };
const fBend_M123 = (() => { const I = ST_M123.t * ST_M123.h ** 3 / 12, A = ST_M123.t * ST_M123.h; return 1.875 ** 2 / (2 * Math.PI) * Math.sqrt(ST_M123.E * I / (ST_M123.rho * A * ST_M123.L ** 4)); })();
const fAx_M123 = Math.sqrt(ST_M123.E / ST_M123.rho) / (4 * ST_M123.L);
function cmodes_M123(L, h, t, E, rho, nx, ny, q, tipKg) {
  const m = FE_M123.mesh(nx, ny, L, h, { t, E, nu: 0.3, qm6: true }), fx = [];
  for (let j = 0; j <= ny; j++) fx.push(2 * FE_M123.node(m, 0, j), 2 * FE_M123.node(m, 0, j) + 1);
  const madd = []; if (tipKg) for (let j = 0; j <= ny; j++) { const n = FE_M123.node(m, nx, j), w = tipKg * 1e-3 / ny * (j === 0 || j === ny ? 0.5 : 1); madd.push([2 * n, w], [2 * n + 1, w]); }
  const r = FE_M123.modes(m, new Array(m.ne).fill(E), new Array(m.ne).fill(rho), fx, q, madd);
  r.m = m; r.axial = r.phi.map((ph) => { let a = 0, b = 0; for (let i = 0; i < m.ndof; i += 2) { a += ph[i] ** 2; b += ph[i + 1] ** 2; } return a / (a + b); });
  return r;
}
const BENCH_M123 = cmodes_M123(ST_M123.L, ST_M123.h, ST_M123.t, ST_M123.E, ST_M123.rho, 40, 4, 4);
const AXI_M123 = BENCH_M123.axial.indexOf(Math.max(...BENCH_M123.axial)) + 1;
const ARM_M123 = { L: 300, t: 20, E: 69000, rho: 2.7e-9, kg: 0.5, fmin: 75 };
const ARMC_M123 = {};
const arm_M123 = (h) => ARMC_M123[h] || (ARMC_M123[h] = cmodes_M123(ARM_M123.L, h, ARM_M123.t, ARM_M123.E, ARM_M123.rho, 60, 4, 2, ARM_M123.kg));
const HMIN_M123 = (() => { for (let h = 10; h <= 60; h++) if (arm_M123(h).f[0] >= ARM_M123.fmin) return h; return 60; })();
const FK_M123 = { a: 4, E: 210000, rho: 7.85e-9, f: 440 };
const FKC_M123 = {};
const fork_M123 = (L) => FKC_M123[L] || (FKC_M123[L] = cmodes_M123(L, FK_M123.a, FK_M123.a, FK_M123.E, FK_M123.rho, 40, 2, 1));
const LFK_M123 = (() => { let best = 0, bd = 1e9; for (let L = 60; L <= 120; L += 0.5) { const d = Math.abs(fork_M123(L).f[0] - FK_M123.f); if (d < bd) { bd = d; best = L; } } return best; })();

WQ.lab({
  title: ["M12-3 模态", "M12-3 Modal analysis"],
  goal: ["用有限元求悬臂板的前四阶固有频率和振型，和梁、杆的理论对照，分出弯曲模态和轴向模态；给机器人小臂定截面高度，让一阶频率避开伺服带宽；算音叉叉股的长度。",
         "Find a cantilever plate's first four natural frequencies and mode shapes by FE, check them against beam and bar theory and tell bending from axial modes; size a robot forearm so its first mode stays clear of the servo bandwidth; find a tuning fork's prong length."],
  scenes: [
    { id: "bench", name: ["悬臂板模态", "Cantilever modes"], hide: ["h", "L"],
      problem: { title: ["实验台：有限元算出的振型都是什么", "Test rig: what are the mode shapes FE finds?"],
                 text: ["M12-1 的钢悬臂板，有限元（40 × 4 QM6，集中质量）求前四阶。逐阶看振型：哪几阶是弯曲、哪一阶是沿轴向伸缩？一阶弯曲和轴向各和理论差多少？", "The steel cantilever of M12-1, first four modes by FE (40 × 4 QM6, lumped mass). Look at each shape: which are bending and which is axial stretching? How close are the first bending and the axial mode to theory?"] } },
    { id: "robot", robot: true, name: ["机器人小臂", "Robot forearm"], hide: ["k", "fth", "L"],
      problem: { title: ["机器人问题：小臂一快速停下就抖", "Robot problem: the forearm rings after every quick stop"],
                 text: ["铝合金小臂长 300 mm、宽 20 mm，末端带 0.5 kg 负载。伺服带宽 25 Hz，经验要求结构一阶频率至少是带宽的 3 倍（75 Hz）。臂高最少多少（1 mm 一档）？", "The aluminium forearm is 300 mm long and 20 mm wide with 0.5 kg at the end. The servo bandwidth is 25 Hz, and the first structural mode should be at least three times that (75 Hz). What is the least arm height (1 mm steps)?"] } },
    { id: "life", name: ["音叉", "Tuning fork"], hide: ["k", "fth", "h"],
      problem: { title: ["生活中的例子：做一把 440 Hz 的音叉", "Everyday example: making a 440 Hz tuning fork"],
                 text: ["钢叉股截面 4 × 4 mm，每股看成根部固定的悬臂。要发标准 A 音 440 Hz，叉股多长（0.5 mm 一档）？", "Each steel prong is 4 × 4 mm, treated as a cantilever fixed at the root. To sound the standard A at 440 Hz, how long must it be (0.5 mm steps)?"] } },
  ],
  params: [
    { id: "k", name: ["看第几阶振型", "Mode to show"], min: 1, max: 4, step: 1, value: 1, unit: "", digits: 0 },
    { id: "fth", name: ["你算出的一阶弯曲理论频率", "Your theoretical first bending frequency"], min: 0, max: 1000, step: 0.1, value: 0, unit: "Hz", digits: 1 },
    { id: "h", name: ["小臂高度", "Forearm height"], min: 10, max: 60, step: 1, value: 20, unit: "mm", digits: 0 },
    { id: "L", name: ["叉股长度", "Prong length"], min: 60, max: 120, step: 0.5, value: 100, unit: "mm", digits: 1 },
  ],
  buttons: [{ id: "fsub", name: ["提交理论频率", "Submit frequency"], primary: true }, { id: "axi", name: ["这一阶是轴向模态", "This mode is axial"] }, { id: "sub", name: ["提交", "Submit"] }],
  tasks: [
    { id: "f1", text: ["实验台：按欧拉梁公式算一阶弯曲频率，提交（差 1% 以内），和有限元比较。", "Rig: work out the first bending frequency by the Euler beam formula, submit (within 1%) and compare with FE."],
      demo: { scene: "bench", set: { k: 1, fth: +fBend_M123.toFixed(1) }, press: ["fsub"], wait: 1 } },
    { id: "ax", text: ["实验台：逐阶看振型，找出轴向伸缩的那一阶，按“这一阶是轴向模态”；它和 √(E/ρ)/(4L) 差多少？", "Rig: step through the modes, find the axial one and press This mode is axial; how close is it to √(E/ρ)/(4L)?"],
      demo: { scene: "bench", set: { k: AXI_M123 }, press: ["axi"], wait: 1 } },
    { id: "arm", robot: true, text: ["机器人小臂：找出一阶频率 ≥ 75 Hz 的最小臂高，提交。", "Forearm: find the least height giving a first mode ≥ 75 Hz and submit."],
      demo: { scene: "robot", set: { h: HMIN_M123 }, press: ["sub"], wait: 1 } },
    { id: "fork", text: ["音叉：调叉股长度，让一阶频率最接近 440 Hz，提交（差 1% 以内）。", "Tuning fork: adjust the prong length so the first mode is closest to 440 Hz and submit (within 1%)."],
      demo: { scene: "life", set: { L: LFK_M123 }, press: ["sub"], wait: 1 } },
  ],
  think: ["有限元的一阶弯曲为什么比欧拉梁略低（剪切变形、转动惯量、集中质量）？三阶弯曲差得更多，为什么？机器人小臂末端负载加倍，一阶频率大约降多少？", "Why is the FE first bending mode a little below Euler theory (shear, rotary inertia, lumped mass)? Why does the third bending mode differ more? If the forearm's payload doubles, roughly how far does the first mode drop?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "fsub" && sc === "bench") { if (Math.abs(p.fth - fBend_M123) <= 0.01 * fBend_M123) { api.done("f1"); s.msg = api.T(`对了：理论 ${fBend_M123.toFixed(1)} Hz，有限元 ${BENCH_M123.f[0].toFixed(1)} Hz（${((BENCH_M123.f[0] / fBend_M123 - 1) * 100).toFixed(2)}%）。`, `Correct: theory ${fBend_M123.toFixed(1)} Hz, FE ${BENCH_M123.f[0].toFixed(1)} Hz (${((BENCH_M123.f[0] / fBend_M123 - 1) * 100).toFixed(2)}%).`); } else s.msg = api.T("不对：I = th³/12，A = th，ρ 用 t/mm³、E 用 MPa 单位就自洽。", "Not right: I = th³/12, A = th; ρ in t/mm³ with E in MPa is consistent."); }
    if (id === "axi" && sc === "bench") { if (p.k === AXI_M123) { api.done("ax"); s.msg = api.T(`对了：第 ${AXI_M123} 阶 ${BENCH_M123.f[AXI_M123 - 1].toFixed(0)} Hz，理论 ${fAx_M123.toFixed(0)} Hz。`, `Correct: mode ${AXI_M123}, ${BENCH_M123.f[AXI_M123 - 1].toFixed(0)} Hz; theory ${fAx_M123.toFixed(0)} Hz.`); } else s.msg = api.T("这一阶主要是横向弯曲。", "This mode is mainly bending."); }
    if (id === "sub" && sc === "robot") { const f = arm_M123(p.h).f[0]; if (p.h === HMIN_M123) { api.done("arm"); s.msg = api.T(`对了：${p.h} mm，一阶 ${f.toFixed(1)} Hz。`, `Correct: ${p.h} mm, first mode ${f.toFixed(1)} Hz.`); } else s.msg = f < ARM_M123.fmin ? api.T("一阶还不到 75 Hz。", "First mode still below 75 Hz.") : api.T("够了，但还能再矮。", "It passes, but could be lower."); }
    if (id === "sub" && sc === "life") { const f = fork_M123(p.L).f[0]; if (Math.abs(f / FK_M123.f - 1) <= 0.01) { api.done("fork"); s.msg = api.T(`对了：${p.L} mm，${f.toFixed(1)} Hz。`, `Correct: ${p.L} mm, ${f.toFixed(1)} Hz.`); } else s.msg = f > FK_M123.f ? api.T("音太高，叉股加长。", "Too high: lengthen the prong.") : api.T("音太低，叉股缩短。", "Too low: shorten the prong."); }
  },
  results(api) { const p = api.p, o = { fth: fBend_M123.toFixed(1), fax: fAx_M123.toFixed(0), axi: String(AXI_M123), h: String(p.h), fa: arm_M123(p.h).f[0].toFixed(1), L: String(p.L), ff: fork_M123(p.L).f[0].toFixed(1) };
    BENCH_M123.f.forEach((f, i) => { o["f" + (i + 1)] = f.toFixed(1); o["a" + (i + 1)] = (BENCH_M123.axial[i] * 100).toFixed(0); }); return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { rows.push([["前四阶 / Hz", "First four / Hz"], BENCH_M123.f.map((x) => x.toFixed(1)).join(" / ")], [["第 " + p.k + " 阶轴向成分", "Axial share of mode " + p.k], `${f(BENCH_M123.axial[p.k - 1] * 100, 0)}%`]); }
    if (sc === "robot") { const r = arm_M123(p.h); rows.push([["一阶 / 二阶", "1st / 2nd"], `${f(r.f[0], 1)} / ${f(r.f[1], 1)} Hz`], [["要求", "Requirement"], "≥ 75 Hz"], [["小臂质量", "Arm mass"], `${f(ARM_M123.rho * 1e3 * ARM_M123.L * p.h * ARM_M123.t * 1e3, 3)} kg`]); }
    if (sc === "life") { const r = fork_M123(p.L); rows.push([["一阶频率", "First mode"], `${f(r.f[0], 1)} Hz`], [["目标", "Target"], "440 Hz"]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene, r = sc === "bench" ? BENCH_M123 : sc === "robot" ? arm_M123(p.h) : fork_M123(p.L), k = sc === "bench" ? p.k - 1 : 0, ph = r.phi[k], m = r.m;
    let mx = 0; for (const v of ph) mx = Math.max(mx, Math.abs(v)); const kk = Math.min(w * 0.84 / m.Lx, h * 0.4 / m.Ly), scale = h * 0.16 / kk / (mx || 1);
    const box = [w * 0.08, h * 0.18, w * 0.84, h * 0.6];
    FE_M123.draw(api, m, box, { fill: "rgba(150,160,180,0.25)" });
    FE_M123.draw(api, m, box, { u: ph, scale, val: (e) => { const d = FE_M123.edofs(m, e); let s2 = 0; for (let i = 0; i < 8; i += 2) s2 += Math.hypot(ph[d[i]], ph[d[i + 1]]); return s2 / 4 / mx; } });
    api.label(api.T(`第 ${k + 1} 阶  ${r.f[k].toFixed(1)} Hz  （颜色：振幅）`, `Mode ${k + 1}  ${r.f[k].toFixed(1)} Hz  (colour: amplitude)`), w * 0.08, h * 0.1, css("--ink"), 14);
    FE_M123.bar(api, w * 0.6, h * 0.88, w * 0.32, 9, "0", "max", "");
  },
});
