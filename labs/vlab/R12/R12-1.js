// R12-1 CAN 总线通信（验证性，第 207 轮新写）。
// 标准帧（11 位 ID）位数：帧头尾固定 44 位 + 3 位帧间隔 + 8n 位数据；位填充（连续 5 个相同位插 1 位）在可填充的 34 + 8n 位里最坏多 ⌊(34 + 8n − 1)/4⌋ 位。
//   8 字节：无填充 111 位，最坏 135 位；1 Mbit/s 时最坏 135 µs。
// 仲裁：各节点同时发 ID，逐位比较，显性 0 压过隐性 1，ID 小的赢、继续发，输的自动退出、稍后重发——所以 ID 就是优先级，急停要给最小的 ID。
// 机器人：6 关节，每个控制周期主站给每个关节发 1 帧指令、每个关节回 1 帧状态（都是 8 字节）：12 帧 × 135 µs = 1.62 ms，
//   总线负载 ≤ 70% 时控制频率最高 432 Hz，可选档里取 400 Hz。经典 CAN 带不动 6 轴 1 kHz（R12-4 换 CAN FD / EtherCAT）。
// 生活：汽车车身网 500 kbit/s，每秒最多传多少条 8 字节报文（最坏情况）：500000/135 ≈ 3704 条。
const DR_R121 = 1e6, bitsOf_R121 = (n, worst) => 47 + 8 * n + (worst ? Math.floor((34 + 8 * n - 1) / 4) : 0);
const F8_R121 = bitsOf_R121(8, true), RATES_R121 = [100, 200, 250, 400, 500, 1000], LOADMAX_R121 = 0.7;
const loadOf_R121 = (rate, joints, br) => 2 * joints * bitsOf_R121(8, true) / br * rate;
const BESTRATE_R121 = Math.max(...RATES_R121.filter((r) => loadOf_R121(r, 6, 1e6) <= LOADMAX_R121)), CARMSG_R121 = 500000 / F8_R121;
const NODES_R121 = [["关节 3", "joint 3", 0x123], ["急停", "e-stop", 0x0A5], ["示教器", "pendant", 0x0A7]];

