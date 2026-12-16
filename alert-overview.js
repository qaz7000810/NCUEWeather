(() => {
  const el = id => document.getElementById('ao' + id);
  const town = document.getElementById('nwTown');
  const tab = document.querySelector('[data-tab="changhua-alerts"]');
  const titles = {lightning:'落雷', heat:'高溫', cold:'低溫', foehn:'焚風', rain:'強降雨', wind:'強風', air:'空品不良'};
  const pollutants = ['aqi','pm25','pm10','o3'];
  const labels = {temperature:'觀測溫度', apparent:'體感溫度', wind:'平均風', gust:'強陣風',
    rain_1h:'1 小時雨量', rain_3h:'3 小時雨量', rain_24h:'24 小時雨量', aqi:'AQI',
    pm25:'PM2.5', pm10:'PM10', o3:'O₃ 臭氧', foehn:'焚風事件發生鄉鎮', events:'落雷發生鄉鎮'};
  const units = {temperature:'°C', apparent:'°C', wind:'m/s', gust:'m/s', rain_1h:'mm',
    rain_3h:'mm', rain_24h:'mm', pm25:'μg/m³', pm10:'μg/m³', o3:'ppb'};
  const scheduled = ['lightning','heat','cold','foehn','rain','wind', ...pollutants];
  const storeKey = 'ncue-weather:watched-towns';
  const options = Array.from(town.options, o => o.value);
  let watched = new Set(), snapshot, controller, last = 0;
  try {
    const stored = JSON.parse(localStorage.getItem(storeKey));
    if (Array.isArray(stored)) watched = new Set(stored.filter(name => options.includes(name)));
  } catch {}
  function add(parent, tag, text = '', cls = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = cls;
    parent.append(node);
    return node;
  }
  function timestamp(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return '時間暫缺';
    return new Date(value).toLocaleString('zh-TW', {timeZone:'Asia/Taipei', hour12:false,
      month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'});
  }
  function card(parent, title, note, active) {
    const box = add(parent,'article','','ao-card' + (active ? ' ao-active' : ''));
    const head = add(box,'div','','ao-title');
    add(head,'b',title);
    add(head,'small',note);
    return box;
  }
  function choose() {
    el('Choices').replaceChildren();
    for (const region of town.children) {
      const col = add(el('Choices'),'div');
      add(col,'b',region.label);
      for (const option of region.children) {
        const name = option.value, label = add(col,'label');
        const input = add(label,'input');
        input.type = 'checkbox';
        input.disabled = name === town.value;
        input.checked = input.disabled || watched.has(name);
        label.append(name);
        input.onchange = () => {
          if (input.checked) watched.add(name);
          else watched.delete(name);
          try {
            localStorage.setItem(storeKey,JSON.stringify([...watched]));
            el('Save').textContent = '已儲存';
          } catch { el('Save').textContent = '瀏覽器無法儲存，選擇僅本次有效。'; }
          if (snapshot) local(snapshot);
        };
      }
    }
  }

  // The API supplies threshold hits. Merge air pollutants by town without counting a town twice.
  function normalize(data) {
    const topics = [], missing = new Set(), affected = new Set();
    const sourceNames = {weather:'氣象觀測',rain:'雨量',air:'空氣品質',lightning:'落雷'};
    for (const [name, ok] of Object.entries(data.sources || {})) {
      if (!ok) missing.add(sourceNames[name] || name);
    }
    if (!Array.isArray(data.groups)) throw Error('Invalid alert groups');
    for (const id of scheduled) {
      const group = data.groups.find(g => g.id === id);
      if (!group?.available || !Array.isArray(group.items)) missing.add(labels[id] || titles[id]);
    }
    for (const [id,title] of Object.entries(titles)) {
      const groups = data.groups.filter(g => id === 'air' ? pollutants.includes(g.id) : g.id === id);
      const rows = [], towns = new Set();
      for (const group of groups) {
        if (!group.available) continue;
        for (const item of group.items || []) {
          for (const m of item.measurements || []) {
            rows.push({...m,town:item.town});
            towns.add(item.town);
            affected.add(item.town);
          }
        }
      }
      if (rows.length) topics.push({id,title,rows,towns,threshold:groups.map(g => g.threshold).filter(Boolean).join('、')});
    }
    return {topics,missing,affected,data};
  }
  function local({topics, missing, data}) {
    el('Local').replaceChildren();
    for (const name of new Set([town.value,...watched])) {
      const hits = topics.flatMap(g => g.rows.filter(m => m.town === name));
      const box = card(el('Local'),name,name === town.value ? '目前鄉鎮' : '已關注',hits.length);
      if (!hits.length) add(box,'div',missing.size ? '已取得資料中未見達標項目，部分資料暫缺。' : '所有項目均未達預警門檻');
      for (const m of hits) {
        const row = add(box,'div','','ao-title');
        add(row,'span',labels[m.metric] || m.metric);
        add(row,'strong',['events','foehn'].includes(m.metric) ? '提醒' : String(m.value) + (units[m.metric] || ''));
      }
      const info = data.towns?.find(t => t.town === name);
      if (info) {
        add(box,'small','鄰近氣象站 · ' + (info.station || '—') + '　空品站 · ' + (info.air_station || '—'));
        if (info.observed_at) add(box,'small',timestamp(info.observed_at));
      }
    }
  }
  function countyValue(m) {
    if (['events','foehn'].includes(m.metric)) return m.town;
    let value = m.value;
    if (['wind','gust'].includes(m.metric)) {
      const level = [0.3,1.6,3.4,5.5,8,10.8,13.9,17.2,20.8,24.5,28.5,32.7].filter(n => value >= n).length;
      value = level + '級';
    } else if (['temperature','apparent'].includes(m.metric)) value += '°C';
    return m.town + '（' + value + '）';
  }
  function county({topics,missing}) {
    const root = el('County');
    root.replaceChildren();
    if (!topics.length) add(root,'div',missing.size ? '部分資料暫缺，無法完整判定全縣預警。' : '所有鄉鎮均未達預警標準');
    for (const topic of topics) {
      const box = card(root,topic.title + '提醒',topic.towns.size + ' 個鄉鎮',true);
      add(box,'small',topic.threshold.replaceAll('／','\n'));
      for (const metric of new Set(topic.rows.map(m => m.metric))) {
        add(box,'div','【' + (labels[metric] || metric) + '】','ao-label');
        const events = ['events','foehn'].includes(metric);
        const list = add(box,'div','','ao-values' + (events ? ' ao-events' : ''));
        for (const row of topic.rows.filter(m => m.metric === metric)) add(list,'span',countyValue(row));
      }
      if (topic.id === 'air') add(box,'div','註：鄰近鄉鎮請同步注意','ao-label');
    }
  }
  function dust(data) {
    const root = el('Dust');
    root.replaceChildren();
    const forecast = data?.forecast;
    const sand = forecast?.alert_active === true && !forecast.stale;
    if (!data?.alerts?.length && !sand) return;
    const box = card(root,'揚塵與境外污染提醒','環境部',true);
    if (data.alerts?.length) {
      add(box,'div','【揚塵】PM10 ≥ 150 μg/m³','ao-label');
      for (const s of data.alerts) {
        add(box,'div',s.station + '（' + s.pm10 + '） · 風速 ' + (s.wind_speed == null ? '無資料' : s.wind_speed + 'm/s'));
      }
    }
    if (sand) {
      add(box,'div','【沙塵暴】全縣預警','ao-label');
      add(box,'small','依環境部公告文字自動判讀 · ' + timestamp(forecast.published_at));
      add(box,'strong',forecast.subject || '');
      if (forecast.content !== forecast.subject) add(box,'div',forecast.content || '');
    }
    add(box,'small','資料來源 · 環境部環境資料開放平臺');
  }
  async function refresh() {
    controller?.abort();
    const request = new AbortController();
    controller = request;
    const timeout = setTimeout(() => request.abort(),35000);
    el('Status').textContent = '正在更新預警…';
    try {
      const res = await fetch('https://ncueweather-483111856232.asia-east1.run.app/api/v1/alerts/overview',
        {cache:'no-store',signal:request.signal});
      if (!res.ok) throw Error();
      const {data} = await res.json();
      if (controller !== request) return;
      snapshot = normalize(data);
      local(snapshot);
      county(snapshot);
      dust(data.dust);
      el('Summary').hidden = false;
      el('Topics').textContent = snapshot.topics.length;
      el('Towns').textContent = snapshot.affected.size;
      el('Warning').textContent = snapshot.missing.size ?
        [...snapshot.missing].join('、') + '資料暫缺，統計僅包含已取得的資料。' : '';
      el('Status').textContent = '七大類統計 · 查詢時間 ' + timestamp(data.updated_at) + '（臺灣時間）';
      last = Date.now();
    } catch {
      if (controller !== request) return;
      snapshot = null;
      last = 0;
      el('Summary').hidden = true;
      for (const name of ['Local','County','Dust','Warning']) el(name).replaceChildren();
      el('Status').textContent = '無法取得預警總覽，請按「更新總覽」重試。';
    } finally {
      clearTimeout(timeout);
      if (controller === request) controller = null;
    }
  }
  function check() {
    if (!controller && !document.hidden && tab.classList.contains('active') && Date.now() - last >= 300000) refresh();
  }
  choose();
  town.addEventListener('change',() => {
    choose();
    if (snapshot) local(snapshot);
  });
  el('Refresh').onclick = refresh;
  document.getElementById('changhuaAlertReloadBtn').addEventListener('click',refresh);
  new MutationObserver(check).observe(tab,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',check);
  setInterval(check,30000);
  check();
})();
