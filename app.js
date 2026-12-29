/* ChronoCell annotation app: A2 (explanation check), A2c (measurement check), A5 (label audit + human baseline),
   A6 (what told you: the rater answers, says why in a sentence, then ticks the cues used; PROTOCOL_A6.md),
   A7 (check the claims: per extracted claim, does the text say it and is it true in the frames; PROTOCOL_A7.md).
   No dependencies, no build step; works from any static host or from a local folder. Answers are saved in the browser
   (localStorage) after every change, can be downloaded/loaded as a JSON backup, and are optionally POSTed to
   CC_CONFIG.SUBMIT_URL. Protocol: PROTOCOL.md. */
"use strict";
const APP_VERSION = "1.10.0";
let EXPL_FULL = (() => { try { return localStorage.getItem("ccann:explfull") !== "0"; } catch (e) { return true; } })();
const CFG = window.CC_CONFIG || {};
const G = window.GUIDES || {};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const P = new URLSearchParams(location.search);
const APP = () => $("#app");

/* ---------------- deterministic order (seeded by study + rater) ---------------- */
function seedOf(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(s) { let a = seedOf(s); return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function decode(b64, iid) {
  const bin = atob(b64), k = "chronocell:" + iid, out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) ^ k.charCodeAt(i % k.length);
  return JSON.parse(new TextDecoder().decode(out));
}

/* ---------------- state ---------------- */
let D = null, ST = null, KEY = "", ITEM = {}, CHK = {};
const TIMER = {rec: null, last: 0};
function save() { tick(); ST.updated = new Date().toISOString(); try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { toast("Could not save in this browser: download a backup now."); } header(); }
function tick() { if (TIMER.rec && !document.hidden) { const n = performance.now(); TIMER.rec.ms = (TIMER.rec.ms || 0) + (n - TIMER.last); TIMER.last = n; } }
document.addEventListener("visibilitychange", () => { if (document.hidden) { tick(); } else { TIMER.last = performance.now(); } });
function logEv(type, extra) { ST.events.push(Object.assign({t: new Date().toISOString(), type}, extra || {})); if (ST.events.length > 5000) ST.events.shift(); }

function buildSeq(rater) {
  const two = D.study !== "a2" && D.study !== "a6" && D.study !== "a7";
  const order = (D.block_order && D.block_order[rater]) || shuffle(Object.keys(D.blocks), rng(D.study + "|" + rater + "|blocks"));
  const seq = [];
  for (const b of order) {
    const ids = shuffle(D.blocks[b], rng(D.study + "|" + rater + "|" + b));
    seq.push({b, ph: "intro"});
    ids.forEach(id => seq.push({b, ph: "answer", id}));
    if (two) { seq.push({b, ph: "checkintro"}); ids.forEach(id => seq.push({b, ph: "check", id})); }
  }
  return seq;
}
function buildPractice() {
  const s = [];
  if (D.study === "a7") { D.practice.forEach(p => s.push({ph: "answer", id: p.id, b: "all"})); return s; }   // no feedback: answers saved, not scored
  if (D.study === "a2" || D.study === "a6") { D.practice.forEach(p => { s.push({ph: "answer", id: p.id, b: p.task}); s.push({ph: "feedback", id: p.id, b: p.task}); }); return s; } D.practice.forEach(p => { s.push({ph: "answer", id: p.id, b: p.task}); s.push({ph: "check", id: p.id, b: p.task}); }); return s;
}
const inPractice = () => ST.screen === "practice";
const SEQ = () => inPractice() ? ST.pseq : ST.seq;
const POS = () => inPractice() ? ST.ppos : ST.pos;
const ANS = () => inPractice() ? ST.pans : ST.ans;
const STEP = () => SEQ()[POS()];
function recOf(id) { const A = ANS(); return A[id] || (A[id] = {}); }
function phRec(id, ph) { const r = recOf(id); return r[ph] || (r[ph] = {}); }
function lockedAnswer(step) { return !inPractice() && step.ph === "answer" && CHK[step.b] != null && ST.maxPos >= CHK[step.b]; }

/* ---------------- completeness ---------------- */
function a2Category(a, it) {
  if (a.silent) return "Silent";
  if (it && it.task === "T3") return null;   // T3: the category is computed at scoring time from the premises judgement and the model's (hidden) answer
  const m = {"true|yes": "Grounded", "true|no": "Sees but doesn't use", "false|yes": "Story-following", "false|no": "Incoherent"};
  return m[a.q1 + "|" + a.q2] || null;
}
function a2Final(a, it) { return a.override || a2Category(a, it); }
function missing(step) {
  if (!step || !step.id || step.ph === "feedback") return [];
  const it = ITEM[step.id], r = recOf(step.id), a = r.answer || {}, c = r.check || {}, out = [];
  if (D.study === "a2") {
    const cl = a.claims || [];
    if (!a.silent && !cl.length) out.push("add at least one claim, or tick 'no checkable claims'");
    if (cl.some(x => !x.v)) out.push("mark every claim True / False / Can't tell");
    if (!a.silent && it.task === "T3" && !a.concl) out.push("say which numbers the text gives");
    if (it.task === "T3") { if (!a.silent && !a.q1) out.push("say whether the deciding claims are true"); }
    else if (!a.silent && !a.q2) out.push("say whether the model's final answer follows from the deciding claims");
    else if (!a2Final(a, it)) out.push("choose the category");
    if (a.override && !(a.note || "").trim()) out.push("add a note saying why you chose the category yourself");
    return out;
  }
  if (D.study === "a6") return a6Missing(it, r.answer || {});
  if (D.study === "a7") return a7Missing(it, r.answer || {});
  if (step.ph === "answer") {
    if (it.kind === "pick2" ? !(Array.isArray(a.v) && a.v.length === 2) : a.v == null) out.push(it.kind === "pick2" ? "pick two numbers" : "pick an answer");
    if (/^a5/.test(D.study) && !a.conf) out.push("say how sure you are");
  } else if (step.ph === "check") {
    if (!c.ok) out.push("say whether the reference is correct");
    if (c.ok === "no" && !(c.reason || "").trim()) out.push("write why it is wrong");
  }
  return out;
}
const done = step => step && step.id && missing(step).length === 0;
function progress() { const s = ST.seq.filter(x => x.id); const n = s.filter(x => { const r = ST.ans[x.id]; return r && r[x.ph] && r[x.ph].complete; }).length; return [n, s.length]; }

/* ---------------- sync (optional) ---------------- */
const OUTBOX = () => KEY + ":outbox";
function push(kind, payload) {
  if (!CFG.SUBMIT_URL || inPractice()) return;
  let q = []; try { q = JSON.parse(localStorage.getItem(OUTBOX()) || "[]"); } catch (e) {}
  q.push({kind, study: ST.study, rater: ST.rater, app: APP_VERSION, t: new Date().toISOString(), payload});
  localStorage.setItem(OUTBOX(), JSON.stringify(q)); flush();
}
let flushing = false;
async function flush() {
  if (!CFG.SUBMIT_URL || flushing) return; flushing = true;
  let q = []; try { q = JSON.parse(localStorage.getItem(OUTBOX()) || "[]"); } catch (e) {}
  while (q.length) {
    try { await fetch(CFG.SUBMIT_URL, {method: "POST", mode: "no-cors", headers: {"Content-Type": "text/plain;charset=utf-8"}, body: JSON.stringify(q[0])}); q.shift(); localStorage.setItem(OUTBOX(), JSON.stringify(q)); }
    catch (e) { break; }
  }
  flushing = false; syncLabel(q.length);
}
function syncLabel(n) { const el = $("#sync"); if (!el) return; if (!CFG.SUBMIT_URL) { el.textContent = "Saved in this browser"; el.className = ""; return; } el.textContent = n ? `${n} waiting to send…` : "All sent ✓"; el.className = n ? "wait" : "ok"; }
setInterval(flush, 30000);

/* ---------------- header, modals, toasts ---------------- */
function header() {
  $("#top").hidden = false; $("#ttl").textContent = D.title; $("#who").textContent = "Rater " + ST.rater;
  const [n, N] = progress(); $("#prog .bar i").style.width = (100 * n / N) + "%";
  const pb = $("#pracbtn"); if (pb) pb.textContent = inPractice() ? "Back to the study" : "Practice";
  $("#progt").textContent = inPractice() ? "Practice (not scored)" : `${n} of ${N} done`;
  let q = []; try { q = JSON.parse(localStorage.getItem(OUTBOX()) || "[]"); } catch (e) {} syncLabel(q.length);
}
function toast(msg, ms) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms || 2600); }
function modal(html) { const m = document.createElement("div"); m.className = "modal"; m.innerHTML = `<div class="box">${html}<p style="text-align:right;margin:14px 0 0"><button class="primary" type="button" data-close>Close</button></p></div>`; m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-close]")) m.remove(); }); document.body.appendChild(m); return m; }
// claude.ai preview only: on a normal web host window.claude does not exist and the plain browser download is used
let DL = null;   // null: not looked up yet; false: not available (plain browser download)
try { if (window.claude && typeof window.claude.use === "function") window.claude.use("downloads").then(d => { DL = d || false; }, () => { DL = false; }); } catch (e) {}
function download() {
  tick();
  const json = JSON.stringify(Object.assign({}, ST, {exported: new Date().toISOString(), app: APP_VERSION, ua: navigator.userAgent}), null, 1);
  const name = `chronocell_${ST.study}_${ST.rater}_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`;
  const done = () => { ST.lastBackup = new Date().toISOString(); logEv("download"); save(); };
  const viaClaude = DL === null && window.claude && typeof window.claude.use === "function";
  if (viaClaude) { window.claude.use("downloads").then(d => { DL = d || false; download(); }, () => { DL = false; download(); }); return; }
  if (DL) {   // inside the claude.ai preview, files are saved through its downloads capability
    DL.save({filename: name, data: json}).then(() => { done(); toast("Backup saved."); },
      e => toast(e && e.code === "declined" ? "Download cancelled." : "Download failed here (" + ((e && e.code) || "error") + "). Your answers are still saved in this browser."));
    return;
  }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([json], {type: "application/json"})); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); done();
}
function listModal() {
  const S = ST.seq, rows = S.map((s, i) => {
    if (!s.id) return `<div class="crumb" style="margin-top:8px">${esc((D.block_names || {})[s.b] || s.b)} · ${s.ph === "intro" ? "answer" : "check"}</div>`;
    const ok = ST.ans[s.id] && ST.ans[s.id][s.ph] && ST.ans[s.id][s.ph].complete;
    return `<button type="button" data-jump="${i}" class="${i === ST.pos && !inPractice() ? "cur" : ""}" ${i > ST.maxPos ? "disabled" : ""}><span class="st">${ok ? "✓" : i <= ST.maxPos ? "•" : ""}</span>${esc(s.id)} <span class="muted">${s.ph === "check" ? "check" : ""}</span></button>`;
  }).join("");
  const m = modal(`<h2>Items</h2><p class="hint">✓ done · • started. You can go back to any item you have reached. Answers in a block lock when its check pass starts.</p><div class="list">${rows}</div>`);
  m.addEventListener("click", e => { const b = e.target.closest("[data-jump]"); if (!b) return; m.remove(); if (inPractice()) return; if (ST.screen === "link") { ST.screen = "main"; } else leave(); ST.pos = +b.dataset.jump; save(); show(); });
}
document.addEventListener("click", e => {
  if (e.target.closest && e.target.closest("[data-restart-yes]") && ST) {
    const st = ST.study, r = ST.rater; try { localStorage.removeItem(KEY); } catch (x) {}
    ST = {app: APP_VERSION, study: st, rater: r, created: new Date().toISOString(), screen: "intro", seq: buildSeq(r), pos: 0, maxPos: 0, ans: {}, pseq: buildPractice(), ppos: 0, pans: {}, events: []};
    logEv("restarted"); $$(".modal").forEach(m => m.remove()); save(); show(); window.scrollTo(0, 0); return;
  }
  const ag = e.target.closest && e.target.closest("[data-again]");
  if (ag && ST) { ST.screen = "main"; const S = ST.seq, i = S.findIndex(x => x.id && missing(x).length && !lockedAnswer(x)); ST.pos = i >= 0 ? (i > 0 && !S[i - 1].id ? i - 1 : i) : 0; save(); show(); window.scrollTo(0, 0); return; }
  const b = e.target.closest("[data-top]"); if (!b || !ST) return;
  const k = b.dataset.top;
  if (k === "guide") modal((G[ST.study] || "") + (G.tool || ""));
  if (k === "list") { if (inPractice()) toast("The item list opens after the practice."); else listModal(); }
  if (k === "practice") {
    if (inPractice()) { leave(); ST.screen = "main"; logEv("practice_left"); }
    else if (ST.screen !== "intro") { if (STEP() && STEP().id) leave(); ST.screen = "practice"; ST.pseq = buildPractice(); ST.ppos = 0; ST.pans = {}; logEv("practice_again"); }
    save(); show(); window.scrollTo(0, 0); return;
  }
  if (k === "download") download();
  if (k === "restart") { modal(`<h2>Start again?</h2><p>This erases every answer saved in this browser for rater <b>${esc(ST.rater)}</b>. Download a backup first if you want to keep them.</p><p><button class="primary" type="button" data-restart-yes>Erase and start again</button></p>`); return; }
  if (k === "load") $("#loadfile").click();
});
document.addEventListener("change", e => {
  if (e.target.id !== "loadfile" || !e.target.files[0]) return;
  const fr = new FileReader();
  fr.onload = () => {
    try {
      const s = JSON.parse(fr.result);
      if (s.study !== ST.study || !Array.isArray(s.seq)) { toast("This backup is for another study."); return; }
      if (s.rater !== ST.rater && !confirm(`This backup belongs to rater ${s.rater}, not ${ST.rater}. Load it anyway?`)) return;
      if (!confirm(`Replace the answers in this browser with the backup (${Object.keys(s.ans || {}).length} items, saved ${s.updated || "?"})?`)) return;
      ST = s; ST.rater = s.rater; KEY = `ccann:v1:${ST.study}:${ST.rater}`; logEv("load_backup"); save(); computeChk(); show(); toast("Backup loaded.");
    } catch (err) { toast("Could not read this file."); }
  };
  fr.readAsText(e.target.files[0]); e.target.value = "";
});

