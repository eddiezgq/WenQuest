// WenQuest CNC machine lab (第 210 轮，虚拟实验室“数控与 CAM”): the 3D machine (WQ-5AX, the same machine file as
// WenQuest CAM's EX-5AX-AC), driven by the example CNC controller (cnc.js) and its operator panel (cncui.js).
//
//   WQCNCLAB.start({ scenario, glb, api })      scenario: see vlab/wqlab/machine_labs.py
//
// What the 3D view adds to the controller: doors and interlock, the tool in the spindle, the tool setter, the Z setter
// and the edge finder with their lamps and dials, touching and crashing in manual operation, the workpiece and its
// material removal from the whole-machine simulation, the pendant screen showing the same picture as the panel, and a
// transparent shell to see inside.
(function (root) {
"use strict";
const { THREE, OrbitControls } = root.WQ3D;
const D2R = Math.PI / 180;

function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

async function start(opt) {
  const S = opt.scenario;
  const c = new root.WQCNC.Controller();
  const app = document.getElementById("app");
  app.innerHTML = "";
  const left = el("div", "lab-left"), right = el("div", "lab-right");
  app.append(left, right);
  const view = el("div", "lab-view"); left.appendChild(view);
  const hud = el("div", "lab-hud"); view.appendChild(hud);
  const bar = el("div", "lab-bar"); view.appendChild(bar);
  const taskBox = el("div", "lab-tasks"); left.appendChild(taskBox);
  const panelWrap = el("div", "lab-panel"); right.appendChild(panelWrap);
  const panelHost = el("div", ""); panelWrap.appendChild(panelHost);

  const st = { done: {}, events: [] };
  // ---------------- controller, programs and the "truth" of this setup
  for (const p of S.programs || []) c.addProgram(p.text, p.opts || {});
  Object.assign(c, S.controller || {});
  c.camHook = (job, entries) => fetch(`${opt.api || ""}/api/cam/run/${job.job}`, {
    method: "POST", headers: { "content-type": "application/json", "x-wqlab": "1" }, body: JSON.stringify(entries) })
    .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then(res => { camRes = res; buildStockSnaps(res); return res; });
  const ui = root.WQCNCUI.mount(panelHost, c, { onEvent: ev => onCnc(ev) });

  // ---------------- 3D scene
  const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0; R.outputColorSpace = THREE.SRGBColorSpace;
  view.insertBefore(R.domElement, hud);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xcfd5db);
  scene.fog = new THREE.Fog(0xcfd5db, 9, 22);
  scene.environment = roomEnv(R);
  const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(-3, 6, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3.5, right: 3.5, top: 3.5, bottom: -3.5, near: 0.5, far: 14 }); sun.shadow.bias = -0.0004;
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x8a8f96, 0.35));
  scene.add(factoryFloor());
  const cam = new THREE.PerspectiveCamera(32, 1, 0.02, 60);
  const ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.49;
  const VIEWS = { 全景: [[-3.6, 1.2, 5.2], [0.35, 0.15, -0.2]], 操作位: [[0.25, 0.7, 2.3], [0.0, 0.05, 0]], 主轴: [[-0.45, 0.32, 0.9], [0, 0.02, 0]], 侧面: [[3.4, 1.2, 1.2], [0.1, 0.1, 0]] };
  let follow = false;
  const tipWorld = () => { const q = c.playQ && c.exec && c.exec.play ? c.playQ : c.camQ(); const L = T.tools[c.tool]?.L || 0;
    return new THREE.Vector3(q.X / 1000, (T.gauge + q.Z - L) / 1000, -q.Y / 1000); };     // machine (x, y, z) → three (x, z, −y)
  const setView = k => {
    follow = k === "主轴";
    if (follow) { const p = tipWorld(); ctl.target.copy(p); cam.position.set(p.x - 0.22, p.y + 0.12, p.z + 0.62); ctl.update(); return; }
    const [e, t] = VIEWS[k]; cam.position.set(...e); ctl.target.set(...t); ctl.update();
  };
  const T = S.truth;                                  // where things really are (mm, CAM frame on the table)

  const world = new THREE.Group(); world.rotation.x = -Math.PI / 2; scene.add(world);   // machine Z up → three.js Y up; units m
  const G = {}; ["base", "shell", "door_l", "door_r", "xslide", "yram", "head", "cradle", "table"].forEach(k => G[k] = new THREE.Group());
  const mats = {};
  for (const o of parseGLB(opt.glb)) {
    const [g, part] = o.name.split("__");
    const m = new THREE.Mesh(o.geometry, upgrade(o.material, mats));
    m.castShadow = m.receiveShadow = !m.material.transparent;
    m.userData.part = part;
    (G[g] || G.base).add(m);
  }
  // kinematics: work side base → A (about X through (0,0,−100) mm) → C (about Z); tool side X → Y → Z
  const aPivot = new THREE.Group(); aPivot.position.set(0, 0, -0.1); const aRot = new THREE.Group(); aPivot.add(aRot);
  const cRot = new THREE.Group(); cRot.position.set(0, 0, 0.1); aRot.add(cRot);
  G.cradle.position.set(0, 0, 0.1); aRot.add(G.cradle); G.table.position.set(0, 0, -0.1); cRot.add(G.table);
  const xs = new THREE.Group(), yr = new THREE.Group(), zh = new THREE.Group();
  xs.add(G.xslide); yr.add(G.yram); zh.add(G.head);
  world.add(G.base, G.shell, G.door_l, G.door_r, aPivot, xs, yr, zh);
  const inl = new THREE.PointLight(0xfff4e0, 5, 3, 1.6); inl.position.set(0, 0.2, 1.2); world.add(inl);

  // pendant screen: the same canvas as the panel
  const scrMesh = G.shell.children.find(m => m.userData.part === "pendant_screen");
  const scrTex = new THREE.CanvasTexture(ui.screenCanvas); scrTex.colorSpace = THREE.SRGBColorSpace; scrTex.anisotropy = 8;
  if (scrMesh) {
    scrMesh.geometry.computeBoundingBox(); const bb = scrMesh.geometry.boundingBox;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(bb.max.x - bb.min.x, bb.max.z - bb.min.z), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false }));
    pl.rotation.x = Math.PI / 2; pl.position.set((bb.min.x + bb.max.x) / 2, bb.min.y - 0.0006, (bb.min.z + bb.max.z) / 2);
    G.shell.add(pl);
  }

  // ---------------- workpiece side (table frame, mm → m)
  const mm = v => v / 1000;
  const M = {
    fix: new THREE.MeshStandardMaterial({ color: 0x59616b, metalness: 0.6, roughness: 0.45 }),
    stock: new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: 0xbcc2c8, metalness: 0.9, roughness: 0.3 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x2b3035, metalness: 0.5, roughness: 0.5 }),
    holder: new THREE.MeshStandardMaterial({ color: 0x3d434a, metalness: 0.85, roughness: 0.35 }),
    carbide: new THREE.MeshStandardMaterial({ color: 0x9aa3ab, metalness: 0.9, roughness: 0.25 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc0281e, metalness: 0.2, roughness: 0.4 }),
    lampOff: new THREE.MeshStandardMaterial({ color: 0x3a2a10, roughness: 0.4 }),
    lampOn: new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff9a00, emissiveIntensity: 2.5 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xe8b81a, metalness: 0.2, roughness: 0.45 }),
  };
  const box = (b, m) => { const g = new THREE.Mesh(new THREE.BoxGeometry(mm(b[3] - b[0]), mm(b[4] - b[1]), mm(b[5] - b[2])), m); g.position.set(mm(b[0] + b[3]) / 2, mm(b[1] + b[4]) / 2, mm(b[2] + b[5]) / 2); g.castShadow = g.receiveShadow = true; return g; };
  const cyl = (r0, r1, z0, z1, m, seg = 48) => { const g = new THREE.Mesh(new THREE.CylinderGeometry(mm(r1), mm(r0), mm(z1 - z0), seg), m); g.rotation.x = Math.PI / 2; g.position.z = mm(z0 + z1) / 2; g.castShadow = true; return g; };
  const work = new THREE.Group(); G.table.add(work);
  for (const f of T.fixtures) work.add(box(f, M.fix));
  const stockInit = box(T.stock, M.stock); work.add(stockInit);
  let stockMesh = stockInit, stockSnaps = [], camRes = null;
  // tool setter on the cradle (moves with A): base + body + spring plunger with a lamp
  const setter = new THREE.Group(); G.cradle.add(setter);
  const ts = T.toolSetter; setter.position.set(mm(ts.x), mm(ts.y), 0);
  setter.add(cyl(32, 32, ts.base, ts.base + 12, M.dark), cyl(18, 18, ts.base + 12, ts.top - 8, M.yellow), cyl(10, 10, ts.top - 8, ts.top, M.steel));
  const tsLamp = cyl(5, 5, ts.top - 30, ts.top - 22, M.lampOff); tsLamp.position.x = mm(19); setter.add(tsLamp);
  // Z setter (50 mm, dial on the side), placed on the stock by a button
  const zset = new THREE.Group(); zset.visible = false; work.add(zset);
  const zs = T.zSetter; zset.position.set(mm(zs.x), mm(zs.y), 0);
  zset.add(cyl(25, 25, zs.base, zs.top - 6, M.dark), cyl(14, 14, zs.top - 6, zs.top, M.steel));
  const zsLamp = cyl(4, 4, zs.base + 20, zs.base + 28, M.lampOff); zsLamp.position.x = mm(26); zset.add(zsLamp);

  // tool in the spindle (head group, tip at gauge − L along −Z)
  const toolG = new THREE.Group(); G.head.add(toolG);
  function buildTool(n) {
    toolG.clear();
    const t = T.tools[n]; if (!t) return;
    const g0 = T.gauge, L = t.L;
    toolG.add(cyl(31, 22, g0 - 60, g0, M.holder), cyl(22, 18, g0 - 95, g0 - 60, M.holder));
    if (t.kind === "edge") {
      toolG.add(cyl(5, 5, g0 - L + 10, g0 - 95, M.steel));
      const ball = new THREE.Mesh(new THREE.SphereGeometry(mm(5), 32, 16), M.red); ball.position.z = mm(g0 - L + 5); toolG.add(ball);
      toolG.userData.lamp = cyl(7, 7, g0 - 90, g0 - 80, M.lampOff); toolG.add(toolG.userData.lamp);
    } else {
      toolG.add(cyl(t.d / 2, t.d / 2, g0 - L + t.flute, g0 - 95, M.steel), cyl(t.d / 2, t.d / 2, g0 - L, g0 - L + t.flute, M.carbide, 12));
    }
  }
  let toolShown = null;

  // doors, shell transparency
  const shellMeshes = []; for (const k of ["shell", "door_l", "door_r"]) G[k].traverse(m => { if (m.isMesh && m.userData.part !== "pendant_screen" && !String(m.userData.part).startsWith("pendant") && !["knob_0", "knob_1", "knob_2", "estop", "estop_ring", "mpg", "mpg_wheel", "arm", "arm_pivot", "arm_drop"].includes(m.userData.part)) shellMeshes.push(m); });
  const ghost = new THREE.MeshPhysicalMaterial({ color: 0xbfd4e6, roughness: 0.2, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
  let xray = false, doorPos = 0;
  function setXray(on) {
    xray = on;
    for (const m of shellMeshes) {
      if (on) { m.userData.mat = m.userData.mat || m.material; m.material = ghost; m.castShadow = false; if (!m.userData.edge) { m.userData.edge = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 30), new THREE.LineBasicMaterial({ color: 0x5c7a96, transparent: true, opacity: 0.5 })); m.userData.edge.applyMatrix4(m.matrix); m.parent.add(m.userData.edge); } m.userData.edge.visible = true; }
      else if (m.userData.mat) { m.material = m.userData.mat; m.castShadow = !m.material.transparent; if (m.userData.edge) m.userData.edge.visible = false; }
    }
  }

  // ---------------- buttons on the view
  const btn = (label, fn, cls = "") => { const b = el("button", "vb " + cls, label); b.onclick = fn; bar.appendChild(b); return b; };
  for (const k of Object.keys(VIEWS)) btn(k, () => setView(k));
  const bX = btn("外壳透明", () => { setXray(!xray); bX.classList.toggle("on", xray); });
  const bD = btn("开门 / 关门", () => c.mcp("DOOR"));
  const bZ = btn("放上 Z 设定器", () => { zset.visible = !zset.visible; bZ.classList.toggle("on", zset.visible); });
  btn("工艺资料", () => docs.showModal ? docs.showModal() : docs.setAttribute("open", ""));
  const docs = el("dialog", "lab-docs", `<form method="dialog"><button class="x">关闭</button></form>${S.docs || ""}`); document.body.appendChild(docs);

  // ---------------- touching, lamps, dials, crashes (manual operation, A = 0)
  const tipCam = () => { const q = c.camQ(); const L = T.tools[c.tool]?.L || 0; return { x: q.X, y: q.Y, z: T.gauge + q.Z - L }; };
  const toTable = (p) => {      // machine frame → table frame (undo A about X through z = −100, then C about Z)
    const q = c.camQ(); const a = -(q.A || 0) * D2R, cc = -(q.C || 0) * D2R;
    let y = p.y, z = p.z + 100; [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; z -= 100;
    const x = p.x * Math.cos(cc) - y * Math.sin(cc); y = p.x * Math.sin(cc) + y * Math.cos(cc);
    return { x, y, z };
  };
  const sense = { ts: 0, zs: 0, ef: 0, efOn: false, crash: "" };
  function contacts() {
    sense.ts = 0; sense.zs = 0; sense.ef = 0; sense.efOn = false;
    if (!c.power || (c.exec && c.exec.play)) return;
    const q = c.camQ(); const tool = T.tools[c.tool]; if (!tool) return;
    const p = tipCam(), r = tool.kind === "edge" ? 5 : tool.d / 2;
    const tilted = Math.abs(q.A || 0) > 0.01;
    // tool setter (cradle frame: only A matters)
    if (!tilted) {
      const dx = p.x - ts.x, dy = p.y - ts.y;
      if (Math.hypot(dx, dy) < 10 + r * 0.6 && p.z <= ts.top) { sense.ts = ts.top - p.z; if (sense.ts > ts.stroke) crash("EX1002", "对刀仪"); }
    }
    const pt = toTable(p);
    if (!tilted && zset.visible) {
      const dx = pt.x - zs.x, dy = pt.y - zs.y;
      if (Math.hypot(dx, dy) < 14 + r * 0.6 && pt.z <= zs.top) { sense.zs = zs.top - pt.z; if (sense.zs > zs.stroke) crash("EX1002", "Z 设定器"); }
      else if (Math.hypot(dx, dy) < 25 + r && pt.z < zs.top - 6) crash("EX1003", "Z 设定器侧面");
    }
    // stock and fixtures (before machining; after the simulation has cut, the run is checked by WenQuest CAM)
    const solids = [{ b: T.stock, name: "毛坯" }, ...T.fixtures.map(b => ({ b, name: "夹具" }))];
    for (const s of solids) {
      const b = s.b;
      if (tool.kind === "edge") {
        const cz = pt.z + 5;      // ball centre
        const ex = Math.max(b[0] - pt.x, 0, pt.x - b[3]), ey = Math.max(b[1] - pt.y, 0, pt.y - b[4]), ez = Math.max(b[2] - cz, 0, cz - b[5]);
        const d = Math.hypot(ex, ey, ez);
        if (d < 5) { const pen = 5 - d; sense.ef = Math.max(sense.ef, pen); sense.efOn = true; if (pen > 1.5 || cz < b[5] - 5 && pen > 0.2 && ex === 0 && ey === 0) crash("EX1003", `寻边器压进${s.name}`); }
      } else if (pt.z < b[5] - 0.02 && pt.x > b[0] - r && pt.x < b[3] + r && pt.y > b[1] - r && pt.y < b[4] + r && pt.z > b[2] - 200) {
        crash("EX1003", `刀具撞进${s.name}`);
      }
    }
  }
  function crash(code, what) { if (c.alarm && c.alarms.some(a => a.code === code)) return; c.raise(code, what); flash(); }
  let flashT = 0; const flashEl = el("div", "lab-flash"); view.appendChild(flashEl);
  function flash() { flashT = 1.2; }

  // ---------------- stock snapshots from the simulation
  function buildStockSnaps(res) {
    stockSnaps = (res.stock || []).map(s => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(s.v.map(mm), 3)); g.setIndex(s.f); g.computeVertexNormals();
      const m = new THREE.Mesh(g, M.stock); m.castShadow = m.receiveShadow = true;
      const g54 = res.g54_entered || [0, 0, 0]; m.position.set(mm(g54[0]), mm(g54[1]), mm(g54[2]));
      return { after: s.after, mesh: m };
    });
  }
  function showStock(frameI) {
    let pick = null;
    if (stockSnaps.length) for (const s of stockSnaps) if (s.after <= frameI) pick = s;
    const want = pick ? pick.mesh : (c.parts > partsAtLoad && stockSnaps.length ? stockSnaps[stockSnaps.length - 1].mesh : stockInit);
    if (want !== stockMesh) { work.remove(stockMesh); work.add(want); stockMesh = want; }
  }
  let partsAtLoad = 0;

  // ---------------- tasks
  const tasks = S.tasks.map(t => ({ ...t, check: CHECKS[t.check] }));
  function drawTasks() {
    const curI = tasks.findIndex(t => !st.done[t.id]);
    const n = tasks.filter(t => st.done[t.id]).length;
    taskBox.innerHTML = `<h3>${S.title}<span>${n} / ${tasks.length}</span></h3><ol>` + tasks.map((t, i) =>
      `<li class="${st.done[t.id] ? "done" : i === curI ? "cur" : ""}"><b>${t.text}</b>${i === curI ? `<small>${t.hint || ""}</small>` : ""}</li>`).join("") + "</ol>";
  }
  function evalTasks() {
    let changed = false;
    for (const t of tasks) if (!st.done[t.id] && t.check && t.check(c, S, sense, st)) { st.done[t.id] = true; changed = true; record(t); }
    if (changed) drawTasks();
  }
  function record(t) {
    const all = tasks.every(x => st.done[x.id]);
    const payload = { scene: S.id, task: t.id, text: t.text, values: { G54: { ...c.wo.G54 }, H1: c.to[1].H, H2: c.to[2].H, parts: c.parts }, at: new Date().toISOString(), complete: all };
    fetch(`${opt.api || ""}/api/records/${S.item}`, { method: "POST", headers: { "content-type": "application/json", "x-wqlab": "1" }, body: JSON.stringify(payload) }).catch(() => {});
  }
  drawTasks();

  function onCnc(ev) {
    if (ev === "camloaded") partsAtLoad = c.parts;
    if (ev === "crash") { flash(); st.crash = true; }
    st.events.push(ev);
    if (st.events.length > 50) st.events.shift();
  }

  // ---------------- loop
  function resize() {
    const w = view.clientWidth, h = view.clientHeight;
    R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    const pw = 1200, ph = 1470, k = Math.min(right.clientWidth / pw, right.clientHeight / ph);
    panelHost.style.transform = `scale(${k})`; panelHost.style.width = pw + "px";
  }
  addEventListener("resize", resize); resize();
  setView(S.view || "全景");
  let last = performance.now(), spin = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // the controller ticks in the panel's own loop; here: geometry follows it
    const q = c.playQ && c.exec && c.exec.play ? c.playQ : c.camQ();
    xs.position.set(mm(q.X), 0, 0); yr.position.set(mm(q.X), mm(q.Y), 0); zh.position.set(mm(q.X), mm(q.Y), mm(q.Z));
    aRot.rotation.x = (q.A || 0) * D2R; cRot.rotation.z = (q.C || 0) * D2R;
    if (toolShown !== c.tool) { buildTool(c.tool); toolShown = c.tool; }
    spin += (c.spindle?.rpm || 0) / 60 * 2 * Math.PI * dt * (c.spindle?.dir || 1); toolG.rotation.z = spin % (2 * Math.PI);
    const want = c.door ? 450 : 0; doorPos += Math.sign(want - doorPos) * Math.min(Math.abs(want - doorPos), 900 * dt);
    G.door_l.position.x = -mm(doorPos); G.door_r.position.x = mm(doorPos);
    bD.classList.toggle("on", !!c.door);
    contacts();
    tsLamp.material = sense.ts > 0 ? M.lampOn : M.lampOff;
    zsLamp.material = sense.zs > 0 ? M.lampOn : M.lampOff;
    if (toolG.userData.lamp) toolG.userData.lamp.material = sense.efOn ? M.lampOn : M.lampOff;
    if (c.exec && c.exec.play) showStock(c.exec.play.res.frames[c.exec.play.fi]?.i || 0); else if (!c.exec && !c.crashed && c.parts === partsAtLoad) showStock(-1);
    hud.innerHTML = hudHtml();
    scrTex.needsUpdate = true;
    if (flashT > 0) { flashT -= dt; flashEl.style.opacity = Math.max(0, Math.sin(flashT * 12) * 0.35 * flashT); }
    if (follow) { const p = tipWorld(), d = p.clone().sub(ctl.target); ctl.target.add(d); cam.position.add(d); }
    ctl.update(); R.render(scene, cam);
    evalTasks();
    requestAnimationFrame(frame);
  }
  function hudHtml() {
    const lamp = on => `<i class="lamp ${on ? "on" : ""}"></i>`;
    const t = T.tools[c.tool];
    const rows = [`<b>T${String(c.tool).padStart(2, "0")}</b> ${t ? t.name : "（空）"}`,
      `${lamp(sense.ts > 0)} 对刀仪 ${sense.ts > 0 ? `压下 ${sense.ts.toFixed(3)} mm` : "—"}`,
      zset.visible ? `${lamp(sense.zs > 0)} Z 设定器 ${sense.zs > 0 ? `表 ${sense.zs.toFixed(3)} mm` : "—"}` : "",
      t && t.kind === "edge" ? `${lamp(sense.efOn)} 寻边器 ${sense.efOn ? "接触" : "—"}` : "",
      `主轴 ${Math.round(c.spindle?.rpm || 0)} r/min · 门${c.door ? "开" : "关"}${c.coolant ? " · 冷却开" : ""}`,
      c.exec && c.exec.loading ? `<span class="busy">整机仿真计算中…</span>` : "",
      c.crashed ? `<span class="bad">撞机位置：程序第 ${c.crashed.line} 行</span>` : ""];
    return rows.filter(Boolean).map(r => `<div>${r}</div>`).join("");
  }
  requestAnimationFrame(frame);
  root.WQLAB = { c, ui, scene, sense, st, setXray, setView, contacts };
  return root.WQLAB;
}

