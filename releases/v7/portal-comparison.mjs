const labels=['民進黨','國民黨','民眾黨']
const colors=['#108762','#2766cc','#0d92a4']
const format=x=>x.toFixed(2)+'%'
const delta=x=>(x>0?'+':'')+x.toFixed(2)
const $=id=>document.getElementById(id)
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
function switchText(el,string){
 if(el.textContent===string)return
 el.textContent=string
 if(!reduce.matches)el.animate([{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:220})
}
export function comparison(base,inspect,reset){
 const root=$('nationalScore')
 root.innerHTML=`<div class="summary-lead"><span>全國得票率 · 領先縣市數</span><h2 id="leadText"></h2><p id="leadGap"></p></div>
 <div class="score-party">${labels.map((label,i)=>`<div style="--tone:${['#52dfae','#91baff','#56dbea'][i]}"><span>${label}</span><strong id="share${i}"></strong><small id="move${i}"></small></div>`).join('')}</div>
 <div class="total-track">${labels.map(()=>'<em></em>').join('')}</div>`
 const chart=$('timeline'),picker=$('trendScope')
 let pinned=null,current=null,archive=null,focus='',previous=''
 function drawTrend(){
  if(!archive||!current)return
  const scope=picker.value==='local'?[archive[focus]]:Object.values(archive)
  const points=[2012,2016,2020,2024].map(year=>{
   let total=0,green=0,blue=0
   for(const p of scope){
    const r=p.president.find(x=>x.year===year)
    total+=r.valid
    for(const [,party,v] of r.candidates){
     if(party==='民主進步黨')green+=v
     if(party==='中國國民黨')blue+=v
    }
   }
   return {year,v:[green*100/total,blue*100/total,100*(total-green-blue)/total]}
  })
  const last=picker.value==='local'?current.rows.find(r=>r.county===focus).pct:current.score
  points.push({year:'2028 情境',v:last})
  const w=Math.max(285,Math.floor(chart.clientWidth)),h=225
  const svg=d3.select(chart).selectAll('svg').data([1]).join('svg').attr('viewBox','0 0 '+w+' '+h).attr('role','img').attr('aria-label','歷屆總統得票率比較')
  const x=i=>34+i*(w-102)/4,y=v=>h-33-v*1.67
  svg.selectAll('*').remove()
  svg.append('rect').attr('x',x(3)).attr('y',4).attr('width',w-x(3)).attr('height',h-37).attr('rx',6).attr('fill','#f0f6fa')
  for(const tick of [0,25,50,75,100]){
   svg.append('line').attr('x1',31).attr('x2',w).attr('y1',y(tick)).attr('y2',y(tick)).attr('stroke','#dfe8ef').attr('stroke-dasharray','3 4')
   svg.append('text').attr('x',0).attr('y',y(tick)+4).text(tick+'%')
  }
  points.forEach((p,i)=>svg.append('text').attr('x',x(i)).attr('y',h-7).attr('text-anchor','middle').text(p.year))
  const positions=last.map((v,i)=>({i,y:y(v)})).sort((a,b)=>a.y-b.y)
  for(let i=1;i<3;i++)positions[i].y=Math.max(positions[i].y,positions[i-1].y+15)
  positions[2].y=Math.min(positions[2].y,h-30)
  for(let i=1;i>=0;i--)positions[i].y=Math.min(positions[i].y,positions[i+1].y-15)
  for(let i=0;i<3;i++){
   const color=[...colors.slice(0,2),'#8493a6'][i]
   const line=d3.line().x(p=>x(points.indexOf(p))).y(p=>y(p.v[i]))
   for(const group of [points.slice(0,4),points.slice(3)]){
    svg.append('path').attr('d',line(group)).attr('fill','none').attr('stroke-width',2.6).attr('stroke',color).attr('stroke-dasharray',group.length===2?'5 5':null)
   }
   points.forEach((p,k)=>{
    svg.append('circle').attr('cx',x(k)).attr('cy',y(p.v[i])).attr('r',4).attr('fill','white').attr('stroke-width',2.4).attr('stroke',color).append('title').text(p.year+' '+format(p.v[i]))
   })
   svg.append('text').attr('x',x(4)+10).attr('y',positions.find(p=>p.i===i).y+4).attr('font-weight',700).style('fill',color).text(format(last[i]))
  }
  chart.nextElementSibling.textContent='實線為中選會歷屆實績，虛線為本次情境。灰線合計非國民黨、民進黨的選票，各屆候選組合不同。'
 }
 picker.onchange=drawTrend
 fetch('district-profiles.json').then(r=>r.json()).then(data=>{archive=data;drawTrend()}).catch(()=>{chart.textContent='歷史資料暫時無法讀取'})
 new ResizeObserver(()=>{if(previous!==chart.clientWidth){previous=chart.clientWidth;drawTrend()}}).observe(chart)
 $('pin').onclick=()=>{
  pinned=pinned?null:current
  $('pin').textContent=pinned?'回到基準比較':'固定本次比較'
  $('pin').setAttribute('aria-pressed',String(!!pinned))
  update(current,focus)
 }
 $('unpinReset').onclick=()=>{pinned=null;$('pin').textContent='固定本次比較';$('pin').setAttribute('aria-pressed','false');reset()}
 $('openFocus').onclick=()=>inspect(focus)
 function update(result,county){
  current=result;focus=county
  const {score,rows}=result,ref=pinned||base
  const [leader,second]=[0,1,2].sort((a,b)=>score[b]-score[a])
  const spread=score[leader]-score[second]
  switchText($('leadText'),spread<.005?'前兩名接近持平':labels[leader]+'領先 '+spread.toFixed(2)+' 點')
  $('leadGap').textContent='次高 '+labels[second]+'　·　'+(pinned?'與固定情境比較':'與 2024 實績比較')
  const tracks=root.querySelectorAll('em')
  score.forEach((v,i)=>{
   $('share'+i).textContent=format(v)
   $('move'+i).textContent=(i===2&&result.flows.president.source?'未提名 · ':'')+delta(v-ref.score[i])+' 點'+(i===2&&result.flows.president.source?'':' · '+rows.filter(r=>r.win===i).length+' 縣市')
   tracks[i].style.width=v+'%'
  })
  const flips=rows.filter((r,k)=>r.win!==ref.rows[k].win)
  $('swingCount').textContent=flips.length+' 縣市變動'
  $('swingMessage').textContent=flips.length?'領先政黨改變 · '+flips.map(x=>x.county).join('、'):'各縣市領先政黨與'+(pinned?'固定情境':'2024 實績')+'一致'
  const selected=rows.find(r=>r.county===county),prior=ref.rows.find(r=>r.county===county)
  $('trendScope').options[1].textContent=county
  $('focus').innerHTML=labels.map((label,i)=>`<div class="district-bar" style="--tone:${colors[i]}"><b>${label}</b><div><em style="width:${selected.pct[i]}%"></em><i style="left:${prior.pct[i]}%"></i></div><strong>${format(selected.pct[i])}</strong><small>${delta(selected.pct[i]-prior.pct[i])}</small></div>`).join('')
  $('focusLabel').textContent='短線為'+(pinned?'固定情境':'2024 得票率')+' · 變化以百分點計'
  drawTrend()
 }
 return update
}