// J1-4 杨氏模量 · real lab (第 219 轮): the apparatus of vlab/models/youngs3d.py brought to life — scales and dials drawn
// on the parts, the student's hands on the screws, knobs, lever, telescope and weights, the telescope view from the
// actual optical path, and the physics of the wire from labkit/mechdyn.js (yng, tested in 第 218 轮).
(function (root) {
"use strict";
const { THREE } = root.WQ3D;
const RL = root.WQREAL3D;
const Y = { TOP: 760, PLAT_Z: 300, UPPER: 1060, TEL_Z: 340, SCALE_Y: -1540, MIRROR_Y: -62, B_ARM: 70, BENCH_B_Y: -1500, SCALE_Z0: 140, SCALE_Z1: 540 };

// the telescope's scale: mm lines, every 5 mm longer, every cm a number (0 at the bottom, 40 cm at the top)
function drawScale(c, w, h) {
  c.fillStyle = "#f4f1e6"; c.fillRect(0, 0, w, h);
  const mm = h / 400;
  c.strokeStyle = "#111"; c.fillStyle = "#111"; c.font = `${Math.round(mm * 6)}px sans-serif`; c.textAlign = "right"; c.textBaseline = "middle";
  for (let v = 0; v <= 400; v++) {
    const y = h - v * mm, L = v % 10 === 0 ? 0.42 : v % 5 === 0 ? 0.3 : 0.18;
    c.lineWidth = v % 10 === 0 ? mm * 0.35 : mm * 0.22; c.beginPath(); c.moveTo(0, y); c.lineTo(w * L, y); c.stroke();
    if (v % 10 === 0 && v > 0 && v < 400) c.fillText(String(v / 10), w * 0.94, y);
  }
}
function drawRule(c, w, h, len) {
  c.fillStyle = "#cfd3d6"; c.fillRect(0, 0, w, h);
  const mm = w / len; c.strokeStyle = "#151515"; c.fillStyle = "#151515"; c.font = `${Math.round(mm * 4)}px sans-serif`; c.textAlign = "center";
  for (let v = 0; v <= len; v++) { const x = v * mm, L = v % 10 === 0 ? 0.42 : v % 5 === 0 ? 0.3 : 0.18; c.lineWidth = mm * 0.18; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h * L); c.stroke(); if (v % 10 === 0) c.fillText(String(v / 10), x, h * 0.75); }
}
function drawTape(c, w, h) {
  c.fillStyle = "#f2d24a"; c.fillRect(0, 0, w, h);
  const mm = w / 100; c.strokeStyle = "#111"; c.fillStyle = "#111"; c.font = `bold ${Math.round(mm * 5)}px sans-serif`; c.textAlign = "center";
  for (let v = 0; v <= 100; v++) { const x = v * mm, L = v % 10 === 0 ? 0.5 : v % 5 === 0 ? 0.35 : 0.2; c.lineWidth = mm * 0.2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h * L); c.stroke(); if (v % 10 === 0) c.fillText(String(v / 10), x, h * 0.85); }
}
// the micrometer: sleeve and thimble are drawn on open cylinders; canvas x runs round the cylinder, canvas y along the
// axis with the frame end at the bottom. Sleeve: the datum line, whole mm above it, half mm below. Thimble: 50 divisions.
const MIC = { X: -330, Y: -230, ZC: 9.6, ZERO: 49, RS: 6.45, RT: 9.56, LEN_S: 35, LEN_T: 32 };
function drawSleeve(c, w, h) {
  c.fillStyle = "#d4d8db"; c.fillRect(0, 0, w, h);
  const mm = h / MIC.LEN_S, x0 = w / 2, y0 = h - (MIC.ZERO - 47) * mm;
  c.strokeStyle = "#111"; c.fillStyle = "#111"; c.lineWidth = Math.max(2, mm * 0.09);
  c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0, h); c.stroke();
  c.font = `${Math.round(mm * 1.5)}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  for (let v = 0; v <= 25; v += 0.5) {
    const y = y0 - v * mm, up = v % 1 === 0, L = up ? (v % 5 === 0 ? mm * 1.4 : mm * 1.0) : mm * 0.8;
    c.beginPath(); if (up) { c.moveTo(x0, y); c.lineTo(x0 - L, y); } else { c.moveTo(x0, y); c.lineTo(x0 + L, y); } c.stroke();
    if (up && v % 5 === 0) { c.save(); c.translate(x0 - mm * 2.6, y); c.rotate(-Math.PI / 2); c.fillText(String(v), 0, 0); c.restore(); }
  }
}
function drawThimble(c, w, h) {
  c.fillStyle = "#dde0e3"; c.fillRect(0, 0, w, h);
  const d = w / 50; c.strokeStyle = "#111"; c.fillStyle = "#111"; c.lineWidth = Math.max(2, d * 0.06);
  c.font = `${Math.round(d * 0.55)}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  for (let k = 0; k < 50; k++) {
    const x = w - k * d, L = k % 5 === 0 ? h * 0.16 : h * 0.1;           // numbers increase as the thimble turns to open
    c.beginPath(); c.moveTo(x, h); c.lineTo(x, h - L); c.stroke();
    if (k % 5 === 0) { c.save(); c.translate(x, h - h * 0.24); c.rotate(-Math.PI / 2); c.fillText(String(k), 0, 0); c.restore(); }
  }
}
function cylPanel(r, len, t0, tl, pxw, pxh, draw, mat) {
  const cv = document.createElement("canvas"); cv.width = pxw; cv.height = pxh; draw(cv.getContext("2d"), pxw, pxh);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 96, 1, true, t0, tl), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.55, roughness: 0.28, ...mat }));
  m.rotation.z = -Math.PI / 2;      // cylinder axis Y → model +x (frame end = canvas bottom)
  return m;
}

