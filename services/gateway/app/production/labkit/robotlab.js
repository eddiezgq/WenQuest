// WenQuest robot lab (第 212 轮，虚拟实验室样板二“机器人系统集成”): the WQ-CR5 at the factory's calibration cell, run from
// the WQ-TP teach pendant (robot.js + tpui.js) and the laser tracker's measuring software on this page.
//
//   WQROBOTLAB.boot({ scenario, glb })        scenario: labs/vlab/R16/machine_labs.yaml (via vlab/wqlab/machine_labs.py)
//
// The tracker's readings and the identification come from this computer's lab server, which computes them with the
// digital factory's own calibration model (factory/digital/sim/calib.py); this page never knows the robot's true errors.
(function (root) {
"use strict";
const { THREE, OrbitControls } = root.WQ3D;
const L3 = root.WQLAB3D;
const D2R = Math.PI / 180;
const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
const H = { "content-type": "application/json", "x-wqlab": "1" };
const post = (u, b) => fetch(u, { method: "POST", headers: H, body: JSON.stringify(b) }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const f3 = v => (v == null ? "—" : (+v).toFixed(3));

async function boot(D) {
  const S = D.scenario;
  const nominal = await fetch("/api/robot/nominal").then(r => r.json()).catch(() => null);
  const robot = new root.WQROBOT.Robot({ tool: [0, 0, 0], serial: S.serial });
  robot.setEstop(true);
  // ---------------- page
  const app = document.getElementById("app"); app.innerHTML = "";
  const left = el("div", "lab-left"), right = el("div", "lab-right rl-right"); app.append(left, right);
  const view = el("div", "lab-view"); left.appendChild(view);
  const hud = el("div", "lab-hud"); view.appendChild(hud);
  const bar = el("div", "lab-bar"); view.appendChild(bar);
  const taskBox = el("div", "lab-tasks"); left.appendChild(taskBox);
  const sw = el("div", "rl-switch"); right.appendChild(sw);
  const tpWrap = el("div", "rl-dev rl-tp"), trkWrap = el("div", "rl-dev rl-trk"); right.append(tpWrap, trkWrap);
  const tpHost = el("div", ""); tpWrap.appendChild(tpHost);
  [["tp", "示教器 WQ-TP"], ["trk", "跟踪仪电脑"]].forEach(([k, l]) => { const b = el("button", "rl-sw", l); b.dataset.k = k; b.onclick = () => show(k); sw.appendChild(b); });
  function show(k) { tpWrap.style.display = k === "tp" ? "" : "none"; trkWrap.style.display = k === "trk" ? "" : "none"; [...sw.children].forEach(b => b.classList.toggle("on", b.dataset.k === k)); fit(); }
  root.WQTPUI.mount(tpHost, robot, { onEvent: () => {} });

  // ---------------- tracker state and software
  const T = {
    state: "off", warm: 0, ball: "bath",            // off / warming / ready(需初始化) / tracking / lost;  ball: bath / tool / N1..N3
    k: 0, nests: {}, base: null, baseRes: null,
    poses: [], meas: [], ident: null, written: false, verify: null, verifyBefore: null, record: null, busy: "",
    faults: { beam: false, zeroJ: 0, zeroDeg: 0 },
  };
  const trk = el("div", "trk"); trkWrap.appendChild(trk);
  trk.innerHTML = `<div class="trk-head"><b>问渠测量</b><span>激光跟踪仪 · 机器人标定</span><span id="tS" class="trk-st"></span></div>
    <div class="trk-body">
      <section><h4>1 跟踪仪</h4><div class="trk-row"><button id="tOn">开机</button><button id="tInit">鸟巢初始化</button><span id="tWarm" class="trk-dim"></span></div></section>
      <section><h4>2 基座坐标系（三个基准座）</h4><div class="trk-row" id="tNests"></div>
        <div class="trk-row"><button id="tFit">拟合基座坐标系</button><span id="tFitR" class="trk-dim"></span></div></section>
      <section><h4>3 靶球</h4><div class="trk-row"><button id="tToTool">装到机器人工具座</button><button id="tToBath">放回鸟巢</button><span id="tBall" class="trk-dim"></span></div></section>
      <section><h4>4 测量位姿</h4><div class="trk-row">个数 <select id="tN">${[6, 8, 12, 20, 30, 40, 50].map(n => `<option ${n === 30 ? "selected" : ""}>${n}</option>`).join("")}</select>
        <label><input type="radio" name="sp" value="full" checked>铺满工作空间</label><label><input type="radio" name="sp" value="cluster">集中在常用姿态附近</label>
        <button id="tGen">生成位姿</button><button id="tUseP">用示教器点位</button></div>
        <div class="trk-row"><button id="tRun" class="go">自动测量</button><button id="tStop">停止</button><span id="tProg" class="trk-dim"></span></div></section>
      <section><h4>5 辨识与补偿</h4><div class="trk-row"><button id="tId">辨识 24 个参数</button><button id="tWrite">写入控制器</button><span id="tIdR" class="trk-dim"></span></div>
        <div id="tTab"></div></section>
      <section><h4>6 验证（另取 20 个位姿）</h4><div class="trk-row"><button id="tVer" class="go">自动验证</button><span id="tVerR" class="trk-dim"></span></div></section>
      <section><h4>7 标定记录</h4><div class="trk-row"><button id="tRec">生成并保存标定记录</button></div><div id="tRecV"></div></section>
    </div><div class="trk-msg" id="tMsg"></div>`;
  const $ = id => trk.querySelector("#" + id);
  const msg = (t, bad) => { $("tMsg").textContent = t; $("tMsg").classList.toggle("bad", !!bad); };
  const nestsBox = $("tNests");
  Object.keys(nominal ? nominal.nests : { N1: 0, N2: 0, N3: 0 }).forEach(n => { const b = el("button", "", `靶球放 ${n} 测一点`); b.onclick = () => measureNest(n); nestsBox.appendChild(b); });

  $("tOn").onclick = () => { if (T.state === "off") { T.state = "warming"; T.warm = 0; msg("预热中：激光器和测角要热稳定（真机约 30 分钟，这里 30 秒）"); } };
  $("tInit").onclick = () => {
    if (T.state === "warming") return msg("还在预热", true);
    if (T.state === "off") return msg("先开机", true);
    if (T.ball !== "bath") return msg("初始化要把靶球放回鸟巢（跟踪仪上的球座）", true);
    if (T.faults.beam) return msg("光路被挡：初始化失败（老师注入了断光故障，排除后再试）", true);
    T.state = "tracking"; msg("已初始化：光束锁住靶球，开始跟踪");
  };
  $("tToTool").onclick = () => { if (T.state === "tracking") { T.ball = "tool"; msg("靶球装到工具座：光束跟着靶球走，别让机器人挡住光路"); } else msg("跟踪仪没在跟踪：先初始化", true); };
  $("tToBath").onclick = () => { T.ball = "bath"; if (T.state === "lost") T.state = "ready"; msg("靶球放回鸟巢"); };
  async function read(fn) {
    if (T.state !== "tracking") throw new Error(T.state === "lost" ? "断光：靶球放回鸟巢重新初始化" : "跟踪仪没在跟踪");
    if (T.faults.beam) { T.state = "lost"; throw new Error("断光：光束丢了靶球。查光路，靶球放回鸟巢重新初始化"); }
    return fn();
  }
  async function measureNest(n) {
    try {
      T.ball = n;
      const r = await read(() => post("/api/robot/nest", { nest: n, k: T.k++ }));
      T.nests[n] = r.tracker_mm; T.base = null;
      msg(`${n}：${r.tracker_mm.map(v => v.toFixed(3)).join(", ")}（跟踪仪坐标）`);
    } catch (e) { msg(String(e.message), true); }
  }
  $("tFit").onclick = () => {
    const names = Object.keys(nominal.nests);
    if (!names.every(n => T.nests[n])) return msg("三个基准座都要测", true);
    const fitR = fitFrame(names.map(n => nominal.nests[n]), names.map(n => T.nests[n]));
    T.base = fitR; T.baseRes = fitR.rms;
    msg(`基座坐标系已建立：拟合残差 ${fitR.rms.toFixed(4)} mm`);
  };
  const toBase = p => { const R = T.base.R, t = T.base.t; return [0, 1, 2].map(i => R[i][0] * p[0] + R[i][1] * p[1] + R[i][2] * p[2] + t[i]); };
  $("tGen").onclick = async () => {
    const n = +$("tN").value, sp = trk.querySelector("[name=sp]:checked").value;
    const r = await post("/api/robot/poses", { serial: S.serial, n, spread: sp });
    T.poses = r.poses; T.meas = []; T.ident = null; T.spread = sp;
    msg(`生成 ${n} 个位姿（${sp === "full" ? "铺满工作空间" : "集中在常用姿态附近 ±10°"}）`);
  };
  $("tUseP").onclick = () => { const ps = Object.values(robot.points).map(p => p.q); if (ps.length < 6) return msg("示教器里至少要有 6 个点位", true); T.poses = ps; T.meas = []; T.ident = null; T.spread = "taught"; msg(`用示教器的 ${ps.length} 个点位`); };
  let stopReq = false;
  $("tStop").onclick = () => { stopReq = true; robot.hold(); };
  async function goAndRead(q) {
    if (robot.mode !== "AUTO") throw new Error("自动测量要把示教器钥匙转到 AUTO");
    const why = robot.canMove(); if (why) throw new Error(root.WQROBOT.ALARMS[why]);
    if (!robot.moveTo(q, "J", 40)) throw new Error("机器人到不了这个位姿");
    while (robot.motion) { await sleep(40); if (stopReq) throw new Error("已停止"); if (robot.alarm) throw new Error(robot.alarms[0].text); }
    await sleep(350);                                   // settle before reading
    if (T.ball !== "tool") throw new Error("靶球不在工具座上");
    const r = await read(() => post("/api/robot/measure", { serial: S.serial, q: robot.q, k: T.k++, zero: T.faults.zeroJ ? [T.faults.zeroJ, T.faults.zeroDeg] : null }));
    if (!T.base) throw new Error("还没建基座坐标系：读数没法换到机器人坐标");
    return toBase(r.tracker_mm);
  }
  $("tRun").onclick = async () => {
    if (!T.poses.length) return msg("先生成位姿", true);
    stopReq = false; T.meas = []; T.busy = "measure";
    try {
      for (let i = 0; i < T.poses.length; i++) {
        $("tProg").textContent = `测量 ${i + 1} / ${T.poses.length}`;
        const m = await goAndRead(T.poses[i]);          // read first: the joint angles are those at the reading
        T.meas.push({ q: robot.q.slice(), m });
      }
      msg(`测完 ${T.meas.length} 个位姿`);
    } catch (e) { msg(String(e.message), true); }
    T.busy = "";
  };
  $("tId").onclick = async () => {
    if (T.meas.length < 6) return msg("先测量（至少 6 个位姿）", true);
    const r = await post("/api/robot/identify", { Q: T.meas.map(x => x.q), M: T.meas.map(x => x.m), tool: robot.tool });
    if (r.status !== "ok") return msg(r.text, true);
    T.ident = r; T.written = false;
    msg(`辨识完成：条件数 ${r.cond}（越小越好；位姿少、太集中会变大），分得开的参数组合 ${r.rank} / ${r.params}`);
  };
  $("tWrite").onclick = () => { if (!T.ident) return msg("先辨识", true); robot.model = T.ident.p.map((v, i) => (i % 4 === 1 || i % 4 === 2 ? v * 1000 : v)); T.written = true; /* the controller keeps lengths in mm */ robot.emit(); msg("补偿已写入控制器：示教器“设置”页显示“已写入标定补偿”"); };
  $("tVer").onclick = async () => {
    stopReq = false; T.busy = "verify";
    try {
      const V = (await post("/api/robot/verify_poses", { serial: S.serial })).poses;
      const M = [];
      for (let i = 0; i < V.length; i++) { $("tVerR").textContent = `验证 ${i + 1} / ${V.length}`; M.push(await goAndRead(V[i])); }
      T.verifyBefore = await post("/api/robot/verify", { serial: S.serial, M, p: null, tool: robot.tool });
      const pSI = robot.model ? robot.model.map((v, i) => (i % 4 === 1 || i % 4 === 2 ? v / 1000 : v)) : null;   // what the controller holds, in SI
      T.verify = await post("/api/robot/verify", { serial: S.serial, M, p: pSI, tool: robot.tool });
      msg(T.verify.pass ? "验证合格" : `验证不合格：标定后平均误差 ${T.verify.mean_mm} mm > ${T.verify.limit_mm} mm`, !T.verify.pass);
    } catch (e) { msg(String(e.message), true); }
    T.busy = "";
  };
  $("tRec").onclick = () => {
    if (!T.verify) return msg("先验证", true);
    T.record = {
      "出厂编号": S.serial, "产品": "WQ-CR5", "工位": "整机标定工位 CAL", "位姿数": T.meas.length,
      "位姿分布": { full: "铺满工作空间", cluster: "集中", taught: "示教点位" }[T.spread] || "—",
      "条件数": T.ident ? T.ident.cond : null, "标定前（验证 20 个位姿）平均 mm": T.verifyBefore.mean_mm, "标定前最大 mm": T.verifyBefore.max_mm,
      "标定后平均 mm": T.verify.mean_mm, "标定后最大 mm": T.verify.max_mm, "上限 mm": T.verify.limit_mm, "判定": T.verify.pass ? "合格" : "不合格",
      "参数偏差": T.ident ? T.ident.table : [], "日期": new Date().toISOString().slice(0, 10),
    };
    post(`/api/records/${S.item}`, { scene: S.id, task: "record", values: T.record, at: new Date().toISOString(), complete: !!T.verify.pass }).catch(() => {});
    msg("标定记录已保存到本机实验记录");
  };

  function fitFrame(A0, B0) {   // base points A ↔ tracker points B: find R, t with A ≈ R·B + t (Kabsch)
    // three nests lie in a plane: add the plane normal (same length on both sides) so the covariance has full rank
    const nrm = P => { const u = [0, 1, 2].map(i => P[1][i] - P[0][i]), v = [0, 1, 2].map(i => P[2][i] - P[0][i]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...n) || 1;
      return [0, 1, 2].map(i => P[0][i] + n[i] / L * 200); };
    const A = [...A0, nrm(A0)], B = [...B0, nrm(B0)];
    const ca = [0, 1, 2].map(i => A.reduce((s, p) => s + p[i], 0) / A.length), cb = [0, 1, 2].map(i => B.reduce((s, p) => s + p[i], 0) / B.length);
    const Hm = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    A.forEach((a, k) => { const b = B[k]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) Hm[i][j] += (b[i] - cb[i]) * (a[j] - ca[j]); });
    const R = kabsch(Hm);
    const t = [0, 1, 2].map(i => ca[i] - (R[i][0] * cb[0] + R[i][1] * cb[1] + R[i][2] * cb[2]));
    const rms = Math.sqrt(A0.reduce((s, a, k) => { const b = B[k]; const p = [0, 1, 2].map(i => R[i][0] * b[0] + R[i][1] * b[1] + R[i][2] * b[2] + t[i]); return s + (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2 + (p[2] - a[2]) ** 2; }, 0) / A0.length);
    return { R, t, rms };
  }

  // ---------------- 3D
  const R3 = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R3.setPixelRatio(Math.min(2, root.devicePixelRatio || 1)); R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap;
  R3.toneMapping = THREE.ACESFilmicToneMapping; R3.outputColorSpace = THREE.SRGBColorSpace;
  view.insertBefore(R3.domElement, hud);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfd5db); scene.fog = new THREE.Fog(0xcfd5db, 9, 22);
  scene.environment = L3.roomEnv(R3);
  const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(-3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 0.5, far: 14 }); sun.shadow.bias = -0.0004;
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.35), L3.factoryFloor(-0.73, [-1.4, 1.4, 2.6, -1.4]));
  const cam = new THREE.PerspectiveCamera(32, 1, 0.02, 60);
  const ctl = new OrbitControls(cam, R3.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.49;
  const VIEWS = { 全景: [[-3.0, 1.6, 3.9], [0.6, 0.15, 0.0]], 机器人: [[-0.95, 0.55, 1.05], [-0.1, 0.3, 0.05]], 跟踪仪: [[0.55, 1.0, 0.75], [1.8, 0.75, 0.9]], 示教: [[-1.6, 0.6, 0.9], [-0.4, 0.1, 0.1]] };
  const setView = k => { const [e, t] = VIEWS[k]; cam.position.set(...e); ctl.target.set(...t); ctl.update(); };
  const world = new THREE.Group(); world.rotation.x = -Math.PI / 2; scene.add(world);
  const G = {}; ["base", "link1", "link2", "link3", "link4", "link5", "link6", "smr", "stand", "ctrl", "trk_base", "trk_yoke", "trk_head"].forEach(k => G[k] = new THREE.Group());
  const mats = {};
  for (const o of L3.parseGLB(D.glb)) {
    const [g] = o.name.split("__");
    let m = o.material;
    if (["body", "module", "cap", "iron", "tripod"].includes(m.name)) m = mats[m.name] || (mats[m.name] = Object.assign(new THREE.MeshPhysicalMaterial({ color: m.color, metalness: m.metalness, roughness: m.roughness, clearcoat: 0.6, clearcoatRoughness: 0.2 }), { name: m.name }));
    else if (m.name === "ring") m = mats.ring || (mats.ring = new THREE.MeshStandardMaterial({ color: m.color, emissive: m.color, emissiveIntensity: 0.9, roughness: 0.3 }));
    else m = mats[m.name] || (mats[m.name] = m);
    const mesh = new THREE.Mesh(o.geometry, m); mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.part = o.name.split("__")[1];
    (G[g] || G.stand).add(mesh);
  }
  for (const k of ["base", "stand", "ctrl", "trk_base"]) world.add(G[k]);
  for (let i = 1; i <= 6; i++) { G["link" + i].matrixAutoUpdate = false; world.add(G["link" + i]); }
  G.smr.matrixAutoUpdate = false; world.add(G.smr);
  const ballMesh = G.smr.children.find(m => m.userData.part === "ball");
  const looseBall = new THREE.Mesh(new THREE.SphereGeometry(0.01905, 32, 16), ballMesh ? ballMesh.material : new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.1 }));
  world.add(looseBall);
  // tracker: yoke turns about z through the head centre, head tilts
  const TX = 1.8, TY = -0.9, TZ = 0.87;
  const pivotY = new THREE.Group(); pivotY.position.set(TX, TY, 0); world.add(pivotY);
  G.trk_yoke.position.set(-TX, -TY, 0); pivotY.add(G.trk_yoke);
  const pivotH = new THREE.Group(); pivotH.position.set(0, 0, TZ); pivotY.add(pivotH);
  G.trk_head.position.set(-TX, -TY, -TZ); pivotH.add(G.trk_head);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 1, 8), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.85 }));
  world.add(beam);
  // nests on the stand top
  const nestMat = new THREE.MeshStandardMaterial({ color: 0x2b3035, metalness: 0.5, roughness: 0.4 });
  const nestPos = {};
  for (const [n, p] of Object.entries(nominal ? nominal.nests : {})) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 24), nestMat); c.rotation.x = Math.PI / 2; c.position.set(p[0] / 1000, p[1] / 1000, 0.006); world.add(c);
    nestPos[n] = [p[0] / 1000, p[1] / 1000, 0.012 + 0.01905];
  }
  const bath = nominal ? nominal.bird_bath.map(v => v / 1000) : [1.68, -0.84, 0.61];
  const bathMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.03, 24), nestMat); bathMesh.rotation.x = Math.PI / 2; bathMesh.position.set(bath[0], bath[1], bath[2] - 0.034); world.add(bathMesh);

  const DH = root.WQROBOT.NOMINAL;
  function pose() {
    let M = new THREE.Matrix4();
    for (let i = 0; i < 6; i++) {
      const F = M.clone().multiply(new THREE.Matrix4().makeRotationZ(robot.q[i] * D2R));
      G["link" + (i + 1)].matrix.copy(F);
      if (i === 5) G.smr.matrix.copy(F);
      const [a, al, d] = DH[i];
      M = F.multiply(new THREE.Matrix4().makeTranslation(0, 0, d / 1000)).multiply(new THREE.Matrix4().makeTranslation(a / 1000, 0, 0)).multiply(new THREE.Matrix4().makeRotationX(al));
    }
    G.smr.visible = T.ball === "tool";
    let bp;
    if (T.ball === "tool") { bp = new THREE.Vector3(0.05, 0, 0.19).applyMatrix4(G.link6.matrix); looseBall.visible = false; }
    else { const p = T.ball === "bath" ? bath : nestPos[T.ball]; bp = new THREE.Vector3(...p); looseBall.visible = true; looseBall.position.copy(bp); }
    const dx = bp.x - TX, dy = bp.y - TY, dz = bp.z - TZ;
    pivotY.rotation.z = Math.atan2(dy, dx) - Math.PI;
    pivotH.rotation.y = -Math.atan2(dz, Math.hypot(dx, dy));
    const on = T.state === "tracking" && !T.faults.beam;
    beam.visible = on;
    if (on) { const Lb = Math.hypot(dx, dy, dz); beam.scale.set(1, Lb, 1); beam.position.set((TX + bp.x) / 2, (TY + bp.y) / 2, (TZ + bp.z) / 2); beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()); }
  }

  for (const k of Object.keys(VIEWS)) { const b = el("button", "vb", k); b.onclick = () => setView(k); bar.appendChild(b); }
  const bt = el("button", "vb", "老师：注入故障"); bar.appendChild(bt);
  const dlg = el("dialog", "lab-docs", `<form method="dialog"><button class="x">关闭</button></form><h2>老师：注入故障</h2>
    <p><label><input type="checkbox" id="fBeam"> 跟踪仪断光（光路被挡，读数中断，要回鸟巢重新初始化）</label></p>
    <p><label>编码器零位丢失：关节 <select id="fJ"><option value="0">无</option>${[1, 2, 3, 4, 5, 6].map(j => `<option>${j}</option>`).join("")}</select> 偏 <input id="fDeg" value="0.5" size="4"> °（装配后撞过一次，零位变了）</label></p>`);
  document.body.appendChild(dlg);
  bt.onclick = () => dlg.showModal();
  dlg.querySelector("#fBeam").onchange = e => { T.faults.beam = e.target.checked; if (T.faults.beam && T.state === "tracking") T.state = "lost"; };
  dlg.querySelector("#fJ").onchange = e => { T.faults.zeroJ = +e.target.value; T.faults.zeroDeg = +dlg.querySelector("#fDeg").value || 0; };
  dlg.querySelector("#fDeg").onchange = e => { T.faults.zeroDeg = +e.target.value || 0; };
  const docs = el("dialog", "lab-docs", `<form method="dialog"><button class="x">关闭</button></form>${S.docs || ""}`); document.body.appendChild(docs);
  const bd = el("button", "vb", "工艺资料"); bd.onclick = () => docs.showModal(); bar.appendChild(bd);

  // ---------------- tasks
  const st = { done: {} };
  const CH = {
    ready: () => !robot.estop && !robot.alarm && robot.servo,
    trk: () => T.state === "tracking",
    base: () => T.base && T.baseRes < 0.05,
    ball: () => T.ball === "tool",
    tool: () => nominal && robot.tool.every((v, i) => Math.abs(v - nominal.tool_mm[i]) < 0.01),
    poses: () => T.poses.length >= 6,
    meas: () => T.meas.length >= 6 && T.meas.length === T.poses.length,
    ident: () => !!T.ident,
    write: () => T.written,
    verify: () => T.verify && T.verify.pass,
    record: () => T.record && T.record["判定"] === "合格",
  };
  function drawTasks() {
    const cur = S.tasks.findIndex(t => !st.done[t.id]), n = S.tasks.filter(t => st.done[t.id]).length;
    taskBox.innerHTML = `<h3>${S.title}<span>${n} / ${S.tasks.length}</span></h3><ol>` + S.tasks.map((t, i) => `<li class="${st.done[t.id] ? "done" : i === cur ? "cur" : ""}"><b>${t.text}</b>${i === cur ? `<small>${t.hint || ""}</small>` : ""}</li>`).join("") + "</ol>";
  }
  drawTasks();
  function evalTasks() {
    let ch = false;
    for (const t of S.tasks) if (!st.done[t.id] && CH[t.check] && CH[t.check]()) { st.done[t.id] = true; ch = true; post(`/api/records/${S.item}`, { scene: S.id, task: t.id, text: t.text, at: new Date().toISOString(), complete: S.tasks.every(x => st.done[x.id]) }).catch(() => {}); }
    if (ch) drawTasks();
  }

  // ---------------- loop
  function fit() {
    const w = view.clientWidth, h = view.clientHeight; R3.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const tp = tpHost.firstChild; if (tp) { const k = Math.min((right.clientWidth - 20) / 1030, (right.clientHeight - 60) / 760); tpHost.style.transform = `scale(${k})`; }
  }
  addEventListener("resize", fit); show("tp"); fit(); setView(S.view || "全景");
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (T.state === "warming") { T.warm += dt; if (T.warm >= 30) { T.state = "ready"; msg("预热完成：把靶球放在鸟巢里，按“鸟巢初始化”"); } }
    pose();
    const stName = { off: "关机", warming: `预热 ${Math.floor(T.warm)} / 30 s`, ready: "待初始化", tracking: "跟踪中", lost: "断光" }[T.state];
    $("tS").textContent = stName; $("tS").className = "trk-st " + T.state;
    $("tWarm").textContent = T.state === "warming" ? `预热 ${Math.floor(T.warm)} / 30 s` : "";
    $("tBall").textContent = { bath: "靶球在鸟巢", tool: "靶球在机器人工具座" }[T.ball] || `靶球在基准座 ${T.ball}`;
    nestsBox.querySelectorAll("button").forEach((b, i) => b.classList.toggle("ok", !!T.nests[Object.keys(nominal.nests)[i]]));
    $("tFitR").textContent = T.base ? `残差 ${T.baseRes.toFixed(4)} mm` : "";
    if (T.busy !== "measure") $("tProg").textContent = T.meas.length ? `已测 ${T.meas.length} / ${T.poses.length}` : (T.poses.length ? `${T.poses.length} 个位姿待测` : "");
    $("tIdR").textContent = T.ident ? `条件数 ${T.ident.cond} · 秩 ${T.ident.rank}/${T.ident.params} · 拟合残差 ${f3(T.ident.fit_before_mm)} → ${f3(T.ident.fit_after_mm)} mm${T.written ? " · 已写入" : ""}` : "";
    if (T.ident && !$("tTab").dataset.ok) { $("tTab").dataset.ok = 1; $("tTab").innerHTML = `<table class="trk-t"><tr><th>关节</th><th>零位 Δθ °</th><th>偏距 Δd mm</th><th>杆长 Δa mm</th><th>扭角 Δα °</th></tr>${T.ident.table.map(r => `<tr><td>${r.joint}</td><td>${r.dtheta_deg}</td><td>${r.dd_mm}</td><td>${r.da_mm}</td><td>${r.dalpha_deg}</td></tr>`).join("")}</table>`; }
    if (!T.ident) { $("tTab").innerHTML = ""; delete $("tTab").dataset.ok; }
    if (T.busy !== "verify") $("tVerR").textContent = T.verify ? `标定前 ${f3(T.verifyBefore.mean_mm)} mm（最大 ${f3(T.verifyBefore.max_mm)}）→ 标定后 ${f3(T.verify.mean_mm)} mm（最大 ${f3(T.verify.max_mm)}）· ${T.verify.pass ? "合格" : "不合格"}（≤ ${T.verify.limit_mm}）` : "";
    $("tRecV").innerHTML = T.record ? `<table class="trk-t">${Object.entries(T.record).filter(([k]) => k !== "参数偏差").map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table>` : "";
    const c = robot.tcp();
    hud.innerHTML = `<div><b>${S.serial}</b> · WQ-CR5</div><div>${robot.mode} · ${robot.servo ? "伺服 ON" : "伺服 OFF"}${robot.alarm ? ` · <span class="bad">${robot.alarms[0].code}</span>` : ""}</div>
      <div>工具点 ${c.x.toFixed(1)}, ${c.y.toFixed(1)}, ${c.z.toFixed(1)} mm</div><div>跟踪仪：${stName}${T.busy ? ` · <span class="busy">${T.busy === "measure" ? "测量中" : "验证中"}</span>` : ""}</div>`;
    ctl.update(); R3.render(scene, cam);
    evalTasks();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  root.WQLAB = { robot, T, setView, st };
  return root.WQLAB;
}