/* ---------------- viewer ---------------- */
const V = {el: null, frames: [], i: 0, zoom: 1, mask: false, play: null, mode: "single", pa: 0, pb: 1, sl: null, st: null};
const ZOOMS = [1, 1.5, 2, 3, 4];
function framesOf(it, extra) {
  const f = it.images.map((src, i) => ({src, label: String((it.labels || [])[i] || `Image ${i + 1}`).replace(/:\s*$/, ""), mask: it.masks ? it.masks[i] : null}));
  return extra ? f.concat(extra) : f;
}
function mountViewer(el, frames, keep) {
  stopPlay(); V.el = el; V.frames = frames;
  if (!keep) { V.i = 0; V.zoom = 1; V.sl = null; V.mode = frames.length === 2 ? "pair" : "single"; V.pa = 0; V.pb = frames.length - 1; }
  frames.forEach(f => { const im = new Image(); im.src = f.src; if (f.mask) { const m = new Image(); m.src = f.mask; } });
  drawViewer();
}
function pic(f, z) { return `<div class="pic" style="width:${z * 100}%"><img src="${esc(f.src)}" alt="${esc(f.label)}" draggable="false">${V.mask && f.mask ? `<img class="ov" src="${esc(f.mask)}" alt="">` : ""}</div>`; }
function drawViewer() {
  const F = V.frames, many = F.length > 2, hasMask = F.some(f => f.mask);
  const mbtn = (m, l, t) => `<button type="button" data-v="mode" data-m="${m}" class="${V.mode === m ? "on" : ""}" title="${t}">${l}</button>`;
  const tools = `<div class="vt">${many ? `<button type="button" data-v="prev" title="Previous image (←)">◀</button><span class="vi">${esc(F[V.i].label)} <span class="muted">${V.i + 1}/${F.length}</span></span><button type="button" data-v="next" title="Next image (→)">▶</button><button type="button" data-v="play" title="Play / pause (Space)">${V.play ? "❚❚ Pause" : "▶ Play"}</button>` : ""}
    <span class="sp"></span>${many ? mbtn("single", "One image", "One large image") + mbtn("pair", "Compare two", "Two images side by side") + mbtn("grid", "All images", "Every image at once") : ""}
    ${hasMask ? `<button type="button" data-v="mask" class="${V.mask ? "on" : ""}" title="Reference cell outlines (M)">Outlines</button>` : ""}
    <button type="button" data-v="zoom" title="Zoom (Z); drag the image to move">Zoom ${V.zoom}×</button></div>`;
  let body = "";
  if (V.mode === "grid") {
    body = `<div class="grid">${F.map((f, i) => `<figure data-v="pick" data-i="${i}" class="${i === V.i ? "cur" : ""}">${pic(f, 1)}<figcaption>${esc(f.label)}</figcaption></figure>`).join("")}</div><p class="vhelp">Click an image to open it large.</p>`;
  } else if (V.mode === "pair") {
    const col = (k, j) => `<div><div class="cap">${many ? `<select data-v="sel" data-j="${j}" aria-label="Image">${F.map((f, i) => `<option value="${i}" ${i === k ? "selected" : ""}>${esc(f.label)}</option>`).join("")}</select>` : esc(F[k].label)}</div><div class="stage ${V.zoom === 1 ? "z1" : ""}">${pic(F[k], V.zoom)}</div></div>`;
    body = `<div class="pair">${col(V.pa, 0)}${col(V.pb, 1)}</div><p class="vhelp">Zoom and position stay linked between the two images.</p>`;
  } else {
    body = `<div class="stage ${V.zoom === 1 ? "z1" : ""}">${pic(F[V.i], V.zoom)}</div><div class="strip">${F.map((f, i) => `<button type="button" data-v="pick" data-i="${i}" class="${i === V.i ? "cur" : ""}${f.after ? " after" : ""}" title="${esc(f.label)}"><img src="${esc(f.src)}" alt=""><span>${esc(f.label.replace(/^Image /, ""))}</span></button>`).join("")}</div>`;
  }
  V.el.innerHTML = tools + body; wireStages();
}
function wireStages() {
  const st = $$(".stage", V.el);
  st.forEach(s => {
    let d = null;
    s.addEventListener("pointerdown", e => { if (V.zoom === 1) return; d = {x: e.clientX, y: e.clientY, l: s.scrollLeft, t: s.scrollTop}; s.setPointerCapture(e.pointerId); });
    s.addEventListener("pointermove", e => { if (!d) return; s.scrollLeft = d.l - (e.clientX - d.x); s.scrollTop = d.t - (e.clientY - d.y); });
    const up = () => { d = null; }; s.addEventListener("pointerup", up); s.addEventListener("pointercancel", up);
    s.addEventListener("scroll", () => { V.sl = s.scrollLeft; V.st = s.scrollTop; st.forEach(o => { if (o !== s && (o.scrollLeft !== s.scrollLeft || o.scrollTop !== s.scrollTop)) { o.scrollLeft = s.scrollLeft; o.scrollTop = s.scrollTop; } }); });
  });
  requestAnimationFrame(() => st.forEach(s => {
    if (V.sl == null) { s.scrollLeft = (s.scrollWidth - s.clientWidth) / 2; s.scrollTop = (s.scrollHeight - s.clientHeight) / 2; }
    else { s.scrollLeft = V.sl; s.scrollTop = V.st; }
  }));
}
function stopPlay() { if (V.play) { clearInterval(V.play); V.play = null; } }
function vstep(d) { const n = V.frames.length; V.i = (V.i + d + n) % n; if (V.mode === "grid") V.mode = "single"; drawViewer(); }
function vact(k, el) {
  if (k === "prev") { stopPlay(); vstep(-1); }
  else if (k === "next") { stopPlay(); vstep(1); }
  else if (k === "play") { if (V.play) { stopPlay(); drawViewer(); } else { if (V.mode !== "single") V.mode = "single"; V.play = setInterval(() => vstep(1), 650); drawViewer(); } }
  else if (k === "mode") { stopPlay(); V.mode = el.dataset.m; drawViewer(); }
  else if (k === "mask") { V.mask = !V.mask; drawViewer(); if (ST) logEv("mask", {on: V.mask, id: (STEP() || {}).id}); }
  else if (k === "zoom") { V.zoom = ZOOMS[(ZOOMS.indexOf(V.zoom) + 1) % ZOOMS.length]; V.sl = null; drawViewer(); }
  else if (k === "pick") { stopPlay(); V.i = +el.dataset.i; if (V.mode === "grid") V.mode = "single"; drawViewer(); }
}
document.addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (!b || !V.el || !V.el.contains(b) || b.tagName === "SELECT") return; vact(b.dataset.v, b); });
document.addEventListener("change", e => { const s = e.target.closest("select[data-v=sel]"); if (!s) return; if (s.dataset.j === "0") V.pa = +s.value; else V.pb = +s.value; drawViewer(); });

/* ---------------- screens ---------------- */
function show() {
  header(); computeChk();
  if (ST.screen === "intro") return showIntro();
  if (ST.screen === "done") return showDone();
  if (ST.screen === "link") return showLink();
  const s = STEP();
  if (!s) { if (inPractice()) { ST.screen = "main"; save(); return show(); } ST.screen = "done"; save(); return showDone(); }
  if (s.ph === "intro" || s.ph === "checkintro") return showBlockIntro(s);
  showItem(s);
}
function computeChk() { CHK = {}; (ST.seq || []).forEach((s, i) => { if (s.ph === "checkintro") CHK[s.b] = i; }); }
function showIntro() {
  TIMER.rec = null;
  APP().innerHTML = `<div class="page"><div class="card guide">${G[ST.study] || ""}${G.tool || ""}
    <p class="hint">You are rater <b>${esc(ST.rater)}</b>. The order of the items is your own. The guide stays available under <b>Guide</b> at the top.</p>
    <p><button class="primary" type="button" data-go="practice">Start with a few practice items (not scored)</button>
    <button class="secondary" type="button" data-go="skip">Skip practice</button></p></div></div>`;
}
function showDone() {
  TIMER.rec = null;
  const [n, N] = progress();
  APP().innerHTML = `<div class="page"><div class="card"><h2>${n === N ? "All done. Thank you!" : "End of the items"}</h2>
    <p>${n} of ${N} steps are complete.${n < N ? " Open <b>Items</b> at the top to finish the rest." : ""}</p>
    <p><button class="primary" type="button" data-top="download">Download your answers</button>
      <button class="secondary" type="button" data-again="1">${n < N ? "Go to the first unfinished case" : "Look through the cases again"}</button>
      <button class="secondary" type="button" data-top="list">List of all cases</button></p>
    ${D.study === "a6" && n === N && linkIds().length ? `<div class="reveal"><b>${ST.linkDone ? "Last step done ✓" : "One more short step"}</b><p>${ST.linkDone ? "You linked your cues to your words. You can look through it again." : `For ${linkIds().length} case(s) you answered before the app was updated, mark the words in your own sentence that go with each cue you ticked. Your answers and sentences stay as they are.`}</p><button class="${ST.linkDone ? "secondary" : "primary"}" type="button" data-link="start">${ST.linkDone ? "Look through the links again" : "Start the last step"}</button></div>` : ""}
    <p class="hint">Testing the app? <button class="secondary" type="button" data-top="restart">Start again from the beginning</button></p>
    <p class="hint">Send the downloaded file to ${esc(CFG.CONTACT || "the study lead")}.${CFG.SUBMIT_URL ? " Your answers were also sent automatically (see the status at the top)." : ""} Your answers stay saved in this browser too.</p></div></div>`;
  if (n === N && !ST.finished) { ST.finished = new Date().toISOString(); logEv("finished"); push("final", {ans: ST.ans, events: ST.events.slice(-500)}); save(); }
}
function showBlockIntro(s) {
  TIMER.rec = null;
  const isCheck = s.ph === "checkintro";
  const txt = isCheck ? ((G.check || {})[D.study] || "") : (((G.blocks || {})[D.study] || {})[s.b] || "");
  const ids = SEQ().filter(x => x.b === s.b && x.ph === "answer").length;
  APP().innerHTML = `<div class="page"><div class="card guide">${txt}<p class="hint">${isCheck ? `${ids} items to check.` : `${ids} items in this block.`}</p>
    <div class="nav">${POS() > 0 ? `<button class="secondary" type="button" data-nav="prev">← Back</button>` : ""}<span class="sp"></span><button class="primary" type="button" data-nav="next">${isCheck ? "Show the reference answers" : "Start"} (Enter)</button></div></div></div>`;
}

