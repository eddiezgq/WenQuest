"use strict";
const T = {
  zh: {brand:"问渠图书馆", nav_search:"检索", nav_mine:"我的文库", nav_admin:"书库与管理",
    hero_title:"一个搜索框，搜遍合法免费书库", motto:"问渠那得清如许，为有源头活水来 · Every answer has a source",
    ph_search:"书名、作者、主题，中英文都可以…", btn_search:"检索", recent:"最近在读", holdings:"馆藏", try:"试试",
    mine_intro:"把自己的 PDF、EPUB、Word、Markdown 拖进来：全文入库，只存在这台电脑上。", drop:"拖文件到这里，或点这里选择",
    ph_folder:"或输入一个文件夹路径，导入里面所有文件", btn_scan:"导入文件夹", mine_list:"已导入",
    th_source:"书库", th_tier:"档", th_records:"条数", th_last:"上次收割", th_status:"状态",
    tier_note:"甲：全文可存本机、可在问渠里读；乙：只收书目，全文到原站看；丙：只给入口。",
    works:"作品", vectors:"按意思检索已就绪", chunks:"全文段落", disk:"占用", model:"检索模型",
    harvest:"立即收割", running:"收割中…", never:"未收割", ok:"正常", failed:"出错", nores:"没有找到。换个说法，或看下面的其他书库。",
    results:(n,ms)=>`共 ${n} 条 · ${ms} 毫秒`, kind:"类型", lang:"语言", source:"来源", tier:"许可档",
    readable:"只看能在这里读的", k_book:"图书", k_textbook:"教材", k_paper:"论文", k_mine:"我的文档", k_classic:"原典",
    t_A:"甲·全文", t_B:"乙·书目", t_C:"丙·入口", why_keyword:"关键词", why_meaning:"意思相近", why_fulltext:"全文命中",
    live:"实时查询的书库", entries:"到国内公益平台搜同一个词（需在原站登录）", prev:"上一页", next:"下一页",
    authors:"作者", year:"年份", subjects:"主题", copies:"各来源与许可", read:"阅读", get:"取到本机", open:"原站",
    abstract:"简介", contents:"目录", fetching:"正在取全文…", fetched:"已取到本机", noabs:"（暂无简介）",
    imported:"已导入", dup:"已有，跳过", hi:"你好", livefail:"连不上", unknown:"未知"},
  en: {brand:"WenQuest Library", nav_search:"Search", nav_mine:"My files", nav_admin:"Sources & admin",
    hero_title:"One search box across legal free libraries", motto:"Every answer has a source",
    ph_search:"Title, author, topic — Chinese or English…", btn_search:"Search", recent:"Reading", holdings:"Holdings", try:"Try",
    mine_intro:"Drop your own PDF, EPUB, Word or Markdown files here. Full text is indexed and stays on this computer.",
    drop:"Drop files here, or click to choose", ph_folder:"Or type a folder path to import everything in it",
    btn_scan:"Import folder", mine_list:"Imported", th_source:"Source", th_tier:"Tier", th_records:"Records",
    th_last:"Last harvest", th_status:"Status",
    tier_note:"A: full text kept here and readable in WenQuest; B: catalogue only, read at the source; C: link only.",
    works:"Works", vectors:"Meaning search ready", chunks:"Full-text passages", disk:"Disk", model:"Search model",
    harvest:"Harvest now", running:"Harvesting…", never:"Not yet", ok:"OK", failed:"Error", nores:"Nothing found. Try other words, or the sources below.",
    results:(n,ms)=>`${n} results · ${ms} ms`, kind:"Type", lang:"Language", source:"Source", tier:"Licence tier",
    readable:"Readable here only", k_book:"Book", k_textbook:"Textbook", k_paper:"Paper", k_mine:"My file", k_classic:"Classic",
    t_A:"A · full text", t_B:"B · catalogue", t_C:"C · link", why_keyword:"keyword", why_meaning:"similar meaning", why_fulltext:"in full text",
    live:"Searched live", entries:"Same words on Chinese public platforms (sign-in there)", prev:"Previous", next:"Next",
    authors:"Authors", year:"Year", subjects:"Subjects", copies:"Copies and licences", read:"Read", get:"Get a copy", open:"At source",
    abstract:"About", contents:"Contents", fetching:"Fetching full text…", fetched:"Saved on this computer", noabs:"(no description yet)",
    imported:"Imported", dup:"Already there", hi:"Hello", livefail:"unreachable", unknown:"unknown"}
};
let L = localStorage.getItem("wq-lang") || "zh";
const t = k => T[L][k] ?? k;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const api = async (u, o) => { const r = await fetch(u, o); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.detail || j.error || r.status); return j; };
const toast = m => { const e = $("#toast"); e.textContent = m; e.classList.remove("hidden"); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.add("hidden"), 2600); };
const kindName = k => t("k_" + k);
const LANGS = {en:"English", zh:"中文", de:"Deutsch", fr:"Français", es:"Español"};

