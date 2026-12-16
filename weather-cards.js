(() => {
  const api = "https://ncueweather-483111856232.asia-east1.run.app";
  const el = id => document.getElementById(id);
  const panel = el("weatherCards"), dialog = el("wcDialog"), image = el("wcImage");
  let cards = [], current, expiryTimer, loading = false;
  const active = card => !card.expires_at || Date.parse(card.expires_at) > Date.now();

  function show(index) {
    const card = cards[index];
    panel.hidden = !card;
    if (current?.id !== card?.id && dialog.open) dialog.close();
    current = card;
    if (!card) return;
    el("wcNav").hidden = cards.length < 2;
    el("wcCount").textContent = (index + 1) + " / " + cards.length;
    el("wcTitle").textContent = card.title;
    image.alt = card.title;
    const url = new URL(card.image_url, api).href;
    if (image.src !== url) image.src = url;
  }

  function update(list) {
    clearTimeout(expiryTimer);
    cards = list.filter(active);
    show(Math.max(0, cards.findIndex(card => card.id === current?.id)));
    const deadlines = cards.filter(c => c.expires_at).map(c => Date.parse(c.expires_at));
    if (deadlines.length) {
      expiryTimer = setTimeout(() => update(cards),
        Math.min(2147483647, Math.max(0, Math.min(...deadlines) - Date.now())));
    }
  }

  async function refresh() {
    update(cards);
    if (loading) return;
    loading = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const res = await fetch(api + "/api/v1/weather-cards", {cache: "no-store", signal: controller.signal});
      if (!res.ok) throw new Error(String(res.status));
      const {data} = await res.json();
      if (!Array.isArray(data)) throw new Error("Invalid card list");
      update(data.filter(c => c?.image_url?.startsWith("/api/v1/weather-cards/"))
        .sort((a, b) => a.order - b.order));
    } catch (error) {
      console.warn("天氣圖卡更新失敗", error);
    } finally {
      clearTimeout(timeout);
      loading = false;
    }
  }

  function move(step) {
    if (cards.length) show((cards.indexOf(current) + step + cards.length) % cards.length);
  }
  el("wcPrev").onclick = () => move(-1);
  el("wcNext").onclick = () => move(1);
  image.onerror = () => update(cards.filter(c => c !== current));
  let start, swiped = false;
  const open = el("wcOpen");
  open.addEventListener("touchstart", e => {
    start = e.touches[0];
    swiped = false;
  }, {passive: true});
  open.addEventListener("touchend", e => {
    if (!start || e.touches.length) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    swiped = Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy);
    if (swiped) move(dx < 0 ? 1 : -1);
  });
  open.onclick = e => {
    if (swiped && e.detail) { swiped = false; return; }
    el("wcLarge").src = image.src;
    el("wcLarge").alt = image.alt;
    dialog.showModal();
  };
  el("refreshRealtimeBtn").addEventListener("click", refresh);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  window.addEventListener("pageshow", e => { if (e.persisted) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 300000);
  refresh();
})();