function decorate(S) {
  const W = S.W, add = (m, p, ry = 0, rx = 0, rz = 0) => { m.position.copy(p); m.rotation.set(rx, ry, rz); S.scene.add(m); m.receiveShadow = true; return m; };
  // telescope scale: face toward +y (model) = −z (three)
  const sc = RL.panel(0.044, 0.4, 4000, drawScale);
  add(sc.mesh, W(-150, Y.SCALE_Y + 0.6, Y.TOP + (Y.SCALE_Z0 + Y.SCALE_Z1) / 2), Math.PI);
  // steel rule 300 mm lying on bench A (y 250–275), tape blade (the first 100 mm out of the case)
  const ru = RL.panel(0.3, 0.025, 6000, (c, w, h) => drawRule(c, w, h, 300));
  add(ru.mesh, W(0, 277.5, Y.TOP + 1.3), 0, -Math.PI / 2);
  const tp = RL.panel(0.1, 0.014, 8000, drawTape);
  add(tp.mesh, W(-246, 60, Y.TOP + 2.1), 0, -Math.PI / 2);
  // micrometer: sleeve marks facing up (the reference line on top), thimble divisions all round; both move with the reading
  const TC = 3 * Math.PI / 2;
  const sl = cylPanel(MIC.RS / 1000, MIC.LEN_S / 1000, TC - 0.8, 1.6, 512, 2048, drawSleeve);
  sl.position.copy(W(MIC.X + 47 + MIC.LEN_S / 2, MIC.Y, Y.TOP + MIC.ZC)); S.scene.add(sl);
  const th = cylPanel(MIC.RT / 1000, MIC.LEN_T / 1000, 0, 2 * Math.PI, 4096, 512, drawThimble);
  const thG = new THREE.Group(); thG.position.copy(W(MIC.X + MIC.ZERO + MIC.LEN_T / 2, MIC.Y, Y.TOP + MIC.ZC)); thG.add(th); S.scene.add(thG);
  th.rotation.set(0, 0, -Math.PI / 2);
  S.parts = { scale: sc, rule: ru, tape: tp, sleeve: sl, thimble: th, thimbleG: thG };
  // the micrometer reading R (mm): the thimble, ratchet and spindle move out by R and turn 2π per 0.5 mm
  S.setMic = (R) => {
    const dx = R / 1000, base = W(MIC.X + MIC.ZERO + MIC.LEN_T / 2, MIC.Y, Y.TOP + MIC.ZC);
    thG.position.set(base.x + dx, base.y, base.z); th.rotation.set(-2 * Math.PI * (R / 0.5), 0, -Math.PI / 2, "XYZ");
    if (S.G.mic_thimble) S.G.mic_thimble.position.x = dx;
  };
}

root.WQYOUNG3D = { Y, decorate, drawScale };
})(typeof window !== "undefined" ? window : globalThis);
