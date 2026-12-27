// WenQuest example CNC controller (第 210 轮，虚拟实验室“数控与 CAM”): a milling controller that behaves like a
// FANUC 0i-class system at the operator's level — modes, reference return, jog / incremental / handwheel, MDI,
// word-based program editing, tool and work offsets (with measurement input), memory operation with single block,
// dry run, block skip, optional stop, machine lock, feed hold, overrides, soft limits, alarms, emergency stop.
//
// It is our own system ("问渠示例数控系统 WQ-0iM"); it copies no FANUC software, screens or trademarks. Alarm numbers
// follow the common 0i numbering so that what students learn carries over to the shop floor.
//
// Machine coordinates are zero at the reference point (as on real machines). The machine file of the virtual
// machine gives each axis a range in the CAM frame and a reference position; `machine = cam − ref`.
//
// The same file is loaded by the lab page (window.WQCNC) and by the Node tests (module.exports).
(function (root) {
"use strict";

const LIN = ["X", "Y", "Z"];
const R2D = 180 / Math.PI;

// ------------------------------------------------------------------ default machine: EX-5AX-AC
const DEFAULT_CFG = {
  name: "WQ-5AX 示例五轴加工中心",
  axes: [   // cam range [min, max] (mm or deg), reference position in the cam frame, rapid (mm/min or deg/min)
    { id: "X", type: "linear", min: -300, max: 300, ref: 300, rapid: 30000 },
    { id: "Y", type: "linear", min: -250, max: 250, ref: 250, rapid: 30000 },
    { id: "Z", type: "linear", min: -350, max: 150, ref: 150, rapid: 30000 },
    { id: "A", type: "rotary", min: -120, max: 30, ref: 0, rapid: 5400 },
    { id: "C", type: "rotary", continuous: true, ref: 0, rapid: 10800 },
  ],
  gauge: 400,          // spindle gauge line above the table at cam Z = 0 (mm)
  maxRpm: 12000,
  tools: 24,
  toolChangeS: 5,
  jogFeed: 2000,       // mm/min at 100 % (the feed override knob also scales jog, as on 0i)
  dryFeed: 3000,
  requireRef: true,    // incremental encoders: reference return after power-on
};

const ALARMS = {
  PS0003: "数位太多（超过 8 位）",
  PS0005: "地址后面没有数据",
  PS0009: "地址不正确",
  PS0010: "不正确的 G 代码",
  PS0011: "没有进给速度（G01/G02/G03 要有 F）",
  PS0021: "选择的平面里没有这根轴（圆弧）",
  PS0022: "圆弧没有给 R 或 I、J、K",
  PS0033: "圆弧终点不在圆上（半径差超过 0.01 mm）",
  PS0071: "找不到数据（检索不到程序或字）",
  PS0073: "程序号已经存在",
  PS0078: "程序号不存在",
  PS0085: "不能在运行中编辑",
  PS0090: "机床锁住时不能回零",
  PS0224: "回零没有完成（开机后先回零）",
  PS0301: "英制（G20）本系统不用",
  PS1101: "没有选刀就换刀（M06 前要有 T）",
  PS5010: "程序结束（%）前没有 M30 / M02",
  EX2000: "整机仿真：撞机，机床已停",
  EX2001: "整机仿真算不了",
  EX2002: "没有刀长，不能运行五轴程序",
  EX1002: "撞坏对刀仪 / Z 设定器（压下超过行程）",
  EX1003: "撞刀：刀具撞进工件或夹具",
  OT0500: "正向超程（软限位）",
  OT0501: "负向超程（软限位）",
  EX1000: "门打开，不能自动运行",
  EX1001: "主轴没有转，不能切削（G01/G02/G03）",
  SV0401: "急停后伺服没准备好，按复位",
};

// ------------------------------------------------------------------ parsing
const ADDR = new Set("ABCDFGHIJKLMNOPQRSTXYZ".split(""));

function tokenizeBlock(text) {      // one block (no ';') → [{a, v, raw}] or throws {code}
  const words = [];
  let s = text.replace(/\([^)]*\)/g, " ").toUpperCase();
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === " " || ch === "\t" || ch === "%") { i++; continue; }
    if (ch === "/" && words.length === 0) { words.push({ a: "/", v: 0, raw: "/" }); i++; continue; }
    if (!ADDR.has(ch)) throw { code: "PS0009", text: ch };
    let j = i + 1;
    while (j < s.length && /[0-9.+-]/.test(s[j])) j++;
    const num = s.slice(i + 1, j);
    if (!num || num === "-" || num === "+" || num === ".") throw { code: "PS0005", text: ch };
    if (num.replace(/[^0-9]/g, "").length > 8) throw { code: "PS0003", text: ch + num };
    const v = Number(num);
    if (!Number.isFinite(v)) throw { code: "PS0005", text: ch + num };
    words.push({ a: ch, v, raw: ch + num, dot: num.includes(".") });
    i = j;
  }
  return words;
}

// program text → { number, blocks: [[raw words]] }; blocks keep the raw words for the editor
function parseProgram(text) {
  const rows = String(text).replace(/\r/g, "").split("\n");
  const blocks = [], src = [];
  let number = null;
  rows.forEach((row, li) => {
    for (const ln of row.split(";")) {
      const t = ln.trim();
      if (!t || t === "%") continue;
      const m = t.match(/^[O:](\d{1,4})\s*(\(.*\))?$/i);
      if (m && number === null && blocks.length === 0) { number = +m[1]; continue; }
      blocks.push(splitWords(t)); src.push(li + 1);
    }
  });
  return { number, blocks, src };
}

function splitWords(t) {   // keeps comments as one word
  const out = [];
  let s = t.toUpperCase(), i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === " " || ch === "\t") { i++; continue; }
    if (ch === "(") { const j = s.indexOf(")", i); const k = j < 0 ? s.length : j + 1; out.push(t.slice(i, k)); i = k; continue; }
    if (ch === "/") { out.push("/"); i++; continue; }
    let j = i + 1;
    while (j < s.length && /[0-9.+-]/.test(s[j])) j++;
    out.push(s.slice(i, j)); i = j;
  }
  return out;
}

function programText(p) {
  return `O${String(p.number).padStart(4, "0")};\n` + p.blocks.map(b => b.join(" ") + ";").join("\n");
}

function p_index(p, line) {      // program line → block index (src keeps the line of each block)
  if (!p.src) return 0;
  let k = 0;
  for (let i = 0; i < p.src.length; i++) { if (p.src[i] <= line) k = i; else break; }
  return k;
}

const fmt = (v, d = 3) => (Math.abs(v) < 0.5 * Math.pow(10, -d) ? 0 : v).toFixed(d);

// ------------------------------------------------------------------ controller
class Controller {
  constructor(cfg = {}) {
    this.cfg = Object.assign({}, DEFAULT_CFG, cfg);
    this.ax = this.cfg.axes.map(a => a.id);
    this.listeners = [];
    this.programs = {};
    this.cur = { prog: null, block: 0, word: 0 };
    this.sw = { SBK: false, BDT: false, OPS: false, DRN: false, MLK: false };
    this.ov = { feed: 100, rapid: 100, spindle: 100 };
    this.hnd = { axis: "X", mul: 10 };
    this.spindle = { dir: 0, s: 0, rpm: 0 };
    this.alarms = []; this.history = []; this.messages = [];
    this.wo = Object.fromEntries(["EXT", "G54", "G55", "G56", "G57", "G58", "G59"].map(k => [k, Object.fromEntries(this.ax.map(a => [a, 0]))]));
    this.to = Array.from({ length: this.cfg.tools + 1 }, () => ({ H: 0, HW: 0, D: 0, DW: 0 }));
    this.path = []; this.parts = 0; this.door = false; this.tool = 1; this.mode = "JOG";
    this.powerOff();
  }

