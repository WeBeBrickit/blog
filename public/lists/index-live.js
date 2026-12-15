// Hydrates /lists/ index cards with live item counts, #1 titles, and cover strips from KV.
(() => {
  fetch("/api/lists", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data || !data.lists) return;
      for (const [slug, info] of Object.entries(data.lists)) {
        const card = document.querySelector(`[data-list-card="${slug}"]`);
        if (!card) continue;
        const countEl = card.querySelector("[data-list-count]");
        const topEl = card.querySelector("[data-list-top]");
        const stripEl = card.querySelector(".strip");
        if (countEl && typeof info.count === "number") countEl.textContent = `${info.count} ranked`;
        if (topEl) {
          topEl.textContent = info.topTitle ? `#1 ${info.topTitle}` : "";
          topEl.hidden = !info.topTitle;
        }
        if (stripEl && Array.isArray(info.covers) && info.covers.length) {
          stripEl.innerHTML = info.covers.map((c) => `<img src="${c}" alt="" loading="lazy">`).join("");
          stripEl.hidden = false;
        }
      }
    })
    .catch(() => {});
})();
