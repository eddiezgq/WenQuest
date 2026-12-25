// J1-5 弦振动与驻波（第 207 轮新写）。
// 弦一端接电磁振动器（频率 f 可调），另一端绕过滑轮挂砝码（张力 T = mg）。两刃口之间的弦长 L 可调。
// 共振频率 fₙ = n·v/(2L)，v = √(T/μ)。振幅按共振曲线算（品质因数 Q = 80）。
// 真值（学生不知道）：实验弦 μ = 0.80 g/m；吉他 5 弦 μ = 6.00 g/m，有效弦长 0.648 m。
const G_J15 = 9.80, Q_J15 = 80, MU_J15 = { lab: 0.80e-3, life: 6.00e-3 };
const recs_J15 = { lab: [], life: [] };
const fn_J15 = (api, n) => n * Math.sqrt(api.p.m * G_J15 / MU_J15[api.scene]) / (2 * api.p.L);
function amp_J15(api) {                    // 归一化振幅与最近的 n
  let best = 0, nb = 1;
  for (let n = 1; n <= 8; n++) {
    const r = api.p.f / fn_J15(api, n), a = 1 / Math.sqrt((1 - r * r) ** 2 + (r / Q_J15) ** 2) / Q_J15;
    if (a > best) { best = a; nb = n; }
  }
  return { a: Math.min(1, best), n: nb };
}

