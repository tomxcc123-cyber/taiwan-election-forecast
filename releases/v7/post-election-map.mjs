import {showProfile} from './portal-profile.mjs'
import {observedGeography,LAYERS,formatValue,normalize} from './post-election-map-core.mjs';
const $=id=>document.getElementById(id), d3=window.d3;
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const read=async path=>{const r=await fetch(path);if(!r.ok)throw Error(path+' 載入失敗');return r.json()};
const off=['澎湖縣','金門縣','連江縣'];
let features=[],byName=new Map(),selected='',layer='result',paths,zoom,svg,zoomGroup;
const value=f=>f.properties.result[layer];
const number=value=>value.toLocaleString('zh-TW');
const verification=r=>r.profileSource?'逐站核對＋獨立概況表':'逐站核對';
function draw(){
  svg=d3.select('#map');svg.selectAll('*').remove();
  const mainland=features.filter(f=>!off.includes(f.properties.name));
  svg.append('defs').append('clipPath').attr('id','mainClip').append('rect').attr('x',8).attr('y',8).attr('width',465).attr('height',684);
  const main=svg.append('g').attr('clip-path','url(#mainClip)');
  zoomGroup=main.append('g');
  const projection=d3.geoMercator().fitExtent([[22,18],[460,682]],{type:'FeatureCollection',features:mainland});
  function drawPaths(g,fs,proj){
    const p=g.selectAll('path.county').data(fs).join('path').attr('class','county').attr('d',d3.geoPath(proj)).attr('tabindex',0).attr('role','button').attr('aria-label',f=>f.properties.name);
    p.on('click',(event,f)=>{select(f.properties.name);showProfile(f.properties.name)}).on('keydown',(event,f)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();select(f.properties.name);showProfile(f.properties.name)}});
    p.append('title');return p;
  }
  drawPaths(zoomGroup,mainland,projection);
  off.forEach((name,i)=>{
    const f=byName.get(name),x=485,y=22+i*220,w=184,h=204;
    svg.append('rect').attr('class','inset').attr('x',x).attr('y',y).attr('width',w).attr('height',h).attr('rx',8);
    svg.append('text').attr('class','map-label').attr('x',x+12).attr('y',y+21).text(name+'（放大）');
    const proj=d3.geoMercator().fitExtent([[x+12,y+30],[x+w-12,y+h-12]],f);
    drawPaths(svg.append('g'),[f],proj);
  });
  zoom=d3.zoom().scaleExtent([1,5]).translateExtent([[8,8],[473,692]]).extent([[8,8],[473,692]]).filter(e=>!e.ctrlKey&&e.type!=='dblclick'&&(e.type==='wheel'||!e.button)).on('zoom',e=>zoomGroup.attr('transform',e.transform));
  main.call(zoom);$('reset').addEventListener('click',()=>main.call(zoom.transform,d3.zoomIdentity));
  paths=svg.selectAll('path.county');
}
function updateLayer(){
  const l=LAYERS[layer],signed=l.min<0,scale=d3.scaleLinear().domain(signed?[l.min,0,l.max]:[0,l.max]).range(signed?['#684c93','#f4f3ee','#b67428']:['#e1eff2','#176d88']).clamp(true);
  $('scale').style.background=signed?'linear-gradient(to right,#684c93,#f4f3ee,#b67428)':'linear-gradient(to right,#e1eff2,#176d88)';
  $('layerNote').textContent=l.description;$('range').textContent=(signed?l.min:0)+' — '+l.max+l.unit;
  paths.attr('fill',f=>value(f)==null?'#d0d5da':scale(value(f))).attr('aria-label',f=>f.properties.name+' '+l.label+' '+formatValue(value(f),layer));
  paths.select('title').text(f=>f.properties.name+' · '+f.properties.result.leaders.join('、')+' · '+l.label+' '+formatValue(value(f),layer));
}
function select(name){
  const f=byName.get(name);if(!f)return;selected=name;$('county').value=name;
  paths.classed('selected',f=>f.properties.name===name).attr('aria-pressed',f=>String(f.properties.name===name));
  for(const row of $('mapRows').children)row.classList.toggle('selected',row.dataset.county===name);
  const r=f.properties.result,detail=$('detail');detail.replaceChildren(node('h2',name),node('p',verification(r)+' · '+number(r.precinctCount)+' 所','detail-meta'));
  const stats=node('div',null,'detail-stats');
  for(const [label,v] of [['當選人',r.winner.name],['投票率',formatValue(r.turnout,'turnout')],['選舉人數',number(r.electorate)],['投票數',number(r.ballotsCast)],['有效票',number(r.validVotes)],['無效票',number(r.invalidVotes)]]){const box=node('div');box.append(node('small',label),node('strong',v));stats.append(box)}
  detail.append(stats,node('h3','候選人實際得票分布'));
  for(const c of r.ranked){const row=node('div',null,'barrow'),label=node('div',null,'bartext'),track=node('div',null,'track'),bar=node('div',null,'bar');label.append(node('span',c.name),node('strong',c.share.toFixed(2)+'%'));bar.style.width=c.share+'%';track.append(bar);row.append(label,track,node('small',c.votes.toLocaleString('zh-TW')+' 票'));detail.append(row)}
  const h=r.historical;if(h){detail.append(node('h3','歷史存檔誤差'),node('p','MAE '+h.mae.toFixed(2)+' pp · 最大絕對誤差 '+h.max_abs.toFixed(2)+' pp · 入模民調題目 '+(h.poll_questions??'待核'),'detail-meta'));const table=node('table'),head=node('tr');for(const v of ['候選人','實際%','存檔%','誤差pp'])head.append(node('th',v));const thead=node('thead'),body=node('tbody');thead.append(head);for(const row of h.rows){const tr=node('tr');for(const v of [row.name,row.actual.toFixed(2),row.archived.toFixed(2),(row.error>0?'+':'')+row.error.toFixed(2)])tr.append(node('td',v));body.append(tr)}table.append(thead,body);const sc=node('div',null,'scroll');sc.append(table);detail.append(sc)}
  const link=node('a','中選會計票頁 ↗');link.href=r.sourceUrl;link.target='_blank';link.rel='noopener';detail.append(link);
  if(r.profileSource){const profile=node('a','獨立概況表 ↗');profile.href=r.profileSource;profile.target='_blank';profile.rel='noopener';detail.append(node('span',' · '),profile)}
}
try{
  if(!d3||!window.topojson)throw Error('GIS 函式庫不可用');
  const [data,topology,audit]=await Promise.all([read('cec-2026-results-v7.json'),read('vendor/counties.json'),read('cec-2026-historical-errors-v2.json')]);
  features=observedGeography(data,window.topojson.feature(topology,topology.objects.map).features);byName=new Map(features.map(f=>[f.properties.name,f]));
  if(audit.kind!=='historical_archive_evaluation_not_new_forecast'||audit.archive_sha256!==data.precinct_archive_sha256||audit.counties.length!==22||new Set(audit.counties.map(c=>normalize(c.county))).size!==22)throw Error('歷史誤差資料版本不符');
  for(const f of features){const c=audit.counties.find(x=>normalize(x.county)===f.properties.name);if(!c||![c.mae,c.max_abs].every(Number.isFinite))throw Error('歷史誤差縣市不符');Object.assign(f.properties.result,{historical_mae:c.mae,historical_max:c.max_abs,historical_signed:c.actual_leader_error,historical:c})}
  const s=audit.summary;$('historicalSummary').textContent='固定快照 '+new Date(audit.snapshot.generated_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+' · '+s.candidates+' 人 · MAE '+s.mae.toFixed(2)+' pp · RMSE '+s.rmse.toFixed(2)+' pp · 縣市等權 MAE '+s.county_macro_mae.toFixed(2)+' pp · 有效票加權縣市 MAE '+s.valid_vote_weighted_county_mae.toFixed(2)+' pp · 首位命中 '+s.top_matches+'/'+s.top_comparable;
  $('pollSummary').textContent=audit.groups.map(g=>(g.name==='with_included_poll_questions'?'有入模題目':'無入模題目')+'：'+g.count+'縣市，縣市等權 MAE '+(g.county_mae==null?'—':g.county_mae.toFixed(2)+' pp')).join('；')+'。僅描述性分組，不能歸因。';
  $('coverage').textContent=features.length+'/22';$('candidateCount').textContent=String(features.reduce((n,f)=>n+f.properties.result.ranked.length,0));$('profileCount').textContent=number(features.reduce((n,f)=>n+f.properties.result.precinctCount,0));
  for(const c of data.counties){const name=normalize(c.name),r=byName.get(name).properties.result,option=node('option',name);option.value=name;$('county').append(option);const tr=node('tr');tr.dataset.county=name;const cell=node('td'),button=node('button',name);button.type='button';button.addEventListener('click',()=>select(name));cell.append(button);tr.append(cell);for(const v of [r.winner.name,formatValue(r.result,'result'),formatValue(r.margin,'margin'),formatValue(r.turnout,'turnout'),verification(r)])tr.append(node('td',v));$('mapRows').append(tr)}
  draw();updateLayer();select(normalize(data.counties[0].name));
  $('layer').addEventListener('change',e=>{if(LAYERS[e.target.value]){layer=e.target.value;updateLayer()}});
  $('county').addEventListener('change',e=>select(e.target.value));
  $('mapStatus').textContent='22 縣市的逐站彙總與地圖已載入。';
  document.body.dataset.ready='true';
}catch(e){$('mapStatus').textContent='地圖載入失敗：'+e.message;$('layer').disabled=true;$('county').disabled=true;$('reset').disabled=true}
