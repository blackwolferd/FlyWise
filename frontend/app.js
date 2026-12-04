/* FlyWise web app (talks to the FastAPI backend in /backend) */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pad = n => String(n).padStart(2, "0");
const inr = n => "₹" + Math.round(n).toLocaleString("en-IN");
const dur = m => Math.floor(m / 60) + "h " + pad(Math.round(m % 60)) + "m";
const RAD = Math.PI / 180;
async function api(path, opts) {
  const r = await fetch(path, opts);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
function distKm(a, b) { const dLa = (b.lat - a.lat) * RAD, dLo = (b.lon - a.lon) * RAD; const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLo / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(h)); }
function gc(a, b, t) { const p1 = [Math.cos(a.lat*RAD)*Math.cos(a.lon*RAD), Math.cos(a.lat*RAD)*Math.sin(a.lon*RAD), Math.sin(a.lat*RAD)], p2 = [Math.cos(b.lat*RAD)*Math.cos(b.lon*RAD), Math.cos(b.lat*RAD)*Math.sin(b.lon*RAD), Math.sin(b.lat*RAD)]; const d = Math.acos(Math.min(1, Math.max(-1, p1[0]*p2[0]+p1[1]*p2[1]+p1[2]*p2[2]))); if (d < 1e-9) return {lat:a.lat, lon:a.lon}; const A = Math.sin((1-t)*d)/Math.sin(d), B = Math.sin(t*d)/Math.sin(d); const x = A*p1[0]+B*p2[0], y = A*p1[1]+B*p2[1], z = A*p1[2]+B*p2[2]; return {lat: Math.atan2(z, Math.hypot(x, y))/RAD, lon: Math.atan2(y, x)/RAD}; }
function bearing(a, b) { const y = Math.sin((b.lon-a.lon)*RAD)*Math.cos(b.lat*RAD), x = Math.cos(a.lat*RAD)*Math.sin(b.lat*RAD) - Math.sin(a.lat*RAD)*Math.cos(b.lat*RAD)*Math.cos((b.lon-a.lon)*RAD); return (Math.atan2(y, x)/RAD + 360) % 360; }
const wrapLon = x => ((x + 540) % 360 + 360) % 360 - 180;
const alLogo = (al, size) => `<span class="alogo" style="background:${esc(al.col || "#5F6368")}${size ? `;width:${size}px;height:${size}px` : ""}">${esc(al.code)}</span>`;

let AIRPORTS = [], AP = {}, AIRLINES = {};

/* =================== tabs + back button (hash history) =================== */
function showTabRaw(t) {
  $$("[data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === t));
  ["search", "map", "airports"].forEach(k => $("#v-" + k).hidden = k !== t);
  try { localStorage.setItem("fw-tab", t) } catch (e) {}
  window.scrollTo({top: 0});
  if (t === "map") setTimeout(() => { if (lmap) { lmap.invalidateSize(); if (!lmap._fwFit) { lmap._fwFit = true; lmap.fitBounds(VIEWS.india, {animate:false}); setChip("india"); LIVE.next = 0 } } }, 40);
}
function showTab(t) { if (location.hash.slice(1) !== t) location.hash = t; else showTabRaw(t) }
addEventListener("hashchange", () => {
  const h = location.hash.slice(1), t = h.split("-")[0];
  if (!h.endsWith("-flight") && !$("#fsheet").hidden) closeDetails();
  if (!h.endsWith("-filters")) closeFilters(false);
  if (["search", "map", "airports"].includes(t)) showTabRaw(t);
});
$$("[data-tab]").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));

/* =================== SEARCH + FILTERS =================== */
const S = {data: null, flights: [], sel: null, bounds: null};
const F = {sort: "best", pmin: 0, pmax: Infinity, stops: "any", times: new Set(), maxdur: Infinity, maxrisk: 100, airlines: new Set()};

