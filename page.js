const api = typeof browser !== "undefined" ? browser : chrome;
const q = document.getElementById("q");
const rows = document.getElementById("rows");
const count = document.getElementById("count");
let entries = [];
let editingId = null;

async function update(id, changes) {
  // re-read so we don't clobber entries saved from other tabs meanwhile
  const { entries: fresh = [] } = await api.storage.local.get("entries");
  entries = fresh.map((x) => (x.id === id ? { ...x, ...changes } : x));
  await api.storage.local.set({ entries });
}

function parseTags(s) {
  return s.split(",").map((t) => t.trim().toLowerCase().replace(/^#/, "")).filter(Boolean);
}

function iconBtn(text, title, cls) {
  const b = document.createElement("button");
  b.textContent = text;
  b.title = title;
  if (cls) b.className = cls;
  return b;
}

function renderEditRow(tr, e) {
  cell(tr, "date").textContent = new Date(e.created).toLocaleDateString();
  const sel = document.createElement("textarea");
  sel.value = e.selection;
  cell(tr).append(sel);
  const thought = document.createElement("textarea");
  thought.value = e.thought;
  cell(tr).append(thought);
  const tags = document.createElement("input");
  tags.value = e.tags.join(", ");
  tags.placeholder = "tags, comma separated";
  cell(tr).append(tags);
  const a = document.createElement("a");
  a.href = e.url;
  a.textContent = e.title || e.url;
  cell(tr, "src").append(a);
  const actions = cell(tr, "actions");
  const save = iconBtn("✓", "Save (Ctrl/Cmd+Enter)", "ok");
  const cancel = iconBtn("↩", "Cancel (Esc)");
  const doSave = async () => {
    editingId = null;
    await update(e.id, { selection: sel.value.trim() || e.selection, thought: thought.value.trim(), tags: parseTags(tags.value), edited: Date.now() });
    render();
  };
  const doCancel = () => { editingId = null; render(); };
  save.onclick = doSave;
  cancel.onclick = doCancel;
  tr.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") doCancel();
    if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) doSave();
  });
  actions.append(save, cancel);
  thought.focus();
}

function cell(tr, className) {
  const td = tr.insertCell();
  if (className) td.className = className;
  return td;
}

function render() {
  const terms = q.value.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries
    .slice()
    .sort((a, b) => b.created - a.created)
    .filter((e) => {
      const hay = [e.selection, e.thought, e.title, e.url, ...e.tags].join(" ").toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  count.textContent = `${shown.length} / ${entries.length}`;
  rows.textContent = "";
  document.getElementById("empty").hidden = shown.length > 0;
  for (const e of shown) {
    const tr = rows.insertRow();
    if (e.id === editingId) { renderEditRow(tr, e); continue; }
    cell(tr, "date").textContent = new Date(e.created).toLocaleDateString();
    cell(tr, "sel").textContent = e.selection;
    cell(tr).textContent = e.thought;
    const tagTd = cell(tr);
    for (const t of e.tags) {
      const s = document.createElement("span");
      s.className = "tag";
      s.textContent = t;
      s.onclick = () => { q.value = t; render(); };
      tagTd.append(s);
    }
    const a = document.createElement("a");
    a.href = e.url;
    a.textContent = e.title || e.url;
    cell(tr, "src").append(a);
    const del = document.createElement("button");
    del.textContent = "✕";
    del.title = "Delete";
    del.onclick = async () => {
      if (!confirm("Delete this entry?")) return;
      entries = entries.filter((x) => x.id !== e.id);
      await api.storage.local.set({ entries });
      render();
    };
    const edit = iconBtn("✎", "Edit", "edit");
    edit.onclick = () => { editingId = e.id; render(); };
    cell(tr, "actions").append(edit, del);
  }
}

async function load() {
  ({ entries = [] } = await api.storage.local.get("entries"));
  render();
}

q.addEventListener("input", render);
api.storage.onChanged.addListener((c) => { if (c.entries) load(); });
load();
