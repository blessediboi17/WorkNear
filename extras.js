let here = null, trade = "", onlyVerified = false, within = 0;
let unit = localStorage.getItem("wn_unit") || "km";

// Straight-line distance, not road distance
function distance(w) {
  if (!here || w.lat == null) return null;
  const r = Math.PI / 180;
  const a = Math.sin((w.lat - here.lat) * r / 2) ** 2 + Math.cos(here.lat * r) * Math.cos(w.lat * r) * Math.sin((w.lng - here.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a)) * (unit === "mi" ? 0.621371 : 1);
}
function away(w) {
  const d = distance(w);
  return d === null ? "" : d < 1 ? `. Under 1 ${unit} away` : `. About ${Math.round(d)} ${unit} away`;
}
function applyFilters(list) {
  const out = list.filter(w => (!trade || w.trade.trim().toLowerCase() === trade) && (!onlyVerified || w.verified)
    && (!within || (distance(w) !== null && distance(w) <= within)));
  return here ? out.sort((a, b) => (distance(a) ?? 1e9) - (distance(b) ?? 1e9)) : out;
}
function filtersUI() {
  const jobs = [...new Set(workers.map(w => w.trade.trim().toLowerCase()))].sort();
  el("list").insertAdjacentHTML("beforebegin", `<div id="filters" class="card">
    <select id="ftrade" aria-label="Job"><option value="">All jobs</option>${jobs.map(j => `<option value="${esc(j)}">${esc(j)}</option>`).join("")}</select>
    <label><input type="checkbox" id="fver"> Verified only</label>
    <button data-x="near">${here ? "Update my location" : "Use my location"}</button>
    <select id="funit" aria-label="Unit"><option value="km">Kilometres</option><option value="mi">Miles</option></select>
    <select id="fwithin" aria-label="Distance"><option value="0">Any distance</option>${[2, 5, 10, 25, 50].map(n => `<option value="${n}">Within ${n} ${unit}</option>`).join("")}</select></div>`);
  el("ftrade").value = trade; el("fver").checked = onlyVerified; el("funit").value = unit; el("fwithin").value = within;
  el("fwithin").disabled = !here;
  el("filters").onchange = () => {
    trade = el("ftrade").value; onlyVerified = el("fver").checked; within = Number(el("fwithin").value);
    if (el("funit").value !== unit) { unit = el("funit").value; localStorage.setItem("wn_unit", unit); return render(); }
    el("list").innerHTML = results();
  };
}
const locate = () => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(
  p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
  () => no(new Error("Turn on location and allow it for WorkNear.")), { timeout: 15000 }));

// A shared link ends in #w=<worker id>
let shared = location.hash.startsWith("#w=") ? location.hash.slice(3) : sessionStorage.getItem("wn_shared");
if (shared) sessionStorage.setItem("wn_shared", shared);
function openShared() {
  if (shared && workers.some(w => w.id === shared)) profile(shared);
  shared = null; sessionStorage.removeItem("wn_shared");
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-x]");
  if (!b) return;
  const x = b.dataset.x;
  try {
    if (x === "near") { here = await locate(); render(); }
    if (x === "setloc" || x === "clearloc") {
      const p = x === "setloc" ? await locate() : { lat: null, lng: null };
      const { error } = await db.rpc("set_location", { new_lat: p.lat, new_lng: p.lng });
      if (error) throw error;
      alert(x === "setloc" ? "Location saved" : "Location removed"); await load();
    }
    if (x === "share") {
      const url = `${location.origin}/#w=${b.dataset.id}`;
      if (navigator.share) await navigator.share({ title: "WorkNear", url });
      else { await navigator.clipboard.writeText(url); alert("Link copied"); }
    }
  } catch (err) { if (err.name !== "AbortError") alert(err.message); }
});
document.addEventListener("visibilitychange", () => { if (!document.hidden && me) db.rpc("touch").then(); });