  // ---------------------------------------------------------------- power
  powerOff() {
    this.power = false;
    this.estop = this.estop || false;
    this.m = {}; this.mv = {};
    for (const a of this.cfg.axes) {           // power-on position: somewhere near the middle, not referenced
      const mid = a.type === "linear" ? (a.min + a.max) / 2 - a.ref : 0;
      this.m[a.id] = a.type === "linear" ? Math.round(mid * 0.3 * 1000) / 1000 : 0;
    }
    if (this.mPersist) Object.assign(this.m, this.mPersist);
    Object.assign(this.mv, this.m);
    this.refed = Object.fromEntries(this.ax.map(a => [a, !this.cfg.requireRef]));
    this.emit();
  }

  powerOn() {
    if (this.power) return;
    this.power = true;
    this.mode = this.mode || "JOG";
    this.screen = { fn: "POS", page: 0, cur: 0, col: 0 };
    this.keyBuf = "";
    this.alarms = [];
    this.history = this.history || [];
    this.status = "RSET";
    this.motion = "";
    this.sw = this.sw || { SBK: false, BDT: false, OPS: false, DRN: false, MLK: false };
    this.ov = this.ov || { feed: 100, rapid: 100, spindle: 100 };
    this.hnd = this.hnd || { axis: "X", mul: 10 };
    this.spindle = { dir: 0, s: 0, rpm: 0 };
    this.coolant = false;
    this.light = true;
    this.door = this.door ?? false;    // true = open
    this.tool = this.tool ?? 1;
    this.selT = null;
    this.rel = Object.fromEntries(this.ax.map(a => [a, 0]));
    this.relBase = Object.fromEntries(this.ax.map(a => [a, this.m[a]]));
    this.wo = this.wo || Object.fromEntries(["EXT", "G54", "G55", "G56", "G57", "G58", "G59"].map(k => [k, Object.fromEntries(this.ax.map(a => [a, 0]))]));
    this.to = this.to || Array.from({ length: this.cfg.tools + 1 }, () => ({ H: 0, HW: 0, D: 0, DW: 0 }));
    this.mdi = { number: 0, blocks: [] };
    this.cur = { prog: this.cur?.prog ?? null, block: 0, word: 0 };
    this.parts = this.parts || 0;
    this.runTime = this.runTime || 0;
    this.cycleTime = 0;
    this.path = [];
    this.messages = [];
    this.resetModal();
    this.exec = null;        // running program context
    this.jog = null;         // {axis, dir}
    this.hTarget = null;     // handwheel pending distance per axis
    if (this.estop) this.raise("SV0401");
    this.emit();
  }

  resetModal() {
    this.modal = { mot: 0, dist: 90, plane: 17, wcs: "G54", tlc: 0, h: 0, cyc: 80, ret: 98, F: 0, S: this.spindle?.s || 0, cr: null, cutterComp: 40 };
  }

  on(fn) { this.listeners.push(fn); }
  emit(ev) { for (const f of this.listeners) try { f(ev || "change", this); } catch (e) { /* ui errors never stop the controller */ } }

  // ---------------------------------------------------------------- alarms
  raise(code, extra) {
    if (this.alarms.some(a => a.code === code)) return;
    const a = { code, text: ALARMS[code] + (extra ? `：${extra}` : ""), t: Date.now() };
    this.alarms.push(a);
    this.history.unshift(a);
    this.history.length = Math.min(this.history.length, 50);
    this.stopMotion("ALM");
    if (this.screen) { this.screen.fn = "MSG"; this.screen.page = 0; }
    this.emit("alarm");
  }
  get alarm() { return this.alarms.length > 0; }

  stopMotion(st) {
    this.jog = null; this.hTarget = null;
    if (this.exec) { this.exec.held = true; this.exec.seg = null; }
    if (st === "ALM") { this.exec = null; this.status = "RSET"; this.motion = ""; }
  }

  // ---------------------------------------------------------------- coordinates
  axisCfg(a) { return this.cfg.axes.find(x => x.id === a); }
  woSum(a) { return (this.wo.EXT[a] || 0) + (this.wo[this.modal.wcs][a] || 0); }
  tlen() { return this.modal.tlc ? (this.to[this.modal.h]?.H || 0) + (this.to[this.modal.h]?.HW || 0) : 0; }
  absOf(mpos) { const o = {}; for (const a of this.ax) o[a] = mpos[a] - this.woSum(a) - (a === "Z" ? this.tlen() : 0); return o; }
  get abs() {
    if (this.exec && this.exec.play && this.playAbs) return { ...this.absOf(this.mv), ...this.playAbs };
    return this.absOf(this.mv);
  }
  get relPos() { const o = {}; for (const a of this.ax) o[a] = this.mv[a] - this.relBase[a]; return o; }
  toMachine(work) { const o = {}; for (const a of this.ax) o[a] = work[a] + this.woSum(a) + (a === "Z" ? this.tlen() : 0); return o; }
  camQ() { const q = {}; for (const a of this.cfg.axes) q[a.id] = this.m[a.id] + a.ref; return q; }

  // what the CAM simulation needs (tool length and G54 in the cam frame)
  camEntries() {
    const g = this.wo.G54, e = this.wo.EXT, t = this.tool;
    const ref = id => this.axisCfg(id).ref;
    return {
      tool_len_mm: { [String(t)]: (this.to[t]?.H || 0) + (this.to[t]?.HW || 0) },
      g54_mm: [g.X + e.X + ref("X"), g.Y + e.Y + ref("Y"), g.Z + e.Z + ref("Z") + this.cfg.gauge],
    };
  }

  limitOf(a, v) {     // → null when inside, else "OT0500"/"OT0501"
    const c = this.axisCfg(a);
    if (c.continuous || !this.refed[a]) return null;
    if (v > c.max - c.ref + 1e-6) return "OT0500";
    if (v < c.min - c.ref - 1e-6) return "OT0501";
    return null;
  }

  // ---------------------------------------------------------------- operator panel
  mcp(name, down = true) {
    if (name === "PWR_ON") return this.powerOn();
    if (name === "PWR_OFF") { this.mPersist = { ...this.m }; return this.powerOff(); }
    if (name === "ESTOP") {
      this.estop = down;
      if (!this.power) return this.emit();
      if (down) { this.stopMotion("ALM"); this.spindle.dir = 0; this.spindle.rpm = 0; this.coolant = false; this.raise("SV0401"); }
      return this.emit();
    }
    if (!this.power) return;
    if (name === "DOOR") { this.door = !this.door; if (this.door && this.exec && !this.sw.DRN) this.feedHold(); return this.emit(); }
    if (name === "LIGHT") { this.light = !this.light; return this.emit(); }
    if (["EDIT", "MEM", "MDI", "REF", "JOG", "INC", "HND"].includes(name)) {
      if (this.exec && !this.exec.held && name !== this.mode) this.feedHold();
      this.mode = name; this.jog = null; this.hTarget = null;
      if (name === "MDI" || name === "EDIT" || name === "MEM") { this.screen.fn = "PROG"; this.screen.page = 0; }
      return this.emit();
    }
    if (name in this.sw) {
      if (name === "MLK" && this.exec) return;
      this.sw[name] = !this.sw[name];
      if (name === "MLK" && !this.sw.MLK) Object.assign(this.mv, this.m);
      return this.emit();
    }
    if (this.estop || this.alarms.some(a => a.code === "SV0401")) return;
    if (name === "CW" || name === "CCW" || name === "SSTOP") {
      if (!["JOG", "INC", "HND", "REF"].includes(this.mode) || this.exec) return;
      if (name === "SSTOP") this.spindle.dir = 0;
      else { this.spindle.dir = name === "CW" ? 1 : -1; if (!this.spindle.s) this.spindle.s = 500; }
      return this.emit();
    }
    if (name === "COOL") { this.coolant = !this.coolant; return this.emit(); }
    if (name === "START") return down && this.cycleStart();
    if (name === "HOLD") return down && this.feedHold();
    const j = name.match(/^J([+-])([XYZAC])$/);
    if (j) return this.jogKey(j[2], j[1] === "+" ? 1 : -1, down);
    if (name === "RAPID") { this.rapidKey = down; return this.emit(); }
  }

