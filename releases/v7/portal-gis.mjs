import {drawElectionMap,focusElectionCounty,updateElectionMapFrame,resetElectionMap,
 setElectionPerspective,updateElectionTownLayer,clearTownContext} from './gis/map.mjs?v=1214c'
import {townLayer,townPanel} from './portal-town-votes.mjs'
import {rank} from './portal-engine.mjs'

const $=id=>document.getElementById(id)
const key=s=>s.replaceAll('臺','台')
const heatColor=m=>m<5?'#df6539':m<10?'#efb854':'#7b9eb4'
const gap=r=>r.margin.toFixed(2)+' 點'

export async function mountAtlas({geo,leg,labels,colors,inspect}){
 const codes=Object.fromEntries(geo.objects.map.geometries.map(({properties:p})=>[p.name,p.id]))
 const countyName=new Map(Object.keys(codes).map(n=>[key(n),n]))
 const scopes=leg?await fetch('town-seats-2024.json').then(r=>r.json()):{}
 const votes=await fetch('town-results-2024.json').then(r=>r.ok?r.json():null).catch(()=>null)
 const stage=$('geoStage'),container=$('countyMap'),info=$('geoInfo'),controls=$('geoTools')
 const yearTag=document.createElement('div')
 yearTag.id='townYear'
 yearTag.hidden=true
 stage.append(yearTag)
 const base=$('geoBase'),tilt=$('geoTilt')
 const parts=[$('taiwan'),document.querySelector('.zoom')]
 let map,active,rows,heat,focused='',area='',ready=false,frames={},townStyle='',lastFrame='',generation=0
 const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
 const translate=n=>countyName.get(key(n))
 const local=n=>rows.filter(r=>r.county===n).sort((a,b)=>a.margin-b.margin)
 const shade=r=>heat?heatColor(r.margin):colors[r.win]
 const showTown=votes?townPanel($('townPanel'),votes,leg,colors,pickTown):null
 function pickTown(town){
  if(!town)return
  const county=active
  if(!stage.hidden&&focused!==county)focus(county)
  area=town
  showTown(county,town)
  if(stage.hidden)return
  detail()
  const marker=[...container.querySelectorAll('[data-town]')].find(el=>el.dataset.town===key(town))
  if(marker)marker.click()
 }
 function features(){
  return Object.fromEntries(Object.keys(codes).map(n=>{
   const list=local(n),r=list[0],counts=labels.map((_,i)=>list.filter(x=>x.win===i).length)
   const [first,second]=rank(counts),tie=counts[first]===counts[second]
   const value=leg&&!heat?(tie?'區域席次並列':labels[first]+'領先 '+counts[first]+' / '+list.length+' 區'):
    (leg?r.name+' · ':'')+labels[r.win]+'領先 '+gap(r)
   return [key(n),{value,fill:heat?shade(r):colors[tie?3:first],opacity:.88,elevation:0,
    hint:leg?'按縣市彙整 · 點擊查看區域選區':'縣市情境 · 點擊查看歷屆得票'}]
  }))
 }
 function townContext(n){
  if(votes)return townLayer(votes,n,leg,colors,heat,heatColor)
  if(!leg)return {}
  const seats=new Map(local(n).map(r=>[r.name,r]))
  return Object.fromEntries(Object.entries(scopes[n]).map(([town,ids])=>{
   const r=seats.get(ids[0]),split=ids.length>1
   return [town,{mapFill:split?'#aa9ac4':shade(r),context:split?'跨區 · '+ids.join('、'):r.name+' · '+labels[r.win]+'領先 '+gap(r)}]
  }))
 }
 function paintTowns(){
  if(!ready||!focused)return
  const n=focused,context=townContext(n),stamp=n+JSON.stringify(context)
  if(stamp===townStyle)return
  townStyle=stamp
  updateElectionTownLayer('vendor/towns/towns-'+codes[n]+'.json',context,(votes||leg)?'baseline':'context').then(ok=>{
   markLayer()
   if(ok&&stamp===townStyle&&area&&container.querySelector('.gis-town-label.is-selected')===null){
    const marker=[...container.querySelectorAll('[data-town]')].find(el=>el.dataset.town===key(area))
    marker?.click()
   }
   if(!ok&&stamp===townStyle){townStyle='';info.textContent='鄉鎮邊界暫時無法載入，可使用縣市焦點。'}
  })
 }
 function markLayer(){
  yearTag.hidden=!votes||!focused||!map||map.getZoom()<6.7||container.dataset.townVectorReady!=='true'
  yearTag.textContent='2024 實績 · 鄉鎮'+(heat?'領先差距':'最高得票率')
 }
 function detail(){
  markLayer()
  const n=focused||active
  showTown?.(n,area)
  const block=document.createElement('div')
  const heading=document.createElement('strong')
  heading.textContent=n+' · 縣市推演　'+frames[key(n)].value
  const p=document.createElement('p')
  p.textContent=focused?(leg?'依 2024 年選區範圍。單一選區鄉鎮沿用該區顏色，紫色表示跨區。':'鄉鎮界線供定位，得票推演僅到縣市。'):'點選縣市查看檔案，或按「定位縣市」探索鄉鎮。'
  if(focused&&votes)p.textContent='鄉鎮地圖顯示 2024 實績，標籤為最高得票率。'+(heat?'顏色表示前兩名差距。':'顏色表示領先者所屬政黨。')+(leg?'紫色表示跨區。':'')+(leg?'':'推演僅到縣市。')
  if(!votes)p.textContent+='　鄉鎮實績暫時無法載入。'
  block.append(heading,p)
  if(leg&&focused){
   const ids=area?scopes[n][area]:null
   const items=local(n).filter(r=>!ids||ids.includes(r.name)).sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant',{numeric:true}))
   if(!votes&&ids?.length>1)p.textContent='本鄉鎮跨兩個選區，請按村里範圍選擇。'
   for(const r of items){
    const b=document.createElement('button')
    b.type='button'
    b.style.setProperty('--seat',shade(r))
    b.textContent=r.name.replace(n,'')+' · '+gap(r)
    b.onclick=()=>inspect(n,r.name)
    block.append(b)
   }
  }
  const credits=document.createElement('small')
  credits.innerHTML='<a href="https://github.com/jason2506/Taiwan.TopoJSON" target="_blank" rel="noopener">Taiwan.TopoJSON ↗</a>'+(base.value==='simple'?'':' · 國土測繪中心 · Mapterhorn')
  info.replaceChildren(block,credits)
 }
 function focus(n,animated=true){
  if(!n||!map||stage.hidden)return
  if(focused!==n){
   clearTownContext()
   townStyle=''
   area=''
  }
  focused=n
  if(ready&&animated)focusElectionCounty(n)
  paintTowns()
  detail()
 }
 function reset(){
  clearTownContext()
  area=focused=townStyle=''
  resetElectionMap()
  detail()
 }
 function geography(d){
  if(!d?.town){area='';if(rows)detail();return}
  if(!focused||translate(d.county)!==focused)return
  const names=votes?.towns[focused]||scopes[focused]
  area=names?Object.keys(names).find(t=>key(t)===key(d.town))||'':d.town
  detail()
 }
 function fallback(){
  generation++
  ready=false
  controls.hidden=stage.hidden=true
  parts.forEach(el=>el.removeAttribute('hidden'))
  showTown?.(active,'')
  info.hidden=false
  info.textContent='簡易地圖模式 · 可點擊縣市查看選舉資料。'
 }
 function start(){
  const seq=++generation
  ready=false
  lastFrame=townStyle=area=''
  parts.forEach(el=>el.setAttribute('hidden',''))
  container.dataset.national='true'
  controls.hidden=stage.hidden=info.hidden=false
  $('gisInsets').replaceChildren()
  try{
   map=drawElectionMap(container,geo,[],[],[],active,'leader',base.value,
    tilt.getAttribute('aria-pressed')==='true'?'3d':'2d',name=>{
     const n=translate(name)
     if(!n)return
     focus(n,false)
     inspect(n)
    },geography,{},!!focused,'',{},frames)
  }catch{fallback();return}
  const current=map
  function scale(){
   markLayer()
   $('geoScale').textContent=(focused&&current.getZoom()>=7.4?'鄉鎮市區':'縣市')+' · Z'+current.getZoom().toFixed(1)
  }
  current.on('zoom',scale)
  current.on('webglcontextlost',()=>{if(seq===generation)fallback()})
  current.once('load',()=>{
   if(seq!==generation)return
   ready=true
   requestAnimationFrame(()=>{
    if(seq!==generation)return
    current.resize()
    if(focused)focusElectionCounty(focused,false)
    paint()
    scale()
   })
  })
  setTimeout(()=>{if(seq===generation&&!ready)fallback()},9000)
  detail()
 }
 function paint(){
  if(!ready)return
  const stamp=JSON.stringify(frames)
  if(lastFrame!==stamp&&updateElectionMapFrame(geo,[],[],[],'leader',{},frames))lastFrame=stamp
  paintTowns()
  detail()
 }
 $('geoReset').onclick=reset
 $('geoFocus').onclick=()=>focus(active)
 tilt.onclick=()=>{
  const enabled=tilt.getAttribute('aria-pressed')!=='true'
  tilt.setAttribute('aria-pressed',String(enabled))
  setElectionPerspective(enabled?'3d':'2d',!reduced())
 }
 base.onchange=start
 const resize=new ResizeObserver(()=>{if(ready)map.resize()})
 resize.observe(stage)
 let started=false
 return {
  focus(n){if(focused!==n)focus(n)},
  update(next,mode,n){
   if(stage.hidden&&active!==n)area=''
   rows=next;heat=mode;active=n
   if(started&&stage.hidden)showTown?.(active,area)
   frames=features()
   if(!started){started=true;start()}
   else paint()
  }
 }
}
