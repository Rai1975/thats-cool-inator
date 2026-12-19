const api = typeof browser !== "undefined" ? browser : chrome;
const q = document.getElementById("q");
const rows = document.getElementById("rows");
const count = document.getElementById("count");
let entries = [];
let groups = [];
let editingId = null;
let view = "all"; // "all" | "folders" | "folder"
let openGroup = null; // group id when view === "folder"
let editingGroup = null; // group id, or "new"
let loaded = false;

const gid = () => "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const groupById = (id) => groups.find((g) => g.id === id);
const SVG_NS = "http://www.w3.org/2000/svg";
function folderIcon() {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 72 60");
  const parts = [
    ["M4 12a6 6 0 0 1 6-6h16l6 7h30a6 6 0 0 1 6 6v33a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z", "#f59e0b"],
    ["M4 22a6 6 0 0 1 6-6h52a6 6 0 0 1 6 6v29a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z", "#fbbf24"],
  ];
  for (const [d, fill] of parts) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", fill);
    svg.append(path);
  }
  return svg;
}

async function saveGroups(mutate) {
  const { groups: fresh = [] } = await api.storage.local.get("groups");
  groups = mutate(fresh);
  await api.storage.local.set({ groups });
}

// Remove a group; entries keep everything except the membership.
async function deleteGroup(id) {
  const { entries: es = [], groups: gs = [] } = await api.storage.local.get(["entries", "groups"]);
  entries = es.map((e) => (e.groups && e.groups.includes(id) ? { ...e, groups: e.groups.filter((x) => x !== id) } : e));
  groups = gs.filter((g) => g.id !== id);
  await api.storage.local.set({ entries, groups });
}

