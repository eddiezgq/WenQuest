// M12-2 网格收敛性（验证性，第 207 轮新写）。同一悬臂板（钢 200 × 20 × 10 mm，端部 500 N），沿厚度单元数 ny = 1、2、4、8、16（长度方向 10·ny），比较 Q4 与 QM6。
// Q4 受弯时有“剪切锁死”，粗网格偏硬得厉害；QM6 加了非协调位移模式，一层单元就接近理论。理查森外推：p = log₂[(d₄ − d₈)/(d₈ − d₁₆)]，d∞ = d₁₆ + (d₁₆ − d₈)/(2ᵖ − 1)。
// 机器人：传感器 L 形支架（钢，60 × 60 mm 去掉右上 40 × 40，厚 10 mm），竖臂顶端固定，横臂端部向下 200 N。内凹直角处应力理论上无穷大（应力奇异，σ ∝ r^(λ−1)，λ ≈ 0.5445），网格越密峰值越大、不收敛；离开角点的应力收敛。
// ---- 浏览器内平面有限元核心（第 207 轮 M12 共用；矩形网格四边形单元，Q4 或 QM6 非协调元，带宽 Cholesky） ----
// 单位：mm、N、MPa、s、kg（密度用 t/mm³ 即 kg/mm³ ×1e-3，频率按 E 的 MPa 和 ρ 的 t/mm³ 自洽）。节点编号 n = i·(ny+1) + j，单元 e = i·ny + j。
const FE_M122 = (() => {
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
const REC_M122 = [], LREC_M122 = [];
const ups_M122 = (arr, item, same, ord) => { const i = arr.findIndex(same); if (i >= 0) arr.splice(i, 1); arr.push(item); arr.sort(ord); };
const NYS_M122 = [1, 2, 4, 8, 16], CB_M122 = { L: 200, h: 20, t: 10, E: 210000, nu: 0.3, P: 500 };
const dTh_M122 = (() => { const I = CB_M122.t * CB_M122.h ** 3 / 12; return CB_M122.P * CB_M122.L ** 3 / (3 * CB_M122.E * I) + CB_M122.P * CB_M122.L / (5 / 6 * CB_M122.E / 2.6 * CB_M122.t * CB_M122.h); })();
function cant_M122(ny, qm6) {
  const nx = 10 * ny, m = FE_M122.mesh(nx, ny, CB_M122.L, CB_M122.h, { t: CB_M122.t, E: CB_M122.E, nu: 0.3, qm6 }), F = new Float64Array(m.ndof), fx = [];
  for (let j = 0; j <= ny; j++) { F[2 * FE_M122.node(m, nx, j) + 1] = -CB_M122.P / ny * (j === 0 || j === ny ? 0.5 : 1); fx.push(2 * FE_M122.node(m, 0, j), 2 * FE_M122.node(m, 0, j) + 1); }
  const Ee = new Array(m.ne).fill(CB_M122.E), u = FE_M122.solve(m, Ee, F, fx); let tip = 0; for (let j = 0; j <= ny; j++) tip += u[2 * FE_M122.node(m, nx, j) + 1];
  return { m, u, st: FE_M122.stress(m, Ee, u), tip: -tip / (ny + 1) };
}
const CACHE_M122 = {};
const cc_M122 = (ny, qm6) => CACHE_M122[ny + "_" + qm6] || (CACHE_M122[ny + "_" + qm6] = cant_M122(ny, qm6));
const firstOK_M122 = (qm6) => NYS_M122.find((ny) => Math.abs(cc_M122(ny, qm6).tip / dTh_M122 - 1) <= 0.02);
const RICH_M122 = (() => { const a = cc_M122(4, false).tip, b = cc_M122(8, false).tip, c = cc_M122(16, false).tip, p = Math.log2((b - a) / (c - b)); return { p, d: c + (c - b) / (2 ** p - 1) }; })();
// L 形支架
const NL_M122 = [2, 4, 8, 16];
function lbr_M122(n) {
  const nx = 3 * n, ny = 3 * n, m = FE_M122.mesh(nx, ny, 60, 60, { t: 10, E: 210000, nu: 0.3, qm6: true }), Ee = [], F = new Float64Array(m.ndof), fx = [];
  for (let e = 0; e < m.ne; e++) { const i = Math.floor(e / ny), j = e % ny; Ee.push(i >= n && j >= n ? 0 : 210000); }
  for (let i = 0; i <= n; i++) fx.push(2 * FE_M122.node(m, i, ny), 2 * FE_M122.node(m, i, ny) + 1);
  for (let j = 0; j <= n; j++) F[2 * FE_M122.node(m, nx, j) + 1] = -200 / n * (j === 0 || j === n ? 0.5 : 1);
  const u = FE_M122.solve(m, Ee, F, fx), st = FE_M122.stress(m, Ee, u);
  const ec = (n - 1) * ny + (n - 1); // 角点内侧那个单元（左下象限，紧贴角点）
  let peak = 0; for (let e = 0; e < m.ne; e++) if (Ee[e]) peak = Math.max(peak, st[e].vm);
  const pe = Math.floor(40 / m.dx) * ny + Math.floor(10 / m.dy), pr = st[pe].vm; // 横臂中段 (40, 10) 处
  return { m, u, st, Ee, peak, probe: pr, corner: st[ec].vm };
}
const LC_M122 = {};
const lb_M122 = (n) => LC_M122[n] || (LC_M122[n] = lbr_M122(n));
const RATIO_M122 = () => lb_M122(16).peak / lb_M122(8).peak;

WQ.lab({
  title: ["M12-2 网格收敛性", "M12-2 Mesh convergence"],
  goal: ["逐级加密网格，看结果怎样收敛；比较 Q4 和 QM6 单元，认识剪切锁死；用理查森外推估计网格无穷密时的结果；在机器人 L 形支架的直角内角处认识“应力奇异”——峰值永远不收敛。",
         "Refine the mesh step by step and watch convergence; compare Q4 and QM6 elements and meet shear locking; estimate the infinitely fine result by Richardson extrapolation; at the re-entrant corner of a robot L-bracket meet a stress singularity, a peak that never converges."],
  scenes: [
    { id: "bench", name: ["悬臂板加密", "Refining the cantilever"], hide: ["n", "rat"],
      problem: { title: ["实验台：网格要多密才够？", "Test rig: how fine is fine enough?"],
                 text: ["M12-1 的钢悬臂板，端部 500 N。沿厚度依次取 1、2、4、8、16 层单元（长度方向是它的 10 倍），每级“记录”一次，看端部挠度怎样逼近理论 0.960 mm；Q4 和 QM6 各做一遍。", "The steel cantilever of M12-1 with 500 N at the tip. Use 1, 2, 4, 8, 16 element layers through the depth (ten times as many along the length), record each, and watch the tip deflection approach the theoretical 0.960 mm, once with Q4 and once with QM6."] } },
    { id: "robot", robot: true, name: ["L 形支架的内角", "Re-entrant corner of an L-bracket"], hide: ["ny", "el", "dinf"],
      problem: { title: ["机器人问题：支架内角算出的应力越算越大", "Robot problem: the bracket's corner stress keeps growing"],
                 text: ["机器人腕部传感器的 L 形钢支架，竖臂顶端固定，横臂端部向下 200 N。内角是尖直角。逐级加密（单元边长 10、5、2.5、1.25 mm），看最大应力和横臂中段 (40, 10) 处的应力各怎样变化。", "A steel L-bracket for a wrist sensor, fixed at the top of its upright, with 200 N down at the end of its arm. The inside corner is a sharp right angle. Refine (element size 10, 5, 2.5, 1.25 mm) and watch the peak stress and the stress at (40, 10) mid-arm."] } },
  ],
  params: [
    { id: "ny", name: ["沿厚度单元层数：0 1 / 1 2 / 2 4 / 3 8 / 4 16", "Layers through depth: 0 1 / 1 2 / 2 4 / 3 8 / 4 16"], min: 0, max: 4, step: 1, value: 0, unit: "", digits: 0 },
    { id: "el", name: ["单元：0 Q4 / 1 QM6 非协调元", "Element: 0 Q4 / 1 QM6 incompatible"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "dinf", name: ["你外推出的挠度", "Your extrapolated deflection"], min: 0.9, max: 1, step: 0.0001, value: 0.9, unit: "mm", digits: 4 },
    { id: "n", name: ["单元边长：0 10 / 1 5 / 2 2.5 / 3 1.25 mm", "Element size: 0 10 / 1 5 / 2 2.5 / 3 1.25 mm"], min: 0, max: 3, step: 1, value: 0, unit: "", digits: 0 },
    { id: "rat", name: ["你算出的峰值放大倍数", "Your peak growth factor"], min: 1, max: 2, step: 0.01, value: 1, unit: "", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这一级", "Record this level"], primary: true }, { id: "q4", name: ["提交 Q4 够用层数", "Submit Q4 layers"] }, { id: "qm", name: ["提交 QM6 够用层数", "Submit QM6 layers"] }, { id: "sub", name: ["提交", "Submit"] }, { id: "sing", name: ["判断：峰值不收敛", "Verdict: peak diverges"] }],
  tasks: [
    { id: "q4", text: ["实验台 Q4：五级都记录，找出端部挠度与理论差在 2% 以内的最少层数，提交。粗网格为什么偏硬这么多？", "Rig, Q4: record all five levels, find the fewest layers within 2% of theory and submit. Why is the coarse mesh so stiff?"],
      demo: { scene: "bench", steps: [0, 1, 2, 3, 4].map((k) => ({ set: { el: 0, ny: k }, press: ["rec"] })).concat([{ set: { ny: NYS_M122.indexOf(firstOK_M122(false)) }, press: ["q4"] }]), wait: 1 } },
    { id: "qm", text: ["实验台 QM6：同样找最少层数，提交。", "Rig, QM6: find the fewest layers the same way and submit."],
      demo: { scene: "bench", steps: [0, 1, 2].map((k) => ({ set: { el: 1, ny: k }, press: ["rec"] })).concat([{ set: { ny: NYS_M122.indexOf(firstOK_M122(true)) }, press: ["qm"] }]), wait: 1 } },
    { id: "rich", text: ["理查森外推：用 Q4 的 4、8、16 层结果求收敛阶 p 和外推挠度，提交（差 0.3% 以内），和理论比。", "Richardson: from the Q4 results with 4, 8, 16 layers find the order p and the extrapolated deflection, submit (within 0.3%) and compare with theory."],
      demo: { scene: "bench", steps: [2, 3, 4].map((k) => ({ set: { el: 0, ny: k }, press: ["rec"] })).concat([{ set: { dinf: +RICH_M122.d.toFixed(4) }, press: ["sub"] }]), wait: 1 } },
    { id: "sing", robot: true, text: ["L 形支架：四级都记录，判断内角的峰值应力收敛不收敛，按“判断”。", "L-bracket: record all four levels, judge whether the corner peak converges, and press Verdict."],
      demo: { scene: "robot", steps: [0, 1, 2, 3].map((k) => ({ set: { n: k }, press: ["rec"] })).concat([{ press: ["sing"] }]), wait: 1 } },
    { id: "rat", robot: true, text: ["单元边长从 2.5 mm 减到 1.25 mm，峰值应力增大到几倍？提交（差 3% 以内），和 2^0.4555 ≈ 1.37 比较。", "Halving the element size from 2.5 to 1.25 mm, by what factor does the peak grow? Submit (within 3%) and compare with 2^0.4555 ≈ 1.37."],
      demo: { scene: "robot", steps: [2, 3].map((k) => ({ set: { n: k }, press: ["rec"] })).concat([{ set: { rat: +RATIO_M122().toFixed(2) }, press: ["sub"] }]), wait: 1 } },
  ],
  think: ["工程上碰到应力奇异怎么办（倒圆角、看离开角点的应力、用应力强度因子）？Q4 为什么受弯会锁死？一张纸为什么从撕口处一撕就开？", "What do engineers do about a stress singularity (add a fillet, read the stress away from the corner, use stress intensity factors)? Why does Q4 lock in bending? Why does paper tear so easily from a notch?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene;
    if (id === "rec" && sc === "bench") { const ny = NYS_M122[p.ny], r = cc_M122(ny, p.el === 1); ups_M122(REC_M122, { ny, el: p.el, dof: r.m.ndof, d: r.tip }, (x) => x.ny === ny && x.el === p.el, (a, b) => a.el - b.el || a.ny - b.ny); s.msg = api.T(`已记录 ${p.el ? "QM6" : "Q4"} ${ny} 层：${r.tip.toFixed(4)} mm。`, `Recorded ${p.el ? "QM6" : "Q4"} ${ny} layers: ${r.tip.toFixed(4)} mm.`); }
    if ((id === "q4" || id === "qm") && sc === "bench") { const qm = id === "qm" ? 1 : 0; const have = REC_M122.filter((x) => x.el === qm).length;
      if (have < (qm ? 2 : 5)) { s.msg = api.T(qm ? "先记录至少两级。" : "先把五级都记录下来。", qm ? "Record at least two levels first." : "Record all five levels first."); return; }
      if (NYS_M122[p.ny] === firstOK_M122(!!qm)) { api.done(qm ? "qm" : "q4"); s.msg = api.T(`对了：${qm ? "QM6" : "Q4"} 要 ${NYS_M122[p.ny]} 层。`, `Correct: ${qm ? "QM6" : "Q4"} needs ${NYS_M122[p.ny]} layers.`); } else s.msg = api.T("不对：看记录表里的误差。", "Not right: check the errors in the table."); }
    if (id === "sub" && sc === "bench") { const ok = [4, 8, 16].every((ny) => REC_M122.some((x) => x.el === 0 && x.ny === ny)); if (!ok) { s.msg = api.T("先记录 Q4 的 4、8、16 层。", "Record Q4 at 4, 8 and 16 layers first."); return; }
      if (Math.abs(p.dinf - RICH_M122.d) <= 0.003 * RICH_M122.d) { api.done("rich"); s.msg = api.T(`对了：p = ${RICH_M122.p.toFixed(2)}，外推 ${RICH_M122.d.toFixed(4)} mm，理论 ${dTh_M122.toFixed(4)} mm。`, `Correct: p = ${RICH_M122.p.toFixed(2)}, extrapolated ${RICH_M122.d.toFixed(4)} mm, theory ${dTh_M122.toFixed(4)} mm.`); } else s.msg = api.T("不对：p = log₂[(d₈ − d₄)/(d₁₆ − d₈)]，d∞ = d₁₆ + (d₁₆ − d₈)/(2ᵖ − 1)。", "Not right: p = log₂[(d₈ − d₄)/(d₁₆ − d₈)], d∞ = d₁₆ + (d₁₆ − d₈)/(2ᵖ − 1)."); }
    if (id === "rec" && sc === "robot") { const n = NL_M122[p.n], r = lb_M122(n); ups_M122(LREC_M122, { n, h: 20 / n, peak: r.peak, probe: r.probe }, (x) => x.n === n, (a, b) => a.n - b.n); s.msg = api.T(`已记录边长 ${20 / n} mm。`, `Recorded size ${20 / n} mm.`); }
    if (id === "sing" && sc === "robot") { if (LREC_M122.length < 4) { s.msg = api.T("先把四级都记录下来。", "Record all four levels first."); return; } api.done("sing"); s.msg = api.T(`对：峰值 ${LREC_M122.map((x) => x.peak.toFixed(0)).join(" → ")} MPa 一直增大，是应力奇异；中段 ${LREC_M122.map((x) => x.probe.toFixed(1)).join(" → ")} MPa 收敛。`, `Right: the peak ${LREC_M122.map((x) => x.peak.toFixed(0)).join(" → ")} MPa keeps growing, a singularity; mid-arm ${LREC_M122.map((x) => x.probe.toFixed(1)).join(" → ")} MPa converges.`); }
    if (id === "sub" && sc === "robot") { if (!LREC_M122.some((x) => x.n === 8) || !LREC_M122.some((x) => x.n === 16)) { s.msg = api.T("先记录 2.5 和 1.25 mm 两级。", "Record the 2.5 and 1.25 mm levels first."); return; } const R = RATIO_M122(); if (Math.abs(p.rat - R) <= 0.03 * R) { api.done("rat"); s.msg = api.T(`对了：${R.toFixed(3)} 倍，理论 2^0.4555 = ${(2 ** 0.4555).toFixed(3)}。`, `Correct: ×${R.toFixed(3)}; theory 2^0.4555 = ${(2 ** 0.4555).toFixed(3)}.`); } else s.msg = api.T("不对：两级峰值相除。", "Not right: divide the two peaks."); }
  },
  results(api, s) { const o = { dth: dTh_M122.toFixed(4), p: RICH_M122.p.toFixed(2), dinf: RICH_M122.d.toFixed(4) };
    for (let i = 0; i < 10; i++) { const x = REC_M122[i]; o["e" + (i + 1)] = x ? (x.el ? "QM6" : "Q4") : ""; o["n" + (i + 1)] = x ? String(x.ny) : ""; o["f" + (i + 1)] = x ? String(x.dof) : ""; o["d" + (i + 1)] = x ? x.d.toFixed(4) : ""; o["r" + (i + 1)] = x ? ((x.d / dTh_M122 - 1) * 100).toFixed(2) : ""; }
    for (let i = 0; i < 4; i++) { const x = LREC_M122[i]; o["h" + (i + 1)] = x ? String(x.h) : ""; o["k" + (i + 1)] = x ? x.peak.toFixed(1) : ""; o["q" + (i + 1)] = x ? x.probe.toFixed(1) : ""; }
    return o; },
  readouts(api, s) {
    const p = api.p, sc = api.scene, f = api.fmt, rows = [];
    if (sc === "bench") { const ny = NYS_M122[p.ny], r = cc_M122(ny, p.el === 1); rows.push([["网格 / 自由度", "Mesh / DOF"], `${10 * ny}×${ny} / ${r.m.ndof}`], [["端部挠度 / 理论", "Tip deflection / theory"], `${f(r.tip, 4)} / ${f(dTh_M122, 4)} mm`], [["误差", "Error"], `${f((r.tip / dTh_M122 - 1) * 100, 2)}%`], [["已记录", "Recorded"], `Q4 ${REC_M122.filter((x) => !x.el).length}，QM6 ${REC_M122.filter((x) => x.el).length}`]); }
    if (sc === "robot") { const n = NL_M122[p.n], r = lb_M122(n); rows.push([["单元边长 / 自由度", "Element size / DOF"], `${20 / n} mm / ${r.m.ndof}`], [["最大冯·米塞斯应力（内角）", "Peak von Mises (corner)"], `${f(r.peak, 1)} MPa`], [["横臂中段 (40, 10) 处", "At (40, 10) mid-arm"], `${f(r.probe, 1)} MPa`]); }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, p = api.p, sc = api.scene;
    if (sc === "bench") {
      const ny = NYS_M122[p.ny], r = cc_M122(ny, p.el === 1);
      FE_M122.draw(api, r.m, [w * 0.06, h * 0.04, w * 0.88, h * 0.2], { fill: "#c9d3e6", edge: r.m.ne <= 2000 ? "rgba(0,0,0,0.35)" : null });
      const series = [0, 1].map((el) => ({ pts: REC_M122.filter((x) => x.el === el).map((x) => [Math.log2(x.ny), x.d]), color: el ? css("--green") : css("--blue") }));
      const o = api.plot(w * 0.1, h * 0.34, w * 0.82, h * 0.52, series.filter((x) => x.pts.length), { xmin: -0.2, xmax: 4.2, ymin: 0.6, ymax: 1.0, xlabel: "log₂(ny)", ylabel: api.T("端部挠度 / mm", "tip deflection / mm") });
      series.forEach((se) => se.pts.forEach((q) => api.circle(o.X(q[0]), o.Y(q[1]), 3.5, se.color)));
      api.line(o.X(-0.2), o.Y(dTh_M122), o.X(4.2), o.Y(dTh_M122), css("--red"), 1); api.label(api.T("理论", "theory"), o.X(4.15), o.Y(dTh_M122) - 5, css("--red"), 11, "right");
      api.label("Q4", o.X(0) + 6, o.Y(0.62), css("--blue"), 12); api.label("QM6", o.X(0.6) + 6, o.Y(0.62), css("--green"), 12);
    } else {
      const n = NL_M122[p.n], r = lb_M122(n), vmx = r.peak;
      const g = FE_M122.draw(api, r.m, [w * 0.05, h * 0.06, w * 0.5, h * 0.8], { val: (e) => (r.Ee[e] ? Math.min(1, r.st[e].vm / (lb_M122(2).peak * 1.6)) : null), edge: n <= 8 ? "rgba(255,255,255,0.3)" : null });
      api.label(api.T("内角", "corner"), g.X0 + 20 * g.k + 6, g.Y0 - 20 * g.k - 6, css("--red"), 12);
      FE_M122.bar(api, w * 0.08, h * 0.9, w * 0.4, 9, "0", (lb_M122(2).peak * 1.6).toFixed(0), "MPa");
      const ser = [{ pts: LREC_M122.map((x) => [Math.log2(x.n), x.peak]), color: css("--red") }, { pts: LREC_M122.map((x) => [Math.log2(x.n), x.probe]), color: css("--blue") }].filter((x) => x.pts.length);
      if (ser.length) { const o2 = api.plot(w * 0.64, h * 0.1, w * 0.32, h * 0.7, ser, { xmin: 0.8, xmax: 4.2, ymin: 0, ymax: Math.max(10, ...LREC_M122.map((x) => x.peak)) * 1.1, xlabel: "log₂(20/h)", ylabel: "MPa" }); ser.forEach((se) => se.pts.forEach((q) => api.circle(o2.X(q[0]), o2.Y(q[1]), 3.5, se.color))); }
      api.label(api.T("红：峰值  蓝：中段", "red: peak  blue: mid-arm"), w * 0.64, h * 0.92, css("--muted"), 11); void vmx;
    }
  },
});
