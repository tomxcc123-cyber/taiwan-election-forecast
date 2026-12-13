import {showProfile} from './portal-profile.mjs'
import {chamber,evidence} from './portal-evidence.mjs'
import {project,rank} from './portal-engine.mjs'
const $=id=>document.getElementById(id),leg=new URLSearchParams(location.search).get('race')==='legislature'
const labels=['民進黨','國民黨','民眾黨','其他／無黨'],colors=['#108762','#2469cc','#18aabb','#788496']
const fmt=x=>x.toFixed(2)+'%',margin=r=>r.margin.toFixed(2)+' 個百分點'
const dot=i=>'<i style="background:'+colors[i]+'"></i>'+labels[i]
const load=async path=>{const r=await fetch(path);if(!r.ok) throw Error(path);return r.json()}
async function main(){
 const [data,geo]=await Promise.all([load('national-base.json'),load('vendor/counties.json')])
 const counties=Object.keys(data.counties),weights=[1,1,1,1],party=[1,1,1,1]
 const base=project(data,leg,weights,party)
 let result,active='臺北市'
 $(leg?'legislature':'president').setAttribute('aria-current','page')
 evidence(leg,load,$('history')).catch(()=>{$('history').textContent='歷史驗證資料暫時無法載入'})
 document.title=$('title').textContent=leg?'2028 立法委員席次推演':'2028 總統選舉得票推演'
 $('maptitle').textContent=leg?'區域立委 · 73 選區':'總統得票 · 22 縣市'
 $('hint').textContent='調整各黨相對票數增減，其他票數固定。百分比為票數變動幅度。'
 $('notes').textContent='簡單基線為沿用 2024 年得票。推演將每一選區各黨票數乘以設定倍率，再換算占比。差距為前兩名得票率之差。'+(leg?'沿用 2024 選區及參選結構，區域各取第一，平地與山地原住民各取前三。政黨票達 5% 後按最大餘數分配 34 席。地圖以縣市內區域席次最多者著色，平手標灰，競爭圖層顯示最接近的選區。':'依各縣市 2024 有效票數固定加權。三組以當年推薦政黨呈現。')+'離島插圖僅顯示各縣最大島嶼。pp 代表百分點。同票依原始順序顯示。此為條件推演，未估計勝率，無法反映新提名、選區調整或棄保效應。'
 $('county').innerHTML=counties.map(n=>'<option>'+n+'</option>').join('')
 $('county').onchange=e=>select(e.target.value)
 $('sort').onchange=$('layer').onchange=render
 function sliders(title,values){
  const h=document.createElement('h3');h.textContent=title;$('sliders').append(h)
  labels.slice(0,3).forEach((n,i)=>{
   const el=document.createElement('label')
   el.innerHTML=dot(i)+'<input type="range" aria-label="'+title+n+'" min="-50" max="50" value="0" style="accent-color:'+colors[i]+'"><output>0%</output>'
   el.querySelector('input').oninput=e=>{let x=Number(e.target.value);values[i]=1+x/100;el.lastChild.textContent=(x>0?'+':'')+x+'%';render()}
   $('sliders').append(el)
  })
 }
 sliders(leg?'區域與原住民票':'總統票',weights)
 if(leg)sliders('不分區政黨票',party)
 $('reset').onclick=()=>{weights.fill(1);party.fill(1);document.querySelectorAll('input').forEach(x=>{x.value=0;x.nextElementSibling.textContent='0%'});render()}
 $('save').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify({scope:'2028 scenario only',baseYear:2024,leg,weights,party,result},null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=leg?'legislative-scenario.json':'presidential-scenario.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 const fs=topojson.feature(geo,geo.objects.map).features,off=['連江縣','金門縣','澎湖縣']
 const svg=d3.select('#taiwan'),g=svg.append('g')
 const zoom=d3.zoom().scaleExtent([1,6]).translateExtent([[0,0],[590,520]]).filter(e=>e.type!=='wheel').on('zoom',e=>g.attr('transform',e.transform))
 svg.call(zoom)
 document.querySelectorAll('.zoom button').forEach((b,i)=>b.onclick=()=>svg.transition().duration(200).call(i===2?zoom.transform:zoom.scaleBy,[1.4,1/1.4,d3.zoomIdentity][i]))
 const mainland=fs.filter(f=>!off.includes(f.properties.name))
 const pathFor=(features,extent)=>d3.geoPath(d3.geoMercator().fitExtent(extent,{type:'FeatureCollection',features}))
 const path=pathFor(mainland,[[125,12],[505,505]])
 const anchors={'臺北市':[495,44],'新北市':[510,89],'桃園市':[280,43],'臺中市':[165,180],'臺南市':[119,347],'高雄市':[123,409],'花蓮縣':[450,245],'臺東縣':[402,388]}
 for(const f of fs){
  const n=f.properties.name,k=off.indexOf(n),y=14+k*95
  if(k>=0)g.append('rect').attr('x',14).attr('y',y).attr('width',86).attr('height',88).attr('rx',7).attr('fill','#ffffff99').attr('stroke','#b5cfd8')
  const shape=k>=0&&f.geometry.type==='MultiPolygon'
   ?{type:'Polygon',coordinates:[...f.geometry.coordinates].sort((a,b)=>d3.geoArea({type:'Polygon',coordinates:b})-d3.geoArea({type:'Polygon',coordinates:a}))[0]}:f
  const p=k<0?path:pathFor([{type:"Feature",geometry:shape.geometry||shape}],[[24,y+7],[90,y+60]])
  const a=g.append('path').datum(n).attr('d',p(shape)).attr('tabindex',0).attr('role','button').attr('aria-label',n).on('click',()=>inspect(n)).on('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(n)}})
  a.append('title')
  if(k>=0||anchors[n]){
   const [x,t]=k>=0?[57,y+78]:anchors[n]
   if(k<0){const [u,v]=p.centroid(f);g.append('line').attr('x1',u).attr('y1',v).attr('x2',x).attr('y2',t-5).attr('stroke','#526b7c')}
   g.append('text').attr('x',x).attr('y',t).text(n).on('click',()=>inspect(n))
  }
 }
 function inspect(n,district){select(n);showProfile(n,leg?'legislature':'president',district)}
 function select(n){active=n;$('county').value=n;render()}
 function render(){
  result=project(data,leg,weights,party)
  const {score,rows,totals,list,native,partyPct}=result,[first,second]=rank(score)
  $('status').textContent=[...weights,...party].every(x=>x===1)?'2024 基準':'自訂情境'
  $('scores').innerHTML=score.map((x,i)=>{
   let d=x-base.score[i]
   return '<article>'+dot(i)+'<strong style="color:'+colors[i]+'">'+(leg?x+' 席':fmt(x))+'</strong><small>較基準 '+(d>0?'+':'')+(leg?d+' 席':d.toFixed(2)+' 個百分點')+'</small></article>'
  }).join('')
  $('band').innerHTML=score.map((x,i)=>'<span style="background:'+colors[i]+';width:'+x*100/(leg?113:100)+'%"></span>').join('')
  $('caption').textContent=leg?'共 113 席 · 過半 57 席 · '+(score[first]>=57?labels[first]+'過半':'無單一政黨過半'):labels[first]+'與'+labels[second]+'相差 '+(score[first]-score[second]).toFixed(2)+' 個百分點'
  const heat=$('layer').selectedIndex
  $('legend').innerHTML=heat?'差距　<i style="background:#df6539"></i>不足 5　<i style="background:#efb854"></i>5–10　<i style="background:#7b9eb4"></i>10 以上（百分點）':labels.slice(0,leg?4:3).map((_,i)=>dot(i)).join('　')+(leg?'／平手':'')
  const byCounty=n=>rows.filter(r=>r.county===n).sort((a,b)=>a.margin-b.margin)
  g.selectAll('path').each(function(n){
   const rs=byCounty(n),m=rs[0].margin,counts=labels.map((_,i)=>rs.filter(r=>r.win===i).length),[a,b]=rank(counts)
   d3.select(this).classed('chosen',n===active).attr('fill',heat?(m<5?'#df6539':m<10?'#efb854':'#7b9eb4'):colors[counts[a]===counts[b]?3:a]).select('title').text(n+' · '+rs[0].name+' '+margin(rs[0]))
  })
  const local=byCounty(active)
  $('focus').innerHTML=leg?local.map(r=>'<div class="line">'+r.name+'<b>'+dot(r.win)+'</b>'+r.margin.toFixed(2)+' pp</div>').join(''):rank(local[0].pct).map(i=>'<div class="line">'+dot(i)+'<span><em style="width:'+local[0].pct[i]+'%;background:'+colors[i]+'"></em></span><b>'+fmt(local[0].pct[i])+'</b></div>').join('')
  if(leg)$('caption').innerHTML+=chamber(score,colors)+'<div class="matrix"><b>政黨</b><b>區域</b><b>原民</b><b>不分區</b><b>政黨票</b>'+labels.map((n,i)=>'<span>'+n+'</span><span>'+totals[i]+'</span><span>'+native[i]+'</span><span>'+list[i]+'</span><span>'+fmt(i<3?partyPct[i]:partyPct.slice(3).reduce((x,y)=>x+y,0))+'</span>').join('')+'</div>'
  $('races').replaceChildren(...[...rows].sort((a,b)=>(a.margin-b.margin)*($('sort').selectedIndex?-1:1)).map(r=>{
   const b=document.createElement('button')
   b.innerHTML='<b>'+r.name+'</b><span>'+dot(r.win)+'</span><span>'+r.margin.toFixed(2)+' pp</span>'
   b.onclick=()=>inspect(r.county,r.name)
   return b
  }))
 }
 render()
}
main().catch(e=>{$('title').textContent='資料載入失敗，請重新整理';console.error(e)})