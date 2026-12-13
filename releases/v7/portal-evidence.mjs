export function chamber(score,colors){
 const dots=[]
 for(const [ring,count] of [13,18,23,27,32].entries()){
  for(let k=0;k<count;k++){
   const theta=Math.PI*(k+.5)/count,r=48+ring*17
   dots.push({theta,x:130-Math.cos(theta)*r,y:125-Math.sin(theta)*r})
  }
 }
 const seats=score.flatMap((n,i)=>Array(n).fill(colors[i]))
 return '<svg class="chamber" viewBox="0 0 260 135" role="img" aria-label="113 席分布">'+dots.sort((a,b)=>a.theta-b.theta).map(({x,y},i)=>'<circle cx="'+x+'" cy="'+y+'" r="4.9" fill="'+seats[i]+'"/>').join('')+'<text x="130" y="113" text-anchor="middle">113 席</text></svg>'
}
export async function evidence(leg,load,root){
 const data=await load('v7-research-data/'+(leg?'district-calibration':'presidential-poll')+'-backtest-v7.json')
 const row=(label,v)=>'<div class="metric"><span>'+label+'</span><em style="width:'+v+'%"></em><b>'+v.toFixed(2)+'%</b></div>'
 if(leg){
  const m=data.equal_cycle_metrics
  root.innerHTML='<h2>區域立委歷史回測</h2><p>各屆等權的第一名命中率 · '+data.evaluated_district_cycles+' 筆選區與屆次組合</p>'+row('上屆基線',100*m.previous_cycle_probability.top_hit_fraction)+row('滾動校準',100*m.rolling_temperature.top_hit_fraction)+'<p>滾動校準的命中率低於上屆基線，維持研究狀態。這項回測未涵蓋原住民與政黨票。</p>'
  return
 }
 root.innerHTML='<div class="row"><h2>總統歷史回測</h2><select aria-label="回測年份">'+Object.keys(data.cycles).reverse().map(y=>'<option>'+y+'</option>').join('')+'</select></div><div id="comparison"></div>'
 const year=root.querySelector('select')
 function update(){
  const cycle=data.cycles[year.value],d=cycle.cutoffs.find(c=>c.days_before_election===14&&c.status==='scored')
  const {previous_cycle:a,poll_mean:b,poll_time_weighted:c}=d.scores
  root.querySelector('#comparison').innerHTML='<p>投票前 14 天 · '+d.admitted.length+' 份民調 · 歷史回算，非當年公開預測</p><div class="matrix"><b>候選人</b><b>上屆基線</b><b>民調均值</b><b>時效加權</b><b>實際得票</b>'+Object.entries(cycle.actual_vote_shares_pp).map(([n,v])=>'<span>'+n+'</span>'+[a,b,c].map(m=>'<span>'+m.vote_shares_pp[n].toFixed(2)+'%</span>').join('')+'<b>'+v.toFixed(2)+'%</b>').join('')+'</div><p>平均絕對誤差（百分點）　上屆基線 '+a.mae_pp.toFixed(2)+'　民調均值 '+b.mae_pp.toFixed(2)+'　時效加權 '+c.mae_pp.toFixed(2)+'</p>'
 }
 year.onchange=update;update()
}