function fillSearchForm() {
  const grp = (lab, f) => `<optgroup label="${lab}">` + AIRPORTS.filter(f).map(a => `<option value="${a.iata}">${a.iata} · ${esc(a.city)}</option>`).join("") + "</optgroup>";
  const html = grp("India", a => a.country === "India") + grp("International", a => a.country !== "India");
  $("#from").innerHTML = html; $("#to").innerHTML = html; $("#from").value = "HYD"; $("#to").value = "DEL";
  $("#pax").innerHTML = Array.from({length: 9}, (_, i) => `<option value="${i + 1}">${i + 1} ${i ? "travellers" : "traveller"}</option>`).join("");
  const d = new Date(); d.setDate(d.getDate() + 1);
  $("#date").value = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

async function search() {
  const from = $("#from").value, to = $("#to").value, date = $("#date").value, cabin = $("#cabin").value, pax = $("#pax").value;
  if (from === to) { $("#results").innerHTML = `<div class="empty"><b>Choose two different airports</b>From and To are the same.</div>`; $("#detail").innerHTML = ""; return }
  $("#results").innerHTML = `<div class="empty">Searching flights and running the delay model…</div>`;
  try {
    const d = await api(`/api/flights/search?from=${from}&to=${to}&date=${date}&cabin=${cabin}&pax=${pax}`);
    const sameRoute = S.data && S.data.flights.length && S.data.flights[0].from === from && S.data.flights[0].to === to && S.data.date === date;
    S.data = d; S.flights = d.flights || [];
    if (!S.flights.length) { $("#results").innerHTML = `<div class="empty"><b>No flights</b>${esc(d.error || "No flights found.")}</div>`; $("#detail").innerHTML = ""; return }
    setupFilterBounds(!sameRoute);
    S.sel = null; applyFilters();
  } catch (e) {
    $("#results").innerHTML = `<div class="empty"><b>The server didn't respond</b>Check that the FlyWise window (run.py) is still running, then search again.</div>`;
  }
}

function setupFilterBounds(resetRouteFilters) {
  const pr = S.flights.map(f => f.price), lo = Math.floor(Math.min(...pr) / 50) * 50, hi = Math.ceil(Math.max(...pr) / 50) * 50;
  const md = Math.max(...S.flights.map(f => f.mins)), mn = Math.min(...S.flights.map(f => f.mins));
  const priceScaleChanged = !S.bounds || S.bounds.lo !== lo || S.bounds.hi !== hi;
  S.bounds = {lo, hi, md, mn};
  for (const id of ["pmin", "pmax"]) { const el = $("#" + id); el.min = lo; el.max = hi; el.step = 50 }
  if (resetRouteFilters || priceScaleChanged) { F.pmin = lo; F.pmax = hi }
  F.pmin = Math.max(lo, Math.min(F.pmin, hi)); F.pmax = Math.min(hi, Math.max(F.pmax, lo));
  $("#maxdur").min = mn; $("#maxdur").max = md; $("#maxdur").step = 5;
  if (resetRouteFilters || F.maxdur === Infinity || F.maxdur > md || F.maxdur < mn) F.maxdur = md;
  const codes = [...new Set(S.flights.map(f => f.airline.code))];
  if (resetRouteFilters || !codes.some(c => F.airlines.has(c))) F.airlines = new Set(codes);
  else codes.forEach(c => { if (![...F.airlines].length) F.airlines.add(c) });
  syncFilterUI();
}

function syncFilterUI() {
  const b = S.bounds; if (!b) return;
  $("#sort").value = F.sort; $("#prisec").hidden = F.sort !== "best";
  $("#pmin").value = F.pmin; $("#pmax").value = F.pmax; $("#pminn").value = F.pmin; $("#pmaxn").value = F.pmax;
  const span = Math.max(1, b.hi - b.lo);
  $("#prifill").style.left = ((F.pmin - b.lo) / span * 100) + "%"; $("#prifill").style.right = (100 - (F.pmax - b.lo) / span * 100) + "%";
  $("#pricelab").textContent = `${inr(F.pmin)} – ${inr(F.pmax)}`;
  $$("#stops button").forEach(x => x.setAttribute("aria-pressed", x.dataset.v === F.stops));
  $$("#dtime button").forEach(x => x.setAttribute("aria-pressed", F.times.has(+x.dataset.v)));
  $("#maxdur").value = F.maxdur; $("#durlab").textContent = "up to " + dur(F.maxdur);
  $("#maxrisk").value = F.maxrisk; $("#risklab").textContent = F.maxrisk >= 100 ? "any" : "up to " + F.maxrisk + "%";
  const byAl = {};
  S.flights.forEach(f => { const k = f.airline.code; (byAl[k] = byAl[k] || {al: f.airline, n: 0, min: Infinity}); byAl[k].n++; byAl[k].min = Math.min(byAl[k].min, f.price) });
  $("#allist").innerHTML = Object.values(byAl).sort((a, b) => a.min - b.min).map(x => `<label class="alrow"><input type="checkbox" data-al="${x.al.code}" ${F.airlines.has(x.al.code) ? "checked" : ""}><span class="mini" style="background:${esc(x.al.col)}">${esc(x.al.code)}</span><span>${esc(x.al.name)} <small>(${x.n})</small></span><small>${inr(x.min)}</small></label>`).join("");
}

function activeFilterCount() {
  const b = S.bounds; if (!b) return 0; let n = 0;
  if (F.pmin > b.lo || F.pmax < b.hi) n++;
  if (F.stops !== "any") n++;
  if (F.times.size) n++;
  if (F.maxdur < b.md) n++;
  if (F.maxrisk < 100) n++;
  const codes = new Set(S.flights.map(f => f.airline.code)); if ([...codes].some(c => !F.airlines.has(c))) n++;
  return n;
}

function score(list) {
  const w = {price: +$("#w-price").value, dur: +$("#w-dur").value, risk: +$("#w-risk").value, stops: +$("#w-stops").value};
  const tot = w.price + w.dur + w.risk + w.stops || 1;
  const rg = k => [Math.min(...S.flights.map(k)), Math.max(...S.flights.map(k))], nz = (v, [a, b]) => b > a ? (v - a) / (b - a) : 0;
  const P = rg(f => f.price), D = rg(f => f.mins);
  list.forEach(f => { f.score = Math.round(100 * (1 - (w.price * nz(f.price, P) + w.dur * nz(f.mins, D) + w.risk * Math.min(1, f.prediction.p / .7) + w.stops * f.stops) / tot)) });
}

function applyFilters() {
  if (!S.data) return;
  score(S.flights);
  let list = S.flights.filter(f =>
    f.price >= F.pmin && f.price <= F.pmax &&
    (F.stops === "any" || String(f.stops) === F.stops) &&
    (!F.times.size || F.times.has(Math.floor((f.dep % 1440) / 360))) &&
    f.mins <= F.maxdur &&
    f.prediction.p * 100 <= F.maxrisk &&
    F.airlines.has(f.airline.code));
  const cmp = {best: (a, b) => b.score - a.score || a.price - b.price, cheap: (a, b) => a.price - b.price || b.score - a.score,
    fast: (a, b) => a.mins - b.mins || a.price - b.price, early: (a, b) => a.dep - b.dep, late: (a, b) => b.dep - a.dep,
    risk: (a, b) => a.prediction.p - b.prediction.p || a.price - b.price}[F.sort];
  list.sort(cmp);
  const d = S.data, f0 = S.flights[0];
  $("#restitle").textContent = `${AP[f0.from].city} → ${AP[f0.to].city}`;
  $("#rescount").textContent = `${list.length} of ${S.flights.length} flights · ${new Date(d.date + "T00:00").toLocaleDateString("en-IN", {weekday: "short", day: "numeric", month: "short"})} · ${d.cabin_label} · ${d.pax} ${d.pax > 1 ? "travellers" : "traveller"}`;
  const n = activeFilterCount(); $("#fcount").hidden = !n; $("#fcount").textContent = n;
  $("#fdone").textContent = `Show ${list.length} flight${list.length === 1 ? "" : "s"}`;
  if (!list.length) {
    $("#results").innerHTML = `<div class="empty"><b>No flights match these filters</b>Try a wider price range or fewer filters.<div style="margin-top:12px"><button class="btn tonal" id="emptyreset" type="button">Reset filters</button></div></div>`;
    $("#emptyreset").onclick = resetFilters; $("#detail").innerHTML = ""; return;
  }
  if (!list.some(f => f.id === S.sel)) S.sel = list[0].id;
  const best = F.sort === "best" ? list[0].id : null;
  $("#results").innerHTML = list.map(f => { const pr = f.prediction; return `
    <button class="fl" aria-pressed="${f.id === S.sel}" data-id="${f.id}">
      ${alLogo(f.airline)}
      <div style="min-width:0"><div class="times">${f.dep_label} – ${f.arr_label}${f.days ? `<sup>+${f.days}</sup>` : ""}</div>
        <div class="sub">${esc(f.airline.name)} · ${f.no} · ${dur(f.mins)} · ${f.stops ? "1 stop (" + f.via + ")" : "Non-stop"}</div></div>
      <div class="right"><span class="price">${inr(f.price)}</span>${d.pax > 1 ? `<span class="tot">${inr(f.total)} total</span>` : ""}
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${f.id === best ? '<span class="badge best">Best match</span>' : `<span class="badge plain">${f.score} match</span>`}<span class="badge ${pr.band}">${Math.round(pr.p * 100)}% delay</span></div></div>
    </button>`}).join("");
  renderDetail();
}

function ring(p, band) { const r = 30, c = 2 * Math.PI * r, col = `var(--${band === "low" ? "ok" : band === "med" ? "warn" : "bad"})`;
  return `<svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="${r}" fill="none" stroke="var(--s-highest)" stroke-width="8"/><circle cx="38" cy="38" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c * p} ${c}" transform="rotate(-90 38 38)"/><text x="38" y="44" text-anchor="middle" font-size="17" font-weight="600" fill="var(--on)">${Math.round(p * 100)}%</text></svg>` }

function renderDetail() {
  const f = S.flights.find(x => x.id === S.sel); if (!f) { $("#detail").innerHTML = ""; return }
  const pr = f.prediction, o = AP[f.from], d = AP[f.to], mx = Math.max(...pr.factors.map(x => Math.abs(x.value)), .5), D = S.data;
  const cabMult = f.price / f.base_price;
  $("#detail").innerHTML = `
   <div class="dhead"><div style="display:flex;gap:12px;align-items:center">${alLogo(f.airline)}<div><h3>${f.no}</h3><div class="muted" style="font-size:13px">${esc(f.airline.name)} · ${f.ac}</div></div></div>
     <div style="text-align:right"><div class="price" style="font-size:20px">${inr(f.price)}</div><div class="muted" style="font-size:13px">per traveller · match <b style="color:var(--on)">${f.score}</b>/100</div></div></div>
   <div class="route"><div class="ap"><b>${f.from}</b><span>${f.dep_label} · ${esc(o.city)}</span></div><div class="line"><i><svg viewBox="0 0 24 24"><use href="#i-plane"/></svg></i></div><div class="ap"><b>${f.to}</b><span>${f.arr_label}${f.days ? " (+" + f.days + ")" : ""} · ${esc(d.city)}</span></div></div>
   <div class="facts"><div class="fact"><span>Duration</span><b>${dur(f.mins)}</b></div><div class="fact"><span>Stops</span><b>${f.stops ? "1 · " + f.via : "Non-stop"}</b></div><div class="fact"><span>Distance</span><b>${f.km.toLocaleString("en-IN")} km</b></div></div>
   <div class="pbreak"><div><span>Economy base fare</span><span>${inr(f.base_price)}</span></div>
     <div><span>${esc(D.cabin_label)} cabin (× ${cabMult.toFixed(2)})</span><span>${inr(f.price)}</span></div>
     <div><span>Travellers</span><span>× ${D.pax}</span></div>
     <div class="t"><span>Total</span><span>${inr(f.total)}</span></div></div>
   <div class="risk">${ring(pr.p, pr.band)}<div><div class="label">Predicted delay risk (ML model)</div><div class="big">${pr.label} risk</div><div class="muted" style="font-size:13px">If delayed, about ${pr.mins[0]}–${pr.mins[1]} min</div></div></div>
   <div class="label" style="margin-top:6px">Why: what pushed the risk up or down</div>
   ${pr.factors.map(x => `<div class="xrow"><span>${esc(x.label)}</span><span class="bar"><i class="${x.value >= 0 ? "up" : "dn"}" style="width:${Math.abs(x.value) / mx * 50}%"></i></span><span class="v" style="color:var(--${x.value >= 0 ? "bad" : "ok"})">${x.value >= 0 ? "+" : ""}${x.value.toFixed(2)}</span></div>`).join("")}
   <p class="note">Red raises the risk, green lowers it (log-odds contributions from the Logistic Regression model, the same idea as SHAP values). Weather: ${esc(pr.weather_source)}.</p>
   <div class="actions"><button class="btn filled" id="trackbtn"><svg width="18" height="18" style="fill:currentColor"><use href="#i-globe"/></svg>Track on map</button><button class="btn outlined" id="apbtn">Delays at ${f.from}</button></div>`;
  $("#trackbtn").onclick = () => { showTab("map"); trackFlight(f) };
  $("#apbtn").onclick = () => { showTab("airports"); openAirport(f.from) };
}

function resetFilters() {
  const b = S.bounds; if (!b) return;
  Object.assign(F, {pmin: b.lo, pmax: b.hi, stops: "any", maxdur: b.md, maxrisk: 100});
  F.times = new Set(); F.airlines = new Set(S.flights.map(f => f.airline.code));
  syncFilterUI(); applyFilters();
}
function openFilters() { $("#fpanel").classList.add("open"); $("#scrim").hidden = false; if (!location.hash.endsWith("-filters")) location.hash = "search-filters" }
function closeFilters(pop = true) { if (!$("#fpanel").classList.contains("open")) return; $("#fpanel").classList.remove("open"); $("#scrim").hidden = true; if (pop && location.hash.endsWith("-filters")) history.back() }

function wireFilters() {
  $("#sort").onchange = e => { F.sort = e.target.value; $("#prisec").hidden = F.sort !== "best"; applyFilters() };
  $("#prisec").addEventListener("input", e => { if (e.target.type === "range") { e.target.nextElementSibling.textContent = e.target.value; applyFilters() } });
  const setPrice = (which, v) => {
    const b = S.bounds; v = Math.round(+v / 50) * 50; if (!isFinite(v)) return;
    if (which === "min") F.pmin = Math.max(b.lo, Math.min(v, F.pmax)); else F.pmax = Math.min(b.hi, Math.max(v, F.pmin));
    syncPriceOnly(); applyFilters();
  };
  const syncPriceOnly = () => { const b = S.bounds, span = Math.max(1, b.hi - b.lo);
    $("#pmin").value = F.pmin; $("#pmax").value = F.pmax; $("#pminn").value = F.pmin; $("#pmaxn").value = F.pmax;
    $("#prifill").style.left = ((F.pmin - b.lo) / span * 100) + "%"; $("#prifill").style.right = (100 - (F.pmax - b.lo) / span * 100) + "%";
    $("#pricelab").textContent = `${inr(F.pmin)} – ${inr(F.pmax)}` };
  $("#pmin").oninput = e => setPrice("min", e.target.value);
  $("#pmax").oninput = e => setPrice("max", e.target.value);
  $("#pminn").onchange = e => setPrice("min", e.target.value);
  $("#pmaxn").onchange = e => setPrice("max", e.target.value);
  $("#stops").onclick = e => { const b = e.target.closest("button"); if (!b) return; F.stops = b.dataset.v; syncFilterUI(); applyFilters() };
  $("#dtime").onclick = e => { const b = e.target.closest("button"); if (!b) return; const v = +b.dataset.v; F.times.has(v) ? F.times.delete(v) : F.times.add(v); syncFilterUI(); applyFilters() };
  $("#maxdur").oninput = e => { F.maxdur = +e.target.value; $("#durlab").textContent = "up to " + dur(F.maxdur); applyFilters() };
  $("#maxrisk").oninput = e => { F.maxrisk = +e.target.value; $("#risklab").textContent = F.maxrisk >= 100 ? "any" : "up to " + F.maxrisk + "%"; applyFilters() };
  $("#allist").onchange = e => { const c = e.target.dataset.al; if (!c) return; e.target.checked ? F.airlines.add(c) : F.airlines.delete(c); applyFilters() };
  $("#alall").onclick = () => { F.airlines = new Set(S.flights.map(f => f.airline.code)); syncFilterUI(); applyFilters() };
  $("#alnone").onclick = () => { F.airlines = new Set(); syncFilterUI(); applyFilters() };
  $("#freset").onclick = resetFilters;
  $("#fopen").onclick = openFilters; $("#fclose").onclick = () => closeFilters(); $("#fdone").onclick = () => closeFilters(); $("#scrim").onclick = () => closeFilters();
  $("#sform").addEventListener("submit", e => { e.preventDefault(); search() });
  $("#swap").onclick = () => { const a = $("#from").value; $("#from").value = $("#to").value; $("#to").value = a; search() };
  ["cabin", "pax"].forEach(id => $("#" + id).onchange = search);
  $("#results").addEventListener("click", e => { const b = e.target.closest(".fl"); if (b) { S.sel = b.dataset.id; $$("#results .fl").forEach(x => x.setAttribute("aria-pressed", x.dataset.id === S.sel)); renderDetail(); if (innerWidth <= 980) $("#detail").scrollIntoView({behavior: "smooth", block: "start"}) } });
}

async function loadModelCard() {
  try {
    const m = await api("/api/model");
    $("#modelcard").innerHTML = `<h3>How the delay model works</h3>
      <div class="muted" style="font-size:14px">${esc(m.data_note)} Test set: ${m.n_test.toLocaleString("en-IN")} flights. Used in the app: ${esc(m.used_in_app)}.</div>
      <div class="mscroll"><table class="mtable"><tr><th>Model</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1</th><th>ROC-AUC</th><th>Train time</th></tr>
      ${m.metrics.map(r => `<tr class="${r.model === "Logistic Regression" ? "use" : ""}"><td>${esc(r.model)}</td><td>${r.accuracy}</td><td>${r.precision}</td><td>${r.recall}</td><td>${r.f1}</td><td>${r.roc_auc}</td><td>${r.train_seconds}s</td></tr>`).join("")}</table></div>
      <div class="label" style="margin-top:14px">Most important factors (Random Forest)</div>
      <div class="chips" style="margin-top:8px">${m.importance.slice(0, 6).map(([k, v]) => `<span class="chip">${esc(k.replace("_", " "))} · ${(v * 100).toFixed(0)}%</span>`).join("")}</div>`;
  } catch (e) { $("#modelcard").hidden = true }
}

/* =================== AIRPORTS =================== */
let STATUS = {}, selAp = null, reg = "all";
async function loadAirportStatus() {
  try { const st = await api("/api/airports/status"); STATUS = Object.fromEntries(st.map(s => [s.iata, s])); renderApList() } catch (e) {}
}
function renderApList() {
  const q = $("#apq").value.trim().toLowerCase();
  let list = AIRPORTS.filter(a => (reg === "all" || reg === "delayed" || (reg === "in") === (a.country === "India")) &&
    (!q || [a.iata, a.icao, a.city, a.name, a.country].some(s => s.toLowerCase().includes(q))));
  if (reg === "delayed") list = list.filter(a => STATUS[a.iata] && STATUS[a.iata].level !== "low").sort((a, b) => STATUS[b.iata].delay_minutes - STATUS[a.iata].delay_minutes);
  $("#apgrid").innerHTML = list.length ? list.map(a => { const s = STATUS[a.iata];
    return `<button class="apc" data-ap="${a.iata}" aria-pressed="${a.iata === selAp}"><span class="code">${a.iata}</span>
      <span style="min-width:0"><span class="nm" style="display:block">${esc(a.city)} · ${esc(a.name)}</span><span class="why">${s ? (s.level === "low" ? "Running normally · " + esc(s.weather) : esc(s.main_reason) + " · " + esc(s.weather)) : "Loading status…"}</span></span>
      <span class="mins">${s ? `<b>${s.delay_minutes} min</b><span class="lv ${s.level}">${esc(s.level_label)}</span>` : ""}</span></button>` }).join("")
    : `<div class="empty">${reg === "delayed" ? "No airport has significant delays right now." : `No airport matches “${esc(q)}”.`}</div>`;
}
const LVCOL = {low: "#1E8E3E", med: "#E3A008", high: "#D93025", severe: "#8C1D18"};
function outlookSVG(fc) {
  const W = 560, H = 190, padL = 34, padB = 26, top = 14, n = fc.length, bw = (W - padL - 6) / n;
  const mx = Math.max(60, ...fc.map(f => f.minutes)) * 1.1, y = v => top + (H - top - padB) * (1 - v / mx);
  const ticks = [0, 15, 30, 60, 90, 120].filter(t => t <= mx);
  let g = ticks.map(t => `<line class="gr" x1="${padL}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${padL - 6}" y="${y(t) + 3}" text-anchor="end">${t}</text>`).join("");
  g += fc.map((f, i) => `<rect x="${padL + i * bw + 3}" y="${y(f.minutes)}" width="${bw - 6}" height="${H - padB - y(f.minutes)}" rx="4" fill="${LVCOL[f.level]}" opacity="${i === 0 ? 1 : .8}"><title>${f.hour}: ${f.minutes} min</title></rect>` +
    ((i % 2 === 0 || n < 10) ? `<text class="ax" x="${padL + i * bw + bw / 2}" y="${H - 8}" text-anchor="middle">${i === 0 ? "Now" : f.hour}</text>` : "")).join("");
  g += `<line class="thr" x1="${padL}" x2="${W}" y1="${y(15)}" y2="${y(15)}"/>`;
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Average departure delay for the next 12 hours">${g}</svg>`;
}
function hourlySVG(hourly, cap) {
  const W = 560, H = 130, bw = W / 24, mx = Math.max(cap * 1.1, ...hourly);
  let g = hourly.map((v, h) => { const bh = v / mx * (H - 26); return `<rect x="${h * bw + 2}" y="${H - 16 - bh}" width="${bw - 4}" height="${bh}" rx="3" fill="var(--primary)" opacity="${v > cap * .9 ? 1 : .4}"/>` }).join("");
  const yc = H - 16 - cap / mx * (H - 26);
  g += `<line class="thr" style="stroke:var(--bad)" x1="0" x2="${W}" y1="${yc}" y2="${yc}"/><text class="ax" x="${W - 4}" y="${yc - 5}" text-anchor="end" style="fill:var(--bad)">capacity ~${cap}/h</text>`;
  g += [0, 6, 12, 18, 23].map(h => `<text class="ax" x="${h === 0 ? 2 : h === 23 ? W - 2 : h * bw + bw / 2}" y="${H - 3}" text-anchor="${h === 0 ? "start" : h === 23 ? "end" : "middle"}">${pad(h)}:00</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Typical movements per hour">${g}</svg>`;
}
async function openAirport(iata) {
  selAp = iata; renderApList();
  const el = $("#apdetail"); el.innerHTML = `<div class="empty">Analysing ${iata}: live weather, traffic and delay outlook…</div>`;
  if (innerWidth <= 980) el.scrollIntoView({behavior: "smooth", block: "start"});
  let d; try { d = await api("/api/airports/" + iata) } catch (e) { el.innerHTML = `<div class="empty"><b>Couldn't load ${iata}</b>Check that the server is running.</div>`; return }
  if (selAp !== iata) return;
  const a = d.info, s = d.status, mx = Math.max(15, ...s.reasons.map(r => r.minutes));
  const cls = {traffic: "", weather: "wx", knock: "kn", capacity: "cp"};
  const tr = s.traffic, w = s.weather;
  const vis = w.vis != null ? (w.vis >= 10000 ? "10+ km" : (w.vis / 1000).toFixed(1) + " km") : "—";
  el.innerHTML = `
   <div class="dhead"><div><div class="label">${a.icao} · ${a.iata} · local time ${s.local_time}</div><h2>${esc(a.name)}</h2><div class="muted">${esc(a.city)}, ${esc(a.country)}</div></div>
    <div class="actions" style="margin:0"><button class="btn tonal" id="apfly">Flights from ${a.iata}</button><button class="btn outlined" id="apmap">Show on map</button></div></div>
   <div class="hero"><div class="big">${s.delay_minutes}<small> min</small></div>
     <div><div style="font-size:14px;color:var(--on-var)">Average departure delay right now</div>
     <div class="meta" style="margin-top:6px"><span class="lv ${s.level}">${esc(s.level_label)}</span><span>~${s.ontime_pct}% of departures on time</span>${s.level !== "low" ? `<span>Main cause: <b style="color:var(--on)">${esc(s.main_reason)}</b></span>` : ""}</div></div></div>
   <div class="sect"><span class="label">Why — what is adding to the delay now (minutes)</span>
     ${s.reasons.map(r => `<div class="reason"><div><b>${esc(r.label)}</b><span>${esc(r.detail)}</span></div><div class="bar"><i class="${cls[r.key]}" style="width:${Math.min(100, r.minutes / mx * 100)}%"></i></div><div class="v">+${r.minutes.toFixed(0)}</div></div>`).join("")}
   </div>
   <div class="sect"><span class="label">When will it ease?</span>
     <div class="ease ${s.ease.state}"><svg><use href="#i-clock"/></svg><div>${esc(s.ease.text)}</div></div>
     <div class="advice" style="margin-top:10px">${esc(s.advice)}</div></div>
   <div class="sect outlook"><span class="label">Delay outlook, next 12 hours (local time)</span>${outlookSVG(s.forecast)}
     <div class="legend"><span><i style="background:${LVCOL.low}"></i>On time</span><span><i style="background:${LVCOL.med}"></i>Moderate</span><span><i style="background:${LVCOL.high}"></i>Heavy</span><span><i style="background:${LVCOL.severe}"></i>Severe</span><span><i style="background:none;border-top:2px dashed var(--ok);height:0;width:14px"></i>On-time line (15 min)</span></div></div>
   <div class="sect two">
     <div class="mini-card"><div class="label">Weather now</div><div style="font-size:18px;font-weight:600;margin:6px 0">${esc(w.desc)}</div>
       <div class="row"><span>Temperature</span><b>${w.temp != null ? Math.round(w.temp) + "°C" : "—"}</b></div><div class="row"><span>Wind / gusts</span><b>${w.wind != null ? Math.round(w.wind) : "—"} / ${w.gust != null ? Math.round(w.gust) : "—"} km/h</b></div>
       <div class="row"><span>Visibility</span><b>${vis}</b></div><div class="src">Source: ${esc(w.source)}</div></div>
     <div class="mini-card"><div class="label">Traffic now</div>
       ${tr.live ? `<div style="font-size:18px;font-weight:600;margin:6px 0">${tr.live.total} aircraft within 74 km</div>
         <div class="row"><span>Arriving (descending)</span><b>${tr.live.arriving}</b></div><div class="row"><span>Departing (climbing)</span><b>${tr.live.departing}</b></div><div class="row"><span>Below 12,000 ft</span><b>${tr.live.low}</b></div>`
       : `<div style="font-size:18px;font-weight:600;margin:6px 0">~${tr.demand} movements / hour</div><div class="row"><span>Comfortable capacity</span><b>~${tr.capacity} / hour</b></div><div class="row"><span>Load</span><b>${Math.round(tr.demand / tr.capacity * 100)}%</b></div>`}
       <div class="src">Source: ${esc(tr.source)}</div></div></div>
   <div class="sect hourly outlook"><span class="label">Typical movements per hour vs capacity</span>${hourlySVG(a.hourly, a.cap)}</div>
   <div class="sect"><div class="facts"><div class="fact"><span>Latitude</span><b class="mono">${Math.abs(a.lat).toFixed(4)}°${a.lat >= 0 ? "N" : "S"}</b></div><div class="fact"><span>Longitude</span><b class="mono">${Math.abs(a.lon).toFixed(4)}°${a.lon >= 0 ? "E" : "W"}</b></div><div class="fact"><span>Flights / day</span><b>~${a.daily}</b></div></div></div>
   <div class="sect"><span class="label">Airlines</span><div class="chips">${a.airlines.map(x => `<span class="chip">${esc(x)}</span>`).join("")}</div></div>
   <div class="sect"><span class="label">Direct routes</span><div class="chips">${a.routes.map(x => `<span class="chip">${a.iata} → ${x}</span>`).join("")}</div></div>
   <p class="note">${esc(s.model_note)}</p>`;
  $("#apfly").onclick = () => { $("#from").value = a.iata; if ($("#to").value === a.iata) $("#to").value = a.iata === "DEL" ? "BOM" : "DEL"; showTab("search"); search() };
  $("#apmap").onclick = () => { if (lmap) lmap._fwFit = true; showTab("map"); setTimeout(() => { if (lmap) { lmap.invalidateSize(); lmap.setView([a.lat, a.lon], 7, {animate: false}); setChip(null) } }, 60) };
}
function wireAirports() {
  $("#apgrid").addEventListener("click", e => { const b = e.target.closest(".apc"); if (b) openAirport(b.dataset.ap) });
  $("#apq").addEventListener("input", renderApList);
  $$("[data-reg]").forEach(b => b.addEventListener("click", () => { reg = b.dataset.reg; $$("[data-reg]").forEach(x => x.setAttribute("aria-pressed", x === b)); renderApList() }));
}

/* =================== LIVE MAP =================== */
const VIEWS = {india: [[5, 66], [36, 98]], asia: [[-8, 28], [48, 125]], world: [[-50, -170], [72, 180]]};
const SIM = 60;
let lmap = null, popup = null, routeDone = null, routeTodo = null, trailLine = null;
let simTraffic = [], live = new Map(), markers = new Map(), selPl = null, mode = "live", lastT = performance.now(), simClock = Date.now();
const LIVE = {ok: false, src: "", area: "", last: 0, next: 0, busy: false, fails: 0};
const ll = g => [g.lat, g.lon];
const isPhone = () => innerWidth <= 700;
const ICAO = {IGO:"6E",AIC:"AI",AKJ:"QP",AXB:"IX",SEJ:"SG",UAE:"EK",QTR:"QR",ETD:"EY",SVA:"SV",THY:"TK",BAW:"BA",AFR:"AF",DLH:"LH",AAL:"AA",UAL:"UA",SIA:"SQ",MAS:"MH",THA:"TG",CPA:"CX",ANA:"NH",QFA:"QF"};
const ICAOX = {FDB:["FZ","flydubai","#1C3F94"],ABY:["G9","Air Arabia","#E5202E"],GFA:["GF","Gulf Air","#7A6A3A"],OMA:["WY","Oman Air","#8C7A4B"],KAC:["KU","Kuwait Airways","#1B4F9C"],ALK:["UL","SriLankan Airlines","#1B3D7A"],BBC:["BG","Biman Bangladesh","#0B6E3A"],DAL:["DL","Delta Air Lines","#003366"],JAL:["JL","Japan Airlines","#C8102E"],KAL:["KE","Korean Air","#2E7DC2"],CCA:["CA","Air China","#C8102E"],CES:["MU","China Eastern","#1C3F94"],CSN:["CZ","China Southern","#0F75BC"],EVA:["BR","EVA Air","#0A7A4B"],ETH:["ET","Ethiopian Airlines","#2E8540"],KLM:["KL","KLM","#00A1DE"],VIR:["VS","Virgin Atlantic","#C8102E"],RYR:["FR","Ryanair","#073590"],EZY:["U2","easyJet","#FF6600"],SWR:["LX","Swiss","#C8102E"],ACA:["AC","Air Canada","#C8102E"],FDX:["FX","FedEx","#4D148C"],UPS:["5X","UPS Airlines","#5B3A1A"],AXM:["AK","AirAsia","#E1001A"],VJC:["VJ","VietJet Air","#C8102E"],PIA:["PK","Pakistan Intl","#0B6E3A"],AFL:["SU","Aeroflot","#1B3D7A"]};
function airlineOf(call) {
  const c = (call || "").toUpperCase(), p = c.slice(0, 3);
  if (!/^[A-Z]{3}\d/.test(c)) return {code: "✈", name: c ? "Private / unscheduled" : "Unknown operator", col: "#5F6368", ot: .78};
  if (ICAO[p] && AIRLINES[ICAO[p]]) return AIRLINES[ICAO[p]];
  if (ICAOX[p]) { const [code, name, col] = ICAOX[p]; return {code, name, col, ot: .78} }
  return {code: p, name: "Airline " + p, col: "#5F6368", ot: .78};
}
const fmtCall = p => p.call || p.reg || ("ICAO " + (p.hex || "").toUpperCase());

async function fetchLive() {
  if (LIVE.busy || !lmap) return; LIVE.busy = true;
  const b = lmap.getBounds();
  try {
    const d = await api(`/api/live?s=${b.getSouth().toFixed(2)}&w=${b.getWest().toFixed(2)}&n=${b.getNorth().toFixed(2)}&e=${b.getEast().toFixed(2)}`);
    if (d.ok) { mergeLive(d.aircraft); LIVE.ok = true; LIVE.src = d.source; LIVE.area = d.coverage; LIVE.last = Date.now(); LIVE.fails = 0; LIVE.next = Date.now() + (d.source === "OpenSky Network" ? 30000 : 10000) }
    else throw new Error("no live source");
  } catch (e) { LIVE.fails++; LIVE.next = Date.now() + (LIVE.fails < 3 ? 8000 : 30000); if (!live.size) LIVE.ok = false }
  LIVE.busy = false; syncMarkers(); updateStatus(); renderList();
}
function mergeLive(list) {
  const now = Date.now(), seen = new Set();
  for (const a of list) {
    seen.add(a.hex); let p = live.get(a.hex);
    if (!p) { p = {...a, id: "L:" + a.hex, kind: "live", trail: []}; live.set(a.hex, p) } else Object.assign(p, a);
    const lt = p.trail[p.trail.length - 1]; if (!lt || Math.abs(lt[0] - a.lat) + Math.abs(lt[1] - a.lon) > .01) { p.trail.push([a.lat, a.lon]); if (p.trail.length > 120) p.trail.shift() }
    p.rx = a.lat; p.ry = a.lon; p.rt = Math.min(now, a.t || now); p.seenAt = now;
  }
  for (const [h, p] of live) if (!seen.has(h) && p.id !== selPl && now - p.seenAt > 60e3) { dropMarker(p.id); live.delete(h) }
}
function livePos(p) { const dt = Math.min(60, Math.max(0, (Date.now() - p.rt) / 1000)); if (p.ground || !p.gs) return {lat: p.rx, lon: p.ry};
  const dkm = p.gs * 1.852 * dt / 3600, tr = p.trk * RAD; return {lat: p.rx + dkm * Math.cos(tr) / 111.32, lon: wrapLon(p.ry + dkm * Math.sin(tr) / (111.32 * Math.max(.2, Math.cos(p.rx * RAD))))} }

/* simulated traffic: used only when no live feed is reachable, and for sample flights tracked from Search */
const DOM = ["6E", "6E", "6E", "AI", "AI", "QP", "IX", "SG"];
function rnd(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function newSim(r, from) {
  let a = from || AIRPORTS[Math.floor(r() * AIRPORTS.length)].iata, b, n = 0;
  do { b = AIRPORTS[Math.floor(r() * AIRPORTS.length)].iata; n++ } while ((b === a || distKm(AP[a], AP[b]) < 350 || distKm(AP[a], AP[b]) > 14500) && n < 60);
  const ina = AP[a].country === "India", inb = AP[b].country === "India", km = distKm(AP[a], AP[b]);
  let code = ina && inb ? DOM[Math.floor(r() * DOM.length)] : (Object.keys(AIRLINES).find(k => AIRLINES[k].hub === (ina ? b : a)) || "AI");
  const al = AIRLINES[code] || {code: "AI", name: "Air India", col: "#C8102E"};
  return {id: "S" + Math.floor(r() * 1e9), kind: "sim", no: al.code + " " + (100 + Math.floor(r() * 899)), airline: al, from: a, to: b, km, mins: km / 820 * 60 + 30, prog: from ? 0 : r() * .95, ac: km > 5500 ? "B777-300ER" : km > 2500 ? "A321neo" : "A320neo"};
}
function initTraffic() { const r = rnd(20261029); simTraffic = []; for (let i = 0; i < 30; i++) { const t = newSim(r, i >= 20 ? AIRPORTS[i % 14].iata : null); if (i >= 20) t.prog = r() * .9; simTraffic.push(t) } }
function simState(t) { const A = AP[t.from], B = AP[t.to], p = t.prog, cur = gc(A, B, p), nxt = p < .995 ? gc(A, B, p + .005) : {lat: B.lat, lon: B.lon};
  const alt = p < .12 ? Math.round(p / .12 * 37000) : p > .88 ? Math.round((1 - p) / .12 * 37000) : (t.km > 3000 ? 39000 : 35000);
  const kt = Math.round(p < .12 ? 220 + p / .12 * 240 : p > .88 ? 220 + (1 - p) / .12 * 240 : (t.km > 3000 ? 488 : 455));
  return {cur, hdg: bearing(cur, nxt), alt, kt, eta: Math.max(0, Math.round(t.mins * (1 - p)))} }

const showingSim = () => mode === "sim" || !LIVE.ok;
const visiblePlanes = () => showingSim() ? simTraffic : [...live.values(), ...simTraffic.filter(t => t.tracked)];
const getPlane = id => !id ? null : id.startsWith("L:") ? live.get(id.slice(2)) : simTraffic.find(t => t.id === id);
const posOf = p => p.kind === "live" ? livePos(p) : simState(p).cur;
const hdgOf = p => p.kind === "live" ? p.trk : simState(p).hdg;
const PLANE_SVG = '<svg viewBox="0 0 24 24"><path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/></svg>';
function makeMarker(p) { const cls = "plane-icon " + (p.kind === "live" ? "live" : p.tracked ? "sample" : "sim") + (p.id === selPl ? " sel" : "");
  const m = L.marker(ll(posOf(p)), {icon: L.divIcon({className: cls, html: `<div style="transform:rotate(${hdgOf(p).toFixed(0)}deg)">${PLANE_SVG}</div>`, iconSize: [28, 28], iconAnchor: [14, 14]}), title: p.kind === "live" ? fmtCall(p) : p.no, zIndexOffset: p.tracked ? 900 : 500, keyboard: false}).addTo(lmap);
  m.on("click", () => select(p.id, false)); markers.set(p.id, m) }
function dropMarker(id) { const m = markers.get(id); if (m && lmap) lmap.removeLayer(m); markers.delete(id) }
function syncMarkers() { if (!lmap) return; const vis = visiblePlanes(), ids = new Set(vis.map(p => p.id));
  for (const id of [...markers.keys()]) if (!ids.has(id)) dropMarker(id);
  for (const p of vis) if (!markers.has(p.id)) makeMarker(p);
  if (selPl && !ids.has(selPl)) closeDetails() }
function moveMarkers() { for (const p of visiblePlanes()) { const m = markers.get(p.id); if (!m) continue; m.setLatLng(ll(posOf(p))); const el = m.getElement()?.firstChild; if (el) el.style.transform = `rotate(${hdgOf(p).toFixed(0)}deg)` } }
function markSel() { markers.forEach((m, k) => m.getElement()?.classList.toggle("sel", k === selPl)) }

const routeCache = new Map();
async function lookupRoute(p) {
  if (!p.call || routeCache.has(p.call)) return; routeCache.set(p.call, "pending");
  try { const pos = livePos(p); const r = await api(`/api/route?callsign=${encodeURIComponent(p.call)}&lat=${pos.lat.toFixed(4)}&lon=${pos.lon.toFixed(4)}`); routeCache.set(p.call, r && r.origin ? r : null) }
  catch (e) { routeCache.set(p.call, null) }
  renderList(); if (selPl === p.id) refreshDetails(true);
}
const routeOf = p => { const r = p && p.call ? routeCache.get(p.call) : null; return r && r !== "pending" ? r : null };
const fl = a => a >= 18000 ? "FL" + Math.round(a / 100) : a.toLocaleString("en-IN") + " ft";
const latlon = c => `${Math.abs(c.lat).toFixed(2)}°${c.lat >= 0 ? "N" : "S"} ${Math.abs(c.lon).toFixed(2)}°${c.lon >= 0 ? "E" : "W"}`;
const ago = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? s + "s ago" : Math.round(s / 60) + " min ago" };
function liveCard(p) {
  const al = airlineOf(p.call), pos = livePos(p), rt = routeOf(p), pend = p.call && routeCache.get(p.call) === "pending";
  const sub = [al.name, p.type, p.reg].filter(Boolean).map(esc).join(" · ");
  const orig = rt && STATUS[rt.origin.iata], dest = rt && STATUS[rt.destination.iata];
  let route;
  if (rt) route = `<div class="route"><div class="ap"><b>${esc(rt.origin.iata)}</b><span>${esc(rt.origin.city || rt.origin.name)}</span></div><div class="line"><i><svg viewBox="0 0 24 24"><use href="#i-plane"/></svg></i></div><div class="ap"><b>${esc(rt.destination.iata)}</b><span>${esc(rt.destination.city || rt.destination.name)}</span></div></div>${rt.unverified ? '<div class="muted" style="font-size:11px;margin:-6px 0 8px">Route from the public route database, not confirmed for today.</div>' : ""}`;
  else route = `<div class="norte">${pend ? "Looking up route…" : p.call ? "Route not published for this callsign" : "No callsign broadcast"}</div>`;
  let eta = ""; if (rt && rt.destination.lat != null && p.gs > 60) { const km = distKm(pos, rt.destination); eta = `<div class="fact"><span>Arrives in (est.)</span><b class="mono">${dur(km / (p.gs * 1.852) * 60)}</b></div><div class="fact"><span>Distance to go</span><b class="mono">${Math.round(km).toLocaleString("en-IN")} km</b></div>` }
  const vs = p.vr > 300 ? `↑ ${p.vr.toLocaleString("en-IN")} fpm` : p.vr < -300 ? `↓ ${Math.abs(p.vr).toLocaleString("en-IN")} fpm` : "Level";
  const dRow = dest ? `<div class="fact wide riskrow"><span>Delays at ${esc(rt.destination.iata)} now</span><span class="lv ${dest.level}">${dest.delay_minutes} min · ${esc(dest.level_label)}</span></div>` : "";
  return `<div class="iw"><div class="ihead">${alLogo(al)}<div style="min-width:0"><h3>${esc(fmtCall(p))}</h3><div class="muted sub1">${sub || "&nbsp;"}</div></div><span class="livetag"><i></i>LIVE</span></div>
   ${route}<div class="facts">
   <div class="fact"><span>Altitude</span><b class="mono">${fl(p.alt)}</b></div><div class="fact"><span>Ground speed</span><b class="mono">${p.gs} kt</b></div>
   <div class="fact"><span>Heading</span><b class="mono">${String(Math.round(p.trk)).padStart(3, "0")}°</b></div><div class="fact"><span>Vertical speed</span><b class="mono">${vs}</b></div>
   ${eta}<div class="fact"><span>Position</span><b class="mono">${latlon(pos)}</b></div><div class="fact"><span>Squawk · ICAO</span><b class="mono">${esc(p.sq || "—")} · ${esc(p.hex.toUpperCase())}</b></div>${dRow}</div>
   <div class="srcline">Live ADS-B · ${esc(p.src)} · position ${ago(Date.now() - p.rt)}</div></div>`;
}
function simCard(t) {
  const st = simState(t), o = AP[t.from], d = AP[t.to], pr = t.pred;
  return `<div class="iw"><div class="ihead">${alLogo(t.airline)}<div style="min-width:0"><h3>${t.no}</h3><div class="muted sub1">${esc(t.airline.name)} · ${t.ac}</div></div><span class="simtag">${t.tracked ? "SAMPLE" : "SIM"}</span></div>
   <div class="route"><div class="ap"><b>${t.from}</b><span>${esc(o.city)}</span></div><div class="line"><i><svg viewBox="0 0 24 24"><use href="#i-plane"/></svg></i></div><div class="ap"><b>${t.to}</b><span>${esc(d.city)}</span></div></div>
   <div class="facts"><div class="fact"><span>Altitude</span><b class="mono">${fl(st.alt)}</b></div><div class="fact"><span>Ground speed</span><b class="mono">${st.kt} kt</b></div>
   <div class="fact"><span>Heading</span><b class="mono">${String(Math.round(st.hdg)).padStart(3, "0")}°</b></div><div class="fact"><span>Arrives in</span><b class="mono">${dur(st.eta)}</b></div>
   <div class="fact wide"><span>Position</span><b class="mono">${latlon(st.cur)}</b></div>
   ${pr ? `<div class="fact wide riskrow"><span>Predicted delay risk</span><span class="badge ${pr.band}">${Math.round(pr.p * 100)}% · ${pr.label}</span></div>` : ""}</div>
   <div class="prog"><i style="width:${(t.prog * 100).toFixed(1)}%"></i></div>
   <div class="srcline">${t.tracked ? "Sample flight from Search · simulated position" : "Simulated traffic (no live feed)"} · ${Math.round(t.prog * 100)}% of ${Math.round(t.km).toLocaleString("en-IN")} km flown</div></div>`;
}
const cardFor = p => p.kind === "live" ? liveCard(p) : simCard(p);
function gcLine(a, b, t0, t1) { const segs = [[]]; let prev = null; for (let i = 0; i <= 48; i++) { const g = gc(a, b, t0 + (t1 - t0) * i / 48); if (prev && Math.abs(g.lon - prev.lon) > 180) segs.push([]); segs[segs.length - 1].push(ll(g)); prev = g } return segs }
function drawSelLines(p) {
  if (!p) { routeDone.setLatLngs([]); routeTodo.setLatLngs([]); trailLine.setLatLngs([]); return }
  const pos = posOf(p);
  if (p.kind === "live") { trailLine.setLatLngs([...p.trail, ll(pos)]); const rt = routeOf(p);
    if (rt && rt.destination.lat != null) { routeTodo.setLatLngs(gcLine(pos, rt.destination, 0, 1)); routeDone.setLatLngs(rt.origin.lat != null && p.trail.length ? gcLine(rt.origin, {lat: p.trail[0][0], lon: p.trail[0][1]}, 0, 1) : []) }
    else { routeTodo.setLatLngs([]); routeDone.setLatLngs([]) } }
  else { trailLine.setLatLngs([]); routeDone.setLatLngs(gcLine(AP[p.from], AP[p.to], 0, p.prog)); routeTodo.setLatLngs(gcLine(AP[p.from], AP[p.to], p.prog, 1)) }
}
function showDetails(p, first) {
  if (isPhone()) { const sh = $("#fsheet"); sh.innerHTML = `<button class="x" id="fsx" aria-label="Close flight details"><svg><use href="#i-close"/></svg></button>` + cardFor(p);
    $("#fsx").onclick = () => { if (location.hash.endsWith("-flight")) history.back(); else closeDetails() };
    if (sh.hidden) { sh.hidden = false; if (!location.hash.endsWith("-flight")) location.hash = "map-flight" } }
  else { popup.options.autoPan = !!first; popup.setLatLng(ll(posOf(p))).setContent(cardFor(p)); if (!lmap.hasLayer(popup)) popup.openOn(lmap); if (first) setTimeout(() => { popup.options.autoPan = false }, 400) }
}
function refreshDetails(first) { const p = getPlane(selPl); if (!p) { closeDetails(); return } drawSelLines(p);
  if (isPhone()) { if (!$("#fsheet").hidden || first) showDetails(p, first) } else if (lmap.hasLayer(popup) || first) showDetails(p, first) }
function select(id, pan) { if (!lmap) return; const p = getPlane(id); if (!p) return; selPl = id; markSel();
  if (p.kind === "live") lookupRoute(p);
  if (pan) lmap.panTo(ll(posOf(p)), {animate: false});
  if (isPhone()) $("#fsheet").hidden = true;
  refreshDetails(true); renderList() }
function closeDetails() { selPl = null; markSel(); if (lmap) { drawSelLines(null); if (lmap.hasLayer(popup)) lmap.closePopup(popup) } const sh = $("#fsheet"); if (sh) sh.hidden = true; renderList() }
function trackFlight(f) {
  let t = simTraffic.find(x => x.no === f.no && x.tracked);
  if (!t) { t = {id: "T" + f.id, kind: "sim", no: f.no, airline: f.airline, from: f.from, to: f.to, km: f.km, mins: f.mins, prog: .38, ac: f.ac, tracked: true, pred: f.prediction}; simTraffic.unshift(t) }
  setTimeout(() => { if (!lmap) return; lmap.invalidateSize(); lmap._fwFit = true; syncMarkers();
    lmap.fitBounds(L.latLngBounds(gcLine(AP[f.from], AP[f.to], 0, 1).flat()).pad(.2), {animate: false}); setChip(null); select(t.id, false) }, 80);
}
function renderList() {
  const q = $("#tq").value.trim().toLowerCase(); let vis = visiblePlanes();
  if (lmap && !showingSim()) { const c = lmap.getCenter(), cc = {lat: c.lat, lon: c.lng}; vis = vis.slice().sort((a, b) => (b.tracked ? 1 : 0) - (a.tracked ? 1 : 0) || distKm(cc, posOf(a)) - distKm(cc, posOf(b))) }
  const rows = vis.map(p => { if (p.kind === "live") { const rt = routeOf(p), al = airlineOf(p.call); return {p, a: fmtCall(p), b: rt ? `${rt.origin.iata} → ${rt.destination.iata}` : (p.type || al.name), c: fl(p.alt), s: [fmtCall(p), p.reg, p.type, al.name, rt ? rt.origin.iata + " " + rt.destination.iata + " " + rt.origin.city + " " + rt.destination.city : ""].join(" ")} }
    return {p, a: p.no, b: `${p.from} → ${p.to}`, c: Math.min(100, Math.round(p.prog * 100)) + "%", s: [p.no, p.from, p.to, p.airline.name, AP[p.from].city, AP[p.to].city].join(" ")} })
    .filter(r => !q || r.s.toLowerCase().includes(q)).slice(0, 80);
  $("#tlist").innerHTML = rows.length ? rows.map(r => `<button data-id="${r.p.id}" aria-pressed="${r.p.id === selPl}"><span class="mono">${esc(r.a)}</span><span>${esc(r.b)}${r.p.tracked ? ' <em class="smp">sample</em>' : ""}</span><span class="mono muted" style="text-align:right">${esc(r.c)}</span></button>`).join("") : `<p class="muted" style="padding:0 8px">${q ? `No flight matches “${esc(q)}”.` : "Waiting for aircraft…"}</p>`;
  $("#airlab").textContent = showingSim() ? "Airborne now · simulated" : "Airborne now · nearest to map centre";
}
function updateStatus() {
  const el = $("#livepill"); if (!el) return;
  if (mode === "sim") { el.className = "livepill sim"; el.innerHTML = `<i></i><span>Simulated traffic</span><button id="lpbtn">Go live</button>` }
  else if (LIVE.ok) { el.className = "livepill on"; el.innerHTML = `<i></i><span><b>LIVE</b> · ${live.size} aircraft · ${esc(LIVE.src)} · ${ago(Date.now() - LIVE.last)}</span><button id="lpbtn">Simulate</button>`; el.title = "Live area: " + LIVE.area }
  else if (LIVE.fails) { el.className = "livepill off"; el.innerHTML = `<i></i><span>Live feed unreachable, showing simulated traffic</span><button id="lpbtn">Retry</button>` }
  else { el.className = "livepill wait"; el.innerHTML = `<i></i><span>Connecting to live ADS-B…</span>` }
  const b = $("#lpbtn"); if (b) b.onclick = () => { if (mode === "sim" || !LIVE.ok) { mode = "live"; LIVE.next = 0 } else mode = "sim"; closeDetails(); syncMarkers(); updateStatus(); renderList() };
}
function setChip(v) { $$(".mapchips .mchip").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === v)) }
function initMap() {
  if (!window.L) { $("#lmap").innerHTML = '<p style="padding:24px">The map library could not load.</p>'; return }
  lmap = L.map("lmap", {worldCopyJump: true, minZoom: 1.5, zoomSnap: .25, zoomDelta: .5, wheelPxPerZoomLevel: 90, zoomControl: false}).fitBounds(VIEWS.india);
  lmap.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
  L.control.zoom({position: "topright"}).addTo(lmap);
  // Free street map, no API key. If OpenStreetMap tiles fail, switch to Esri's free World Street Map.
  let errs = 0, switched = false;
  const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(lmap);
  osm.on("tileerror", () => { if (++errs > 4 && !switched) { switched = true; lmap.removeLayer(osm);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {maxZoom: 19, attribution: "&copy; Esri, HERE, Garmin, OpenStreetMap"}).addTo(lmap) } });
  lmap.attributionControl.addAttribution("Flights: OpenSky · adsb.lol · airplanes.live · adsb.fi");
  trailLine = L.polyline([], {color: "#0B57D0", weight: 3, opacity: .9}).addTo(lmap);
  routeDone = L.polyline([], {color: "#0B57D0", weight: 2, opacity: .45, dashArray: "2 6"}).addTo(lmap);
  routeTodo = L.polyline([], {color: "#0B57D0", weight: 3, dashArray: "6 7", opacity: .8}).addTo(lmap);
  popup = L.popup({closeButton: true, autoPan: false, autoPanPaddingTopLeft: [20, 100], autoPanPaddingBottomRight: [70, 20], maxWidth: 320, className: "fw-pop"});
  lmap.on("popupclose", e => { if (e.popup === popup && selPl && !isPhone()) { selPl = null; markSel(); drawSelLines(null); renderList() } });
  lmap.on("dragstart zoomstart", () => setChip(null));
  lmap.on("moveend", () => { if (mode === "live") LIVE.next = Math.min(LIVE.next || 0, Date.now() + 900); renderList() });
  AIRPORTS.forEach(a => { const m = L.marker([a.lat, a.lon], {icon: L.divIcon({className: "apt-icon", html: "<span></span>", iconSize: [14, 14], iconAnchor: [7, 7]}), title: a.iata + " · " + a.name, zIndexOffset: 100}).addTo(lmap);
    m.bindTooltip(a.iata, {direction: "right", offset: [6, 0]});
    m.bindPopup(() => { const s = STATUS[a.iata]; return `<div class="iw"><div class="label">${a.icao} · ${a.iata}</div><h3>${esc(a.name)}</h3><div class="muted" style="font-size:13px">${esc(a.city)}, ${esc(a.country)}</div>${s ? `<div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="lv ${s.level}">${s.delay_minutes} min · ${esc(s.level_label)}</span><span class="muted" style="font-size:12px">${esc(s.level === "low" ? "Running normally" : s.main_reason)}</span></div>` : ""}<button class="btn tonal fw-why" data-ap="${a.iata}" style="margin-top:10px;height:34px">Why delays? Full analysis</button></div>` }, {className: "fw-pop"}) });
  document.addEventListener("click", e => { const b = e.target.closest(".fw-why"); if (b) { lmap.closePopup(); showTab("airports"); openAirport(b.dataset.ap) } });
  syncMarkers(); updateStatus();
}
let tk = 0, mv = 0;
function loop(now) {
  const dt = Math.min(500, now - lastT); lastT = now; simClock += dt * SIM; const r = rnd((now * 1000) >>> 0);
  simTraffic.forEach((t, i) => { t.prog += dt * SIM / (t.mins * 60000);
    if (t.prog >= 1) { if (t.tracked) { t.prog = .999; return } const wasSel = t.id === selPl; dropMarker(t.id); const n = newSim(r, t.to); simTraffic[i] = n; if (wasSel) closeDetails(); if (lmap && showingSim()) makeMarker(n) } });
  const onMap = lmap && !$("#v-map").hidden && document.visibilityState !== "hidden";
  if (onMap) {
    if (mode === "live" && Date.now() >= LIVE.next && !LIVE.busy) fetchLive();
    if ((mv += dt) >= (showingSim() ? 120 : 1000)) { mv = 0; moveMarkers() }
    if ((tk += dt) > 1000) { tk = 0; if (selPl) refreshDetails(false); updateStatus(); if (showingSim()) renderList();
      $("#clock").textContent = showingSim() ? "IST " + new Date(simClock).toLocaleTimeString("en-IN", {hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata"}) + " · simulated" : "IST " + new Date().toLocaleTimeString("en-IN", {hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Kolkata"}) + " · real time" } }
  requestAnimationFrame(loop);
}
$("#tq").addEventListener("input", renderList);
$("#tlist").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; setChip(null); select(b.dataset.id, true); if (isPhone()) $("#map").scrollIntoView({behavior: "smooth", block: "start"}) });
$$(".mapchips .mchip").forEach(b => b.addEventListener("click", () => { if (!lmap) return; lmap.fitBounds(VIEWS[b.dataset.view]); setChip(b.dataset.view) }));

