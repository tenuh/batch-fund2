// Copy the Legacy anon key from Supabase Dashboard > Settings > API > Legacy API keys > anon - public.
const SUPABASE_URL = "https://wurdohjrxkdymumvsnqx.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind1cmRvaGpyeGtkeW11bXZzbnF4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2NzM5MjUsImV4cCI6MjExMDI0OTkyNX0.-zqJVi8VRdVJwiAIVZlGthAzm9OobL_aZUFNRnaR7Zk";
const isValidProjectUrl = /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(SUPABASE_URL);
const isLegacyAnonKey = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(SUPABASE_KEY);
const hasSupabaseLibrary = Boolean(window.supabase && typeof window.supabase.createClient === "function");
const configured = isValidProjectUrl && isLegacyAnonKey && hasSupabaseLibrary;
let supabaseClient = null;

if (!isValidProjectUrl || !isLegacyAnonKey) {
  console.error("Supabase is not configured. Set SUPABASE_URL to your project URL and replace SUPABASE_KEY with the Legacy anon public key.");
}
if (!hasSupabaseLibrary) {
  console.error("Supabase client library did not load. Check the @supabase/supabase-js@2 CDN script in index.html.");
}
if (configured) {
  try {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  } catch (error) {
    console.error("Could not initialize the Supabase client:", error);
  }
}

const SESSION_KEY = "batchFundSession";
const ADMIN_ACCOUNTS_KEY = "batchFundAdmins";
const DEFAULT_ADMIN = { username: "chethana", password: "chethana1234" };
const DEFAULT_STUDENT = { username: "student", password: "student123" };
const loginScreen = document.getElementById("loginScreen");
const app = document.getElementById("app");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const appMessage = document.getElementById("appMessage");
const state = { session: null, income: [], expenses: [], ideas: [], updates: [], fundGoal: 0 };

function getAdmins() {
  try {
    const saved = JSON.parse(localStorage.getItem(ADMIN_ACCOUNTS_KEY) || "null");
    if (Array.isArray(saved) && saved.length) return saved;
  } catch (error) {
    console.error("Could not read saved admin accounts:", error);
  }
  return [DEFAULT_ADMIN];
}

function saveAdmins(admins) {
  localStorage.setItem(ADMIN_ACCOUNTS_KEY, JSON.stringify(admins));
}

function setMessage(element, message, type) {
  element.textContent = message || "";
  element.className = `message${type ? ` ${type}` : ""}${element === appMessage ? " app-message" : ""}`;
}

function requireAdmin() {
  if (state.session && state.session.role === "admin") return true;
  setMessage(appMessage, "Only Admin Can Do This", "error");
  return false;
}

