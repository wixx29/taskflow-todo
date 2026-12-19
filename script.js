"use strict";

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

/* ---------- Safe storage (fixes crash on corrupted/blocked localStorage) ---------- */
const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  },
};

let todos = store.get("taskflow.todos", []);
let filter = "all";
let query = "";
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const save = () => store.set("taskflow.todos", todos);

/* ---------- Sound (Web Audio, no files needed) ---------- */
let audioCtx;
function unlockAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
}
document.addEventListener("click", unlockAudio);
document.addEventListener("keydown", unlockAudio);

function beep(freq = 880, duration = 0.18) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function notify(title, body) {
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body });
  }
}

/* ---------- Rendering ---------- */
const emptyMessages = {
  all: ["No tasks yet", "Add your first task above. Set an alarm time to get reminded."],
  pending: ["All caught up", "You have no pending tasks."],
  completed: ["Nothing completed yet", "Finished tasks will show up here."],
  search: ["No matches", "Try a different search word."],
};

const fmtDue = (iso) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function visibleTodos() {
  const priorityRank = { high: 0, medium: 1, low: 2 };
  return todos
    .filter((t) => (filter === "pending" ? !t.completed : filter === "completed" ? t.completed : true))
    .filter((t) => t.text.toLowerCase().includes(query))
    .sort((a, b) =>
      a.completed - b.completed ||
      (a.due ? Date.parse(a.due) : Infinity) - (b.due ? Date.parse(b.due) : Infinity) ||
      priorityRank[a.priority] - priorityRank[b.priority]
    );
}

function makeButton(label, className, onClick, aria) {
  const btn = document.createElement("button");
  btn.textContent = label;
  btn.type = "button";
  if (className) btn.className = className;
  if (aria) btn.setAttribute("aria-label", aria);
  btn.addEventListener("click", onClick);
  return btn;
}

function renderTodo(todo) {
  const li = document.createElement("li");
  li.className = `todo-item p-${todo.priority}${todo.completed ? " completed" : ""}`;

  const check = document.createElement("input");
  check.type = "checkbox";
  check.checked = todo.completed;
  check.setAttribute("aria-label", `Mark "${todo.text}" as done`);
  check.addEventListener("change", () => updateTodo(todo.id, { completed: check.checked }));

  const body = document.createElement("div");
  body.className = "todo-body";
  const text = document.createElement("span");
  text.className = "todo-text";
  text.textContent = todo.text;
  body.append(text);

  const meta = document.createElement("div");
  meta.className = "meta";
  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = `${todo.category} · ${todo.priority}`;
  meta.append(tag);
  if (todo.due) {
    const due = document.createElement("span");
    const overdue = !todo.completed && Date.parse(todo.due) < Date.now();
    due.className = "due" + (overdue ? " overdue" : "");
    due.textContent = `${overdue ? "Overdue: " : "Alarm: "}${fmtDue(todo.due)}`;
    meta.append(due);
  }
  body.append(meta);

  const editBtn = makeButton("Edit", "", () => startEdit(text, todo), `Edit "${todo.text}"`);
  const delBtn = makeButton("Delete", "del", () => deleteTodo(todo.id), `Delete "${todo.text}"`);
  const btns = document.createElement("div");
  btns.className = "row-btns";
  btns.append(editBtn, delBtn);

  li.append(check, body, btns);
  return li;
}

function render() {
  const list = $("#todo-list");
  list.replaceChildren();
  const shown = visibleTodos();
  shown.forEach((t) => list.append(renderTodo(t)));

  const done = todos.filter((t) => t.completed).length;
  const left = todos.length - done;
  const pct = todos.length ? Math.round((done / todos.length) * 100) : 0;

  $("#task-count").textContent = `${left} ${left === 1 ? "task" : "tasks"} left`;
  $("#completed-count").textContent = `${done} completed`;
  $("#progress-label").textContent = `${pct}% done`;
  $("#bar-fill").style.width = pct + "%";
  $("#clear-completed").disabled = done === 0;

  const key = shown.length === 0 && query ? "search" : filter;
  $("#empty-state").hidden = shown.length > 0;
  [$("#empty-title").textContent, $("#empty-text").textContent] = emptyMessages[key];
}

