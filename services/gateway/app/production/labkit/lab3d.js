// WenQuest real-lab 3D layer (第 219 轮): a university teaching lab room, the apparatus from a glb written by
// vlab/models/*.py (named groups "grp__part"), soft studio lighting, camera presets to walk up to each instrument,
// and the hand: pick and place, drag a knob round, drag a slider. Lab behaviour lives in the lab's own file.
(function (root) {
"use strict";
if (!root.WQ3D) return;                 // pages without the 3D engine (plain benches) load this file too
const { THREE, OrbitControls } = root.WQ3D;

// a glb written by vlab/models/*.py (trimesh): named nodes, one primitive each, PBR factors (same reader as cnclab.js)
function parseGLB(b64) {
  const bin = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)).buffer;
  const dv = new DataView(bin), jl = dv.getUint32(12, true);
  const J = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 20, jl))), binStart = 20 + jl + 8;
  const acc = (i) => {
    const a = J.accessors[i], v = J.bufferViews[a.bufferView], off = binStart + (v.byteOffset || 0) + (a.byteOffset || 0);
    const n = a.count * ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 })[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    return new T(bin.slice(off, off + n * T.BYTES_PER_ELEMENT));
  };
  const out = [];
  for (const nd of J.nodes) {
    if (nd.mesh == null) continue;
    const pr = J.meshes[nd.mesh].primitives[0], g = new THREE.BufferGeometry();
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
const L3 = { parseGLB };

// the room: light grey epoxy floor, white walls with a dado, a window wall, ceiling light panels — for the reflections
function roomEnv(R) {
  const s = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(14, 4, 12), new THREE.MeshBasicMaterial({ color: 0xbfc4c8, side: THREE.BackSide }));
  room.position.y = 1.5; s.add(room);
  const lamp = (x, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 8, 7.6) })); m.rotation.x = Math.PI / 2; m.position.set(x, 3.45, z); s.add(m); };
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) lamp(i * 2.4, j * 2.2);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4.2, 4.6) })); win.position.set(0, 1.9, -5.95); s.add(win);
  return new THREE.PMREMGenerator(R).fromScene(s, 0.03).texture;
}

function labRoom() {
  const g = new THREE.Group();
  const cv = document.createElement("canvas"); cv.width = cv.height = 1024; const x = cv.getContext("2d");
  x.fillStyle = "#b9bfc2"; x.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 9000; i++) { const k = 150 + Math.random() * 80 | 0; x.fillStyle = `rgba(${k},${k + 4},${k + 6},0.08)`; x.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2); }
  x.strokeStyle = "rgba(90,96,100,0.35)"; x.lineWidth = 2; for (let k = 0; k <= 1024; k += 128) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k, 1024); x.moveTo(0, k); x.lineTo(1024, k); x.stroke(); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(6, 6);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.3 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  const wall = (w, h, px, pz, ry, col) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 })); m.position.set(px, h / 2, pz); m.rotation.y = ry; m.receiveShadow = true; g.add(m); return m; };
  wall(12, 3.2, 0, 2.6, Math.PI, 0xeceeea); wall(12, 3.2, -3.2, 0, Math.PI / 2, 0xeceeea);
  const dado = wall(12, 0.9, 0, 2.595, Math.PI, 0x8fa3ad); dado.position.y = 0.45;
  const d2 = wall(12, 0.9, -3.195, 0, Math.PI / 2, 0x8fa3ad); d2.position.y = 0.45;
  return g;
}

// a canvas texture on a flat rectangle (scales, dials): draw(ctx, w, h) in pixels
function panel(w, h, px, draw) {
  const cv = document.createElement("canvas"); cv.width = Math.round(w * px); cv.height = Math.round(h * px);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const redraw = (...a) => { const c = cv.getContext("2d"); draw(c, cv.width, cv.height, ...a); tex.needsUpdate = true; };
  redraw();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
  return { mesh, redraw, canvas: cv, tex };
}

