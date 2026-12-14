// Conditional bounds on the outcome. No assumption about individual second choices.
export function bounds([green,blue,white],abstain=0){
 if(![green,blue,white,abstain].every(x=>Number.isFinite(x)&&x>=0)||abstain>100||green+blue===0)
  throw new RangeError('票數或比例無效')
 const pool=white*(1-abstain/100)
 const total=green+blue+pool
 const tie=pool?50*(1+(green-blue)/pool):null
 return {pool,tie,low:100*blue/total,high:100*(blue+pool)/total,half:100*(blue+pool/2)/total}
}

const pct=x=>x.toFixed(2)+'%'
const count=x=>Math.round(x).toLocaleString('zh-TW')
function thresholdCard(name,values,abstain){
 const {pool,tie,low,high,half}=bounds(values,abstain)
 const possible=tie!==null&&tie>=0&&tie<=100
 const heading=possible?pct(tie):!pool?'無可轉票':low>50?'藍維持領先':'綠維持領先'
 return `<article class="bound-card">
 <div><b>${name}</b><small>可轉票約 ${count(pool)} 票</small></div>
 <span>國民黨在可轉票中的追平門檻</span>
 <strong>${heading}</strong>
 <p>${possible?'轉藍比例高於此值則藍領先，低於則綠領先。':!pool?'剩餘有效票決定結果。':'只改變這批票的去向，無法逆轉領先。'}</p>
 <div class="bound-line" style="--low:${low}%;--span:${high-low}%"><i></i></div>
 <div><span>藍得票率可行範圍</span><b>${pct(low)} – ${pct(high)}</b></div>
 <div><span>均分基線的藍得票率</span><b>${pct(half)}</b></div>
 </article>`
}

export function ballotAnalysis(root,leg,audit){
 if(!leg){
  root.innerHTML=`<div class="analysis-title"><h2>未提名時，多少票能改變結果？</h2><small>條件分析 · 未估計轉投率</small></div>
  <p>固定調整後的藍綠票數，假設民眾黨不提名。扣除不投有效票的部分後，讓剩餘票在藍綠之間自由分配。縣市與全台分開計算。</p>
  <div id="boundStatus"></div><div class="bound-cards" id="boundCards"></div>
  <p>色帶為藍得票率的可能範圍，直線標示 50%。兩端分別假設可轉票全投綠或全投藍。這是數學界限，沒有附加發生機率。</p>
  <details><summary>計算方式與資料限制</summary>
  <p>票源採用 2024 年實績及目前倍率。追平門檻 = 50% +（綠票 − 藍票）÷（2 × 可轉票），以百分比顯示。可轉票只在藍綠間分配，不含其他候選人或新增選民。均分只作比較基線。</p>
  <p>開票總數無法辨識同一位選民在另一組人選下的選擇。缺少當期候選組合、同一受訪者的第一與第二選擇、投票意願和調查權重，暫不估計個人轉投率。區域立委的分票結果也不套用至總統選舉。</p></details>`
  return (reference,active,rates)=>{
   const row=reference.rows.find(r=>r.county===active)
   const abstain=rates?.abstain??0
   root.querySelector('#boundStatus').textContent='假設不投有效票 '+abstain+'% · '+(rates?'跟隨手動設定，轉藍滑桿不改變界限':'以全數轉投為起點，未改動上方推演')
   root.querySelector('#boundCards').innerHTML=thresholdCard('全台',reference.totals,abstain)+
    thresholdCard(active,row.pct.map(x=>x*row.valid/100),abstain)
  }
 }
 if(!audit||audit.status!=='research_only'){
  root.textContent='分票檢驗資料暫時無法載入，未套用模型。'
  return ()=>{}
 }
 const {mae,samples,stations,counties,delta_interval}=audit
 const records=[['政黨票藍綠比例',mae.proportional],['民眾黨政黨票均分',mae.equal],['迴歸 · 不含民眾黨占比',mae.reduced],['迴歸 · 含民眾黨占比',mae.full]]
 const max=Math.max(...records.map(r=>r[1]))
 root.innerHTML=`<div class="analysis-title"><h2>未提名選區的分票檢驗</h2><small>歷史檢驗 · 不計入推演</small></div>
 <p>比較民眾黨未提名且藍綠均參選的選區。下列結果使用同日開票資料，僅供回顧。</p>
 <div class="analysis-single"><article><h3>跨屆平均絕對誤差</h3><p>2020 年 ${samples[0]} 區訓練 · 2024 年 ${samples[1]} 區檢驗，越低越好</p>
 ${records.map(([name,value])=>`<div class="audit-score"><span>${name}</span><b>${value.toFixed(2)} 點</b><div><i style="width:${100*value/max}%"></i></div></div>`).join('')}</article>
 </div>
 <details><summary id="areaSummary"></summary><div id="areaAudit"></div></details>
 <details><summary>資料來源、方法與不確定性</summary>
 <p>中選會 2020、2024 年 A05-2 和 A05-6 表，各 ${stations.map(count).join('、')} 個投開票所。依同屆縣市、投開票所編號配對，核對鄉鎮與村里後加總。兩種選票選民資格與有效票數可能不同。其他候選人不計入藍綠分母。</p>
 <p>基線分別採民進黨政黨票 ÷ 藍綠政黨票合計，或先將民眾黨政黨票各半加入兩黨。嶺迴歸以區域與政黨票藍綠兩黨中綠方占比的差作為應變量，解釋變數為政黨票中的綠方兩黨占比、其他黨占比，另比較加入民眾黨占比的版本。等權選區，僅用訓練屆標準化，懲罰係數固定為 1。</p>
 <p>依 ${counties} 個縣市整組重抽 5,000 次，完整模型相對藍綠比例基線的平均絕對誤差差值，95% 分位區間為 ${audit.baseline_interval.map(v=>v.toFixed(2)).join(' 至 ')} 點。相對未含民眾黨占比的迴歸則為 ${delta_interval.map(v=>v.toFixed(2)).join(' 至 ')} 點。只反映本次檢驗集的地區變動，無法涵蓋跨屆風險。</p></details>`
 return (_,active)=>{
  const items=audit.details.filter(r=>r.county===active)
  root.querySelector('#areaSummary').textContent=active+' · '+items.length+' 個符合條件的檢驗選區'
  root.querySelector('#areaAudit').innerHTML=items.length?'<p>區域票比例均以藍綠兩黨合計為分母，模型值只供歷史對照。</p>'+items.map(r=>
   `<p><b>${r.name}</b>　民眾黨政黨票 ${pct(r.party_tpp)}<br>綠方實績 ${pct(r.actual)}　比例基線 ${pct(r.baseline)}　完整模型 ${pct(r.comparison)}</p>`).join(''):'<p>該縣市沒有同時符合未提名與藍綠皆參選條件的選區。</p>'
 }
}
