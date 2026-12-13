import {mountPool} from './portal-people.mjs'
const dialog=document.createElement('dialog')
dialog.id='constituency'
dialog.setAttribute('aria-labelledby','district-title')
document.body.append(dialog)
const style=document.createElement('link')
style.rel='stylesheet'
style.href='portal-profile.css'
document.head.append(style)
let globalSearch=false
let origin,load,info,county,race,seat,tab,anim
const labels={local:'縣市長',president:'總統',legislature:'區域立委'}
const colors=['#2872d2','#07966e','#8795a7']
const group=p=>p==='中國國民黨'?0:p==='民主進步黨'?1:2
const safe=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const pct=(v,n)=>(100*v/n).toFixed(2)+'%'
const number=x=>x.toLocaleString('zh-TW')
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const link=(url,label)=>/^https:\/\//.test(url)?'<a href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>':''
function ratios(r){
 const votes=[0,0,0]
 for(const c of r.candidates)votes[group(c[1])]+=c[2]
 return votes
}
function bar(r){
 return '<div class="segments">'+ratios(r).map((v,i)=>'<i style="background:'+colors[i]+';width:'+100*v/r.valid+'%"></i>').join('')+'</div>'
}
function reveal(){
 const box=dialog.getBoundingClientRect()
 const x=origin.x-box.left-box.width/2,y=origin.y-box.top-box.height/2
 return {transform:'translate('+x*.55+'px,'+y*.55+'px) scale(.36)',opacity:0}
}
function close(){
 if(!dialog.open)return
 if(reduced()){dialog.close();return}
 anim?.cancel()
 dialog.classList.add('leaving')
 anim=dialog.animate([{opacity:1,transform:'none'},reveal()],{duration:210,easing:'cubic-bezier(.5,0,.85,.6)'})
 anim.onfinish=()=>dialog.close()
}
dialog.addEventListener('cancel',e=>{e.preventDefault();close()})
dialog.addEventListener('click',e=>{
 if(e.target===dialog||e.target.closest('[data-dismiss]'))close()
 const choice=e.target.closest('[data-tab]')
 if(choice){globalSearch=false;tab=+choice.dataset.tab;render();dialog.querySelector('[aria-pressed=true]').focus({preventScroll:true})}
})
dialog.addEventListener('change',e=>{
 if(e.target.id==='seat-picker'){globalSearch=false;seat=Number(e.target.value);render();dialog.querySelector('#seat-picker').focus({preventScroll:true})}
})
function render(){
 const p=info[county],leg=race==='legislature',local=race==='local',district=p.legislature[seat]
 const rows=leg?district.history:p[race],last=rows.at(-1)
 const title=leg?district.name:county
 const selector=leg&&p.legislature.length>1?'<select id="seat-picker" aria-label="切換區域立委選區">'+p.legislature.map((d,i)=>'<option value="'+i+'" '+(i===seat?'selected':'')+'>'+safe(d.name.replace(county,''))+'</option>').join('')+'</select>':''
 const overview='<h3>'+last.year+' 年政黨得票結構</h3>'+bar(last)+'<div class="split">'+ratios(last).map((v,i)=>'<div><small>'+['國民黨','民進黨','其他及無黨'][i]+'</small><strong style="color:'+colors[i]+'">'+pct(v,last.valid)+'</strong></div>').join('')+'</div>'+
 '<h3>歷屆當選人'+(race==='president'?' · 本縣市得票率':'')+'</h3>'+[...rows].reverse().map(r=>{
  const w=r.candidates.find(c=>c[0]===r.winner)
  return '<div class="winner"><time>'+r.year+'</time><b>'+safe(w[0])+'</b><span style="color:'+colors[group(w[1])]+'">'+safe(w[1])+'</span><strong>'+pct(w[2],r.valid)+'</strong></div>'
 }).join('')+'<p>按推薦政黨統計，占全部有效票的比例。'+(leg?'歷屆按縣市及區號對照，選區範圍可能變動。':race==='president'?'當選人按全國結果認定，縣市第一名可能不同。':'得票結構不納入跨黨背書。')+'</p>'
 const candidates=(!local?'<aside><b>2028 名單待確認</b><br>尚未載入經核實的候選人簡介。下列為 2024 年參選紀錄。</aside>':'')+
 '<h3>'+last.year+' 年參選紀錄</h3>'+last.candidates.map(([name,party,votes,no,bio,url])=>'<article><div class="badge" style="--party:'+colors[group(party)]+'">'+(no||safe(name[0]))+'</div><div><b>'+safe(name)+'</b>　<small>'+safe(party)+'</small><p>'+safe(bio|| (local?'經歷待補，詳見選舉公報。':last.year+' 年'+labels[race]+'候選人'))+' '+link(url,'出處')+'</p></div><strong>'+pct(votes,last.valid)+'<small>'+number(votes)+' 票</small></strong></article>').join('')+(local?'<p>簡歷依 2026 年 9 月登記資料，職稱以當時為準。 '+link(last.url,'中選會選舉公報')+'</p>':'')
 dialog.innerHTML='<div class="sheet"><div class="crest"><div class="eyebrow">選區檔案　/　'+labels[race]+'　·　'+last.year+' 實績</div><button data-dismiss aria-label="關閉選區檔案">×</button><div class="district-name"><h2 id="district-title">'+safe(title)+'</h2>'+selector+'</div><div class="facts">'+[['選舉人',number(last.electorate)],['有效票',number(last.valid)],['投票率',pct(last.cast,last.electorate)]].map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('')+'</div></div>'+
 '<div class="choices">'+(leg?['選區概況','參選紀錄','人選庫']:['選區概況','候選人']).map((n,i)=>'<button data-tab="'+i+'" aria-pressed="'+(i===tab)+'">'+n+'</button>').join('')+'</div><div class="scrollbody">'+(tab===2?'<div id="office-pool"></div>':tab?candidates:(leg?'<details class="area"><summary>選區範圍 · '+district.stations+' 個投開票所</summary>'+safe(district.area)+'</details>':'')+overview)+'<p>資料來源 · 中央選舉委員會歷屆選舉結果</p></div></div>'
 if(tab===2)mountPool(dialog.querySelector('#office-pool'),district.name,globalSearch)
}
let point
document.addEventListener('pointerdown',e=>{point={x:e.clientX,y:e.clientY,t:performance.now()}},true)
export async function showProfile(name,type='local',districtName='',initialTab=0,allOffices=false){
 globalSearch=allOffices
 county=name.replace('台','臺')
 race=type
 tab=type==="legislature"&&initialTab===2?2:0
 origin=point&&performance.now()-point.t<1250?point:{x:innerWidth/2,y:innerHeight/2}
 dialog.classList.remove('leaving')
 dialog.innerHTML='<div class="sheet"><div class="crest"><h2 id="district-title">'+safe(county)+'</h2><button data-dismiss aria-label="關閉選區檔案">×</button>讀取選區檔案中…</div></div>'
 if(!dialog.open)dialog.showModal()
 try{
  load??=fetch('district-profiles.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()})
  info=await load
  if(!dialog.open)return
  seat=Math.max(0,info[county].legislature.findIndex(d=>d.name===districtName))
  render()
  dialog.querySelector('[data-dismiss]').focus({preventScroll:true})
  if(!reduced())anim=dialog.animate([reveal(),{opacity:1,transform:'none'}],{duration:430,easing:'cubic-bezier(.18,.86,.22,1)'})
 }catch(e){
  load=null
  dialog.innerHTML='<div class="sheet"><div class="crest"><h2 id="district-title">資料載入失敗，請稍後重試</h2><button data-dismiss aria-label="關閉選區檔案">×</button></div></div>'
  console.error(e)
 }
}