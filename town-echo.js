const el = id => document.getElementById('nw' + id);
let frame, gps, towns = [];
const km = 111.195;

async function boundaries() {
  const res = await fetch('./data/changhua/changhua_townships.geojson');
  if (!res.ok) throw Error();
  towns = (await res.json()).features.map(({properties,geometry}) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    const bounds = L.geoJSON(geometry).getBounds();
    return {name:properties['名稱'].replace(/^彰化縣/,''), polygons, center:bounds.getCenter()};
  });
  centerChanged();
}
function centerChanged() {
  const town = towns.find(t=>t.name === el('Town').value);
  if (town && !gps) document.dispatchEvent(new CustomEvent('town-center',{
    detail:{latitude:town.center.lat,longitude:town.center.lng}
  }));
  draw(town);
}
document.addEventListener('echo-center',e=>{ gps=e.detail; centerChanged(); });
boundaries().catch(()=>{ el('EchoTime').textContent='鄉鎮範圍讀取失敗'; });

export function clearEcho(message='') {
  frame = null;
  if (!message) gps = null;
  el('EchoImage').hidden = true;
  el('EchoKey').replaceChildren();
  el('EchoTime').textContent = message;
}
export function updateEcho(canvas,radar,levels,colors) {
  frame = {canvas,radar,levels,colors};
  draw(towns.find(t=>t.name === el('Town').value));
}
function draw(town) {
  if (!frame || (!town && !gps)) return;
  const {canvas,radar:r,levels,colors}=frame;
  const lat=gps?.latitude ?? town.center.lat, lon=gps?.longitude ?? town.center.lng;
  const label=gps?'目前位置':town.name+'中心';
  const width=720, height=837, scale=48;
  const east=km*Math.cos(lat*Math.PI/180)*scale, north=km*scale;
  const x=v=>width/2+(v-lon)*east, y=v=>height/2-(v-lat)*north;
  const out=document.createElement('canvas');
  out.width=width; out.height=height;
  const c=out.getContext('2d');
  c.fillStyle='#e9edf0'; c.fillRect(0,0,width,height);
  const paths=[];
  for (const t of towns) {
    const path=new Path2D();
    for (const polygon of t.polygons) for (const ring of polygon) {
      ring.forEach(([a,b],i)=>i?path.lineTo(x(a),y(b)):path.moveTo(x(a),y(b)));
      path.closePath();
    }
    c.fillStyle='#f6f3eb'; c.fill(path,'evenodd'); paths.push(path);
  }
  const step=r.gridResolution;
  const left=x(r.startLon-step/2), top=y(r.startLat+(r.gridY-.5)*step);
  const w=step*r.gridX*east, h=step*r.gridY*north;
  if (left>width/2 || left+w<width/2 || top>height/2 || top+h<height/2) {
    el('EchoImage').hidden=true;
    el('EchoTime').textContent='目前位置超出雷達範圍';
    return;
  }
  c.imageSmoothingEnabled=false;
  c.drawImage(canvas,left,top,w,h);
  c.strokeStyle='#48596b88'; c.lineWidth=2;
  paths.forEach(p=>c.stroke(p));
  c.translate(width/2,height/2);
  c.textAlign='center'; c.lineJoin='round';
  function text(str,a,b) {
    c.lineWidth=7; c.strokeStyle='white'; c.strokeText(str,a,b);
    c.fillStyle='#152945'; c.fillText(str,a,b);
  }
  c.font='bold 25px sans-serif';
  for(const t of towns) {
    const a=x(t.center.lng)-width/2,b=y(t.center.lat)-height/2;
    if(Math.abs(a)<300 && Math.abs(b)<365 && Math.hypot(a,b)>80 && Math.abs(a)>65)
      text(t.name,a,b);
  }
  c.font='bold 28px sans-serif';
  for (const radius of [3,5]) {
    c.beginPath(); c.arc(0,0,radius*scale,0,2*Math.PI);
    c.strokeStyle='white'; c.lineWidth=6; c.stroke();
    c.strokeStyle='#17446b'; c.lineWidth=3; c.stroke();
    text(radius+'公里',0,10-radius*scale);
  }
  c.beginPath(); c.arc(0,0,12,0,2*Math.PI);
  c.fillStyle='#123f75'; c.fill(); c.lineWidth=5;c.strokeStyle='white';c.stroke();
  text(label,0,53);
  const image=el('EchoImage');
  image.src=out.toDataURL(); image.hidden=false;
  image.alt=label+'及周圍3、5公里雷達回波';
  el('EchoTime').textContent=label+' · '+String(r.dateTime).replace('T',' ').slice(0,16)+' · dBZ';
  el('EchoKey').replaceChildren(...colors.map((color,i)=>{
    const chip=document.createElement('span');
    chip.style.borderColor=color;
    chip.textContent=i===0?'≤ 0':i===colors.length-1?'> '+levels[i-1]:'≤ '+levels[i];
    return chip;
  }));
}
