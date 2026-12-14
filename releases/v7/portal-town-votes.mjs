const parties=['民主進步黨','中國國民黨','台灣民眾黨']
const format=n=>n.toLocaleString('zh-TW')
const pct=rate=>rate.toFixed(2)+'%'
const short=p=>p==='無'||p==='無黨籍及未經政黨推薦'?'無黨籍':p

export function townRaces(data,county,town,leg){
 const entry=data.towns[county][town]
 const groups=leg?Object.entries(entry.districts).sort(([a],[b])=>a.localeCompare(b,'zh-Hant',{numeric:true})):[['總統',entry.president]]
 return groups.map(([name,votes])=>{
  const people=leg?data.candidates[name]:data.president
  const valid=votes.reduce((a,b)=>a+b,0)
  if(!valid||people.length!==votes.length)throw Error('鄉鎮有效票資料異常')
  const rows=people.map(([person,party],i)=>{
   const index=parties.indexOf(party)
   return {person,party:short(party),color:index<0?3:index,votes:votes[i],rate:100*votes[i]/valid}
  }).sort((a,b)=>b.votes-a.votes)
  const gap=rows[0].rate-(rows[1]?.rate??0)
  return {name,rows,valid,gap}
 })
}

export function townLayer(data,county,leg,colors,heat,heatColor){
 return Object.fromEntries(Object.keys(data.towns[county]).map(town=>{
  const races=townRaces(data,county,town,leg)
  const split=races.length>1
  const {rows,gap}=races[0]
  const mapFill=split?'#aa9ac4':heat?heatColor(gap):colors[gap===0?3:rows[0].color]
  const context=races.map(r=>(split?r.name.replace(county,'')+' · ':'')+
    r.rows.slice(0,split?1:2).map(x=>x.person+' '+pct(x.rate)).join(' / ')).join(' · ')
  return [town,{mapFill,context,resultLabel:split?'跨選區':pct(rows[0].rate)}]
 }))
}

export function townPanel(root,data,leg,colors,onPick){
 root.innerHTML=`<div class="town-head"><div><strong>2024 ${leg?'區域立委':'總統'} · 鄉鎮實績</strong><small></small></div><select aria-label="查看鄉鎮得票率" id="townPicker"></select></div>
 <div id="townBreakdown" aria-live="polite"></div>`
 const picker=root.querySelector('select'),results=root.querySelector('#townBreakdown')
 picker.onchange=()=>onPick(picker.value)
 let county='',current=''
 return (n,area)=>{
  root.hidden=false
  if(county!==n){
   county=n
   current=''
   const names=Object.keys(data.towns[n]).sort((a,b)=>a.localeCompare(b,'zh-Hant'))
   picker.replaceChildren(new Option(n+' · 選擇鄉鎮',''),...names.map(v=>new Option(v,v)))
   picker.options[0].disabled=true
  }
  if(!data.towns[n][area])area=''
  picker.value=area
  const stamp=n+'/'+area
  if(current===stamp)return
  current=stamp
  root.querySelector('small').textContent=area?n+' · '+area+'　以有效票為分母':n+' · 點擊地圖或選擇鄉鎮'
  results.replaceChildren()
  if(!area)return
  const races=townRaces(data,n,area,leg)
  if(races.length>1){
   const note=document.createElement('p')
   note.textContent='本區跨兩個立委選區，以下按各選區在本地的有效票分開計算。'
   results.append(note)
  }
  for(const race of races){
   const section=document.createElement('section')
   const head=document.createElement('div')
   head.className='town-sub'
   head.textContent=race.name+'　有效票 '+format(race.valid)+' 票'
   section.append(head)
   for(const item of race.rows){
    const row=document.createElement('div')
    row.className='town-vote'
    row.style.setProperty('--party',colors[item.color])
    row.style.setProperty('--rate',item.rate+'%')
    for(const value of [item.person,item.party,format(item.votes)+' 票',pct(item.rate)]){
     const cell=document.createElement('span')
     cell.textContent=value
     row.append(cell)
    }
    section.append(row)
   }
   results.append(section)
  }
  const note=document.createElement('p')
  note.textContent='中選會 2024 年開票資料 · '+(leg?'區域票，不含原住民立委與不分區政黨票。':'以總統候選人代表該組。')+'歷史得票率不隨推演參數變動。'
  results.append(note)
 }
}