// Folder chips for the edit row. getIds() creates any newly typed folders.
function groupPicker(selected) {
  const el = document.createElement("div");
  el.className = "picker";
  const picked = new Set(selected);
  const added = []; // created locally, persisted by getIds
  const input = document.createElement("input");
  input.placeholder = "＋ new folder";
  const draw = () => {
    el.textContent = "";
    for (const g of [...groups, ...added]) {
      const s = document.createElement("span");
      s.className = "opt" + (picked.has(g.id) ? " on" : "");
      s.textContent = "📁 " + g.name;
      s.onclick = () => { picked.has(g.id) ? picked.delete(g.id) : picked.add(g.id); draw(); };
      el.append(s);
    }
    el.append(input);
  };
  const add = () => {
    const name = input.value.trim();
    input.value = "";
    if (!name) return;
    const hit = [...groups, ...added].find((g) => g.name.toLowerCase() === name.toLowerCase());
    if (hit) picked.add(hit.id);
    else { const g = { id: gid(), name, created: Date.now() }; added.push(g); picked.add(g.id); }
    draw();
    input.focus();
  };
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); ev.stopPropagation(); add(); }
  });
  draw();
  return {
    el,
    async getIds() {
      add();
      const used = added.filter((g) => picked.has(g.id));
      if (used.length) await saveGroups((fresh) => [...fresh, ...used.filter((u) => !fresh.some((f) => f.id === u.id))]);
      return [...picked];
    },
  };
}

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
  const picker = groupPicker(e.groups || []);
  cell(tr).append(tags, picker.el);
  const a = document.createElement("a");
  a.href = e.url;
  a.textContent = e.title || e.url;
  cell(tr, "src").append(a);
  const actions = cell(tr, "actions");
  const save = iconBtn("✓", "Save (Ctrl/Cmd+Enter)", "ok");
  const cancel = iconBtn("↩", "Cancel (Esc)");
  const doSave = async () => {
    editingId = null;
    const ids = await picker.getIds();
    await update(e.id, { selection: sel.value.trim() || e.selection, thought: thought.value.trim(), tags: parseTags(tags.value), groups: ids, edited: Date.now() });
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

function renderFolders() {
  const desk = document.getElementById("desktop");
  desk.textContent = "";
  const mk = (g) => {
    const f = document.createElement("div");
    f.className = "folder";
    f.append(folderIcon());
    const name = document.createElement("div");
    name.className = "name";
    if (g.id === editingGroup || (editingGroup === "new" && g.id === "new")) {
      const inp = document.createElement("input");
      inp.value = g.name;
      inp.placeholder = "Folder name";
      let done = false;
      const finish = async (ok) => {
        if (done) return;
        done = true;
        const v = inp.value.trim();
        editingGroup = null;
        if (ok && v) {
          const dupe = groups.some((x) => x.id !== g.id && x.name.toLowerCase() === v.toLowerCase());
          if (dupe) alert("A folder with that name already exists.");
          else if (g.id === "new") await saveGroups((fresh) => [...fresh, { id: gid(), name: v, created: Date.now() }]);
          else await saveGroups((fresh) => fresh.map((x) => (x.id === g.id ? { ...x, name: v } : x)));
        }
        renderFolders();
      };
      inp.onkeydown = (ev) => { if (ev.key === "Enter") finish(true); if (ev.key === "Escape") finish(false); };
      inp.onblur = () => finish(true);
      inp.onclick = (ev) => ev.stopPropagation();
      name.append(inp);
      f.append(name);
      desk.append(f);
      setTimeout(() => { inp.focus(); inp.select(); });
      return;
    }
    name.textContent = g.name;
    const n = document.createElement("div");
    n.className = "n";
    const c = entries.filter((e) => (e.groups || []).includes(g.id)).length;
    n.textContent = c === 1 ? "1 item" : c + " items";
    const ctl = document.createElement("div");
    ctl.className = "ctl";
    const ren = iconBtn("✎", "Rename", "edit");
    ren.onclick = (ev) => { ev.stopPropagation(); editingGroup = g.id; renderFolders(); };
    const del = iconBtn("✕", "Delete folder (thoughts are kept)");
    del.onclick = async (ev) => {
      ev.stopPropagation();
      if (!confirm(`Delete folder "${g.name}"? Its ${c} thought(s) are kept.`)) return;
      await deleteGroup(g.id);
      renderFolders();
    };
    ctl.append(ren, del);
    f.append(name, n, ctl);
    f.onclick = () => go("folder", g.id);
    desk.append(f);
  };
  for (const g of groups.slice().sort((a, b) => a.name.localeCompare(b.name))) mk(g);
  if (editingGroup === "new") mk({ id: "new", name: "New folder" });
  if (!groups.length && editingGroup !== "new") {
    const hint = document.createElement("div");
    hint.className = "hint";
    hint.style.cssText = "grid-column:1/-1;color:var(--muted);text-align:center;padding:40px";
    hint.append("No folders yet. ");
    const mkBtn = document.createElement("button");
    mkBtn.className = "pill";
    mkBtn.textContent = "＋ Create your first folder";
    mkBtn.onclick = () => { editingGroup = "new"; renderFolders(); };
    hint.append(mkBtn);
    desk.append(hint);
  }
}

function go(v, id = null) {
  view = v;
  openGroup = id;
  editingGroup = null;
  editingId = null;
  q.value = "";
  try { history.replaceState(null, "", v === "all" ? "page.html" : "#folders"); } catch {}
  render();
}

function render() {
  const g = view === "folder" ? groupById(openGroup) : null;
  if (view === "folder" && !g) view = "folders";
  document.getElementById("navAll").classList.toggle("active", view === "all");
  document.getElementById("navFolders").classList.toggle("active", view !== "all");
  document.getElementById("desktopWin").hidden = view !== "folders";
  document.getElementById("folderBar").hidden = view !== "folder";
  document.getElementById("card").hidden = view === "folders";
  q.hidden = view === "folders";
  if (view === "folders") {
    count.textContent = `${groups.length} folder${groups.length === 1 ? "" : "s"}`;
    renderFolders();
    return;
  }
  if (g) document.getElementById("folderName").textContent = "📁 " + g.name;
  const terms = q.value.toLowerCase().split(/\s+/).filter(Boolean);
  const inGroup = g ? entries.filter((e) => (e.groups || []).includes(g.id)) : entries;
  const shown = inGroup
    .slice()
    .sort((a, b) => b.created - a.created)
    .filter((e) => {
      const hay = [e.selection, e.thought, e.title, e.url, ...e.tags].join(" ").toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  count.textContent = `${shown.length} / ${inGroup.length}`;
  rows.textContent = "";
  document.getElementById("empty").hidden = shown.length > 0;
  for (const e of shown) {
    const tr = rows.insertRow();
    if (e.id === editingId) { renderEditRow(tr, e); continue; }
    cell(tr, "date").textContent = new Date(e.created).toLocaleDateString();
    cell(tr, "sel").textContent = e.selection;
    cell(tr).textContent = e.thought;
    const tagTd = cell(tr);
    for (const id of e.groups || []) {
      const grp = groupById(id);
      if (!grp) continue;
      const s = document.createElement("span");
      s.className = "tag group";
      s.textContent = "📁 " + grp.name;
      s.title = "Open folder";
      s.onclick = () => go("folder", grp.id);
      tagTd.append(s);
    }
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
  ({ entries = [], groups = [] } = await api.storage.local.get(["entries", "groups"]));
  if (!loaded && location.hash === "#folders") view = "folders";
  loaded = true;
  // don't wipe an in-progress inline edit when storage changes under us
  if (editingId || editingGroup) return;
  render();
}

document.getElementById("navAll").onclick = () => go("all");
document.getElementById("navFolders").onclick = () => go("folders");
document.getElementById("back").onclick = () => go("folders");
document.getElementById("newFolder").onclick = () => { editingGroup = "new"; renderFolders(); };

q.addEventListener("input", render);
api.storage.onChanged.addListener((c) => { if (c.entries || c.groups) load(); });
load();
