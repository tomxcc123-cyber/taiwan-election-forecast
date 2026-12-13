import {combineFlows,transferVotes} from './portal-transfer.mjs?v=1213'
export const sum=a=>a.reduce((s,x)=>s+x,0)
export const shares=a=>{
 const total=sum(a)
 if(!(total>0))throw new RangeError('有效票不得為零')
 return a.map(x=>100*x/total)
}
export const rank=a=>a.map((_,i)=>i).sort((i,j)=>a[j]-a[i])
const zeros=()=>[0,0,0,0]

// Normalize the adjusted vote pool once, before any non-voters are removed.
function ballot(raw,parties,weights,rates){
 const adjusted=raw.map((x,i)=>x*(weights[parties[i]]??1))
 const factor=sum(raw)/sum(adjusted)
 const {votes,flow}=transferVotes(adjusted.map(v=>v*factor),parties,rates)
 return {votes,flow,pct:shares(votes)}
}

export function project(data,leg,weights,partyWeights=weights,withdrawals={}){
 const rows=[],totals=zeros(),list=zeros(),native=zeros()
 if(!leg){
  for(const [county,v] of Object.entries(data.counties)){
   const {votes,pct,flow}=ballot(v,[0,1,2],weights,withdrawals.president)
   votes.forEach((x,i)=>totals[i]+=x)
   const [a,b]=rank(pct)
   rows.push({county,name:county,pct,win:a,margin:pct[a]-pct[b],flow,valid:sum(votes)})
  }
  return {rows,score:shares(totals).slice(0,3),totals,valid:sum(totals),flows:{president:combineFlows(rows.map(r=>r.flow))}}
 }
 const race=(cs,rates)=>ballot(cs.map(c=>c[1]),cs.map(c=>c[0]),weights,rates)
 for(const [county,name,cs] of data.districts){
  const {pct,flow}=race(cs,withdrawals.districts?.[name])
  const [a,b]=rank(pct),win=cs[a][0]
  rows.push({county,name,win,margin:pct[a]-pct[b],pct,cs,flow})
  totals[win]++
 }
 const indigenousFlows=[]
 for(const cs of data.indigenous){
  const {votes,flow}=race(cs,withdrawals.indigenous)
  indigenousFlows.push(flow)
  for(const k of rank(votes).slice(0,3))native[cs[k][0]]++
 }
 // The party list is independent of the district candidates. The remaining
 // parties (after the first three in national-base.json) retain their weights.
 const listParties=data.lists.map((_,i)=>Math.min(i,3))
 const {pct:partyPct,flow:listFlow}=ballot(data.lists.map(([,v])=>v),listParties,partyWeights,withdrawals.list)
 const quota=shares(partyPct.map(v=>v>=5?v:0)).map(x=>x*34/100)
 const seats=quota.map(Math.floor)
 for(const k of rank(quota.map((x,i)=>x-seats[i])).slice(0,34-sum(seats)))seats[k]++
 seats.forEach((x,i)=>list[Math.min(3,i)]+=x)
 const flows={districts:combineFlows(rows.map(r=>r.flow)),indigenous:combineFlows(indigenousFlows),list:combineFlows([listFlow])}
 return {rows,totals,native,list,partyPct,score:totals.map((x,i)=>x+native[i]+list[i]),flows}
}