// ---------------- task checks (named in the scenario)
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const CHECKS = {
  ready: c => c.power && !c.estop && !c.alarm && ["X", "Y", "Z", "A", "C"].every(a => c.refed[a]),
  t1: c => c.power && c.tool === 1,
  h1: (c, S) => near(c.to[1].H, S.truth.tools[1].L, 0.01),
  h1touch: (c, S, s) => s.ts > 0 && s.ts < 1 && c.tool === 1,
  t2: c => c.tool === 2,
  efX: (c, S) => near(c.wo.G54.X + c.wo.EXT.X, S.truth.g54fanuc[0], 0.01),
  efY: (c, S) => near(c.wo.G54.Y + c.wo.EXT.Y, S.truth.g54fanuc[1], 0.01),
  g54Z: (c, S) => near(c.wo.G54.Z + c.wo.EXT.Z, S.truth.g54fanuc[2], 0.01),
  verify: (c, S) => c.tool === 1 && c.modal.tlc === 1 && !c.exec && near(c.abs.X, 0, 0.001) && near(c.abs.Y, 0, 0.001) && near(c.abs.Z, 50, 0.001) && near(c.wo.G54.Z, S.truth.g54fanuc[2], 0.01),
  part: c => c.parts > 0 && !c.alarm,
  sbk: (c, S, s, st) => { if (c.exec && c.exec.play && c.sw.SBK && c.status === "STOP") st.sbkSeen = true; return !!st.sbkSeen; },
  graph: c => c.screen && c.screen.fn === "GRAPH" && c.path.length > 50,
  check: c => c.screen && c.screen.fn === "PROG" && c.screen.page === 2 && c.programs[c.cur.prog] && c.programs[c.cur.prog].cam,
  door: c => c.power && !c.door && c.exec && c.exec.play,
  ovr: (c, S, s, st) => { if (c.exec && c.exec.play && c.ov.feed <= 50) st.ovLow = true; return !!st.ovLow && c.ov.feed === 100; },
  crashSeen: (c, S, s, st) => !!st.crash,
  restored: (c, S, s, st) => !!st.crash && c.to[1].HW === 0 && c.parts >= 2 && !c.alarm,
};