  set(key, v) {
    if (key === "feedOv") this.ov.feed = Math.max(0, Math.min(150, v));
    else if (key === "rapidOv") this.ov.rapid = v;
    else if (key === "spOv") this.ov.spindle = Math.max(50, Math.min(120, v));
    else if (key === "hAxis") this.hnd.axis = v;
    else if (key === "hMul") this.hnd.mul = v;
    this.emit();
  }

  jogKey(a, dir, down) {
    if (this.alarm || this.estop || this.exec) return;
    if (!this.ax.includes(a)) return;
    if (this.mode === "REF") {
      if (!down) return;
      if (this.sw.MLK) return this.raise("PS0090");
      if (dir < 0 && this.axisCfg(a).type === "linear") return;  // reference return is toward + on every linear axis
      this.jog = { axis: a, dir: Math.sign(-this.m[a]) || 1, ref: true };
      if (Math.abs(this.m[a]) < 1e-9) { this.refed[a] = true; this.jog = null; }
      return this.emit();
    }
    if (this.mode === "JOG") { this.jog = down ? { axis: a, dir } : null; return this.emit(); }
    if (this.mode === "INC" && down) {
      const step = this.hnd.mul * 0.001;
      this.hTarget = { [a]: (this.hTarget?.[a] || 0) + dir * step };
      return this.emit();
    }
  }

  handle(detents) {       // handwheel: + = clockwise
    if (!this.power || this.mode !== "HND" || this.alarm || this.estop || this.exec) return;
    const a = this.hnd.axis;
    if (!a || a === "OFF" || !this.ax.includes(a)) return;
    const step = this.hnd.mul * 0.001;
    this.hTarget = this.hTarget || {};
    this.hTarget[a] = (this.hTarget[a] || 0) + detents * step;
    this.emit();
  }

  // ---------------------------------------------------------------- MDI keyboard and screen keys
  key(k) {
    if (!this.power) return;
    const s = this.screen;
    if (["POS", "PROG", "OFS", "SYS", "MSG", "GRAPH"].includes(k)) { s.fn = k; s.page = 0; s.cur = 0; s.col = 0; return this.emit(); }
    if (k === "RESET") return this.reset();
    if (k === "CAN") { this.keyBuf = this.keyBuf.slice(0, -1); return this.emit(); }
    if (k === "SHIFT" || k === "HELP") return;
    if (k === "EOB") { this.keyBuf += ";"; return this.emit(); }
    if (k.length === 1) { if (this.keyBuf.length < 64) this.keyBuf += k; return this.emit(); }
    if (/^SOFT\d$/.test(k)) return this.soft(+k.slice(4));
    if (k === "PGUP" || k === "PGDN" || k === "UP" || k === "DOWN" || k === "LEFT" || k === "RIGHT") return this.cursor(k);
    if (k === "INPUT") return this.input(false);
    if (k === "INSERT" || k === "ALTER" || k === "DELETE") return this.edit(k);
  }

  softLabels() {
    const s = this.screen;
    if (!this.power) return [];
    switch (s.fn) {
      case "POS": return ["绝对", "相对", "综合", "预置", "归零"];
      case "PROG": return this.mode === "EDIT" ? ["程序", "目录", "", "O检索", "新建"] : this.mode === "MDI" ? ["程序", "", "", "", "清除"] : ["程序", "目录", "检视", "O检索", ""];
      case "OFS": return s.page === 0 ? ["刀偏", "设定", "坐标系", "测量", "+输入"] : s.page === 2 ? ["刀偏", "设定", "坐标系", "测量", "+输入"] : ["刀偏", "设定", "坐标系", "", ""];
      case "MSG": return ["报警", "履历", "", "", ""];
      case "GRAPH": return ["XY", "XZ", "YZ", "", "清除"];
      case "SYS": return ["系统", "", "", "", ""];
    }
    return [];
  }

  soft(i) {
    const s = this.screen;
    if (i === 0 || i === 6) return;   // the arrow keys at both ends just page the labels; nothing hidden here
    const lab = this.softLabels()[i - 1];
    if (!lab) return;
    if (s.fn === "POS") {
      if (lab === "绝对") s.page = 0; else if (lab === "相对") s.page = 1; else if (lab === "综合") s.page = 2;
      else if (lab === "归零" || lab === "预置") {
        const m = this.keyBuf.match(/^([XYZAC])(-?[\d.]*)$/);
        if (!m) return this.msg("先键入轴名，例如 X，再按[归零]");
        const v = lab === "预置" && m[2] ? +m[2] : 0;
        this.relBase[m[1]] = this.mv[m[1]] - v; this.keyBuf = "";
      }
      return this.emit();
    }
    if (s.fn === "PROG") {
      if (lab === "程序") s.page = 0;
      else if (lab === "目录") s.page = 1;
      else if (lab === "检视") s.page = 2;
      else if (lab === "O检索") this.searchProgram();
      else if (lab === "新建") this.edit("INSERT");
      else if (lab === "清除") { this.mdi = { number: 0, blocks: [] }; this.cur.word = 0; this.cur.block = 0; }
      return this.emit();
    }
    if (s.fn === "OFS") {
      if (lab === "刀偏") { s.page = 0; s.cur = Math.max(1, s.cur || 1); }
      else if (lab === "设定") s.page = 1;
      else if (lab === "坐标系") { s.page = 2; }
      else if (lab === "测量") this.measure();
      else if (lab === "+输入") this.input(true);
      return this.emit();
    }
    if (s.fn === "MSG") { s.page = lab === "履历" ? 1 : 0; return this.emit(); }
    if (s.fn === "GRAPH") { if (lab === "清除") this.path = []; else s.page = ["XY", "XZ", "YZ"].indexOf(lab); return this.emit(); }
  }

  msg(t) { this.messages = [t]; this.emit("message"); }

