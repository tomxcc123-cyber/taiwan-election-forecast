import {surveyPicker,surveyAtlas} from './portal-surveys.mjs'
const fmt=x=>Math.round(x).toLocaleString('zh-TW')
const percent=x=>Number(x.toFixed(2))+'%'
const names={green:'民進黨',blue:'國民黨',other:'其他',abstain:'不投有效票',unassigned:'無對應人選',unresolved:'去向未明'}
const titles={president:'總統票',districts:'區域立委',indigenous:'原住民立委',list:'不分區政黨票'}
const tracks=['green','blue','other','abstain','unassigned','unresolved']
function flowText(flow){
 const cells=tracks.filter(k=>flow[k]>0)
 // Allocate rounding remainders so the visible destination counts add to the visible source.
 const rounded=Object.fromEntries(cells.map(k=>[k,Math.floor(flow[k])]))
 const remainder=Math.round(flow.source)-cells.reduce((n,k)=>n+rounded[k],0)
 const order=[...cells].sort((a,b)=>(flow[b]-rounded[b])-(flow[a]-rounded[a]))
 for(const k of order.slice(0,remainder))rounded[k]++
 const bars=cells.map(k=>'<i class="to-'+k+'" style="width:'+flow[k]*100/flow.source+'%"></i>').join('')
 const lines=cells.map(k=>'<div><i class="to-'+k+'"></i>'+names[k]+'<b>'+percent(flow[k]*100/flow.source)+'</b><span>約 '+fmt(rounded[k])+' 票</span></div>').join('')
 return '<div class="flow-meter">'+bars+'</div><div class="flow-dest">'+lines+'</div>'
}

function transferEditor(root,key,districts,onChange,surveys){
 const regional=key==='districts',pres=key==='president'
 const tag=titles[key]
 const options=regional?'<div class="flow-seats"><button type="button" class="all-seats">全選</button><button type="button" class="no-seats">清空</button><span></span><div></div></div>':''
 const rep=pres?'不推總統人選':key==='list'?'不參與政黨票':regional?'指定選區不提名':'不提名原住民立委'
 const slider=(type,title,value)=>'<label class="flow-slider">'+title+'<input id="flow-'+key+'-'+type+'" type="range" min="0" max="100" value="'+value+'" aria-label="'+tag+title+'"><output>'+value+'%</output></label>'
 root.innerHTML=`<label class="flow-toggle"><input id="out-${key}" type="checkbox"><span>${pres?'民眾黨':tag} · ${rep}</span></label>
 <div class="flow-edit" hidden>${options}
 <div class="survey-picker"></div><div class="manual-flow"><p class="flow-hint">以下為假設值。先扣除未投有效票${pres?'':'與轉投其他的比例'}，餘票再分給藍綠。拖動分界點調整比例。</p>
 ${slider('abstain','不投有效票',0)}
 ${pres?'':slider('other',key==='list'?'轉投其他黨':'轉投其他人',0)}
 <div class="flow-split"><div><span></span><span></span></div>
 <input type="range" id="flow-${key}-split" min="0" max="100" value="50" aria-label="${tag}餘票轉投國民黨比例"></div>
 </div><div class="flow-report" aria-live="polite"></div>
 </div>`
 const find=selector=>root.querySelector(selector)
 const checkbox=find('.flow-toggle input'),edit=find('.flow-edit'),report=find('.flow-report')
 const controls=[...root.querySelectorAll('.flow-slider input')],split=find('.flow-split input')
 const picker=pres&&surveys?surveyPicker(find('.survey-picker'),surveys):null
 const seats=[]
 if(regional){
  for(const name of districts){
   const label=document.createElement('label'),input=document.createElement('input')
   input.type='checkbox';input.checked=true;input.value=name
   label.append(input,name);find('.flow-seats div').append(label);seats.push(input)
  }
  for(const [button,checked] of [['.all-seats',true],['.no-seats',false]])
   find(button).onclick=()=>{for(const seat of seats)seat.checked=checked;changed()}
 }
 function amounts(){
  const evidence=picker?.rates()
  if(evidence)return evidence
  const abstain=Number(controls[0].value),other=Number(controls[1]?.value||0)
  const available=100-abstain-other
  const blue=available*Number(split.value)/100
  return {green:available-blue,blue,other,abstain}
 }
 function refresh(){
  edit.hidden=!checkbox.checked
  if(regional)find('.flow-seats span').textContent='已選 '+seats.filter(s=>s.checked).length+' / '+districts.length+' 區'
  picker?.refresh()
  const rates=amounts()
  find('.manual-flow').hidden=!!rates.study
  controls.forEach(input=>input.nextElementSibling.textContent=input.value+'%')
  split.disabled=rates.abstain+rates.other===100
  const parts=root.querySelectorAll('.flow-split span')
  parts[0].textContent='餘票轉綠 '+(100-split.value)+'%'
  parts[1].textContent='轉藍 '+split.value+'%'
  split.style.setProperty('--position',split.value+'%')
 }
 function changed(event){
  if(controls.length===2&&controls.includes(event?.target)){
   const peer=controls.find(el=>el!==event.target)
   peer.value=Math.min(+peer.value,100-event.target.value)
  }
  refresh();onChange()
 }
 root.oninput=changed
 function config(){
  if(!checkbox.checked)return null
  if(!regional)return amounts()
  const off=seats.filter(s=>s.checked)
  return off.length?Object.fromEntries(off.map(s=>[s.value,amounts()])):null
 }
 function draw(flow){
  if(!checkbox.checked)return
  if(!flow.source){report.textContent='請勾選要模擬未提名的選區。';return}
  report.innerHTML='<strong>原民眾黨票源約 '+fmt(flow.source)+' 票</strong>'+flowText(flow)+
   (flow.unresolved>0?'<p>去向未明暫不列入得票率分母，未視為棄投。</p>':'')+
   (flow.unassigned>0?'<p class="no-target">部分選區沒有指定去向的候選人，這些票暫列未分配，未計入有效票。</p>':'')
 }
 function reset(){
  picker?.reset()
  checkbox.checked=false
  controls.forEach(el=>el.value=0)
  split.value=50
  seats.forEach(s=>s.checked=true)
  refresh()
 }
 reset()
 return {key,config,draw,reset}
}