function applyLang() {
  document.documentElement.lang = L;
  document.querySelectorAll("[data-t]").forEach(e => e.textContent = t(e.dataset.t));
  document.querySelectorAll("[data-tp]").forEach(e => e.placeholder = t(e.dataset.tp));
  $("#lang").textContent = L === "zh" ? "EN" : "中文";
}
$("#lang").onclick = () => { L = L === "zh" ? "en" : "zh"; localStorage.setItem("wq-lang", L); applyLang(); route(); };

/* ---------- routing ---------- */
const state = {q: "", f: {}, page: 1};
function route() {
  const h = location.hash.slice(1) || "/";
  const [path, qs] = h.split("?");
  const view = path.startsWith("/mine") ? "mine" : path.startsWith("/admin") ? "admin" : "search";
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("hidden", v.id !== "v-" + view));
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.dataset.nav === view));
  if (view === "search") {
    const p = new URLSearchParams(qs || "");
    state.q = p.get("q") || ""; state.page = +(p.get("page") || 1);
    state.f = {}; for (const k of ["kind","lang","source","tier","readable"]) if (p.get(k)) state.f[k] = p.get(k);
    $("#q").value = state.q;
    if (state.q) doSearch(); else home();
    if (p.get("work")) openWork(+p.get("work"));
  } else if (view === "mine") loadMine(); else loadAdmin();
}
window.addEventListener("hashchange", route);
function go(q, f = state.f, page = 1) {
  const p = new URLSearchParams({q}); for (const [k, v] of Object.entries(f)) if (v) p.set(k, v); if (page > 1) p.set("page", page);
  location.hash = "/?" + p.toString();
}
$("#sform").onsubmit = e => { e.preventDefault(); const q = $("#q").value.trim(); if (q) go(q, {}); };

/* ---------- home ---------- */
async function home() {
  document.body.classList.remove("searching");
  $("#results-wrap").classList.add("hidden"); $("#home-extra").classList.remove("hidden");
  const tries = L === "zh" ? ["有限元","谐波减速器","四元数","PID control","reinforcement learning","论语","linear algebra"]
                           : ["finite element","harmonic drive","quaternion","PID control","reinforcement learning","论语","linear algebra"];
  $("#tries").innerHTML = tries.map(x => `<span class="chip">${esc(x)}</span>`).join("");
  $("#tries").onclick = e => { if (e.target.classList.contains("chip")) go(e.target.textContent, {}); };
  try {
    const rec = await api("/api/recent");
    $("#recent").innerHTML = rec.length ? rec.map(r => `<li><a href="#/?work=${r.id}">${esc(r.title)}</a></li>`).join("") : `<li class="muted">—</li>`;
    const a = await api("/api/admin");
    $("#holdings").innerHTML = `<div class="stat"><span>${t("works")}</span><b>${a.works.toLocaleString()}</b></div>` +
      a.sources.filter(s => s.records).map(s => `<div class="stat"><span>${esc(s.name)}</span><b>${s.records.toLocaleString()}</b></div>`).join("");
  } catch (e) { $("#holdings").textContent = e.message; }
}

