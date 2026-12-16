export function historicalErrors(archive,observed,roster,polls){
 const norm=s=>String(s??'').normalize('NFC').trim().replaceAll('台','臺');
 const cutoff=Date.parse('2026-11-17T19:00:00+08:00');
 const pin=roster.snapshot;
 const found=archive.snapshots.filter(s=>s.fingerprint===pin.fingerprint);
 if(found.length!==1)throw Error('Pinned historical snapshot missing or duplicate');
 const s=found[0];
 if(s.generated_at!==pin.generated_at||s.model_version!==pin.model_version||!Number.isFinite(Date.parse(s.generated_at))||Date.parse(s.generated_at)>cutoff||s.counties.length!==22||new Set(s.counties.map(c=>c.race_id)).size!==22)throw Error('Invalid frozen snapshot');
 if(observed.counties.length!==22||new Set(observed.counties.map(c=>norm(c.name))).size!==22||roster.counties.length!==22)throw Error('County coverage invalid');
 const pollIds=new Set(s.poll_ids),pollCounts=new Map(),seen=new Set();
 if(pollIds.size!==s.poll_ids.length)throw Error('Duplicate pinned poll ids');
 for(const x of polls.records??[]){if(!pollIds.has(x.id))continue;if(seen.has(x.id))throw Error('Duplicate poll record');seen.add(x.id);const k=norm(x.county);pollCounts.set(k,(pollCounts.get(k)||0)+1)}
 const pollComplete=seen.size===pollIds.size;
 const mean=values=>values.length?values.reduce((x,y)=>x+y,0)/values.length:null;
 const counties=s.counties.map(c=>{
  const name=norm(c.name),actual=observed.counties.find(x=>norm(x.name)===name),mapping=roster.counties.find(x=>norm(x.county)===name);
  if(!actual||!mapping||mapping.status!=='matched'||mapping.race_id!==c.race_id||c.candidates.length!==actual.candidates.length||mapping.members.length!==c.candidates.length||new Set(c.candidates.map(x=>x.candidate_id)).size!==c.candidates.length||new Set(actual.candidates.map(x=>norm(x.name))).size!==actual.candidates.length)throw Error('Roster mismatch: '+name);
  if(!Number.isSafeInteger(actual.valid_votes)||actual.valid_votes<=0||actual.candidates.some(x=>!Number.isSafeInteger(x.votes)||x.votes<0)||actual.candidates.reduce((n,x)=>n+x.votes,0)!==actual.valid_votes)throw Error('Vote totals invalid: '+name);
  const rows=c.candidates.map(x=>{
   const m=mapping.members.find(y=>y.candidate_id===x.candidate_id&&y.status==='matched'&&norm(y.archive_name)===norm(x.name));
   const y=actual.candidates.find(z=>m&&norm(z.name)===norm(m.official_name));
   if(!y||!Number.isFinite(x.mean)||x.mean<0||x.mean>100)throw Error('Candidate mismatch: '+name);
   const share=y.votes/actual.valid_votes*100;
   return {name:y.name,candidate_id:x.candidate_id,archived:x.mean,actual:share,error:x.mean-share};
  });
  if(Math.abs(rows.reduce((n,x)=>n+x.archived,0)-100)>0.1)throw Error('Archived shares do not sum to 100: '+name);
  const actualTop=Math.max(...rows.map(x=>x.actual)),archivedTop=Math.max(...rows.map(x=>x.archived));
  const at=rows.filter(x=>x.actual===actualTop),pt=rows.filter(x=>x.archived===archivedTop);
  return {county:name,race_id:c.race_id,verification:actual.verification,candidate_count:rows.length,mae:mean(rows.map(x=>Math.abs(x.error))),rmse:Math.sqrt(mean(rows.map(x=>x.error**2))),max_abs:Math.max(...rows.map(x=>Math.abs(x.error))),actual_leader_error:at.length===1?at[0].error:null,top_match:at.length===1&&pt.length===1?at[0].candidate_id===pt[0].candidate_id:null,poll_questions:pollComplete?pollCounts.get(name)||0:null,rows};
 });
 const rows=counties.flatMap(c=>c.rows),matches=counties.filter(c=>c.top_match===true).length,comparable=counties.filter(c=>c.top_match!==null).length;
 const groups=[{name:'with_included_poll_questions',rows:counties.filter(c=>c.poll_questions>0)},{name:'without_included_poll_questions',rows:counties.filter(c=>c.poll_questions===0)}].map(g=>({name:g.name,count:g.rows.length,county_mae:mean(g.rows.map(c=>c.mae))}));
 return {schema_version:1,kind:'historical_archive_evaluation_not_new_forecast',snapshot:pin,source_date:observed.source_date,summary:{counties:counties.length,candidates:rows.length,top_matches:matches,top_comparable:comparable,mae:mean(rows.map(x=>Math.abs(x.error))),rmse:Math.sqrt(mean(rows.map(x=>x.error**2))),county_macro_mae:mean(counties.map(c=>c.mae)),poll_ids:pollIds.size,poll_ids_matched:seen.size,independent_profiles:counties.filter(c=>c.verification!=='candidate_page_only').length},groups,counties,limitations:'計票頁與存檔事後比較；完整概況尚未全部核對。民調題數為存檔入模 ID 對照，非獨立調查數或因果效應。單屆結果不證明機率校準。'};
}
