export const sum=a=>a.reduce((s,x)=>s+x,0)
export const shares=a=>a.map(x=>100*x/sum(a))
export const rank=a=>a.map((_,i)=>i).sort((i,j)=>a[j]-a[i])
const zeros=()=>[0,0,0,0]
export function project(data,leg,weights,partyWeights=weights){
 const rows=[],totals=zeros(),list=zeros(),native=zeros()
 if(!leg){
  for(const [county,v] of Object.entries(data.counties)){
   const pct=shares(v.map((x,i)=>x*weights[i]))
   pct.forEach((x,i)=>totals[i]+=x*sum(v)/100)
   const [a,b]=rank(pct)
   rows.push({county,name:county,pct,win:a,margin:pct[a]-pct[b]})
  }
  return {rows,score:shares(totals).slice(0,3),totals}
 }
 const ballot=cs=>cs.map(([i,v])=>v*weights[i])
 for(const [county,name,cs] of data.districts){
  const pct=shares(ballot(cs)),[a,b]=rank(pct),win=cs[a][0]
  rows.push({county,name,win,margin:pct[a]-pct[b],pct,cs})
  totals[win]++
 }
 for(const cs of data.indigenous)
  for(const k of rank(ballot(cs)).slice(0,3))native[cs[k][0]]++
 const partyPct=shares(data.lists.map(([,v],i)=>v*(partyWeights[i]??1)))
 const quota=shares(partyPct.map(v=>v>=5?v:0)).map(x=>x*34/100)
 const seats=quota.map(Math.floor)
 for(const k of rank(quota.map((x,i)=>x-seats[i])).slice(0,34-sum(seats)))seats[k]++
 seats.forEach((x,i)=>list[Math.min(3,i)]+=x)
 return {rows,totals,native,list,partyPct,score:totals.map((x,i)=>x+native[i]+list[i])}
}