/* ---------- search ---------- */
async function doSearch() {
  document.body.classList.add("searching");
  $("#home-extra").classList.add("hidden"); $("#results-wrap").classList.remove("hidden");
  $("#results").innerHTML = ""; $("#rmeta").textContent = "…"; $("#live").innerHTML = ""; $("#entries").innerHTML = "";
  const p = new URLSearchParams({q: state.q, page: state.page}); for (const [k, v] of Object.entries(state.f)) p.set(k, v);
  let r;
  try { r = await api("/api/search?" + p); } catch (e) { $("#rmeta").textContent = e.message; return; }
  $("#rmeta").textContent = t("results")(r.total, r.ms);
  $("#results").innerHTML = r.results.length ? r.results.map(item).join("") : `<div class="empty">${t("nores")}</div>`;
  $("#results").onclick = e => { const li = e.target.closest("li[data-id]"); if (li) openWork(+li.dataset.id); };
  facets(r.facets || {});
  const pages = Math.ceil(r.total / r.size);
  $("#pager").innerHTML = pages > 1 ? `<button ${state.page <= 1 ? "disabled" : ""} id="pp">${t("prev")}</button>
     <span class="muted">${state.page} / ${pages}</span><button ${state.page >= pages ? "disabled" : ""} id="np">${t("next")}</button>` : "";
  if (pages > 1) { $("#pp").onclick = () => go(state.q, state.f, state.page - 1); $("#np").onclick = () => go(state.q, state.f, state.page + 1); }
  if (r.entries?.length) $("#entries").innerHTML = `<h4>${t("entries")}</h4>` + r.entries.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)} ↗</a>`).join("");
  if (state.page === 1) liveSearch(state.q);
}
function item(r) {
  const by = [r.authors.join(", "), r.year].filter(Boolean).join(" · ");
  const tiers = [...new Set(r.sources.map(s => s.tier))].sort();
  const srcs = [...new Set(r.sources.map(s => s.source))];
  return `<li data-id="${r.id}"><div class="rtitle">${esc(r.title)}</div>
    ${by ? `<div class="rby">${esc(by)}</div>` : ""}
    ${r.abstract ? `<div class="rabs">${esc(r.abstract)}</div>` : ""}
    ${r.passage ? `<div class="passage"><b>${esc(r.passage.loc || "")}</b> ${esc(r.passage.text)}</div>` : ""}
    <div class="tags">${tiers.map(x => `<span class="tier ${x}">${t("t_" + x)}</span>`).join("")}
      <span class="tag">${esc(kindName(r.kind))}</span>${r.lang ? `<span class="tag">${esc(LANGS[r.lang] || r.lang)}</span>` : ""}
      ${srcs.map(s => `<span class="tag">${esc(s)}</span>`).join("")}
      <span class="why">${r.why.map(w => t("why_" + w)).join(" + ")}</span></div></li>`;
}
function facets(fc) {
  const block = (key, label, name = x => x) => {
    const vals = Object.entries(fc[key] || {}).sort((a, b) => b[1] - a[1]);
    if (!vals.length && !state.f[key]) return "";
    return `<h4>${label}</h4>` + vals.map(([v, n]) => `<label data-k="${key}" data-v="${esc(v)}" class="${state.f[key] === v ? "on" : ""}">
      <span>${esc(name(v))}</span><i>${n}</i></label>`).join("");
  };
  $("#facets").innerHTML =
    `<label data-k="readable" data-v="1" class="${state.f.readable ? "on" : ""}"><span>${t("readable")}</span></label>` +
    block("kind", t("kind"), kindName) + block("tier", t("tier"), x => t("t_" + x)) +
    block("lang", t("lang"), x => LANGS[x] || x) + block("source", t("source"));
  $("#facets").onclick = e => {
    const l = e.target.closest("label[data-k]"); if (!l) return;
    const f = {...state.f}; f[l.dataset.k] = f[l.dataset.k] === l.dataset.v ? "" : l.dataset.v; go(state.q, f);
  };
}
async function liveSearch(q) {
  try {
    const r = await api("/api/live?q=" + encodeURIComponent(q));
    if (q !== state.q) return;
    const rows = [];
    for (const [k, v] of Object.entries(r)) {
      if (!v.ok) { rows.push(`<div class="src">${esc(k)}: ${t("livefail")}</div>`); continue; }
      for (const x of v.items.slice(0, 4)) rows.push(`<div><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>
        <span class="src">· ${esc(k)}${x.year ? " · " + x.year : ""}</span></div>`);
    }
    $("#live").innerHTML = rows.length ? `<h4>${t("live")}</h4>` + rows.join("") : "";
  } catch { /* live sources are a bonus */ }
}

/* ---------- detail ---------- */
async function openWork(id) {
  const d = $("#dbody"); d.innerHTML = "…"; $("#drawer").classList.remove("hidden");
  let w; try { w = await api("/api/work/" + id); } catch (e) { d.textContent = e.message; return; }
  const recs = w.records.map(r => {
    const canGet = r.tier === "A" && !r.local && /\.(pdf|epub)(\?|$)/i.test(r.read_url || "");
    const canRead = r.tier === "A" && r.local;
    return `<div class="rec"><span class="tier ${r.tier}">${t("t_" + r.tier)}</span><b>${esc(r.source_name)}</b>
      <span class="lic">${esc(r.license || t("unknown"))}</span>
      ${canRead ? `<a class="btn" href="/reader?rec=${r.id}&work=${w.id}"><button class="primary">${t("read")}</button></a>` : ""}
      ${canGet ? `<button data-get="${r.id}">${t("get")}</button>` : ""}
      ${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${t("open")} ↗</a>` : ""}</div>`;
  }).join("");
  d.innerHTML = `<div class="tags"><span class="tag">${esc(kindName(w.kind))}</span></div>
    <h2>${esc(w.title)}</h2>
    <dl class="kv">${w.authors.length ? `<dt>${t("authors")}</dt><dd>${esc(w.authors.join("; "))}</dd>` : ""}
      ${w.year ? `<dt>${t("year")}</dt><dd>${w.year}</dd>` : ""}
      ${w.lang ? `<dt>${t("lang")}</dt><dd>${esc(LANGS[w.lang] || w.lang)}</dd>` : ""}
      ${w.subjects.length ? `<dt>${t("subjects")}</dt><dd>${esc(w.subjects.join("; "))}</dd>` : ""}
      ${w.isbn.length ? `<dt>ISBN</dt><dd>${esc(w.isbn.join(", "))}</dd>` : ""}
      ${w.doi ? `<dt>DOI</dt><dd>${esc(w.doi)}</dd>` : ""}</dl>
    <h4>${t("copies")}</h4><div class="recs">${recs}</div>
    <h4>${t("abstract")}</h4><p>${esc(w.abstract) || `<span class="muted">${t("noabs")}</span>`}</p>
    ${w.toc.length ? `<h4>${t("contents")}</h4><div class="toc">${w.toc.map(x => esc(x.loc)).join("<br>")}</div>` : ""}`;
  d.querySelectorAll("[data-get]").forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = t("fetching");
    try { await api("/api/fetch/" + b.dataset.get, {method: "POST"}); toast(t("fetched")); openWork(id); }
    catch (e) { b.textContent = e.message; }
  });
}
$("#dclose").onclick = () => $("#drawer").classList.add("hidden");
$("#drawer").onclick = e => { if (e.target.id === "drawer") $("#drawer").classList.add("hidden"); };
document.addEventListener("keydown", e => { if (e.key === "Escape") $("#drawer").classList.add("hidden"); });