/* ---------- Actions ---------- */
function updateTodo(id, changes) {
  todos = todos.map((t) => (t.id === id ? { ...t, ...changes } : t));
  save();
  render();
}

function deleteTodo(id) {
  todos = todos.filter((t) => t.id !== id);
  save();
  render();
}

function startEdit(span, todo) {
  span.contentEditable = "true";
  span.focus();
  const range = document.createRange();
  range.selectNodeContents(span);
  getSelection().removeAllRanges();
  getSelection().addRange(range);

  const finish = (commit) => {
    span.removeEventListener("blur", onBlur);
    span.contentEditable = "false";
    const value = span.textContent.trim();
    if (commit && value && value !== todo.text) updateTodo(todo.id, { text: value });
    else render();
  };
  const onBlur = () => finish(true);
  span.addEventListener("blur", onBlur);
  span.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); finish(true); }
    if (e.key === "Escape") finish(false);
  });
}

$("#todo-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("#todo-input").value.trim();
  if (!text) return;
  const due = $("#due").value; // "YYYY-MM-DDTHH:mm" in local time
  todos.push({
    id: uid(),
    text,
    completed: false,
    category: $("#category").value,
    priority: $("#priority").value,
    due: due || null,
    alarmed: false,
    created: Date.now(),
  });
  save();
  render();
  e.target.reset();
  $("#priority").value = "medium";
  $("#todo-input").focus();
  if (due) askNotifyPermission();
});

$$(".filter").forEach((btn) =>
  btn.addEventListener("click", () => {
    filter = btn.dataset.filter;
    $$(".filter").forEach((b) => b.classList.toggle("active", b === btn));
    render();
  })
);

$("#search").addEventListener("input", (e) => { query = e.target.value.trim().toLowerCase(); render(); });
$("#clear-completed").addEventListener("click", () => { todos = todos.filter((t) => !t.completed); save(); render(); });

/* ---------- Alarm ---------- */
let ringingId = null;
let ringTimer = null;

function checkAlarms() {
  const now = Date.now();
  const due = todos.find((t) => t.due && !t.completed && !t.alarmed && Date.parse(t.due) <= now);
  if (due && !ringingId) ring(due);
  render_overdueOnly();
}

// Refresh "Overdue" labels once per minute without re-rendering every second
let lastMinute = -1;
function render_overdueOnly() {
  const minute = Math.floor(Date.now() / 60000);
  if (minute !== lastMinute) { lastMinute = minute; render(); }
}

function ring(todo) {
  ringingId = todo.id;
  $("#alarm-task").textContent = todo.text;
  $("#alarm-modal").hidden = false;
  notify("TaskFlow alarm", todo.text);
  const pattern = () => { beep(988, 0.15); setTimeout(() => beep(988, 0.15), 250); };
  pattern();
  ringTimer = setInterval(pattern, 1500);
}

function stopRing(changes) {
  clearInterval(ringTimer);
  $("#alarm-modal").hidden = true;
  const id = ringingId;
  ringingId = null;
  updateTodo(id, { alarmed: true, ...changes });
}

$("#alarm-done").addEventListener("click", () => stopRing({ completed: true }));
$("#alarm-stop").addEventListener("click", () => stopRing({}));
$("#alarm-snooze").addEventListener("click", () => {
  const next = new Date(Date.now() + 5 * 60000 - new Date().getTimezoneOffset() * 60000);
  stopRing({ alarmed: false, due: next.toISOString().slice(0, 16) });
});

