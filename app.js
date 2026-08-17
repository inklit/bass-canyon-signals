/* Bass Canyon Signals — archive explorer. Loads the index, renders threads + a searchable
   archive, and drives a single shared audio player (one clip at a time, lazy-loaded). */
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const AUDIO = "audio/";
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const STOP = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>';

let OVERS = [], BYID = {}, THREADS = [], STATS = {};

Promise.all([
  fetch("data/overs.json").then(r => r.json()),
  fetch("data/threads.json").then(r => r.json()),
  fetch("data/stats.json").then(r => r.json()),
]).then(([o, t, s]) => {
  OVERS = o; THREADS = t; STATS = s;
  o.forEach(x => BYID[x.id] = x);
  fillStats(); renderThreads(); initArchive(); renderRedactions();
}).catch(e => { $("#threadlist").innerHTML = '<div class="loading mono">failed to load data — is this being served over http? (' + e + ')</div>'; });

const nf = n => n.toLocaleString("en-US");

function fillStats() {
  const S = STATS;
  const items = [
    [nf(S.total), "overs captured"],
    [S.hours + " hrs", "of audio"],
    [nf(S.speech), "with speech"],
    ["Thu–Sun", "Aug 13–16"],
  ];
  $("#topstats").innerHTML = items.map(([b, s]) =>
    `<div class="ts"><b>${b}</b><span>${s}</span></div>`).join("");
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set("#p-total", nf(S.total));
  set("#s-overs", nf(S.total));
  set("#s-hours", S.hours);
  set("#s-speech", nf(S.speech));
}

/* ---------------- shared audio ---------------- */
const player = $("#player"), np = $("#np"), npT = $("#np-t"), npX = $("#np-x");
let CUR = null, TOKEN = 0;

function esc(s){ return s.replace(/[&<>"]/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;" }[c])); }

function showNP(o) {
  npT.textContent = o.dt + "  ·  " + o.chl;
  npX.textContent = o.txt || "(no speech detected)";
  np.hidden = false; np.classList.remove("paused");
}
function markStop() {
  if (CUR && CUR.row) { CUR.row.classList.remove("playing"); setPB(CUR.row, false); }
  CUR = null; np.hidden = true;
  $$(".th-playall.on").forEach(b => { b.classList.remove("on"); b.innerHTML = "&#9654;&nbsp; Play all"; });
}
function fullStop() { TOKEN++; player.pause(); markStop(); }
function setPB(row, on) { const b = $(".pb", row); if (b) b.innerHTML = on ? STOP : PLAY; }