  cursor(k) {
    const s = this.screen;
    if (s.fn === "OFS") {
      if (s.page === 0) {
        if (k === "UP") s.cur = Math.max(1, (s.cur || 1) - 1);
        if (k === "DOWN") s.cur = Math.min(this.cfg.tools, (s.cur || 1) + 1);
        if (k === "PGUP") s.cur = Math.max(1, (s.cur || 1) - 8);
        if (k === "PGDN") s.cur = Math.min(this.cfg.tools, (s.cur || 1) + 8);
        if (k === "LEFT") s.col = Math.max(0, s.col - 1);
        if (k === "RIGHT") s.col = Math.min(3, s.col + 1);
      } else if (s.page === 2) {       // rows: EXT G54..G59 × axes
        const n = this.ax.length;
        if (k === "UP") s.cur = Math.max(0, s.cur - 1);
        if (k === "DOWN") s.cur = Math.min(7 * n - 1, s.cur + 1);
        if (k === "PGUP") s.cur = Math.max(0, s.cur - n);
        if (k === "PGDN") s.cur = Math.min(7 * n - 1, s.cur + n);
      }
      return this.emit();
    }
    if (s.fn === "PROG") {
      if (this.mode === "EDIT" && this.cur.prog == null) return;
      if (this.mode === "EDIT" && this.keyBuf.match(/^O\d+$/) && k === "DOWN") return this.searchProgram();
      const p = this.mode === "MDI" ? this.mdi : this.programs[this.cur.prog];
      if (!p || this.exec) return;
      const c = this.cur, nb = p.blocks.length;
      if (!nb) return;
      if (k === "RIGHT") { c.word++; if (c.word >= p.blocks[c.block].length) { if (c.block < nb - 1) { c.block++; c.word = 0; } else c.word--; } }
      if (k === "LEFT") { c.word--; if (c.word < 0) { if (c.block > 0) { c.block--; c.word = p.blocks[c.block].length - 1; } else c.word = 0; } }
      if (k === "DOWN") { c.block = Math.min(nb - 1, c.block + 1); c.word = 0; }
      if (k === "UP") { c.block = Math.max(0, c.block - 1); c.word = 0; }
      if (k === "PGDN") { c.block = Math.min(nb - 1, c.block + 10); c.word = 0; }
      if (k === "PGUP") { c.block = Math.max(0, c.block - 10); c.word = 0; }
      return this.emit();
    }
    if (s.fn === "MSG" || s.fn === "POS") return;
  }

  // ---------------------------------------------------------------- programs
  addProgram(text, opts = {}) {
    const p = parseProgram(text);
    if (p.number == null) p.number = opts.number || 1;
    p.locked = !!opts.locked || !!opts.cam;
    p.cam = opts.cam || null;          // {job}: run by the whole-machine simulation (5-axis, RTCP), see camStart
    this.programs[p.number] = p;
    if (this.cur.prog == null) { this.cur.prog = p.number; this.cur.block = 0; this.cur.word = 0; }
    this.emit();
    return p.number;
  }

  searchProgram() {
    const m = this.keyBuf.match(/^O(\d{1,4})$/);
    if (!m) return this.msg("键入程序号，例如 O1000，再按[O检索]或↓");
    if (!this.programs[+m[1]]) return this.raise("PS0071", `O${m[1].padStart(4, "0")}`);
    if (this.exec) return this.raise("PS0085");
    this.cur = { prog: +m[1], block: 0, word: 0 };
    this.keyBuf = ""; this.screen.page = 0;
    this.emit();
  }

  edit(k) {
    if (this.screen.fn !== "PROG") return;
    if (!(this.mode === "EDIT" || this.mode === "MDI")) return this.msg("编辑要在“编辑”或“MDI”方式");
    if (this.exec && this.mode === "MDI") return this.raise("PS0085");
    const buf = this.keyBuf.trim();
    const isMdi = this.mode === "MDI";
    // new program / delete program by number
    if (!isMdi && /^O\d{1,4}$/.test(buf)) {
      const n = +buf.slice(1);
      if (k === "INSERT") {
        if (this.programs[n]) return this.raise("PS0073", buf);
        this.programs[n] = { number: n, blocks: [] };
        this.cur = { prog: n, block: 0, word: -1 };
      } else if (k === "DELETE") {
        if (!this.programs[n]) return this.raise("PS0071", buf);
        delete this.programs[n];
        if (this.cur.prog === n) { const ks = Object.keys(this.programs); this.cur = { prog: ks.length ? +ks[0] : null, block: 0, word: 0 }; }
      }
      this.keyBuf = ""; return this.emit();
    }
    const p = isMdi ? this.mdi : this.programs[this.cur.prog];
    if (!p) return this.msg("先建立或检索一个程序（键入 O1234 按 INSERT）");
    if (p.locked && !isMdi) return this.msg("这个程序受保护，复制后再改");
    const c = this.cur;
    if (k === "DELETE") {
      if (!p.blocks.length) return;
      if (buf) return this.msg("删除字时缓冲区要空着；删除程序键入 O 号再按 DELETE");
      const b = p.blocks[c.block];
      b.splice(c.word, 1);
      if (!b.length) { p.blocks.splice(c.block, 1); c.block = Math.max(0, Math.min(c.block, p.blocks.length - 1)); c.word = 0; }
      else c.word = Math.min(c.word, b.length - 1);
      return this.emit();
    }
    if (!buf) return;
    // validate the words in the buffer
    const pieces = buf.split(";");
    const parsed = [];
    for (const piece of pieces) {
      const t = piece.trim();
      try { tokenizeBlock(t); } catch (e) { return this.raise(e.code, e.text); }
      parsed.push(t ? splitWords(t) : []);
    }
    if (k === "ALTER") {
      if (!p.blocks.length || pieces.length > 1) return this.msg("ALTER 只换光标处的一个字");
      p.blocks[c.block].splice(c.word, 1, ...parsed[0]);
      this.keyBuf = ""; return this.emit();
    }
    // INSERT: after the cursor word; ';' splits the block there
    if (!p.blocks.length) { p.blocks.push([]); c.block = 0; c.word = -1; }
    let b = p.blocks[c.block];
    const tail = b.splice(c.word + 1);
    b.push(...parsed[0]);
    c.word = b.length - 1;
    for (let i = 1; i < parsed.length; i++) {
      const nb = parsed[i];
      p.blocks.splice(c.block + 1, 0, nb);
      c.block++; c.word = nb.length - 1;
      b = nb;
    }
    if (parsed.length > 1 && !b.length) c.word = -1;
    b.push(...tail);
    p.blocks = p.blocks.filter((x, i) => x.length || i === c.block);
    this.keyBuf = "";
    this.emit();
  }

  // ---------------------------------------------------------------- offsets
  ofsTarget() {
    const s = this.screen;
    if (s.fn !== "OFS") return null;
    if (s.page === 0) return { kind: "tool", n: Math.max(1, s.cur || 1), field: ["H", "HW", "D", "DW"][s.col] };
    if (s.page === 2) { const n = this.ax.length; return { kind: "wcs", set: ["EXT", "G54", "G55", "G56", "G57", "G58", "G59"][Math.floor(s.cur / n)], axis: this.ax[s.cur % n] }; }
    return null;
  }

  input(add) {
    const t = this.ofsTarget();
    if (!t) return;
    let buf = this.keyBuf.trim();
    if (t.kind === "wcs") { const m = buf.match(/^([XYZAC])(.*)$/); if (m) { if (m[1] !== t.axis) return this.msg(`光标在 ${t.axis} 轴，键入的是 ${m[1]}`); buf = m[2]; } }
    if (!/^-?\d*\.?\d+$/.test(buf)) return this.msg("键入数值再按 INPUT（例如 -123.456）");
    const v = +buf;
    if (t.kind === "tool") this.to[t.n][t.field] = add ? this.to[t.n][t.field] + v : v;
    else this.wo[t.set][t.axis] = add ? this.wo[t.set][t.axis] + v : v;
    this.keyBuf = "";
    this.emit("offset");
  }

