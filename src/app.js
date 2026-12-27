import { supabase } from "./supabase-client.js";
import { isSupabaseConfigured, isApiConfigured } from "./config.js";
import { api } from "./api.js";

const $ = (id) => document.getElementById(id);
const agentNames = [
  ["Management Agent", "Summarizes approved business activity."],
  ["Sales Agent", "Helps organize leads and follow-ups."],
  ["Customer Support Agent", "Drafts responses for human review."],
  ["Finance Agent", "Prepares financial summaries; no money movement."],
  ["Operations Agent", "Organizes tasks and schedules."],
  ["Marketing Agent", "Drafts campaigns and content."],
  ["Security Agent", "Highlights access and policy events."]
];
let user = null;
let workspaces = [];
let activeOrg = null;
let demoTasks = [
  { id: "d1", title: "Set up company workspace", status: "open" },
  { id: "d2", title: "Define first business workflow", status: "open" },
  { id: "d3", title: "Interview a potential customer", status: "open" }
];

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2800);
}
function escapeText(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
}
function setView(view) {
  document.querySelectorAll(".view").forEach(el => el.classList.add("hidden"));
  const target = $(`${view}View`);
  if (target) target.classList.remove("hidden");
  document.querySelectorAll(".nav-item").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.view === view)
  );
  $("pageTitle").textContent = ({overview:"Overview",tasks:"Tasks",agents:"AI Workforce",customers:"Customers",finance:"Finance",reports:"Reports",settings:"Settings"})[view] || "Overview";
}
function renderAgents() {
  $("agentGrid").innerHTML = agentNames.map(([name,desc]) =>
    `<article class="agent-card"><div class="agent-symbol">✧</div><h3>${escapeText(name)}</h3><p>${escapeText(desc)}</p><span class="tag">Planned</span></article>`
  ).join("");
}
function renderTasks(tasks) {
  const html = tasks.length ? tasks.map(task => `
    <div class="task-row">
      <div><strong>${escapeText(task.title)}</strong><small>${task.status === "completed" ? "Completed" : "Open"}</small></div>
      ${task.status === "completed" ? '<span class="tag">Done</span>' : `<button class="small-button" data-complete="${escapeText(task.id)}">Complete</button>`}
    </div>`).join("") : '<p class="muted">No tasks yet. Add the first one above.</p>';
  $("allTasks").innerHTML = html;
  $("recentTasks").innerHTML = tasks.slice(0, 4).map(t =>
    `<div class="task-row"><div><strong>${escapeText(t.title)}</strong><small>${t.status}</small></div></div>`
  ).join("") || '<p class="muted">No recent tasks.</p>';
  $("openTaskMetric").textContent = tasks.filter(t => t.status !== "completed").length;
  $("doneTaskMetric").textContent = tasks.filter(t => t.status === "completed").length;
  document.querySelectorAll("[data-complete]").forEach(btn => btn.addEventListener("click", () => completeTask(btn.dataset.complete)));
}
async function loadTasks() {
  if (user && activeOrg && isApiConfigured) {
    try {
      const result = await api.listTasks(activeOrg.id);
      renderTasks(result.tasks || []);
      return;
    } catch (error) { toast(error.message); }
  }
  renderTasks(demoTasks);
}
async function completeTask(id) {
  if (user && activeOrg && isApiConfigured) {
    try {
      await api.completeTask(id, activeOrg.id);
      await loadTasks();
      toast("Task completed.");
      return;
    } catch (error) { toast(error.message); return; }
  }
  demoTasks = demoTasks.map(t => t.id === id ? {...t, status:"completed"} : t);
  renderTasks(demoTasks);
}
async function addTask(event) {
  event.preventDefault();
  const title = $("taskTitle").value.trim();
  if (!title) return;
  if (user && activeOrg && isApiConfigured) {
    try {
      await api.createTask({ org_id: activeOrg.id, title });
      $("taskTitle").value = "";
      await loadTasks();
      toast("Task saved to your workspace.");
      return;
    } catch (error) { toast(error.message); return; }
  }
  demoTasks.unshift({id: crypto.randomUUID(), title, status:"open"});
  $("taskTitle").value = "";
  renderTasks(demoTasks);
  toast("Saved in this browser's demo session only.");
}
function renderWorkspaces() {
  const select = $("workspaceSelect");
  select.innerHTML = workspaces.map(w => `<option value="${w.id}">${escapeText(w.name)}</option>`).join("");
  if (activeOrg) select.value = activeOrg.id;
  $("workspacePanel").classList.toggle("hidden", !user || workspaces.length > 0);
}
async function refreshWorkspaces() {
  if (!user || !isApiConfigured) return;
  try {
    const result = await api.listWorkspaces();
    workspaces = result.workspaces || [];
    activeOrg = workspaces.find(w => w.id === activeOrg?.id) || workspaces[0] || null;
    renderWorkspaces();
    $("workspacePanel").classList.toggle("hidden", workspaces.length > 0);
    if (activeOrg) await loadTasks();
  } catch (error) { toast(error.message); }
}
async function createWorkspace() {
  const name = $("workspaceName").value.trim();
  const type = $("workspaceType").value;
  if (!name) return toast("Enter a workspace name.");
  if (!isApiConfigured) return toast("Connect the secure API before creating a cloud workspace.");
  try {
    const result = await api.createWorkspace({name, type});
    workspaces = [result.workspace, ...workspaces];
    activeOrg = result.workspace;
    renderWorkspaces();
    $("workspacePanel").classList.add("hidden");
    await loadTasks();
    toast("Workspace created.");
  } catch (error) { $("workspaceMessage").textContent = error.message; }
}
async function updateAuthUI() {
  $("authPanel").classList.toggle("hidden", !isSupabaseConfigured);
  $("authButton").textContent = user ? "Account" : "Sign in";
  $("signOutButton").classList.toggle("hidden", !user);
  $("signInButton").classList.toggle("hidden", !!user);
  $("signUpButton").classList.toggle("hidden", !!user);
  $("userLabel").textContent = user?.email || "Guest workspace";
  $("connectionLabel").textContent = user ? (isApiConfigured ? "Cloud connected" : "Auth connected") : "Demo mode";
  $("modeLabel").textContent = user ? (isApiConfigured ? "Cloud workspace" : "Auth only") : "Local demo";
  $("dbStatus").textContent = user && isApiConfigured ? "Connected" : "Demo only";
  if (user) await refreshWorkspaces();
}
async function signIn(signUp = false) {
  if (!supabase) return toast("Add Supabase settings in src/config.js first.");
  const email = $("emailInput").value.trim();
  const password = $("passwordInput").value;
  if (!email || password.length < 8) return toast("Enter a valid email and password (at least 8 characters).");
  const result = signUp
    ? await supabase.auth.signUp({email, password})
    : await supabase.auth.signInWithPassword({email, password});
  if (result.error) return toast(result.error.message);
  if (signUp && !result.data.session) $("authMessage").textContent = "Check your email to confirm your account, then sign in.";
  else toast(signUp ? "Account created." : "Signed in.");
}
document.querySelectorAll(".nav-item").forEach(btn => btn.addEventListener("click", () => setView(btn.dataset.view)));
document.querySelectorAll("[data-goto]").forEach(btn => btn.addEventListener("click", () => setView(btn.dataset.goto)));
$("taskForm").addEventListener("submit", addTask);
$("signInButton").addEventListener("click", () => signIn(false).catch(e => toast(e.message)));
$("signUpButton").addEventListener("click", () => signIn(true).catch(e => toast(e.message)));
$("signOutButton").addEventListener("click", async () => {
  if (supabase) await supabase.auth.signOut();
  user = null; workspaces = []; activeOrg = null; renderWorkspaces(); await updateAuthUI(); await loadTasks(); toast("Signed out.");
});
$("authButton").addEventListener("click", () => $("authPanel").classList.toggle("hidden"));
$("createWorkspaceButton").addEventListener("click", createWorkspace);
$("workspaceSelect").addEventListener("change", async e => {
  activeOrg = workspaces.find(w => w.id === e.target.value) || null;
  await loadTasks();
});
renderAgents();
renderTasks(demoTasks);
setView("overview");
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
if (supabase) {
  supabase.auth.getSession().then(({data}) => { user = data.session?.user || null; updateAuthUI(); });
  supabase.auth.onAuthStateChange((_event, session) => { user = session?.user || null; updateAuthUI(); });
} else {
  $("authMessage").textContent = "Demo mode: add Supabase URL and anon key in src/config.js to enable real accounts.";
  $("authPanel").classList.remove("hidden");
  $("signInButton").disabled = true;
  $("signUpButton").disabled = true;
}