/* ---------------- item screen ---------------- */
function showItem(s) {
  const it = ITEM[s.id], rec = phRec(s.id, s.ph);
  TIMER.rec = rec; TIMER.last = performance.now();
  if (!rec.first) { rec.first = new Date().toISOString(); }
  let extra = null, rev = null;
  if (s.ph === "check" && it.reveal) { rev = decode(it.reveal, it.id); if (rev.after) extra = rev.after.map((src, j) => ({src, label: `+${j + 1} after`, after: true})); }
  APP().innerHTML = `<div class="item${D.study === "a2" || D.study === "a7" ? " wide" : ""}"><div class="card viewer" id="viewer"></div><div class="card panel" id="panel"></div></div>`;
  mountViewer($("#viewer"), framesOf(it, extra));
  renderPanel();
}
function renderPanel() {
  const p = $("#panel"); if (!p) return;
  const sc = p.scrollTop, ex = $(".expl", p), exs = ex ? ex.scrollTop : 0;
  const s = STEP(), it = ITEM[s.id];
  const blockN = SEQ().filter(x => x.b === s.b && x.ph === s.ph), k = blockN.findIndex(x => x.id === s.id) + 1;
  const crumb = `<div class="crumb">${inPractice() ? "Practice · not scored · " : ""}${esc((D.block_names || {})[s.b] || s.b || "")}${s.ph === "check" ? " · check" : s.ph === "feedback" ? " · how we would mark it" : ""} · ${k} of ${blockN.length}${it.set ? " · " + esc(it.set) : ""}</div>`;
  let body = "";
  if (D.study === "a2") body = s.ph === "feedback" ? panelA2Feedback(s, it) : panelA2(s, it);
  else if (D.study === "a6") body = s.ph === "feedback" ? panelA6Feedback(s, it) : panelA6(s, it);
  else if (D.study === "a7") body = panelA7(s, it);
  else if (s.ph === "answer") body = panelAnswer(s, it);
  else body = panelCheck(s, it);
  const miss = missing(s), locked = lockedAnswer(s);
  const nav = `<div class="nav">${POS() > 0 ? `<button class="secondary" type="button" data-nav="prev">← Back</button>` : ""}<span class="sp"></span>
    <span class="need">${miss.length && !locked ? "To go on: " + esc(miss[0]) : ""}</span><button class="primary" type="button" data-nav="next" ${miss.length && !locked ? "disabled" : ""}>Next → <span style="opacity:.7;font-weight:400">(Enter)</span></button></div>`;
  p.innerHTML = crumb + body + nav;
  p.scrollTop = sc; const ex2 = $(".expl", p); if (ex2) ex2.scrollTop = exs;
  if (D.study === "a7") a7Scroll();
}
function changed(s, field) {
  const r = phRec(s.id, s.ph); r.changes = (r.changes || 0) + 1; r.lastChange = new Date().toISOString();
  r.complete = missing(s).length === 0; save(); renderPanel();
}

/* ---- A5 / A2c answer ---- */
function optLabel(it, v) { if (v == null) return "–"; if (v === "unsure") return "Can't tell"; if (Array.isArray(v)) return v.join(" and "); const o = (it.options || []).find(x => Array.isArray(x) && String(x[0]) === String(v)); return o ? o[1] : String(v); }
function panelAnswer(s, it) {
  const a = phRec(s.id, "answer"), locked = lockedAnswer(s), dis = locked ? "disabled" : "";
  let ctl = "";
  if (it.kind === "pick1" || it.kind === "pick2") {
    const sel = it.kind === "pick2" ? (a.v || []) : [a.v];
    ctl = `<h3>${it.kind === "pick2" ? "Pick two numbers" : "Pick one number"}</h3><div class="opts">${it.options.map(n => `<button type="button" class="opt num ${sel.includes(n) ? "on" : ""}" data-ans="${n}" ${dis}>${n}</button>`).join("")}</div>
      <p class="hint">Click, or type the number on the keyboard.${it.kind === "pick2" ? " Click a chosen number again to remove it." : ""} <span id="typed"></span></p>`;
  } else {
    const opts = (it.options || []).concat(D.study === "a2c" ? [["unsure", "Can't tell"]] : []);
    ctl = `<div class="big">${opts.map((o, i) => `<button type="button" class="opt ${a.v === o[0] ? "on" : ""}" data-ans="${esc(o[0])}" ${dis}>${esc(o[1])}<span class="k">${i + 1}</span></button>`).join("")}</div>`;
  }
  const conf = /^a5/.test(D.study) ? `<h3>How sure are you?</h3><div class="opts">${[["sure", "Sure", "S"], ["fair", "Fairly sure", "F"], ["guess", "Guess", "G"]].map(c => `<button type="button" class="opt ${a.conf === c[0] ? "on" : ""}" data-conf="${c[0]}" ${dis}>${c[1]}<span class="k">${c[2]}</span></button>`).join("")}</div>` : "";
  return `${it.intro ? `<p class="intro">${esc(it.intro)}</p>` : ""}<p class="q">${esc(it.question)}</p>${ctl}${conf}
    ${locked ? `<p><span class="tag lk">Locked: the check pass of this block has started</span></p>` : ""}
    <label style="font-size:13px;color:var(--muted)">Comment (optional)<textarea data-f="answer.note" ${dis}>${esc(a.note || "")}</textarea></label>`;
}
function setAnswer(s, it, raw) {
  if (lockedAnswer(s)) return;
  const a = phRec(s.id, "answer");
  if (it.kind === "pick1" || it.kind === "pick2") {
    const n = +raw; if (!it.options.includes(n)) return;
    if (it.kind === "pick1") a.v = n;
    else { const v = (a.v || []).slice(), i = v.indexOf(n); if (i >= 0) v.splice(i, 1); else { v.push(n); if (v.length > 2) v.shift(); } a.v = v.sort((x, y) => x - y); }
  } else a.v = raw;
  changed(s);
}

/* ---- A5 / A2c check ---- */
function panelCheck(s, it) {
  const a = phRec(s.id, "answer"), c = phRec(s.id, "check"), rev = decode(it.reveal, it.id);
  let ref = "", extra = "";
  if (D.study === "a2c") {
    ref = `<div class="reveal"><div class="hint">The program says</div><b class="ref">${esc(rev.code_text)}</b><div style="margin-top:4px">${esc(rev.raw)}</div></div>`;
  } else {
    const g = rev.gold;
    const show = it.task === "T3" ? `Numbers ${g.join(" and ")}` : it.task === "Pair" ? `Image ${g} was taken first` : it.task === "T7" ? optLabel(it, g) : `Number ${g}`;
    if (rev.event_image) extra = `<p>The reference says the event happens around <b>Image ${rev.event_image}</b>. <button type="button" class="secondary" data-goimg="${rev.event_image - 1}">Show Image ${rev.event_image}</button></p>`;
    if (rev.after) extra = `<p>The frames <b>after the clip</b> are now added to the viewer (marked "+1 after" …), with the three cells ringed and numbered; the reference cell divides at <b>+${rev.frames_to_division}</b>. <button type="button" class="secondary" data-goimg="${it.images.length}">Go to the frames after the clip</button></p>`;
    ref = `<div class="reveal"><div class="hint">Reference answer</div><b class="ref">${esc(show)}</b>${extra}</div>`;
  }
  const norm = x => Array.isArray(x) ? x.map(Number).sort((p, q) => p - q) : x;
  const mine = optLabel(it, a.v), same = JSON.stringify(norm(a.v)) === JSON.stringify(norm(D.study === "a2c" ? rev.code : rev.gold));
  const qq = D.study === "a2c" ? "Is the program right?" : "Is the reference answer correct?";
  const ok = [["yes", "Yes", "Y"], ["no", "No, it is wrong", "N"], ["unsure", "Can't tell", "C"]];
  return `${it.intro ? `<p class="intro">${esc(it.intro)}</p>` : ""}<p class="q">${esc(it.question)}</p>${ref}
    <p class="mine">Your answer: <b>${esc(mine)}</b>${a.conf ? ` <span class="muted">(${esc({sure: "sure", fair: "fairly sure", guess: "guess"}[a.conf])})</span>` : ""} ${same ? `<span class="tag ok">same as the ${D.study === "a2c" ? "program" : "reference"}</span>` : `<span class="tag no">different</span>`}</p>
    <h3>${qq}</h3><div class="big">${ok.map(o => `<button type="button" class="opt ${c.ok === o[0] ? "on" : ""}" data-ok="${o[0]}">${o[1]}<span class="k">${o[2]}</span></button>`).join("")}</div>
    <label style="font-size:13px;color:var(--muted)">${c.ok === "no" ? "<b style='color:var(--fg)'>Why is it wrong?</b> (required)" : "Comment (optional)"}<textarea data-f="check.reason">${esc(c.reason || "")}</textarea></label>`;
}


