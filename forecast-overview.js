(() => {
  const get = id => document.getElementById(id);
  const panel = document.querySelector('[data-tab="town-forecast"]');
  const town = get('foTown'), home = get('nwTown'), body = get('foBody');
  const mapTown = get('townForecastTown'), mapMode = get('townForecastMode');
  const days = {day1:'1 天', day3:'3 天', day7:'7 天'};
  const metrics = {
    temperature:['氣溫','°C','#bd5108'], humidity:['溼度','%','#167150'],
    precipitation_probability:['降雨機率','%','#216f9f'], wind_speed:['風速','m/s','#755198'],
    apparentTemperature:['體感溫度'], comfort:['舒適度指數'], uvIndex:['紫外線指數'],
    qpesums:['1小時定量降水'], health:['健康'], air:['空品預報']
  };
  const mapMetric = get('townForecastMetric');
  const mapKeys = {precipitation_probability:'pop',wind_speed:'windSpeed'};
  const report = () => metric === 'air' || metric === 'health';
  const mapOnly = () => !report() && metrics[metric].length === 1;
  let mode = 'day1', metric = 'temperature', request, cache;
  const official = 'https://airtw.moenv.gov.tw/CHT/Forecast/Forecast_3days.aspx';
  const visible = () => panel.classList.contains('active');
  function add(parent, tag, text = '', cls = '') {
    const item = document.createElement(tag);
    item.className = cls;
    item.textContent = text;
    parent.append(item);
    return item;
  }
  const icons = {
    temperature:'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0M12 10v8M18 5h3M18 9h2',
    humidity:'M12 2Q4 12 5 16a7 7 0 0 0 14 0Q20 12 12 2ZM9 15q0 3 3 3',
    precipitation_probability:'M2 12a10 10 0 0 1 20 0Q17 9 12 12Q7 9 2 12ZM12 2V1m0 11v7a3 3 0 0 0 6 0',
    wind_speed:'M2 8h12a3 3 0 1 0-3-3M2 12h17a2 2 0 1 0-2-2M3 16h10a3 3 0 1 1-3 3',
    apparentTemperature:'M5 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0M14 6h3a2 2 0 1 0-2-2M13 10h7M14 14h3a2 2 0 1 1-2 2',
    comfort:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 9v1m8-1v1M8 15q4 5 8 0',
    uvIndex:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
    qpesums:'M6 13a4 4 0 0 1 0-8A6 6 0 0 1 17 6a4 4 0 0 1 1 7ZM7 16l-2 4m8-4-3 6m9-6-2 4',
    health:'M12 21L3 12C-2 4 7 0 12 6C17 0 26 4 21 12ZM6 12h4l2-3 2 6 2-3h2',
    air:'M4 20 17 7M6 17C0 4 17 6 21 3q0 20-15 14Z'
  };
  function menu(id, entries, change) {
    for (const [key, label] of Object.entries(entries)) {
      const button = add(get(id),'button');
      button.setAttribute('aria-label',label[0]);
      button.innerHTML = '<svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>';
      add(button,'span',label[0]);
      button.type = 'button';
      button.value = key;
      button.onclick = () => { change(key); refresh(); };
    }
  }
  function controls() {
    get('foDays').hidden = report() || metric === 'qpesums';
    panel.classList.toggle('fo-report', report());
    get('foTimelinePanel').hidden = report() || metric === 'qpesums';
    body.hidden = mapOnly();
    town.hidden = metric === 'air' || metric === 'qpesums';
    for (const button of document.querySelectorAll('#foMetrics button')) {
      button.setAttribute('aria-pressed',String(button.value === mode || button.value === metric));
    }
  }
  function number(v) {
    return v == null || typeof v === 'boolean' || !String(v).trim() || !Number.isFinite(+v) || +v <= -90 ? null : +v;
  }
  const fmt = (v, unit) => number(v) === null ? '—' : number(v) + unit;
  function stamp(value) {
    if (!value) return NaN;
    const s = value.replace(' ','T');
    return Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(s) ? s : s + '+08:00');
  }
  function slot(row) {
    const date = new Date(stamp(row.time) + 8 * 3600000);
    const hour = date.getUTCHours();
    const pad = n => String(n).padStart(2,'0');
    return {...row, day:(date.getUTCMonth()+1) + '/' + date.getUTCDate(), week:'週' + '日一二三四五六'[date.getUTCDay()],
      clock:pad(hour) + ':' + pad(date.getUTCMinutes()), night:hour < 6 || hour >= 18};
  }
  function strip(parent, label) {
    const area = add(parent,'div','','fo-scroll');
    area.tabIndex = 0;
    area.setAttribute('role','region');
    area.setAttribute('aria-label',label);
    return area;
  }
  const cardPanel = get('foCards');
  let cardPath, cardTime;
  function weather(data, path, cardsOnly = false) {
    cardPanel.replaceChildren();
    cardPath = path;
    cardTime = Date.now();
    const rows = (data.rows || []).filter(r => Number.isFinite(stamp(r.time)))
      .sort((a,b) => stamp(a.time) - stamp(b.time)).map(slot);
    if (!rows.length) return add(cardPanel,'p','目前沒有可用的預報時段。');
    const cards = strip(cardPanel,'各時段天氣，左右滑動查看');
    for (const r of rows) {
      const card = add(cards,'article','','fo-slot');
      add(card,'b',r.day + ' ' + r.week + '\n' + r.clock);
      const w = r.weather || '';
      const icon = /雷/.test(w) ? '⚡' : /雪/.test(w) ? '❄' : /雨/.test(w) ? '☂' :
        /雲|陰|霧/.test(w) ? '☁' : /晴/.test(w) ? (r.night ? '☾' : '☀') : '—';
      add(card,'span',icon,'fo-icon').style.color = r.night ? '#755198' : '#c65b00';
      add(card,'span',w || '天氣暫缺');
    }
    if (cardsOnly) return;
    if (metric === 'temperature' && rows.every(r => number(r.temperature) === null)) {
      graph(rows,'min_temperature','最低氣溫','°C','#216f9f');
      graph(rows,'max_temperature','最高氣溫','°C','#bd5108');
    } else graph(rows,metric,...metrics[metric]);
    add(body,'small','中央氣象署鄉鎮預報 · 臺灣時間 · 可左右滑動查看各時段');
  }
  function graph(rows, key, label, unit, color) {
    const box = add(body,'div','','fo-box');
    add(box,'h3',label + '趨勢（' + unit + '）');
    const values = rows.map(r => number(r[key])).filter(n => n !== null);
    if (!values.length) return add(box,'small','此時段無可用數值。');
    const lo = Math.min(...values), hi = Math.max(...values);
    add(box,'small','低 ' + lo + unit + ' · 高 ' + hi + unit + '　每 ' + ({day1:1,day3:3,day7:12})[mode] + ' 小時一筆');
    const plot = strip(box,label + '趨勢');
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    const width = Math.max(rows.length * 58,box.clientWidth - 26);
    svg.setAttribute('width',width);
    svg.setAttribute('height',232);
    svg.style.maxWidth = 'none';
    plot.append(svg);
    function draw(type,attrs,text) {
      const node = document.createElementNS(svg.namespaceURI,type);
      for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
      if (text != null) node.textContent = text;
      svg.append(node);
    }
    const points = rows.map((r,i) => {
      const value = number(r[key]), x = (i + .5) * width / rows.length;
      const y = hi === lo ? 94 : 30 + (hi - value) * 128 / (hi - lo);
      draw('line',{x1:x,x2:x,y1:10,y2:176,stroke:'#e5dfd1','stroke-dasharray':'4 4'});
      draw('text',{x,y:197,'text-anchor':'middle'},r.clock);
      draw('text',{x,y:218,'text-anchor':'middle',fill:'#68655a'},r.day);
      return {x,y,value,time:stamp(r.time),i};
    });
    let prev;
    for (const point of points) {
      if (point.value === null) continue;
      if (prev && (point.i === prev.i+1 || (key === 'wind_speed' && point.time-prev.time <= 10800000))) {
        draw('line',{x1:prev.x,y1:prev.y,x2:point.x,y2:point.y,stroke:color,'stroke-width':3});
      }
      prev = point;
    }
    for (const {x,y,value} of points) {
      if (value === null) {
        draw('text',{x,y:98,'text-anchor':'middle',fill:'#797468'},'—');
        continue;
      }
      draw('circle',{cx:x,cy:y,r:String(value).length > 3 ? 20 : 16,fill:color});
      draw('text',{x,y:y+4,'text-anchor':'middle',fill:'white'},value);
    }
  }
  function health(data) {
    add(body,'small','未來 24／72 小時 · 預估指數與官方警示分開標示');
    const grid = add(body,'div','','fo-health');
    for (const section of data.sections || []) {
      if (!['熱傷害','冷傷害','溫差提醒'].includes(section.type)) continue;
      const card = add(grid,'article','','fo-box');
      add(card,'h3',section.type);
      add(card,'small',section.description || '');
      for (const p of section.periods || []) {
        const row = add(card,'div','','fo-period');
        add(row,'b','未來 ' + p.hours + ' 小時');
        const source = p.source === 'forecast_estimate' ? '預估指數' : p.source === 'cwa_health' ? '官方警示' : '';
        add(row,'div',[source,p.label,fmt(p.index,p.unit || '')].filter(Boolean).join(' · '));
        if (p.warning) add(row,'small',p.warning);
      }
    }
    if (!grid.childElementCount) add(body,'p','目前沒有健康預報。');
  }
  function air(data) {
    add(body,'small','環境部空品區預報 · ' + (data.published_at || '').replace('T',' ').slice(0,16));
    if (data.available && data.rows?.length && !data.stale) {
      const cards = strip(cardPanel,'空氣品質預報');
      for (const row of data.rows) {
        const card = add(cards,'article','','fo-slot');
        add(card,'b',[row.date,row.period].filter(Boolean).join('\n'));
        add(card,'span',row.area || data.scope);
        const n = number(row.aqi);
        if (n === null || n < 0) add(card,'strong','AQI —');
        else {
          const grade = [50,100,150,200,300].filter(limit => n > limit).length;
          add(card,'strong','AQI ' + n).style.color = ['#167150','#896500','#ab4800','#b33624','#755198','#333'][grade];
          add(card,'b',['良好','普通','偏高','過高','嚴重','危害'][grade]);
        }
        if (row.pollutant) add(card,'small','主要污染物 ' + row.pollutant);
        if (row.secondary_pollutant) add(card,'small','次要污染物 ' + row.secondary_pollutant);
      }
    } else add(body,'p','目前沒有有效期間內的空品預報，請查看環境部最新資訊。');
    const details = add(body,'details');
    add(details,'summary','全國空品預報圖');
    details.ontoggle = () => {
      if (!details.open || details.querySelector('iframe')) return;
      const frame = add(details,'iframe');
      frame.title = '環境部全國空品預報圖';
      frame.src = official;
    };
    const link = add(body,'a','開啟環境部完整預報圖 ↗');
    link.href = official;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    if (data.content) {
      add(body,'h3',(data.content_scope || '') + '預報說明');
      if (data.stale) add(body,'b','以下說明已過期，僅供參考。');
      add(body,'p',data.content,'fo-copy');
    }
    add(body,'small','資料來源 · 環境部環境資料開放平臺 AQF_P_01、空氣品質監測網');
  }
  async function refresh(force = false) {
    controls();
    if (!visible()) return;
    const name = town.value;
    const weatherPath = 'changhua/forecast/' + encodeURIComponent(name) + '?mode=' + mode;
    const path = metric === 'air' ? 'air/forecast' : metric === 'health' ? 'health/' + encodeURIComponent(name)
      : weatherPath;
    request?.abort();
    const current = new AbortController();
    request = current;
    if (cardPath !== weatherPath) cardPanel.textContent = '讀取預報中…';
    if (path !== weatherPath && (force || cardPath !== weatherPath || Date.now()-cardTime >= 600000)) {
      fetch('https://ncueweather-483111856232.asia-east1.run.app/api/v1/' + weatherPath,
        {signal:AbortSignal.any([current.signal, AbortSignal.timeout(30000)])})
        .then(res => res.json()).then(({data}) => {
          if (town.value === name && weatherPath.endsWith('=' + mode) && ['air','health'].includes(metric)) weather(data,weatherPath,true);
        }).catch(() => {
          if (cardPath !== weatherPath && town.value === name && !current.signal.aborted) cardPanel.textContent = '逐時預報暫時無法載入';
        });
    }
    const timer = setTimeout(() => current.abort(),30000);
    const status = get('foStatus');
    body.replaceChildren();
    status.textContent = '讀取預報中…';
    try {
      if (force || cache?.path !== path || Date.now() - cache.time > 600000) {
        const res = await fetch('https://ncueweather-483111856232.asia-east1.run.app/api/v1/' + path,
          {signal:current.signal,cache:'no-store'});
        if (!res.ok) throw Error();
        const {data} = await res.json();
        if (current !== request) return;
        if (!data) throw Error();
        cache = {path,data,time:Date.now()};
      }
      const data = cache.data;
      status.textContent = metric === 'air' ? (data.scope || '全國') + '空品預報' :
        name + ' · ' + (metric === 'health' ? '健康預報' : data.label || '未來 ' + days[mode]);
      if (metric === 'air') air(data);
      else if (metric === 'health') health(data);
      else weather(data,weatherPath,mapOnly());
    } catch {
      if (current !== request) return;
      if (path === weatherPath) { cardPath = null; cardPanel.textContent = '逐時預報暫時無法載入'; }
      cache = null;
      body.replaceChildren();
      status.textContent = '預報讀取失敗，請按「更新預報」重試。';
    } finally {
      clearTimeout(timer);
      if (current === request) request = null;
    }
  }
  function select(input,value) {
    if (input.value === value || !Array.from(input.options).some(o => o.value === value)) return;
    input.value = value;
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }
  town.replaceChildren(...Array.from(home.children,group => group.cloneNode(true)));
  town.value = home.value;
  const cardTown = get('foCardTown');
  cardTown.replaceChildren(...Array.from(town.children, group => group.cloneNode(true)));
  cardTown.value = town.value;
  cardTown.onchange = () => select(home,cardTown.value);
  get('foCardRefresh').onclick = () => refresh(true);
  town.onchange = () => select(home,town.value);
  home.addEventListener('change',() => {
    cardTown.value = town.value = home.value;
    select(mapTown,town.value);
    refresh();
  });
  mapTown.addEventListener('change',() => select(home,mapTown.value));
  new MutationObserver(() => select(mapTown,town.value)).observe(mapTown,{childList:true});
  mapMode.addEventListener('change',() => {
    if (days[mapMode.value] && mode !== mapMode.value) {
      duration.value = mode = mapMode.value;
      refresh();
    }
  });
  const duration = get('foDays');
  for (const [key,label] of Object.entries(days)) duration.add(new Option(label,key));
  duration.onchange = () => select(mapMode,duration.value);
  menu('foMetrics',metrics,value => {
    metric = value;
    controls();
    if (report()) return;
    select(mapMode,metric === 'qpesums' ? 'qpesums' : mode);
    if (metric !== 'qpesums') select(mapMetric,mapKeys[metric] || metric);
  });
  get('townForecastReloadBtn').addEventListener('click', () => refresh(true));
  new MutationObserver(() => { if (visible()) refresh(); }).observe(panel,{attributes:true,attributeFilter:['class']});
  const check = () => {
    if (!document.hidden && visible() && !request && cache && Date.now()-cache.time >= 600000) refresh();
  };
  document.addEventListener('visibilitychange',check);
  setInterval(check,60000);
  refresh();
})();