  // measurement input (C input): the operator touches off and types where the tool is
  measure() {
    const t = this.ofsTarget();
    if (!t) return;
    if (!this.refed[t.axis || "Z"]) return this.raise("PS0224");
    const buf = this.keyBuf.trim();
    if (t.kind === "wcs") {
      const m = buf.match(/^([XYZAC])(-?\d*\.?\d*)$/);
      if (!m || m[1] !== t.axis) return this.msg(`键入 ${t.axis} 和刀具现在所在的工件坐标值（例如 ${t.axis}0），再按[测量]`);
      const v = m[2] === "" ? 0 : +m[2];
      // work offset = machine position − typed value; Z also takes off the length (H) of the tool in the spindle,
      // so that G43 H<that tool> puts the tip on the measured surface (the "tool length = gauge to tip" method)
      const other = t.set === "EXT" ? 0 : this.wo.EXT[t.axis];
      const len = (this.to[this.tool]?.H || 0) + (this.to[this.tool]?.HW || 0);
      this.wo[t.set][t.axis] = this.m[t.axis] - v - other - (t.axis === "Z" ? len : 0);
    } else {
      if (t.field !== "H") return this.msg("测量只用于长度形状（H）");
      const m = buf.match(/^Z?(-?\d*\.?\d*)$/);
      if (!m) return this.msg("键入 Z 和刀尖现在的工件坐标（例如 Z0 或对刀块高度 Z50），再按[测量]");
      const v = m[1] === "" ? 0 : +m[1];
      // tool length = machine Z − work offset Z − where the tip is
      this.to[t.n].H = this.m.Z - this.woSum("Z") - v;
    }
    this.keyBuf = "";
    this.emit("offset");
  }

  // ---------------------------------------------------------------- reset / start / hold
  reset() {
    if (this.estop) return;
    this.alarms = []; this.crashed = null;
    this.exec = null; this.jog = null; this.hTarget = null;
    this.status = "RSET"; this.motion = "";
    this.spindle.dir = 0;
    this.coolant = false;
    const keep = { wcs: this.modal.wcs };
    this.resetModal(); Object.assign(this.modal, keep);
    if (this.mode === "MEM" && this.cur.prog != null) { this.cur.block = 0; this.cur.word = 0; }
    if (this.mode === "MDI") { this.mdi = { number: 0, blocks: [] }; this.cur.block = 0; this.cur.word = 0; }
    if (this.sw.MLK) Object.assign(this.mv, this.m);
    this.emit("reset");
  }

  cycleStart() {
    if (this.estop || this.alarm) return;
    if (this.exec && this.exec.held) { this.exec.held = false; this.status = "STRT"; return this.emit(); }
    if (this.exec) return;
    if (this.mode !== "MEM" && this.mode !== "MDI") return;
    if (this.door && !this.sw.DRN) return this.raise("EX1000");
    if (this.cfg.requireRef && !this.sw.MLK && LIN.some(a => !this.refed[a])) return this.raise("PS0224");
    const p = this.mode === "MDI" ? this.mdi : this.programs[this.cur.prog];
    if (!p || !p.blocks.length) return this.msg("没有可运行的程序");
    if (p.cam && this.mode === "MEM") return this.camStart(p);
    this.exec = { prog: p, mdi: this.mode === "MDI", bi: this.mode === "MDI" ? 0 : this.cur.block, ops: [], seg: null, held: false, wait: 0 };
    this.status = "STRT";
    this.cycleTime = 0;
    this.emit("start");
  }

  // ---------------------------------------------------------------- whole-machine simulation playback
  // The host computes the run with WenQuest CAM (cam_api) from the operator's offsets; the controller plays it back
  // under the operator's hand: single block, feed hold, feed override, reset, and stops with an alarm where it crashes.
  camStart(p) {
    if (!this.camHook) return this.msg("这台机床的整机仿真没有接上");
    const tw = p.blocks.map(b => b.join(" ")).find(x => /\bT\d+/.test(x) && /\bM0?6\b/.test(x));
    const t = tw ? +tw.match(/\bT(\d+)/)[1] : this.tool;           // the program's tool (T1 M06 at its start)
    const len = (this.to[t]?.H || 0) + (this.to[t]?.HW || 0);
    if (!len) return this.raise("EX2002", `T${t} 的长度形状 H 是 0`);
    this.progTool = t;
    this.exec = { prog: p, play: null, loading: true, held: false, bi: this.cur.block };
    this.status = "STRT"; this.cycleTime = 0; this.motion = "";
    this.msg("整机仿真计算中…");
    const keep = this.tool; this.tool = t; const req = this.camEntries(); this.tool = keep;
    Promise.resolve(this.camHook(p.cam, req)).then(res => this.camLoaded(p, res), e => { this.exec = null; this.raise("EX2001", String(e && e.message || e)); });
    this.emit("start");
  }

  camLoaded(p, res) {
    const ex = this.exec;
    if (!ex || ex.prog !== p) return;
    if (!res || res.status === "not_installed") { this.exec = null; this.status = "RSET"; return this.raise("EX2001", res && res.text || ""); }
    const errs = (res.checks || []).filter(c => c.level === "error");
    const lines = errs.map(c => c.line).filter(x => x != null);
    const crashLine = lines.length ? Math.min(...lines) : (errs.length ? 0 : null);
    // lead-in: the simulation starts where the first move starts; the machine gets there from where it is now, the way
    // the program's own first blocks take it (tool change at the Z reference, A/C turn, then X/Y and Z)
    const fr = res.frames || [];
    const lineOf = re => { const i = p.blocks.findIndex(b => re.test(b.join(" "))); return i >= 0 && p.src ? p.src[i] : (fr[0] ? fr[0].line : 0); };
    const pre = [], q = this.camQ(), zref = this.axisCfg("Z").ref;
    const push = (to, line, wait = 0) => { const from = pre.length ? pre[pre.length - 1].q : q; const qq = { ...from, ...to }; let T = wait;
      for (const a of this.ax) T = Math.max(T, Math.abs(qq[a] - from[a]) / this.axisCfg(a).rapid * 60); pre.push({ q: qq, line, rapid: true, dt: T }); };
    if (fr.length) {
      const f0 = fr[0].q;
      push({ Z: zref }, lineOf(/\bM0?6\b/));
      if (this.progTool !== this.tool) push({}, lineOf(/\bM0?6\b/), this.cfg.toolChangeS);
      push({ A: f0.A ?? 0, C: f0.C ?? 0 }, lineOf(/\bA-?[\d.]+|\bC-?[\d.]+/));
      push({ X: f0.X, Y: f0.Y }, fr[0].line);
      push({ Z: f0.Z }, fr[0].line);
    }
    let t0 = 0;
    const frames = [{ t: 0, q, line: pre.length ? pre[0].line : 0, rapid: true }];
    for (const s of pre) { t0 += s.dt; frames.push({ t: t0, q: s.q, line: s.line, rapid: true }); }
    frames.forEach((f, i) => { if (i < frames.length - 1) f.line = frames[i + 1].line; });
    for (const f of fr) frames.push({ ...f, t: f.t + t0 });
    ex.play = { res: { ...res, frames }, t: 0, fi: 0, crashLine, crashText: errs.length ? errs[0].text : "", lastLine: -1, lead: frames.length - fr.length };
    ex.loading = false;
    this.messages = [];
    const txt = p.blocks.map(b => b.join(" ")).join("\n");          // spindle and coolant as the program commands them
    const sw = txt.match(/\bS(\d+)/);
    if (sw) { this.spindle.s = +sw[1]; this.modal.S = +sw[1]; }
    if (/\bM0?3\b/.test(txt)) this.spindle.dir = 1; else if (/\bM0?4\b/.test(txt)) this.spindle.dir = -1;
    if (/\bM0?8\b/.test(txt)) this.coolant = true;
    if (crashLine === 0) { this.exec = null; this.status = "RSET"; return this.raise("EX2000", ex.play.crashText); }
    this.emit("camloaded");
  }

