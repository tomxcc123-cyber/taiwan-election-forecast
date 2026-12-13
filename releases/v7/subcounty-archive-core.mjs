export const normalize=s=>String(s??'').normalize('NFC').trim().replaceAll('台','臺');
const fields=['valid_votes','invalid_votes','ballots_cast','electorate'];
const integer=v=>Number.isSafeInteger(v)&&v>=0;
export function validateDistricts(data,county,geometries){
 if(data?.schema_version!==1||data.election!=='2026-local'||data.year!==2026||data.office!=='local_executive'||data.level!=='district'||normalize(data.county)!==normalize(county.name)||data.records.length!==29||geometries.length!==29)throw Error('District scope invalid');
 const source=new URL(data.source.url);if(source.protocol!=='https:'||!(source.hostname==='cec.gov.tw'||source.hostname.endsWith('.cec.gov.tw')))throw Error('Official source required');
 const names=new Set(),ids=new Set(),expected=new Map(county.candidates.map(c=>[normalize(c.name),c.votes])),totals=Object.fromEntries(fields.map(k=>[k,0])),votes=new Map([...expected.keys()].map(n=>[n,0]));
 for(const row of data.records){
  const key=normalize(row.district);
  if(!key||names.has(key)||ids.has(row.geometry_id)||!geometries.some(g=>g.properties.id===row.geometry_id&&normalize(g.properties.name)===key))throw Error('District identity mismatch');
  names.add(key);ids.add(row.geometry_id);
  if(!fields.every(k=>integer(row[k]))||!row.electorate||row.valid_votes+row.invalid_votes!==row.ballots_cast||row.ballots_cast>row.electorate||!Number.isFinite(row.reported_turnout)||Math.abs(100*row.ballots_cast/row.electorate-row.reported_turnout)>.00501)throw Error('Ballot conservation or turnout mismatch');
  const candidateNames=new Set(row.candidates.map(c=>normalize(c.name)));
  if(candidateNames.size!==expected.size||row.candidates.length!==expected.size||row.candidates.some(c=>!expected.has(normalize(c.name))||!integer(c.votes))||row.candidates.reduce((s,c)=>s+c.votes,0)!==row.valid_votes)throw Error('Candidate totals invalid');
  for(const c of row.candidates)votes.set(normalize(c.name),votes.get(normalize(c.name))+c.votes);
  for(const k of fields)totals[k]+=row[k];
 }
 if(fields.some(k=>totals[k]!==county[k]||totals[k]!==data.totals[k])||[...expected].some(([n,v])=>votes.get(n)!==v))throw Error('County rollup mismatch');
 return {records:data.records,totals};
}
