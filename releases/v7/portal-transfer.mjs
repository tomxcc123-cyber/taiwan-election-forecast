import {applyMatrix} from './scenario-rules.mjs'

const total=values=>values.reduce((a,b)=>a+b,0)
export const emptyFlow=()=>({source:0,green:0,blue:0,other:0,abstain:0,unassigned:0,unresolved:0})
export function combineFlows(flows){
 const net=emptyFlow()
 for(const flow of flows)if(flow)for(const k of Object.keys(net))net[k]+=flow[k]
 return net
}

// Rates are percentages of the pre-withdrawal TPP vote, never of the whole electorate.
export function transferVotes(votes,parties,rates){
 if(!rates)return {votes,flow:null}
 const {green,blue,other,abstain,unresolved=0}=rates
 const parts=[green,blue,other,abstain,unresolved]
 if(parts.some(x=>!Number.isFinite(x)||x<0||x>100)||Math.abs(total(parts)-100)>1e-8)
  throw new RangeError('票流比例須為非負數且合計 100%')
 if(votes.length!==parties.length||votes.some(v=>!Number.isFinite(v)||v<0))throw new RangeError('票數無效')
 const available=[0,0,0,0]
 parties.forEach((p,i)=>{available[p]+=votes[i]})
 const source=available[2]
 if(!source)return {votes,flow:emptyFlow()}
 // Only existing candidates can receive votes. Hold impossible transfers out of
 // the valid vote count and disclose them separately from explicit abstention.
 const destinations=[0,1,3]
 const ids=['green','blue','tpp','other','abstain','unassigned','unresolved']
 const edges=destinations.map((p,i)=>({from:'tpp',to:available[p]>0?ids[p]:'unassigned',rate:parts[i]}))
 edges.push({from:'tpp',to:'abstain',rate:abstain},{from:'tpp',to:'unresolved',rate:unresolved})
 const moved=applyMatrix([], [...available,0,0,0],ids,edges,'transfer')
 const flow={source,green:moved[0]-available[0],blue:moved[1]-available[1],other:moved[3]-available[3],abstain:moved[4],unassigned:moved[5],unresolved:moved[6]}
 const result=votes.map((v,i)=>{
  const p=parties[i]
  if(p===2||!available[p])return 0
  return v+(moved[p]-available[p])*(v/available[p])
 })
 if(Math.abs(total(result)+flow.abstain+flow.unassigned+flow.unresolved-total(votes))>1e-6)throw Error('票流總數不符')
 return {votes:result,flow}
}