  playStep(dt) {
    const ex = this.exec, pl = ex.play, fr = pl.res.frames;
    if (!fr || !fr.length) { this.finish(); return false; }
    const cur = fr[Math.min(pl.fi, fr.length - 1)];
    const k = cur.rapid ? this.rapidFactor() : this.ov.feed / 100;
    if (k <= 0) { this.motion = ""; return false; }
    pl.t += dt * k;
    while (pl.fi < fr.length - 1 && fr[pl.fi + 1].t <= pl.t) pl.fi++;
    const a = fr[pl.fi], b = fr[Math.min(pl.fi + 1, fr.length - 1)];
    const s = b.t > a.t ? Math.max(0, Math.min(1, (pl.t - a.t) / (b.t - a.t))) : 1;
    const q = {}; for (const ax of this.ax) q[ax] = a.q[ax] + ((b.q[ax] ?? a.q[ax]) - a.q[ax]) * s;
    this.playQ = q;
    for (const c of this.cfg.axes) { this.mv[c.id] = q[c.id] - c.ref; if (!this.sw.MLK) this.m[c.id] = this.mv[c.id]; }
    this.playAbs = this.progPoint(a, b, s, pl.res.machine && pl.res.machine.tip0);
    this.motion = "MTN";
    // block tracking (the simulation reports the program line of each move)
    const line = a.line;
    if (this.progTool && this.tool !== this.progTool && pl.fi >= 2) this.tool = this.progTool;
    if (line !== pl.lastLine) {
      const bi = p_index(ex.prog, line);
      if (pl.lastLine !== -1 && this.sw.SBK) { pl.lastLine = line; this.cur.block = bi; ex.held = true; this.status = "STOP"; this.motion = ""; this.emit("block"); return true; }
      pl.lastLine = line; this.cur.block = bi; this.emit("block");
    }
    if (pl.crashLine != null && pl.fi >= pl.lead && line >= pl.crashLine) {
      this.exec = null;
      this.raise("EX2000", pl.crashText);
      this.crashed = { line, q };
      this.emit("crash");
      return true;
    }
    if (pl.t >= fr[fr.length - 1].t) {
      this.parts += 1; this.spindle.dir = 0; this.coolant = false; this.cur.block = 0;
      this.finish();
    }
    return true;
  }

  progPoint(a, b, s, tip0) {    // tool tip in program coordinates: work⁻¹ · tool · tip0 (interpolated between frames)
    if (!tip0 || !a.work || !a.tool) return null;
    const lerp = (x, y) => x.map((v, i) => v + ((y ? y[i] : v) - v) * s);
    const W = lerp(a.work, b.work), T = lerp(a.tool, b.tool);
    const tp = [0, 1, 2].map(r => T[r * 4] * tip0[0] + T[r * 4 + 1] * tip0[1] + T[r * 4 + 2] * tip0[2] + T[r * 4 + 3]);
    const d = [tp[0] - W[3], tp[1] - W[7], tp[2] - W[11]];       // rigid inverse: Rᵀ (p − t)
    return { X: W[0] * d[0] + W[4] * d[1] + W[8] * d[2], Y: W[1] * d[0] + W[5] * d[1] + W[9] * d[2], Z: W[2] * d[0] + W[6] * d[1] + W[10] * d[2] };
  }

  feedHold() {
    if (!this.exec) return;
    this.exec.held = true; this.status = "HOLD";
    this.emit();
  }

  // ---------------------------------------------------------------- interpreter
  // one block → list of ops; changes the modal state. Throws {code, text}.
  interpret(words) {
    const md = this.modal;
    const w = {}, gs = [], ms = [];
    for (const x of words) {
      if (x.a === "G") gs.push(x.v);
      else if (x.a === "M") ms.push(x.v);
      else w[x.a] = x.v;
    }
    const ops = [];
    let nonModal = null, cycleWords = false;
    for (const g of gs) {
      if ([0, 1, 2, 3].includes(g)) md.mot = g;
      else if (g === 4) nonModal = 4;
      else if ([17, 18, 19].includes(g)) md.plane = g;
      else if (g === 20) throw { code: "PS0301" };
      else if (g === 21 || g === 94 || g === 15 || g === 69 || g === 50 || g === 64) { /* accepted, no effect here */ }
      else if (g === 28 || g === 53) nonModal = g;
      else if (g === 40) md.cutterComp = 40;
      else if (g === 41 || g === 42) { md.cutterComp = g; this.msg("提示：本样品不仿真刀具半径补偿 G41/G42，刀心按编程轨迹走"); }
      else if (g === 43) { md.tlc = 1; md.h = w.H ?? md.h; }
      else if (g === 49) { md.tlc = 0; }
      else if (g >= 54 && g <= 59 && Number.isInteger(g)) md.wcs = "G" + g;
      else if (g === 80) { md.cyc = 80; md.cr = null; }
      else if ([73, 81, 82, 83, 85, 86].includes(g)) { md.cyc = g; md.cr = md.cr || {}; cycleWords = true; }
      else if (g === 90 || g === 91) md.dist = g;
      else if (g === 98 || g === 99) md.ret = g;
      else throw { code: "PS0010", text: "G" + g };
    }
    if (w.F != null) md.F = w.F;
    if (w.S != null) { md.S = w.S; this.spindle.s = w.S; }
    if (w.T != null) this.selT = w.T;
    if (w.H != null && gs.includes(43)) md.h = w.H;
    const axesIn = this.ax.filter(a => w[a] != null);

    // M codes that act before motion
    for (const m of ms) {
      if (m === 3 || m === 4) ops.push({ t: "spindle", dir: m === 3 ? 1 : -1 });
      else if (m === 5) ops.push({ t: "spindle", dir: 0 });
      else if (m === 8) ops.push({ t: "cool", on: true });
      else if (m === 9) ops.push({ t: "cool", on: false });
      else if (m === 6) { if (this.selT == null) throw { code: "PS1101" }; ops.push({ t: "toolchange", T: this.selT }); }
    }

    if (nonModal === 4) ops.push({ t: "dwell", s: w.P != null ? w.P / 1000 : (w.X ?? 0) });
    else if (nonModal === 28) {
      // via intermediate point (G91 X0 → current), then to the reference point
      const inter = this.workTarget(w, axesIn);
      ops.push(this.moveOp(inter, true));
      const fin = {}; for (const a of axesIn) fin[a] = 0;
      ops.push({ t: "move", m: fin, rapid: true, machine: true });
    } else if (nonModal === 53) {
      const fin = {}; for (const a of axesIn) fin[a] = w[a];
      ops.push({ t: "move", m: fin, rapid: true, machine: true });
    } else if (md.cyc !== 80 && (cycleWords || axesIn.length)) {
      ops.push(...this.cycleOps(w, axesIn));
    } else if (axesIn.length) {
      if (md.mot === 0) ops.push(this.moveOp(this.workTarget(w, axesIn), true));
      else if (md.mot === 1) { this.needFeed(); ops.push(this.moveOp(this.workTarget(w, axesIn), false)); }
      else ops.push(...this.arcOps(w, axesIn));
    }

    for (const m of ms) {
      if (m === 0) ops.push({ t: "stop", kind: "M00" });
      else if (m === 1) ops.push({ t: "stop", kind: "M01" });
      else if (m === 30 || m === 2) ops.push({ t: "end" });
      else if (![3, 4, 5, 6, 8, 9, 99, 19].includes(m)) throw { code: "PS0010", text: "M" + m };
    }
    return ops;
  }

