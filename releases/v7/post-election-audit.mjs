import {frozenSnapshots,template,evaluate,bindObserved} from './post-election-audit-core.mjs';
const $=id=>document.getElementById(id);
let snapshots=[], currentData=null, observed=null, useOfficial=false;
const selected=()=>snapshots[Number($('snapshot').value)];
function metric(label,value){const d=document.createElement('div'),s=document.createElement('strong');s.textContent=value;d.append(label,s);$('metrics').append(d)}
function clear(){for(const id of ['metrics','rows','excluded']) $(id).replaceChildren()}
function show(){clear();const s=selected();if(!s)return;$('fingerprint').textContent=s.model_version+' · '+s.fingerprint;
 if(useOfficial && observed){try{currentData=bindObserved(s,observed)}catch(e){$('status').textContent='官方資料核對失敗：'+e.message;return}}
 if(!currentData){$('status').textContent='請匯入已核對的實際票數；或載入已核對的官方資料。';return}
 try{const r=evaluate(s,currentData);$('status').textContent=(r.complete?'22縣市格式及名冊核對通過':'僅部分資料可比較')+'；'+(useOfficial?'採用已核驗的中選會逐站彙總。':'來源為使用者提供，尚須人工核實。')+'';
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
try {
  const response = await fetch('cec-2026-results-v7.json');
  if (!response.ok) throw Error('逐站彙總資料不可讀');
  observed = await response.json();
  const sources = $('officialSources');
  const count = observed.counties.reduce((sum, county) => sum + county.precinct_count, 0);
  const number = value => value.toLocaleString('zh-TW');
  const addRow = (body, values) => {
    const row = document.createElement('tr');
    for (const value of values) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    body.append(row);
  };
  const webProfiles = observed.counties.filter(county => county.web_profile_source).length;
  $('officialCoverage').textContent = observed.counties.length + ' 縣市 · ' + number(count) + ' 個投開票所已核驗。'
    + (webProfiles ? ' 中選會線上概況已交叉核對 ' + webProfiles + ' 縣市。' : '');
  const n = observed.national_totals;
  $('nationalOverview').textContent = '全臺選舉人數 ' + number(n.electorate) + ' · 投票數 ' + number(n.ballots_cast)
    + ' · 有效票 ' + number(n.valid_votes) + ' · 無效票 ' + number(n.invalid_votes)
    + ' · 投票率 ' + (n.ballots_cast / n.electorate * 100).toFixed(2) + '%';
  for (const county of observed.counties) {
    const verification = ['逐站核對', county.web_profile_source && '中選會線上概況',
      county.profile_source && '獨立概況表'].filter(Boolean).join('＋');
    const turnout = (county.ballots_cast / county.electorate * 100).toFixed(2) + '%';
    const p = document.createElement('p');
    p.append(county.name + ' · ' + verification + ' · ');
    for (const [label, url] of [['計票頁', county.source_url], ['中選會線上概況', county.web_profile_source],
      ['獨立概況表', county.profile_source], ['選舉人數', county.electorate_source]]) {
      if (!url) continue;
      const link = document.createElement('a');
      link.textContent = label + ' ';
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener';
      p.append(link);
    }
    sources.append(p);
    addRow($('profileRows'), [county.name, number(county.electorate), number(county.valid_votes),
      number(county.invalid_votes), number(county.ballots_cast), turnout, verification]);
    for (const candidate of county.candidates) {
      addRow($('observedRows'), [county.name, candidate.name, candidate.recommended_party, number(candidate.votes),
        candidate.reported_pct.toFixed(2) + '%', candidate.name === county.winner.name ? '當選' : '']);
    }
  }
  if (snapshots.length) {
    $('official').disabled = false;
    useOfficial = true;
    show();
  }
} catch (e) {
  observed = null;
  $('officialCoverage').textContent = '逐站資料載入失敗：' + e.message;
}

try{const res=await fetch('cec-2026-roster-audit.json');if(!res.ok)throw Error('名冊審計紀錄不可讀');const r=await res.json(),s=r.summary;$('rosterStatus').textContent='最新封關存檔：'+new Date(r.snapshot.generated_at).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})+'；名冊一致 '+s.matched_counties+'/'+s.counties+' 縣市、'+s.matched_candidates+'/'+s.official_candidates+' 人；歷史快照 ID 一致 '+s.stable_snapshots+'/'+s.eligible_snapshots+'。';for(const c of r.counties){const tr=document.createElement('tr');for(const v of [c.county,c.official_count,c.registration_count,c.archive_count,c.status==='matched'?'一致':'待查']){const td=document.createElement('td');td.textContent=v;tr.append(td)}$('rosterRows').append(tr)}}catch(e){$('rosterStatus').textContent='名冊審計載入失敗：'+e.message}
