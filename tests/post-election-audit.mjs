import assert from 'node:assert/strict';
import {frozenSnapshots,template,evaluate} from '../site/post-election-audit-core.mjs';
const s={generated_at:'2026-11-17T18:00:00+08:00',fingerprint:'fixture',counties:Array.from({length:22},(_,i)=>({race_id:'r'+i,name:'縣'+i,candidates:[{candidate_id:'a',name:'甲',mean:60},{candidate_id:'b',name:'乙',mean:40}]}))};
assert.equal(frozenSnapshots({snapshots:[s,{...s,generated_at:'2026-11-17T19:01:00+08:00'}]}).length,1);
const t=template(s);t.source_url='https://db.cec.gov.tw/ElecTable';t.source_date='2026-12-04';
for(const c of t.counties){c.valid_votes=100;c.candidates[0].votes=55;c.candidates[1].votes=45}
const r=evaluate(s,t);assert.equal(r.complete,true);assert.equal(r.matchedCount,22);assert.ok(Math.abs(r.mae-5)<1e-9);assert.ok(Math.abs(r.rmse-5)<1e-9);
t.counties[0].candidates[0].votes=54;assert.equal(evaluate(s,t).matchedCount,21);
t.counties[1].candidates[0].name='不符';assert.equal(evaluate(s,t).matchedCount,20);
t.source_url='https://cec.gov.tw.example.org';assert.throws(()=>evaluate(s,t));
console.log('post-election audit fixture tests passed');

import {bindObserved} from '../site/post-election-audit-core.mjs';
import {readFileSync} from 'node:fs';
const observed=JSON.parse(readFileSync(new URL('../data/cec-2026-observed.json',import.meta.url),'utf8'));
assert.equal(observed.counties.length,22);assert.equal(observed.counties.filter(c=>c.verification==='two_table').length,1);
const county=observed.counties.find(c=>c.verification==='two_table');const fixture={...s,counties:[{name:county.name,race_id:'official-example',candidates:county.candidates.map((c,i)=>({name:c.name,candidate_id:'id'+i,mean:100/county.candidates.length}))},...s.counties.slice(1)]};
const bound=bindObserved(fixture,observed);assert.equal(evaluate(fixture,bound).matchedCount,1);assert.equal(evaluate(fixture,bound).complete,false);
const broken=structuredClone(observed);broken.counties.find(c=>c.verification==='two_table').ballots_cast++;assert.throws(()=>bindObserved(fixture,broken));
console.log('official-source reconciliation tests passed');

const mismatch=structuredClone(observed);mismatch.counties[0].candidates[0].reported_pct+=1;assert.throws(()=>bindObserved(fixture,mismatch));

assert.equal(observed.counties.reduce((n,c)=>n+c.electorate,0),19576028);
assert.equal(observed.counties.filter(c=>c.verification!=='candidate_page_only').length,2);
const badElectorate=structuredClone(observed);badElectorate.counties[0].electorate++;assert.throws(()=>bindObserved(fixture,badElectorate));
const badTotal=structuredClone(observed);badTotal.aggregate_checks.municipalities.valid_votes++;assert.throws(()=>bindObserved(fixture,badTotal));
