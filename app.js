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

const field = (id, type, text, auto) =>
  `<input id="${id}" type="${type}" placeholder="${text}" aria-label="${text}" autocomplete="${auto}" required>`;
const link = (view, text) => `<button type="button" data-view="${view}">${text}</button>`;
const say = text => { $("msg").textContent = text; };

function show(view) {
  const signup = view === "signup", login = view === "login", forgot = view === "forgot", reset = view === "reset";
  const title = { login: "Welcome back", signup: "Join WorkNear", forgot: "Reset password", reset: "New password" }[view];
  $("box").innerHTML = `<h2>${title}</h2><form id="f">
    ${signup ? field("name", "text", "Full name", "name") : ""}
    ${reset ? "" : field("email", "email", "Email", "email")}
    ${forgot ? "" : field("pass", "password", "Password (8+ characters)", login ? "current-password" : "new-password")}
    ${login ? '<label><input type="checkbox" id="keep" checked>Remember me</label>' : ""}
    <button class="go">${{ login: "Log in", signup: "Create account", forgot: "Send reset link", reset: "Save password" }[view]}</button></form>
    ${login || signup ? '<button id="google">Continue with Google</button>' : ""}
    ${login ? link("forgot", "Forgot password?") + link("signup", "Create an account") : link("login", "Back to log in")}
    <p id="msg" role="status"></p>`;
  $("f").onsubmit = async e => {
    e.preventDefault();
    const email = $("email")?.value.trim(), password = $("pass")?.value;
    if (password !== undefined && !login && password.length < 8) return say("Use at least 8 characters.");
    if (login) localStorage.setItem("wn_remember", $("keep").checked ? "yes" : "no");
    say("Please wait…");
    const { data, error } =
      login ? await db.auth.signInWithPassword({ email, password }) :
      signup ? await db.auth.signUp({ email, password, options: { data: { full_name: $("name").value.trim() }, emailRedirectTo: home } }) :
      forgot ? await db.auth.resetPasswordForEmail(email, { redirectTo: home }) :
      await db.auth.updateUser({ password });
    if (error) return say(error.message);
    if (forgot) return say("If that email has an account, a reset link is on its way.");
    if (signup && !data.session) return say("Check your email to confirm your account.");
    if (reset) welcome(data.user);
  };
  if ($("google")) $("google").onclick = async () => {
    const { error } = await db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: home } });
    if (error) say(error.message);
  };
}

function welcome(user) {
  $("box").innerHTML = `<h2>You’re in</h2><p id="who"></p><p>Worker search and bookings come next.</p><button id="out">Log out</button>`;
  $("who").textContent = user.user_metadata.full_name || user.email;
  $("out").onclick = () => db.auth.signOut();
}

document.addEventListener("click", e => { const v = e.target.dataset.view; if (v) show(v); });
db.auth.onAuthStateChange((event, session) => {
  if (event === "PASSWORD_RECOVERY" || (recovering && event === "INITIAL_SESSION" && session)) show("reset");
  else if (event === "SIGNED_OUT") show("login");
  else if (event === "INITIAL_SESSION") session && !recovering ? welcome(session.user) : show("login");
  else if (event === "SIGNED_IN" && !recovering) welcome(session.user);
});

// Splash, install pop-up and service worker
setTimeout(() => { $("splash").hidden = true; }, 1500);
let prompt_;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); prompt_ = e; $("install").hidden = false; });
$("yes").onclick = async () => { $("install").hidden = true; await prompt_.prompt(); };
$("no").onclick = () => { $("install").hidden = true; };
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