function kabsch(Hm) {    // rotation from the 3×3 covariance (polar decomposition by Newton iteration on Hᵀ, sign-corrected)
  let X = [[Hm[0][0], Hm[1][0], Hm[2][0]], [Hm[0][1], Hm[1][1], Hm[2][1]], [Hm[0][2], Hm[1][2], Hm[2][2]]];   // Hᵀ
  for (let it = 0; it < 60; it++) {
    const inv = inv3(X); if (!inv) break;
    const Y = X.map((r, i) => r.map((v, j) => 0.5 * (v + inv[j][i])));
    const d = Y.reduce((s, r, i) => s + r.reduce((t, v, j) => t + Math.abs(v - X[i][j]), 0), 0);
    X = Y; if (d < 1e-13) break;
  }
  if (det3(X) < 0) X = X.map(r => r.map(v => -v));      // three non-collinear nests: a proper rotation
  return X;
}
function det3(m) { return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]); }
function inv3(m) {
  const d = det3(m); if (Math.abs(d) < 1e-15) return null;
  return [[(m[1][1] * m[2][2] - m[1][2] * m[2][1]) / d, (m[0][2] * m[2][1] - m[0][1] * m[2][2]) / d, (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / d],
    [(m[1][2] * m[2][0] - m[1][0] * m[2][2]) / d, (m[0][0] * m[2][2] - m[0][2] * m[2][0]) / d, (m[0][2] * m[1][0] - m[0][0] * m[1][2]) / d],
    [(m[1][0] * m[2][1] - m[1][1] * m[2][0]) / d, (m[0][1] * m[2][0] - m[0][0] * m[2][1]) / d, (m[0][0] * m[1][1] - m[0][1] * m[1][0]) / d]];
}

root.WQROBOTLAB = { boot, kabsch };
})(typeof window !== "undefined" ? window : globalThis);
