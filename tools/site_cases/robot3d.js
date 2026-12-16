/* 第 190 轮（第 195 轮加：零件可带颜色 c、金属度 m、粗糙度 r、逐点颜色 vc（云图）、noEdges）：原创机器人案例页的整机三维模型（assets/<slug>.robot.json，由 robot_mesh.py 从零件库重跑的 STEP 三角化）。
   每个运动体一层，关节按方案里的轴线转动 / 移动；自动播放一段取放动作，拖动可转视角。
   用法：WQRobot3D(canvas, url, {poses: [[关节值…], …], seconds: 每段秒数, onReady})；window.WQ_STEP(ms) 供录像逐帧推进。 */
(function () {
  var COLORS = { actuator: 0x55636a, bracket: 0xc9d1d5, made: 0xc9d1d5, link: 0xe4e8ea, frame: 0xaeb8bd,
                 module: 0x5c7a8c, gripper: 0xf2b705 };
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  window.WQRobot3D = function (cv, url, opt) {
    opt = opt || {};
    var renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    var scene = new THREE.Scene();
    var cam = new THREE.PerspectiveCamera(30, 1, 1, 50000);
    scene.add(new THREE.HemisphereLight(0xe8f0f3, 0x2a353a, 1.0));
    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    var fill = new THREE.DirectionalLight(0xffffff, 0.45); fill.position.set(-1, 0.8, 1.4); scene.add(fill);
    var key = new THREE.DirectionalLight(0xffffff, 0.85); key.position.set(1, 1.6, 1.1); scene.add(key);
    var rim = new THREE.DirectionalLight(0xf2b705, 0.3); rim.position.set(-1.2, -0.3, -1); scene.add(rim);
    var turn = new THREE.Group(); scene.add(turn);
    var world = new THREE.Group(); world.rotation.x = -Math.PI / 2; turn.add(world);   // 模型 z 向上 → three.js y 向上
    var joints = [], t0 = null, paused = false, clock = 0, rx = 0.32, ry = -0.7, drag = null, idle = true, R = 1;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      var s = d.scale || 1, group = { base: new THREE.Group() }, at = { base: [0, 0, 0] };
      world.add(group.base);
      d.joints.forEach(function (j) {
        var piv = new THREE.Group(), po = at[j.parent] || [0, 0, 0];
        piv.position.set(j.origin[0] - po[0], j.origin[1] - po[1], j.origin[2] - po[2]);
        (group[j.parent] || group.base).add(piv);
        group[j.child] = piv; at[j.child] = j.origin;
        joints.push({ j: j, g: piv, axis: new THREE.Vector3(j.axis[0], j.axis[1], j.axis[2]).normalize(), home: piv.position.clone() });
      });
      var box = new THREE.Box3();
      d.parts.forEach(function (p) {
        var g = new THREE.BufferGeometry(), v = new Float32Array(p.v.length);
        for (var k = 0; k < p.v.length; k++) v[k] = p.v[k] * s;
        g.setAttribute("position", new THREE.BufferAttribute(v, 3)); g.setIndex(p.i); g.computeVertexNormals();
        var o = at[p.b] || [0, 0, 0];
        g.translate(-o[0], -o[1], -o[2]);
        if (p.vc) g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(p.vc.map(function (x) { return x / 255; })), 3));
        var mat = new THREE.MeshStandardMaterial({ color: p.vc ? 0xffffff : (p.c ? parseInt(p.c, 16) : (COLORS[p.k] || 0xc9d1d5)),
                                                   vertexColors: !!p.vc, metalness: p.vc ? 0.05 : (p.m != null ? p.m : (p.k === "actuator" ? 0.2 : 0.55)),
                                                   roughness: p.vc ? 0.7 : (p.r != null ? p.r : (p.k === "actuator" ? 0.6 : 0.36)), side: THREE.DoubleSide });
        var m = new THREE.Mesh(g, mat);
        var host = group[p.b] || group.base; host.add(m);
        if (!p.noEdges) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 30),
              new THREE.LineBasicMaterial({ color: 0x0a1216, transparent: true, opacity: 0.35 })));
      });
      (opt.areas || []).forEach(function (a) {   // 台面上的区域（取料区、放料点）：半透明面 + 轮廓线，单位 mm、z = 台面
        var w = a.x1 - a.x0, h = a.y1 - a.y0, g = new THREE.PlaneGeometry(w, h);
        var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: a.color || 0xf2b705, transparent: true, opacity: 0.16, side: THREE.DoubleSide }));
        m.position.set(a.x0 + w / 2, a.y0 + h / 2, a.z || 0); group.base.add(m);
        var l = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: a.color || 0xf2b705 }));
        l.position.copy(m.position); group.base.add(l);
      });
      (opt.poses && opt.poses.length ? opt.poses : [[]]).forEach(function (P) {   // 取景按动画里所有姿态的包围盒，伸出去也不出画面
        pose(P); world.updateMatrixWorld(true); box.union(new THREE.Box3().setFromObject(world));
      });
      var c = box.getCenter(new THREE.Vector3()); world.position.sub(c);
      R = box.getSize(new THREE.Vector3()).length() / 2;
      resize();
      if (opt.onReady) opt.onReady();
    });

    function pose(vals) {
      joints.forEach(function (J, n) {
        var x = vals[n] || 0;
        if (J.j.type === "revolute") { J.g.quaternion.setFromAxisAngle(J.axis, x * Math.PI / 180); }
        else { J.g.position.copy(J.home).addScaledVector(J.axis, x); }
      });
    }
    function at(t) {   // 关键姿态之间缓动插值，首尾相接循环
      var P = opt.poses || [[]], seg = opt.seconds || 1.2, n = P.length, T = (t / seg) % n, i = Math.floor(T), f = ease(T - i);
      var a = P[i], b = P[(i + 1) % n], out = [];
      for (var k = 0; k < Math.max(a.length, b.length); k++) out.push((a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * f);
      return out;
    }
    function resize() {
      var w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
      var dist = R / Math.sin(cam.fov * Math.PI / 360) * (w < h ? 1.25 : 0.95) * (opt.zoom || 1) * (window.WQ_ZOOM || 1);
      cam.position.set(0, dist * 0.18, dist); cam.lookAt(0, 0, 0);
    }
    function draw() { turn.rotation.set(rx, ry, 0); pose(at(clock)); renderer.render(scene, cam); }
    cv.addEventListener("pointerdown", function (e) { drag = { x: e.clientX, y: e.clientY, rx: rx, ry: ry }; idle = false; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", function (e) { if (!drag) return; ry = drag.ry + (e.clientX - drag.x) * 0.01; rx = Math.max(-0.2, Math.min(1.3, drag.rx + (e.clientY - drag.y) * 0.01)); });
    cv.addEventListener("pointerup", function () { drag = null; });
    window.addEventListener("resize", resize);
    window.WQ_STEP = function (ms) { clock += ms / 1000; if (idle) ry += 0.00025 * ms; draw(); };   // 录像用：逐帧推进
    function tick(ts) {
      if (t0 === null) t0 = ts;
      var dt = Math.min(0.05, (ts - t0) / 1000); t0 = ts;
      if (!paused && !reduce && !window.WQ_RECORDING) { clock += dt; if (idle) ry += dt * 0.12; }
      if (!window.WQ_RECORDING) draw();
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    return { toggle: function () { paused = !paused; return paused; } };
  };
})();
