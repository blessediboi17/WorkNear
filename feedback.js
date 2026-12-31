let adminFind = "";

// Admin: search a name to verify, then reports and feedback below
async function adminExtras() {
  const box = el("box");
  const title = [...box.querySelectorAll("h3")].find(h => h.textContent === "Workers");
  const cards = [];
  for (let n = title.nextElementSibling; n; n = n.nextElementSibling) cards.push(n);
  box.querySelector(".stats").after(title, ...cards);
  title.insertAdjacentHTML("afterend", '<input id="afind" type="search" placeholder="Search a worker by name" aria-label="Search a worker by name"><p id="ahint"></p>');
  const filter = () => {
    adminFind = el("afind").value;
    const q = adminFind.trim().toLowerCase();
    let found = 0;
    for (const c of cards) { c.hidden = !q || !c.querySelector("b").textContent.toLowerCase().includes(q); if (!c.hidden) found++; }
    el("ahint").textContent = !q ? "Type a name to verify or suspend." : found ? "" : "No worker has that name. They may not have saved a business profile.";
  };
  noticeForm();
  el("afind").value = adminFind;
  el("afind").oninput = filter;
  filter();
  const { data, error } = await db.from("feedback").select("*").order("id", { ascending: false }).limit(50);
  if (error || tab !== "Admin") return;
  const who = await names(data.map(f => f.user_id));
  if (tab !== "Admin" || el("fblist")) return;
  box.insertAdjacentHTML("beforeend", `<div id="fblist"><h3>Feedback</h3>${data.map(f => `<div class="card"><b>${esc(who[f.user_id])}</b><p>Likes: ${esc(f.liked) || "-"}</p><p>Improve: ${esc(f.improve) || "-"}</p></div>`).join("") || "<p>No feedback yet.</p>"}</div>`);
}

const wait = days => localStorage.setItem("wn_fb", Date.now() + days * 864e5);
function openFeedback() {
  if (el("fb")) return;
  document.body.insertAdjacentHTML("beforeend", `<div id="fb"><form class="card"><h3>Help make WorkNear better</h3>
    <textarea id="fliked" maxlength="500" placeholder="What do you like about this app?"></textarea>
    <textarea id="fimprove" maxlength="500" placeholder="What should we add or fix?"></textarea>
    <button class="go">Send</button><button type="button" id="fskip">Maybe later</button></form></div>`);
  el("fskip").onclick = () => { wait(7); el("fb").remove(); };
  el("fb").querySelector("form").onsubmit = async e => {
    e.preventDefault();
    const liked = el("fliked").value.trim(), improve = el("fimprove").value.trim();
    if (!liked && !improve) return alert("Write something first.");
    const { error } = await db.from("feedback").insert({ liked, improve });
    if (error) return alert(error.message);
    wait(60); el("fb").remove(); alert("Thank you for your feedback");
  };
}
// Ask after one minute of use, and never over a form someone is filling in
function askLater() {
  if (Date.now() < Number(localStorage.getItem("wn_fb") || 0)) return;
  setTimeout(() => { if (me && tab === "Home" && !document.hidden) openFeedback(); }, 60000);
}
document.addEventListener("click", e => { if (e.target.closest("[data-f]")) openFeedback(); });

// iPhone and iPad have no install box, so show the steps
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
if (ios && !navigator.standalone && !localStorage.getItem("wn_ios")) {
  const bar = document.getElementById("install");
  bar.querySelector("b").textContent = "Install on iPhone: open in Safari, tap Share, then Add to Home Screen.";
  document.getElementById("yes").hidden = true;
  document.getElementById("no").addEventListener("click", () => localStorage.setItem("wn_ios", "1"));
  bar.hidden = false;
}