// Owner page, and no login form after sign-in
document.head.insertAdjacentHTML("beforeend", "<style>body.signed-in #authPanel,body.signed-in #authButton{display:none}</style>");
document.querySelector(".nav").insertAdjacentHTML("beforeend", '<button class="nav-item hidden" id="ownerNav">★ <span>Owner</span></button>');
document.querySelector("footer").insertAdjacentHTML("beforebegin", '<section id="ownerView" class="view hidden"><div class="panel"><h2>Owner page</h2><p class="muted">Signed in as <b id="ownerEmail"></b></p><button class="button" id="ownerSignOut">Sign out</button></div></section>');
$("ownerNav").addEventListener("click", () => { setView("owner"); $("pageTitle").textContent = "Owner"; });
$("ownerSignOut").addEventListener("click", () => $("signOutButton").click());
supabase?.auth.onAuthStateChange((_event, session) => {
  const account = session?.user;
  const isOwner = account?.app_metadata?.role === "owner";
  document.body.classList.toggle("signed-in", !!account);
  $("ownerNav").classList.toggle("hidden", !isOwner);
  $("ownerEmail").textContent = account?.email || "";
  if (account) $("passwordInput").value = "";
  if (!isOwner && !$("ownerView").classList.contains("hidden")) setView("overview");
});