function askNotifyPermission() {
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().then(updateNotifyBtn);
}
function updateNotifyBtn() {
  const btn = $("#notify-btn");
  if (!("Notification" in window)) { btn.hidden = true; return; }
  btn.textContent = Notification.permission === "granted" ? "Notifications on" : "Enable alarm notifications";
  btn.disabled = Notification.permission === "granted";
}
$("#notify-btn").addEventListener("click", askNotifyPermission);

/* ---------- Focus timer (Pomodoro) ---------- */
let timerSecs = 25 * 60;
let timerMode = 25;
let timerId = null;
let endAt = 0;
const today = new Date().toDateString();
let sessions = store.get("taskflow.sessions", { day: today, count: 0 });
if (sessions.day !== today) sessions = { day: today, count: 0 };

function drawTimer() {
  const m = String(Math.floor(timerSecs / 60)).padStart(2, "0");
  const s = String(timerSecs % 60).padStart(2, "0");
  $("#timer").textContent = `${m}:${s}`;
  $("#timer").classList.toggle("running", !!timerId);
  $("#timer-toggle").textContent = timerId ? "Pause" : "Start";
  $("#sessions").textContent = sessions.count;
  document.title = timerId ? `${m}:${s} · TaskFlow` : "TaskFlow";
}

function tick() {
  timerSecs = Math.max(0, Math.round((endAt - Date.now()) / 1000)); // uses real time, so it stays accurate in background tabs
  if (timerSecs === 0) {
    clearInterval(timerId);
    timerId = null;
    if (timerMode === 25) { sessions.count++; store.set("taskflow.sessions", sessions); }
    [0, 300, 600].forEach((d) => setTimeout(() => beep(660, 0.25), d));
    notify("Timer finished", timerMode === 25 ? "Great focus session. Take a break." : "Break over. Back to it.");
    timerSecs = timerMode * 60;
  }
  drawTimer();
}

$("#timer-toggle").addEventListener("click", () => {
  if (timerId) { clearInterval(timerId); timerId = null; }
  else { endAt = Date.now() + timerSecs * 1000; timerId = setInterval(tick, 500); }
  drawTimer();
});
function resetTimer() { clearInterval(timerId); timerId = null; timerSecs = timerMode * 60; drawTimer(); }
$("#timer-reset").addEventListener("click", resetTimer);
$$(".mode").forEach((btn) =>
  btn.addEventListener("click", () => {
    timerMode = Number(btn.dataset.min);
    $$(".mode").forEach((b) => b.classList.toggle("active", b === btn));
    resetTimer();
  })
);

/* ---------- Theme, export, import ---------- */
const root = document.documentElement;
function setTheme(theme) {
  root.dataset.theme = theme;
  $("#theme-btn").textContent = theme === "dark" ? "Light" : "Dark";
  store.set("taskflow.theme", theme);
}
$("#theme-btn").addEventListener("click", () => setTheme(root.dataset.theme === "dark" ? "light" : "dark"));
setTheme(store.get("taskflow.theme", matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

$("#export-btn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(todos, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "taskflow-backup.json";
  a.click();
  URL.revokeObjectURL(a.href);
});

$("#import-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data)) throw new Error("not a list");
    const clean = data.filter((t) => t && typeof t.text === "string").map((t) => ({
      id: uid(),
      text: t.text.slice(0, 120),
      completed: !!t.completed,
      category: ["Study", "Work", "Personal"].includes(t.category) ? t.category : "Personal",
      priority: ["low", "medium", "high"].includes(t.priority) ? t.priority : "medium",
      due: typeof t.due === "string" ? t.due : null,
      alarmed: !!t.alarmed,
      created: Date.now(),
    }));
    todos = todos.concat(clean);
    save();
    render();
  } catch {
    alert("That file isn't a valid TaskFlow backup.");
  }
  e.target.value = "";
});

/* ---------- Start ---------- */
$("#today").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
updateNotifyBtn();
drawTimer();
render();
setInterval(checkAlarms, 1000);
