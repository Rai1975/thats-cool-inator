(() => {
  const api = typeof browser !== "undefined" ? browser : chrome;
  let host = null;

  function close() {
    if (host) host.remove();
    host = null;
  }

  function open() {
    const selection = String(window.getSelection() || "").trim();
    if (!selection) return;
    close();

    host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;";
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <style>
        .wrap{position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font:14px system-ui,sans-serif}
        .box{background:#fff;color:#111;width:420px;max-width:90vw;padding:14px;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.35);display:flex;flex-direction:column;gap:8px}
        .sel{max-height:70px;overflow:auto;font-size:12px;color:#555;border-left:3px solid #ccc;padding-left:8px;white-space:pre-wrap}
        textarea,input{font:inherit;padding:6px;border:1px solid #bbb;border-radius:4px;box-sizing:border-box;width:100%}
        textarea{height:90px;resize:vertical}
        .row{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#777}
        button{font:inherit;padding:5px 12px;border:0;border-radius:4px;background:#2563eb;color:#fff;cursor:pointer}
      </style>
      <div class="wrap"><div class="box">
        <div class="sel"></div>
        <textarea placeholder="Thought dump…"></textarea>
        <input placeholder="tags, comma separated (e.g. to-read, ml)">
        <div class="row"><span>Ctrl/Cmd+Enter saves · Esc cancels</span><button>Save</button></div>
      </div></div>`;
    root.querySelector(".sel").textContent = selection;
    const ta = root.querySelector("textarea");
    const tagsEl = root.querySelector("input");

    const save = async () => {
      const tags = tagsEl.value
        .split(",")
        .map((t) => t.trim().toLowerCase().replace(/^#/, ""))
        .filter(Boolean);
      const entry = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        created: Date.now(),
        selection,
        thought: ta.value.trim(),
        tags,
        url: location.href,
        title: document.title,
      };
      const { entries = [] } = await api.storage.local.get("entries");
      entries.push(entry);
      await api.storage.local.set({ entries });
      close();
    };

    root.querySelector("button").addEventListener("click", save);
    root.querySelector(".wrap").addEventListener("mousedown", (e) => {
      if (e.target.classList.contains("wrap")) close();
    });
    root.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") close();
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save();
    });
    // keep page shortcuts from firing while typing
    for (const type of ["keyup", "keypress"]) {
      root.addEventListener(type, (e) => e.stopPropagation());
    }

    document.documentElement.appendChild(host);
    ta.focus();
  }

  api.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "capture") open();
  });
})();
