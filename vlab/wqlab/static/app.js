// 问渠虚拟实验室门户：三层 → 实验室 → 实验项目。中英文一起显示（中文在前）。
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const bi = (zh, en) => esc(zh) + (en ? ` <span class="en">${esc(en)}</span>` : "");
const STATUS = { done: ["已建", "Ready"], adapt: ["改造中", "Being adapted"], new: ["新建中", "Being built"], planned: ["规划中", "Planned"] };
const KIND = { verify: ["验证性", "verification"], integrate: ["综合性", "integrated"], design: ["设计性", "design"] };
let CAT = null;

const badge = (s) => `<span class="badge s-${s}">${STATUS[s][0]} · ${STATUS[s][1]}</span>`;
const legend = () => `<div class="legend">${Object.keys(STATUS).map((s) => `<span><i class="dot s-${s}"></i>${STATUS[s][0]} ${STATUS[s][1]}</span>`).join("")}</div>`;
function bar(c) {
  const n = Object.values(c).reduce((a, b) => a + b, 0) || 1;
  return `<div class="bar">${Object.keys(STATUS).map((s) => c[s] ? `<i class="s-${s}" style="width:${(100 * c[s] / n).toFixed(1)}%"></i>` : "").join("")}</div>`;
}
const sum = (labs) => labs.reduce((a, l) => { for (const k in l.counts) a[k] = (a[k] || 0) + l.counts[k]; return a; }, {});

function nav(active) {
  $("#tiers").innerHTML = CAT.tiers.map((t) => `<a href="#/tier/${t.id}" class="${active === t.id ? "on" : ""}">${esc(t.name.replace(/(专业)?实验室$|实验平台$/, ""))}<small>${esc(t.name_en.replace(/ labs$/i, ""))}</small></a>`).join("");
}

function home() {
  nav("");
  const c = sum(CAT.tiers.flatMap((t) => t.labs));
  $("#main").innerHTML = `<h1>${bi("问渠虚拟实验室", "WenQuest Virtual Lab")}</h1>
    <p class="muted">按《四专业虚拟实验室规划》建设：公共基础实验平台、四个专业实验室、问渠特色实验室。每个实验室对标一类高校实验室。<br>
    <span class="en">Built to the four-major virtual lab plan: common foundation labs, four majors' labs and WenQuest feature labs, each matched to a kind of university teaching lab.</span></p>
    <div class="stats"><div class="stat"><b>${CAT.labs}</b>${bi("实验室", "labs")}</div><div class="stat"><b>${CAT.items}</b>${bi("实验项目", "lab items")}</div>
      <div class="stat"><b>${c.done || 0}</b>${bi("已建", "ready")}</div><div class="stat"><b>${(c.adapt || 0) + (c.new || 0)}</b>${bi("在建", "being built")}</div></div>
    ${legend()}
    ${CAT.tiers.map((t) => `<h2><a href="#/tier/${t.id}" style="text-decoration:none;color:inherit">${bi(t.name, t.name_en)}</a></h2>
      <div class="grid">${t.labs.map(labCard).join("")}</div>`).join("")}`;
}

function labCard(l) {
  const n = l.items.length;
  return `<a class="card" href="#/lab/${l.id}"><div class="code">${esc(l.id)}</div><h3>${esc(l.name)}</h3>
    ${l.name_en ? `<div class="en">${esc(l.name_en)}</div>` : ""}<div class="small muted">${n} 个项目 · ${n} items${l.counts.done ? ` · 已建 ${l.counts.done}` : ""}</div>${bar(l.counts)}</a>`;
}

function tier(id) {
  const t = CAT.tiers.find((x) => x.id === id);
  if (!t) return home();
  nav(id);
  $("#main").innerHTML = `<div class="crumb"><a href="#/">首页 Home</a></div><h1>${bi(t.name, t.name_en)}</h1>
    <p class="muted">${t.labs.length} 个实验室 · ${t.labs.reduce((a, l) => a + l.items.length, 0)} 个实验项目</p>${legend()}
    <div class="grid">${t.labs.map(labCard).join("")}</div>`;
}

function findLab(id) {
  for (const t of CAT.tiers) for (const l of t.labs) if (l.id === id) return [t, l];
  return [null, null];
}

