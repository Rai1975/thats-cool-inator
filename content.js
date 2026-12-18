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
        @keyframes pop{from{opacity:0;transform:translateY(8px) scale(.96)}to{opacity:1;transform:none}}
        @keyframes fade{from{opacity:0}to{opacity:1}}
        .wrap{position:fixed;inset:0;background:rgba(20,20,35,.25);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;font:14px system-ui,-apple-system,sans-serif;animation:fade .18s ease-out}
        .box{position:relative;overflow:hidden;color:#fff;width:440px;max-width:90vw;padding:18px;border-radius:24px;
          background:linear-gradient(135deg,rgba(255,255,255,.28),rgba(255,255,255,.08));
          -webkit-backdrop-filter:blur(28px) saturate(180%);backdrop-filter:blur(28px) saturate(180%);
          border:1px solid rgba(255,255,255,.35);
          box-shadow:0 20px 60px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.6),inset 0 -1px 0 rgba(255,255,255,.1);
          display:flex;flex-direction:column;gap:10px;animation:pop .22s cubic-bezier(.2,.9,.3,1.2);text-shadow:0 1px 2px rgba(0,0,0,.25)}
        .box::before{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(160deg,rgba(255,255,255,.35),transparent 35%)}
        .box>*{position:relative}
        .sel{max-height:70px;overflow:auto;font-size:12px;color:rgba(255,255,255,.85);border-left:3px solid rgba(255,255,255,.55);padding-left:10px;white-space:pre-wrap}
        textarea,input{font:inherit;color:#fff;text-shadow:none;padding:10px 12px;border:1px solid rgba(255,255,255,.3);border-radius:14px;box-sizing:border-box;width:100%;background:rgba(255,255,255,.14);outline:none;transition:border-color .15s,background .15s}
        textarea::placeholder,input::placeholder{color:rgba(255,255,255,.6)}
        textarea:focus,input:focus{border-color:rgba(255,255,255,.75);background:rgba(255,255,255,.22)}
        textarea{height:90px;resize:vertical}
        .row{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:rgba(255,255,255,.75)}
        button{font:inherit;font-weight:600;padding:7px 18px;border:1px solid rgba(255,255,255,.5);border-radius:999px;background:rgba(255,255,255,.28);color:#fff;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.5);transition:background .15s}
        button:hover{background:rgba(255,255,255,.4)}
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