function formatMoney(value) {
  return `Rs. ${Number(value || 0).toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function escapeText(value) {
  return String(value == null ? "" : value);
}

function createCell(text, className) {
  const cell = document.createElement("td");
  if (className) cell.className = className;
  cell.textContent = escapeText(text);
  return cell;
}

function createEmpty(message) {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  empty.textContent = message;
  return empty;
}

function renderTable(container, headers, rows, emptyMessage) {
  container.replaceChildren();
  if (!rows.length) {
    container.append(createEmpty(emptyMessage));
    return;
  }
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  headers.forEach((header) => {
    const th = document.createElement("th");
    th.textContent = header;
    headRow.append(th);
  });
  thead.append(headRow);
  const tbody = document.createElement("tbody");
  rows.forEach((row) => tbody.append(row));
  table.append(thead, tbody);
  container.append(table);
}

function createActionButton(label, action, danger) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `button button-small ${danger ? "button-danger" : "button-quiet"}`;
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

function openPage(pageName) {
  if (pageName === "settings" && !requireAdmin()) return;
  document.querySelectorAll(".page").forEach((page) => {
    page.hidden = page.id !== `page-${pageName}`;
  });
  document.querySelectorAll(".tab").forEach((tab) => {
    const active = tab.dataset.page === pageName;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-current", active ? "page" : "false");
  });
  setMessage(appMessage, "");
}

function showApp(session) {
  state.session = session;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  loginScreen.hidden = true;
  app.hidden = false;
  const isAdmin = session.role === "admin";
  document.getElementById("roleBadge").textContent = isAdmin ? "Admin" : "Student";
  document.getElementById("roleBadge").className = `role-badge ${isAdmin ? "admin" : "student"}`;
  document.getElementById("settingsTab").hidden = !isAdmin;
  document.querySelectorAll(".admin-only").forEach((form) => { form.hidden = !isAdmin; });
  document.getElementById("setupNotice").hidden = configured;
  document.querySelectorAll(".page").forEach((page) => { page.hidden = page.id !== "page-dashboard"; });
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.page === "dashboard");
    tab.setAttribute("aria-current", tab.dataset.page === "dashboard" ? "page" : "false");
  });
  setMessage(appMessage, "");
  loadAll();
}

function showLogin() {
  state.session = null;
  localStorage.removeItem(SESSION_KEY);
  app.hidden = true;
  loginScreen.hidden = false;
  loginForm.reset();
  setMessage(loginMessage, "");
}

async function loadTable(tableName) {
  if (!configured || !supabaseClient) {
    throw new Error("Configure your Supabase URL and anon key in script.js first.");
  }
  const { data, error } = await supabaseClient.from(tableName).select("*");
  if (error) {
    console.error(`Supabase error loading table "${tableName}":`, error);
    throw error;
  }
  return data || [];
}

async function loadIncome() {
  state.income = await loadTable("income");
  renderIncome();
  renderDashboard();
}

async function loadExpenses() {
  state.expenses = await loadTable("expenses");
  renderExpenses();
  renderDashboard();
}

async function loadIdeas() {
  state.ideas = await loadTable("ideas");
  renderIdeas();
}

async function loadUpdates() {
  state.updates = await loadTable("updates");
  renderUpdates();
}

async function loadFundGoal() {
  if (!configured || !supabaseClient) {
    throw new Error("Configure your Supabase URL and anon key in script.js first.");
  }
  const { data, error } = await supabaseClient.from("settings").select("*").eq("id", "fund_goal").maybeSingle();
  if (error) {
    console.error('Supabase error loading table "settings":', error);
    throw error;
  }
  state.fundGoal = Math.max(0, Number(data && data.value || 0));
  document.querySelector('#goalForm [name="goal"]').value = state.fundGoal ? String(state.fundGoal) : "";
  renderDashboard();
}

async function loadAll() {
  const results = await Promise.allSettled([loadIncome(), loadExpenses(), loadIdeas(), loadUpdates(), loadFundGoal()]);
  const failed = results.filter((result) => result.status === "rejected");
  if (failed.length) {
    console.error("Supabase data loading failed:", failed.map((result) => result.reason));
    setMessage(appMessage, `Could not load ${failed.length} section(s). Check your Supabase settings, tables and access policies.`, "error");
  }
}

function renderDashboard() {
  const collected = state.income.reduce((total, item) => total + Number(item.amount || 0), 0);
  const spent = state.expenses.reduce((total, item) => total + Number(item.amount || 0), 0);
  document.getElementById("totalCollected").textContent = formatMoney(collected);
  document.getElementById("totalSpent").textContent = formatMoney(spent);
  document.getElementById("balance").textContent = formatMoney(collected - spent);
  const goal = state.fundGoal;
  const progress = goal ? Math.min(100, Math.round((collected / goal) * 100)) : 0;
  document.getElementById("goalTitle").textContent = `${formatMoney(goal)} goal`;
  document.getElementById("goalPercent").textContent = `${progress}%`;
  document.getElementById("goalProgress").style.width = `${progress}%`;
  const progressBar = document.querySelector(".progress-track");
  progressBar.setAttribute("aria-valuenow", String(progress));
  document.getElementById("goalCaption").textContent = goal
    ? `${formatMoney(collected)} collected of ${formatMoney(goal)}`
    : "Set a goal in Admin Settings.";

  const transactions = [
    ...state.income.map((item) => ({ date: item.date, title: item.source, detail: "Income", amount: Number(item.amount), id: item.id })),
    ...state.expenses.map((item) => ({ date: item.date, title: item.title, detail: "Expense", amount: -Number(item.amount), id: item.id })),
  ].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 5);
  const rows = transactions.map((item) => {
    const row = document.createElement("tr");
    row.append(createCell(formatDate(item.date)), createCell(item.title || "—"), createCell(item.detail), createCell(formatMoney(Math.abs(item.amount)), "amount"));
    row.lastChild.style.color = item.amount < 0 ? "var(--red)" : "var(--green)";
    return row;
  });
  renderTable(document.getElementById("recentTransactions"), ["Date", "Description", "Type", "Amount"], rows, "No transactions have been recorded yet.");
}

function renderIncome() {
  const isAdmin = state.session && state.session.role === "admin";
  const rows = state.income.slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).map((item) => {
    const row = document.createElement("tr");
    row.append(createCell(formatDate(item.date)), createCell(item.source), createCell(item.note || "—"), createCell(formatMoney(item.amount), "amount"));
    if (isAdmin) {
      const actions = document.createElement("td");
      actions.className = "row-actions";
      actions.append(createActionButton("Edit", () => editRecord("income", item), false), createActionButton("Delete", () => deleteRecord("income", item.id), true));
      row.append(actions);
    }
    return row;
  });
  renderTable(document.getElementById("incomeList"), isAdmin ? ["Date", "Source", "Note", "Amount", "Actions"] : ["Date", "Source", "Note", "Amount"], rows, "No income recorded yet.");
}

function renderExpenses() {
  const isAdmin = state.session && state.session.role === "admin";
  const rows = state.expenses.slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))).map((item) => {
    const row = document.createElement("tr");
    row.append(createCell(formatDate(item.date)), createCell(item.title), createCell(item.reason), createCell(formatMoney(item.amount), "amount"));
    const billCell = document.createElement("td");
    if (item.bill_url) {
      const link = document.createElement("a");
      link.href = item.bill_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "bill-link";
      link.textContent = "View bill";
      billCell.append(link);
    } else billCell.textContent = "—";
    row.append(billCell);
    if (isAdmin) {
      const actions = document.createElement("td");
      actions.className = "row-actions";
      actions.append(createActionButton("Edit", () => editRecord("expenses", item), false), createActionButton("Delete", () => deleteRecord("expenses", item.id), true));
      row.append(actions);
    }
    return row;
  });
  renderTable(document.getElementById("expenseList"), isAdmin ? ["Date", "Title", "Reason", "Amount", "Bill", "Actions"] : ["Date", "Title", "Reason", "Amount", "Bill"], rows, "No expenses recorded yet.");
}

function renderIdeas() {
  const container = document.getElementById("ideaList");
  container.replaceChildren();
  const isAdmin = state.session && state.session.role === "admin";
  const ideas = state.ideas.slice().sort((a, b) => Number(b.votes || 0) - Number(a.votes || 0));
  if (!ideas.length) {
    container.append(createEmpty("No ideas yet. Be the first to suggest one."));
    return;
  }
  ideas.forEach((idea) => {
    const card = document.createElement("article");
    card.className = "idea-card";
    const title = document.createElement("h2");
    title.textContent = escapeText(idea.title);
    const description = document.createElement("p");
    description.textContent = escapeText(idea.description);
    const meta = document.createElement("div");
    meta.className = "idea-meta";
    const votes = document.createElement("span");
    votes.className = "vote-count";
    votes.textContent = `${Number(idea.votes || 0)} vote${Number(idea.votes || 0) === 1 ? "" : "s"}`;
    const actions = document.createElement("div");
    actions.className = "row-actions";
    actions.append(createActionButton("▲ Vote", () => voteIdea(idea), false));
    if (isAdmin) actions.append(createActionButton("Delete", () => deleteRecord("ideas", idea.id), true));
    meta.append(votes, actions);
    card.append(title, description, meta);
    container.append(card);
  });
}

function renderUpdates() {
  const container = document.getElementById("updateList");
  container.replaceChildren();
  const isAdmin = state.session && state.session.role === "admin";
  const updates = state.updates.slice().sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  if (!updates.length) {
    container.append(createEmpty("No updates have been posted yet."));
    return;
  }
  updates.forEach((item) => {
    const entry = document.createElement("article");
    entry.className = "timeline-item";
    const date = document.createElement("time");
    date.textContent = formatDate(item.date);
    const title = document.createElement("h2");
    title.textContent = escapeText(item.title);
    const message = document.createElement("p");
    message.textContent = escapeText(item.message);
    entry.append(date, title, message);
    if (isAdmin) {
      const actions = document.createElement("div");
      actions.className = "row-actions";
      actions.append(createActionButton("Edit", () => editRecord("updates", item), false), createActionButton("Delete", () => deleteRecord("updates", item.id), true));
      entry.append(actions);
    }
    container.append(entry);
  });
}

function parseAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter an amount greater than zero.");
  return amount;
}

async function insertRecord(table, payload) {
  if (!requireAdmin()) return;
  if (!configured) throw new Error("Configure your Supabase URL and anon key in script.js first.");
  const { error } = await supabaseClient.from(table).insert([payload]);
  if (error) throw error;
  if (table === "income") await loadIncome();
  if (table === "expenses") await loadExpenses();
  if (table === "updates") await loadUpdates();
}

async function handleSubmit(form, handler, successMessage) {
  try {
    await handler(new FormData(form));
    form.reset();
    setMessage(appMessage, successMessage, "success");
  } catch (error) {
    console.error("Operation failed:", error);
    setMessage(appMessage, error.message || "The operation failed. Please try again.", "error");
  }
}

async function deleteRecord(table, id) {
  const canDeleteIdea = table === "ideas" && state.session && state.session.role === "admin";
  if (!canDeleteIdea && !requireAdmin()) return;
  if (!window.confirm("Delete this record? This cannot be undone.")) return;
  try {
    if (!configured) throw new Error("Configure your Supabase URL and anon key in script.js first.");
    const { error } = await supabaseClient.from(table).delete().eq("id", id);
    if (error) throw error;
    if (table === "income") await loadIncome();
    if (table === "expenses") await loadExpenses();
    if (table === "ideas") await loadIdeas();
    if (table === "updates") await loadUpdates();
    setMessage(appMessage, "Record deleted.", "success");
  } catch (error) {
    console.error("Delete failed:", error);
    setMessage(appMessage, error.message || "Could not delete the record.", "error");
  }
}

async function editRecord(table, item) {
  if (!requireAdmin()) return;
  const fields = {
    income: [
      ["amount", "Amount", item.amount], ["date", "Date (YYYY-MM-DD)", item.date],
      ["source", "Source", item.source], ["note", "Note", item.note || ""],
    ],
    expenses: [
      ["amount", "Amount", item.amount], ["date", "Date (YYYY-MM-DD)", item.date],
      ["title", "Title", item.title], ["reason", "Reason", item.reason],
      ["bill_url", "Bill photo URL", item.bill_url || ""],
    ],
    updates: [
      ["title", "Title", item.title], ["message", "Message", item.message], ["date", "Date (YYYY-MM-DD)", item.date],
    ],
  }[table];
  if (!fields) return;
  const changes = {};
  for (const [key, label, oldValue] of fields) {
    const value = window.prompt(label, String(oldValue == null ? "" : oldValue));
    if (value === null) return;
    changes[key] = value.trim();
  }
  try {
    if (table === "income" || table === "expenses") changes.amount = parseAmount(changes.amount);
    if ((table === "income" && !changes.source) || (table === "expenses" && (!changes.title || !changes.reason)) || (table === "updates" && (!changes.title || !changes.message || !changes.date))) {
      throw new Error("Please complete all required fields.");
    }
    if (table === "expenses" && changes.bill_url && !/^https?:\/\//i.test(changes.bill_url)) throw new Error("Bill URL must start with http:// or https://.");
    if (!configured) throw new Error("Configure your Supabase URL and anon key in script.js first.");
    const { error } = await supabaseClient.from(table).update(changes).eq("id", item.id);
    if (error) throw error;
    if (table === "income") await loadIncome();
    if (table === "expenses") await loadExpenses();
    if (table === "updates") await loadUpdates();
    setMessage(appMessage, "Record updated.", "success");
  } catch (error) {
    console.error("Update failed:", error);
    setMessage(appMessage, error.message || "Could not update the record.", "error");
  }
}

async function voteIdea(idea) {
  try {
    if (!configured) throw new Error("Configure your Supabase URL and anon key in script.js first.");
    const { error } = await supabaseClient.from("ideas").update({ votes: Number(idea.votes || 0) + 1 }).eq("id", idea.id);
    if (error) throw error;
    await loadIdeas();
    setMessage(appMessage, "Your vote has been recorded.", "success");
  } catch (error) {
    console.error("Voting failed:", error);
    setMessage(appMessage, error.message || "Could not record your vote.", "error");
  }
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(loginForm);
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  const admin = getAdmins().find((account) => account.username === username && account.password === password);
  if (admin) {
    showApp({ role: "admin", username });
    return;
  }
  if (username === DEFAULT_STUDENT.username && password === DEFAULT_STUDENT.password) {
    showApp({ role: "student", username });
    return;
  }
  setMessage(loginMessage, "Incorrect username or password.", "error");
});

document.getElementById("guestButton").addEventListener("click", () => {
  showApp({ role: "student", username: "guest", guest: true });
});
document.getElementById("logoutButton").addEventListener("click", showLogin);

document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => openPage(tab.dataset.page)));
document.querySelectorAll("[data-go]").forEach((link) => link.addEventListener("click", (event) => {
  event.preventDefault();
  openPage(link.dataset.go);
}));

document.getElementById("incomeForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  handleSubmit(form, async (data) => insertRecord("income", {
    amount: parseAmount(data.get("amount")),
    date: data.get("date"),
    source: String(data.get("source") || "").trim(),
    note: String(data.get("note") || "").trim(),
  }), "Income added.");
});

document.getElementById("expenseForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  handleSubmit(form, async (data) => {
    const billUrl = String(data.get("bill_url") || "").trim();
    if (billUrl && !/^https?:\/\//i.test(billUrl)) throw new Error("Bill URL must start with http:// or https://.");
    return insertRecord("expenses", {
      amount: parseAmount(data.get("amount")),
      date: data.get("date"),
      title: String(data.get("title") || "").trim(),
      reason: String(data.get("reason") || "").trim(),
      bill_url: billUrl,
    });
  }, "Expense added.");
});

document.getElementById("ideaForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  handleSubmit(form, async (data) => {
    if (!configured) throw new Error("Configure your Supabase URL and anon key in script.js first.");
    const { error } = await supabaseClient.from("ideas").insert([{
      title: String(data.get("title") || "").trim(),
      description: String(data.get("description") || "").trim(),
      votes: 0,
    }]);
    if (error) throw error;
    await loadIdeas();
  }, "Idea added.");
});

document.getElementById("updateForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  handleSubmit(form, async (data) => insertRecord("updates", {
    title: String(data.get("title") || "").trim(),
    message: String(data.get("message") || "").trim(),
    date: data.get("date"),
  }), "Update posted.");
});

document.getElementById("passwordForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  handleSubmit(form, async (data) => {
    if (!requireAdmin()) throw new Error("Only Admin Can Do This");
    const admins = getAdmins();
    const account = admins.find((item) => item.username === state.session.username);
    const currentPassword = String(data.get("currentPassword") || "");
    const newPassword = String(data.get("newPassword") || "");
    if (!account || account.password !== currentPassword) throw new Error("Current password is incorrect.");
    if (newPassword.length < 8) throw new Error("New password must be at least 8 characters.");
    account.password = newPassword;
    saveAdmins(admins);
  }, "Password changed.");
});

document.getElementById("newAdminForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  handleSubmit(form, async (data) => {
    if (!requireAdmin()) throw new Error("Only Admin Can Do This");
    const username = String(data.get("username") || "").trim();
    const password = String(data.get("password") || "");
    if (username.length < 3 || password.length < 8) throw new Error("Use a username of at least 3 characters and password of at least 8 characters.");
    const admins = getAdmins();
    if (username === DEFAULT_STUDENT.username || admins.some((item) => item.username.toLowerCase() === username.toLowerCase())) {
      throw new Error("That username is already in use.");
    }
    admins.push({ username, password });
    saveAdmins(admins);
  }, "Admin account added.");
});

document.getElementById("goalForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  handleSubmit(form, async (data) => {
    if (!requireAdmin()) throw new Error("Only Admin Can Do This");
    const goal = parseAmount(data.get("goal"));
    if (!configured) throw new Error("Configure your Supabase URL and anon key in script.js first.");
    const { error } = await supabaseClient.from("settings").upsert({ id: "fund_goal", value: String(goal) });
    if (error) throw error;
    await loadFundGoal();
  }, "Fund goal saved.");
});

document.getElementById("resetButton").addEventListener("click", async () => {
  if (!requireAdmin()) return;
  if (!window.confirm("Permanently delete all income, expenses, ideas, updates and the fund goal?")) return;
  if (!window.confirm("This cannot be undone. Continue with the reset?")) return;
  if (!configured) {
    setMessage(appMessage, "Configure your Supabase URL and anon key before resetting data.", "error");
    return;
  }
  try {
    for (const table of ["income", "expenses", "ideas", "updates"]) {
      const { error } = await supabaseClient.from(table).delete().not("id", "is", null);
      if (error) throw error;
    }
    const { error: settingsError } = await supabaseClient.from("settings").delete().eq("id", "fund_goal");
    if (settingsError) throw settingsError;
    state.fundGoal = 0;
    await loadAll();
    setMessage(appMessage, "All fund data has been reset.", "success");
  } catch (error) {
    console.error("Reset failed:", error);
    setMessage(appMessage, error.message || "Could not reset all data.", "error");
  }
});

try {
  const savedSession = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  if (savedSession && ["admin", "student"].includes(savedSession.role)) showApp(savedSession);
} catch (error) {
  console.error("Could not restore the saved session:", error);
  localStorage.removeItem(SESSION_KEY);
}