/* ---------- my files ---------- */
async function loadMine() {
  const all = await api("/api/mine").catch(() => []);
  $("#mine-list").innerHTML = all.map(item).join("") || `<div class="empty">—</div>`;
  $("#mine-list").onclick = e => { const li = e.target.closest("li[data-id]"); if (li) openWork(+li.dataset.id); };
}
async function upload(files) {
  if (!files.length) return;
  const fd = new FormData(); for (const f of files) fd.append("files", f);
  $("#import-log").innerHTML = `<div>…</div>`;
  try {
    const res = await api("/api/import", {method: "POST", body: fd});
    $("#import-log").innerHTML = res.map(x => x.error ? `<div class="bad">✗ ${esc(x.file)}: ${esc(x.error)}</div>`
      : `<div>✓ ${esc(x.title || x.file || "")} — ${x.duplicate ? t("dup") : t("imported") + `（${x.chunks}）`}</div>`).join("");
    loadMine();
  } catch (e) { $("#import-log").innerHTML = `<div class="bad">${esc(e.message)}</div>`; }
}
$("#files").onchange = e => upload(e.target.files);
const drop = $("#drop");
drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); upload(e.dataTransfer.files); };
$("#scanf").onsubmit = async e => {
  e.preventDefault();
  try { const r = await api("/api/scan", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({folder: $("#folder").value})});
    $("#import-log").innerHTML = r.map(x => x.error ? `<div class="bad">✗ ${esc(x.file)}: ${esc(x.error)}</div>` : `<div>✓ ${esc(x.title || "")} ${x.duplicate ? t("dup") : ""}</div>`).join("");
    loadMine(); } catch (er) { $("#import-log").innerHTML = `<div class="bad">${esc(er.message)}</div>`; }
};

