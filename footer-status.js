(() => {
  const footer = document.querySelector('.site-info .eyebrow').parentElement;
  const names = {
    realtimeStatus:'狀態', radarStatus:'雷達回波', lightningStatus:'落雷資料',
    ncueStatus:'彰師大測站', aqiStatus:'彰化市空品', nwState:'現在天氣',
    aoStatus:'即時預警', foStatus:'鄉鎮預報', seaState:'沿海海象',
    changhuaAlertTabStatus:'預警地圖', townForecastStatus:'預報地圖',
    industryWeatherStatus:'畜牧氣象地圖', marineTabStatus:'沿海地圖'
  };
  for (const page of document.querySelectorAll('main.tab-panel')) {
    const group = document.createElement('div');
    group.className = 'footer-status eyebrow';
    group.setAttribute('aria-live','polite');
    footer.append(group);
    const controls = page.querySelector('#refreshRealtimeBtn')?.closest('section');
    if (controls) group.append(...controls.querySelectorAll('button'));
    for (const status of page.querySelectorAll('.status,#nwState,#aoStatus,#foStatus,#seaState')) {
      const parent = status.parentElement;
      const line = document.createElement('div');
      line.className = 'footer-line';
      if (status.closest('#ioMap')) line.classList.add('livestock-status');
      if (status.closest('.realtime-card')) line.classList.add('legacy-status');
      line.append((names[status.id] || '狀態') + '：',status);
      group.append(line);
      if (parent.matches('.control') && parent.children.length === 1 && parent.firstElementChild.matches('label')) parent.remove();
    }
    controls?.remove();
    const sync = () => { group.hidden = !page.classList.contains('active'); };
    new MutationObserver(sync).observe(page,{attributes:true,attributeFilter:['class']});
    sync();
  }
})();