WQ.lab({
  title: ["J1-5 弦振动与驻波", "J1-5 String vibration and standing waves"],
  goal: ["调频率找出弦上的驻波，数出波腹个数；改变张力和弦长，验证 v = √(T/μ)，由数据求出弦的线密度。",
         "Tune the frequency to find standing waves and count the loops; change the tension and length to check v = √(T/μ), and get the string's linear density from your data."],
  scenes: [
    { id: "lab", robot: true, name: ["弦振动实验仪", "String apparatus"], hide: [],
      problem: { title: ["机器人问题：同步带张得够不够紧", "Robot problem: is the timing belt tight enough"],
                 text: ["SCARA 机器人的同步带太松会跳齿，太紧会磨坏轴承。维修时用“声波张力计”：拨一下带子，测它的固有频率，由 f = (1/2L)√(T/μ) 算张力。先在弦振动实验仪上弄清频率、张力、长度和线密度的关系。",
                        "A SCARA robot's timing belt skips teeth when loose and wears the bearings when tight. Technicians use a sonic tension meter: pluck the belt, measure its natural frequency and get the tension from f = (1/2L)√(T/μ). First work out how frequency, tension, length and linear density are related on a string apparatus."] } },
    { id: "life", name: ["给吉他调音", "Tuning a guitar"], hide: ["L", "muhat"],
      params: { L: { min: 0.648, max: 0.648, step: 0.001, value: 0.648 }, m: { min: 5, max: 20, step: 0.05, value: 10 } },
      problem: { title: ["生活中的例子：5 弦要拧多紧才是 A 音", "Everyday example: how tight must the A string be"],
                 text: ["吉他 5 弦有效长度 0.648 m，空弦要发 A₂ = 110 Hz。把振动器调到 110 Hz，再调张力（这里用砝码代替弦钮），直到出现只有 1 个波腹的驻波。",
                        "A guitar's 5th string is 0.648 m long and must sound A₂ = 110 Hz open. Set the driver to 110 Hz, then adjust the tension (weights stand in for the tuning peg) until you get a standing wave with one loop."] } },
  ],
  params: [
    { id: "f", name: ["振动频率 f", "Driver frequency f"], min: 20, max: 300, step: 0.5, value: 50, unit: "Hz", digits: 1 },
    { id: "L", name: ["弦长 L", "String length L"], min: 0.40, max: 1.20, step: 0.01, value: 0.80, unit: "m", digits: 2 },
    { id: "m", name: ["砝码质量（张力 T = mg）", "Hanging mass (T = mg)"], min: 0.50, max: 3.00, step: 0.25, value: 1.00, unit: "kg", digits: 2 },
    { id: "muhat", name: ["你算出的线密度 μ", "Your linear density μ"], min: 0, max: 2, step: 0.01, value: 0, unit: "g/m", digits: 2 },
  ],
  buttons: [{ id: "rec", name: ["记录这个驻波", "Record this standing wave"], primary: true }, { id: "sweep", name: ["每个张力找一次三波腹", "Find 3 loops at each tension"] },
            { id: "clear", name: ["清空记录", "Clear records"] }, { id: "submit", name: ["提交", "Submit"] }],
  tasks: [
    { id: "three", robot: true, text: ["找出 3 个波腹的驻波（共振）并记录。", "Find a standing wave with three loops (resonance) and record it."],
      demo: { scene: "lab", set: { L: 0.8, m: 1.0, f: 207.5 }, press: ["clear", "rec"], wait: 1 } },
    { id: "mu", robot: true, text: ["在 4 个以上不同的张力下记录驻波，由 v = 2Lf/n 算波速，作 v²–T 图，斜率是 1/μ。把 μ 调到“你算出的线密度”，提交（相差 3% 以内）。",
                                    "Record standing waves at four or more tensions, compute v = 2Lf/n, plot v² against T (slope 1/μ), set μ and submit (within 3%)."],
      demo: { scene: "lab", set: { muhat: 0.80 }, press: ["sweep", "submit"], wait: 1 } },
    { id: "tune", text: ["吉他：在 110 Hz 下调出 1 个波腹的驻波并记录。读出这时的张力。", "Guitar: at 110 Hz, get a one-loop standing wave and record it. Read the tension."],
      demo: { scene: "life", set: { f: 110, m: 12.45 }, press: ["rec"], wait: 1 } },
  ],
  think: ["固定张力和弦长，频率加倍，波腹个数怎样变？弦上相邻波节的距离是多少个波长？为什么同步带张力计只要测频率？",
          "With tension and length fixed, what happens to the number of loops when you double the frequency? How far apart are neighbouring nodes in wavelengths? Why does a belt tension meter only need the frequency?"],

  reset(api, s) { s.ph = 0; s.msg = s.msg || ""; api.running = true; },
  update(dt, api, s) { s.ph += 2 * Math.PI * Math.min(api.p.f, 6) * dt; },
  action(id, api, s) {
    const list = recs_J15[api.scene];
    if (id === "clear") { list.length = 0; s.msg = ""; }
    if (id === "rec") {
      const { a, n } = amp_J15(api);
      if (a < 0.5) { s.msg = api.T("现在不是驻波（振幅很小），再调频率。", "Not a standing wave yet (small amplitude): tune the frequency."); return; }
      const row = { T: api.p.m * G_J15, L: api.p.L, f: api.p.f, n };
      list.push(row);
      s.msg = api.T(`已记录：${n} 个波腹，f = ${api.fmt(api.p.f, 1)} Hz，T = ${api.fmt(row.T, 2)} N`, `Recorded: ${n} loops, f = ${api.fmt(api.p.f, 1)} Hz, T = ${api.fmt(row.T, 2)} N`);
      if (api.scene === "lab" && n === 3) api.done("three");
      if (api.scene === "life" && n === 1 && Math.abs(api.p.f - 110) <= 0.5) api.done("tune");
    }
    if (id === "sweep") {          // 弦长 0.80 m，每个张力调到最近的三波腹共振频率（按 0.5 Hz 取整）记录一次
      [0.75, 1.0, 1.5, 2.0, 2.5].forEach((m) => {
        const f = Math.round(3 * Math.sqrt(m * G_J15 / MU_J15.lab) / (2 * 0.8) * 2) / 2;
        list.push({ T: m * G_J15, L: 0.8, f, n: 3 });
      });
      s.msg = api.T("弦长 0.80 m，5 个张力下的三波腹驻波都记下了。", "Three-loop standing waves recorded at five tensions (L = 0.80 m).");
    }
    if (id === "submit") {
      const Ts = new Set(list.map((r) => r.T));
      if (Ts.size < 4) { s.msg = api.T(`至少要 4 个不同张力的记录（现在 ${Ts.size} 个）。`, `Need records at four or more tensions (now ${Ts.size}).`); return; }
      if (Math.abs(api.p.muhat / 1000 / MU_J15.lab - 1) <= 0.03) { api.done("mu"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T("不对：v = 2Lf/n，μ = T/v²（或 v²–T 图斜率的倒数），单位换成 g/m。", "Not quite: v = 2Lf/n, μ = T/v² (or 1/slope of v² vs T), in g/m.");
    }
  },
  results(api) { const out = {}; recs_J15[api.scene].slice(-8).forEach((r, i) => { out[`T${i + 1}`] = r.T.toFixed(2); out[`f${i + 1}`] = r.f.toFixed(1); out[`n${i + 1}`] = r.n; out[`L${i + 1}`] = r.L.toFixed(2); }); return out; },
  readouts(api, s) {
    const f = api.fmt, { a, n } = amp_J15(api), list = recs_J15[api.scene];
    const rows = [[["张力 T", "Tension T"], f(api.p.m * G_J15, 2) + " N"], [["振幅（相对）", "Amplitude (relative)"], f(a, 2)],
                  [["波腹个数", "Loops"], a >= 0.5 ? String(n) : "—"], [["已记录", "Recorded"], String(list.length)]];
    list.slice(-5).forEach((r) => rows.push([[`T = ${f(r.T, 2)} N`, `T = ${f(r.T, 2)} N`], `L = ${f(r.L, 2)} m, f = ${f(r.f, 1)} Hz, n = ${r.n}`]));
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api, s) {
    const { w, h } = api, css = api.css, { a, n } = amp_J15(api);
    const x0 = w * 0.08, x1 = x0 + (w * 0.78) * (api.p.L / 1.2), y = h * 0.42;
    api.rect(x0 - 40, y - 30, 34, 60, css("--panel"), css("--ink"), 6);
    api.label(api.T("振动器", "driver"), x0 - 23, y + 46, css("--muted"), 11, "center");
    api.line(x0, y - 16, x0, y + 16, css("--ink"), 3); api.line(x1, y - 16, x1, y + 16, css("--ink"), 3);
    const A = a * h * 0.18;
    api.ctx.strokeStyle = css("--blue"); api.ctx.lineWidth = 2.5; api.ctx.beginPath();
    for (let k = 0; k <= 200; k++) { const xx = x0 + (x1 - x0) * k / 200; const yy = y + A * Math.sin(n * Math.PI * k / 200) * Math.cos(s.ph || 0); k ? api.ctx.lineTo(xx, yy) : api.ctx.moveTo(xx, yy); }
    api.ctx.stroke();
    if (a >= 0.5) { api.ctx.globalAlpha = 0.25; api.ctx.beginPath();
      for (let k = 0; k <= 200; k++) { const xx = x0 + (x1 - x0) * k / 200; const yy = y - A * Math.sin(n * Math.PI * k / 200); k ? api.ctx.lineTo(xx, yy) : api.ctx.moveTo(xx, yy); }
      api.ctx.stroke(); api.ctx.globalAlpha = 1; }
    const px = w * 0.9; api.line(x1, y, px, y, css("--ink"), 1.2); api.circle(px, y + 10, 10, null, css("--ink"));
    api.line(px + 10, y + 10, px + 10, y + 80, css("--ink"), 1.2);
    api.rect(px, y + 80, 20, 14 + api.p.m * 6, css("--amber"), css("--ink"), 3);
    api.label(`L = ${api.fmt(api.p.L, 3)} m`, (x0 + x1) / 2, y + h * 0.2 + 20, css("--muted"), 12, "center");
    // 共振曲线：扫 0–300 Hz 的振幅
    const pts = []; const save = api.p.f;
    for (let fq = 20; fq <= 300; fq += 1) { api.p.f = fq; pts.push([fq, amp_J15(api).a]); }
    api.p.f = save;
    const o = api.plot(w * 0.1, h * 0.7, w * 0.8, h * 0.22, [{ pts, color: css("--muted") }], { xmin: 20, xmax: 300, ymin: 0, ymax: 1, xlabel: "f / Hz", ylabel: api.T("振幅", "amplitude") });
    api.line(o.X(api.p.f), h * 0.7, o.X(api.p.f), h * 0.92, css("--red"), 2);
  },
});