/* ---- A6: answer, say why in a sentence, then tick the cues (the list stays hidden until the sentence is written) ---- */
const A6_DIR = [["increase", "Goes up"], ["decrease", "Goes down"], ["same", "Stays the same"]];
const A6CUES = {
  T6: [
    ["cell_count", "The number of cells", A6_DIR],
    ["cell_area", "How much of the picture is covered by cells", A6_DIR],
    ["cell_length", "The size or length of single cells", [["increase", "Bigger or longer"], ["decrease", "Smaller or shorter"], ["same", "About the same"]]],
    ["division", "Cells dividing", [["split", "One cell splits into two"], ["merge", "Two cells merge into one"], ["none", "No cell divides"]]],
    ["death", "Cells dying", [["dies", "A cell dies (shrinks, breaks up, goes dark)"], ["revives", "A dead or broken-up cell becomes whole"], ["none", "No cell dies"]]],
    ["position", "Where the cells are", [["spread", "They spread out, gaps open"], ["pack", "They pack together, gaps close"]]],
    ["motion", "Cells moving around", null],
    ["shape", "Cell shape (rounding up, flattening, stretching)", null],
    ["brightness", "Brightness", [["increase", "Brighter"], ["decrease", "Darker"], ["same", "Stays the same"]]],
    ["no_change", "Almost nothing changes", null]],
  T3: [
    ["at_mother_position", "The two cells are where the dividing cell was", null],
    ["adjacent", "The two cells are next to each other or touching", null],
    ["size_vs_mother", "Their size compared with the dividing cell", [["smaller", "Smaller"], ["larger", "Larger"], ["similar", "About the same"]]],
    ["similar_size", "The two cells are about the same size as each other", null],
    ["aligned", "The two cells line up (end to end, or along the dividing cell's long axis)", null],
    ["appearance", "The two cells look alike (brightness, texture)", null],
    ["elimination", "The other cells nearby are accounted for: each matches a cell in Image 1", null]]
};
const A6_END = [["other", "Something else (say what)", null], ["feeling", "Just a feeling, or a guess", null]];
const a6List = it => A6CUES[it.task].concat(A6_END);
const a6Real = a => Object.keys(a.cues || {}).filter(k => k !== "feeling");
const A6_TEXT = true;   // 1.9.0: answer + written reason only (cues are coded from the text afterwards, as for the models)
function a6Missing(it, a) {
  const out = [];
  if (A6_TEXT) {
    if (it.kind === "pick2" ? !(Array.isArray(a.v) && a.v.length === 2) : a.v == null) out.push(it.kind === "pick2" ? "pick two numbers" : "pick an answer");
    if (!a.conf) out.push("say how sure you are");
    if ((a.why || "").trim().length < 20) out.push("write a few sentences on why you chose this answer");
    return out;
  }
  if (it.kind === "pick2" ? !(Array.isArray(a.v) && a.v.length === 2) : a.v == null) out.push(it.kind === "pick2" ? "pick two numbers" : "pick an answer");
  if (!a.conf) out.push("say how sure you are");
  if ((a.why || "").trim().length < 10) out.push("write in a sentence what told you");
  if (!a.cuesOpen) { out.push("press 'Next: tick the cues'"); return out; }
  const c = a.cues || {}, real = a6Real(a);
  if (!Object.keys(c).length) out.push("tick at least one cue, or 'Just a feeling'");
  if (a6List(it).some(([k, , vals]) => vals && c[k] === true)) out.push("say which way for every cue you ticked");
  if (c.other && !(a.other_text || "").trim()) out.push("say what the other cue was");
  if (a.inl && spansMissing(a, recOf(it.id).link || {spans: {}}).length) out.push("for every cue you ticked, select its words in your sentence and press 'Link the selected words', or press 'Not in my sentence'");
  if (real.length > 1 && !real.includes(a.decisive)) out.push("pick the one cue that mattered most");
  return out;
}
function panelA6(s, it) {
  const a = phRec(s.id, "answer");
  let ctl;
  if (it.kind === "pick2") {
    const sel = a.v || [];
    ctl = `<h3>1 · Pick two numbers</h3><div class="opts">${it.options.map(n => `<button type="button" class="opt num ${sel.includes(n) ? "on" : ""}" data-ans="${n}">${n}</button>`).join("")}</div>
      <p class="hint">Click, or type the number on the keyboard. Click a chosen number again to remove it. <span id="typed"></span></p>`;
  } else ctl = `<h3>1 · Your answer</h3><div class="big">${it.options.map((o, i) => `<button type="button" class="opt ${a.v === o[0] ? "on" : ""}" data-ans="${esc(o[0])}">${esc(o[1])}<span class="k">${i + 1}</span></button>`).join("")}</div>`;
  const conf = `<h3>How sure are you?</h3><div class="opts">${[["sure", "Sure", "S"], ["fair", "Fairly sure", "F"], ["guess", "Guess", "G"]].map(c => `<button type="button" class="opt ${a.conf === c[0] ? "on" : ""}" data-conf="${c[0]}">${c[1]}<span class="k">${c[2]}</span></button>`).join("")}</div>`;
  if (A6_TEXT) {
    const whyT = `<h3>2 · Why did you choose this answer?</h3>
    <p class="hint">In your own words, a few sentences: what in the images told you. Name the cells and the images you mean.</p>
    <textarea data-f="answer.why" rows="5" placeholder="What you saw, in which cells and images, and how it led to your answer.">${esc(a.why || "")}</textarea>`;
    return `${it.intro ? `<p class="intro">${esc(it.intro)}</p>` : ""}<p class="q">${esc(it.question)}</p>${ctl}${conf}${whyT}
    <label style="font-size:13px;color:var(--muted)">Comment (optional)<textarea data-f="answer.note">${esc(a.note || "")}</textarea></label>`;
  }
  const why = `<h3>2 · What told you? <span class="muted" style="font-weight:400">One or two sentences, in your own words</span></h3>
    ${a.cuesOpen && a.inl ? `<div class="a6sent" id="a6sent">${sentHtml(a.why, (recOf(s.id).link || {spans: {}}).spans, a6Real(a))}</div>` : `<textarea data-f="answer.why" ${a.cuesOpen ? "readonly" : ""} placeholder="e.g. the cell in the middle splits into two between Image 3 and Image 4">${esc(a.why || "")}</textarea>`}
    ${a.cuesOpen ? `<p class="hint">Your sentence is kept as you wrote it, before you saw the list.${a.inl ? " Select words in it with the mouse, then press <b>Link the selected words</b> on the cue they go with." : ""}</p>` : `<p><button type="button" class="primary" data-a6open>Next: tick the cues</button></p>`}`;
  let cues = "";
  if (a.cuesOpen) {
    const c = a.cues || {}, real = a6Real(a);
    const L = recOf(s.id).link || {spans: {}};
    const rowsH = a6List(it).map(([k, lab, vals]) => {
      const on = k in c, ci = real.indexOf(k), sp = L.spans[k], lk = a.inl && k !== "feeling";
      const chips = lk && Array.isArray(sp) ? sp.map(([p, q], j) => `<span class="lk" style="background:${LCOL[ci % LCOL.length]}">“${esc(a.why.slice(p, q))}” <button type="button" class="x" data-lkdel="${k}|${j}" title="remove">×</button></span>`).join(" ") : "";
      return `<div class="cue${on ? " on" : ""}"><label class="chk">${on && lk ? `<span class="sw" style="background:${LCOL[ci % LCOL.length]}"></span>` : ""}<input type="checkbox" data-cue="${k}" ${on ? "checked" : ""}> ${esc(lab)}</label>
        ${lk ? `<div class="opts sub"><button type="button" class="opt" data-lkadd="${k}">Link the selected words</button>${on ? `<button type="button" class="opt ${sp === "none" ? "on" : ""}" data-lknone="${k}">Not in my sentence</button>` : ""}</div>` : ""}
        ${chips ? `<div class="lks">${chips}</div>` : ""}
        ${on && vals ? `<div class="opts sub">${vals.map(v => `<button type="button" class="opt ${c[k] === v[0] ? "on" : ""}" data-cuev="${k}|${v[0]}">${esc(v[1])}</button>`).join("")}</div>` : ""}
        ${on && k === "other" ? `<input type="text" class="numin" data-f="answer.other_text" value="${esc(a.other_text || "")}" placeholder="what was it?">` : ""}</div>`;
    }).join("");
    const lab = k => (a6List(it).find(x => x[0] === k) || [k, k])[1];
    cues = `<h3>3 · Which of these did you use? <span class="muted" style="font-weight:400">Tick every one that played a part</span></h3>
      ${it.task === "T6" ? `<p class="hint">Describe each change <b>from Image 1 to the last image, in the order shown</b>, even if you think the clip runs backwards.</p>` : ""}
      ${a.inl ? `<p class="hint">For every cue you tick, link the words of your sentence that go with it (several pieces are fine, and the same words can go with more than one cue). If you used a cue but did not write it, press <b>Not in my sentence</b>.</p>` : ""}
      <div class="cues">${rowsH}</div>
      ${real.length > 1 ? `<h3>Which one mattered most?</h3><div class="opts">${real.map(k => `<button type="button" class="opt ${a.decisive === k ? "on" : ""}" data-dec="${k}">${esc(lab(k))}</button>`).join("")}</div>` : ""}`;
  }
  return `${it.intro ? `<p class="intro">${esc(it.intro)}</p>` : ""}<p class="q">${esc(it.question)}</p>${ctl}${conf}${why}${cues}
    <label style="font-size:13px;color:var(--muted)">Comment (optional)<textarea data-f="answer.note">${esc(a.note || "")}</textarea></label>`;
}
function panelA6Feedback(s, it) {
  const a = phRec(s.id, "answer"), g = decode(it.reveal, it.id).gold;
  const show = it.task === "T3" ? `Numbers ${g.join(" and ")}` : g === "forward" ? "Forward: Image 1 is the earliest" : "Reverse: Image 1 is the latest";
  const norm = x => Array.isArray(x) ? x.map(Number).sort((p, q) => p - q) : x, same = JSON.stringify(norm(a.v)) === JSON.stringify(norm(g));
  return `<p class="q">${esc(it.question)}</p><div class="reveal"><div class="hint">The right answer</div><b class="ref">${esc(show)}</b></div>
    <p class="mine">Your answer: <b>${esc(optLabel(it, a.v))}</b> <span class="tag ${same ? "ok" : "no"}">${same ? "right" : "different"}</span></p>
    <p>There are no right or wrong reasons: we only want to know what <b>you</b> used. In the study you will not see the right answers.</p>`;
}
function a6Click(t, s, it) {
  const a = phRec(s.id, "answer");
  if (t.closest("[data-a6open]")) {
    const m = a6Missing(it, a).filter(x => !/^press/.test(x));
    if (m.length) { toast("First: " + m[0]); return true; }
    a.cuesOpen = new Date().toISOString(); a.inl = APP_VERSION; a.why = (a.why || "").trim(); a.cues = a.cues || {}; logEv("a6_cues_open", {id: s.id}); changed(s); return true;
  }
  const cb = t.closest("[data-cue]");
  if (cb) {
    const k = cb.dataset.cue, c = a.cues || (a.cues = {}), vals = (a6List(it).find(x => x[0] === k) || [])[2];
    if (k in c) { delete c[k]; if (a.decisive === k) delete a.decisive; const L = recOf(s.id).link; if (L) delete L.spans[k]; } else c[k] = vals ? true : "yes";
    // one real cue: it is the deciding one; two or more: the rater must choose (an automatic pick is never kept)
    const real = a6Real(a); if (real.length === 1) { a.decisive = real[0]; a.decAuto = true; } else if (!real.length || a.decAuto) { delete a.decisive; delete a.decAuto; }
    changed(s); return true;
  }
  if (a.inl) {
    const add = t.closest("[data-lkadd]"), no = t.closest("[data-lknone]"), dl = t.closest("[data-lkdel]");
    if (add || no || dl) {
      const r = recOf(s.id), L = r.link || (r.link = {spans: {}});
      if (add) {
        if (!LSEL) { toast("First select some words in your sentence."); return true; }
        const k = add.dataset.lkadd, c = a.cues || (a.cues = {});
        if (!(k in c)) { const vals = (a6List(it).find(x => x[0] === k) || [])[2]; c[k] = vals ? true : "yes"; const real = a6Real(a); if (real.length === 1) { a.decisive = real[0]; a.decAuto = true; } else if (a.decAuto) { delete a.decisive; delete a.decAuto; } }
        if (!Array.isArray(L.spans[k])) L.spans[k] = [];
        if (!L.spans[k].some(([p, q]) => p === LSEL[0] && q === LSEL[1])) L.spans[k].push([LSEL[0], LSEL[1], a.why.slice(LSEL[0], LSEL[1])]);
      } else if (no) { const k = no.dataset.lknone; L.spans[k] = L.spans[k] === "none" ? [] : "none"; }
      else { const [k, j] = dl.dataset.lkdel.split("|"); if (Array.isArray(L.spans[k])) L.spans[k].splice(+j, 1); }
      L.changes = (L.changes || 0) + 1; L.lastChange = new Date().toISOString(); L.inline = true;
      LSEL = null; const sel = window.getSelection && window.getSelection(); if (sel) sel.removeAllRanges();
      changed(s); return true;
    }
  }
  const cv = t.closest("[data-cuev]"); if (cv) { const [k, v] = cv.dataset.cuev.split("|"); a.cues[k] = v; changed(s); return true; }
  const dc = t.closest("[data-dec]"); if (dc) { a.decisive = dc.dataset.dec; delete a.decAuto; changed(s); return true; }
  return false;
}


