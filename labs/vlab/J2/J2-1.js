// J2-1 电表改装与校准（第 207 轮新写）。
// 表头：满偏电流 Ig = 100 μA，内阻 Rg（学生不知道，真值 985.0 Ω），刻度 0–100 格。
// 半偏法：K2 断开调 R1 使满偏；合上 K2 调 R2 使半偏，Rg ≈ R2。准确关系 R2 = R1·Rg/(R1 + Rg)，电源电压低（R1 小）时偏小得多。
// 改装电流表：并联分流电阻 Rs = Ig·Rg/(I − Ig)；改装电压表：串联 Rm = U/Ig − Rg。与标准表比对校准，满量程误差不超过 0.3%。
const IG_J21 = 100e-6, RG_J21 = 985.0;
const meter_J21 = (api) => {                    // 表头电流（A）
  const p = api.p;
  if (api.scene === "rg") {
    const R1 = p.R1 * 1000;
    if (!p.k2) return p.E / (R1 + RG_J21);
    const par = RG_J21 * p.R2 / (RG_J21 + p.R2 || 1);
    return p.E / (R1 + par) * p.R2 / (RG_J21 + p.R2 || 1);
  }
  if (api.scene === "amp") return p.std / 1000 * p.Rs / (p.Rs + RG_J21);
  return p.std / (RG_J21 + p.Rm);
};
const reading_J21 = (sc, Im) => (sc === "amp" ? Im / IG_J21 * 20 : Im / IG_J21 * 5);    // 改装后的示数（mA 或 V）
const cal_J21 = { amp: [], volt: [] };

