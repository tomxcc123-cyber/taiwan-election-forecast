// Observed results only; no forecast, party inference or lower-level imputation.
export const normalize = value => String(value??'').normalize('NFC').trim().replaceAll('台','臺');
export const LAYERS = Object.freeze({
  result:{label:'最高得票率',unit:'%',max:100,description:'各縣市得票最高者的實際得票率。'},
  margin:{label:'前兩名得票差',unit:' pp',max:40,description:'第一名與第二名實際得票率之差，單位為百分點。超過40點採最深色。'},
  runner:{label:'第二名得票率',unit:'%',max:50,description:'各縣市得票第二名者的實際得票率。'},
  historical_mae:{label:'歷史得票率 MAE',unit:' pp',max:35,description:'固定封關存檔與實際得票的縣市平均絕對誤差。'},
  historical_max:{label:'最大候選人絕對誤差',unit:' pp',max:40,description:'縣市內最大的單一候選人得票率絕對誤差。'},
  historical_signed:{label:'實際最高得票者歷史偏差',unit:' pp',min:-40,max:40,description:'存檔得票率減實際得票率；負值為低估，正值為高估。'},
  turnout:{label:'實際投票率',unit:'%',max:100,description:'投票數除以選舉人數。採用已核驗的投開票所彙總。'}
});
const exactInt=n=>Number.isSafeInteger(n)&&n>=0;
export function observedGeography(observed,features){
  if(observed?.schema_version!==1||observed.election!=='2026-local'||!Array.isArray(observed.counties)||observed.counties.length!==22||features.length!==22)throw Error('縣市資料未達22筆');
  const byName=new Map(observed.counties.map(c=>[normalize(c.name),c]));
  if(byName.size!==22||new Set(features.map(f=>normalize(f.properties?.name))).size!==22||new Set(features.map(f=>String(f.properties?.id))).size!==22)throw Error('行政區識別碼或名稱重複');
  return features.map(f=>{
    const name=normalize(f.properties?.name),c=byName.get(name);
    if(!c||!f.geometry||!['Polygon','MultiPolygon'].includes(f.geometry.type))throw Error('行政區邊界不相符：'+name);
    const source=new URL(c.source_url);
    if(source.protocol!=='https:'||!(source.hostname==='cec.gov.tw'||source.hostname.endsWith('.cec.gov.tw')))throw Error('非官方來源');
    if(!exactInt(c.valid_votes)||!c.valid_votes||!Array.isArray(c.candidates)||c.candidates.length<2||new Set(c.candidates.map(x=>normalize(x.name))).size!==c.candidates.length||c.candidates.some(x=>!normalize(x.name)||!exactInt(x.votes))||c.candidates.reduce((a,x)=>a+x.votes,0)!==c.valid_votes)throw Error('票數或名冊不一致：'+name);
    const ranked=c.candidates.map(x=>({...x,share:x.votes/c.valid_votes*100})).sort((a,b)=>b.votes-a.votes);
    if(ranked.some(x=>!Number.isFinite(x.reported_pct)||Math.abs(x.share-x.reported_pct)>.00501))throw Error('得票率不一致：'+name);
    let turnout=null;
    if(!['two_table','candidate_page_and_profile','candidate_page_only','precinct_workbook'].includes(c.verification))throw Error('未知核驗層級');
    if(c.verification!=='candidate_page_only'){
      if(![c.electorate,c.ballots_cast,c.invalid_votes].every(exactInt)||c.electorate===0||c.valid_votes+c.invalid_votes!==c.ballots_cast||c.ballots_cast>c.electorate)throw Error('概況票數不一致：'+name);
      turnout=100*c.ballots_cast/c.electorate;
    }
    return {...f,properties:{...f.properties,name,result:{county:name,validVotes:c.valid_votes,sourceUrl:c.source_url,verification:c.verification,profileSource:c.profile_source,winner:c.winner,precinctCount:c.precinct_count,electorate:c.electorate,ballotsCast:c.ballots_cast,invalidVotes:c.invalid_votes,ranked,leaders:ranked.filter(x=>x.votes===ranked[0].votes).map(x=>x.name),result:ranked[0].share,runner:ranked[1].share,margin:(ranked[0].votes-ranked[1].votes)/c.valid_votes*100,turnout}}};
  });
}
export function formatValue(value,layer){return value==null?'待核':value.toFixed(2)+LAYERS[layer].unit}
