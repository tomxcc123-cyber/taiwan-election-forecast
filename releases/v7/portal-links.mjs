const types=[
 ['local','地方選舉','2026','縣市長 · 選前存檔','index.html','M3 20h18M5 17V9l7-5 7 5v8M10 17v-5h4v5'],
 ['president','總統選舉','2028','全台得票 · 票流推演','portal-national.html?race=president','M4 21v-9h5v9m6 0v-9h5v9M9 21V8h6v13M12 8V2h5v3h-5M2 21h20'],
 ['legislature','立委選舉','2028','區域選區 · 113 席推演','portal-national.html?race=legislature','M2 17a10 10 0 0 1 20 0M6 17a6 6 0 0 1 12 0M10 17a2 2 0 0 1 4 0M2 20h20']
]
const current=document.body.classList.contains('national')?
 (new URLSearchParams(location.search).get('race')==='legislature'?'legislature':'president'):'local'
const [,label,year]=types.find(([key])=>key===current)
const bar=document.querySelector('.portal-switch')
const drawer=document.createElement('dialog')
drawer.id='raceDrawer'
drawer.setAttribute('aria-labelledby','drawerTitle')
drawer.innerHTML=`<div class="drawer-body"><div class="drawer-caption"><div><small>TAIWAN ELECTION FORECAST</small><h2 id="drawerTitle">切換選舉</h2></div><button type="button" aria-label="關閉選舉選單" autofocus>×</button></div>
 <nav aria-label="選舉類型">${types.map(([key,name,cycle,desc,href,path])=>`<a id="${key}" href="${href}" ${current===key?'aria-current="page"':''}>
 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span><b>${name} <em>${cycle}</em></b><small>${desc}</small></span><strong>${current===key?'目前':'›'}</strong></a>`).join('')}</nav>
 <div class="drawer-more"><b>資料與研究</b>${bar.querySelector('div').innerHTML}</div></div>`
document.body.append(drawer)
const trigger=bar.querySelector('button')
trigger.querySelector('span').textContent=label
trigger.querySelector('small').textContent=year
const dismiss=(href)=>{
 if(!drawer.open||drawer.classList.contains('departing'))return
 drawer.classList.add('departing')
 const motion=drawer.getAnimations().find(a=>a.animationName==='drawer-out')
 const finish=()=>{drawer.close();drawer.classList.remove('departing');if(href)location.assign(href)}
 if(motion)motion.finished.then(finish,finish)
 else finish()
}
trigger.onclick=()=>{
 trigger.setAttribute('aria-expanded','true')
 drawer.showModal()
}
drawer.onclose=()=>{trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true})}
drawer.oncancel=e=>{e.preventDefault();dismiss()}
drawer.onclick=e=>{
 const link=e.target.closest('a')
 if(link?.hasAttribute('aria-current')){e.preventDefault();dismiss()}
 else if(e.target===drawer||e.target.closest('button'))dismiss()
 else if(link&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();dismiss(link.href)}
}
window.addEventListener('pageshow',()=>{if(drawer.open)drawer.close()})