/* =================== start =================== */
(async function start() {
  try {
    const [aps, als] = await Promise.all([api("/api/airports"), api("/api/airlines")]);
    AIRPORTS = aps; AP = Object.fromEntries(aps.map(a => [a.iata, a]));
    AIRLINES = Object.fromEntries(als.map(a => [a.code, a]));
    // hub airports for simulated international traffic
    const HUB = {EK: "DXB", QR: "DOH", EY: "AUH", SV: "JED", TK: "IST", BA: "LHR", AF: "CDG", LH: "FRA", AA: "JFK", UA: "SFO", SQ: "SIN", MH: "KUL", TG: "BKK", CX: "HKG", NH: "HND", QF: "SYD"};
    Object.entries(HUB).forEach(([k, h]) => { if (AIRLINES[k]) AIRLINES[k].hub = h });
  } catch (e) {
    document.body.insertAdjacentHTML("beforeend", '<div class="empty" style="position:fixed;inset:auto 16px 16px;z-index:9999"><b>Can\'t reach the FlyWise server</b>Start it with <code>python run.py</code>, then reload this page.</div>');
    return;
  }
  fillSearchForm(); wireFilters(); wireAirports(); initTraffic(); initMap();
  let first = "search"; try { first = localStorage.getItem("fw-tab") || "search" } catch (e) {}
  const h = location.hash.slice(1).split("-")[0]; if (["search", "map", "airports"].includes(h)) first = h;
  location.replace("#" + first); showTabRaw(first);
  search(); loadModelCard(); loadAirportStatus().then(() => { if (!selAp) openAirport("DEL") });
  setInterval(loadAirportStatus, 5 * 60e3);
  api("/api/health").then(hh => { $("#netchip").textContent = hh.weather_online ? "Prototype · live data" : "Prototype · offline mode"; $("#netchip").title = hh.weather_online ? "Live weather and ADS-B available" : "No internet: using sample weather and simulated traffic" }).catch(() => {});
  setTimeout(() => { const sp = $("#splash"); if (sp) { sp.classList.add("gone"); setTimeout(() => sp.remove(), 500) } }, 900);
  requestAnimationFrame(loop);
})();
