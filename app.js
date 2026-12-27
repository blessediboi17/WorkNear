const $ = id => document.getElementById(id);
const recovering = location.hash.includes("type=recovery");

// Remember me: keep the session after closing (localStorage) or only for this visit (sessionStorage)
const storage = {
  getItem: k => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem: (k, v) => {
    const keep = localStorage.getItem("wn_remember") !== "no";
    (keep ? sessionStorage : localStorage).removeItem(k);
    (keep ? localStorage : sessionStorage).setItem(k, v);
  },
  removeItem: k => { localStorage.removeItem(k); sessionStorage.removeItem(k); }
};
const db = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage } });
const home = location.origin + "/";

// Sliding wall: shows wall1.jpg to wall6.jpg, or a plain colour if a photo is missing
const colors = ["#e0338a", "#0f9d76", "#2872d9", "#7a3ff2", "#d96a10", "#a2602c"];
$("wall").innerHTML = [0, 1, 2].map(c => {
  const tiles = [0, 1, 2, 3, 4, 5, 6, 7].map(k => {
    const n = (c * 2 + k) % 6;
    return `<p style="--c:${colors[n]};background-image:url(wall${n + 1}.jpg)"></p>`;
  }).join("");
  return `<div>${tiles + tiles}</div>`;
}).join("");

const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg>`;
const PATH = { name: "M12 4a4 4 0 100 8 4 4 0 000-8zM4 21c1-8 15-8 16 0", email: "M3 6h18v12H3zM3 7l9 7 9-7", pass: "M5 11h14v10H5zM8 11V7a4 4 0 018 0v4", eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z", safe: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z" };
const field = (id, type, text, auto) =>
  `<div class="field">${ic(PATH[id])}<input id="${id}" type="${type}" placeholder="${text}" aria-label="${text}" autocomplete="${auto}" required>${id === "pass" ? `<button type="button" id="peek" aria-label="Show password">${ic(PATH.eye)}</button>` : ""}</div>`;
const link = (view, text) => `<button type="button" class="link" data-view="${view}">${text}</button>`;
const agree = '<label class="agree"><input type="checkbox" id="agree" required><span>I am 18 or older and I accept the <a href="legal.html#terms" target="_blank">Terms</a>, <a href="legal.html#privacy" target="_blank">Privacy Notice</a> and <a href="legal.html#cookies" target="_blank">Cookie Notice</a>.</span></label>';
const say = text => { $("msg").textContent = text; };

function show(view) {
  const signup = view === "signup", login = view === "login", forgot = view === "forgot", reset = view === "reset";
  const title = { login: "Welcome back", signup: "Create your account", forgot: "Reset password", reset: "New password" }[view];
  $("box").innerHTML = `<img class="logo" src="icon-192.png" alt="WorkNear"><h2>${title}</h2>
    ${login || signup ? `<div class="tabs"><button data-view="login" class="${login ? "on" : ""}">Log in</button><button data-view="signup" class="${signup ? "on" : ""}">Sign up</button></div>` : ""}
    <form id="f">${signup ? field("name", "text", "Full name", "name") : ""}
    ${reset ? "" : field("email", "email", "Email", "email")}
    ${forgot ? "" : field("pass", "password", "Password (8+ characters)", login ? "current-password" : "new-password")}
    ${login ? '<label><input type="checkbox" id="keep" checked> Remember me</label>' : ""}${signup ? agree : ""}
    <button class="go">${{ login: "Log in", signup: "Create account", forgot: "Send reset link", reset: "Save password" }[view]}</button></form>
    ${login || signup ? '<button id="google"><img class="g" src="google.png" alt="" onerror="this.remove()">Continue with Google</button>' : ""}
    ${login ? link("forgot", "Forgot password?") : forgot || reset ? link("login", "Back to log in") : ""}
    <p id="msg" role="status"></p><p class="safe">${ic(PATH.safe)} Passwords are handled securely by Supabase</p>`;
  if ($("peek")) $("peek").onclick = () => { $("pass").type = $("pass").type === "password" ? "text" : "password"; };
  $("f").onsubmit = async e => {
    e.preventDefault();
    const email = $("email")?.value.trim(), password = $("pass")?.value;
    if (password !== undefined && !login && password.length < 8) return say("Use at least 8 characters.");
    if (login) localStorage.setItem("wn_remember", $("keep").checked ? "yes" : "no");
    say("Please wait…");
    const { data, error } =
      login ? await db.auth.signInWithPassword({ email, password }) :
      signup ? await db.auth.signUp({ email, password, options: { data: { full_name: $("name").value.trim(), accepted: true }, emailRedirectTo: home } }) :
      forgot ? await db.auth.resetPasswordForEmail(email, { redirectTo: home }) :
      await db.auth.updateUser({ password });
    if (error) return say(error.message === "Invalid login credentials" ? "Wrong email or password. No account yet? Tap Sign up." : error.message);
    if (forgot) return say("If that email has an account, a reset link is on its way.");
    if (signup && !data.session) return say("Check your email to confirm your account.");
    if (reset) gate(data.user);
  };
  if ($("google")) $("google").onclick = async () => {
    const { error } = await db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: home } });
    if (error) say(error.message);
  };
}

// Nobody gets in until their account is created and the terms are accepted
async function gate(user) {
  if (me?.id === user.id) return;
  const { data, error } = await db.from("profiles").select("accepted_at").eq("id", user.id).single();
  if (error) return say(error.message);
  if (data.accepted_at) return startApp(user);
  if (user.user_metadata.accepted && !(await db.rpc("accept_terms")).error) return startApp(user);
  $("box").innerHTML = `<img class="logo" src="icon-192.png" alt="WorkNear"><h2>Finish creating your account</h2><form id="f">${agree}<button class="go">Create my account</button></form><button id="cancel">Cancel</button><p id="msg" role="status"></p>`;
  $("cancel").onclick = () => db.auth.signOut();
  $("f").onsubmit = async e => {
    e.preventDefault();
    const res = await db.rpc("accept_terms");
    if (res.error) return say(res.error.message);
    startApp(user);
  };
}

document.addEventListener("click", e => { const v = e.target.closest("[data-view]")?.dataset.view; if (v) show(v); });
db.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY" || (recovering && event === "INITIAL_SESSION" && session)) show("reset");
  else if (event === "SIGNED_OUT") { leaveApp(); show("login"); }
  else if (event === "INITIAL_SESSION") session && !recovering ? setTimeout(() => gate(session.user)) : show("login");
  else if (event === "SIGNED_IN" && !recovering) setTimeout(() => gate(session.user));
});

// Splash, install pop-up and service worker
setTimeout(() => { $("splash").hidden = true; }, 1500);
let prompt_;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); prompt_ = e; $("install").hidden = false; });
$("yes").onclick = async () => { $("install").hidden = true; await prompt_.prompt(); };
$("no").onclick = () => { $("install").hidden = true; };
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