// the machine model: a glb written by vlab/models/cnc5ax.py (trimesh) — named nodes, one primitive each, PBR factors
function parseGLB(b64) {
  const bin = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0)).buffer;
  const dv = new DataView(bin);
  const jl = dv.getUint32(12, true);
  const J = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 20, jl)));
  const binStart = 20 + jl + 8;
  const acc = i => {
    const a = J.accessors[i], v = J.bufferViews[a.bufferView], off = binStart + (v.byteOffset || 0) + (a.byteOffset || 0);
    const n = a.count * ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 })[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    return new T(bin.slice(off, off + n * T.BYTES_PER_ELEMENT));
  };
  const out = [];
  for (const nd of J.nodes) {
    if (nd.mesh == null) continue;
    const pr = J.meshes[nd.mesh].primitives[0];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(acc(pr.attributes.POSITION), 3));
    if (pr.attributes.NORMAL != null) g.setAttribute("normal", new THREE.BufferAttribute(acc(pr.attributes.NORMAL), 3));
    if (pr.indices != null) g.setIndex(new THREE.BufferAttribute(acc(pr.indices), 1));
    if (!g.attributes.normal) g.computeVertexNormals();
    const mt = J.materials[pr.material] || {}, pb = mt.pbrMetallicRoughness || {}, cf = pb.baseColorFactor || [1, 1, 1, 1];
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(cf[0], cf[1], cf[2]), metalness: pb.metallicFactor ?? 0, roughness: pb.roughnessFactor ?? 0.5,
      transparent: cf[3] < 1, opacity: cf[3], side: mt.doubleSided ? THREE.DoubleSide : THREE.FrontSide });
    m.name = mt.name || "";
    out.push({ name: nd.name, geometry: g, material: m });
  }
  return out;
}

