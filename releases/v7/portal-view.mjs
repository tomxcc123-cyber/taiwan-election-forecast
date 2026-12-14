import {ballotAnalysis} from './portal-ballot-analysis.mjs?v=1214c'
import {flowPanel} from './portal-flow-panel.mjs?v=1214b'
import {comparison} from './portal-comparison.mjs'
import {showProfile} from './portal-profile.mjs?v=1213'
import {chamber,evidence} from './portal-evidence.mjs'
import {project,rank} from './portal-engine.mjs?v=1213'
const $=id=>document.getElementById(id),leg=new URLSearchParams(location.search).get('race')==='legislature'
document.body.classList.add(leg?'leg-race':'pres-race')
const labels=['民進黨','國民黨','民眾黨','其他／無黨'],colors=['#108762','#2469cc','#18aabb','#788496']
const fmt=x=>x.toFixed(2)+'%',margin=r=>r.margin.toFixed(2)+' 個百分點'
const dot=i=>'<i style="background:'+colors[i]+'"></i>'+labels[i]
const load=async path=>{const r=await fetch(path);if(!r.ok) throw Error(path);return r.json()}
async function main(){
 const [data,geo,audit]=await Promise.all([load('national-base.json'),load('vendor/counties.json'),leg?load('ballot-audit.json').catch(()=>null):null])
 const counties=Object.keys(data.counties),weights=[1,1,1,1],party=[1,1,1,1]
 const base=project(data,leg,weights,party)
 let withdrawals={},result,active='臺北市'
 let gis
 evidence(leg,load,$('history')).catch(()=>{$('history').textContent='歷史驗證資料暫時無法載入'})
 document.title='曙光'
 $('title').textContent=leg?'2028 立法委員席次推演':'2028 總統選舉推演'
 $('poolJump').onclick=()=>showProfile(active,'legislature','',2,true)
 const updatePres=leg?null:comparison(base,inspect,()=>$('reset').click())
 $('maptitle').textContent=leg?'區域立委 · 73 選區':'總統得票 · 22 縣市'
 $('hint').textContent='先調整各黨相對票數。若未提名，民眾黨滑桿調整的是轉移前的票源。'
 $('notes').textContent='簡單基線為沿用 2024 年得票。推演將每一選區各黨票數乘以設定倍率，再換算占比。差距為前兩名得票率之差。'+(leg?'以 2024 參選結構為起點，區域各取第一，平地與山地原住民各取前三。政黨票達 5% 後按最大餘數分配 34 席。地圖以縣市內區域席次最多者著色，平手標灰，競爭圖層顯示最接近的選區。':'先按各縣市 2024 有效票數換算，再將轉移後的有效票加總。')+'簡易地圖的離島插圖僅顯示各縣最大島嶼。pp 代表百分點。同票依原始順序顯示。民眾黨未提名時，依手動設定轉票，未投有效票及無對應人選的票數不進入分母。同類有多人時按調整前票數比例分配。原無民眾黨候選人的選區不重分。票流預設藍綠均分，僅供敏感度分析，不代表民調或預測。各項票數四捨五入。'
 $('county').innerHTML=counties.map(n=>'<option>'+n+'</option>').join('')
 $('county').onchange=e=>select(e.target.value)
 $('sort').onchange=$('layer').onchange=render
 function sliders(title,values){
  const h=document.createElement('h3');h.textContent=title;$('sliders').append(h)
  labels.slice(0,3).forEach((n,i)=>{
   const el=document.createElement('label')
   el.innerHTML=dot(i)+'<input type="range" aria-label="'+title+n+'" min="-50" max="50" value="0" style="accent-color:'+colors[i]+'"><output>0%</output>'
   el.querySelector('input').oninput=e=>{let x=Number(e.target.value);values[i]=1+x/100;el.lastChild.textContent=(x>0?'+':'')+x+'%';scheduleRender()}
   $('sliders').append(el)
  })
 }
 sliders(leg?'區域與原住民票':'總統票',weights)
 if(leg)sliders('不分區政黨票',party)
 const flow=flowPanel($('voteFlow'),data,leg,scheduleRender)
 const analysis=ballotAnalysis($('surveys'),leg,audit)
 $('reset').onclick=()=>{flow.reset();weights.fill(1);party.fill(1);$('sliders').querySelectorAll('input').forEach(x=>{x.value=0;x.nextElementSibling.textContent='0%'});render()}
 $('save').onclick=()=>{
  render()
  const url=URL.createObjectURL(new Blob([JSON.stringify({scope:'manual scenario only',transferEstimate:null,baseYear:2024,leg,weights,party,withdrawals,result},null,2)],{type:'application/json'}))
  const a=document.createElement('a');a.href=url;a.download=leg?'legislative-scenario.json':'presidential-scenario.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 const fs=topojson.feature(geo,geo.objects.map).features,off=['連江縣','金門縣','澎湖縣']
 const svg=d3.select('#taiwan'),g=svg.append('g')
 const zoom=d3.zoom().scaleExtent([1,6]).translateExtent([[0,0],[590,520]]).filter(e=>e.type!=='wheel').on('zoom',e=>g.attr('transform',e.transform))
 svg.call(zoom)
 document.querySelectorAll('.zoom button').forEach((b,i)=>b.onclick=()=>svg.transition().duration(matchMedia('(prefers-reduced-motion: reduce)').matches?0:200).call(i===2?zoom.transform:zoom.scaleBy,[1.4,1/1.4,d3.zoomIdentity][i]))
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
  const bubble=$('mapBubble')
  a.on('pointermove',event=>{
   if(!result||event.pointerType==='touch')return
   const area=$('map').getBoundingClientRect()
   const rows=result.rows.filter(r=>r.county===n).sort((a,b)=>a.margin-b.margin)
   const r=rows[0]
   bubble.textContent=(leg?'最接近 · '+r.name:n)+' · '+labels[r.win]+'領先 '+r.margin.toFixed(2)+' 點'
   bubble.hidden=false
   bubble.style.left=Math.max(8,Math.min(event.clientX-area.left+12,area.width-bubble.offsetWidth-8))+'px'
   bubble.style.top=Math.max(5,event.clientY-area.top-46)+'px'
  }).on('pointerleave',()=>{bubble.hidden=true})
  a.append('title')
  if(k>=0||anchors[n]){
   const [x,t]=k>=0?[57,y+78]:anchors[n]
   if(k<0){const [u,v]=p.centroid(f);g.append('line').attr('x1',u).attr('y1',v).attr('x2',x).attr('y2',t-5).attr('stroke','#526b7c')}
   g.append('text').attr('x',x).attr('y',t).text(n).on('click',()=>inspect(n))
  }
 }
 function inspect(n,district){$('mapBubble').hidden=true;select(n);showProfile(n,leg?'legislature':'president',district)}
 function select(n){active=n;gis?.focus(n);$('county').value=n;render()}
 let frame
 function scheduleRender(){
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(render)
 }
 function render(){
  withdrawals=flow.config()
  const switched=Object.keys(withdrawals).length>0
  result=project(data,leg,weights,party,withdrawals)
  $('localFlow').replaceChildren()
  const reference=switched?project(data,leg,weights,party):result
  flow.draw(result,active,switched?reference:null)
  analysis(reference,active,withdrawals.president)
  document.body.classList.toggle('flow-on',switched)
  document.body.classList.toggle('no-pres-ticket',!!withdrawals.president)
  const {score,rows,totals,list,native,partyPct}=result,[first]=rank(score)
  $('status').textContent=switched?'手動假設':[...weights,...party].every(x=>x===1)?'2024 基準':'自訂情境'
  if(leg)$('scores').innerHTML=score.map((x,i)=>{
   let d=x-base.score[i]
   return '<article>'+dot(i)+'<strong style="color:'+colors[i]+'">'+(leg?x+' 席':fmt(x))+'</strong><small>較基準 '+(d>0?'+':'')+(leg?d+' 席':d.toFixed(2)+' 個百分點')+'</small></article>'
  }).join('')
  if(leg)$('band').innerHTML=score.map((x,i)=>'<span style="background:'+colors[i]+';width:'+x*100/(leg?113:100)+'%"></span>').join('')
  if(leg)$('caption').textContent='共 113 席 · 過半 57 席 · '+(score[first]>=57?labels[first]+'過半':'無單一政黨過半')
  const heat=$('layer').selectedIndex
  $('legend').innerHTML=heat?'差距　<i style="background:#df6539"></i>不足 5　<i style="background:#efb854"></i>5–10　<i style="background:#7b9eb4"></i>10 以上（百分點）':labels.slice(0,leg?4:3).map((_,i)=>dot(i)).join('　')+(leg?'／平手':withdrawals.president?'（民眾黨僅見於歷史圖層）':'')
  const byCounty=n=>rows.filter(r=>r.county===n).sort((a,b)=>a.margin-b.margin)
  g.selectAll('path').each(function(n){
   const rs=byCounty(n),m=rs[0].margin,counts=labels.map((_,i)=>rs.filter(r=>r.win===i).length),[a,b]=rank(counts)
   d3.select(this).classed('chosen',n===active).attr('fill',heat?(m<5?'#df6539':m<10?'#efb854':'#7b9eb4'):colors[counts[a]===counts[b]?3:a]).select('title').text(n+' · '+rs[0].name+' '+margin(rs[0]))
  })
  gis?.update(rows,heat,active)
  const local=byCounty(active)
  if(leg){
   const order=[...local].sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant',{numeric:true}))
   $('focus').replaceChildren(...order.map(r=>{
    const b=document.createElement('button')
    b.className='pool-seat'
    b.innerHTML='<span>'+r.name+'</span><strong>'+dot(r.win)+'</strong><small>'+r.margin.toFixed(2)+' 點　›</small>'
    b.onclick=()=>inspect(active,r.name)
    return b
   }))
   $('browsePool').onclick=()=>showProfile(active,'legislature',order[0].name,2)
  }else updatePres(result,active)
  if(leg)$('caption').innerHTML+=chamber(score,colors)+'<div class="matrix"><b>政黨</b><b>區域</b><b>原民</b><b>不分區</b><b>政黨票</b>'+labels.map((n,i)=>'<span>'+n+'</span><span>'+totals[i]+'</span><span>'+native[i]+'</span><span>'+list[i]+'</span><span>'+fmt(i<3?partyPct[i]:partyPct.slice(3).reduce((x,y)=>x+y,0))+'</span>').join('')+'</div>'
  $('races').replaceChildren(...[...rows].sort((a,b)=>(a.margin-b.margin)*($('sort').selectedIndex?-1:1)).map(r=>{
   const b=document.createElement('button')
   b.innerHTML='<b>'+r.name+'</b><span>'+dot(r.win)+'</span><span>'+r.margin.toFixed(2)+' pp</span>'
   b.onclick=()=>inspect(r.county,r.name)
   return b
  }))
 }
 render()
 try{
  const {mountAtlas}=await import('./portal-gis.mjs?v=1214c')
  gis=await mountAtlas({geo,leg,labels,colors,inspect})
  gis.update(result.rows,$('layer').selectedIndex,active)
 }catch{
  $('geoInfo').hidden=false
  $('geoInfo').textContent='簡易地圖模式 · 可點擊縣市查看選舉資料。'
 }
}
main().catch(e=>{$('title').textContent='資料載入失敗，請重新整理';console.error(e)})