  needFeed() {
    if (!(this.modal.F > 0) && !this.sw.DRN) throw { code: "PS0011" };
  }

  workTarget(w, axesIn) {     // commanded work position after this block
    const cur = this.absOf(this.mvPlan || this.mv);
    const t = { ...cur };
    for (const a of axesIn) t[a] = this.modal.dist === 91 ? cur[a] + w[a] : w[a];
    return t;
  }

  moveOp(work, rapid) {
    const m = this.toMachine(work);
    this.mvPlan = m;
    return { t: "move", m, rapid, feed: this.modal.F };
  }

  arcOps(w, axesIn) {
    this.needFeed();
    const md = this.modal;
    const [p, q, r] = md.plane === 17 ? ["X", "Y", "Z"] : md.plane === 18 ? ["Z", "X", "Y"] : ["Y", "Z", "X"];
    const [ip, iq] = md.plane === 17 ? ["I", "J"] : md.plane === 18 ? ["K", "I"] : ["J", "K"];
    const start = this.absOf(this.mvPlan || this.mv);
    const end = this.workTarget(w, axesIn);
    let cx, cy;
    const sx = start[p], sy = start[q], ex = end[p], ey = end[q];
    if (w.R != null) {
      const R = w.R, dx = ex - sx, dy = ey - sy, d = Math.hypot(dx, dy);
      if (d < 1e-9 || d > 2 * Math.abs(R) + 1e-6) throw { code: "PS0033" };
      const h = Math.sqrt(Math.max(0, R * R - (d / 2) * (d / 2)));
      const mx = (sx + ex) / 2, my = (sy + ey) / 2, ux = -dy / d, uy = dx / d;
      const sgn = (md.mot === 2 ? -1 : 1) * (R > 0 ? 1 : -1);
      cx = mx + sgn * h * ux; cy = my + sgn * h * uy;
    } else if (w[ip] != null || w[iq] != null) {
      cx = sx + (w[ip] || 0); cy = sy + (w[iq] || 0);
      if (Math.abs(Math.hypot(ex - cx, ey - cy) - Math.hypot(sx - cx, sy - cy)) > 0.01) throw { code: "PS0033" };
    } else throw { code: "PS0022" };
    const r0 = Math.hypot(sx - cx, sy - cy);
    let a0 = Math.atan2(sy - cy, sx - cx), a1 = Math.atan2(ey - cy, ex - cx);
    let sweep = a1 - a0;
    if (md.mot === 2) { if (sweep >= -1e-9) sweep -= 2 * Math.PI; } else if (sweep <= 1e-9) sweep += 2 * Math.PI;
    const n = Math.max(2, Math.ceil(Math.abs(sweep) * R2D / 3));
    const ops = [];
    for (let k = 1; k <= n; k++) {
      const f = k / n, ang = a0 + sweep * f;
      const pt = { ...start };
      for (const a of this.ax) pt[a] = start[a] + (end[a] - start[a]) * f;
      pt[p] = cx + r0 * Math.cos(ang); pt[q] = cy + r0 * Math.sin(ang);
      if (k === n) { pt[p] = ex; pt[q] = ey; }
      void r;
      ops.push(this.moveOp(pt, false));
    }
    return ops;
  }

  cycleOps(w, axesIn) {
    const md = this.modal, cr = md.cr;
    if (w.R != null) cr.R = w.R;
    if (w.Z != null) cr.Z = w.Z;
    if (w.Q != null) cr.Q = Math.abs(w.Q);
    if (w.P != null) cr.P = w.P;
    if (cr.R == null || cr.Z == null) throw { code: "PS0005", text: "钻孔循环要有 R 和 Z" };
    this.needFeed();
    const cur = this.absOf(this.mvPlan || this.mv);
    if (cr.init == null || axesIn.some(a => a === "Z")) cr.init = cur.Z;
    const xy = { ...cur };
    for (const a of axesIn) if (a !== "Z") xy[a] = md.dist === 91 ? cur[a] + w[a] : w[a];
    const zR = md.dist === 91 ? cr.init + cr.R : cr.R;
    const zB = md.dist === 91 ? zR + cr.Z : cr.Z;
    const ops = [];
    const at = z => ({ ...xy, Z: z });
    ops.push(this.moveOp({ ...xy, Z: cur.Z }, true));
    ops.push(this.moveOp(at(zR), true));
    if (md.cyc === 83 || md.cyc === 73) {
      const q = cr.Q || (zR - zB);
      let z = zR;
      while (z - q > zB + 1e-9) {
        z -= q;
        ops.push(this.moveOp(at(z), false));
        ops.push(this.moveOp(at(md.cyc === 83 ? zR : z + 0.5), true));
        if (md.cyc === 83) ops.push(this.moveOp(at(z + 0.5), true));
      }
      ops.push(this.moveOp(at(zB), false));
    } else ops.push(this.moveOp(at(zB), false));
    if (md.cyc === 82 && cr.P) ops.push({ t: "dwell", s: cr.P / 1000 });
    ops.push(this.moveOp(at(md.ret === 98 ? cr.init : zR), md.cyc !== 85));
    return ops;
  }

  // ---------------------------------------------------------------- time step
  tick(dt) {
    if (!this.power) return;
    let moved = false;
    if (this.estop) return;
    // spindle
    const sp = this.spindle;
    const want = sp.dir ? Math.min(this.cfg.maxRpm, sp.s * this.ov.spindle / 100) : 0;
    sp.rpm += Math.sign(want - sp.rpm) * Math.min(Math.abs(want - sp.rpm), 12000 * dt);
    if (this.exec && !this.exec.held && this.status === "STRT") { this.runTime += dt; this.cycleTime += dt; }

    // manual motion
    if (this.jog && !this.alarm) {
      const a = this.jog.axis, c = this.axisCfg(a);
      let v = this.jog.ref ? c.rapid * this.rapidFactor() : (this.rapidKey ? c.rapid * this.rapidFactor() : this.cfg.jogFeed * this.ov.feed / 100);
      if (c.type === "rotary" && !this.jog.ref && !this.rapidKey) v = v * 0.5;
      let d = this.jog.dir * v / 60 * dt;
      if (this.jog.ref) {
        if (Math.abs(this.m[a]) < 20 && c.type === "linear") d = this.jog.dir * Math.min(Math.abs(d), 1000 / 60 * dt);   // slow down near the dog
        if (Math.abs(d) >= Math.abs(this.m[a])) { d = -this.m[a]; this.refed[a] = true; this.jog = null; this.emit("ref"); }
      }
      moved = this.moveAxis(a, d) || moved;
    }
    if (this.hTarget && !this.alarm) {
      for (const a of Object.keys(this.hTarget)) {
        const c = this.axisCfg(a), rest = this.hTarget[a];
        const vmax = (c.type === "linear" ? 6000 : 3000) / 60 * dt * Math.max(1, this.hnd.mul / 10);
        const d = Math.sign(rest) * Math.min(Math.abs(rest), vmax);
        moved = this.moveAxis(a, d) || moved;
        if (!this.hTarget) break;
        this.hTarget[a] -= d;
        if (Math.abs(this.hTarget[a]) < 1e-9) delete this.hTarget[a];
      }
      if (this.hTarget && !Object.keys(this.hTarget).length) this.hTarget = null;
    }
    // automatic
    if (this.exec && this.exec.play && !this.exec.held && !this.alarm) moved = this.playStep(dt) || moved;
    else if (this.exec && !this.exec.loading && !this.exec.play && !this.exec.held && !this.alarm) moved = this.stepExec(dt) || moved;
    if (moved) {
      const ab = this.abs;
      const last = this.path[this.path.length - 1];
      if (!last || Math.abs(last.X - ab.X) + Math.abs(last.Y - ab.Y) + Math.abs(last.Z - ab.Z) > 0.2) {
        this.path.push({ X: ab.X, Y: ab.Y, Z: ab.Z, cut: this.exec ? !this.exec.rapidNow : false });
        if (this.path.length > 20000) this.path.splice(0, 5000);
      }
    }
    this.emit("tick");
  }

