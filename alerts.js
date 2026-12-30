ICONS.Jobs = "M4 8h16v12H4zM9 8V5h6v3";
let bellTimer, recorder, voiceBlob;

async function ring() {
  if (!me || document.hidden) return;
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("read", false);
  el("bell").innerHTML = svg("M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4") + (count ? `<span>${count > 9 ? "9+" : count}</span>` : "");
}
function startBell() { el("bell").hidden = false; ring(); clearInterval(bellTimer); bellTimer = setInterval(ring, 45000); }
function stopBell() { clearInterval(bellTimer); el("bell").hidden = true; }

async function alertsTab() {
  const { data, error } = await db.from("notifications").select("*").order("id", { ascending: false }).limit(40);
  if (!done(error) || tab !== "Alerts") return;
  el("box").innerHTML = "<h2>Notifications</h2>" + (data.map(n => `<div class="card ${n.read ? "" : "new"}">${esc(n.message)}<small>${new Date(n.created_at).toLocaleString()}</small></div>`).join("") || "<p>Nothing new yet.</p>");
  await db.from("notifications").update({ read: true }).eq("read", false);
  ring();
}

async function jobsTab() {
  voiceBlob = null;
  const [j, r] = await Promise.all([db.from("jobs").select("*").order("id", { ascending: false }).limit(30), db.from("replies").select("*")]);
  if (!done(j.error || r.error)) return;
  const who = await names([...j.data.map(x => x.client_id), ...r.data.map(x => x.worker_id)]);
  if (tab !== "Jobs") return;
  const trades = [...new Set(workers.map(w => w.trade.trim().toLowerCase()))].sort();
  el("box").innerHTML = `<h2>What you looking for?</h2><form id="job" class="card">
    <select id="jtrade" required aria-label="Worker type"><option value="">Choose a worker</option>${trades.map(t => `<option>${esc(t)}</option>`).join("")}</select>
    <select id="jcounty" aria-label="County">${COUNTIES.map(c => `<option ${c === "Montserrado" ? "selected" : ""}>${c}</option>`).join("")}</select>
    <textarea id="jtext" required maxlength="500" placeholder="Tell us the work you want done"></textarea>
    <button type="button" data-n="record">Record voice note (30 seconds)</button><div id="jplay"></div>
    <button class="go">Send to workers</button></form>` + j.data.map(x => {
    const mine = x.client_id === me.id, answers = r.data.filter(a => a.job_id === x.id);
    const action = mine
      ? (answers.map(a => `<button data-worker="${a.worker_id}">${esc(who[a.worker_id])} can do it</button>`).join("") || "<small>No answer yet. Check back small small.</small>") + `<button data-n="close" data-id="${x.id}">Remove request</button>`
      : answers.some(a => a.worker_id === me.id) ? "<small>You told them you can do it.</small>" : `<button class="go" data-n="reply" data-id="${x.id}">I can do it</button>`;
    return `<div class="card"><b>${esc(x.trade)} wanted in ${esc(x.county)}</b><small>${mine ? "Your request" : "From " + esc(who[x.client_id])}</small><p>${esc(x.details)}</p>${x.voice ? `<button data-n="play" data-path="${esc(x.voice)}">Play voice note</button>` : ""}${action}</div>`;
  }).join("");
  el("job").onsubmit = async e => {
    e.preventDefault();
    if (recorder?.state === "recording") return alert("Stop the recording first.");
    let voice = null;
    if (voiceBlob) {
      const type = voiceBlob.type.split(";")[0];
      voice = `${me.id}/${Date.now()}.${type === "audio/mp4" ? "m4a" : "webm"}`;
      if (!done((await db.storage.from("voice").upload(voice, voiceBlob, { contentType: type })).error)) return;
    }
    const { error } = await db.from("jobs").insert({ trade: el("jtrade").value, county: el("jcounty").value, details: el("jtext").value.trim(), voice });
    if (done(error)) { alert("Sent. We will tell you when a worker answers."); jobsTab(); }
  };
}

async function record(button) {
  if (recorder?.state === "recording") return recorder.stop();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const parts = [];
    recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
    recorder.ondataavailable = e => parts.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      voiceBlob = new Blob(parts, { type: recorder.mimeType });
      button.textContent = "Record again";
      if (el("jplay")) el("jplay").innerHTML = `<audio controls src="${URL.createObjectURL(voiceBlob)}"></audio>`;
    };
    recorder.start();
    button.textContent = "Stop recording";
    const current = recorder;
    setTimeout(() => { if (current.state === "recording") current.stop(); }, 30000);
  } catch { alert("Allow the microphone to record a voice note."); }
}

function noticeForm() {
  el("box").querySelector(".stats").insertAdjacentHTML("afterend", `<form id="notice" class="card"><b>Send a notification</b>
    <select id="nwho" aria-label="Send to"><option value="">Choose who gets it</option><option value="all">All users</option><option value="workers">All workers</option><option value="some">People I search for</option></select>
    <input id="nfind" placeholder="Type a name" hidden><div id="nlist"></div>
    <textarea id="nmsg" required maxlength="300" placeholder="Your message"></textarea><button class="go">Send</button></form>`);
  el("nwho").onchange = () => { el("nfind").hidden = el("nwho").value !== "some"; el("nlist").innerHTML = ""; };
  el("nfind").onchange = async () => {
    const q = el("nfind").value.trim();
    if (!q) return;
    const { data, error } = await db.from("profiles").select("id,full_name").ilike("full_name", `%${q}%`).limit(10);
    if (done(error)) el("nlist").insertAdjacentHTML("beforeend", data.map(p => `<label><input type="checkbox" value="${p.id}"> ${esc(p.full_name)}</label><br>`).join("") || "<p>No one by that name.</p>");
  };
  el("notice").onsubmit = async e => {
    e.preventDefault();
    const audience = el("nwho").value, ids = [...el("nlist").querySelectorAll(":checked")].map(c => c.value);
    if (!audience || (audience === "some" && !ids.length)) return alert("Choose who gets it.");
    if (!confirm("Send this message?")) return;
    const { data, error } = await db.rpc("send_notice", { msg: el("nmsg").value.trim(), audience, ids });
    if (done(error)) { alert(`Sent to ${data} people`); el("nmsg").value = ""; }
  };
}

async function deleteAccount() {
  if (prompt("This removes your account for good. Type DELETE to continue.") !== "DELETE") return;
  if (ICONS.Admin) return alert("The admin account can’t be deleted here.");
  for (const bucket of ["work", "voice"]) {
    const { data, error } = await db.storage.from(bucket).list(me.id);
    if (!done(error)) return;
    if (data.length && !done((await db.storage.from(bucket).remove(data.map(f => `${me.id}/${f.name}`))).error)) return;
  }
  if (!done((await db.rpc("delete_me")).error)) return;
  await db.auth.signOut({ scope: "local" });
  alert("Your account is deleted.");
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-n]");
  if (!b) return;
  const { n, id, path } = b.dataset;
  if (n === "record") record(b);
  if (n === "delete") deleteAccount();
  if (n === "reply" && done((await db.from("replies").insert({ job_id: Number(id) })).error)) jobsTab();
  if (n === "close" && confirm("Remove this request?") && done((await db.from("jobs").delete().eq("id", id)).error)) jobsTab();
  if (n === "play") {
    const { data, error } = await db.storage.from("voice").createSignedUrl(path, 300);
    if (done(error)) b.outerHTML = `<audio controls autoplay src="${esc(data.signedUrl)}"></audio>`;
  }
});
document.addEventListener("visibilitychange", ring);
