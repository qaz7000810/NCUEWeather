const styleURL = new URL('https://basemaps.cartocdn.com/gl/positron-gl-style/style.json');
const key = document.querySelector('meta[name="carto-basemaps-key"]')?.content;
if (key) styleURL.searchParams.set('key',key);
const osm = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const credit = osm + ' &copy; <a href="https://carto.com/attribution/">CARTO</a>';
function palette(gl) {
  for (const layer of gl.getStyle().layers) {
    const id = layer.id;
    if (layer.type === 'background') gl.setPaintProperty(id,'background-color','#eceae3');
    if (id === 'water') gl.setPaintProperty(id,'fill-color','#aec8db');
    if (/^boundary_(county|state)/.test(id)) gl.setLayoutProperty(id,'visibility','none');
    if (layer.type === 'symbol' && layer.layout?.['text-field']) {
      gl.setLayoutProperty(id,'text-field',['coalesce',['get','name:zh-Hant'],['get','name:zh'],['get','name'],'']);
      gl.setPaintProperty(id,'text-color','#4d5766');
      gl.setPaintProperty(id,'text-halo-color','#fffdf6');
      gl.setPaintProperty(id,'text-halo-width',1.2);
    }
  }
}

export function addWeatherBase(map,maxZoom) {
  map.setMaxZoom(maxZoom);
  map.attributionControl?.setPrefix(false);
  let layer, timer;
  function fallback() {
    clearTimeout(timer);
    if (layer) map.attributionControl?.removeAttribution(credit);
    if (layer && map.hasLayer(layer)) map.removeLayer(layer);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {maxZoom,attribution:osm}).addTo(map);
  }
  if (!L.maplibreGL || !window.maplibregl) return fallback();
  // Create WebGL contexts only when a map is near the viewport.
  const observer = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    observer.disconnect();
    try {
      layer = L.maplibreGL({
        style:styleURL.href, interactive:false, attributionControl:false,
      }).addTo(map);
      const gl = layer.getMaplibreMap();
      map.attributionControl?.addAttribution(credit);
      gl.once('style.load', () => palette(gl));
      gl.on('error', e => {
        if (map.hasLayer(layer) && (e.error?.status === 403 || e.error?.status === 401)) fallback();
      });
      timer = setTimeout(() => { if (map.hasLayer(layer) && !gl.isStyleLoaded()) fallback(); },20000);
      gl.once('load', () => clearTimeout(timer));
    } catch {
      fallback();
    }
  },{rootMargin:'200px'});
  observer.observe(map.getContainer());
  map.once('unload',()=>observer.disconnect());
}