function lab(id) {
  const [t, l] = findLab(id);
  if (!l) return home();
  nav(t.id);
  $("#main").innerHTML = `<div class="crumb"><a href="#/">首页 Home</a> › <a href="#/tier/${t.id}">${esc(t.name)}</a></div>
    <h1>${esc(l.id)} ${bi(l.name, l.name_en)}</h1>
    <dl class="kv">${l.benchmark ? `<dt>对标的真实实验室<br><span class="en">Matches</span></dt><dd>${esc(l.benchmark)}</dd>` : ""}
      <dt>虚拟实现<br><span class="en">Built with</span></dt><dd>${esc(l.basis)}</dd></dl>
    <h2>${bi("实验项目", "Lab items")}</h2>${legend()}
    <ul class="items">${l.items.map((i) => `<li><span class="id">${esc(i.id)}</span>
      <span class="nm">${i.playable ? `<a href="#/item/${i.id}">${esc(i.name)}</a>` : `<a href="#/item/${i.id}" style="color:inherit">${esc(i.name)}</a>`}${i.name_en ? `<br><span class="en">${esc(i.name_en)}</span>` : ""}</span>
      <span class="meta">${i.hours} 学时 · ${KIND[i.kind][0]}</span>${badge(i.status)}</li>`).join("")}</ul>`;
}

function para(x) {   // a guide entry: [zh, en] pair, {式: "..."} formula, or plain string
  if (Array.isArray(x)) return `<p>${esc(x[0])}${x[1] ? `<br><span class="en">${esc(x[1])}</span>` : ""}</p>`;
  if (x && typeof x === "object" && x["式"]) return `<p class="formula">${esc(x["式"])}</p>`;
  return `<p>${esc(x)}</p>`;
}
function table(t) {
  const head = (t["表头"] || []).map((h, k) => `<th>${esc(h)}${t["表头英文"] ? `<br><span class="en">${esc(t["表头英文"][k])}</span>` : ""}</th>`).join("");
  const rows = (t["行"] || []).map((r) => `<tr>${r.map((c) => `<td>${esc(String(c).replace(/\{\{\w+\}\}/g, ""))}</td>`).join("")}</tr>`).join("");
  return `<p><b>${esc((t["标题"] || [""])[0])}</b>${t["标题"] && t["标题"][1] ? ` <span class="en">${esc(t["标题"][1])}</span>` : ""}</p><table><tr>${head}</tr>${rows}</table>`;
}
function guide(g) {
  const parts = [["原理", "Principle"], ["步骤", "Procedure"], ["数据表", "Data tables"], ["注意", "Notes"], ["思考题", "Questions"]];
  const html = parts.filter(([k]) => g[k] && g[k].length).map(([k, en]) =>
    `<section><h3>${k} <span class="en">${en}</span></h3>${k === "数据表" ? g[k].map(table).join("") : (k === "步骤" ? `<ol>${g[k].map((s) => `<li>${para(s)}</li>`).join("")}</ol>` : g[k].map(para).join(""))}</section>`).join("");
  return html ? `<div class="guide">${html}</div>` : "";
}

async function item(id) {
  const r = await fetch(`/api/item/${encodeURIComponent(id)}`);
  if (!r.ok) return home();
  const d = await r.json();
  const [t] = findLab(d.lab.id);
  nav(t ? t.id : "");
  const it = d.item;
  const head = `<div class="crumb"><a href="#/">首页 Home</a> › <a href="#/tier/${t.id}">${esc(t.name)}</a> › <a href="#/lab/${d.lab.id}">${esc(d.lab.id)} ${esc(d.lab.name)}</a></div>
    <h1>${esc(it.id)} ${bi(it.name, it.name_en)}</h1>
    <p class="muted">${it.hours} 学时 · ${KIND[it.kind][0]}（${KIND[it.kind][1]}） ${badge(it.status)}</p>`;
  const body = d.playable
    ? `<iframe class="labframe" src="/lab/${encodeURIComponent(it.id)}" title="${esc(it.name)}"></iframe>${guide(d.guide)}`
    : `<div class="empty">这个实验项目还在${STATUS[it.status][0]}，做好后在这里直接做。<br><span class="en">This item is ${STATUS[it.status][1].toLowerCase()}; once ready you will do it here.</span>
       ${it.note ? `<p class="small">${esc(it.note)}</p>` : ""}</div>`;
  $("#main").innerHTML = head + body;
}

function route() {
  const h = location.hash.replace(/^#\/?/, "").split("/");
  window.scrollTo(0, 0);
  if (h[0] === "tier") return tier(h[1]);
  if (h[0] === "lab") return lab(h[1]);
  if (h[0] === "item") return item(h[1]);
  return home();
}

fetch("/api/catalog").then((r) => r.json()).then((c) => { CAT = c; route(); });
window.addEventListener("hashchange", () => CAT && route());
