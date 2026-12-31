const COUNTIES = ["Bomi","Bong","Gbarpolu","Grand Bassa","Grand Cape Mount","Grand Gedeh","Grand Kru","Lofa","Margibi","Maryland","Montserrado","Nimba","River Cess","River Gee","Sinoe"];
let me = null, workers = [], tab = "Home", find = "", county = "";
const el = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS = { Home: "M3 11l9-8 9 8M5 10v10h14V10", Search: "M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5", Bookings: "M4 6h16v15H4zM4 11h16M8 3v5M16 3v5", Me: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-8 15-8 16 0" };
const seal = '<svg class="seal" viewBox="0 0 24 24" role="img" aria-label="Verified"><circle cx="12" cy="12" r="11" fill="#1677e8"/><path fill="none" stroke="#fff" stroke-width="2.6" d="M7 12.5l3.2 3 6.3-6.5"/></svg>';
const photoUrl = path => db.storage.from("work").getPublicUrl(path).data.publicUrl;
const face = w => w.avatar ? `<img class="av" src="${esc(photoUrl(w.avatar))}" alt="">` : `<span class="av">${esc((w.full_name || "?")[0])}</span>`;
const head = w => `${face(w)}<b>${esc(w.full_name || "Worker")}</b> ${w.verified ? seal : ""}${w.founder ? ' <img class="fl" src="icon-192.png" alt="WorkNear founder" title="WorkNear founder">' : ""}<small>${esc(w.trade)} in ${esc(w.community)}, ${esc(w.county)}. ${w.rating ? "★ " + w.rating : "No reviews yet"}, ${w.jobs} jobs${away(w)}</small>`;
const pics = list => `<div class="photos">${list.map(p => `<img src="${esc(photoUrl(p.path))}" alt="Work sample" loading="lazy" draggable="false">`).join("")}</div>`;
const card = w => `<div class="card">${head(w)}${pics(w.photos.slice(0, 2))}<button class="go" data-worker="${w.id}">View profile</button></div>`;

async function startApp(user) {
  if (me?.id === user.id) return;
  me = user; tab = "Home";
  document.body.classList.add("app");
  el("nav").hidden = false;
  el("box").innerHTML = "<p>Loading…</p>";
  if ((await db.rpc("is_admin")).data) ICONS.Admin = "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z";
  db.rpc("touch").then();
  await load(); render(); openShared(); askLater(); startBell();
}
function leaveApp() {
  me = null;
  stopBell();
  delete ICONS.Admin;
  document.body.classList.remove("app");
  el("nav").hidden = el("full").hidden = true;
}
async function load() {
  const [a, b] = await Promise.all([db.from("worker_list").select("*"), db.from("work_photos").select("id,worker_id,path").order("id", { ascending: false })]);
  if (a.error || b.error) return alert((a.error || b.error).message);
  workers = a.data.map(w => ({ ...w, photos: b.data.filter(p => p.worker_id === w.id) }));
}
function results() {
  const found = workers.filter(w => (!county || w.county === county) && `${w.full_name} ${w.trade} ${w.community}`.toLowerCase().includes(find));
  return applyFilters(found).map(card).join("") || "<p>No workers match yet.</p>";
}
function render() {
  el("nav").innerHTML = Object.keys(ICONS).map(t => `<button class="${t === tab ? "on" : ""}" data-tab="${t}">${svg(ICONS[t])}${t}</button>`).join("");
  if (tab === "Home") {
    const top = [...workers].sort((x, y) => y.jobs - x.jobs || y.rating - x.rating).slice(0, 5);
    el("box").innerHTML = `<div class="hero"><h2>Good hands, right near you</h2><button data-tab="Search">Search workers</button></div><h3>Popular workers</h3>${top.map(card).join("") || "<p>No workers yet. Be the first: open Me.</p>"}`;
  }
  if (tab === "Search") {
    el("box").innerHTML = `<h2>Find a worker</h2><input id="find" placeholder="Job, name or community"><select id="county"><option value="">All counties</option>${COUNTIES.map(c => `<option>${c}</option>`).join("")}</select><div id="list">${results()}</div>`;
    el("find").value = find; el("county").value = county;
    filtersUI();
    el("find").oninput = el("county").oninput = () => { find = el("find").value.toLowerCase(); county = el("county").value; el("list").innerHTML = results(); };
  }
  if (tab === "Me") account();
  if (tab === "Jobs") jobsTab();
  if (tab === "Alerts") alertsTab();
  if (tab === "Bookings") bookings();
  if (tab === "Admin") admin();
  scrollTo(0, 0);
}
function profile(id) {
  const w = workers.find(x => x.id === id);
  const phone = (w.whatsapp || "").replace(/\D/g, "").replace(/^0/, "231");
  el("box").innerHTML = `<button data-tab="${tab}">Back</button><div class="card">${head(w)}<p>${esc(w.bio)}</p>${w.price_from ? `<small>Prices from ${esc(w.price_from)} LRD</small>` : ""}${pics(w.photos)}${phone ? `<a class="go" href="https://wa.me/${phone}" target="_blank" rel="noopener">Message on WhatsApp</a>` : ""}<button data-x="share" data-id="${w.id}">Share profile</button></div><div id="extra"></div>`;
  extras(w);
  scrollTo(0, 0);
}
async function account() {
  const { data: w, error } = await db.from("workers").select("*").eq("id", me.id).maybeSingle();
  const { data: prof, error: pe } = await db.from("profiles").select("full_name,avatar,bio").eq("id", me.id).single();
  if (tab !== "Me") return;
  if (pe) return alert(pe.message);
  if (error) return alert(error.message);
  const input = (id, label, value, type = "text", need = "") => `<input id="${id}" type="${type}" placeholder="${label}" aria-label="${label}" value="${esc(value)}" ${need}>`;
  el("box").innerHTML = `<h2>My account</h2><form id="acct" class="card">${face(prof)}<label>Profile picture<input id="avatar" type="file" accept="image/*"></label>${input("myname", "Your name", prof.full_name, "text", "required maxlength=60")}<textarea id="mybio" maxlength="200" placeholder="A short bio about you">${esc(prof.bio)}</textarea><button class="go">Save account</button></form><h2>My business profile</h2><form id="biz">${input("trade", "Job, e.g. Tailor", w?.trade, "text", "required")}
    <select id="cty">${COUNTIES.map(c => `<option ${c === (w?.county || "Montserrado") ? "selected" : ""}>${c}</option>`).join("")}</select>
    ${input("community", "Community", w?.community, "text", "required")}<textarea id="bio" placeholder="About your work">${esc(w?.bio)}</textarea>
    ${input("price", "Starting price in LRD (optional)", w?.price_from, "number", 'min="0"')}${input("wa", "WhatsApp number (shown to everyone)", w?.whatsapp, "tel")}
    <button class="go">Save profile</button></form>
    ${w ? '<label>Add a work photo (up to 8)<input id="photo" type="file" accept="image/*"></label><div id="mine"></div>' : ""}
    <div class="card"><b>Support WorkNear</b><small>Orange Money: 076 086 32 84, Blessed F. Iboi. Donations don’t buy a badge or ranking.</small></div>${w ? `<div class="card"><b>Work location</b><small>Tap while you are at your workplace. Only an approximate point is saved.</small><button data-x="setloc">Save my work location</button><button data-x="clearloc">Remove location</button></div><button data-x="share" data-id="${me.id}">Share my profile</button>` : ""}<button data-f="open">Send feedback</button><button id="logout">Log out</button><button data-n="delete">Delete my account</button>`;
  el("acct").onsubmit = e => { e.preventDefault(); saveAccount(prof.avatar); };
  el("logout").onclick = () => db.auth.signOut();
  el("biz").onsubmit = async e => {
    e.preventDefault();
    const row = { trade: el("trade").value.trim(), county: el("cty").value, community: el("community").value.trim(), bio: el("bio").value.trim(), price_from: el("price").value || null, whatsapp: el("wa").value.trim() };
    let res = await db.from("workers").update(row).eq("id", me.id).select("id");
    if (!res.error && !res.data.length) res = await db.from("workers").insert({ id: me.id, ...row });
    if (res.error) return alert(res.error.message);
    alert("Profile saved"); await load(); account();
  };
  if (!w) return;
  const mine = workers.find(x => x.id === me.id)?.photos || [];
  el("mine").innerHTML = mine.map(p => `${pics([p])}<button data-act="unphoto" data-id="${p.id}" data-path="${esc(p.path)}">Remove this photo</button>`).join("");
  el("photo").onchange = async () => {
    const file = el("photo").files[0];
    if (!file) return;
    if (mine.length >= 8) return alert("You already have 8 photos.");
    try {
      const blob = await shrink(file, prof.full_name || "WorkNear");
      const path = `${me.id}/${Date.now()}.jpg`;
      let res = await db.storage.from("work").upload(path, blob, { contentType: "image/jpeg" });
      if (!res.error) res = await db.from("work_photos").insert({ worker_id: me.id, path });
      if (res.error) throw res.error;
      await load(); account();
    } catch (err) { alert(err.message); }
  };
}
async function saveAccount(old) {
  try {
    const row = { full_name: el("myname").value.trim(), bio: el("mybio").value.trim() }, file = el("avatar").files[0];
    if (file) {
      const img = await createImageBitmap(file), side = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = c.height = 400;
      c.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 400, 400);
      const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.8));
      row.avatar = `${me.id}/avatar-${Date.now()}.jpg`;
      const up = await db.storage.from("work").upload(row.avatar, blob, { contentType: "image/jpeg" });
      if (up.error) throw up.error;
    }
    const { error } = await db.from("profiles").update(row).eq("id", me.id);
    if (error) throw error;
    if (row.avatar && old) await db.storage.from("work").remove([old]);
    alert("Account saved"); await load(); account();
  } catch (err) { alert(err.message); }
}
// Smaller copy with the worker's name written into the picture
async function shrink(file, name) {
  const img = await createImageBitmap(file), scale = Math.min(1, 1000 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = img.width * scale; c.height = img.height * scale;
  const x = c.getContext("2d");
  x.drawImage(img, 0, 0, c.width, c.height);
  x.font = `bold ${Math.round(c.width / 22)}px sans-serif`; x.textAlign = "right";
  x.fillStyle = "#fff"; x.strokeStyle = "#000"; x.lineWidth = 3;
  for (const draw of ["strokeText", "fillText"]) x[draw](`WorkNear, ${name}`, c.width - 12, c.height - 14);
  return new Promise(done => c.toBlob(done, "image/jpeg", 0.75));
}
document.addEventListener("click", e => {
  const t = e.target.closest("[data-tab]"), w = e.target.closest("[data-worker]");
  if (t) { tab = t.dataset.tab; render(); }
  else if (w) profile(w.dataset.worker);
  else if (e.target.matches(".photos img")) { el("full").innerHTML = `<img src="${e.target.src}" alt="Work sample" draggable="false"><button>Close</button>`; el("full").hidden = false; }
  else if (e.target.closest("#full button")) el("full").hidden = true;
});
document.addEventListener("contextmenu", e => { if (e.target.tagName === "IMG") e.preventDefault(); });
