import {frozenSnapshots,template,evaluate,bindObserved} from './post-election-audit-core.mjs';
const $=id=>document.getElementById(id);
let snapshots=[], currentData=null, observed=null, useOfficial=false;
const selected=()=>snapshots[Number($('snapshot').value)];
function metric(label,value){const d=document.createElement('div'),s=document.createElement('strong');s.textContent=value;d.append(label,s);$('metrics').append(d)}
function clear(){for(const id of ['metrics','rows','excluded']) $(id).replaceChildren()}
function show(){clear();const s=selected();if(!s)return;$('fingerprint').textContent=s.model_version+' · '+s.fingerprint;
 if(useOfficial && observed){try{currentData=bindObserved(s,observed)}catch(e){$('status').textContent='官方資料核對失敗：'+e.message;return}}
 if(!currentData){$('status').textContent='請匯入已核對的實際票數；或載入已核對的官方資料。';return}
 try{const r=evaluate(s,currentData);$('status').textContent=(r.complete?'22縣市格式及名冊核對通過':'僅部分資料可比較')+'；'+(useOfficial?'官方計票頁資料；雙表核對與單頁核對分開標示。':'來源為使用者提供，尚須人工核實。')+'';
 metric('可比縣市',r.matchedCount+'/'+r.totalCount);metric('候選人筆數',String(r.rows.length));
 const fmt=v=>v===null?'—':v.toFixed(2)+' pp';metric('MAE',fmt(r.mae));metric('RMSE',fmt(r.rmse));metric('縣市等權 MAE',fmt(r.countyMacroMae));
 for(const x of r.rows){const tr=document.createElement('tr');for(const v of [x.county,x.name,x.archived.toFixed(2)+'%',x.actual.toFixed(2)+'%',x.error.toFixed(2)]){const td=document.createElement('td');td.textContent=v;tr.append(td)}$('rows').append(tr)}
 for(const e of r.excluded){const li=document.createElement('li');li.textContent=e.county+'：'+e.reason;$('excluded').append(li)}
 }catch(e){$('status').textContent='無法核驗：'+e.message}}
$('snapshot').addEventListener('change',show);
$('template').addEventListener('click',()=>{const s=selected();if(!s)return;const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(template(s),null,2)],{type:'application/json'}));a.href=url;a.download='cec-2026-local-audit-template.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
$('upload').addEventListener('change',async()=>{try{const file=$('upload').files[0];if(!file)return;if(file.size>10*1024*1024)throw Error('檔案超過10 MB');useOfficial=false;currentData=JSON.parse(await file.text());show()}catch(e){currentData=null;clear();$('status').textContent='匯入失敗：'+e.message}});
try{const response=await fetch('forecast-history.json');if(!response.ok)throw Error('存檔不可讀');snapshots=frozenSnapshots(await response.json());if(!snapshots.length)throw Error('未找到完整封關前快照');for(const [i,s] of snapshots.entries()){const option=document.createElement('option');option.value=String(i);option.textContent=new Date(s.generated_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+' · '+s.model_version;$('snapshot').append(option)}for(const id of ['snapshot','upload','template'])$(id).disabled=false;show()}catch(e){$('status').textContent='載入失敗：'+e.message}

$('official').addEventListener('click',()=>{useOfficial=true;show()});
try{const response=await fetch('cec-2026-observed.json');if(!response.ok)throw Error('未發布官方資料');observed=await response.json();$('officialCoverage').textContent='官方計票頁：'+observed.counties.length+'/22 縣市；雙表核對：'+observed.counties.filter(c=>c.verification==='two_table').length+'/22。';for(const c of observed.counties){const p=document.createElement('p');p.append(c.name+' · '+(c.verification==='two_table'?'雙表核對 · 投票率 '+(100*c.ballots_cast/c.electorate).toFixed(2)+'%':'計票頁核對 · 概況待核')+' · ');for(const [label,key] of [['計票頁','source_url'],['表1','candidate_source'],['表8','profile_source']].filter(([_,key])=>c[key])){const a=document.createElement('a');a.textContent=label+' ';a.href=c[key];a.target='_blank';a.rel='noopener';p.append(a)}$('officialSources').append(p)}for(const c of observed.counties){for(const x of c.candidates){const tr=document.createElement('tr');for(const v of [c.name,x.name,x.votes.toLocaleString('zh-TW'),x.reported_pct.toFixed(2)+'%',c.verification==='two_table'?'雙表':'計票頁']){const td=document.createElement('td');td.textContent=v;tr.append(td)}$('observedRows').append(tr)}}if(snapshots.length){$('official').disabled=false;useOfficial=true;show()}}catch(e){$('officialCoverage').textContent='官方資料載入失敗：'+e.message}
