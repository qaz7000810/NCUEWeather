(() => {
  const get = id => document.getElementById(id);
  const tab = document.querySelector('[data-tab="industry-weather"]');
  const home = get('nwTown'), town = get('ioTown'), mapTown = get('industryWeatherTown');
  const content = get('ioContent'), chart = get('ioChart');
  const api = 'https://ncueweather-483111856232.asia-east1.run.app/api/v1/';
  const levels = new Map([
    ['normal',['正常','#167150']], ['attention',['注意 / 輕度','#896500']],
    ['alert',['警戒 / 中度','#b74d09']], ['danger',['危險 / 嚴重','#bf3333']],
    ['extreme',['極危險','#8f2447']]
  ]);
  let sector = 'livestock', controller, last = 0;
  function add(parent, tag, text = '', cls = '') {
    const node = document.createElement(tag);
    node.className = cls;
    node.textContent = text;
    parent.append(node);
    return node;
  }
  const number = v => v == null || typeof v === 'boolean' || !String(v).trim() ||
    !Number.isFinite(+v) || +v <= -90 ? null : +v;
  function livestock(data) {
    const o = data.observation || {}, animals = data.animals || [];
    const thi = number(o.thi);
    const highest = [...levels.keys()].reverse().find(key => animals.some(a => a.level === key));
    content.replaceChildren();
    add(content,'h3',town.value + ' · 溫溼度指數（THI）');
    add(content,'small','觀測時間 ' + (o.observed_at || '—').replace('T',' ').slice(0,16) + '（臺灣時間）');
    const band = add(content,'div','','io-summary');
    const thiCell = add(band,'div','目前 THI');
    const value = add(thiCell,'strong',thi === null ? '—' : thi.toFixed(1));
    if (highest && thi !== null) value.style.color = levels.get(highest)[1];
    add(add(band,'div','氣溫'),'strong',number(o.temperature_c) === null ? '—' : o.temperature_c + '°C');
    add(add(band,'div','溼度'),'strong',number(o.humidity_percent) === null ? '—' : o.humidity_percent + '%');
    add(content,'h3','各類畜禽風險');
    const legend = add(content,'div','','io-legend');
    for (const [label,color] of levels.values()) add(legend,'span',label).style.setProperty('--risk',color);
    const cards = add(content,'div','','io-animals');
    for (const animal of animals) {
      const [label,color] = levels.get(animal.level) || ['資料暫缺','#68655a'];
      const card = add(cards,'article','','io-animal');
      card.style.setProperty('--risk',color);
      add(card,'b',animal.animal);
      add(card,'strong',label);
      add(card,'small',animal.threshold || '');
    }
    if (!animals.length) add(content,'p','目前無畜禽風險資料。');
    if (data.advice?.length) {
      add(content,'h3','照護建議');
      const list = add(content,'ul');
      for (const item of data.advice) add(list,'li',item);
    }
  }

  function forecast(data) {
    const now = Date.now(), hour = 3600000;
    const points = data.rows.map(r => {
      const text = String(r.time).replace(' ','T');
      const time = Date.parse(/(Z|[+-]\d\d:?\d\d)$/i.test(text) ? text : text + '+08:00');
      const t = number(r.temperature), h = number(r.humidity);
      const thi = t === null || h === null || h < 0 || h > 100 ? null :
        (1.8*t + 32) - (0.55 - 0.0055*h) * (1.8*t - 26);
      return {time,t,thi};
    }).filter(p => p.time >= now && p.time <= now + 36*hour).sort((a,b) => a.time-b.time);
    chart.replaceChildren();
    add(chart,'h3',town.value + ' · 未來 36 小時氣溫與 THI');
    if (!points.some(p => p.t !== null)) return add(chart,'p','未來 36 小時預報暫無資料。');
    add(chart,'small','紅線為氣溫（左軸 °C），藍線為 THI（右軸）。可左右滑動查看臺灣時間。');
    const area = add(chart,'div','','io-scroll');
    area.tabIndex = 0;
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 900 270');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label','36 小時氣溫與溫溼度指數，詳細數值見下表');
    area.append(svg);
    function draw(tag, attrs, label) {
      const node = document.createElementNS(svg.namespaceURI,tag);
      for (const [key,val] of Object.entries(attrs)) node.setAttribute(key,val);
      if (label != null) node.textContent = label;
      svg.append(node);
    }
    const start = points[0].time, end = points[points.length-1].time;
    const x = time => 56 + 788*(time-start)/(end-start || 1);
    const date = time => new Date(time + 8*hour).toISOString().slice(5,16).replace('T',' ');
    for (let i=0; i<=4; i++) draw('line',{x1:56,x2:844,y1:25+i*45,y2:25+i*45,stroke:'#e6e1d5'});
    const step = 6*hour;
    for (let time=Math.ceil((start+8*hour)/step)*step-8*hour;time<=end;time+=step) {
      const [day,clock] = date(time).split(' ');
      draw('line',{x1:x(time),x2:x(time),y1:25,y2:205,stroke:'#ded9ca','stroke-dasharray':'4 4'});
      draw('text',{x:x(time),y:231,'text-anchor':'middle'},clock);
      draw('text',{x:x(time),y:254,'text-anchor':'middle'},day);
    }
    for (const [key,color] of [['t','#ce342c'],['thi','#225ed2']]) {
      const values = points.map(p => p[key]).filter(v => v !== null);
      if (!values.length) continue;
      const low = Math.min(...values)-1, high = Math.max(...values)+1;
      const y = v => 205-180*(v-low)/(high-low);
      for (let i=0;i<=4;i++) {
        const v = low+(high-low)*i/4;
        draw('text',{x:key==='t'?27:872,y:y(v)+5,fill:color,'text-anchor':'middle'},v.toFixed(1));
      }
      let prev;
      for (const p of points) {
        if (p[key] === null) { prev = null; continue; }
        if (prev) draw('line',{x1:x(prev.time),y1:y(prev[key]),x2:x(p.time),y2:y(p[key]),stroke:color,'stroke-width':2.5});
        draw('circle',{cx:x(p.time),cy:y(p[key]),r:4,fill:color});
        prev = p;
      }
    }
    add(chart,'small','THI 依預報氣溫與溼度推算。缺少任一數值時不予推算。');
    const details = add(chart,'details');
    add(details,'summary','查看各時段數值');
    const table = add(add(details,'div','','io-scroll'),'table');
    const header = add(table,'tr');
    for (const title of ['時間','氣溫 °C','THI']) add(header,'th',title);
    for (const p of points) {
      const row = add(table,'tr');
      for (const v of [date(p.time),p.t ?? '—',p.thi?.toFixed(1) ?? '—']) add(row,'td',v);
    }
  }

  function calendar(d, backup) {
    const {today,current,next} = d;
    const terms = new Map();
    for (const term of [...d.rows,current,next]) if (term) terms.set(term.date,term);
    const rows = [...terms.values(),{...d.today_sun,date:today,name:'今日',today:true}];
    rows.sort((a,b) => a.date.localeCompare(b.date));
    content.replaceChildren();
    add(content,'h3','二十四節氣 · ' + today);
    if (current && next) {
      add(content,'p',current.date === today ? '今日是' + current.name :
        current.name + '（' + current.date + '） → ' + next.name + '（' + next.date + '）');
    }
    if (backup) add(content,'small','使用香港天文台備援年曆，日出與日沒資料暫缺。');
    else add(content,'small',d.sun_source || '彰化縣代表時刻（臺灣時間）');
    const table = add(add(content,'div','','io-scroll'),'table');
    const head = add(add(table,'thead'),'tr');
    for (const title of ['日期','節氣','日出','日沒']) add(head,'th',title);
    const tbody = add(table,'tbody');
    for (const row of rows) {
      const adjacent = row.date === current?.date || row.date === next?.date;
      const tr = add(tbody,'tr','',row.today ? 'io-today' : adjacent ? 'io-adjacent' : '');
      for (const val of [row.date,row.name,row.sunrise || '—',row.sunset || '—']) add(tr,'td',val);
    }
    add(content,'small',d.source || '香港天文台公曆與農曆日期對照表（UTC+8）');
    const link = add(content,'a','查看年度節氣來源');
    link.href = 'https://www.hko.gov.hk/tc/gts/time/calendar/text/files/T' + today.slice(0,4) + 'c.txt';
  }
  async function load(path, signal) {
    const response = await fetch(path,{signal:AbortSignal.any([signal,AbortSignal.timeout(35000)]),cache:'no-store'});
    if (!response.ok) throw Error();
    return response.json();
  }
  async function agriculture(signal) {
    const today = new Date(Date.now()+28800000).toISOString().slice(0,10);
    let ready = false;
    const fallback = load('./solar-terms.json',signal).then(terms => {
      const rows = terms.filter(r => r.date.slice(0,4) === today.slice(0,4));
      if (ready || signal.aborted || rows.length !== 24) return;
      const current = terms.filter(r => r.date <= today).pop(), next = terms.find(r => r.date > today);
      calendar({today,current,next,rows},true);
      ready = true;
    }).catch(() => {});
    try {
      const {data} = await load(api+'industry/solar-terms',signal);
      if (data?.today !== today || !data.rows?.length) throw Error();
      if (!signal.aborted) {
        calendar(data,false);
        ready = true;
      }
    } catch {
      await fallback;
      if (!ready && !signal.aborted) content.textContent = '節氣資料暫時無法取得，請稍後重試。';
    }
  }
  function refresh() {
    if (!tab.classList.contains('active')) return;
    controller?.abort();
    controller = new AbortController();
    const {signal} = controller;
    last = Date.now();
    content.textContent = '資料讀取中…';
    chart.replaceChildren();
    if (sector === 'agriculture') return agriculture(signal);
    if (sector === 'fishery') {
      content.textContent = '養殖業氣象資料尚未提供。';
      return;
    }
    const name = encodeURIComponent(town.value);
    chart.textContent = '正在讀取未來 36 小時預報…';
    for (const [path,target,render] of [
      ['industry/'+name,content,livestock],
      ['changhua/forecast/'+name+'?mode=industry36',chart,forecast]
    ]) {
      load(api+path,signal).then(({data}) => {
        if (!signal.aborted) render(data);
      }).catch(() => {
        if (!signal.aborted) target.textContent = (target === chart ? '36 小時預報' : '畜牧觀測') + '讀取失敗，請按「更新總覽」重試。';
      });
    }
  }
  function select(input,value) {
    if (input.value === value || !Array.from(input.options).some(o => o.value === value)) return;
    input.value = value;
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }
  town.replaceChildren(...Array.from(home.children,group => group.cloneNode(true)));
  town.value = home.value;
  town.onchange = () => select(home,town.value);
  home.addEventListener('change',() => {
    town.value = home.value;
    select(mapTown,town.value);
    if (sector === 'livestock') refresh();
  });
  mapTown.addEventListener('change',() => select(home,mapTown.value));
  new MutationObserver(() => select(mapTown,town.value)).observe(mapTown,{childList:true});
  function switchSector(value) {
    sector = value;
    for (const button of get('ioMenu').children) button.setAttribute('aria-pressed',String(button.value === sector));
    town.hidden = get('ioMap').hidden = sector !== 'livestock';
    get('ioReload').hidden = sector === 'fishery';
    if (sector === 'livestock') requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    refresh();
  }
  for (const button of get('ioMenu').children) button.onclick = () => switchSector(button.value);
  get('ioReload').onclick = refresh;
  get('industryWeatherReloadBtn').addEventListener('click',refresh);
  new MutationObserver(() => {
    if (tab.classList.contains('active')) refresh();
    else controller?.abort();
  }).observe(tab,{attributes:true,attributeFilter:['class']});
  const check = () => { if (!document.hidden && Date.now()-last >= 600000) refresh(); };
  document.addEventListener('visibilitychange',check);
  setInterval(check,60000);
  switchSector(sector);
})();