// a small factory hall to light the metal (no outside files)
function roomEnv(R) {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(30, 12, 30), new THREE.MeshBasicMaterial({ color: 0x8a9096, side: THREE.BackSide }));
  room.position.y = 5; s.add(room);
  const lamp = (x, z, w, d, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k) })); m.rotation.x = Math.PI / 2; m.position.set(x, 10.9, z); s.add(m); };
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) lamp(i * 5, j * 7, 3, 0.6, 6);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(20, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.1, 3.3) })); win.position.set(0, 5, -14.9); s.add(win);
  const pm = new THREE.PMREMGenerator(R);
  return pm.fromScene(s, 0.04).texture;
}

function factoryFloor(fy = -0.9, area = [-2.05, 1.75, 2.85, -2.4]) {
  const g = new THREE.Group();
  const fc = document.createElement("canvas"); fc.width = fc.height = 1024; const fx = fc.getContext("2d");
  fx.fillStyle = "#7d8a86"; fx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 5000; i++) { fx.fillStyle = `rgba(${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},0.03)`; fx.fillRect(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 4, 2 + Math.random() * 4); }
  fx.strokeStyle = "rgba(40,46,44,0.35)"; fx.lineWidth = 2; for (let k = 0; k <= 1024; k += 1024 / 5) { fx.beginPath(); fx.moveTo(k, 0); fx.lineTo(k, 1024); fx.moveTo(0, k); fx.lineTo(1024, k); fx.stroke(); }
  const tex = new THREE.CanvasTexture(fc); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.55, clearcoat: 0.5, clearcoatRoughness: 0.35 }));
  f.rotation.x = -Math.PI / 2; f.position.y = fy; f.receiveShadow = true; g.add(f);
  const lm = new THREE.MeshStandardMaterial({ color: 0xe2b70f, roughness: 0.6 });
  const seg = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), m = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.08), lm); m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(z1 - z0, x1 - x0); m.position.set((x0 + x1) / 2, fy + 0.002, (z0 + z1) / 2); g.add(m); };
  const [ax0, az0, ax1, az1] = area;
  seg(ax0, az0, ax1, az0); seg(ax1, az0, ax1, az1); seg(ax1, az1, ax0, az1); seg(ax0, az1, ax0, az0);
  return g;
}