export function flowPanel(root,data,leg,onChange,surveys){
 const districts=data.districts.filter(([, ,cs])=>cs.some(c=>c[0]===2)).map(r=>r[1])
 root.innerHTML='<h3>民眾黨提名與票流</h3><p>'+(leg?'三種選票獨立設定。區域票只列出 2024 年有民眾黨候選人的 '+districts.length+' 區。':'未提名時，民眾黨得票為零。可調整原支持票的去向。')+'</p>'
 const editors=(leg?['districts','indigenous','list']:['president']).map(key=>{
  const panel=document.createElement('div')
  panel.className='flow-group'
  root.append(panel)
  return transferEditor(panel,key,districts,onChange,surveys)
 })
 let highlight
 if(!leg){
  const atlas=document.getElementById('surveys')
  if(surveys)highlight=surveyAtlas(atlas,surveys)
  else atlas.textContent='調查資料暫時無法載入，仍可手動設定票流。'
 }
 const impact=document.createElement('div')
 impact.className='flow-impact'
 root.append(impact)
 return {
  config(){return Object.fromEntries(editors.map(e=>[e.key,e.config()]).filter(([,c])=>c))},
  reset(){editors.forEach(e=>e.reset())},
  draw(result,active,reference){
   const study=!leg&&editors[0].config()?.study
   highlight?.(active,study)
   editors.forEach(e=>e.draw(result.flows[e.key]))
   impact.hidden=!reference
   if(!reference){impact.replaceChildren();return}
   if(leg){
    const changes=result.rows.filter((r,i)=>r.win!==reference.rows[i].win)
    const diff=result.score.map((s,i)=>s-reference.score[i])
    impact.innerHTML='<strong>相同倍率下，與維持提名相比</strong><p>'+['綠','藍','民眾黨','其他'].map((n,i)=>n+' '+(diff[i]>0?'+':'')+diff[i]+' 席').join('　')+'</p><p>區域領先政黨改變 '+changes.length+' 區'+(changes.length?' · '+changes.map(r=>r.name).join('、'):'')+'</p>'
   }else{
    const local=result.rows.find(r=>r.county===active)
    const shift=result.score[0]-result.score[1]-(reference.score[0]-reference.score[1])
    const spread=Math.abs(result.score[0]-result.score[1])
    const lead=spread<.005?'兩黨接近持平':(result.score[0]>result.score[1]?'民進黨':'國民黨')+'領先 '+spread.toFixed(2)+' 點'
    const change=Math.abs(shift)<.005?'綠藍差距不變':'綠減藍的得票差變動 '+(shift>0?'+':'')+shift.toFixed(2)+' 點'
    impact.innerHTML='<strong>'+lead+'</strong><div class="flow-latest"><b>民進黨 '+result.score[0].toFixed(2)+'%</b><b>國民黨 '+result.score[1].toFixed(2)+'%</b><b>民眾黨 0%</b></div><p>有效票約 '+fmt(result.valid)+' 票。與相同倍率且維持提名相比，'+change+'。</p>'
    if(study){
     const f=result.flows.president
     const half=100*(reference.totals[0]+(f.green+f.blue)/2)/result.valid
     const diff=result.score[0]-half
     impact.innerHTML+='<p>相同未明比例下，若已分配票藍綠均分，綠得票率為 '+half.toFixed(2)+'%。本情境較均分基線 '+(diff>0?'+':'')+diff.toFixed(2)+' 個百分點。</p>'
    }
    document.getElementById('localFlow').innerHTML=(study?'<p>套用全國調查比例 · 非縣市實測</p>':'')+'<strong>'+local.county+' · 原民眾黨票源約 '+fmt(local.flow.source)+' 票</strong>'+flowText(local.flow)
   }
  }
 }
}