WQ.lab({
  title: ["R12-1 CAN 总线通信", "R12-1 CAN bus communication"],
  goal: ["算一帧 CAN 报文最坏要多少位、多长时间；看几个节点同时发送时按 ID 逐位仲裁、谁赢；给 6 关节机器人算总线负载，定控制频率；再算汽车车身网每秒能传多少条报文。",
         "Work out how many bits and how long a CAN frame takes in the worst case; watch several nodes transmit at once and arbitrate bit by bit on the ID; compute the bus load of a six-joint robot and set its control rate; then work out how many messages a car body network carries per second."],
  scenes: [
    { id: "bench", name: ["帧与仲裁", "Frames and arbitration"], hide: ["rate", "nin"],
      problem: { title: ["实验台：一帧到底多长，谁先发", "Test rig: how long is a frame, and who sends first?"],
                 text: ["标准帧：固定开销 44 位 + 帧间隔 3 位 + 数据 8n 位，再加位填充。先算 8 字节数据、1 Mbit/s 时最坏一帧多少微秒。再看三个节点（关节 3 ID 0x123、急停 0x0A5、示教器 0x0A7）同时开始发送，逐位仲裁谁赢。", "Standard frame: 44 bits fixed overhead + 3 bits interframe space + 8n data bits, plus stuff bits. First compute the worst-case time of an 8-byte frame at 1 Mbit/s. Then three nodes (joint 3 ID 0x123, e-stop 0x0A5, pendant 0x0A7) start sending together; arbitrate bit by bit."] } },
    { id: "robot", robot: true, name: ["6 关节总线负载", "Six-joint bus load"], hide: ["nbytes", "tin", "win", "nin"],
      problem: { title: ["机器人问题：6 个关节挂一条 CAN，控制周期能多快", "Robot problem: six joints on one CAN bus; how fast can the control loop run?"],
                 text: ["1 Mbit/s，每个周期主站发 6 帧指令、关节回 6 帧状态，都是 8 字节、按最坏帧长算。总线负载不超过 70%（留给诊断、重发）。控制频率最高选哪一档？", "1 Mbit/s; each cycle the master sends six 8-byte command frames and the joints return six status frames, all at worst-case length. Bus load at most 70% (room for diagnostics and retries). Which control rate is the highest allowed?"] } },
    { id: "life", name: ["汽车车身网", "Car body network"], hide: ["nbytes", "tin", "win", "rate"],
      problem: { title: ["生活中的例子：一辆车的 CAN 每秒能传多少条消息", "Everyday example: how many messages per second can a car's CAN carry?"],
                 text: ["车身网 500 kbit/s，报文都是 8 字节，按最坏帧长算，总线 100% 占满时每秒最多多少条？", "The body network runs at 500 kbit/s with 8-byte messages; at worst-case frame length and 100% load, how many messages per second at most?"] } },
  ],
  params: [
    { id: "nbytes", name: ["数据字节数 n", "Data bytes n"], min: 0, max: 8, step: 1, value: 8, unit: "B", digits: 0 },
    { id: "tin", name: ["你算出的最坏帧时间（8 字节、1 Mbit/s）", "Your worst-case frame time (8 B, 1 Mbit/s)"], min: 0, max: 300, step: 1, value: 0, unit: "µs", digits: 0 },
    { id: "win", name: ["谁赢仲裁：0 关节 3 / 1 急停 / 2 示教器", "Arbitration winner: 0 joint 3 / 1 e-stop / 2 pendant"], min: 0, max: 2, step: 1, value: 0, unit: "", digits: 0 },
    { id: "rate", name: ["控制频率档：0 100 / 1 200 / 2 250 / 3 400 / 4 500 / 5 1000 Hz", "Control rate: 0 100 / 1 200 / 2 250 / 3 400 / 4 500 / 5 1000 Hz"], min: 0, max: 5, step: 1, value: 5, unit: "", digits: 0 },
    { id: "nin", name: ["你算出的每秒报文数", "Your messages per second"], min: 0, max: 10000, step: 1, value: 0, unit: "", digits: 0 },
  ],
  buttons: [{ id: "tsub", name: ["提交帧时间", "Submit frame time"], primary: true }, { id: "arb", name: ["三个节点同时发", "All three transmit"] }, { id: "wsub", name: ["提交赢家", "Submit winner"] }, { id: "rsub", name: ["用这个频率", "Use this rate"] }, { id: "nsub", name: ["提交报文数", "Submit messages"] }],
  tasks: [
    { id: "frame", text: ["实验台：算 8 字节数据帧在 1 Mbit/s 时最坏的传输时间，提交（准确到 1 µs）。", "Rig: compute the worst-case time of an 8-byte frame at 1 Mbit/s and submit (to 1 µs)."], demo: { scene: "bench", set: { tin: F8_R121 }, press: ["tsub"], wait: 1 } },
    { id: "arb", text: ["实验台：让三个节点同时发，看逐位仲裁，提交赢家。", "Rig: let the three nodes transmit together, watch the bitwise arbitration and submit the winner."], demo: { scene: "bench", set: { win: 1 }, press: ["arb", "wsub"], wait: 1 } },
    { id: "load", robot: true, text: ["6 关节：选总线负载不超过 70% 的最高控制频率。", "Six joints: choose the highest control rate with bus load ≤ 70%."], demo: { scene: "robot", set: { rate: RATES_R121.indexOf(BESTRATE_R121) }, press: ["rsub"], wait: 1 } },
    { id: "life", text: ["车身网：算每秒最多的报文数，提交（差 1% 以内）。", "Body network: compute the most messages per second and submit (within 1%)."], demo: { scene: "life", set: { nin: Math.round(CARMSG_R121) }, press: ["nsub"], wait: 1 } },
  ],
  think: ["为什么 CAN 仲裁不会把报文撞坏（非破坏性仲裁）？ID 小的总是赢，低优先级的报文会不会一直发不出去？位填充为什么最坏情况要算进去？6 关节机器人要 1 kHz 控制，有哪些办法（两路 CAN、CAN FD、EtherCAT）？",
          "Why does CAN arbitration not corrupt the frames (non-destructive arbitration)? If the lowest ID always wins, can low-priority messages starve? Why must worst-case stuffing be counted? What are the options for a 1 kHz six-joint robot (two CAN buses, CAN FD, EtherCAT)?"],

  reset(api, s) { s.msg = s.msg || ""; },
  change(api, s) { s.msg = ""; },
  action(id, api, s) {
    const p = api.p, sc = api.scene, f = api.fmt;
    if (id === "tsub" && sc === "bench") { if (p.tin === F8_R121) { api.done("frame"); s.msg = api.T(`对了：47 + 64 = 111 位，最坏填充 ${F8_R121 - 111} 位，共 ${F8_R121} 位 = ${F8_R121} µs。`, `Correct: 47 + 64 = 111 bits, worst-case stuffing ${F8_R121 - 111} bits, ${F8_R121} bits = ${F8_R121} µs.`); }
      else s.msg = p.tin === 111 ? api.T("这是不算位填充的。最坏情况要加上填充位。", "That leaves out stuffing; add the worst-case stuff bits.") : api.T("不对：44 + 3 + 8n，再加最坏填充 ⌊(34 + 8n − 1)/4⌋；1 Mbit/s 时每位 1 µs。", "Not right: 44 + 3 + 8n plus worst-case stuffing ⌊(34 + 8n − 1)/4⌋; at 1 Mbit/s each bit is 1 µs."); }
    if (id === "arb" && sc === "bench") { s.arb = true; s.msg = api.T("三个节点同时发 ID，逐位比较：0 压过 1，输了的节点停下来听。", "All three send their IDs; bit by bit, 0 beats 1 and the losers stop and listen."); }
    if (id === "wsub" && sc === "bench") { if (!s.arb) { s.msg = api.T("先让三个节点同时发一次。", "Let the three nodes transmit first."); return; }
      if (p.win === 1) { api.done("arb"); s.msg = api.T("对了：0x0A5 最小。和 0x0A7 一直比到倒数第 2 位才分出来；0x123 在第 3 位就输了。急停要给最小的 ID。", "Correct: 0x0A5 is the smallest. Against 0x0A7 it only wins at the second-to-last bit; 0x123 loses at bit 3. Give the e-stop the smallest ID."); }
      else s.msg = api.T("不对：逐位比较，先出现 0 的赢。", "Not right: compare bit by bit; the first to send a 0 where others send 1 wins."); }
    if (id === "rsub" && sc === "robot") { const r = RATES_R121[p.rate], L = loadOf_R121(r, 6, 1e6);
      if (r === BESTRATE_R121) { api.done("load"); s.msg = api.T(`对了：${r} Hz 时负载 ${f(L * 100, 1)}%；500 Hz 就到 ${f(loadOf_R121(500, 6, 1e6) * 100, 0)}% 了。`, `Correct: ${f(L * 100, 1)}% load at ${r} Hz; 500 Hz would be ${f(loadOf_R121(500, 6, 1e6) * 100, 0)}%.`); }
      else s.msg = L > LOADMAX_R121 ? api.T(`${r} Hz 时负载 ${f(L * 100, 0)}%，超过 70%。`, `${f(L * 100, 0)}% load at ${r} Hz, above 70%.`) : api.T(`${r} Hz 时负载 ${f(L * 100, 0)}%，还能更快。`, `${f(L * 100, 0)}% load at ${r} Hz; it can go faster.`); }
    if (id === "nsub" && sc === "life") { if (Math.abs(p.nin - CARMSG_R121) <= 0.01 * CARMSG_R121) { api.done("life"); s.msg = api.T(`对了：500000 / ${F8_R121} ≈ ${f(CARMSG_R121, 0)} 条/秒；实际车上负载一般控制在一半左右。`, `Correct: 500000 / ${F8_R121} ≈ ${f(CARMSG_R121, 0)} per second; real cars keep the load around half.`); }
      else s.msg = api.T("不对：每秒位数 ÷ 每帧最坏位数。", "Not right: bits per second ÷ worst-case bits per frame."); }
  },
  results(api) { const p = api.p, r = RATES_R121[p.rate]; return { bits: String(bitsOf_R121(p.nbytes, false)), bitsw: String(bitsOf_R121(p.nbytes, true)), f8: String(F8_R121), rate: String(r), load: (loadOf_R121(r, 6, 1e6) * 100).toFixed(1), best: String(BESTRATE_R121), car: CARMSG_R121.toFixed(0) }; },
  readouts(api, s) { const p = api.p, f = api.fmt, rows = [];
    if (api.scene === "bench") rows.push([[`${p.nbytes} 字节帧`, `${p.nbytes}-byte frame`], api.T(`无填充 ${bitsOf_R121(p.nbytes, false)} 位，最坏 ${bitsOf_R121(p.nbytes, true)} 位`, `${bitsOf_R121(p.nbytes, false)} bits without stuffing, ${bitsOf_R121(p.nbytes, true)} worst case`)]);
    if (api.scene === "robot") { const r = RATES_R121[p.rate]; rows.push([["控制频率 / 总线负载", "Control rate / bus load"], `${r} Hz / ${f(loadOf_R121(r, 6, 1e6) * 100, 1)}%`]); }
    if (s.msg) rows.push([["结果", "Result"], s.msg]); return rows; },
  draw(api, s) {
    const { w, h } = api, css = api.css, mu = css("--muted"), sc = api.scene, ink = css("--ink"), p = api.p;
    if (sc === "bench") {
      const n = p.nbytes, segs = [["SOF", 1], ["ID", 11], ["RTR", 1], ["IDE r0", 2], ["DLC", 4], [api.T("数据", "data"), 8 * n], ["CRC", 15], ["CRC del", 1], ["ACK", 2], ["EOF", 7], ["IFS", 3]], tot = segs.reduce((a, b) => a + b[1], 0), x0 = w * 0.04, W = w * 0.92, y = h * 0.12;
      let x = x0; const cols = ["#90caf9", "#ffcc80", "#b0bec5", "#b0bec5", "#c5e1a5", "#ce93d8", "#ef9a9a", "#b0bec5", "#a5d6a7", "#b0bec5", "#eceff1"];
      segs.forEach((g, i) => { const ww = g[1] / tot * W; api.rect(x, y, ww, 28, cols[i], ink); if (ww > 28) api.label(g[0], x + ww / 2, y + 18, ink, 10, "center"); x += ww; });
      api.label(api.T(`${tot} 位（不含填充）`, `${tot} bits (without stuffing)`), x0, y + 46, mu, 12);
      if (s.arb) { const y2 = h * 0.42, bw = W / 13; for (let b = 0; b < 11; b++) api.label(String(10 - b), x0 + (b + 2) * bw + bw / 2, y2 - 8, mu, 10, "center");
        let alive = [true, true, true]; NODES_R121.forEach((nd, i) => api.label(api.T(nd[0], nd[1]) + ` 0x${nd[2].toString(16).toUpperCase().padStart(3, "0")}`, x0, y2 + 18 + i * 30, ink, 11));
        for (let b = 0; b < 11; b++) { const bits = NODES_R121.map((nd) => (nd[2] >> (10 - b)) & 1), bus = Math.min(...bits.filter((_, i) => alive[i]));
          NODES_R121.forEach((nd, i) => { if (!alive[i]) return; const v = bits[i]; api.rect(x0 + (b + 2) * bw + 2, y2 + 4 + i * 30, bw - 4, 22, v ? "#eceff1" : "#1e88e5", ink); api.label(String(v), x0 + (b + 2) * bw + bw / 2, y2 + 20 + i * 30, v ? ink : "#fff", 11, "center"); if (v > bus) alive[i] = false; }); }
        api.label(api.T("蓝 = 显性 0（压过隐性 1）；输掉的节点后面就不画了", "blue = dominant 0 (overrides recessive 1); losers stop being drawn"), x0, y2 + 112, mu, 11); }
    }
    if (sc === "robot") { const bx = w * 0.1, by = h * 0.15, bw = w * 0.8, bh = h * 0.6; api.rect(bx, by, bw, bh, null, css("--line"));
      RATES_R121.forEach((r, i) => { const L = loadOf_R121(r, 6, 1e6), x = bx + bw * (i + 0.2) / RATES_R121.length, ww = bw / RATES_R121.length * 0.6, hh = Math.min(L, 2) / 2 * bh;
        api.rect(x, by + bh - hh, ww, hh, i === p.rate ? (L <= LOADMAX_R121 ? "#43a047" : "#e53935") : "#b0bec5"); api.label(`${r} Hz`, x + ww / 2, by + bh + 16, ink, 11, "center"); api.label(`${api.fmt(L * 100, 0)}%`, x + ww / 2, by + bh - hh - 4, ink, 11, "center"); });
      api.line(bx, by + bh - 0.35 * bh, bx + bw, by + bh - 0.35 * bh, "#fb8c00", 1, [5, 4]); api.label("70%", bx + bw + 4, by + bh - 0.35 * bh + 4, "#ef6c00", 11); api.label(api.T("总线负载（12 帧 × 135 µs × 频率）", "bus load (12 frames × 135 µs × rate)"), bx, by - 8, mu, 12); }
    if (sc === "life") { api.line(w * 0.08, h * 0.5, w * 0.92, h * 0.5, ink, 3); ["ECU", "ABS", "BCM", "IC", "HVAC", "GW"].forEach((n, i) => { const x = w * (0.13 + i * 0.15); api.line(x, h * 0.5, x, h * 0.38, ink, 1.5); api.rect(x - 26, h * 0.28, 52, 30, "#bbdefb", ink, 4); api.label(n, x, h * 0.28 + 20, ink, 11, "center"); });
      api.label("500 kbit/s", w * 0.08, h * 0.6, mu, 12); }
  },
});