function upgrade(o, cache) {
  const n = o.name;
  if (cache[n]) return cache[n];
  let m = o;
  if (["shell", "shell_dark", "accent", "paint", "paint_mid", "paint_dark"].includes(n)) m = new THREE.MeshPhysicalMaterial({ color: o.color, metalness: o.metalness, roughness: o.roughness, clearcoat: 0.55, clearcoatRoughness: 0.25 });
  if (n === "window") m = new THREE.MeshPhysicalMaterial({ color: o.color, roughness: 0.03, transparent: true, opacity: 0.42, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });
  m.name = n;
  return (cache[n] = m);
}

// page entry: fetch the job's program from this computer's lab server, start the lab, preset offsets if the scenario says so
async function boot(D) {
  const S = D.scenario;
  let prog = null;
  try { const r = await fetch(`/api/cam/program/${S.job}`); prog = await r.json(); } catch (e) { prog = { status: "offline" }; }
  if (prog && prog.gcode) S.programs = [...S.programs, { text: prog.gcode, opts: { cam: { job: S.job } } }];
  const lab = await start({ scenario: S, glb: D.glb });
  if (S.preset) {
    const T = S.truth;
    Object.assign(lab.c.wo.G54, { X: T.g54fanuc[0], Y: T.g54fanuc[1], Z: T.g54fanuc[2] });
    for (const n of Object.keys(T.tools)) lab.c.to[+n].H = T.tools[n].L;
  }
  if (!prog || !prog.gcode) lab.c.msg(prog && prog.status === "not_installed" ? "问渠 CAM 计算包没装：重跑安装命令" : "取不到加工程序（本机实验服务没开）");
  return lab;
}

root.WQCNCLAB = { start, boot, CHECKS };
root.WQLAB3D = { parseGLB, roomEnv, factoryFloor, upgrade };     // shared with the robot labs (robotlab.js)
})(typeof window !== "undefined" ? window : globalThis);
