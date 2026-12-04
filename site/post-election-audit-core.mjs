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