// the stage: renderer, room, glb groups under a Z-up world (mm in the model → m), camera with presets
function stage(host, glbB64, opts = {}) {
  const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(Math.min(2, root.devicePixelRatio || 1));
  R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(R.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xdfe3e6);
  scene.environment = roomEnv(R);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-2.5, 5, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1, near: 0.5, far: 14 }); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.01;
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x9aa0a6, 0.35));
  scene.add(labRoom());
  const cam = new THREE.PerspectiveCamera(opts.fov || 38, 1, 0.005, 40);
  const ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.495;
  const world = new THREE.Group(); world.rotation.x = -Math.PI / 2; world.scale.setScalar(1); scene.add(world);
  const G = {}, mats = {};
  for (const o of L3.parseGLB(glbB64)) {
    const [grp] = o.name.split("__");
    if (!G[grp]) { G[grp] = new THREE.Group(); G[grp].name = grp; world.add(G[grp]); }
    const mat = mats[o.material.name] || (mats[o.material.name] = upgrade(o.material));
    const m = new THREE.Mesh(o.geometry, mat); m.name = o.name; m.castShadow = true; m.receiveShadow = true;
    G[grp].add(m);
  }
  const W = (x, y, z) => new THREE.Vector3(x / 1000, z / 1000, -y / 1000);        // model mm (Z up) → three m (Y up)
  const S = { R, scene, cam, ctl, world, G, W, sun, views: {}, tween: null };
  S.resize = () => { const w = host.clientWidth || 1200, h = host.clientHeight || 700; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  S.view = (name, dur = 0.8) => { const v = S.views[name]; if (!v) return; S.tween = { t: 0, dur, p0: cam.position.clone(), t0: ctl.target.clone(), p1: W(...v.eye), t1: W(...v.at) }; };
  S.tick = (dt) => {
    const T = S.tween;
    if (T) { T.t = Math.min(T.dur, T.t + dt); const k = T.dur ? 0.5 - 0.5 * Math.cos(Math.PI * T.t / T.dur) : 1; cam.position.lerpVectors(T.p0, T.p1, k); ctl.target.lerpVectors(T.t0, T.t1, k); if (T.t >= T.dur) S.tween = null; }
    ctl.update(); R.render(scene, cam);
  };
  // its own frame loop, as smooth as the screen allows (the bench's loop runs at ~11 Hz for the electronics and tasks);
  // S.onFrame(dt) moves the parts; S.manual = true stops the loop so a recording can step frame by frame with S.step(dt)
  S.onFrame = null; S.manual = false;
  // sounds of the bench, made in the browser (no files): click, ratchet, clunk, knock, beep; S.muted turns them off
  let AC = null; S.muted = false;
  const ac = () => { try { if (!AC) { const C = root.AudioContext || root.webkitAudioContext; if (!C) return null; AC = new C(); } if (AC.state === "suspended") AC.resume(); return AC; } catch (e) { return null; } };
  host.addEventListener("pointerdown", () => ac(), { capture: true });
  const burst = (a, t0, dur, freq, q, gain) => { const n = a.createBuffer(1, Math.max(1, Math.round(a.sampleRate * dur)), a.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); src.buffer = n; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(a.destination); src.start(t0); };
  const tone = (a, t0, dur, freq, gain, type) => { const o = a.createOscillator(), g = a.createGain(); o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.02); };
  S.sound = (kind) => {
    S.lastSound = kind; if (S.muted) return; const a = AC; if (!a || a.state !== "running") return; const t = a.currentTime + 0.01;
    if (kind === "click") burst(a, t, 0.006, 3500, 2, 0.5);
    else if (kind === "ratchet") for (let k = 0; k < 3; k++) burst(a, t + k * 0.045, 0.005, 4200, 3, 0.45);
    else if (kind === "clunk") { tone(a, t, 0.16, 190, 0.35); burst(a, t, 0.03, 1400, 1.5, 0.35); }
    else if (kind === "knock") { tone(a, t, 0.22, 150, 0.5); burst(a, t, 0.05, 900, 1, 0.6); for (let k = 1; k < 5; k++) burst(a, t + k * 0.06 + Math.random() * 0.02, 0.01, 2500, 2, 0.25); }
    else if (kind === "fall") { for (let k = 0; k < 4; k++) burst(a, t + k * 0.09, 0.02, 1800 - k * 200, 1.5, 0.4 - k * 0.07); }
    else if (kind === "beep") tone(a, t, 0.09, 2000, 0.15, "square");
  };
  // learning mode: a green arrow bobbing over the part to touch next (S.point(group name) or S.point(null))
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.045, 24), new THREE.MeshStandardMaterial({ color: 0x2fbf5a, emissive: 0x1a7a35, emissiveIntensity: 0.6, transparent: true, opacity: 0.9 }));
  arrow.rotation.x = Math.PI; arrow.visible = false; scene.add(arrow);
  let arrowAt = null, arrowT = 0; const box = new THREE.Box3();
  S.point = (name) => { arrowAt = name && G[name] ? name : null; arrow.visible = !!arrowAt; };
  const moveArrow = (dt) => { if (!arrowAt) return; arrowT += dt; box.setFromObject(G[arrowAt]); const c = box.getCenter(new THREE.Vector3()); arrow.position.set(c.x, box.max.y + 0.03 + 0.008 * Math.sin(arrowT * 5), c.z); };
  S.step = (dt) => { if (S.onFrame) S.onFrame(dt); moveArrow(dt); S.tick(dt); };
  let lastT = 0;
  const loop = (now) => { const dt = Math.min(0.1, lastT ? (now - lastT) / 1000 : 0.016); lastT = now; if (!S.manual && host.isConnected) S.step(dt); root.requestAnimationFrame(loop); };
  root.requestAnimationFrame(loop);
  S.resize();
  // the hand: hover highlights what can be touched; press on it to grab, drag to turn or move, click to use
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), H = S.hand = { rules: [], hover: null, drag: null };
  const pick = (ev) => {
    const r = R.domElement.getBoundingClientRect(); ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    for (const hit of ray.intersectObjects(world.children, true)) {
      let o = hit.object; while (o && o.parent !== world) o = o.parent;
      const rule = o && H.rules.find((q) => q.groups.includes(o.name) && (!q.when || q.when()));
      if (rule) return { rule, grp: o.name, point: hit.point };
      if (hit.object.material && hit.object.material.opacity === 1) break;         // something solid in front
    }
    return null;
  };
  const glow = (grp, on) => { const g = G[grp]; if (!g) return; g.traverse((o) => { if (o.isMesh) { if (on) { o.userData.em = o.material; o.material = o.material.clone(); o.material.emissive = new THREE.Color(0x3a6ea8); o.material.emissiveIntensity = 0.35; } else if (o.userData.em) { o.material.dispose(); o.material = o.userData.em; delete o.userData.em; } } }); };
  const el = R.domElement;
  el.addEventListener("pointermove", (ev) => {
    if (H.drag) { const d = H.drag; d.rule.drag && d.rule.drag(ev.clientX - d.x, ev.clientY - d.y, d, ev); d.x = ev.clientX; d.y = ev.clientY; d.moved = true; return; }
    const p = pick(ev), g = p ? p.grp : null;
    if (g !== H.hover) { if (H.hover) glow(H.hover, false); if (g) glow(g, true); H.hover = g; el.style.cursor = g ? "grab" : ""; S.onHover && S.onHover(p); }
  });
  el.addEventListener("pointerdown", (ev) => {
    const p = pick(ev); if (!p) return;
    ctl.enabled = false; el.setPointerCapture(ev.pointerId); el.style.cursor = "grabbing";
    H.drag = { rule: p.rule, grp: p.grp, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, t0: performance.now(), moved: false, point: p.point };
    p.rule.down && p.rule.down(H.drag, ev);
  });
  const up = (ev) => {
    const d = H.drag; if (!d) return; H.drag = null; ctl.enabled = true; el.style.cursor = H.hover ? "grab" : "";
    if (!d.moved || Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 4) d.rule.click && d.rule.click(d, ev); else d.rule.up && d.rule.up(d, ev);
  };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  S.touch = (rule) => { H.rules.push(rule); return rule; };
  // a test (or a keyboard user) can act on a rule by name, exactly as a hand would
  S.act = (name, how, a, b, extra) => { const q = H.rules.find((x) => x.name === name); if (!q) throw new Error("no such part: " + name); const d = Object.assign({ rule: q, grp: q.groups[0], moved: true, t0: performance.now() }, extra || {});
    if (how === "click") q.click && q.click(d); else if (how === "drag") { q.down && q.down(d); q.drag && q.drag(a || 0, b || 0, d); q.up && q.up(d); } };
  return S;
}