/* ---- A7 (1.10.0): check the claims. Per claim: (a) does the text say this, (b) is it true in the frames; per item: is a
   checkable claim missing. Claims come with the item (extracted by the pipeline, restated in plain words); no feedback,
   no truth, not even in the practice. Answers: ans[id].answer = {claims: {"1": {said, truth}, ...}, missed, missed_note, note}. ---- */
const A7_SAID = [["yes", "Yes"], ["no", "No"], ["opposite", "Says the opposite direction"]];
const A7_TRUE = [["true", "True"], ["false", "False"], ["unsure", "Can't tell"]];
let A7_FULL = (() => { try { return localStorage.getItem("ccann:a7full") === "1"; } catch (e) { return false; } })();
let A7F = {id: null, n: 1}, A7SC = null;   // focused claim (view only, not saved); pending scroll: "box" or "any"
function a7Missing(it, a) {
  const out = [], c = a.claims || {};
  it.claims.forEach(x => { const r = c[x.n] || {}; if (!r.said) out.push(`claim ${x.n}: does the text say this?`); if (!r.truth) out.push(`claim ${x.n}: is it true in these frames?`); });
  if (!a.missed) out.push("answer the last question (is another claim missing?)");
  return out;
}
function a7Focus(s, it) { if (A7F.id !== s.id) { A7F = {id: s.id, n: it.claims[0].n}; A7SC = "box"; } return A7F.n; }
function a7Html(it, f) {
  const T = it.rationale, C = it.claims, cut = new Set([0, T.length]);
  C.forEach(c => { cut.add(c.s); cut.add(c.e); });
  const pts = [...cut].sort((x, y) => x - y); let h = "";
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], seg = esc(T.slice(a, b)), cov = C.filter(c => c.s <= a && c.e >= b);
    if (!cov.length) h += seg;
    else { const on = cov.some(c => c.n === f); h += `<mark class="a7m${on ? " on" : ""}${cov.length > 1 ? " multi" : ""}" data-a7c="${on ? f : cov[0].n}">${seg}</mark>`; }
    const ends = C.filter(c => c.e === b);
    if (ends.length) h += `<sup class="a7n${ends.some(c => c.n === f) ? " on" : ""}">${ends.map(c => c.n).join(",")}</sup>`;
  }
  return h;
}
function panelA7(s, it) {
  const a = phRec(s.id, "answer"), c = a.claims || {}, f = a7Focus(s, it), T = it.rationale;
  const btn = (n, k, o) => `<button type="button" class="opt${(c[n] || {})[k] === o[0] ? " on" : ""}" data-a7a="${n}|${k}|${o[0]}">${esc(o[1])}</button>`;
  const quote = x => { const q = T.slice(x.s, x.e); return q.length > 260 ? q.slice(0, 250) + " …" : q; };
  const cards = it.claims.map(x => { const r = c[x.n] || {}, ok = r.said && r.truth;
    return `<div class="a7c${x.n === f ? " focus" : ""}${ok ? " ok" : ""}" data-a7f="${x.n}">
      <div class="a7h"><span class="n">${x.n}</span><span><b>Claim ${x.n}:</b> ${esc(x.text)}.</span></div>
      <div class="hint a7quote">Highlighted ${x.n} in the text: “${esc(quote(x))}”</div>
      <div class="a7q"><span class="ql">(a) Does the text say this?</span><span class="opts">${A7_SAID.map(o => btn(x.n, "said", o)).join("")}</span></div>
      <div class="a7q"><span class="ql">(b) Is it true in these frames?</span><span class="opts">${A7_TRUE.map(o => btn(x.n, "truth", o)).join("")}</span></div></div>`; }).join("");
  const mb = o => `<button type="button" class="opt${a.missed === o[0] ? " on" : ""}" data-a7m="${o[0]}">${o[1]}</button>`;
  return `${inPractice() ? `<div class="reveal"><b>Practice</b> — your answers are saved but not scored. No right answers are shown, here or in the study.</div>` : ""}
    ${it.intro ? `<p class="intro">${esc(it.intro)}</p>` : ""}<p class="q" style="font-weight:500;font-size:14px">${esc(it.question)}</p>
    <div class="exhead"><h3>The model's text <span style="text-transform:none;letter-spacing:0">(claims highlighted and numbered; click one to pick it)</span></h3><button type="button" class="secondary exbtn" data-a7full>${A7_FULL ? "Smaller box" : "Show the whole text"}</button></div>
    <div class="expl a7text${A7_FULL ? " full" : ""}" id="a7text">${a7Html(it, f)}</div>
    <h3>Claims · ${it.claims.length} · read every change from Image 1 to the last image, as shown</h3><div class="a7cs">${cards}</div>
    <h3>Anything missing?</h3><p style="margin:0">Does the text make another checkable claim about cell <b>number, size, length, division, death</b> or <b>no change</b> that is not listed above?</p>
    <div class="opts">${mb(["yes", "Yes"])}${mb(["no", "No"])}</div>
    <label style="font-size:13px;color:var(--muted)">${a.missed === "yes" ? "Which one? Quote a few words (optional)" : "Note (optional)"}<input type="text" data-f="answer.missed_note" value="${esc(a.missed_note || "")}"></label>
    <label style="font-size:13px;color:var(--muted)">Comment (optional)<textarea data-f="answer.note">${esc(a.note || "")}</textarea></label>`;
}
function a7Scroll() {
  if (!A7SC) return; const how = A7SC; A7SC = null;
  const box = $("#a7text"), m = box && $("mark.on", box); if (!m) return;
  if (!A7_FULL) box.scrollTop = Math.max(0, m.offsetTop - 40);
  else if (how === "any") m.scrollIntoView({block: "center"});
}
function a7Click(t, s, it) {
  const a = phRec(s.id, "answer");
  const b = t.closest("[data-a7a]");
  if (b) {
    const [n, k, v] = b.dataset.a7a.split("|"), c = a.claims || (a.claims = {}), r = c[n] || (c[n] = {});
    r[k] = v; A7F = {id: s.id, n: +n};
    if (r.said && r.truth) { const nx = it.claims.find(x => !((c[x.n] || {}).said && (c[x.n] || {}).truth)); if (nx) { A7F.n = nx.n; A7SC = "box"; } }
    changed(s); return true;
  }
  const m = t.closest("[data-a7m]"); if (m) { a.missed = m.dataset.a7m; changed(s); return true; }
  if (t.closest("[data-a7full]")) { A7_FULL = !A7_FULL; try { localStorage.setItem("ccann:a7full", A7_FULL ? "1" : "0"); } catch (e) {} logEv("a7_full", {on: A7_FULL}); A7SC = "any"; renderPanel(); return true; }
  const mk = t.closest("mark[data-a7c]");
  if (mk) { A7F = {id: s.id, n: +mk.dataset.a7c}; renderPanel(); const cd = $(`.a7c[data-a7f="${A7F.n}"]`); if (cd) cd.scrollIntoView({block: "nearest"}); return true; }
  const cd = t.closest(".a7c[data-a7f]");
  if (cd && !t.closest("button")) { A7F = {id: s.id, n: +cd.dataset.a7f}; A7SC = "any"; renderPanel(); return true; }
  return false;
}