WQ.lab({
  title: ["J2-1 电表改装与校准", "J2-1 Converting and calibrating a meter"],
  goal: ["用半偏法测表头内阻，把 100 μA 表头改装成电流表和电压表，与标准表比对校准，画校准曲线。",
         "Measure a meter movement's resistance by half deflection, convert the 100 μA movement into an ammeter and a voltmeter, calibrate against standard meters and draw the calibration curve."],
  scenes: [
    { id: "rg", name: ["半偏法测内阻", "Half-deflection method"], hide: ["Rs", "std", "Rm"] },
    { id: "amp", robot: true, name: ["改装 20 mA 电流表", "Make a 20 mA ammeter"], hide: ["E", "R1", "k2", "R2", "Rgin", "Rm"],
      problem: { title: ["机器人问题：读 4–20 mA 传感器", "Robot problem: reading a 4–20 mA sensor"],
                 text: ["工业机器人上的压力、温度传感器多用 4–20 mA 电流环输出。手边只有一只 100 μA 表头，把它改装成 20 mA 电流表，检查传感器的输出。",
                        "Pressure and temperature sensors on industrial robots often use a 4–20 mA current loop. With only a 100 μA movement at hand, turn it into a 20 mA ammeter to check a sensor's output."] } },
    { id: "volt", name: ["改装 5 V 电压表", "Make a 5 V voltmeter"], hide: ["E", "R1", "k2", "R2", "Rgin", "Rs"], params: { std: { max: 5, value: 5 } },
      problem: { title: ["生活中的例子：万用表的电压挡", "Everyday example: a multimeter's voltage range"],
                 text: ["指针万用表的各个电压挡，就是同一个表头串上不同的电阻。改一个 5 V 挡，量 USB 充电器的电压。", "Each voltage range of an analogue multimeter is the same movement with a different series resistor. Make a 5 V range and measure a USB charger."] } },
  ],
  params: [
    { id: "E", name: ["电源电压 E", "Supply E"], min: 1.5, max: 9, step: 7.5, value: 1.5, unit: "V", digits: 1 },
    { id: "R1", name: ["限流电阻 R1", "Series resistor R1"], min: 0, max: 100, step: 0.01, value: 20, unit: "kΩ", digits: 2 },
    { id: "k2", name: ["开关 K2：0 断开 / 1 合上", "Switch K2: 0 open / 1 closed"], min: 0, max: 1, step: 1, value: 0, unit: "", digits: 0 },
    { id: "R2", name: ["并联电阻箱 R2", "Shunt box R2"], min: 0, max: 2000, step: 0.1, value: 2000, unit: "Ω", digits: 1 },
    { id: "Rgin", name: ["你测得的 Rg", "Your Rg"], min: 0, max: 2000, step: 0.1, value: 0, unit: "Ω", digits: 1 },
    { id: "Rs", name: ["分流电阻 Rs", "Shunt Rs"], min: 0, max: 20, step: 0.001, value: 5, unit: "Ω", digits: 3 },
    { id: "std", name: ["标准表示数（电流 mA / 电压 V）", "Standard meter (mA / V)"], min: 0, max: 20, step: 0.01, value: 20, unit: "", digits: 2 },
    { id: "Rm", name: ["串联电阻 Rm", "Series Rm"], min: 0, max: 60000, step: 1, value: 49000, unit: "Ω", digits: 0 },
  ],
  buttons: [{ id: "submit", name: ["提交 Rg", "Submit Rg"], primary: true }, { id: "sweep", name: ["校准五个点", "Calibrate five points"] }, { id: "clear", name: ["清空校准记录", "Clear calibration"] }],
  tasks: [
    { id: "rg", text: ["半偏法测出表头内阻 Rg，调到“你测得的 Rg”提交（相差 1.5% 以内）。提示：电源用 1.5 V 时误差很大，想想为什么。", "Measure Rg by half deflection and submit (within 1.5%). Hint: with the 1.5 V supply the error is large; think about why."],
      demo: { scene: "rg", set: { E: 9, R1: 89.02, k2: 1, R2: 974.2, Rgin: 985 }, press: ["submit"], wait: 1 } },
    { id: "amp", robot: true, text: ["改装 20 mA 电流表：算出 Rs，再对着标准表微调 Rs，使 20 mA 时满偏误差不超过 0.3%，然后点“校准五个点”。", "20 mA ammeter: compute Rs, fine-tune it against the standard so the error at 20 mA is at most 0.3%, then press “Calibrate five points”."],
      demo: { scene: "amp", set: { Rs: 4.950, std: 20 }, press: ["sweep"], wait: 1 } },
    { id: "volt", text: ["改装 5 V 电压表：算出 Rm 并微调，满量程误差不超过 0.3%，然后校准五个点。", "5 V voltmeter: compute and fine-tune Rm so the full-scale error is at most 0.3%, then calibrate five points."],
      demo: { scene: "volt", set: { Rm: 49015, std: 5 }, press: ["sweep"], wait: 1 } },
  ],
  think: ["半偏法为什么要求 R1 远大于 Rg？改装后的电流表内阻是多少，接进电路会带来什么误差？电压表的“每伏欧姆数”是多少？",
          "Why must R1 be much larger than Rg in the half-deflection method? What is the converted ammeter's resistance, and what error does it bring into a circuit? What is the voltmeter's ohms-per-volt?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const sc = api.scene, p = api.p;
    if (id === "submit") {
      if (sc !== "rg") { s.msg = api.T("在“半偏法测内阻”场景里提交 Rg。", "Submit Rg in the half-deflection scene."); return; }
      if (Math.abs(p.Rgin / RG_J21 - 1) <= 0.015) { api.done("rg"); s.msg = api.T("对了。", "Correct."); }
      else s.msg = api.T("不对。半偏时 R2 = R1·Rg/(R1 + Rg)，R1 小时 R2 比 Rg 小不少；换 9 V 或用这个关系修正。", "Not quite. At half deflection R2 = R1·Rg/(R1 + Rg), well below Rg when R1 is small; use 9 V or correct with this relation.");
    }
    if (id === "clear" && cal_J21[sc]) cal_J21[sc] = [];
    if (id === "sweep") {
      if (sc === "rg") { s.msg = api.T("校准在改装场景里做。", "Calibrate in a conversion scene."); return; }
      const full = sc === "amp" ? 20 : 5, pts = [0.2, 0.4, 0.6, 0.8, 1].map((k) => k * full);
      cal_J21[sc] = pts.map((x) => {
        const Im = sc === "amp" ? x / 1000 * p.Rs / (p.Rs + RG_J21) : x / (RG_J21 + p.Rm);
        return [x, Math.round(reading_J21(sc, Im) * (sc === "amp" ? 100 : 1000)) / (sc === "amp" ? 100 : 1000)];
      });
      const err = Math.abs(cal_J21[sc][4][1] - full) / full;
      if (err <= 0.003) { api.done(sc); s.msg = api.T(`满偏误差 ${(err * 100).toFixed(2)}%，合格。`, `Full-scale error ${(err * 100).toFixed(2)}%: OK.`); }
      else s.msg = api.T(`满偏误差 ${(err * 100).toFixed(2)}%，超过 0.3%，再调。`, `Full-scale error ${(err * 100).toFixed(2)}%, over 0.3%: adjust.`);
    }
  },
  results(api) {
    const out = { R1: api.p.R1.toFixed(2), R2: api.p.R2.toFixed(1), E: api.p.E.toFixed(1) };
    (cal_J21[api.scene] || []).forEach(([x, r], i) => { out[`s${i + 1}`] = String(x); out[`r${i + 1}`] = String(r); });
    return out;
  },
  readouts(api, s) {
    const Im = meter_J21(api), f = api.fmt, sc = api.scene;
    const rows = [[["表头示数", "Movement reading"], `${f(Im / IG_J21 * 100, 1)} ${api.T("格", "div")}（${f(Im * 1e6, 1)} μA）`]];
    if (Im > IG_J21 * 1.05) rows.push([["警告", "Warning"], api.T("超过满偏，表头会打坏！", "Over full scale: the movement will be damaged!")]);
    if (sc !== "rg") {
      const r = reading_J21(sc, Im), std = sc === "amp" ? api.p.std : api.p.std, u = sc === "amp" ? "mA" : "V";
      rows.push([["改装表示数 / 标准表", "Converted / standard"], `${f(r, sc === "amp" ? 2 : 3)} / ${f(std, 2)} ${u}`]);
      const c = cal_J21[sc];
      if (c.length) rows.push([["校准（标准 → 改装）", "Calibration (std → ours)"], c.map(([x, y]) => `${x}→${y}`).join("  ") + " " + u]);
    }
    if (s.msg) rows.push([["提示", "Note"], s.msg]);
    return rows;
  },
  draw(api) {
    const { w, h } = api, css = api.css, Im = meter_J21(api), frac = Math.max(0, Math.min(1.1, Im / IG_J21));
    const cx = w * 0.32, cy = h * 0.62, R = Math.min(w * 0.26, h * 0.5);
    const ctx = api.ctx;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI * 1.15, Math.PI * 1.85); ctx.strokeStyle = css("--ink"); ctx.lineWidth = 2; ctx.stroke();
    const sc = api.scene, full = sc === "amp" ? 20 : sc === "volt" ? 5 : 100;
    for (let k = 0; k <= 10; k++) {
      const a = Math.PI * (1.15 + 0.7 * k / 10), c = Math.cos(a), sn = Math.sin(a);
      api.line(cx + c * R, cy + sn * R, cx + c * (R - (k % 5 ? 8 : 14)), cy + sn * (R - (k % 5 ? 8 : 14)), css("--ink"), 1.5);
      if (k % 2 === 0) api.label(String(+(full * k / 10).toFixed(1)), cx + c * (R + 14), cy + sn * (R + 14) + 4, css("--muted"), 11, "center");
    }
    const a = Math.PI * (1.15 + 0.7 * frac);
    api.line(cx, cy, cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6), css("--red"), 2.5);
    api.circle(cx, cy, 6, css("--ink"));
    api.label(sc === "amp" ? "mA" : sc === "volt" ? "V" : "μA", cx, cy - R * 0.4, css("--ink"), 16, "center");
    // 电路示意
    const x0 = w * 0.62, y0 = h * 0.18, lines = sc === "rg"
      ? [api.T(`E = ${api.p.E} V — R1 = ${api.p.R1.toFixed(2)} kΩ — 表头`, `E = ${api.p.E} V — R1 = ${api.p.R1.toFixed(2)} kΩ — movement`),
         api.T(`R2 = ${api.p.R2.toFixed(1)} Ω 经 K2（${api.p.k2 ? "合上" : "断开"}）并在表头两端`, `R2 = ${api.p.R2.toFixed(1)} Ω across it via K2 (${api.p.k2 ? "closed" : "open"})`)]
      : sc === "amp"
        ? [api.T(`表头 ∥ Rs = ${api.p.Rs.toFixed(3)} Ω`, `movement ∥ Rs = ${api.p.Rs.toFixed(3)} Ω`), api.T("与标准电流表串联", "in series with the standard ammeter")]
        : [api.T(`表头 + Rm = ${api.p.Rm} Ω 串联`, `movement + Rm = ${api.p.Rm} Ω in series`), api.T("与标准电压表并联", "in parallel with the standard voltmeter")];
    lines.forEach((t, i) => api.label(t, x0, y0 + i * 22, css("--ink"), 12));
    const c = cal_J21[sc];
    if (c && c.length) {
      const pts = c.map(([x, y]) => [x, y - x]), m = Math.max(...pts.map((q) => Math.abs(q[1])), full * 0.004);
      api.plot(x0, h * 0.4, w * 0.34, h * 0.45, [{ pts: [[0, 0], ...pts] }], { xmin: 0, xmax: full, ymin: -m * 1.3, ymax: m * 1.3, xlabel: sc === "amp" ? "I / mA" : "U / V", ylabel: api.T("修正值 Δ", "correction Δ") });
    }
  },
});
