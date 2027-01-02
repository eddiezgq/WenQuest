// WenQuest real-lab 3D layer (第 219 轮): a university teaching lab room, the apparatus from a glb written by
// vlab/models/*.py (named groups "grp__part"), soft studio lighting, camera presets to walk up to each instrument,
// and the hand: pick and place, drag a knob round, drag a slider. Lab behaviour lives in the lab's own file.
(function (root) {
"use strict";
const { THREE, OrbitControls } = root.WQ3D;
const L3 = root.WQLAB3D;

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
  S.resize();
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

root.WQREAL3D = { stage, panel, labRoom, roomEnv };
})(typeof window !== "undefined" ? window : globalThis);
