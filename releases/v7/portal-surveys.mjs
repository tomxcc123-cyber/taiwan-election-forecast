const link=(url,title)=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`
const usable=s=>s.kind==='withdrawal'||s.kind==='rank'
export function fromStudy(s,policy='hold'){
 if(!usable(s)||!['hold','green','blue','split'].includes(policy))throw Error('不適用的票流設定')
 const {green,blue,unresolved}=s
 const remainder=k=>policy===k?unresolved:policy==='split'?unresolved/2:0
 return {green:green+remainder('green'),blue:blue+remainder('blue'),other:0,abstain:0,
  unresolved:policy==='hold'?unresolved:0,study:s.id,policy,source:s.url}
}

export function surveyPicker(root,db){
 const options=db.studies.filter(usable).map(s=>`<option value="${s.id}">${s.title}</option>`).join('')
 root.innerHTML=`<label>票流依據<select id="evidencePreset"><option value="">手動設定</option>${options}</select></label>
 <div hidden><p></p><label>未明去向<select id="remainderPolicy"><option value="hold">暫列未明，先不計入分母</option><option value="split">假設藍綠均分</option><option value="green">假設全轉綠</option><option value="blue">假設全轉藍</option></select></label></div>`
 const [picker,policy]=root.querySelectorAll('select')
 const info=root.querySelector('div')
 picker.oninput=()=>{policy.value='hold'}
 function current(){return db.studies.find(s=>s.id===picker.value)}
 function refresh(){
  const s=current()
  info.hidden=!s
  if(!s)return
  policy.parentElement.hidden=!s.unresolved
  info.querySelector('p').innerHTML=`${s.note} 全國比例套用各縣市，只供歷史情境試算。<a href="#surveys">比較問法與樣本 ↓</a>`
 }
 return {
  refresh,reset(){picker.value='';policy.value='hold';refresh()},
  rates(){const s=current();return s?fromStudy(s,s.unresolved?policy.value:'hold'):null}
 }
}

export function surveyAtlas(root,db){
 const {regional:r,alliance:a}=db
 const bars=s=>['green','blue','unresolved'].map(k=>`<i class="to-${k}" style="width:${s[k]}%"></i>`).join('')
 const group=s=>({withdrawal:'假設柯不參選',rank:'第二順位',subset:'策略投票子群'}[s.kind])
 const rate=(row,i)=>`<span>${row.three[i]} → ${row.two[i]}% <b>+${row.two[i]-row.three[i]}</b></span>`
 const source=s=>link(s.url,s.title)+' · '+s.period+' · 全樣本 '+s.n+' 人'
 root.innerHTML=`<div class="row"><h2>柯文哲支持者的第二選擇</h2><a href="#voteFlow">回票流試算 ↑</a></div>
 <p>2024 大選相關調查。百分比以各題所列子群為分母，樣本數則為整份調查。選擇「不推總統人選」後可試算前三組，僅用於探索假設。</p>
 <div class="study-grid">${db.studies.map(s=>`<article data-study="${s.id}">
 <small>${group(s)} · ${s.period}</small><h3>${link(s.url,s.title)}</h3>
 <div class="flow-meter">${bars(s)}</div>
 <div class="study-labels"><b>賴 ${s.green}%</b><b>侯 ${s.blue}%</b><b>${s.kind==='rank'?'限定排序':'未明 '+s.unresolved+'%'}</b></div>
 <p>全樣本 ${s.n} 人。${s.design}${s.note}</p>
 ${usable(s)?`<button type="button" data-apply="${s.id}">套用此情境 ↑</button>`:''}</article>`).join('')}</div>
 <div class="survey-split"><div><h3>各地支持度變化</h3><p>${source(r)}。表 2-4、3-4，20 歲以上有意投票者。三人競選 → 侯賴對決，色塊為增幅（百分點）。</p>
 <div class="region-rows"><div><b>地區</b><b>賴清德</b><b>侯友宜</b></div>
 ${r.rows.map(row=>`<div data-area="${row.name}"><strong>${row.name}</strong>${rate(row,0)}${rate(row,1)}</div>`).join('')}</div>
 <p id="areaNote"></p><p>兩題都可能有其他支持者及未表態者改變選擇。分區增幅無法辨識個人流向，未用作轉投率。原表有四捨五入。</p></div>
 <div><h3>藍白整合時，誰參選？</h3><p>${source(a)}。以下為整體受訪者支持度，無法換算為柯支持者的第二選擇。</p>
 ${a.cases.map(x=>`<div class="joint"><b>郭台銘${x.gouRuns?'參選':'不參選'}</b><div class="flow-meter"><i class="to-blue" style="width:${x.alliance}%"></i><i class="to-green" style="width:${x.lai}%"></i><i class="to-other" style="width:${x.gou}%"></i><i class="to-unresolved" style="width:${x.undecided}%"></i></div>藍白合 ${x.alliance}%　賴 ${x.lai}%　${x.gouRuns?'郭 '+x.gou+'%　':''}未決定 ${x.undecided}%</div>`).join('')}</div></div>
 <details><summary>TEDS 選舉調查 · 查看題號和原始問卷</summary>
 <p>已核對公開問卷，尚未取得個人作答資料。實際改投和「未提名會投誰」是兩個問題。選後題目僅供回顧，未用來重建選前預測。</p>
 ${db.teds.map(s=>`<p>${link(s.url,s.title)}　${s.period}　${link(s.pdf,'問卷 PDF')}<br>${s.fields}</p>`).join('')}
 </details>`
 root.querySelectorAll('[data-apply]').forEach(b=>b.onclick=()=>{
  const picker=document.getElementById('evidencePreset')
  document.getElementById('out-president').checked=true
  picker.value=b.dataset.apply
  picker.dispatchEvent(new Event('input',{bubbles:true}))
  picker.focus({preventScroll:true})
  document.getElementById('voteFlow').scrollIntoView({block:'start'})
 })
 return (county,study)=>{
  const area=r.rows.find(x=>x.counties.includes(county))
  root.querySelectorAll('[data-area]').forEach(el=>el.classList.toggle('selected',el.dataset.area===area?.name))
  root.querySelectorAll('[data-study]').forEach(el=>el.classList.toggle('selected',el.dataset.study===study))
  root.querySelector('#areaNote').textContent=county+(area?' · 對照 '+area.name+' 分區，僅供參考。':' · 無單獨對應分區，未外推其他區域的增幅。')
 }
}
