(() => {
  const el = name => document.getElementById('nw' + name);
  const put = (name, text) => el(name).textContent = text;
  const regions = [
  { name: '北區', towns: ['彰化市', '和美鎮', '花壇鄉', '秀水鄉', '大村鄉', '埔鹽鄉', '埔心鄉', '溪湖鎮', '芬園鄉'] },
  { name: '南區', towns: ['員林市', '永靖鄉', '社頭鄉', '田中鎮', '田尾鄉', '北斗鎮', '埤頭鄉', '溪州鄉', '二水鄉'] },
  { name: '沿海區', towns: ['鹿港鎮', '伸港鄉', '線西鄉', '福興鄉', '芳苑鄉', '大城鄉', '二林鎮', '竹塘鄉'] },
];
  const town = el('Town');
  for (const region of regions) {
    const group = document.createElement('optgroup');
    group.label = region.name;
    for (const name of region.towns) group.append(new Option(name, name));
    town.append(group);
  }
  const key = 'ncue-weather:selected-town';
  try {
    const saved = localStorage.getItem(key);
    if (regions.some(r => r.towns.includes(saved))) town.value = saved;
  } catch {}
  const number = v => v != null && String(v).trim() && Number.isFinite(+v) && +v > -90 ? +v : null;
  const fmt = (v, unit = '') => number(v) === null ? '—' : number(v) + unit;
  const time = v => v ? v.replace('T',' ').slice(0,16) : '—';
  const period = d => time(d.starts_at) + ' ～ ' + time(d.ends_at);
  const requests = new Map();
  async function load(id, path, render, error) {
    requests.get(id)?.abort();
    const controller = new AbortController();
    requests.set(id, controller);
    const timer = setTimeout(() => controller.abort(), 35000);
    try {
      const response = await fetch('https://ncueweather-483111856232.asia-east1.run.app/api/v1/' + path,
        {signal: controller.signal, cache: 'no-store'});
      if (!response.ok) throw Error();
      const {data} = await response.json();
      if (!data) throw Error();
      if (requests.get(id) === controller) render(data);
    } catch {
      if (requests.get(id) === controller) put(id, error);
    } finally {
      clearTimeout(timer);
      if (requests.get(id) === controller) requests.delete(id);
    }
  }

  let position, station, cleared = false, locationRequest = 0;
  function stationName() {
    if (!station) return;
    let name = station.station || '測站暫缺';
    if (position && number(station.latitude) !== null && number(station.longitude) !== null) {
      const rad = Math.PI / 180;
      const dx = (position.longitude - station.longitude) * Math.cos(position.latitude * rad);
      const km = 111.2 * Math.hypot(dx, position.latitude - station.latitude);
      name += ' · 距您約 ' + km.toFixed(1) + ' km';
    }
    put('Station', name);
  }
  function renderAir(air) {
    put('Air', (air.station || '') + ' · AQI ' + fmt(air.aqi) + '  ' + (air.aqi_level || ''));
    el('Rings').replaceChildren();
    for (const [field, label, max] of [['pm25','PM2.5',300],['pm10','PM10',500],['o3','O₃',500]]) {
      const value = number(air[field]), grade = air[field + '_level'] || '—';
      const col = document.createElement('div');
      col.innerHTML = '<b class="nw-ring"></b><strong></strong><div></div><small></small>';
      const [ring, level, title, unit] = col.children;
      ring.textContent = fmt(value);
      level.textContent = grade;
      level.style.color = ring.style.color = grade === '良好' ? '#167150' : grade === '普通' ? '#896500' : grade === '—' ? '#666' : '#b33624';
      if (value !== null && value >= 0) {
        const angle = Math.min(value / max, 1) * Math.PI * 2;
        const dot = document.createElement('i');
        dot.style.left = (50 - 53 * Math.sin(angle)) + '%';
        dot.style.top = (50 + 53 * Math.cos(angle)) + '%';
        ring.append(dot);
      }
      title.textContent = label;
      unit.textContent = field === 'o3' ? 'ppb' : 'μg/m³';
      el('Rings').append(col);
    }
  }
  function render({observation: o = {}, rain = {}, air_quality, forecast}) {
    el('Local').hidden = false;
    o ||= {};
    rain ||= {};
    station = o;
    stationName();
    const [t, low, high] = [o.temperature_c, o.daily_low_temperature_c, o.daily_high_temperature_c].map(number);
    put('Condition', town.value + ' · ' + (o.condition || '即時觀測'));
    put('Temp', fmt(t));
    put('Feels', '體感 ' + fmt(o.apparent_temperature_c,'°C'));
    const range = low !== null && high !== null && t !== null && low <= t && t <= high;
    el('Range').style.display = range ? 'block' : 'none';
    if (range) {
      const path = el('Curve');
      const point = path.getPointAtLength(path.getTotalLength() * (high === low ? .5 : (t-low)/(high-low)));
      el('Dot').setAttribute('transform', 'translate(' + point.x + ' ' + point.y + ')');
      put('Low', low + '°C');
      put('High', high + '°C');
    }
    put('Time', time(o.observed_at) + (range ? ' · 光點表示目前溫度（℃）' : ' · 單位 ℃'));
    el('Metrics').replaceChildren();
    for (const [label, value, unit] of [
      ['日最低溫',low,'°C'],['日最高溫',high,'°C'],['溼度',o.humidity_percent,'%'],
      ['1小時雨量',rain.past_1h_mm,'mm'],['3小時雨量',rain.past_3h_mm,'mm'],
      ['24小時雨量',rain.past_24h_mm,'mm'],['平均風',o.wind_speed_ms,'m/s'],['陣風',o.gust_speed_ms,'m/s']
    ]) {
      const cell = document.createElement('div'), b = document.createElement('b');
      b.textContent = fmt(value,unit);
      cell.append(label,b);
      el('Metrics').append(cell);
    }
    put('RainStation','雨量站 · ' + (rain.station || '—') + ' · ' + time(rain.observed_at));
    renderAir(air_quality || {});
    put('Forecast',forecast?.description || '暫無鄉鎮預報');
    put('State','');
    el('Local').hidden = false;
  }
  function local() {
    cleared = false;
    el('Local').hidden = true;
    put('State','正在讀取' + town.value + '天氣…');
    load('State','weather/' + encodeURIComponent(town.value),render,'天氣讀取失敗，請點「更新全部」重試。');
  }
  function signal(n) {
    n = number(n);
    if (n === null) return '無降雨訊號';
    const index = [20,30,40,50,60].filter(bound => n >= bound).length;
    const grade = ['','小雨','中雨','大雨','豪雨','大豪雨'][index];
    return (grade ? '有' + grade + '訊號' : '無降雨訊號') + '（' + Math.max(0,n) + 'dBZ）';
  }
  let townPoint;
  document.addEventListener('town-center',e=>{
    townPoint=e.detail;
    if (!cleared && !position) signals();
  });
  function signals() {
    const point = position || townPoint;
    if (!point) return;
    const query = '?lat=' + point.latitude + '&lon=' + point.longitude;
    el('Signals').hidden = false;
    put('Radar','查詢中…');
    put('Estimate','查詢中…');
    load('Radar','changhua/radar/location' + query,d => {
      const nearby = v => signal(v?.has_rain == null ? null : v.max_dbz);
      put('Radar', (position ? '目前位置' : town.value+'中心') + ' · ' + signal(d.available ? d.dbz : null) +
        '\n3公里範圍內 · ' + nearby(d.nearby) + '\n5公里範圍內 · ' + nearby(d.nearby_5km) +
        '\n' + time(d.updated_at));
    },'雷達資料讀取失敗');
    load('Estimate','weather/qpf/location' + query,d => {
      put('Estimate',d.available && Date.parse(d.ends_at) > Date.now() ?
        (d.rain_mm > 0 ? '降雨推估 → ' + fmt(d.rain_mm,'毫米') : '無降雨訊號') + '\n' + period(d)
        : '暫無有效預報');
    },'降雨推估讀取失敗');
  }
  el('Locate').onclick = () => {
    const id = ++locationRequest;
    if (cleared) { map(); document.dispatchEvent(new Event('echo-refresh')); }
    cleared = false;
    position = null;
    stationName();
    put('Radar','定位後顯示附近回波');
    put('Estimate','定位後顯示降雨預報');
    requests.get('Radar')?.abort();
    requests.get('Estimate')?.abort();
    requests.delete('Radar');
    requests.delete('Estimate');
    document.dispatchEvent(new CustomEvent('echo-center'));
    put('Location','正在定位…');
    const failed = () => {
      if (id === locationRequest) put('Location','未取得定位，仍可使用鄉鎮選單查看天氣。');
    };
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition(p => {
      if (id !== locationRequest) return;
      position = p.coords;
      document.dispatchEvent(new CustomEvent('echo-center',{detail:position}));
      put('Location','以下降雨訊號依裝置目前位置顯示');
      stationName();
      signals();
    },failed,{timeout:12000});
  };
  function map() {
    el('Pictures').hidden = false;
    el('Image').hidden = true;
    el('Legend').replaceChildren();
    put('Period','讀取中…');
    load('Period','weather/qpf',d => {
      if (!d.available || !d.image || !(Date.parse(d.ends_at) > Date.now())) {
        put('Period','暫無有效預報');
        return;
      }
      put('Period',period(d) + ' · 累積雨量（mm） · 每10分鐘更新');
      el('Image').src = d.image;
      el('Image').hidden = false;
      for (const item of [...(d.legend || []).filter(i => i.minimum > 0), {color:d.missing_color}]) {
        const chip = document.createElement('span');
        chip.textContent = item.minimum ? '≥ ' + item.minimum : '無資料';
        chip.style.borderColor = item.color;
        el('Legend').append(chip);
      }
    },'降水預報讀取失敗');
  }

  town.onchange = () => {
    locationRequest++;
    position = null;
    el('Signals').hidden = true;
    put('Location','使用目前位置後，可查看所在地及周邊降雨訊號。');
    for (const id of ['Radar','Estimate']) { requests.get(id)?.abort(); requests.delete(id); }
    document.dispatchEvent(new CustomEvent('echo-center'));
    if (cleared) { map(); signals(); document.dispatchEvent(new Event('echo-refresh')); }
    try { localStorage.setItem(key,town.value); } catch {}
    local();
  };
  function refresh() { local(); signals(); map(); }
  document.getElementById('refreshRealtimeBtn').addEventListener('click',refresh);
  document.getElementById('clearRealtimeBtn').addEventListener('click',() => {
    cleared = true;
    locationRequest++;
    position = station = null;
    requests.forEach(c => c.abort());
    requests.clear();
    el('Local').hidden = el('Signals').hidden = true;
    el('Pictures').hidden = true;
    put('State','已清空，點「更新全部」重新載入。');
    put('Location','');
  });
  setInterval(() => {
    if (!document.hidden && !cleared && el('Town').getClientRects().length) {
      refresh();
      document.dispatchEvent(new Event('echo-refresh'));
    }
  },600000);
  refresh();
})();
