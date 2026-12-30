const bios = {};
const act = (name, id, label) => `<button data-act="${name}" data-id="${id}">${label}</button>`;
const names = async ids => Object.fromEntries(((await db.from("profiles").select("id,full_name,bio").in("id", ids)).data || []).map(p => { if (p.bio) bios[p.id] = p.bio; return [p.id, p.full_name]; }));
const done = error => { if (error) alert(error.message); return !error; };

// Booking form, reviews and report button on a worker's profile
async function extras(w) {
  const { data } = await db.from("worker_reviews").select("*").eq("worker_id", w.id);
  const box = el("extra");
  if (!box) return;
  const today = new Date().toLocaleDateString("en-CA");
  box.innerHTML = (w.id === me.id ? "" : `<form id="book" class="card"><b>Book an appointment</b><input id="day" type="date" min="${today}" required aria-label="Date"><textarea id="need" required maxlength="500" placeholder="What do you need done?"></textarea><button class="go">Send request</button></form>`)
    + `<h3>Reviews</h3>${(data || []).map(r => `<div class="card">${"★".repeat(r.stars)}<small>${esc(r.comment)}</small></div>`).join("") || "<p>No reviews yet.</p>"}`
    + (w.id === me.id ? "" : act("report", w.id, "Report this worker"));
  if (el("book")) el("book").onsubmit = async e => {
    e.preventDefault();
    const { error } = await db.from("bookings").insert({ worker_id: w.id, visit_date: el("day").value, details: el("need").value.trim() });
    if (done(error)) { tab = "Bookings"; render(); }
  };
}

async function bookings() {
  el("box").innerHTML = "<h2>Bookings</h2><p>Loading…</p>";
  const [b, r] = await Promise.all([
    db.from("bookings").select("*").or(`client_id.eq.${me.id},worker_id.eq.${me.id}`).order("id", { ascending: false }),
    db.from("reviews").select("booking_id")]);
  if (!done(b.error || r.error)) return;
  const who = await names(b.data.flatMap(x => [x.client_id, x.worker_id]));
  if (tab !== "Bookings") return;
  const rated = new Set(r.data.map(x => x.booking_id));
  el("box").innerHTML = "<h2>Bookings</h2>" + (b.data.map(x => {
    const mine = x.worker_id === me.id;
    let actions = "";
    if (mine && x.status === "pending") actions = act("accepted", x.id, "Accept") + act("declined", x.id, "Decline");
    if (mine && x.status === "accepted") actions = act("completed", x.id, "Mark job completed");
    if (!mine && x.status === "completed" && !rated.has(x.id)) actions = `<select id="s${x.id}" aria-label="Stars"><option value="">Choose stars</option>${[5,4,3,2,1].map(n => `<option>${n}</option>`).join("")}</select><input id="c${x.id}" maxlength="300" placeholder="Your review">${act("review", x.id, "Send review")}`;
    return `<div class="card"><b>${mine ? "From " + esc(who[x.client_id]) : "With " + esc(who[x.worker_id])}</b><small>${esc(x.visit_date)}, ${x.status}</small>${mine && bios[x.client_id] ? `<small>About them: ${esc(bios[x.client_id])}</small>` : ""}<p>${esc(x.details)}</p>${actions}</div>`;
  }).join("") || "<p>No bookings yet.</p>");
}

async function admin() {
  el("box").innerHTML = "<h2>Admin</h2><p>Loading…</p>";
  const [w, r] = await Promise.all([db.from("workers").select("*"), db.from("reports").select("*").order("id")]);
  if (!done(w.error || r.error)) return;
  const who = await names(w.data.map(x => x.id));
  if (tab !== "Admin") return;
  const { data: n } = await db.rpc("admin_stats");
  if (tab !== "Admin") return;
  const stats = Object.fromEntries(workers.map(x => [x.id, x]));
  el("box").innerHTML = `<h2>Admin</h2><div class="stats">${[[n?.users, "Users"], [n?.today, "Active, 24 hours"], [n?.week, "Active, 7 days"], [w.data.length, "Workers"], [r.data.length, "Open reports"]].map(s => `<div><b>${s[0] ?? "?"}</b>${s[1]}</div>`).join("")}</div><h3>Reports</h3>`
    + (r.data.map(x => `<div class="card"><b>${esc(who[x.worker_id])}</b><p>${esc(x.reason)}</p>${act("dismiss", x.id, "Dismiss")}</div>`).join("") || "<p>No reports.</p>")
    + "<h3>Workers</h3>" + w.data.map(x => `<div class="card"><b>${esc(who[x.id])}</b><small>${esc(x.trade)}, ${stats[x.id]?.jobs ?? 0} jobs, rating ${stats[x.id]?.rating ?? "none"}${x.suspended ? ", SUSPENDED" : ""}</small>
      <button data-act="set" data-id="${x.id}" data-v="${!x.verified}" data-s="${x.suspended}">${x.verified ? "Remove badge" : "Give blue badge"}</button>
      <button data-act="set" data-id="${x.id}" data-v="${x.suspended ? x.verified : false}" data-s="${!x.suspended}">${x.suspended ? "Restore" : "Suspend"}</button></div>`).join("");
  adminExtras();
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const { act: a, id, path, v, s } = b.dataset;
  if (["accepted", "declined", "completed"].includes(a)) {
    if (done((await db.from("bookings").update({ status: a }).eq("id", id)).error)) { await load(); bookings(); }
  } else if (a === "review") {
    const stars = Number(el("s" + id).value);
    if (!stars) return alert("Choose your stars first.");
    if (done((await db.from("reviews").insert({ booking_id: Number(id), stars, comment: el("c" + id).value.trim() })).error)) { await load(); bookings(); }
  } else if (a === "report") {
    const reason = prompt("What is wrong?")?.trim();
    if (reason && done((await db.from("reports").insert({ worker_id: id, reason })).error)) alert("Report sent.");
  } else if (a === "unphoto") {
    if (!confirm("Remove this photo?")) return;
    if (!done((await db.from("work_photos").delete().eq("id", id)).error)) return;
    done((await db.storage.from("work").remove([path])).error);
    await load(); account();
  } else if (a === "dismiss") {
    if (done((await db.from("reports").delete().eq("id", id)).error)) admin();
  } else if (a === "set") {
    if (!confirm("Are you sure?")) return;
    if (done((await db.rpc("admin_set_worker", { w: id, is_verified: v === "true", is_suspended: s === "true" })).error)) { await load(); admin(); }
  }
});