function playOne(id, row) {
  return new Promise(res => {
    CUR = { id, row };
    if (row) { row.classList.add("playing"); setPB(row, true); }
    const o = BYID[id]; if (o) showNP(o);
    player.src = AUDIO + id + ".ogg";
    const myTok = TOKEN;
    player.onended = () => { if (myTok === TOKEN) { if (row) { row.classList.remove("playing"); setPB(row, false); } res(true); } };
    player.play().catch(() => res(false));
  });
}
async function toggleOne(id, row) {
  const same = CUR && CUR.id === id;
  fullStop();
  if (same) return;
  await playOne(id, row);
  if (CUR && CUR.id === id) markStop();
}
async function playAll(threadEl, ids) {
  const btn = $(".th-playall", threadEl), wasOn = btn.classList.contains("on");
  fullStop();
  if (wasOn) return;
  btn.classList.add("on"); btn.innerHTML = "&#9632;&nbsp; Stop";
  const myTok = TOKEN;
  for (const id of ids) {
    if (myTok !== TOKEN) break;
    const row = $(`.ov[data-id="${cssq(id)}"]`, threadEl);
    const ok = await playOne(id, row);
    if (!ok || myTok !== TOKEN) break;
    await sleep(200);
  }
  if (myTok === TOKEN) { btn.classList.remove("on"); btn.innerHTML = "&#9654;&nbsp; Play all"; np.hidden = true; CUR = null; }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const cssq = s => s.replace(/"/g, '\\"');
$("#np-btn").onclick = () => fullStop();

/* ---------------- over row ---------------- */
function ovRow(o, q) {
  const empty = !o.txt, tag = o.ch === "SM" ? "sm" : "pk";
  const body = empty ? "(no speech detected)" : (q ? highlight(o.txt, q) : esc(o.txt));
  return `<div class="ov" data-id="${o.id}" tabindex="0" role="button" aria-label="play over ${o.dt}">
    <button class="pb" tabindex="-1" aria-hidden="true">${PLAY}</button>
    <div class="ov-meta"><span class="ov-time">${o.dt}</span>
      <div class="ov-tags"><span class="tag ${tag}">${o.ch}</span><span class="tag dur">${o.d}s</span></div></div>
    <div class="ov-x ${empty ? "empty" : ""}">${body}</div></div>`;
}
function highlight(text, q) {
  const toks = q.toLowerCase().split(/\s+/).filter(Boolean);
  let out = esc(text);
  toks.forEach(t => {
    const re = new RegExp("(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
    out = out.replace(re, "<mark>$1</mark>");
  });
  return out;
}
// delegated play on any .ov
function wireOvs(container) {
  container.addEventListener("click", e => {
    const row = e.target.closest(".ov"); if (!row) return;
    toggleOne(row.dataset.id, row);
  });
  container.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const row = e.target.closest(".ov"); if (!row) return;
    e.preventDefault(); toggleOne(row.dataset.id, row);
  });
}

/* ---------------- threads ---------------- */
function renderThreads() {
  const wrap = $("#threadlist");
  wrap.innerHTML = THREADS.map(t => {
    const rows = t.overs.map(id => BYID[id]).filter(Boolean).map(o => ovRow(o)).join("");
    return `<div class="thread" data-key="${t.key}">
      <button class="th-head" aria-expanded="false">
        <span class="th-ico">${t.icon}</span>
        <span class="th-txt"><span class="th-title">${t.title}</span><span class="th-blurb">${esc(t.blurb)}</span></span>
        <span class="th-n">${t.overs.length}</span>
        <svg class="th-chev" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M9 6l6 6-6 6z"/></svg>
      </button>
      <div class="th-body">
        ${t.note ? `<p class="th-note">&#9873; ${esc(t.note)}</p>` : ""}
        <button class="th-playall">&#9654;&nbsp; Play all</button>
        <div class="th-clips">${rows}</div>
      </div></div>`;
  }).join("");

  $$(".thread", wrap).forEach(th => {
    const head = $(".th-head", th);
    head.onclick = () => {
      const open = th.classList.toggle("open");
      head.setAttribute("aria-expanded", open);
    };
    const ids = THREADS.find(t => t.key === th.dataset.key).overs;
    $(".th-playall", th).onclick = e => { e.stopPropagation(); playAll(th, ids); };
    wireOvs($(".th-clips", th));
  });
  if ($(".thread")) $(".thread").classList.add("open"), $(".thread .th-head").setAttribute("aria-expanded", true);
}

/* ---------------- archive ---------------- */
const F = { ch: "", day: "", speech: false, q: "" };
const PAGE = 60;
let filtered = [], shown = 0;

function initArchive() {
  const list = $("#overlist");
  wireOvs(list);
  $("#more").onclick = () => renderMore();

  const q = $("#q"), clr = $("#qclear");
  let deb;
  q.oninput = () => {
    clr.hidden = !q.value;
    clearTimeout(deb); deb = setTimeout(() => { F.q = q.value.trim(); applyFilters(); }, 130);
  };
  clr.onclick = () => { q.value = ""; clr.hidden = true; F.q = ""; applyFilters(); q.focus(); };

  $$("#filters button").forEach(b => b.onclick = () => {
    const f = b.dataset.f, v = b.dataset.v;
    if (f === "speech") { F.speech = !F.speech; b.classList.toggle("on", F.speech); }
    else {
      F[f] = v;
      $$(`#filters button[data-f="${f}"]`).forEach(x => x.classList.toggle("on", x.dataset.v === v));
    }
    applyFilters();
  });
  applyFilters();
}

function applyFilters() {
  const q = F.q.toLowerCase(), toks = q.split(/\s+/).filter(Boolean);
  filtered = OVERS.filter(o => {
    if (F.ch && o.ch !== F.ch) return false;
    if (F.day && o.day !== F.day) return false;
    if (F.speech && !o.txt) return false;
    if (toks.length) { const hay = o.txt.toLowerCase(); if (!toks.every(t => hay.includes(t))) return false; }
    return true;
  });
  const c = $("#count");
  c.innerHTML = `<b>${nf(filtered.length)}</b> ${F.q || F.ch || F.day || F.speech ? "matching" : "total"} over${filtered.length === 1 ? "" : "s"}`;
  $("#overlist").innerHTML = "";
  shown = 0;
  if (!filtered.length) { $("#overlist").innerHTML = '<div class="noresult">no overs match — try fewer words</div>'; $("#more").hidden = true; return; }
  renderMore();
}
function renderMore() {
  const next = filtered.slice(shown, shown + PAGE);
  $("#overlist").insertAdjacentHTML("beforeend", next.map(o => ovRow(o, F.q)).join(""));
  shown += next.length;
  $("#more").hidden = shown >= filtered.length;
  if (!$("#more").hidden) $("#more").textContent = `Load more (${nf(filtered.length - shown)} left)`;
}

/* ---------------- redaction log ---------------- */
function renderRedactions() {
  fetch("data/redactions.json").then(r => r.json()).then(R => {
    const el = $("#redlist"); if (!el || !R.items || !R.items.length) return;
    el.innerHTML = `<div class="count mono"><b>${R.count}</b> transcript${R.count === 1 ? "" : "s"} edited &mdash; shown exactly as they now appear</div>` +
      R.items.map(it => {
        const tag = it.ch === "SM" ? "sm" : "pk";
        const txt = esc(it.after).replace(/\[([^\]]+removed)\]/g, '<span class="rem">[$1]</span>');
        return `<div class="redrow">
          <div class="ov-meta"><span class="ov-time">${it.dt}</span>
            <div class="ov-tags"><span class="tag ${tag}">${it.ch}</span>${it.cats.map(c => `<span class="tag warn">${esc(c)}</span>`).join("")}</div></div>
          <div class="ov-x">${txt}</div></div>`;
      }).join("");
  }).catch(() => {});
}
