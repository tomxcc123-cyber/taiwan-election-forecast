// Historical election records only. This module has no access to projection weights.
const offices={council:'議員',chief:'鄉鎮市／區長',mayor:'歷屆縣市長'}
const parties=['中國國民黨','民主進步黨','台灣民眾黨','無黨籍']
const tones=['#2469cc','#108762','#068b9b','#67768b','#945d25']
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const key='tlef-office-bookmarks-v1'
const normalize=s=>s.toLowerCase().replaceAll('台','臺').replaceAll(/\s/g,'')
let pool
async function getPool(){
 pool??=fetch('office-pool.json').then(async r=>{
  if(!r.ok) throw Error('office pool unavailable')
  const data=await r.json()
  if(data.districts.length!==73||data.records.length!==1189)throw Error('coverage mismatch')
  return data
 }).catch(e=>{pool=null;throw e})
 return pool
}
function token(r){return [r.kind,r.year,r.county,r.area,r.row,r.name].join('/')}
let saved=new Set()
try{saved=new Set(JSON.parse(localStorage.getItem(key)||'[]'))}catch{}
export async function mountPool(root,district,global=false){
 root.innerHTML='<p role="status">載入公職紀錄…</p>'
 let data
 try{data=await getPool()}catch{
  root.innerHTML='<button type="button">無法讀取人選庫，點此重試</button>'
  root.firstChild.onclick=()=>mountPool(root,district,global=false)
  return
 }
 if(!root.isConnected)return
 const index=data.districts.indexOf(district)
 if(index<0){root.textContent='選區名稱無法核對';return}
 const local=data.records.filter(r=>r.seats.includes(index))
 const {matched,unmatched}=data.summary
 root.innerHTML=`<div class="office-context"><b>地方公職人選庫</b><span>2028 參選意願未核實</span></div>
 <p>依歷屆當選紀錄與地區交集收錄。可收藏關注的紀錄，名單不代表提名或參選意願。</p>
 <div class="scope-choices"><button type="button" data-scope="local">本選區</button><button type="button" data-scope="county">全縣市</button><button type="button" data-scope="all">全台</button></div>
 <div class="office-query"><input type="search" placeholder="搜尋姓名、鄉鎮或議員選區" aria-label="搜尋公職紀錄">
 <select aria-label="當選時推薦政黨"><option value="">全部政黨</option>${parties.map(p=>'<option>'+p+'</option>').join('')}<option>其他政黨</option></select></div>
 <div class="office-chips">${Object.entries({all:'全部',...offices,saved:'收藏'}).map(([k,label])=>'<button type="button" data-kind="'+k+'" aria-pressed="'+(k==='all')+'">'+label+'</button>').join('')}</div>
 <div class="office-count" role="status"></div><div class="office-items"></div>
 <details class="office-method"><summary>資料來源與收錄規則</summary>
 <p>中選會 2026 議員結果清冊與縣表 3-2 投開票所明細，共 ${matched.toLocaleString('zh-TW')} 行依鄉鎮及村里對應至 2024 區域立委範圍，排除 ${unmatched} 行未能唯一定位的紀錄。區域交集不表示居住、資格或支持度。</p>
 <p>鄉鎮市與原住民區長使用 2026 結果清冊，縣市長按 2014、2018、2022 當選縣市收錄，未核實現職、離任或後續異動。票數及政黨均屬當屆原選舉。每次當選分開記錄，席次與票數不跨選舉相加。</p>
 <a href="https://data.gov.tw/dataset/170247" target="_blank" rel="noopener">選區範圍來源 ↗</a>　<a href="office-pool.json" download>下載公職紀錄</a></details>`
 const input=root.querySelector('input'),select=root.querySelector('select'),items=root.querySelector('.office-items'),count=root.querySelector('.office-count')
 let filter='all',limit=8,volatile=false,scope=global?'all':'local'
 const scopeButtons=root.querySelectorAll('[data-scope]')
 for(const b of scopeButtons)b.onclick=()=>{scope=b.dataset.scope;limit=8;refresh()}
 function refresh(){
  for(const b of scopeButtons)b.setAttribute('aria-pressed',String(scope===b.dataset.scope))
  const rows=scope==='all'?data.records:scope==='county'?data.records.filter(r=>r.county===local[0].county):local
  const q=normalize(input.value),p=select.value
  const filtered=rows.filter(r=>(filter==='all'||(filter==='saved'?saved.has(token(r)):r.kind===filter))&&
   (!p||(p==='其他政黨'?!parties.includes(r.party):r.party===p))&&
   normalize([r.name,r.county,r.area,r.party,...r.towns].join(' ')).includes(q))
  count.textContent=({all:'全台',county:local[0].county,local:'本區'})[scope]+' · '+filtered.length+' 筆當選紀錄 · '+(volatile?'收藏僅此頁有效':'收藏儲存在本機')
  items.innerHTML=filtered.slice(0,limit).map((r,i)=>{
   const mark=saved.has(token(r)),color=tones[parties.includes(r.party)?parties.indexOf(r.party):4]
   const area=r.kind==='council'?r.county+'議員'+r.area:r.kind==='chief'?r.county+r.area+'長':r.county+'長'
   const location=r.kind==='mayor'?'全縣市紀錄':r.kind==='chief'?'行政區交集':'議員選區交集'
   const source=r.kind==='mayor'?r.year+' 縣市長選舉結果':(r.kind==='council'?'縣表 11-2':'縣表 11-3')+' · 第 '+r.row+' 列'
   return `<div class="office-card" style="--accent:${color};--order:${Math.min(i,5)}">
   <details><summary><span class="office-monogram">${esc([...r.name][0])}</span>
   <span><b>${esc(r.name)}</b> <small>${esc(r.party)}</small><br><small>${r.year} · ${esc(area)}</small></span></summary>
   <div class="office-bio"><strong>${location}</strong>　原選舉 ${r.votes.toLocaleString('zh-TW')} 票
   ${r.towns.length?'<p>原議員選區涵蓋 '+esc(r.towns.join('、'))+'</p>':''}
   <p>關聯立委選區 · ${esc(r.seats.map(id=>data.districts[id]).join("、"))}</p><p>中選會 · ${esc(source)}</p></div></details>
   <button type="button" data-star="${i}" aria-pressed="${mark}" aria-label="收藏 ${esc(r.name)} 的當選紀錄">${mark?'★':'☆'}</button></div>`
  }).join('')||'<p>沒有符合條件的紀錄。</p>'
  if(filtered.length>limit)items.insertAdjacentHTML('beforeend','<button class="more-office">再顯示 '+Math.min(8,filtered.length-limit)+' 筆</button>')
  items.onclick=e=>{
   if(e.target.closest('.more-office')){limit+=8;refresh();return}
   const star=e.target.closest('[data-star]')
   if(!star)return
   const id=token(filtered[Number(star.dataset.star)])
   if(saved.has(id))saved.delete(id);else saved.add(id)
   try{localStorage.setItem(key,JSON.stringify([...saved]))}catch{volatile=true}
   if(filter==='saved')refresh()
   else{star.setAttribute('aria-pressed',String(saved.has(id)));star.textContent=saved.has(id)?'★':'☆';if(volatile)count.textContent='收藏僅此頁有效'}
  }
 }
 for(const b of root.querySelectorAll('[data-kind]'))b.onclick=()=>{
  filter=b.dataset.kind
  for(const a of root.querySelectorAll('[data-kind]'))a.setAttribute('aria-pressed',String(a===b))
  limit=8;refresh()
 }
 input.oninput=select.onchange=()=>{limit=8;refresh()}
 refresh()
}