  rapidFactor() { const r = this.ov.rapid; return r === 0 ? 0.02 : r / 100; }

  moveAxis(a, d) {        // manual move with soft-limit check
    if (!d) return false;
    const v = this.mv[a] + d;
    const ot = this.limitOf(a, v);
    if (ot) {
      const c = this.axisCfg(a);
      const lim = ot === "OT0500" ? c.max - c.ref : c.min - c.ref;
      this.mv[a] = lim; if (!this.sw.MLK) this.m[a] = lim;
      this.raise(ot, (ot === "OT0500" ? "+" : "−") + a);
      return true;
    }
    this.mv[a] = v; if (!this.sw.MLK) this.m[a] = v;
    return true;
  }

  stepExec(dt) {
    const ex = this.exec;
    let budget = dt, moved = false, guard = 0;
    while (budget > 1e-9 && this.exec && !ex.held && guard++ < 10000) {
      if (ex.wait > 0) { const u = Math.min(ex.wait, budget); ex.wait -= u; budget -= u; this.motion = "DWL"; if (ex.wait > 0) break; continue; }
      if (ex.seg) {
        const s = ex.seg;
        const k = s.rapid ? this.rapidFactor() : this.ov.feed / 100;     // overrides act at once, as on a real control
        if (k <= 0) { budget = 0; this.motion = ""; break; }
        const u = Math.min(budget, (s.T - s.t) / k);
        s.t += u * k; budget -= u;
        const f = s.T > 0 ? s.t / s.T : 1;
        for (const a of this.ax) this.mv[a] = s.from[a] + (s.to[a] - s.from[a]) * f;
        if (!this.sw.MLK) Object.assign(this.m, this.mv);
        moved = true; this.motion = "MTN";
        if (s.t >= s.T - 1e-12) { ex.seg = null; }
        else break;
        continue;
      }
      if (ex.ops.length) { this.startOp(ex.ops.shift()); continue; }
      // block finished
      if (ex.started) {
        ex.bi++;
        if (this.sw.SBK && !ex.mdi) { ex.started = false; ex.held = true; this.status = "STOP"; this.motion = ""; this.cur.block = Math.min(ex.bi, ex.prog.blocks.length - 1); this.emit("block"); break; }
        if (this.sw.SBK && ex.mdi && ex.bi < ex.prog.blocks.length) { ex.started = false; ex.held = true; this.status = "STOP"; this.motion = ""; break; }
      }
      if (ex.bi >= ex.prog.blocks.length) {
        if (ex.mdi) { this.mdi = { number: 0, blocks: [] }; this.cur.block = 0; this.cur.word = 0; this.finish(); }
        else { this.raise("PS5010"); }
        break;
      }
      // next block
      const raw = ex.prog.blocks[ex.bi];
      if (!ex.mdi) { this.cur.block = ex.bi; this.cur.word = 0; }
      let words;
      try { words = tokenizeBlock(raw.join(" ")); } catch (e) { this.raise(e.code, e.text); break; }
      if (words[0]?.a === "/") { if (this.sw.BDT) { ex.bi++; ex.started = false; continue; } words.shift(); }
      this.mvPlan = null;
      try { ex.ops = this.interpret(words.filter(x => x.a !== "N" && x.a !== "O")); } catch (e) { this.raise(e.code, e.text); break; }
      ex.started = true;
      this.emit("block");
    }
    return moved;
  }

  startOp(op) {
    const ex = this.exec;
    if (op.t === "spindle") { this.spindle.dir = op.dir; return; }
    if (op.t === "cool") { this.coolant = op.on; return; }
    if (op.t === "dwell") { ex.wait = op.s; return; }
    if (op.t === "stop") {
      if (op.kind === "M00" || this.sw.OPS) { ex.ops.length = 0; ex.held = true; ex.started = true; this.status = "STOP"; this.motion = ""; }
      return;
    }
    if (op.t === "end") {
      this.parts += 1;
      this.spindle.dir = 0; this.coolant = false;
      this.cur.block = 0; this.cur.word = 0;
      this.finish();
      return;
    }
    if (op.t === "toolchange") {
      // spindle to Z reference, stop spindle, swap
      this.spindle.dir = 0;
      ex.ops.unshift({ t: "move", m: { Z: 0 }, rapid: true, machine: true }, { t: "swap", T: op.T });
      return;
    }
    if (op.t === "swap") { this.tool = op.T; ex.wait = this.cfg.toolChangeS; return; }
    if (op.t === "move") {
      const to = { ...this.mv };
      for (const a of Object.keys(op.m)) to[a] = op.m[a];
      for (const a of this.ax) {
        const ot = this.limitOf(a, to[a]);
        if (ot) { this.raise(ot, (ot === "OT0500" ? "+" : "−") + a); return; }
      }
      if (!op.rapid && !this.sw.DRN && !this.sw.MLK && !this.spindle.dir) { this.raise("EX1001"); return; }
      const from = { ...this.mv };
      let T;
      if (op.rapid) {
        T = 0;
        for (const a of this.ax) T = Math.max(T, Math.abs(to[a] - from[a]) / this.axisCfg(a).rapid * 60);
      } else {
        const L = Math.hypot(...LIN.map(a => to[a] - from[a]));
        const rot = Math.hypot(...this.ax.filter(a => !LIN.includes(a)).map(a => to[a] - from[a]));
        const F = this.sw.DRN ? this.cfg.dryFeed : op.feed;
        T = (L > 1e-9 ? L : rot) / F * 60;
      }
      ex.rapidNow = op.rapid;
      ex.seg = { from, to, T, t: 0, rapid: op.rapid };
    }
  }

  finish() {
    this.exec = null; this.status = "RSET"; this.motion = "";
    this.emit("end");
  }

  // ---------------------------------------------------------------- display helpers
  stateLine() {
    return {
      mode: this.mode, status: this.alarm ? "ALM" : this.status, motion: this.motion,
      alm: this.alarm, emg: this.estop,
    };
  }
}

const api = { Controller, parseProgram, programText, tokenizeBlock, ALARMS, DEFAULT_CFG, fmt };
if (typeof module !== "undefined" && module.exports) module.exports = api;
else root.WQCNC = api;
})(typeof window !== "undefined" ? window : globalThis);