/* ---- A2 ---- */
// numbers the text mentions (not image/frame numbers): offered as one-click buttons for the T3 conclusion
function textNums(e) {
  const out = new Set(), re = /(?<![\w.])(\d{1,3})(?![\w.])/g; let m;
  while ((m = re.exec(e))) { if (!/(image|images|frame|frames|step|steps)\s*$/i.test(e.slice(Math.max(0, m.index - 9), m.index))) out.add(+m[1]); }
  return [...out].sort((p, q) => p - q).slice(0, 80);
}
function numsOf(str) { return [...new Set((String(str || "").match(/\d+/g) || []).map(Number))].sort((p, q) => p - q); }
function t3Concl(it, a, b) {
  const sel = numsOf(a.concl_nums), nums = textNums(it.explanation);
  const extra = sel.filter(n => !nums.includes(n));
  const chip = n => `<button type="button" class="opt num ${sel.includes(n) ? "on" : ""}" data-num="${n}">${n}</button>`;
  return `<p class="hint" style="margin:0 0 6px">Click the cell number(s) the text gives as its answer (the daughters). Click again to undo.</p>
    <div class="opts">${[...nums, ...extra].map(chip).join("")}${b("concl", "none", "None stated", a.concl)}</div>
    <label style="font-size:13px;color:var(--muted)">Not in the list? Type it: <input type="text" class="numin" data-f="answer.concl_nums" value="${esc(a.concl_nums || "")}" placeholder="e.g. 12, 40"></label>`;
}
// T6: the model's final answer, given separately after its reasoning (shown since l85; the true order stays hidden)
function finalBox(it) {
  const f = {forward: "Forward (Image 1 is the earliest)", reverse: "Reverse (Image 1 is the latest)"}[it.final] || "–";
  return `<div class="finalans"><span class="muted">Model's final answer, given separately after its reasoning:</span> <b>${esc(f)}</b><br><span class="hint">This is only what the model answered. It may be wrong; the true order is not shown.</span></div>`;
}
function panelA2(s, it) {
  const a = phRec(s.id, "answer"), cl = a.claims || [], cat = a2Category(a, it), fin = a2Final(a, it), t3 = it.task === "T3";
  const text = it.explanation;
  let html = "", at = 0;
  cl.forEach((c, i) => { html += esc(text.slice(at, c.s)) + `<mark class="${c.v || ""}" data-claim="${i}" data-n="${i + 1}" title="Claim ${i + 1}">${esc(text.slice(c.s, c.e))}</mark>`; at = c.e; });
  html += esc(text.slice(at));
  const tfb = (i, v, l, k) => `<button type="button" class="${k} ${cl[i].v === k ? "on " + k : ""}" data-tf="${i}|${k}" title="${l}">${l}</button>`;
  const claims = cl.length ? `<div class="claims">${cl.map((c, i) => `<div class="claim ${a.focus === i ? "focus" : ""}" data-focus="${i}"><span class="n">${i + 1}</span><span class="txt">“${esc(text.slice(c.s, c.e))}”</span><span class="tf">${tfb(i, "t", "True", "t")}${tfb(i, "f", "False", "f")}${tfb(i, "u", "Can't tell", "u")}<button type="button" class="del" data-del="${i}" title="Remove claim">×</button></span></div>`).join("")}</div>`
    : `<p class="hint">No claims yet. Click a sentence (or drag over part of one) in the text above and press <b>+ Add claim</b> (or <kbd>A</kbd>).</p>`;
  const b = (f, v, l, cur) => `<button type="button" class="opt ${cur === v ? "on" : ""}" data-set="${f}|${v}">${l}</button>`;
  const concl = it.task === "T6"
    ? `<div class="opts">${b("concl", "forward", "Forward", a.concl)}${b("concl", "reverse", "Reverse", a.concl)}${b("concl", "none", "None stated", a.concl)}</div>`
    : t3Concl(it, a, b);
  const cats = ["Grounded", "Sees but doesn't use", "Story-following", "Incoherent", "Silent"];
  return `<p class="q" style="font-weight:500;font-size:14px">${esc(it.question)}</p>
    <div class="exhead"><h3>The model's reasoning <span style="text-transform:none;letter-spacing:0">(click a sentence or drag over a part, then + Add claim)</span></h3>${explBtn()}</div>
    <div class="expl${EXPL_FULL ? " full" : ""}" id="expl">${html}</div>
    <label class="chk"><input type="checkbox" data-silent ${a.silent ? "checked" : ""} ${cl.length ? "disabled" : ""}> No checkable claims at all (Silent)</label>
    ${a.silent ? "" : `<h3>Claims · true or false in the order shown</h3>${claims}
    ${t3 ? `<h3>What does the text conclude?</h3>${concl}` : finalBox(it)}
    <h3>The deciding claims${t3 ? " (where the daughters are relative to the mother)" : ""} are…</h3><div class="opts">${b("q1", "true", "True", a.q1)}${b("q1", "false", "False", a.q1)}${b("q1", "mixed", "A mix / can't tell", a.q1)}</div>
    ${t3 ? "" : `<h3>Does the model's final answer follow from the deciding claims?</h3><div class="opts">${b("q2", "yes", "Yes", a.q2)}${b("q2", "no", "No: they point the other way, or to no direction", a.q2)}</div>`}`}
    ${t3 ? `<p class="hint">For T3 items there is no category to pick: it is worked out later from your answers and the model's final answer, which is hidden from you.</p><label style="font-size:13px;color:var(--muted)">Notes (optional)<textarea data-f="answer.note">${esc(a.note || "")}</textarea></label>` : `<h3>Category</h3><div class="cat">${fin ? esc(fin) : "—"}${a.override && cat && a.override !== cat ? ` <span class="muted" style="font-size:12px;font-weight:400">(suggested: ${esc(cat)})</span>` : ""}</div>
    <label style="font-size:13px;color:var(--muted)">${cat ? "Change it if you disagree:" : "Choose it yourself (the answers above do not decide it):"}
      <select data-override><option value="">${cat ? "Keep " + esc(cat) : "— choose —"}</option>${cats.map(c => `<option ${a.override === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
    <label style="font-size:13px;color:var(--muted)">Notes ${a.override ? "<b style='color:var(--fg)'>(required: why this category)</b>" : "(optional)"}<textarea data-f="answer.note">${esc(a.note || "")}</textarea></label>`}`;
}
function textOffset(root, node, off) { const r = document.createRange(); r.selectNodeContents(root); r.setEnd(node, off); return r.toString().length; }
function selClaim() {
  const ex = $("#expl"), sel = window.getSelection(); if (!ex || !sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const r = sel.getRangeAt(0); if (!ex.contains(r.startContainer) || !ex.contains(r.endContainer)) return null;
  let s = textOffset(ex, r.startContainer, r.startOffset), e = textOffset(ex, r.endContainer, r.endOffset);
  const t = ITEM[STEP().id].explanation;
  while (s < e && /\s/.test(t[s])) s++; while (e > s && /\s/.test(t[e - 1])) e--;
  if (e - s < 3) return null; return {s, e, rect: r.getBoundingClientRect()};
}
function addClaim() {
  const c = selClaim(); hideAdd(); if (!c) { toast("Select a statement in the reasoning text first."); return; }
  const s = STEP(), a = phRec(s.id, "answer"), cl = a.claims || (a.claims = []);
  if (cl.some(x => c.s < x.e && x.s < c.e)) { toast("This overlaps a claim you already added. Remove that one first, or select a different part."); return; }
  cl.push({s: c.s, e: c.e, v: null}); cl.sort((x, y) => x.s - y.s); a.focus = cl.findIndex(x => x.s === c.s); a.silent = false;
  window.getSelection().removeAllRanges(); changed(s);
}
function hideAdd() { const b = $("#addclaim"); if (b) b.remove(); }
function maybeShowAdd() {
  hideAdd(); if (!STEP() || D.study !== "a2" || STEP().ph !== "answer") return; const c = selClaim(); if (!c) return;
  const b = document.createElement("button"); b.id = "addclaim"; b.type = "button"; b.textContent = "+ Add claim (A)";
  b.style.left = Math.max(8, Math.min(window.innerWidth - 150, c.rect.left)) + "px"; b.style.top = Math.max(8, c.rect.top - 40) + "px";
  b.addEventListener("mousedown", e => e.preventDefault()); b.addEventListener("click", addClaim); document.body.appendChild(b);
}
// a plain click (no drag) inside the reasoning selects the whole sentence under the pointer; then + Add claim or A adds it
function nodeAt(root, off) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n, acc = 0;
  while ((n = w.nextNode())) { if (acc + n.length >= off) return [n, off - acc]; acc += n.length; }
  return null;
}
function clickSentence(e) {
  const ex = $("#expl"), sel = window.getSelection();
  if (!ex || !ex.contains(e.target) || e.target.closest("mark") || e.detail > 1 || !sel || sel.rangeCount === 0 || !sel.isCollapsed) return;
  const st = STEP(); if (!st || !st.id || st.ph === "feedback") return;
  const r = sel.getRangeAt(0); if (!ex.contains(r.startContainer)) return;
  const t = ITEM[st.id].explanation, off = textOffset(ex, r.startContainer, r.startOffset);
  let a = off, z = off;
  while (a > 0 && t[a - 1] !== "\n" && !(/[.!?;]/.test(t[a - 1]) && /\s/.test(t[a] || " "))) a--;
  while (z < t.length && t[z] !== "\n" && !(/[.!?;]/.test(t[z]) && /\s|$/.test(t[z + 1] || ""))) z++;
  if (z < t.length && t[z] !== "\n") z++;
  while (a < z && /\s/.test(t[a])) a++; while (z > a && /\s/.test(t[z - 1])) z--;
  if (z - a < 3) return;
  const p = nodeAt(ex, a), q = nodeAt(ex, z); if (!p || !q) return;
  const rr = document.createRange(); rr.setStart(p[0], p[1]); rr.setEnd(q[0], q[1]); sel.removeAllRanges(); sel.addRange(rr);
}
document.addEventListener("mouseup", e => setTimeout(() => { clickSentence(e); maybeShowAdd(); }, 0));
document.addEventListener("keyup", e => { if (e.shiftKey) setTimeout(maybeShowAdd, 0); });


function explBtn() { return `<button type="button" class="secondary exbtn" data-explfull title="Show the whole text, or keep it in a smaller scrolling box">${EXPL_FULL ? "Smaller box" : "Show the whole text"}</button>`; }

/* ---- A2 practice feedback: the rater's marks next to how we would mark the item ---- */
const TFL = {t: "True", f: "False", u: "Can't tell"};
function panelA2Feedback(s, it) {
  const a = phRec(s.id, "answer"), K = it.key, text = it.explanation, mine = a.claims || [];
  const ov = (x, y) => Math.max(0, Math.min(x.e, y.e) - Math.max(x.s, y.s)) >= 0.5 * Math.min(x.e - x.s, y.e - y.s);
  let html = "", at = 0;
  K.claims.forEach((c, i) => { html += esc(text.slice(at, c.s)) + `<mark class="${c.v}" data-n="${i + 1}">${esc(text.slice(c.s, c.e))}</mark>`; at = c.e; });
  html += esc(text.slice(at));
  const used = new Set();
  const rows = K.claims.map((c, i) => {
    const j = mine.findIndex((m, jj) => !used.has(jj) && ov(m, c)); if (j >= 0) used.add(j);
    const m = j >= 0 ? mine[j] : null, same = m && m.v === c.v;
    return `<div class="claim"><span class="n">${i + 1}</span><span class="txt">“${esc(text.slice(c.s, c.e))}”<br><span class="hint">${esc(c.why)}</span></span>
      <span class="tf"><span class="tag ${c.v === "t" ? "ok" : "no"}">${TFL[c.v]}</span><span class="muted" style="font-size:12px">you: ${m ? `<b>${esc(TFL[m.v] || "–")}</b> ${same ? "✓" : "✗"}` : "not added"}</span></span></div>`;
  }).join("");
  const extra = mine.filter((m, j) => !used.has(j));
  const yourCat = it.task === "T3" ? null : a2Final(a, it);
  const keyCat = K.category.split(" (")[0];
  const conclTxt = it.task === "T6" ? ({forward: "Forward", reverse: "Reverse", none: "None stated"}[a.concl] || "–") : (a.concl === "none" ? "None stated" : (a.concl_nums || "–"));
  const q1T = {true: "True", false: "False", mixed: "A mix / can't tell"}, q2T = {yes: "Yes", no: "No", none: "No conclusion stated"};
  const line = (l, yours, ours, ok) => `<tr><td>${l}</td><td>${esc(yours)}</td><td><b>${esc(ours)}</b></td><td>${ok ? "✓" : "✗"}</td></tr>`;
  let tab = `<table class="fbt"><tr><th></th><th>You</th><th>Us</th><th></th></tr>`;
  if (K.category !== "Silent") {
    if (it.task === "T3") tab += line("Conclusion", conclTxt, it.task === "T6" ? {forward: "Forward", reverse: "Reverse"}[K.concl] : K.concl, it.task === "T6" ? a.concl === K.concl : JSON.stringify(numsOf(a.concl_nums)) === JSON.stringify(numsOf(K.concl)));
    tab += line("Deciding claims", q1T[a.q1] || (a.silent ? "(Silent)" : "–"), q1T[K.q1], a.q1 === K.q1);
    if (it.task === "T6") tab += line("Final answer follows?", q2T[a.q2] || (a.silent ? "(Silent)" : "–"), q2T[K.q2], a.q2 === K.q2);
  } else tab += line("No checkable claims", a.silent ? "ticked" : "not ticked", "ticked", !!a.silent);
  if (it.task === "T6") tab += line("Category", yourCat || "–", K.category, yourCat === keyCat);
  tab += `</table>`;
  return `<p class="hint"><b>What the images show:</b> ${esc(K.shown)} Look again at the images on the left while you read this.</p>
    <div class="exhead"><h3>The text</h3>${explBtn()}</div><div class="expl${EXPL_FULL ? " full" : ""}">${html}</div>
    ${K.claims.length ? `<h3>The checkable claims, as we would mark them</h3><div class="claims">${rows}</div>` : ""}
    ${extra.length ? `<p class="hint">You also added ${extra.length} claim(s) we would not count (general knowledge, method, or the conclusion itself): ${extra.map(m => "“" + esc(text.slice(m.s, m.e)) + "”").join(", ")}.</p>` : ""}
    ${!K.claims.length && mine.length ? `<p class="hint">You added claims here; this text has none that can be checked against the images.</p>` : ""}
    ${tab}
    <div class="fb ${it.task === "T3" ? (a.q1 === K.q1 ? "ok" : "no") : (yourCat === keyCat ? "ok" : "no")}"><b>${esc(K.category)}.</b> ${esc(K.why)}</div>
    <p class="hint">Your claims do not need to match ours word for word; what matters is that each checkable statement is marked correctly.</p>`;
}

/* ---- A6 last step (v1.8): after all 60 items, link each ticked cue to the words of the rater's own sentence.
   Answers, sentences and cues are not changed here; this only adds ans[id].link. ---- */
const LCOL = ["#ffe08a", "#a9e2ff", "#c8f2b0", "#ffc4d6", "#e0ccff", "#ffd2a6"];
let LSEL = null;
const linkIds = () => A6_TEXT ? [] : ST.seq.filter(x => x.ph === "answer" && x.id).map(x => x.id).filter(id => { const a = (ST.ans[id] || {}).answer || {}; return a.cuesOpen && !a.inl && a6Real(a).length; });
function linkRec(id) { const r = recOf(id); return r.link || (r.link = {spans: {}}); }
function spansMissing(a, L) { return a6Real(a).filter(k => !(L.spans[k] === "none" || (Array.isArray(L.spans[k]) && L.spans[k].length))); }
function linkMissing(id) { return spansMissing(ST.ans[id].answer, linkRec(id)); }
function linkStart() { const ids = linkIds(); if (!ids.length) { toast("Nothing to link: no cues were ticked."); return; } leave(); ST.screen = "link"; const i = ids.findIndex(id => linkMissing(id).length); ST.lpos = i >= 0 ? i : 0; logEv("link_start"); save(); show(); window.scrollTo(0, 0); }
function sentHtml(txt, spans, keys) {
  const own = new Array(txt.length).fill(-1);
  keys.forEach((k, ci) => { const sp = spans[k]; if (Array.isArray(sp)) sp.forEach(([s, e]) => { for (let i = s; i < e && i < txt.length; i++) if (own[i] < 0) own[i] = ci; }); });
  let out = "", i = 0;
  while (i < txt.length) { let j = i; while (j < txt.length && own[j] === own[i]) j++; const seg = esc(txt.slice(i, j)); out += own[i] < 0 ? seg : `<mark style="background:${LCOL[own[i] % LCOL.length]}">${seg}</mark>`; i = j; }
  return out;
}
function showLink() {
  TIMER.rec = null; LSEL = null;
  const ids = linkIds(); if (!ids.length) { ST.screen = "done"; return show(); }
  ST.lpos = Math.max(0, Math.min(ST.lpos || 0, ids.length - 1));
  const id = ids[ST.lpos], it = ITEM[id];
  APP().innerHTML = `<div class="item"><div class="card viewer" id="viewer"></div><div class="card panel" id="panel"></div></div>`;
  mountViewer($("#viewer"), framesOf(it));
  linkPanel();
}
function linkPanel() {
  const ids = linkIds(), id = ids[ST.lpos], it = ITEM[id], a = ST.ans[id].answer, L = linkRec(id), keys = a6Real(a), p = $("#panel");
  const list = a6List(it), lab = k => (list.find(x => x[0] === k) || [k, k])[1];
  const dir = k => { const vals = (list.find(x => x[0] === k) || [])[2], v = a.cues[k]; const o = vals && vals.find(x => x[0] === v); return o ? o[1] : (k === "other" ? (a.other_text || "") : ""); };
  const rows = keys.map((k, ci) => {
    const sp = L.spans[k];
    const got = Array.isArray(sp) ? sp.map(([s, e], j) => `<span class="lk" style="background:${LCOL[ci % LCOL.length]}">“${esc(a.why.slice(s, e))}” <button type="button" class="x" data-lkdel="${k}|${j}" title="remove">×</button></span>`).join(" ") : "";
    return `<div class="cue on"><div><span class="sw" style="background:${LCOL[ci % LCOL.length]}"></span><b>${esc(lab(k))}</b>${dir(k) ? ` · ${esc(dir(k))}` : ""}${a.decisive === k && keys.length > 1 ? ` <span class="tag ok">mattered most</span>` : ""}</div>
      <div class="opts sub"><button type="button" class="opt" data-lkadd="${k}">Link the selected words</button><button type="button" class="opt ${sp === "none" ? "on" : ""}" data-lknone="${k}">Not in my sentence</button></div>
      ${got ? `<div class="lks">${got}</div>` : ""}</div>`;
  }).join("");
  const miss = linkMissing(id);
  p.innerHTML = `<div class="crumb">Last step · ${ST.lpos + 1} of ${ids.length} · ${esc(id)}</div>
    <p class="q">${esc(it.question)}</p><p class="mine">Your answer: <b>${esc(optLabel(it, a.v))}</b></p>
    <h3>Your sentence</h3><div class="a6sent" id="a6sent">${sentHtml(a.why, L.spans, keys)}</div>
    <p class="hint">Select words in your sentence with the mouse, then press <b>Link the selected words</b> under the cue they go with. You can link several pieces to one cue, and the same words to more than one cue. If a cue you ticked is not in your sentence at all, press <b>Not in my sentence</b>.</p>
    <div class="cues">${rows}</div>
    <div class="nav"><button class="secondary" type="button" data-lknav="prev" ${ST.lpos ? "" : "disabled"}>← Back</button><span class="need">${miss.length ? "To go on: link or mark every cue" : ""}</span><span class="sp"></span>
      <button class="secondary" type="button" data-lknav="out">Leave this step</button><button class="primary" type="button" data-lknav="next" ${miss.length ? "disabled" : ""}>${ST.lpos === ids.length - 1 ? "Finish" : "Next →"}</button></div>`;
}
function offIn(root, node, off) { let n = 0; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let x; while ((x = w.nextNode())) { if (x === node) return n + off; n += x.textContent.length; } return node === root ? (off ? root.textContent.length : 0) : null; }
document.addEventListener("selectionchange", () => {
  if (!ST || D.study !== "a6") return; const root = $("#a6sent"), sel = window.getSelection(); if (!root || !sel || !sel.rangeCount) return;
  const r = sel.getRangeAt(0); if (r.collapsed || !root.contains(r.startContainer) || !root.contains(r.endContainer)) return;
  let s = offIn(root, r.startContainer, r.startOffset), e = offIn(root, r.endContainer, r.endOffset); if (s == null || e == null) return; if (s > e) [s, e] = [e, s];
  const txt = root.textContent; while (s < e && /\s/.test(txt[s])) s++; while (e > s && /\s/.test(txt[e - 1])) e--;
  if (e > s) LSEL = [s, e];
});
function linkClick(t) {
  const ids = linkIds(), id = ids[ST.lpos]; if (!id) return false; const L = linkRec(id), a = ST.ans[id].answer;
  const add = t.closest("[data-lkadd]");
  if (add) { if (!LSEL) { toast("First select some words in your sentence."); return true; } const k = add.dataset.lkadd; if (!Array.isArray(L.spans[k])) L.spans[k] = []; if (!L.spans[k].some(([s, e]) => s === LSEL[0] && e === LSEL[1])) L.spans[k].push([LSEL[0], LSEL[1], a.why.slice(LSEL[0], LSEL[1])]); return linkChanged(id); }
  const no = t.closest("[data-lknone]"); if (no) { const k = no.dataset.lknone; L.spans[k] = L.spans[k] === "none" ? [] : "none"; return linkChanged(id); }
  const dl = t.closest("[data-lkdel]"); if (dl) { const [k, j] = dl.dataset.lkdel.split("|"); if (Array.isArray(L.spans[k])) L.spans[k].splice(+j, 1); return linkChanged(id); }
  const nv = t.closest("[data-lknav]");
  if (nv) {
    const k = nv.dataset.lknav; L.complete = !linkMissing(id).length; push("item", {id, ph: "link", rec: L});
    if (k === "out") { ST.screen = "done"; }
    else if (k === "prev") { ST.lpos = Math.max(0, ST.lpos - 1); }
    else { if (!L.complete) { toast("To go on: link or mark every cue."); return true; } if (ST.lpos >= ids.length - 1) { ST.screen = "done"; if (ids.every(i => !linkMissing(i).length)) { ST.linkDone = new Date().toISOString(); logEv("link_finished"); push("link_final", {link: Object.fromEntries(ids.map(i => [i, ST.ans[i].link]))}); } } else ST.lpos++; }
    save(); show(); window.scrollTo(0, 0); return true;
  }
  return false;
}
function linkChanged(id) { const L = linkRec(id); L.changes = (L.changes || 0) + 1; L.lastChange = new Date().toISOString(); L.complete = !linkMissing(id).length; LSEL = null; const sel = window.getSelection(); if (sel) sel.removeAllRanges(); save(); linkPanel(); return true; }

/* ---------------- panel events ---------------- */
document.addEventListener("click", e => {
  if (!ST) return;
  const t = e.target;
  const go = t.closest("[data-go]");
  if (go) { if (go.dataset.go === "practice") { ST.screen = "practice"; ST.ppos = 0; } else { ST.screen = "main"; } logEv("start_" + ST.screen); save(); return show(); }
  if (t.closest("[data-link]") || (ST.screen === "link" && linkClick(t))) { if (t.closest("[data-link]")) linkStart(); return; }
  const nv = t.closest("[data-nav]"); if (nv) return nv.dataset.nav === "next" ? next() : prev();
  if (t.closest("[data-explfull]")) { EXPL_FULL = !EXPL_FULL; try { localStorage.setItem("ccann:explfull", EXPL_FULL ? "1" : "0"); } catch (e) {} logEv("expl_full", {on: EXPL_FULL}); return renderPanel(); }
  const s = STEP(); if (!s || !s.id) return; const it = ITEM[s.id];
  if (D.study === "a6" && a6Click(t, s, it)) return;
  if (D.study === "a7" && a7Click(t, s, it)) return;
  const an = t.closest("[data-ans]"); if (an) return setAnswer(s, it, an.dataset.ans);
  const cf = t.closest("[data-conf]"); if (cf) { if (lockedAnswer(s)) return; phRec(s.id, "answer").conf = cf.dataset.conf; return changed(s); }
  const ok = t.closest("[data-ok]"); if (ok) { phRec(s.id, "check").ok = ok.dataset.ok; changed(s); if (ok.dataset.ok === "no") { const ta = $("[data-f='check.reason']"); if (ta) ta.focus(); } return; }
  const gi = t.closest("[data-goimg]"); if (gi) { stopPlay(); V.i = +gi.dataset.goimg; V.mode = "single"; drawViewer(); return; }
  const tf = t.closest("[data-tf]"); if (tf) { const [i, v] = tf.dataset.tf.split("|"); const a = phRec(s.id, "answer"); a.claims[+i].v = v; const nx = a.claims.findIndex(c => !c.v); a.focus = nx >= 0 ? nx : +i; return changed(s); }
  const dl = t.closest("[data-del]"); if (dl) { const a = phRec(s.id, "answer"); a.claims.splice(+dl.dataset.del, 1); a.focus = null; return changed(s); }
  const nb = t.closest("[data-num]"); if (nb) { const a = phRec(s.id, "answer"), n = +nb.dataset.num; let v = numsOf(a.concl_nums); v = v.includes(n) ? v.filter(x => x !== n) : [...v, n].sort((p, q) => p - q); a.concl_nums = v.join(", "); a.concl = v.length ? "nums" : (a.concl === "nums" ? null : a.concl); return changed(s); }
  const st = t.closest("[data-set]"); if (st) { const [f, v] = st.dataset.set.split("|"); const a = phRec(s.id, "answer"); a[f] = v; if (f === "concl" && v === "none") a.concl_nums = ""; return changed(s); }
  const fc = t.closest("[data-focus]"); if (fc && !t.closest("button")) { phRec(s.id, "answer").focus = +fc.dataset.focus; return renderPanel(); }
  const mk = t.closest("mark[data-claim]"); if (mk) { phRec(s.id, "answer").focus = +mk.dataset.claim; return renderPanel(); }
});
document.addEventListener("change", e => {
  if (!ST || !STEP() || !STEP().id) return; const s = STEP(), t = e.target;
  if (t.matches("[data-silent]")) { const a = phRec(s.id, "answer"); a.silent = t.checked; return changed(s); }
  if (t.matches("[data-override]")) { const a = phRec(s.id, "answer"); a.override = t.value || null; if (a.override === a2Category(a, ITEM[s.id])) a.override = null; return changed(s); }
});
let typingT = null;
document.addEventListener("input", e => {
  if (!ST || !STEP() || !STEP().id) return; const t = e.target, f = t.dataset && t.dataset.f; if (!f) return;
  const s = STEP(), [ph, k] = f.split("."), r = phRec(s.id, ph); r[k] = t.value;
  if (k === "concl_nums") r.concl = t.value.trim() ? "nums" : (r.concl === "nums" ? null : r.concl);
  r.complete = missing(s).length === 0; clearTimeout(typingT); typingT = setTimeout(() => { save(); updateNav(s); }, 300);
});
function updateNav(s) { const btn = $("#panel [data-nav=next]"), need = $("#panel .need"), miss = missing(s), locked = lockedAnswer(s); if (btn) btn.disabled = !!miss.length && !locked; if (need) need.textContent = miss.length && !locked ? "To go on: " + miss[0] : ""; header(); }

// a clicked button keeps no focus, so Enter / Space never trigger it a second time
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("button"); if (b) setTimeout(() => { if (document.activeElement === b) b.blur(); }, 0); });

/* ---------------- navigation ---------------- */
function leave() {
  LSEL = null; const s = STEP(); tick(); TIMER.rec = null; stopPlay(); hideAdd();
  if (s && s.id) { const r = phRec(s.id, s.ph); r.complete = missing(s).length === 0; r.left = new Date().toISOString(); push("item", {id: s.id, ph: s.ph, rec: r}); }
}
function next() {
  const s = STEP();
  if (s && s.id && missing(s).length && !lockedAnswer(s)) { toast("To go on: " + missing(s)[0]); return; }
  const S = SEQ(), np = POS() + 1;
  if (!inPractice() && S[np] && S[np].ph === "checkintro") {
    const open = S.filter(x => x.b === S[np].b && x.ph === "answer" && missing(x).length);
    if (open.length) { toast(`${open.length} item(s) of this block are not finished yet. Open Items at the top.`, 4000); return; }
  }
  leave();
  if (inPractice()) { ST.ppos = np; if (np >= S.length) { ST.screen = "main"; logEv("practice_done"); toMainStart(); toast("Practice finished. These are the real cases now.", 4000); } }
  else { ST.pos = np; ST.maxPos = Math.max(ST.maxPos, np); if (np >= S.length) ST.screen = "done"; }
  if (!inPractice() && ST.screen === "main" && ST.pos > 0 && ST.pos % 40 === 0 && S[ST.pos] && S[ST.pos].id) toast("Tip: press Download backup at the top now and then.", 3500);
  save(); show(); window.scrollTo(0, 0);
}
// first real step that still needs work (a block start screen counts as the way in); used after the practice
function toMainStart() {
  const S = ST.seq; let i = S.findIndex(x => x.id && missing(x).length && !lockedAnswer(x));
  if (i < 0) { ST.pos = Math.min(ST.pos, S.length); return; }
  if (i > 0 && S[i - 1] && !S[i - 1].id) i--;
  ST.pos = i; ST.maxPos = Math.max(ST.maxPos, i);
}
function prev() { if (POS() === 0) return; leave(); if (inPractice()) ST.ppos--; else ST.pos--; save(); show(); }

/* ---------------- keyboard ---------------- */
let numBuf = "", numT = null;
document.addEventListener("keydown", e => {
  if (!ST || e.ctrlKey || e.metaKey || e.altKey) return;
  const tg = e.target, typing = tg && (tg.tagName === "TEXTAREA" || (tg.tagName === "INPUT" && tg.type === "text") || tg.tagName === "SELECT");
  if (typing) { if (e.key === "Escape") tg.blur(); return; }
  const s = STEP(); if (ST.screen === "intro" || ST.screen === "done" || ST.screen === "link" || !s) return;
  const it = s.id ? ITEM[s.id] : null, k = e.key;
  if (k === "Enter") { e.preventDefault(); return next(); }
  if (!it) return;
  if (k === "ArrowRight") { e.preventDefault(); return vact("next"); }
  if (k === "ArrowLeft") { e.preventDefault(); return vact("prev"); }
  if (k === " ") { e.preventDefault(); return V.frames.length > 2 ? vact("play") : null; }
  if (k === "z" || k === "Z") return vact("zoom");
  if (k === "m" || k === "M") return V.frames.some(f => f.mask) ? vact("mask") : null;
  if (D.study === "a2") {
    if (s.ph === "feedback") return;
    if (k === "a" || k === "A") return addClaim();
    const a = phRec(s.id, "answer"), map = {t: "t", f: "f", u: "u", "?": "u"};
    if (map[k.toLowerCase()] && a.claims && a.claims.length) { const i = a.focus != null && a.claims[a.focus] ? a.focus : a.claims.findIndex(c => !c.v); if (i >= 0) { a.claims[i].v = map[k.toLowerCase()]; const nx = a.claims.findIndex(c => !c.v); a.focus = nx >= 0 ? nx : i; changed(s); } }
    return;
  }
  if (D.study === "a6" && s.ph === "feedback") return;
  if (D.study === "a7") return;   // A7: no answer shortcuts (several questions per item)
  if (s.ph === "check") { const m = {y: "yes", n: "no", c: "unsure"}[k.toLowerCase()]; if (m) { phRec(s.id, "check").ok = m; changed(s); if (m === "no") { const ta = $("[data-f='check.reason']"); if (ta) setTimeout(() => ta.focus(), 0); } } return; }
  if (/^a[56]/.test(D.study) && s.ph === "answer" && {s: 1, f: 1, g: 1}[k.toLowerCase()] && !lockedAnswer(s)) { phRec(s.id, "answer").conf = {s: "sure", f: "fair", g: "guess"}[k.toLowerCase()]; return changed(s); }
  if (/^[0-9]$/.test(k)) {
    if (it.kind === "pick1" || it.kind === "pick2") {
      numBuf += k; clearTimeout(numT); const ty = $("#typed"); if (ty) ty.textContent = "Typed: " + numBuf;
      const longer = it.options.some(n => String(n).startsWith(numBuf) && String(n) !== numBuf);
      const commit = () => { if (it.options.includes(+numBuf)) setAnswer(s, it, numBuf); else toast(`${numBuf} is not one of the numbers.`); numBuf = ""; };
      if (!longer) commit(); else numT = setTimeout(commit, 900);
    } else { const opts = (it.options || []).concat(D.study === "a2c" ? [["unsure", "Can't tell"]] : []); const o = opts[+k - 1]; if (o && !lockedAnswer(s)) setAnswer(s, it, o[0]); }
  }
});

/* ---------------- landing and boot ---------------- */
function landing(msg) {
  $("#top").hidden = true;
  const st = CFG.studies || [];
  APP().innerHTML = `<div class="page"><div class="card"><h2>ChronoCell annotation</h2>${msg ? `<p class="need">${esc(msg)}</p>` : ""}
    <p>Open the link you were given (it names your study and rater ID), or choose here.</p></div>
    <div class="studies">${st.map(s => `<div class="card"><h2>${esc(s.title)}</h2><p class="hint">${esc(s.desc)}</p>
      <label class="hint">Rater ID <input type="text" data-rid="${esc(s.id)}" value="${esc((s.raters || ["R1"])[0])}"></label>
      <p><button class="primary" type="button" data-open="${esc(s.id)}">Open</button></p>
      <p class="hint">Links to send: ${(s.raters || []).map(r => `<a href="?study=${encodeURIComponent(s.id)}&rater=${encodeURIComponent(r)}">${esc(r)}</a>`).join(" · ")}</p></div>`).join("")}</div></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-open]"); if (!b) return;
  const id = b.dataset.open, r = ($(`[data-rid="${id}"]`).value || "").trim().replace(/[^\w-]/g, "");
  if (!r) return toast("Enter a rater ID.");
  location.search = `?study=${encodeURIComponent(id)}&rater=${encodeURIComponent(r)}`;
});
function boot() {
  const study = (P.get("study") || "").toLowerCase(), rater = (P.get("rater") || "").replace(/[^\w-]/g, "");
  if (!study || !rater) return landing();
  if (!/^[a-z0-9]+$/.test(study)) return landing("Unknown study in the link.");
  const sc = document.createElement("script"); sc.src = `data/${study}.js?v=${APP_VERSION}`;
  sc.onerror = () => landing("Could not load the data for this study. Check the link.");
  sc.onload = () => {
    D = (window.STUDY_DATA || {})[study]; if (!D) return landing("Could not load the data for this study.");
    ITEM = {}; D.items.concat(D.practice || []).forEach(it => { if (it.id) ITEM[it.id] = it; });
    KEY = `ccann:v1:${study}:${rater}`;
    try { ST = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { ST = null; }
    if (!ST) { ST = {app: APP_VERSION, study, rater, created: new Date().toISOString(), screen: "intro", seq: buildSeq(rater), pos: 0, maxPos: 0, ans: {}, pseq: buildPractice(), ppos: 0, pans: {}, events: []}; logEv("created", {ua: navigator.userAgent}); }
    if ((ST.pseq || []).some(x => x.ph === "quiz")) { ST.pseq = buildPractice(); ST.ppos = 0; ST.pans = {}; if (ST.screen === "practice") ST.screen = "intro"; logEv("practice_upgraded"); }   // saved before v1.1
    if (D.study === "a2" && !ST.formV85) {   // l85 form change: keep every answer; re-ask "follows" only where the old question meant something else
      const redo = [];
      for (const A of [ST.ans || {}, ST.pans || {}]) for (const id in A) {
        const it = ITEM[id], a = A[id] && A[id].answer; if (!it || it.task !== "T6" || !a || a.silent || !a.q2) continue;
        if (a.concl && a.concl === it.final && a.q2 !== "none") continue;          // the text concluded what the model answered: same question
        a.q2_v1 = a.q2; a.concl_v1 = a.concl; delete a.q2; a.complete = false; if (A === ST.ans) redo.push(id);
      }
      ST.formV85 = new Date().toISOString(); logEv("form_l85", {redo});
      if (redo.length) setTimeout(() => modal(`<h2>One question changed</h2><p>Each arrow-of-time case now shows the model's final answer, and asks whether that answer follows from the deciding claims. Your claims and true/false marks are all kept.</p><p>For <b>${redo.length}</b> case(s) you already did, please answer only that one question again. They are marked as not finished in <b>Items</b> (top bar): ${redo.map(esc).join(", ")}.</p><p>You continue from where you were.</p>`), 300);
    }
    {   // the study data has items this saved session does not know (e.g. a bigger preview): rebuild the order, keep every answer
      const have = new Set((ST.seq || []).filter(x => x.id).map(x => x.id)), now = D.items.map(i => i.id);
      if (now.length !== have.size || now.some(i => !have.has(i))) { ST.seq = buildSeq(rater); ST.pos = 0; ST.maxPos = 0; if (ST.screen === "done") ST.screen = "main"; if (ST.screen === "main") toMainStart(); logEv("items_changed"); }
    }
    document.title = D.title + " · " + rater; save(); show(); flush();
  };
  document.head.appendChild(sc);
}
window.addEventListener("beforeunload", () => { if (ST) { tick(); try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) {} } });
boot();
