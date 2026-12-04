export const MODELS = ['gfs_global', 'ecmwf_ifs025'];
export const PLACES = [
  {name:'Kaduna', lat:10.51, lon:7.43}, {name:'Zaria', lat:11.08, lon:7.72},
  {name:'Kafanchan',lat:9.58,lon:8.29}, {name:'Birnin Gwari',lat:10.66,lon:6.54},
  {name:'Saminaka',lat:10.41,lon:8.69}, {name:'Kachia',lat:9.87,lon:7.95},
  {name:'Giwa',lat:11.27,lon:7.44}, {name:'Ikara',lat:11.18,lon:8.23}
];
const finite = (n) => Number.isFinite(n);
const sum = (xs) => xs.reduce((a,b) => a+b,0);
const weatherURL = 'https://api.open-meteo.com/v1/forecast';
const riverURL = 'https://flood-api.open-meteo.com/v1/flood';

export function requestURLs(places) {
  const coords = {latitude:places.map(p=>p.lat).join(','), longitude:places.map(p=>p.lon).join(',')};
  return {
    weather: weatherURL+'?'+new URLSearchParams({...coords,models:MODELS.join(','),
      daily:'precipitation_sum,temperature_2m_max,et0_fao_evapotranspiration',
      timezone:'Africa/Lagos',forecast_days:'7',past_days:'14'}),
    river: riverURL+'?'+new URLSearchParams({...coords,
      daily:'river_discharge_median,river_discharge_p25,river_discharge_p75',
      forecast_days:'7'})
  };
}

export function analyze(weather, river, today, horizon) {
  const daily = weather?.daily;
  if (!['3','7'].includes(String(horizon)) || !daily?.time) return null;
  const start = daily.time.indexOf(today);
  if (start < 14 || daily.time.length < start+horizon) return null;
  const days = daily.time.slice(start,start+horizon);
  const windows = MODELS.flatMap(model => {
    const read = (field) => daily[field+'_'+model]?.slice(start-14,start+horizon);
    const rain=read('precipitation_sum'), heat=read('temperature_2m_max'), demand=read('et0_fao_evapotranspiration');
    if (![rain,heat,demand].every(a=>a?.length===14+horizon && a.every(finite))) return [];
    const futureRain=rain.slice(14);
    return [{model,rain:futureRain, heat:heat.slice(14), peakRain:Math.max(...futureRain),
      balance:sum(rain)-sum(demand), pastRain:sum(rain.slice(0,14)), totalRain:sum(futureRain)}];
  });
  if (!windows.length) return null;
  const range = (field) => [Math.min(...windows.map(w=>w[field])),Math.max(...windows.map(w=>w[field]))];
  const rain=range('peakRain'), balance=range('balance');
  const maxHeat = windows.map(w=>Math.max(...w.heat));
  const riverValues=days.map(day=>{
    const r=river?.daily;
    const i=r?.time.indexOf(day) ?? -1;
    const median=r?.river_discharge_median?.[i], low=r?.river_discharge_p25?.[i], high=r?.river_discharge_p75?.[i];
    return [low,median,high].every(finite) && median>0 && low>=0 && low<=median && median<=high
      ? {day,median,low,high} : null;
  });
  const riverPeak=riverValues.every(Boolean)
    ? riverValues.reduce((a,b)=>a.median>b.median?a:b) : null;
  const screen = (values,test,threshold,below) => {
    if(windows.length<2) return 'Only one model available';
    const count=values.filter(test).length;
    return count===2?'Both models '+threshold:count===1?'One model '+threshold:below;
  };
  return {days,windows,rain,balance,heat:[Math.min(...maxHeat),Math.max(...maxHeat)],riverPeak,
    rainSignal:screen(windows.map(w=>w.peakRain),v=>v>=50,'≥ 50 mm','Below rainfall trigger'),
    drySignal:screen(windows.map(w=>w.balance),v=>v<=-50,'≤ −50 mm','Above deficit trigger'),
    heatSignal:screen(maxHeat,v=>v>=38,'≥ 38 °C','Below heat trigger')};
}

