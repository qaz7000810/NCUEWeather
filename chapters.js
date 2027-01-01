(() => {
  const groups = {
    realtime: ['Current weather','Weather warnings','Radar','Lightning','Typhoon'],
    'changhua-alerts': ['Live alerts','Warning map'],
    'town-forecast': ['Local forecast','Forecast map'],
    'industry-weather': ['Industry weather','Livestock weather'],
    marine: ['Coastal weather','Coastal comparison'],
    rankings: ['Changhua weather'],
    'taiwan-rankings': ['Taiwan weather'],
    disaster: ['Disaster weather'],
    health: ['Health weather']
  };
  const observer = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) target.classList.toggle('chapter-visible',isIntersecting);
  });
  for (const [tab,titles] of Object.entries(groups)) {
    const page = document.querySelector('main[data-tab="' + tab + '"]');
    const name = document.querySelector('[data-tab-target="' + tab + '"]').textContent;
    if (tab !== 'realtime') {
      if (titles.length === 1) {
        const heading = document.createElement('h2');
        heading.textContent = name;
        page.prepend(heading);
      } else {
        page.querySelector('section').classList.add('chapter','chapter-overview');
      }
      page.querySelector(':scope > h2, #ioMap > h2').classList.add('chapter','chapter-map');
    }
    setup(page,name,titles);
  }

  function setup(page,name,titles) {
    const sections = [...page.querySelectorAll('.chapter')];
    const nav = document.createElement('nav');
    nav.className = 'chapter-nav';
    nav.setAttribute('aria-label',name);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let preferred;
    const links = sections.map((section,i) => {
      const title = section.matches('h2') ? section : section.querySelector(section.id === 'weatherWarnings' ? '.realtime-card:has(#alertList) h3' : 'h2,h3');
      const num = String(i+1).padStart(2,'0');
      section.dataset.number = num;
      section.dataset.label = num + '   /   ' + titles[i];
      section.setAttribute('aria-label', title.firstChild.textContent.trim());
      title.classList.add('chapter-title');
      const link = document.createElement('button');
      link.type = 'button';
      link.setAttribute('aria-label',title.firstChild.textContent.trim());
      const label = document.createElement('span');
      label.textContent = num + '  ' + title.firstChild.textContent.trim();
      link.append(label);
      link.onclick = () => {
        preferred = i;
        section.scrollIntoView({behavior:reduced.matches?'instant':'smooth'});
        update();
      };
      nav.append(link);
      return link;
    });
    page.querySelectorAll('.chapter-title,.map-shell,.nw-grid > div,.chapter .realtime-card,#weatherCards,.industry-info-panel').forEach(el=>observer.observe(el));
    if (['changhua-alerts','town-forecast','marine','rankings','taiwan-rankings','disaster'].includes(page.dataset.tab)) {
      const rail = page.querySelector('#changhuaAlertTypeList,#foMetrics,#seaRail,.metric-rail');
      function toggleRail() {
        rail.hidden = !page.classList.contains('active') ||
          sections[sections.length === 1 || page.dataset.tab === 'marine' ? 0 : 1].getBoundingClientRect().top > Math.max(110, innerHeight * .35) ||
          page.getBoundingClientRect().bottom < 110;
      }
      addEventListener('scroll',toggleRail,{passive:true});
      addEventListener('resize',toggleRail);
      new ResizeObserver(toggleRail).observe(page);
      toggleRail();
      return;
    }
    if (links.length < 2) return;
    page.append(nav);
    function update() {
      if (!page.classList.contains('active')) return;
      if (sections.some(s => s.closest('[hidden]'))) {
        nav.hidden = true;
        return;
      }
      const y = Math.max(110,innerHeight * .35);
      let active = sections.findLastIndex(section => section.getBoundingClientRect().top <= y);
      if (active > 0 && sections[active].getBoundingClientRect().top === sections[active-1].getBoundingClientRect().top && preferred !== active) active--;
      nav.hidden = active < 0 ||
        page.getBoundingClientRect().bottom < 95;
      links.forEach((link,i) => {
        const state = String(i === active);
        if (link.getAttribute('aria-current') !== state) link.setAttribute('aria-current',state);
      });
    }
    addEventListener('scroll',update,{passive:true});
    addEventListener('resize',update);
    new ResizeObserver(update).observe(page);
    update();

  }
})();
