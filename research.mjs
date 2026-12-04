const get=id=>document.getElementById(id);
const number=new Intl.NumberFormat('en-NG',{maximumFractionDigits:2});
function element(tag,text){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
function table(headers, rows){
  const result=element('table','');
  result.className='series';
  const head=result.createTHead().insertRow();
  for(const h of headers){
    const cell=element('th',h);
    cell.scope='col';
    head.append(cell);
  }
  const body=result.createTBody();
  for(const row of rows){
    const tr=body.insertRow();
    for(const value of row)tr.append(element('td',value));
  }
  return result;
}
try{
  const response=await fetch('data/research.json');
  if(!response.ok)throw new Error('Snapshot not available');
  const data=await response.json();
  const countries=data.electricity.countries;
  const sites=data.solar;
  const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  for(const [i,country] of countries.entries())get('country').add(new Option(country.country,i));
  for(const [i,site] of sites.entries())get('solar-site').add(new Option(site.site,i));
  function showElectricity(){
    const country=countries[Number(get('country').value)];
    const rows=country.series.slice(-5).reverse();
    get('electric-results').replaceChildren(table(['Year','Access','Without access'],
      rows.map(r=>[r.year,number.format(r.accessPct)+'%',number.format(100-r.accessPct)+'%'])));
  }
  function showSolar(){
    const site=sites[Number(get('solar-site').value)];
    get('solar-results').replaceChildren(table(['Month','Daily solar energy (kWh/m²/day)'],
      site.months.map((value,i)=>[months[i],number.format(value)])));
  }
  get('country').onchange=showElectricity;
  get('solar-site').onchange=showSolar;
  get('country').disabled=false;
  get('solar-site').disabled=false;
  showElectricity();
  showSolar();
  const bench=data.benchmark;
  get('benchmark-method').textContent=bench.method+' Prediction: '+bench.predictionPeriod+
    '. Reference: '+bench.referencePeriod+'.';
  for(const [key,label] of Object.entries({iou:'Intersection over union',precision:'Precision',recall:'Recall',f1:'F1 score'})){
    const metric=element('div',label);
    metric.append(element('strong',number.format(100*bench.metrics[key])+'%'));
    get('bench-results').append(metric);
  }
  get('benchmark-limits').textContent=bench.limitations;
  get('snapshot-status').textContent='Provider snapshot retrieved '+data.providerRetrievedAt.slice(0,10)+' UTC · schema '+data.schemaVersion;
}catch(error){
  get('snapshot-status').textContent='The snapshot could not be loaded. Try refreshing.';
  console.error(error);
}

