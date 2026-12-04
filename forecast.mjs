import {analyze, climatologyURL, PLACES, requestURLs, seasonalRainfall} from './forecast-model.mjs';
import {forecastText} from './forecast-language.mjs';
import {connectLanguagePicker, languages} from './language.mjs';
const $ = id => document.getElementById(id);
const translatableNodes = [...document.querySelectorAll(
  'header nav a, label[for=language], .hero h1, .eyebrow, .lede, .hero-meta span, h2, h3, ' +
  '.card-head p, .filters label, .mapcard label, #horizon option, #hazard option, ' +
  '.legend > span, main button, #seasonal-heading + p, footer a[href^="mailto:"]'
)].map(element => {
  const node = [...element.childNodes].find(child => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
  return [node, node?.textContent.trim()];
}).filter(([node]) => node);
let language = connectLanguagePicker($('language'), selected => {
  language = selected;
  applyLanguage();
  render();
});
const t = (text) => forecastText(language, text);
const locale = () => language === 'ha' ? 'ha-NG' : 'en-NG';
function applyLanguage(){
  document.documentElement.lang = language === 'ha' ? 'ha' : 'en';
  for(const [node,english] of translatableNodes) node.textContent=t(english);
  for(const p of document.querySelectorAll('#method article p')) p.lang='en';
  const notice=$('locale-status');
  notice.hidden=language==='en';
  notice.textContent=language==='ha'
    ? 'Hausa na gwaji. Wasu bayanai suna Turanci.'
    : language==='en' ? '' : languages[language]+' · English fallback; translation pending';
}
const map = L.map('forecast-map',{scrollWheelZoom:false});
map.attributionControl.setPrefix(false);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
  maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
}).addTo(map);
map.fitBounds(PLACES.map(p=>[p.lat,p.lon]),{padding:[22,22]});
fetch('data/kaduna.geojson').then(r=>r.ok?r.json():null).then(data=>{
  if(data) L.geoJSON(data,{interactive:false,style:{color:'#315bb5',fillOpacity:.06,weight:1},
    attribution:'GRID3 via geoBoundaries · CC BY 4.0'}).addTo(map);
}).catch(()=>{});
const pins=L.layerGroup().addTo(map);
for (const [i,p] of PLACES.entries()) $('place').add(new Option(p.name,i));
let live, loading=false, lastAttempt=0;
const climatology=new Map();
const fetchingClimatology=new Set();
const climatologyErrors=new Set();
const format = (value) => new Intl.NumberFormat(locale(),{maximumFractionDigits:1}).format(value);
const unit=(v,u)=>format(v)+' '+u;
function span(range,u){
  if(!range)return t('Unavailable');
  const [lo,hi]=range.map(format);
  return (lo===hi?lo:lo+' to '+hi)+' '+u;
}
function item(tag,text,cls){
  const el=document.createElement(tag);
  el.textContent=text;
  if(cls) el.className=cls;
  return el;
}
function currentDay(){
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function indicators(index){
  if(!live)return null;
  return analyze(live.weather?.[index],live.river?.[index],live.day,Number($('horizon').value));
}
function renderMap(){
  pins.clearLayers();
  for(const [index,p] of PLACES.entries()){
    const signal=indicators(index)?.[$('hazard').value+'Signal'];
    const level=(!signal||signal.startsWith('Only'))?'missing':signal.startsWith('Both')?'both':signal.startsWith('One')?'one':'below';
    const className='forecast-pin '+level+(index===Number($('place').value)?' selected':'');
    const marker=L.marker([p.lat,p.lon],{icon:L.divIcon({className,iconSize:[27,27],html:String(index+1)}),title:p.name})
      .bindTooltip(p.name+' · '+t(signal??'Awaiting forecast')).addTo(pins);
    marker.on('click',()=>{ $('place').value=index; render(); });
  }
}
function render(){
  const index=Number($('place').value);
  const result=indicators(index);
  const river=result?.riverPeak;
  const metrics=[
    ['Peak daily rain',span(result?.rain,'mm'),result?.rainSignal??'Weather models unavailable'],
    ['Water balance',span(result?.balance,'mm'),result?.drySignal??'Weather models unavailable'],
    ['Peak daily heat',span(result?.heat,'°C'),result?.heatSignal??'Weather models unavailable'],
    ['Peak river discharge',river?unit(river.median,'m³/s'):t('Unavailable'),
      river?river.day+' · '+t('Middle 50%')+': '+span([river.low,river.high],'m³/s'):'GloFAS data unavailable for the queried reach']
  ];
  $('metrics').replaceChildren(...metrics.map(([label,value,note])=>{
    const card=item('article','','metric');
    card.append(item('h3',t(label)),item('strong',value),item('small',t(note)));
    return card;
  }));
  $('daily-title').textContent=PLACES[index].name+(result?' · '+result.days[0]+' to '+result.days.at(-1):'');
  $('chart').replaceChildren();
  if(result){
    const scale=Math.max(50,result.rain[1]);
    for(const [i,day] of result.days.entries()){
      const row=item('div','','chart-row');
      const values=item('div','','bars');
      row.append(item('span',new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'))),values);
      for(const model of result.windows){
        const line=item('div','','bar-row');
        const track=item('span','','track');
        track.setAttribute('aria-hidden','true');
        const fill=item('i','');
        fill.style.width=(model.rain[i]/scale*100)+'%';
        track.append(fill);
        line.append(item('span',model.model==='gfs_global'?'GFS':'IFS'),track,item('span',unit(model.rain[i],'mm')));
        values.append(line);
      }
      $('chart').append(row);
    }
  }else $('chart').append(item('p',t(loading?'Loading weather data…':'No complete forecast window for this location.')));
  $('download').disabled=!result;
  const seasonal=seasonalRainfall(result,climatology.get(index));
  $('seasonal-button').disabled=!result||fetchingClimatology.has(index);
  $('seasonal-result').textContent=seasonal
    ? PLACES[index].name+' · '+seasonal.models.map(m=>(m.model==='gfs_global'?'NOAA GFS':'ECMWF IFS')+
      ': '+unit(m.amount,'mm')+' · '+(language==='ha'?'matsayin kashi ':'percentile ')+format(m.percentile)).join(' | ')+
      ' · '+(language==='ha'?'shekarun kwatantawa '+format(seasonal.years):format(seasonal.years)+' reference years')
    : fetchingClimatology.has(index)?t('Fetching ERA5 climatology…')
    : climatologyErrors.has(index)?t('ERA5 data unavailable. Try the comparison again.')
    : climatology.has(index)?t('Insufficient reference data for this window.'):'';
  renderStatus();
  renderMap();
}
function renderStatus(){
  if(loading){
    $('status').textContent=t('Fetching weather and river models…');
    return;
  }
  const count=PLACES.filter((_,i)=>indicators(i)).length;
  if(!count){
    $('status').textContent=t('Weather data unavailable or incomplete. Try refreshing in a moment.');
    return;
  }
  const received=new Date(live.retrievedAt).toLocaleTimeString(locale(),{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Lagos'});
  const text=language==='ha'
    ? 'Wurare '+format(count)+' cikin '+format(PLACES.length)+' · An ɗauko bayanai da '+received+' WAT, '+live.day
    : count+' of '+PLACES.length+' locations · Retrieved '+received+' WAT on '+live.day;
  $('status').textContent=text+(live.river?'':' · '+t('River feed unavailable'));
}
async function loadClimatology(){
  const index=Number($('place').value);
  if(climatology.has(index)||fetchingClimatology.has(index))return;
  fetchingClimatology.add(index);
  climatologyErrors.delete(index);
  render();
  try{
    const response=await fetch(climatologyURL(PLACES[index]),{signal:AbortSignal.timeout(18000)});
    if(!response.ok) throw new Error('ERA5 returned HTTP '+response.status);
    const data=await response.json();
    if(!data.daily?.time || !data.daily?.precipitation_sum) throw new Error('Missing ERA5 values');
    climatology.set(index,data);
  }catch{
    climatologyErrors.add(index);
  }finally{
    fetchingClimatology.delete(index);
    render();
  }
}
async function retrieve(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(18000)});
  if(!response.ok) throw new Error('Provider returned HTTP '+response.status);
  const data=await response.json();
  if(!Array.isArray(data)||data.length!==PLACES.length) throw new Error('Unexpected provider response');
  return data;
}
async function refresh(){
  if(loading||Date.now()-lastAttempt<10000)return;
  loading=true;
  lastAttempt=Date.now();
  $('refresh').disabled=true;
  render();
  const urls=requestURLs(PLACES);
  const day=currentDay();
  const [weather,river]=await Promise.allSettled([retrieve(urls.weather),retrieve(urls.river)]);
  live={weather:weather.value,river:river.value,day,retrievedAt:new Date().toISOString()};
  loading=false;
  render();
  setTimeout(()=>{$('refresh').disabled=false;},Math.max(0,10000-(Date.now()-lastAttempt)));
}
$('place').onchange=render;
$('horizon').onchange=render;
$('hazard').onchange=renderMap;
$('refresh').onclick=refresh;
$('seasonal-button').onclick=loadClimatology;
$('download').onclick=()=>{
  const index=Number($('place').value), place=PLACES[index], forecast=indicators(index);
  if(!forecast)return;
  const urls=requestURLs([place]);
  const seasonal=seasonalRainfall(forecast,climatology.get(index));
  const data={place,retrievedAt:live.retrievedAt,forecast,seasonal,
    sources:{...urls,climatology:seasonal?climatologyURL(place):null},methodVersion:'screening-v1',
    purpose:'Unvalidated research screening, limited to point-scale forecast signals'};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=item('a','');
  link.href=url;
  link.download='innoearth-forecast-'+place.name.toLowerCase().replaceAll(' ','-')+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
applyLanguage();
refresh();

