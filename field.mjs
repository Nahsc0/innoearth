import {options} from './field-schema.mjs';
const get=id=>document.getElementById(id);
const form=get('field-form');
let record;
function invalidate(){
  record=undefined;
  get('save').hidden=true;
  get('email').hidden=true;
  get('email').removeAttribute('href');
  get('review').hidden=true;
  if(get('prepare').disabled===false)get('field-status').textContent='';
}
function updateTopic(){
  const topic=options[get('topic').value];
  get('detail-title').textContent=topic.title;
  get('details').replaceChildren(...topic.fields.map(([name,text,values])=>{
    const label=document.createElement('label');
    label.textContent=text;
    const select=document.createElement('select');
    select.name=name;
    select.required=true;
    select.add(new Option('Choose…',''));
    for(const [value,labelText] of Object.entries(values))select.add(new Option(labelText,value));
    label.append(select);
    return label;
  }));
}
const districtDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
get('when').max=districtDate;
const topicFromURL=new URLSearchParams(location.search).get('topic');
if(Object.hasOwn(options,topicFromURL))get('topic').value=topicFromURL;
get('topic').addEventListener('change',updateTopic);
form.addEventListener('input',invalidate);
updateTopic();
try{
  const response=await fetch('data/kaduna.geojson');
  if(!response.ok)throw new Error('Missing Kaduna boundaries');
  const layer=await response.json();
  get('lga').replaceChildren(new Option('Select LGA…',''));
  for(const name of layer.features.map(f=>f.properties.shapeName).sort())get('lga').add(new Option(name,name));
  get('prepare').disabled=false;
}catch{
  get('field-status').textContent='Kaduna LGA options could not be loaded. Refresh to try again.';
}

form.addEventListener('submit', event=>{
  event.preventDefault();
  if(!form.reportValidity())return;
  const fields=new FormData(form);
  record={schemaVersion:1,id:crypto.randomUUID(),topic:fields.get('topic'),
    lga:fields.get('lga'),date:fields.get('date'),basis:fields.get('basis'),
    details:Object.fromEntries(options[fields.get('topic')].fields.map(([key])=>[key,fields.get(key)])),
    consent:true};
  const review=get('review');
  review.textContent=JSON.stringify(record,null,2);
  review.hidden=false;
  get('save').hidden=false;
  get('email').href='mailto:admin@innohealthafrica.org?subject='+encodeURIComponent('InnoEarth field observation · '+record.topic)
    +'&body='+encodeURIComponent(review.textContent);
  get('email').hidden=false;
  get('field-status').textContent='Report prepared. Review it before downloading or submitting by email.';
});
get('save').onclick=()=>{
  if(!record)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='innoearth-field-'+record.id+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
