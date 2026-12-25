(() => {
  const video = document.querySelector('.sky-banner video');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const staticSky = () => reduced.matches || navigator.connection?.saveData;
  let visible = false;
  function sync() {
    if (!visible || staticSky() || document.hidden) video.pause();
    else video.play().catch(() => {}); // Keep poster if autoplay is blocked.
  }
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !staticSky()) video.currentTime = 0;
    sync();
  }).observe(video);

  const charts = '#nwRange,#forecastOverview svg,#industryOverview svg,#seaOverview svg,main canvas:not(.leaflet-zoom-animated)';
  const numbers = '#nwTemp,#nwFeels,#nwAir,#nwMetrics b,.nw-ring,#foBody strong,#ioContent strong';
  const selector = charts + ',' + numbers;
  const running = new WeakMap();
  function replay(el) {
    if (reduced.matches) return;
    if (el.matches(charts)) {
      el.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0)'}],
        {duration:900,easing:'ease-out'});
      return;
    }
    const node = el.firstChild;
    if (node?.nodeType !== Node.TEXT_NODE) return;
    const original = node.data;
    const match = original.match(/-?\d+(?:\.\d+)?/);
    if (!match || /\d/.test(original.slice(match.index + match[0].length))) return;
    const decimals = match[0].split('.')[1]?.length || 0;
    let previous = original, frame;
    const start = performance.now();
    function stop() {
      cancelAnimationFrame(frame);
      if (node.data === previous) node.data = original;
      running.delete(el);
    }
    function step(now) {
      const t = Math.max(0,(now-start)/700);
      if (t >= 1 || reduced.matches || node.data !== previous || node.parentNode !== el) return stop();
      previous = original.replace(match[0],(+match[0]*(1-(1-t)**3)).toFixed(decimals));
      node.data = previous;
      frame = requestAnimationFrame(step);
    }
    running.set(el,stop);
    frame = requestAnimationFrame(step);
  }
  const watcher = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const el = entry.target;
      running.get(el)?.();
      if (entry.isIntersecting) replay(el);
    }
  });
  function scan(root, add) {
    if (root.nodeType !== 1) return;
    function track(el) {
      if (add) watcher.observe(el);
      else { watcher.unobserve(el); running.get(el)?.(); }
    }
    if (root.matches(selector)) track(root);
    root.querySelectorAll(selector).forEach(track);
  }
  scan(document.body,true);
  new MutationObserver(records => {
    for (const record of records) {
      record.removedNodes.forEach(n => scan(n,false));
      record.addedNodes.forEach(n => scan(n,true));
      if (record.target.matches(numbers)) {
        running.get(record.target)?.();
        watcher.unobserve(record.target);
        watcher.observe(record.target);
      }
    }
  }).observe(document.body,{childList:true,subtree:true});
  reduced.addEventListener('change', sync);
  // Wait for the existing tab handler to reveal the destination before measuring it.
  let pendingScroll;
  function reveal(target) {
    cancelAnimationFrame(pendingScroll);
    pendingScroll = requestAnimationFrame(() => {
      target?.scrollIntoView({block:'start', behavior:reduced.matches ? 'instant' : 'smooth'});
    });
  }
  const nav = document.querySelector('.sky-top .tabs');
  nav.addEventListener('click', event => {
    const button = event.target.closest('[data-tab-target]');
    if (button) reveal(document.querySelector('main[data-tab="' + button.dataset.tabTarget + '"]'));
  });
  document.querySelector('.sky-copy a').addEventListener('click', event => {
    event.preventDefault();
    const home = nav.querySelector('[data-tab-target="realtime"]');
    if (!home.classList.contains('active')) home.click();
    reveal(document.getElementById('nowWeather'));
  });
})();

(() => {
  const bar = document.querySelector('.sky-top');
  const tabs = bar.querySelector('.tabs');
  function centerActive() {
    const selected = tabs.querySelector('.active');
    if (!selected || tabs.scrollWidth <= tabs.clientWidth) return;
    tabs.scrollLeft += selected.getBoundingClientRect().left - tabs.getBoundingClientRect().left
      + (selected.offsetWidth - tabs.clientWidth) / 2;
  }
  function updateBar() {
    const floating = window.scrollY > 36;
    if (bar.classList.contains('floating') === floating) return;
    bar.classList.toggle('floating', floating);
    if (floating) centerActive();
    else tabs.scrollLeft = 0;
  }
  window.addEventListener('scroll', updateBar, {passive:true});
  tabs.addEventListener('click', () => requestAnimationFrame(centerActive));
  window.addEventListener('resize', centerActive);
  updateBar();
})();

(() => {
  const toggle = document.querySelector('.nav-toggle');
  const tabs = document.getElementById('weatherTabs');
  const expanded = () => toggle.getAttribute('aria-expanded') === 'true';
  function close() {
    if (tabs.contains(document.activeElement)) toggle.focus({preventScroll:true});
    toggle.setAttribute('aria-expanded','false');
  }
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded',String(!expanded()));
    tabs.scrollTop = 0;
  });
  document.addEventListener('click', event => {
    if (expanded() && !toggle.contains(event.target)) close();
  });
  document.addEventListener('focusin', event => {
    if (expanded() && !event.target.closest('.sky-top')) close();
  });
  document.addEventListener('keydown', event => {
    if (expanded() && event.key === 'Escape') close();
  });
  matchMedia('(max-width:900px)').addEventListener('change',close);
})();