/* ---------- admin ---------- */
const fmtTime = s => s ? new Date(s * 1000).toLocaleString(L === "zh" ? "zh-CN" : "en-US") : t("never");
async function loadAdmin() {
  const a = await api("/api/admin");
  $("#admin-sum").innerHTML = [[t("works"), a.works.toLocaleString()], [t("vectors"), a.vectors.toLocaleString()],
    [t("chunks"), a.chunks.toLocaleString()], [t("disk"), (a.disk_bytes / 1e6).toFixed(1) + " MB"], [t("model"), a.embedder]]
    .map(([k, v]) => `<div class="card"><span class="muted small">${k}</span><b>${esc(v)}</b></div>`).join("");
  $("#admin-rows").innerHTML = a.sources.map(s => {
    const st = s.state, job = s.job;
    const status = job?.running ? t("running") : st?.last_error ? `<span class="err">${t("failed")}: ${esc(st.last_error)}</span>` : st?.last_ok ? t("ok") : "—";
    return `<tr><td><b>${esc(s.name)}</b><div class="muted small">${esc(s.id)}${s.probe ? " · " + esc(s.probe) : ""}</div></td>
      <td><span class="tier ${s.tier}">${t("t_" + s.tier)}</span></td><td>${s.records.toLocaleString()}</td>
      <td>${st ? fmtTime(st.last_ok) : "—"}</td><td>${status}${job?.log?.length ? `<div class="muted small">${esc(job.log.at(-1))}</div>` : ""}</td>
      <td>${s.harvestable ? `<button data-h="${s.id}" ${job?.running ? "disabled" : ""}>${t("harvest")}</button>` : ""}</td></tr>`;
  }).join("");
  $("#admin-rows").onclick = async e => {
    const b = e.target.closest("[data-h]"); if (!b) return;
    b.disabled = true; await api("/api/harvest/" + b.dataset.h, {method: "POST"}).catch(er => toast(er.message));
    pollAdmin();
  };
  if (a.sources.some(s => s.job?.running)) pollAdmin();
}
function pollAdmin() { clearTimeout(pollAdmin.h); pollAdmin.h = setTimeout(() => { if (location.hash.startsWith("#/admin")) loadAdmin(); }, 2500); }

applyLang(); route();
