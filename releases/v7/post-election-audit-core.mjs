// Historical evaluation only. Never retrain or rewrite the archived snapshot.
export const CUTOFF = Date.parse('2026-11-17T19:00:00+08:00');
export function frozenSnapshots(archive) {
  return (archive.snapshots || []).filter(s => {
    const t=Date.parse(s.generated_at);
    return Number.isFinite(t) && t<=CUTOFF && s.fingerprint &&
      Array.isArray(s.counties) && s.counties.length===22 &&
      new Set(s.counties.map(c=>c.race_id)).size===22;
  }).sort((a,b)=>Date.parse(b.generated_at)-Date.parse(a.generated_at));
}
const validInt = n => Number.isSafeInteger(n) && n>=0;
const norm = s => String(s??'').trim().replace(/台/g,'臺');
export function template(snapshot) {
  return {schema_version:1,election:'2026-local',source_url:'',source_date:'',
    counties:snapshot.counties.map(c=>({race_id:c.race_id,name:c.name,valid_votes:null,
      candidates:c.candidates.map(x=>({candidate_id:x.candidate_id,name:x.name,votes:null}))}))};
}
export function evaluate(snapshot,data) {
  if(data.schema_version!==1 || data.election!=='2026-local' || !Array.isArray(data.counties))
    throw Error('資料格式或選舉識別錯誤');
  let source;
  try {source=new URL(data.source_url)} catch {throw Error('請提供原始中選會資料連結')}
  if(source.protocol!=='https:' || !(source.hostname==='cec.gov.tw'||source.hostname.endsWith('.cec.gov.tw')))
    throw Error('來源連結須為中選會 HTTPS 網域；仍需人工核實內容');
  if(typeof data.source_date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.source_date)||data.source_date<'2026-11-28'||!Number.isFinite(Date.parse(data.source_date))) throw Error('請填寫選後資料日期');
  const ids=data.counties.map(c=>c.race_id);
  if(new Set(ids).size!==ids.length) throw Error('縣市識別碼重複');
  const byId=new Map(data.counties.map(c=>[c.race_id,c]));
  const rows=[], excluded=[], countyErrors=[];
  for(const race of snapshot.counties){
    const o=byId.get(race.race_id);
    const fail=reason=>excluded.push({county:race.name,reason});
    if(!o){fail('缺少資料');continue}
    if(norm(o.name)!==norm(race.name)){fail('縣市名稱不符');continue}
    if(!validInt(o.valid_votes)||o.valid_votes===0||!Array.isArray(o.candidates)){fail('有效票數未填或格式錯誤');continue}
    const map=new Map(o.candidates.map(c=>[c.candidate_id,c]));
    if(map.size!==o.candidates.length||map.size!==race.candidates.length||
      race.candidates.some(c=>!map.has(c.candidate_id)||norm(map.get(c.candidate_id).name)!==norm(c.name))){
      fail('候選人名冊不一致；禁止強制配對');continue;
    }
    if(o.candidates.some(c=>!validInt(c.votes))||o.candidates.reduce((s,c)=>s+c.votes,0)!==o.valid_votes){
      fail('候選人得票加總與有效票不符');continue;
    }
    if(race.candidates.some(c=>!Number.isFinite(c.mean)||c.mean<0||c.mean>100)){
      fail('存檔得票率格式錯誤');continue;
    }
    const countyRows=race.candidates.map(c=>{
      const actual=map.get(c.candidate_id).votes/o.valid_votes*100;
      return {county:race.name,name:c.name,archived:c.mean,actual,error:c.mean-actual};
    });
    rows.push(...countyRows);
    countyErrors.push(countyRows.reduce((a,b)=>a+Math.abs(b.error),0)/countyRows.length);
  }
  for(const o of data.counties) if(!snapshot.counties.some(c=>c.race_id===o.race_id)) excluded.push({county:o.name||o.race_id,reason:'非存檔選區'});
  const n=rows.length, k=countyErrors.length;
  return {rows,excluded,matchedCount:k,totalCount:snapshot.counties.length,
    mae:n?rows.reduce((s,r)=>s+Math.abs(r.error),0)/n:null,
    rmse:n?Math.sqrt(rows.reduce((s,r)=>s+r.error**2,0)/n):null,
    countyMacroMae:k?countyErrors.reduce((s,r)=>s+r,0)/k:null,
    complete:k===22 && excluded.length===0};
}


 // Match official names only inside their county, never fuzzy-match candidates.
 export function bindObserved(snapshot, observed) {
   if(observed.schema_version!==1 || observed.election!=='2026-local' || !Array.isArray(observed.counties)) throw Error('官方資料格式錯誤');
   if(new Set(observed.counties.map(c=>norm(c.name))).size!==observed.counties.length) throw Error('官方縣市重複');
   const officialUrl = value => {const u=new URL(value);return u.protocol==='https:'&&(u.hostname==='cec.gov.tw'||u.hostname.endsWith('.cec.gov.tw'))};
   const counties=observed.counties.map(o=>{
     if(!officialUrl(o.source_url)) throw Error('官方來源網址錯誤');
     if(!['two_table','candidate_page_and_profile','candidate_page_only','precinct_workbook'].includes(o.verification)) throw Error('未知資料核驗層級');
     if(!validInt(o.valid_votes)||o.valid_votes===0) throw Error('有效票數錯誤');
     if(!validInt(o.electorate)||o.electorate===0||!officialUrl(o.electorate_source)||o.valid_votes>o.electorate) throw Error('官方選舉人數不一致');
     if(o.verification==='precinct_workbook') {
       if(!/^[a-f0-9]{64}$/.test(o.workbook_sha256) || !validInt(o.precinct_count) || !o.precinct_count ||
          ![o.invalid_votes,o.ballots_cast].every(validInt) || o.valid_votes+o.invalid_votes!==o.ballots_cast || o.ballots_cast>o.electorate) throw Error('逐站彙總票數不一致');
     } else if(o.verification!=='candidate_page_only') {
       if(!officialUrl(o.profile_source)||(o.verification==='two_table'&&!officialUrl(o.candidate_source))||![o.invalid_votes,o.ballots_cast,o.electorate].every(validInt)||o.valid_votes+o.invalid_votes!==o.ballots_cast||o.ballots_cast>o.electorate||o.electorate===0) throw Error('官方選舉概況票數不一致');
     } else if(['invalid_votes','ballots_cast'].some(k=>o[k]!=null)) throw Error('單頁資料不可混入未核對概況');
     if(!Array.isArray(o.candidates)||new Set(o.candidates.map(c=>norm(c.name))).size!==o.candidates.length||o.candidates.some(c=>!validInt(c.votes))||o.candidates.reduce((a,c)=>a+c.votes,0)!==o.valid_votes) throw Error('官方候選人票數不一致');
     if(o.candidates.some(c=>!Number.isFinite(c.reported_pct)||Math.abs(c.votes/o.valid_votes*100-c.reported_pct)>.00501)) throw Error('官方得票率與票數不一致');
     const race=snapshot.counties.find(c=>norm(c.name)===norm(o.name));
     return {...o,race_id:race?.race_id??'unmatched:'+o.name,candidates:o.candidates.map(c=>({...c,candidate_id:race?.candidates.filter(x=>norm(x.name)===norm(c.name)).length===1?race.candidates.find(x=>norm(x.name)===norm(c.name)).candidate_id:'unmatched:'+c.name}))};
   });
   const a=observed.aggregate_checks;
   if(!a||!officialUrl(a.national_electorate.source_url)||!officialUrl(a.municipalities.source_url)||counties.length!==22||counties.reduce((s,c)=>s+c.electorate,0)!==a.national_electorate.value||a.national_electorate.value!==19576028) throw Error('全臺選舉人數加總不一致');
   const m=a.municipalities;
   if(m.counties.length!==6||new Set(m.counties).size!==6||counties.filter(c=>m.counties.includes(c.name)).reduce((s,c)=>s+c.valid_votes,0)!==m.valid_votes||m.valid_votes+m.invalid_votes!==m.ballots_cast) throw Error('六都官方有效票總數不一致');
   return {schema_version:1,election:'2026-local',source_date:observed.source_date,source_url:counties[0]?.source_url,counties};
 }
