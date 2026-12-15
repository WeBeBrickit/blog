// Shared live viewer + owner-only editor for webebrickit.com ranked lists.
// Public visitors see read-only lists (live from KV, falling back to static HTML).
// The owner unlocks editing via the lock button in .sitebar (signed HttpOnly cookie).
(() => {
  const app = document.getElementById("app");
  const listEl = document.getElementById("list");
  if (!app || !listEl) return;

  const slug = document.body.dataset.listSlug;
  if (!slug) return;

  const PUBLIC_LIMITS = { anime: 50 };
  const publicLimit = PUBLIC_LIMITS[slug] || Infinity;

  const LABELS = {
    games: { noun: "game", plural: "games", metaPlaceholder: "Year · Platform (e.g. 1996 · N64)", art: "Box art", search: (t) => `https://en.wikipedia.org/w/index.php?title=Special:Search&ns0=1&search=${encodeURIComponent(t + " video game")}` },
    albums: { noun: "album", plural: "albums", metaPlaceholder: "Artist · Year (e.g. Daft Punk · 2001)", art: "Cover", search: (t) => `https://en.wikipedia.org/w/index.php?title=Special:Search&ns0=1&search=${encodeURIComponent(t + " album")}` },
    ghibli: { noun: "film", plural: "films", metaPlaceholder: "Year · Feature (e.g. 2001 · Feature)", art: "Poster", search: (t) => `https://www.imdb.com/find/?q=${encodeURIComponent(t)}` },
    anime: { noun: "series", plural: "series", metaPlaceholder: "Year · TV (e.g. 1998 · TV)", art: "Poster", search: (t) => `https://www.imdb.com/find/?q=${encodeURIComponent(t)}` },
    cartoons: { noun: "show", plural: "shows", metaPlaceholder: "Year · TV (e.g. 1992 · TV)", art: "Poster", search: (t) => `https://www.imdb.com/find/?q=${encodeURIComponent(t)}` },
    manga: { noun: "book", plural: "books", metaPlaceholder: "Author · Year (e.g. Kentaro Miura · 1989)", art: "Cover", search: (t) => `https://en.wikipedia.org/w/index.php?title=Special:Search&ns0=1&search=${encodeURIComponent(t + " manga OR graphic novel")}` },
  };
  const cfg = LABELS[slug] || LABELS.games;

  const ICONS = {
    up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    del: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    ext: '<svg class="ext" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    grip: '<svg viewBox="0 0 14 20"><circle cx="4" cy="4" r="1.6"/><circle cx="10" cy="4" r="1.6"/><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="4" cy="16" r="1.6"/><circle cx="10" cy="16" r="1.6"/></svg>',
  };

  // ---- Inject lightweight editor/modal styles that work with all 5 themes ----
  const style = document.createElement("style");
  style.textContent = `
    .sitebar-right { display: flex; align-items: center; gap: 8px; }
    .sitebar button.lock-btn {
      color: #fff; background: rgba(0,0,0,.42); border: 0; border-radius: 999px;
      padding: 6px 12px; font: 600 13px/1.3 system-ui, "Segoe UI", sans-serif;
      cursor: pointer; -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
    }
    .sitebar button.lock-btn:hover { background: rgba(0,0,0,.62); }
    .sitebar button.lock-btn.unlocked { background: rgba(24, 130, 72, .85); }
    .sitebar button.lock-btn.unlocked:hover { background: rgba(20, 110, 60, .95); }
    .wrap.readonly .ed-only { display: none !important; }
    li.game.hidden-public { opacity: .68; }
    li.game.cutoff-start { margin-top: 28px; position: relative; }
    li.game.cutoff-start::before {
      content: "Below #" attr(data-cutoff) " — hidden from visitors";
      position: absolute; top: -24px; left: 0; right: 0; text-align: center;
      font: 600 11px/1.2 system-ui, "Segoe UI", sans-serif; letter-spacing: .06em; text-transform: uppercase;
      color: rgba(255,255,255,.85); background: rgba(0,0,0,.45); padding: 4px 10px; border-radius: 999px;
      pointer-events: none;
    }
    .ed-modal-bg {
      position: fixed; inset: 0; z-index: 200; background: rgba(0,0,0,.55);
      display: grid; place-items: center; padding: 16px;
      -webkit-backdrop-filter: blur(4px); backdrop-filter: blur(4px);
    }
    .ed-modal-bg[hidden] { display: none; }
    .ed-modal {
      width: min(360px, 100%); background: #1c1d22; color: #f4f4f6;
      border: 1px solid rgba(255,255,255,.14); border-radius: 14px; padding: 20px;
      font: 400 14px/1.45 system-ui, "Segoe UI", sans-serif;
      box-shadow: 0 20px 50px rgba(0,0,0,.45);
    }
    .ed-modal h2 { margin: 0 0 6px; font-size: 17px; }
    .ed-modal p { margin: 0 0 14px; color: #b2b5c2; font-size: 13px; }
    .ed-modal input[type="password"] {
      width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 8px;
      border: 1px solid rgba(255,255,255,.2); background: #121318; color: #fff;
      font: 500 15px system-ui, sans-serif;
    }
    .ed-modal .ed-err { color: #ff7b7b; font-size: 12.5px; margin: 8px 0 0; min-height: 1.2em; }
    .ed-modal .ed-row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
    .ed-modal button {
      border: 0; border-radius: 8px; padding: 8px 14px; font: 600 13.5px system-ui, sans-serif; cursor: pointer;
    }
    .ed-modal .ed-cancel { background: rgba(255,255,255,.1); color: #ddd; }
    .ed-modal .ed-submit { background: #3b82f6; color: #fff; }
    .ed-modal .ed-submit:disabled { opacity: .6; cursor: wait; }
  `;
  document.head.appendChild(style);

  // ---- Inject editor UI controls into existing themed page ----
  const addForm = document.createElement("form");
  addForm.className = "add ed-only";
  addForm.id = "addForm";
  addForm.autocomplete = "off";
  addForm.innerHTML = `
    <input type="text" id="addTitle" placeholder="Add a ${cfg.noun}…" maxlength="140" required aria-label="Title">
    <input type="text" id="addMeta" placeholder="${cfg.metaPlaceholder}" maxlength="140" aria-label="Details">
    <button type="submit" class="btn">Add</button>
  `;

  const statusEl = document.createElement("div");
  statusEl.className = "status ed-only";
  statusEl.id = "status";
  statusEl.setAttribute("role", "status");
  statusEl.setAttribute("aria-live", "polite");

  const hintEl = document.createElement("p");
  hintEl.className = "hint ed-only";
  hintEl.id = "hint";
  hintEl.textContent = "Drag handles to reorder, click a cover to upload/paste art, or use the buttons on each row.";

  const filePick = document.createElement("input");
  filePick.type = "file";
  filePick.id = "filePick";
  filePick.accept = "image/png,image/jpeg,image/webp,image/gif";
  filePick.hidden = true;

  listEl.parentNode.insertBefore(addForm, listEl);
  listEl.parentNode.insertBefore(statusEl, listEl);
  listEl.after(hintEl, filePick);

  const toastEl = document.createElement("div");
  toastEl.className = "toast";
  toastEl.id = "toast";
  toastEl.hidden = true;
  toastEl.innerHTML = '<span id="toastMsg"></span><button type="button" id="undoBtn">Undo</button>';
  document.body.appendChild(toastEl);

  // ---- Sitebar lock button & auth modal ----
  const sitebar = document.querySelector(".sitebar");
  const updatedSpan = sitebar?.querySelector("span");
  const lockBtn = document.createElement("button");
  lockBtn.type = "button";
  lockBtn.className = "lock-btn";
  lockBtn.textContent = "🔒 Edit";
  lockBtn.setAttribute("aria-label", "Unlock owner editing");

  if (sitebar) {
    const right = document.createElement("div");
    right.className = "sitebar-right";
    if (updatedSpan) right.appendChild(updatedSpan);
    right.appendChild(lockBtn);
    sitebar.appendChild(right);
  }

  const modalBg = document.createElement("div");
  modalBg.className = "ed-modal-bg";
  modalBg.hidden = true;
  modalBg.innerHTML = `
    <form class="ed-modal" id="authForm">
      <h2>Owner Edit Mode</h2>
      <p>Enter your passphrase to edit your lists on webebrickit.com.</p>
      <input type="password" id="authPass" autocomplete="current-password" placeholder="Passphrase" required>
      <div class="ed-err" id="authErr"></div>
      <div class="ed-row">
        <button type="button" class="ed-cancel" id="authCancel">Cancel</button>
        <button type="submit" class="ed-submit" id="authSubmit">Unlock</button>
      </div>
    </form>
  `;
  document.body.appendChild(modalBg);

  // ---- State ----
  let items = [];
  let canWrite = false;
  let storageReady = true;
  let dragging = false;
  let editingId = null;
  let armedId = null;
  let writing = false;
  let pending = false;
  let lastRemoved = null;
  let toastTimer = null;

  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const setStatus = (text, warn) => {
    statusEl.textContent = text || "";
    statusEl.classList.toggle("warn", !!warn);
  };
  const savedText = () => `${items.length} ${items.length === 1 ? cfg.noun : cfg.plural} · saved`;

  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + (iso.length === 10 ? "T00:00:00Z" : ""));
    if (isNaN(d)) return iso;
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  }

  function setUpdatedLabel(iso) {
    if (updatedSpan && iso) updatedSpan.textContent = "Updated " + fmtDate(iso);
  }

  function linkFor(it) {
    if (it.link && /^https?:\/\//i.test(it.link)) return it.link;
    return cfg.search(it.title);
  }

  function applyMode() {
    app.classList.toggle("readonly", !canWrite);
    lockBtn.classList.toggle("unlocked", canWrite);
    lockBtn.textContent = canWrite ? "🔓 Done" : "🔒 Edit";
    lockBtn.setAttribute("aria-label", canWrite ? "Lock editing and log out" : "Unlock owner editing");
    if (!canWrite) {
      editingId = null;
      armedId = null;
    }
    render();
    if (canWrite) {
      setStatus(storageReady ? savedText() : "Connected, but LISTS_KV isn't bound in Cloudflare yet.", !storageReady);
    }
  }

  // ---- Render ----
  function render() {
    listEl.innerHTML = "";
    const shown = canWrite ? items : items.slice(0, publicLimit);
    shown.forEach((it, i) => {
      const li = document.createElement("li");
      let cls = "game" + (i < 3 ? " top" : "");
      if (canWrite && i >= publicLimit) cls += " hidden-public";
      if (canWrite && i === publicLimit) cls += " cutoff-start";
      li.className = cls;
      if (canWrite && i === publicLimit) li.dataset.cutoff = String(publicLimit);
      li.dataset.id = it.id;

      if (canWrite) {
        li.innerHTML =
          `<button class="handle" type="button" aria-label="Drag to reorder">${ICONS.grip}</button>
           <div class="rank">${i + 1}</div>
           <button class="cover" type="button"></button>
           <div class="info"><a class="title" target="_blank" rel="noopener noreferrer"></a><span class="meta"></span></div>
           <div class="actions">
             <button class="icon up" type="button" aria-label="Move up" ${i === 0 ? "disabled" : ""}>${ICONS.up}</button>
             <button class="icon down" type="button" aria-label="Move down" ${i === items.length - 1 ? "disabled" : ""}>${ICONS.down}</button>
             <button class="icon edit" type="button" aria-label="Edit">${ICONS.edit}</button>
             <button class="icon del" type="button" aria-label="Remove">${ICONS.del}</button>
           </div>`;
      } else {
        li.innerHTML =
          `<div class="rank">${i + 1}</div>
           <div class="cover"></div>
           <div class="info"><a class="title" target="_blank" rel="noopener noreferrer"></a><span class="meta"></span></div>`;
      }

      const a = li.querySelector("a.title");
      a.textContent = it.title;
      a.insertAdjacentHTML("beforeend", ICONS.ext);
      a.href = linkFor(it);
      a.title = it.link ? "Open link" : "Search";

      const meta = li.querySelector(".meta");
      meta.textContent = it.meta || "";
      meta.hidden = !it.meta;

      const c = li.querySelector(".cover");
      if (it.cover) {
        c.classList.add("has-art");
        const img = document.createElement("img");
        img.alt = "";
        img.loading = i < 8 ? "eager" : "lazy";
        img.decoding = "async";
        img.src = it.cover;
        img.onerror = () => {
          img.remove();
          c.classList.remove("has-art");
          if (canWrite) c.innerHTML = `${ICONS.plus}${cfg.art}`;
        };
        c.appendChild(img);
        if (canWrite) c.setAttribute("aria-label", `Change ${cfg.art.toLowerCase()} for ${it.title}`);
      } else if (canWrite) {
        c.innerHTML = `${ICONS.plus}${cfg.art}`;
        c.setAttribute("aria-label", `Add ${cfg.art.toLowerCase()} for ${it.title}`);
      }

      if (canWrite && armedId === it.id) c.classList.add("armed");
      if (canWrite && editingId === it.id) li.appendChild(editForm(it));
      listEl.appendChild(li);
    });
  }

  function editForm(it) {
    const f = document.createElement("form");
    f.className = "edit";
    f.autocomplete = "off";
    f.innerHTML = `
      <label>Title<input type="text" name="title" id="edit-title" maxlength="140" required></label>
      <label>Details<input type="text" name="meta" id="edit-meta" maxlength="140" placeholder="${cfg.metaPlaceholder}"></label>
      <label class="wide">Link (leave blank to auto-search)<input type="url" name="link" id="edit-link" placeholder="https://…" maxlength="500"></label>
      <div class="row">
        ${it.cover ? `<button type="button" class="btn small danger-text" data-act="rmcover">Remove ${cfg.art.toLowerCase()}</button>` : ""}
        <span class="spacer"></span>
        <button type="button" class="btn small ghost" data-act="cancel">Cancel</button>
        <button type="submit" class="btn small">Save</button>
      </div>
    `;
    f.elements.title.value = it.title;
    f.elements.meta.value = it.meta || "";
    f.elements.link.value = it.link || "";
    return f;
  }

  // ---- Save to Worker KV ----
  async function save() {
    if (!canWrite) return;
    if (writing) { pending = true; return; }
    writing = true;
    try {
      const res = await fetch(`/api/lists/${slug}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          items: items.map((it) => ({
            title: it.title,
            meta: it.meta || "",
            link: it.link || "",
            cover: it.cover || "",
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        canWrite = false;
        applyMode();
        return;
      }
      if (!res.ok) {
        setStatus(data.error || "Couldn't save that change.", true);
      } else {
        if (data.synced) setUpdatedLabel(data.synced);
        setStatus(savedText());
      }
    } catch {
      setStatus("Couldn't save that change. Check your connection.", true);
    } finally {
      writing = false;
      if (pending) { pending = false; save(); }
    }
  }
  function commit() { render(); setStatus("Saving…"); save(); }

  // ---- Resize & upload cover art ----
  function arm(id) {
    armedId = id;
    listEl.querySelectorAll(".cover.armed").forEach((c) => c.classList.remove("armed"));
    if (id) listEl.querySelector(`li[data-id="${id}"] .cover`)?.classList.add("armed");
  }

  async function resizeCover(file) {
    try {
      const bmp = await createImageBitmap(file);
      const maxW = 240;
      const scale = Math.min(1, maxW / bmp.width);
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#111";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (blob) return { blob, type: "image/jpeg" };
    } catch {}
    return { blob: file, type: file.type || "image/jpeg" };
  }

  async function uploadCover(id, file) {
    if (!canWrite) return;
    if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
      setStatus("Use a PNG, JPG, WebP, or GIF image.", true);
      return;
    }
    const it = items.find((x) => x.id === id);
    if (!it) return;
    const btn = listEl.querySelector(`li[data-id="${id}"] .cover`);
    btn?.classList.add("busy");
    setStatus(`Uploading ${cfg.art.toLowerCase()} for ${it.title}…`);
    try {
      const { blob, type } = await resizeCover(file);
      const res = await fetch(`/api/covers/${slug}`, {
        method: "POST",
        headers: { "content-type": type },
        body: blob,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        btn?.classList.remove("busy");
        setStatus(data.error || "Image upload failed.", true);
        return;
      }
      const cur = items.find((x) => x.id === id);
      if (!cur) return;
      cur.cover = data.url;
      arm(null);
      commit();
    } catch {
      btn?.classList.remove("busy");
      setStatus("Image upload failed. Try again.", true);
    }
  }

  filePick.addEventListener("change", () => {
    const f = filePick.files && filePick.files[0];
    if (f && armedId) uploadCover(armedId, f);
    filePick.value = "";
  });

  document.addEventListener("paste", (e) => {
    if (!armedId || !canWrite) return;
    const item = [...(e.clipboardData?.items || [])].find((it) => it.kind === "file" && it.type.startsWith("image/"));
    if (!item) return;
    e.preventDefault();
    uploadCover(armedId, item.getAsFile());
  });

  listEl.addEventListener("dragover", (e) => {
    const c = e.target.closest(".cover");
    if (!c || !canWrite || !e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    c.classList.add("dropping");
  });
  listEl.addEventListener("dragleave", (e) => { e.target.closest?.(".cover")?.classList.remove("dropping"); });
  listEl.addEventListener("drop", (e) => {
    const c = e.target.closest(".cover");
    if (!c || !canWrite) return;
    e.preventDefault();
    c.classList.remove("dropping");
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) uploadCover(c.closest("li").dataset.id, f);
  });
  document.addEventListener("click", (e) => {
    if (armedId && !e.target.closest(".cover")) arm(null);
  });

  // ---- Add item ----
  addForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!canWrite) return;
    const titleInput = document.getElementById("addTitle");
    const metaInput = document.getElementById("addMeta");
    const t = titleInput.value.trim();
    if (!t) return;
    items.push({ id: uid(), title: t.slice(0, 140), meta: metaInput.value.trim().slice(0, 140), link: "", cover: "" });
    titleInput.value = "";
    metaInput.value = "";
    titleInput.focus();
    commit();
    listEl.lastElementChild?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });

  // ---- Row buttons & inline edit ----
  function focusBtn(id, cls) {
    const b = listEl.querySelector(`li[data-id="${id}"] .${cls}`);
    if (b && !b.disabled) b.focus();
    else listEl.querySelector(`li[data-id="${id}"] .handle`)?.focus();
  }

  listEl.addEventListener("click", (e) => {
    if (!canWrite) return;
    const li = e.target.closest("li.game");
    if (!li) return;
    const id = li.dataset.id;
    const i = items.findIndex((x) => x.id === id);
    if (i < 0) return;

    const cover = e.target.closest(".cover");
    if (cover) {
      arm(id);
      filePick.click();
      setStatus(`Pick an image, or paste one with Ctrl+V, for ${items[i].title}.`);
      return;
    }

    const act = e.target.closest("[data-act]");
    if (act) {
      if (act.dataset.act === "cancel") { editingId = null; render(); }
      if (act.dataset.act === "rmcover") { items[i].cover = ""; editingId = null; commit(); }
      return;
    }

    const btn = e.target.closest("button.icon");
    if (!btn) return;
    if (btn.classList.contains("up") && i > 0) {
      [items[i - 1], items[i]] = [items[i], items[i - 1]];
      commit();
      focusBtn(id, "up");
    } else if (btn.classList.contains("down") && i < items.length - 1) {
      [items[i + 1], items[i]] = [items[i], items[i + 1]];
      commit();
      focusBtn(id, "down");
    } else if (btn.classList.contains("edit")) {
      editingId = editingId === id ? null : id;
      render();
      if (editingId) document.getElementById("edit-title")?.focus();
    } else if (btn.classList.contains("del")) {
      lastRemoved = { item: items[i], index: i };
      items.splice(i, 1);
      if (editingId === id) editingId = null;
      commit();
      document.getElementById("toastMsg").textContent = `Removed “${lastRemoved.item.title}”`;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.hidden = true; lastRemoved = null; }, 6000);
    }
  });

  listEl.addEventListener("submit", (e) => {
    const f = e.target.closest("form.edit");
    if (!f) return;
    e.preventDefault();
    const it = items.find((x) => x.id === f.closest("li").dataset.id);
    if (!it) return;
    const t = f.elements.title.value.trim();
    if (!t) { f.elements.title.focus(); return; }
    let link = f.elements.link.value.trim();
    if (link && !/^https?:\/\//i.test(link)) link = "https://" + link;
    it.title = t.slice(0, 140);
    it.meta = f.elements.meta.value.trim().slice(0, 140);
    it.link = link.slice(0, 500);
    editingId = null;
    commit();
  });

  listEl.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && e.target.closest("form.edit")) { editingId = null; render(); return; }
    const h = e.target.closest(".handle");
    if (!h || !canWrite) return;
    const id = h.closest("li").dataset.id;
    const i = items.findIndex((x) => x.id === id);
    let j = i;
    if (e.key === "ArrowUp") j = i - 1;
    else if (e.key === "ArrowDown") j = i + 1;
    else return;
    e.preventDefault();
    if (j < 0 || j >= items.length) return;
    const [it] = items.splice(i, 1);
    items.splice(j, 0, it);
    commit();
    listEl.querySelector(`li[data-id="${id}"] .handle`)?.focus();
  });

  document.getElementById("undoBtn").addEventListener("click", () => {
    if (!lastRemoved) return;
    items.splice(Math.min(lastRemoved.index, items.length), 0, lastRemoved.item);
    lastRemoved = null;
    toastEl.hidden = true;
    clearTimeout(toastTimer);
    commit();
  });

  // ---- Drag to reorder (mouse + touch) ----
  listEl.addEventListener("pointerdown", (e) => {
    const h = e.target.closest(".handle");
    if (!h || !canWrite || e.button > 0 || dragging) return;
    e.preventDefault();
    const li = h.closest("li");
    const rows = [...listEl.children];
    const from = rows.indexOf(li);
    if (from < 0) return;
    const scroll0 = window.scrollY;
    const mids = rows.map((r) => { const b = r.getBoundingClientRect(); return b.top + scroll0 + b.height / 2; });
    const gap = parseFloat(getComputedStyle(listEl).rowGap) || 10;
    const slot = li.getBoundingClientRect().height + gap;
    const startY = e.clientY;
    let lastY = e.clientY, to = from, raf = 0;
    dragging = true;
    listEl.classList.add("sorting");
    li.classList.add("dragging");

    const update = () => {
      const dy = lastY - startY + (window.scrollY - scroll0);
      li.style.transform = `translateY(${dy}px) scale(1.02)`;
      const center = mids[from] + dy;
      let t = from;
      for (let i = from + 1; i < rows.length; i++) if (center > mids[i]) t = i;
      for (let i = from - 1; i >= 0; i--) if (center < mids[i]) t = i;
      to = t;
      rows.forEach((r, i) => {
        if (r === li) return;
        let shift = 0;
        if (from < i && i <= to) shift = -slot;
        else if (to <= i && i < from) shift = slot;
        r.style.transform = shift ? `translateY(${shift}px)` : "";
        const rank = i + (shift < 0 ? -1 : shift > 0 ? 1 : 0);
        r.querySelector(".rank").textContent = rank + 1;
        r.classList.toggle("top", rank < 3);
      });
      li.querySelector(".rank").textContent = to + 1;
      li.classList.toggle("top", to < 3);
    };
    const tick = () => {
      const edge = 70, vh = window.innerHeight;
      let v = 0;
      if (lastY < edge) v = -Math.ceil((edge - lastY) / 6);
      else if (lastY > vh - edge) v = Math.ceil((lastY - (vh - edge)) / 6);
      if (v) { window.scrollBy(0, v); update(); }
      raf = requestAnimationFrame(tick);
    };
    const move = (ev) => { lastY = ev.clientY; update(); };
    const end = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      cancelAnimationFrame(raf);
      dragging = false;
      listEl.classList.remove("sorting");
      rows.forEach((r) => { r.style.transform = ""; r.classList.remove("dragging"); });
      if (ev.type !== "pointercancel" && to !== from) {
        const [it] = items.splice(from, 1);
        items.splice(to, 0, it);
        commit();
      } else render();
      listEl.querySelector(`li[data-id="${li.dataset.id}"] .handle`)?.focus({ preventScroll: true });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    raf = requestAnimationFrame(tick);
  });

  // ---- Auth modal events ----
  const authForm = document.getElementById("authForm");
  const authPass = document.getElementById("authPass");
  const authErr = document.getElementById("authErr");
  const authSubmit = document.getElementById("authSubmit");

  function openAuthModal() {
    authErr.textContent = "";
    authPass.value = "";
    modalBg.hidden = false;
    setTimeout(() => authPass.focus(), 20);
  }
  function closeAuthModal() { modalBg.hidden = true; }

  lockBtn.addEventListener("click", async () => {
    if (canWrite) {
      await fetch("/api/logout", { method: "POST" }).catch(() => {});
      canWrite = false;
      applyMode();
    } else {
      openAuthModal();
    }
  });

  document.getElementById("authCancel").addEventListener("click", closeAuthModal);
  modalBg.addEventListener("click", (e) => { if (e.target === modalBg) closeAuthModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modalBg.hidden) closeAuthModal(); });

  authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authErr.textContent = "";
    authSubmit.disabled = true;
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ secret: authPass.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        authErr.textContent = data.error || "Could not unlock.";
        authPass.select();
        return;
      }
      storageReady = data.storageReady !== false;
      canWrite = true;
      closeAuthModal();
      // Re-fetch full list now that we're authenticated (loads any items hidden from public)
      try {
        const listRes = await fetch(`/api/lists/${slug}`, { cache: "no-store" });
        if (listRes.ok) {
          const doc = await listRes.json();
          if (Array.isArray(doc.items)) {
            items = doc.items.map((it) => ({ ...it, id: uid() }));
            if (doc.synced) setUpdatedLabel(doc.synced);
          }
        }
      } catch {}
      applyMode();
    } catch {
      authErr.textContent = "Network error. Are you running on Cloudflare Workers?";
    } finally {
      authSubmit.disabled = false;
    }
  });

  // ---- Initial hydration (live list + owner status) ----
  (async () => {
    try {
      const [listRes, meRes] = await Promise.all([
        fetch(`/api/lists/${slug}`, { cache: "no-store" }),
        fetch("/api/me", { cache: "no-store" }),
      ]);
      if (listRes.ok) {
        const doc = await listRes.json();
        if (Array.isArray(doc.items)) {
          items = doc.items.map((it) => ({ ...it, id: uid() }));
          if (doc.synced) setUpdatedLabel(doc.synced);
        }
      }
      if (meRes.ok) {
        const me = await meRes.json();
        canWrite = !!me.isOwner;
        storageReady = me.storageReady !== false;
      }
      if (listRes.ok || meRes.ok) applyMode();
    } catch {
      // Static HTML fallback stays visible if API is unavailable (e.g. local static preview).
    }
  })();
})();
