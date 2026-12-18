const api = typeof browser !== "undefined" ? browser : chrome;
const q = document.getElementById("q");
const rows = document.getElementById("rows");
const count = document.getElementById("count");
let entries = [];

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
    cell(tr).append(del);
  }
}

async function load() {
  ({ entries = [] } = await api.storage.local.get("entries"));
  render();
}

q.addEventListener("input", render);
api.storage.onChanged.addListener((c) => { if (c.entries) load(); });
load();