function upgrade(o) {
  const n = o.name;
  let m = o;
  if (["cast", "panel", "panel_dark", "case", "bench"].includes(n)) m = new THREE.MeshPhysicalMaterial({ color: o.color, metalness: o.metalness, roughness: o.roughness, clearcoat: n === "bench" ? 0.3 : 0.6, clearcoatRoughness: 0.3 });
  if (n === "glass") m = new THREE.MeshPhysicalMaterial({ color: o.color, roughness: 0.02, transmission: 0.6, transparent: true, opacity: 0.5, depthWrite: false });
  if (n === "mirror") m = new THREE.MeshStandardMaterial({ color: o.color, metalness: 1, roughness: 0.0, envMapIntensity: 1.4 });
  m.name = n;
  return m;
}

// ---------------------------------------------------------------- the real-lab rig (第 220 轮): what every real-lab page has around its 3D room
// opts: { views: {name: {eye, at}}, walk: [[view, label]…], faults: {key: "what the student sees"}, busy(): started?, next(): group to point at,
//         key: number (seeds the faults), onMode(k) }
// returns { S3, G, W, r3: { mode, faults }, say(t, always), ev(kind, text), bad(f), fix(f, how), setMode(k), look(title, draw(ctx, w, h)), unlook() }
// The close look (look) is an inset in the corner of the room, so the hands stay on the apparatus while the eye reads the scale.
function rig(o, opts) {
  const { B, deskEl, act } = o, M = B.mech;
  let glb = ""; try { glb = JSON.parse(document.getElementById("lab-data").textContent).glb; } catch (e) { /* tests pass it */ }
  glb = o.glb || glb;
  const host = document.createElement("div"); host.className = "r3-host"; deskEl.appendChild(host);
  const hud = document.createElement("div"); hud.className = "r3-hud"; deskEl.appendChild(hud);
  const S3 = stage(host, glb);
  S3.views = opts.views; S3.view(Object.keys(opts.views)[0], 0);
  const R = { mode: "learn", faults: {} };
  const inset = document.createElement("div"); inset.className = "r3-inset";
  inset.innerHTML = `<div class="r3-inset-t"></div><button class="r3-inset-x" title="不看了">×</button><canvas width="420" height="420"></canvas>`;
  host.appendChild(inset);
  const icv = inset.querySelector("canvas"), ig = icv.getContext("2d");
  let looking = null, lookName = null;
  const look = (title, draw, name) => { looking = draw; lookName = name || title; inset.querySelector(".r3-inset-t").textContent = title; inset.style.display = "block"; };
  const unlook = () => { looking = null; lookName = null; inset.style.display = "none"; };
  inset.querySelector(".r3-inset-x").onclick = (e) => { e.stopPropagation(); unlook(); act("look", 0); };
  const walk = document.createElement("div"); walk.className = "r3-walk";
  for (const [k, t] of opts.walk) { const b = document.createElement("button"); b.textContent = t; b.onclick = () => S3.view(k); walk.appendChild(b); }
  const modes = document.createElement("div"); modes.className = "r3-walk r3-modes";
  const MODES = [["learn", "学习模式"], ["practice", "练习模式"], ["exam", "考核模式"]];
  const paint = () => modes.querySelectorAll("button.r3-mode").forEach((b, i) => b.classList.toggle("on", MODES[i][0] === R.mode));
  for (const [k, t] of MODES) { const b = document.createElement("button"); b.className = "r3-mode"; b.textContent = t; b.onclick = () => setMode(k); modes.appendChild(b); }
  const mute = document.createElement("button"); mute.className = "r3-mute"; const pm = () => { mute.textContent = S3.muted ? "声音：关" : "声音：开"; };
  mute.onclick = () => { S3.muted = !S3.muted; pm(); }; pm(); modes.appendChild(mute);
  deskEl.appendChild(modes); deskEl.appendChild(walk);
  const say = (t, always) => { if (R.mode === "exam" && !always) return; hud.textContent = t; };
  const ev = (k, t) => M.ev(k, t);
  function setMode(k) {
    if (opts.busy && opts.busy()) { say("做到一半不能换模式：刷新页面重新开始", true); return; }
    R.mode = k; R.faults = {};
    const keys = Object.keys(opts.faults || {}), nf = Math.min(keys.length, k === "practice" ? 1 : k === "exam" ? 2 : 0);
    const rr = root.WQMECH.mulberry32(((B.seed || 1) * 7919) ^ (opts.key || 0) ^ (k === "exam" ? 0x2b : 0x1f));
    while (Object.keys(R.faults).length < nf) R.faults[keys[Math.floor(rr() * keys.length)]] = "on";
    act("mode", k); paint(); if (opts.onMode) opts.onMode(k);
    say({ learn: "学习模式：绿色箭头指着下一步要动的部件", practice: "练习模式：装置里藏着一处毛病，做的时候留心读数和现象", exam: "考核模式：装置里有两处毛病；没有提示，操作全部记进报告" }[k], true);
  }
  const bad = (f) => R.faults[f] === "on";
  const fix = (f, how) => { if (!bad(f)) return false; R.faults[f] = "fixed"; ev("warn", `发现并排除：${(opts.faults[f] || f).split("：")[0]}（${how}）——之前相关的读数作废，重新测`); say(`排除了：${how}`, true); act("fix", f); if (opts.onFix) opts.onFix(f); return true; };
  R.clear = () => Object.values(R.faults).every((v) => v !== "on") && (R.mode === "learn" || Object.keys(R.faults).length > 0);
  paint();
  const frame = S3.onFrame;
  S3.onFrame = (dt) => {
    if (frame) frame(dt);
    if (opts.frame) opts.frame(dt);
    S3.point(R.mode === "learn" && opts.next ? opts.next() : null);
    if (looking) { ig.save(); ig.clearRect(0, 0, icv.width, icv.height); looking(ig, icv.width, icv.height); ig.restore(); }
  };
  return { S3, G: S3.G, W: S3.W, r3: R, say, ev, bad, fix, setMode, look, unlook, isLooking: (name) => (name ? lookName === name : !!looking), host };
}

root.WQREAL3D = { stage, panel, labRoom, roomEnv, parseGLB, rig };
})(typeof window !== "undefined" ? window : globalThis);
