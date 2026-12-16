(() => {
  const el = id => document.getElementById('sea' + id);
  const tab = document.querySelector('[data-tab="marine"]');
  const locations = Array.from(tab.querySelectorAll('[data-marine-town]'));
  const metrics = {
    wind_speed: ['風速','沿岸風速','m/s','#ba510b'],
    wave_height: ['浪高','有效浪高','m','#216f9f'],
    current_speed: ['流速','海流速度','m/s','#755198']
  };
  const hour = 3600000;
  let area = '鹿港', metric = 'wind_speed', data, request, last = 0;
  function add(parent, tag, text = '', cls = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = cls;
    parent.append(node);
    return node;
  }
  function stamp(time) {
    if (!Number.isFinite(time)) return '—';
    return new Date(time + 8*hour).toISOString().slice(5,16).replace('-','/').replace('T',' ');
  }
  function parseTime(value) {
    const s = String(value).replace(' ','T');
    return Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(s) ? s : s + '+08:00');
  }
  function points(rows,key) {
    const byTime = new Map();
    for (const r of rows || []) {
      const time = parseTime(r.time), raw = r[key];
      if (!Number.isFinite(time)) continue;
      const n = ['string','number'].includes(typeof raw) && String(raw).trim() ? Number(raw) : NaN;
      const value = Number.isFinite(n) && (key === 'height' || n >= 0) ? n : null;
      if (value !== null || !byTime.has(time)) byTime.set(time,{time,value,type:r.type,dir:r.wind_direction});
    }
    return [...byTime.values()].sort((a,b) => a.time-b.time);
  }
  function plot(box,width,height,title) {
    const div = add(box,'div','','sea-plot');
    div.tabIndex = 0;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns,'svg');
    svg.setAttribute('width',width);
    svg.setAttribute('height',height);
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label',title + '，詳細數值見下表');
    div.append(svg);
    return (tag,attrs,text) => {
      const node = document.createElementNS(ns,tag);
      for (const [key,val] of Object.entries(attrs)) node.setAttribute(key,val);
      if (text != null) node.textContent = text;
      svg.append(node);
      return node;
    };
  }
  function table(box,headings,rows) {
    const details = add(box,'details');
    add(details,'summary','查看各時段數值');
    const grid = add(add(details,'div','','sea-plot'),'table');
    const head = add(add(grid,'thead'),'tr');
    for (const label of headings) add(head,'th',label);
    const body = add(grid,'tbody');
    for (const values of rows) {
      const row = add(body,'tr');
      for (const v of values) add(row,'td',v);
    }
  }
  const rounded = v => Math.round(v*100)/100;
  function axes(draw,width,levels,y) {
    for (const value of new Set(levels)) {
      draw('line',{x1:56,x2:width-32,y1:y(value),y2:y(value),stroke:value===0?'#918b7a':'#e4dfd3'});
      draw('text',{x:49,y:y(value)+4,'text-anchor':'end',fill:'#666258'},rounded(value));
    }
  }
  function tick(draw,x,time) {
    const [day,clock] = stamp(time).split(' ');
    draw('line',{x1:x,x2:x,y1:26,y2:215,stroke:'#e4dfd3','stroke-dasharray':'4 4'});
    draw('text',{x,y:255,'text-anchor':'middle'},clock);
    draw('text',{x,y:276,'text-anchor':'middle',fill:'#68655a'},day);
  }
  const height = v => v === null ? '暫無法推估' : (v > 0 ? '+' : '') + Math.round(v*10)/10 + 'cm';
  function paired(a,b) {
    return a && b && a.value !== null && b.value !== null && b.time-a.time <= 12*hour &&
      ((a.type === '乾潮' && b.type === '滿潮' && a.value < b.value) ||
       (a.type === '滿潮' && b.type === '乾潮' && a.value > b.value));
  }
  function tide() {
    const box = el('Tide'), scroll = box.querySelector('.sea-plot')?.scrollLeft || 0;
    box.replaceChildren();
    if (area === '崙尾灣') return;
    const now = Date.now(), start = now-6*hour;
    const all = points(data.tides,'height');
    const rows = all.filter(p => p.time >= start);
    const valid = rows.filter(p => p.value !== null && ['滿潮','乾潮'].includes(p.type));
    const heading = add(box,'h3','潮位變化');
    if (!valid.length) return add(box,'small','目前沒有可用的潮汐預報。');
    const idx = all.findIndex(p => p.time > now);
    const a = idx < 0 ? all.at(-1) : all[idx-1], b = all[idx];
    let current = a?.time === now ? a.value : null;
    if (paired(a,b)) {
      const t = (now-a.time)/(b.time-a.time);
      current = a.value + (b.value-a.value)*t*t*(3-2*t);
      add(heading,'span',b.value > a.value ? '（漲潮中）' : '（退潮中）');
    }
    const readings = add(box,'div','','sea-readings');
    add(readings,'b','目前潮位 · ' + stamp(now) + ' · ' + height(current));
    for (const p of valid.filter(p => p.time > now).slice(0,2))
      add(readings,'b','接續' + p.type + ' · ' + stamp(p.time) + ' · ' + height(p.value));
    add(box,'small','紅點為滿潮，藍點為乾潮，綠點為目前推估潮位。曲線依潮汐預報推估，非即時實測。');
    const end = Math.max(now,rows.at(-1).time);
    const minGap = Math.min(3*hour,...valid.slice(1).map((p,i) => p.time-valid[i].time));
    const width = Math.max(850,box.clientWidth-30,Math.ceil((end-start)/Math.max(minGap,hour/2)*54)+100);
    const x = time => 56+(time-start)/(end-start)*(width-96);
    const extent = Math.max(10,...all.map(p => Math.abs(p.value)));
    const y = v => 120-v/extent*79;
    const draw = plot(box,width,290,'潮位變化（cm）');
    axes(draw,width,[-extent,0,extent],y);
    tick(draw,56,start);
    for (let time=Math.ceil((start+8*hour)/(6*hour))*6*hour-8*hour;time<=end;time+=6*hour)
      if (x(time)>112) tick(draw,x(time),time);
    const clip = draw('clipPath',{id:'seaClip'});
    clip.append(draw('rect',{x:56,y:0,width:width-56,height:240}));
    let incomplete = all[0].time > start;
    for (let i=1;i<all.length;i++) {
      const left = all[i-1], right = all[i];
      if (right.time < start) continue;
      if (!paired(left,right)) { incomplete = true; continue; }
      const x1=x(left.time), x2=x(right.time), y1=y(left.value), y2=y(right.value), dx=(x2-x1)/3;
      draw('path',{d:`M ${x1} ${y1} C ${x1+dx} ${y1}, ${x2-dx} ${y2}, ${x2} ${y2}`,
        fill:'none',stroke:'#869bb1','stroke-width':3,'clip-path':'url(#seaClip)'});
    }
    const lastX = {};
    for (const p of valid) {
      const high = p.type === '滿潮', color = high ? '#c32828' : '#176aaf';
      const px = x(p.time), py = y(p.value);
      draw('circle',{cx:px,cy:py,r:5,fill:color,stroke:'white'});
      const tx = Math.min(width-24,Math.max(px,(lastX[p.type] ?? -60)+49));
      lastX[p.type] = tx;
      draw('text',{x:Math.min(tx,width-22),y:py+(high?-14:23),fill:color,'font-weight':700,'text-anchor':'middle'},stamp(p.time).slice(6));
    }
    if (current !== null) draw('circle',{cx:x(now),cy:y(current),r:7,fill:'#158351',stroke:'white','stroke-width':2});
    box.querySelector('.sea-plot').scrollLeft = scroll;
    add(box,'small',stamp(start)+' ～ '+stamp(end)+'（臺灣時間） · 單位 cm · 可左右滑動');
    if (incomplete) add(box,'small','部分時段缺少相鄰潮汐資料，該段不繪製曲線。');
    table(box,['時間','潮汐','潮位'],valid.map(p => [stamp(p.time),p.type,height(p.value)]));
  }

  function force(v) {
    return [0.3,1.6,3.4,5.5,8,10.8,13.9,17.2,20.8,24.5,28.5,32.7].filter(bound => v >= bound).length+'級';
  }
  const arrows = {北:'↓',東北:'↙',東:'←',東南:'↖',南:'↑',西南:'↗',西:'→',西北:'↘'};
  function series() {
    const box = el('Series');
    box.replaceChildren();
    for (const btn of el('Metrics').children) btn.setAttribute('aria-pressed',String(btn.value === metric));
    const [,title,unit,color] = metrics[metric], wind = metric === 'wind_speed';
    const rows = points(data.lunwei,metric), valid = rows.filter(p => p.value !== null);
    add(box,'h3',title + '（' + unit + '）');
    if (!valid.length) return add(box,'small','此地點目前沒有可用的' + title + '資料。');
    const now = Date.now();
    const nearest = valid.reduce((a,b) => Math.abs(a.time-now) <= Math.abs(b.time-now) ? a : b);
    const low = Math.min(...valid.map(p => p.value)), high = Math.max(...valid.map(p => p.value));
    const obs = data.marine_source?.includes('觀測');
    add(box,'b',(obs?'最近觀測':'最近預報時段')+' · '+stamp(nearest.time)+' · '+nearest.value+unit).style.color = color;
    add(box,'small','低 '+low+unit+' · 高 '+high+unit + (wind ? ' · 圓內為蒲福風級，折線為風速。' : ''));
    const directions = rows.some(p => p.dir);
    if (directions) add(box,'small','下方文字為同時段風向，箭頭指向風吹往的方向。');
    const first = rows[0].time, end = rows.at(-1).time;
    const step = Math.min(...rows.slice(1).map((p,i) => p.time-rows[i].time));
    const width = Math.max(300,box.clientWidth-30,Math.ceil((end-first)/step*82)+112);
    const x = time => 64+(time-first)/(end-first||1)*(width-112);
    const y = value => high === low ? 118 : 190-(value-low)/(high-low)*144;
    const draw = plot(box,width,directions?350:290,title);
    axes(draw,width,[low,(low+high)/2,high],y);
    for (const p of rows) tick(draw,x(p.time),p.time);
    for (let i=1;i<rows.length;i++) {
      const a=rows[i-1],b=rows[i];
      if (a.value === null || b.value === null || b.time-a.time > 3*hour) continue;
      draw('line',{x1:x(a.time),x2:x(b.time),y1:y(a.value),y2:y(b.value),stroke:color,'stroke-width':3});
    }
    for (const p of rows) {
      const px = x(p.time);
      if (p.value !== null) {
        const label = wind ? force(p.value) : String(rounded(p.value));
        draw('circle',{cx:px,cy:y(p.value),r:Math.max(17,5+label.length*4),fill:color});
        draw('text',{x:px,y:y(p.value)+4,'text-anchor':'middle',fill:'white'},label);
      } else draw('text',{x:px,y:118,'text-anchor':'middle'},'—');
      if (directions) {
        const arrow = arrows[String(p.dir).trim().replace(/^偏/,'').replace(/風$/,'')];
        draw('text',{x:px,y:309,'text-anchor':'middle',fill:color,'font-size':24},arrow || '');
        draw('text',{x:px,y:335,'text-anchor':'middle',fill:color},p.dir || '—');
      }
    }
    add(box,'small',stamp(first)+' ～ '+stamp(end)+'（臺灣時間） · 可左右滑動');
    table(box,['時間',title,wind?'風級':'風向'],rows.map(p => [stamp(p.time),p.value === null ? '—' : p.value+unit,
      wind ? (p.value === null ? '—' : force(p.value)) : p.dir || '—']));
  }
  function activate() {
    for (const btn of el('Areas').children) btn.setAttribute('aria-pressed',String(btn.value === area));
  }
  async function refresh() {
    if (!tab.classList.contains('active')) return;
    request?.abort();
    const current = new AbortController();
    request = current;
    const timeout = setTimeout(() => current.abort(),35000);
    last = Date.now();
    data = null;
    el('Tide').replaceChildren();
    el('Series').replaceChildren();
    el('Metrics').hidden = true;
    el('State').textContent = '正在讀取'+area+'海象…';
    try {
      const response = await fetch('https://ncueweather-483111856232.asia-east1.run.app/api/v1/marine/'+encodeURIComponent(area),
        {cache:'no-store',signal:current.signal});
      if (!response.ok) throw Error();
      const result = await response.json();
      if (current !== request) return;
      if (!result.data || result.data.area !== area) throw Error();
      data = result.data;
      el('State').textContent = (data.marine_source || area+'沿岸') + ' · 更新時間 ' + stamp(parseTime(data.updated_at)) + '（臺灣時間）';
      if (area === '崙尾灣' && !points(data.lunwei,metric).some(p => p.value !== null))
        metric = Object.keys(metrics).find(key => points(data.lunwei,key).some(p => p.value !== null)) || metric;
      tide();
      el('Metrics').hidden = false;
      series();
    } catch {
      if (current !== request) return;
      data = null;
      el('State').textContent = area+'海象讀取失敗，請按「更新海象」重試。';
    } finally {
      clearTimeout(timeout);
      if (current === request) request = null;
    }
  }
  function select(name) {
    if (!name || name === area) return;
    area = name;
    activate();
    refresh();
  }
  for (const original of locations) {
    if (!original.dataset.marineTown) continue;
    const name = original.textContent.trim();
    const button = add(el('Areas'),'button',name);
    button.type = 'button';
    button.value = name;
    button.onclick = () => { select(name); original.click(); };
    new MutationObserver(() => {
      if (original.classList.contains('active')) select(name);
    }).observe(original,{attributes:true,attributeFilter:['class']});
  }
  for (const [key,[label]] of Object.entries(metrics)) {
    const btn = add(el('Metrics'),'button',label);
    btn.type = 'button';
    btn.value = key;
    btn.onclick = () => { metric = key; if (data) series(); };
  }
  activate();
  el('Reload').onclick = refresh;
  document.getElementById('reloadMarineBtn').addEventListener('click',refresh);
  function check() {
    if (document.hidden || !tab.classList.contains('active') || request) return;
    if (Date.now()-last >= 600000 || !data) refresh();
    else tide();
  }
  new MutationObserver(check).observe(tab,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',check);
  setInterval(() => {
    if (!document.hidden && tab.classList.contains('active') && !request) {
      if (Date.now()-last >= 600000) refresh();
      else if (data && !el('Tide').querySelector('details[open]')) tide();
    }
  },60000);
  check();
})();
