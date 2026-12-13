import {validateDistricts} from './subcounty-archive-core.mjs';
const $=id=>document.getElementById(id),d3=window.d3;
const read=async path=>{const r=await fetch(path);if(!r.ok)throw Error(path+' 讀取失敗');return r.json()};
const node=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e};
const fmt=v=>v.toLocaleString('zh-TW');
try{
 const [data,manifest,observed,topology]=await Promise.all([read('cec-2026-new-taipei-districts.json'),read('cec-subcounty-index.json'),read('cec-2026-observed.json'),read('vendor/towns/towns-65000.json')]);
 const county=observed.counties.find(c=>c.name==='新北市'),geometries=topology.objects.map.geometries;
 validateDistricts(data,county,geometries);
 const fs=window.topojson.feature(topology,topology.objects.map).features,byId=new Map(data.records.map(r=>[r.geometry_id,r]));
 const projection=d3.geoMercator().fitExtent([[18,18],[662,502]],{type:'FeatureCollection',features:fs});
 const scale=d3.scaleLinear().domain([0,100]).range(['#e1eff2','#176d88']).clamp(true);
 const shapes=d3.select('#map').selectAll('path').data(fs).join('path').attr('class','county').attr('d',d3.geoPath(projection)).attr('tabindex',0).attr('role','button').attr('fill',f=>scale(byId.get(f.properties.id).reported_turnout)).attr('aria-label',f=>f.properties.name+' '+byId.get(f.properties.id).reported_turnout+'%');
 shapes.append('title').text(f=>f.properties.name+' '+byId.get(f.properties.id).reported_turnout.toFixed(2)+'%');
 function select(id){
   const r=byId.get(id);if(!r)return;
   $('district').value=id;shapes.classed('selected',f=>f.properties.id===id).attr('aria-pressed',f=>String(f.properties.id===id));
   const detail=$('detail');detail.replaceChildren(node('h2',r.district),node('p','投票率 '+r.reported_turnout.toFixed(2)+'% · 投票數 '+fmt(r.ballots_cast)),node('h3','候選人實際得票'));
   for(const c of r.candidates){const p=node('p',c.name+'　'+fmt(c.votes)+'票　'+(100*c.votes/r.valid_votes).toFixed(2)+'%');detail.append(p)}
   const link=node('a','官方原表第'+r.source_page+'頁');link.href=data.source.url+'#page='+r.source_page;link.target='_blank';link.rel='noopener';detail.append(link);
   for(const tr of $('rows').children)tr.classList.toggle('selected',tr.dataset.id===id);
 }
 shapes.on('click',(e,f)=>select(f.properties.id)).on('keydown',(e,f)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(f.properties.id)}});
 for(const r of data.records){const opt=node('option',r.district);opt.value=r.geometry_id;$('district').append(opt);const tr=document.createElement('tr');tr.dataset.id=r.geometry_id;const td=document.createElement('td'),btn=node('button',r.district);btn.type='button';btn.addEventListener('click',()=>select(r.geometry_id));td.append(btn);tr.append(td);for(const v of [fmt(r.electorate),fmt(r.valid_votes),fmt(r.invalid_votes),fmt(r.ballots_cast),r.reported_turnout.toFixed(2)+'%'])tr.append(node('td',v));$('rows').append(tr)}
 $('district').addEventListener('change',e=>select(e.target.value));select(data.records[0].geometry_id);
 $('districtCount').textContent=data.records.length;$('historyCount').textContent=fmt(manifest.historical.station_rows);$('historyCoverage').textContent=manifest.historical.verified_county_years+'/'+manifest.historical.expected_county_years;$('status').textContent='29區與市級官方合計、候選人票數及原站行政區名稱核對通過。';document.body.dataset.ready='true';
}catch(e){$('status').textContent='資料載入失敗：'+e.message;$('district').disabled=true}
