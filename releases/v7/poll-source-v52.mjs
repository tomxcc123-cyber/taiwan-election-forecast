const METHOD_LABELS={closed_online_panel:'封閉式網路樣本',telephone_cati:'電話訪問',landline_cati:'市話訪問',dual_frame_cati:'市話＋手機雙架構',online_panel:'網路樣本',online_dmp_panel:'DMP網路樣本'};
const VERIFY_LABELS={reviewed_multi_source_methodology_partial_response:'多來源核驗／回應類別部分未公開',reviewed_multi_source_methodology:'多來源方法核驗',reviewed_original_page_facts:'原始頁面核驗',reviewed_pollster_facts:'調查機構事實核驗',automatic_original_report:'原始報告自動校驗',automatic_original_html:'原始頁面自動校驗'};
const REVIEW_LABELS={reviewed_methodology_incomplete_response_mass:'方法已核對／回應類別不完整',publisher_not_pollster:'刊載媒體／不另建 pollster',publisher_reprint_not_new_pollster:'轉載別家調查／不重複計權',access_limited:'來源受限／暫不入模',reviewed_not_integrated:'已核對／暫未整合',pending_original_verification:'待原始資料核驗'};
const esc=value=>String(value??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
const safe=value=>{try{const u=new URL(value);return u.protocol==='https:'?esc(u.href):'#';}catch{return '#';}};
export const methodLabel=value=>METHOD_LABELS[value]||value||'方法未分類';
export const verificationLabel=value=>VERIFY_LABELS[value]||value||'一般資料校驗';
export const reviewLabel=value=>REVIEW_LABELS[value]||value||'待處理';
export const ingestionLabel=record=>String(record?.ingestion||'').startsWith('reviewed_')?`人工核驗後收錄（${verificationLabel(record.verification_status||record.ingestion)}）；不是本輪自動原始報告解析成功。`:'原始報告自動解析並校驗。';
export function sourceState(source){
  if(source.auto_discovery_status==='degraded'&&Number(source.reviewed_reports)>0)return {key:'degraded',label:'發現受限／核驗存檔'};
  if(source.auto_discovery_status==='checked'&&Number(source.reviewed_reports)>0)return {key:'auto',label:'自動發現＋人工核驗'};
  if(source.auto_discovery_status==='checked')return {key:'checked',label:'自動發現'};
  if(source.status==='reviewed_seed_only')return {key:'reviewed',label:'人工核驗種子'};
  if(source.index_ok===false||source.status==='unavailable')return {key:'degraded',label:'來源受限'};
  if(Number(source.validated_reports)>0)return {key:'auto',label:'自動核驗'};
  if(Number(source.reviewed_reports)>0)return {key:'reviewed',label:'已核驗存檔'};
  return {key:'checked',label:'已檢查'};
}
export function coverageStats(feed,model){
  const audit=new Map((model?.poll_audit||[]).map(x=>[x.id,x]));
  const records=feed?.records||[];
  return {
    sourceCount:new Set(records.map(r=>r.pollster_id||r.source)).size,
    registryCount:Number(feed?.pollster_registry?.registered_pollsters||0),
    methodCount:new Set(records.map(r=>r.method_class).filter(Boolean)).size,
    included:records.filter(r=>audit.get(r.id)?.included).length,
    reviewQueue:(feed?.source_review||[]).length+(feed?.discovery_queue||[]).length,
    discoveryQueue:(feed?.discovery_queue||[]).length,
    latest:feed?.latest_fieldwork_date||'無',
    lastPublished:(records.map(r=>r.published_at).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')).sort().at(-1))||'無',
    checkedAt:feed?.checked_at||null,
    failures:(feed?.failures||[]).length,
    sourceStatus:feed?.status||'unknown'
  };
}
function statusChip(key,label){return `<span class="source-chip source-${esc(key)}">${esc(label)}</span>`;}
function acquisitionLabel(source){
  if(source.auto_discovery)return `${Number(source.auto_discovered||0)} 發現 / ${Number(source.validated_reports||0)} 解析 / ${Number(source.reviewed_reports||0)} 核驗`;
  return `${Number(source.validated_reports||0)} 自動 / ${Number(source.reviewed_reports||0)} 核驗`;
}
function recordSourceRow(source,feed,model){
  const records=(feed.records||[]).filter(r=>r.source===source.name),first=records[0],audit=new Map((model?.poll_audit||[]).map(x=>[x.id,x])),included=records.filter(r=>audit.get(r.id)?.included).length,state=sourceState(source);
  return `<tr><td><a href="${safe(source.url)}" target="_blank" rel="noopener">${esc(source.name)}</a><small>${first?.pollster_id?`pollster_id · ${esc(first.pollster_id)}`:source.registry_pollster_id?`pollster_id · ${esc(source.registry_pollster_id)}`:'來源層級'}</small></td><td>${statusChip(state.key,state.label)}</td><td>${esc(methodLabel(source.method_class||first?.method_class))}</td><td>${esc(acquisitionLabel(source))}</td><td>${included} 題</td><td>${esc(source.note||'通過解析與資料校驗後存檔。')}</td></tr>`;
}
function reviewSourceRow(source){
  const blocked=/incomplete|limited|pending|not_integrated/.test(source.status||''),publisher=['publisher_not_pollster','publisher_reprint_not_new_pollster'].includes(source.status);
  return `<tr><td>${source.url?`<a href="${safe(source.url)}" target="_blank" rel="noopener">${esc(source.name)}</a>`:esc(source.name)}<small>${publisher?'verification / publisher':'review queue'}</small></td><td>${statusChip(publisher?'publisher':blocked?'blocked':'review',reviewLabel(source.status))}</td><td>—</td><td>人工核對</td><td>0 題</td><td>${esc(source.note||'')}</td></tr>`;
}
export function discoveryQueueHTML(feed){
  const queue=feed?.discovery_queue||[];
  if(!queue.length)return `<section class="discovery-queue discovery-empty"><div class="source-observatory-head"><div><span class="eyebrow">Discovery Queue</span><h3>待核驗發現</h3><p>目前沒有新的「已發現但未核驗」民調頁面。</p></div>${statusChip('included','佇列為空')}</div></section>`;
  const rows=queue.map(row=>`<tr><td>${statusChip('review','待核驗')}</td><td><a href="${safe(row.url)}" target="_blank" rel="noopener">${esc(row.title||row.source||'未命名頁面')}</a><small>${esc(row.pollster_id?`pollster_id · ${row.pollster_id}`:row.source||'')}</small></td><td>${esc(row.county||'待辨識')}</td><td>${esc(row.reason||'尚未通過完整資料品質校驗。')}</td><td>${esc((row.discovered_at||'').slice(0,10)||'—')}</td></tr>`).join('');
  return `<section class="discovery-queue"><div class="source-observatory-head"><div><span class="eyebrow">Discovery Queue</span><h3>待核驗發現</h3><p>系統已在一方來源找到這些頁面，但它們尚未通過訪期、樣本、方法、完整回應品質與候選人題目校驗，因此<strong>不影響目前預測</strong>。</p></div>${statusChip('review',`${queue.length} 筆待核驗`)}</div><div class="table-wrap source-table"><table><thead><tr><th>狀態</th><th>發現頁面</th><th>縣市</th><th>為何尚未入模</th><th>首次發現</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
export function nonmajorHistoricalHTML(model){
  const h=model?.nonmajor_historical_holdout;
  if(!h||h.schema_version!==1||h.kind!=='historical_t3_rolling_origin_research_no_2026_forecast_promotion'
      ||h.promotion_gate?.promote_to_formal_forecast!==false
      ||h.promotion_gate?.['2026_forecast_t3_parameters_changed']!==false
      ||!Array.isArray(h.folds)||h.folds.length!==2
      ||!h.scores?.['2018']||!h.scores?.['2022'])return '';
  const fmt=v=>Number.isFinite(Number(v))?Number(v).toFixed(2):'—';
  const years=[2018,2022];
  const rows=years.map(y=>{
    const record=h.scores[String(y)]?.nonmajor_present_unique_pair;
    const m=record?.models;
    if(!m||!m.t3_blend_pct||!m.carry_pct||!m.t3_raw_pct)return '';
    const t=m.t3_blend_pct,c=m.carry_pct;
    return `<tr><td>${y}<small>${y===2018?'開發／模型規格選擇期':'時間順序測試；非全案盲測'}</small></td><td>${Number(t.n)}</td><td>${fmt(t.mae_pp)}pp</td><td>${fmt(c.mae_pp)}pp</td><td>${fmt(t.bias_pp)}pp</td><td>${Number(t.over_5pp)} / ${Number(t.under_5pp)}</td></tr>`;
  }).filter(Boolean);
  if(rows.length!==2)return '';
  const large=(h.largest_2022_overestimates||[]).filter(x=>Number.isFinite(x.t3_blend_pct)&&Number.isFinite(x.actual_pct)&&x.nonmajor_candidate_count>0&&x.t3_blend_pct>x.actual_pct).slice(0,5);
  const worst=large.map(x=>`<tr><td>${esc(x.county)}</td><td>${fmt(x.t3_blend_pct)}%</td><td>${fmt(x.actual_pct)}%</td><td>${fmt(x.t3_blend_pct-x.actual_pct)}pp</td></tr>`).join('');
  const boot=h.bootstrap?.cluster_combined;
  const ci=boot&&Number.isFinite(boot.ci95_low_pp)&&Number.isFinite(boot.ci95_high_pp)
    ? `歷史縣市群集bootstrap：T3相對前期延續基線的MAE改善95%區間 ${fmt(boot.ci95_low_pp)}至${fmt(boot.ci95_high_pp)}個百分點；此區間並非勝選機率可信區間。`
    : '跨期bootstrap不足以構建可核驗區間。';
  return `<section class="source-observatory" id="nonmajorHistoricalValidation"><div class="source-observatory-head"><div><span class="eyebrow">T3 Rolling-origin · Research-only</span><h3>第三勢力票池的歷史時間留出檢驗</h3><p>以2014資料訓練測試2018，再以2014及2018資料訓練測試2022；只在<strong>有非藍綠候選人且藍綠各唯一一名</strong>的縣市比較，以避免沒有其他人選的零值稀釋誤差。T3採現行70%模型／30%前期票池；純前期延續為對照。單位為有效票百分點，逐縣市等權。</p></div><span class="source-chip source-policy">研究觀察 · 不調正式預測</span></div><div class="table-wrap source-table"><table><thead><tr><th>測試選舉</th><th>縣市數</th><th>T3 MAE</th><th>前期延續MAE</th><th>T3有號偏差</th><th>高估/低估逾5pp</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="meta">${ci} 2018曾用於規格選擇，2022在本專案先前開發中已被查看，不是全案未碰觸的獨立盲測；新hurdle替代模型只做shadow研究，不影響現行T3得票中心。</p>${worst?`<details><summary>展開2022偏高最多的縣市（僅供誤差定位）</summary><div class="table-wrap source-table"><table><thead><tr><th>縣市</th><th>T3預估</th><th>實際非藍綠票</th><th>高估差距</th></tr></thead><tbody>${worst}</tbody></table></div></details>`:''}<p class="meta">2026參數未改動；勝率尚未校準。完整逐縣市和不同非藍綠票池強度可核對候選人模型JSON的nonmajor_historical_holdout欄位。</p></section>`;
}
export function nonmajorResponseHTML(model){
  const audit=model?.nonmajor_poll_response_audit;
  if(!audit)return '';
  if(audit.schema_version!==1||audit.kind!=='nonmajor_survey_response_comparison_not_ballot_forecast_constraint'
     ||audit.formal_forecast_modified!==false||audit.metrics_not_interchangeable!==true
     ||!Array.isArray(audit.rows)||audit.rows.length!==audit.source_rows)return '';
  if(!audit.rows.length)return '';
  const fmt=v=>Number(v).toFixed(1);
  const rows=audit.rows.map(r=>{
    const valid=r.is_ballot_prediction_constraint===false&&r.reweighted_or_redistributed_undecided===false
      &&Number.isFinite(r.model_nonmajor_mean_ballot_pct)
      &&Number.isFinite(r.poll_nonmajor_support_upper_pct)
      &&Number.isFinite(r.poll_undecided_reported_pct)
      &&Number.isFinite(r.model_nonmajor_p05_ballot_pct)
      &&Number.isFinite(r.model_nonmajor_p95_ballot_pct)
      &&r.poll_nonmajor_support_upper_pct>=0&&r.poll_nonmajor_support_upper_pct<=100
      &&r.model_nonmajor_p05_ballot_pct<=r.model_nonmajor_p95_ballot_pct
      &&r.provenance==='first_party_reported_survey_responses_vs_uncalibrated_election_day_ballot_draws';
    if(!valid)return '';
    return `<tr><td>${esc(r.county)}<small>${esc(r.date)}</small></td><td><a href="${safe(r.source_url)}" target="_blank" rel="noopener">${esc(r.source)}</a><small>${esc(r.pollster_id)}</small></td><td>&lt;${fmt(r.poll_nonmajor_support_upper_pct)}%</td><td>${fmt(r.poll_undecided_reported_pct)}%</td><td>${fmt(r.model_nonmajor_mean_ballot_pct)}%<small>90%模擬範圍 ${fmt(r.model_nonmajor_p05_ballot_pct)}–${fmt(r.model_nonmajor_p95_ballot_pct)}%</small></td></tr>`;
  }).filter(Boolean);
  if(!rows.length)return '';
  return `<section class="source-observatory" id="nonmajorResponseAudit"><div class="source-observatory-head"><div><span class="eyebrow">Nonmajor Evidence · Research Only</span><h3>非藍綠候選人：原始民調回應與模型票池對照</h3><p>只列原始調查<strong>明確交代其他候選人支持上限</strong>的波次。模型數值是選舉日模擬得票，調查數值是訪問當下的回答比例；分母、時間及未表態轉化都不同，<strong>兩者的差距不是預測誤差，更不是模型必須遵守的得票上限</strong>。</p></div></div><div class="table-wrap source-table"><table><thead><tr><th>縣市／訪期結束</th><th>原始調查</th><th>調查其他人選回應</th><th>調查未表態</th><th>模型非藍綠得票池</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="meta">為避免自行將未表態者分票給小黨／無黨籍，本研究僅顯示原始回應比例與模型不確定範圍；正式候選人得票及勝選機率維持既有模型，尚待多期資料與回測確認是否應調整。</p></section>`;
}
export function commissionerSensitivityHTML(model){
  const audit=model?.commissioner_sensitivity;
  if(!audit||audit.kind!=='commissioner_uncertainty_leave_one_group_out_read_only'
    ||audit.read_only!==true||audit.affects_formal_forecast!==false
    ||audit.not_partisan_bias_estimate!==true
    ||!Array.isArray(audit.leave_one_commissioner_out))return '';
  const fmt=v=>Number.isFinite(Number(v))?Number(v).toFixed(2):'—';
  const rows=audit.leave_one_commissioner_out.flatMap(g=>
    (g.counties||[]).map(c=>{
      if(!Array.isArray(c.candidates)||!c.candidates.length)return '';
      const pairs=c.candidates.map(p=>`${esc(p.name)} ${fmt(p.with_all_pct)}% → ${fmt(p.comparison_pct)}%`).join('；');
      return `<tr><td>${esc(g.source_labels?.join('／')||g.commissioner_id)}<small>委託方 · ${esc(g.commissioner_id)}／入模 ${Number(g.report_count||0)} 波</small></td><td>${esc(c.county)}</td><td>${pairs}</td><td>${fmt(c.max_abs_shift_pp)} pp</td></tr>`;
    })
  ).filter(Boolean);
  if(!rows.length)return '';
  return `<section class="source-observatory" id="commissionerSensitivityAudit"><div class="source-observatory-head"><div><span class="eyebrow">Read-only · Leave-one-commissioner-out</span><h3>委託方敏感度檢查</h3><p>逐組假設「不採用同一委託方全部已入模波次」，檢查模型平均得票會移動多少；同時保留原始民調與正式預測不變。這是<strong>模型敏感度，不是民調偏差估計，也不證明某委託方政治傾向</strong>。數值是兩次模擬均值差，不是歷史預測誤差。</p></div><div class="table-wrap source-table"><table><thead><tr><th>調查發布來源／委託方</th><th>縣市</th><th>正式模型均值 → 移除該委託方後</th><th>最大移動</th></tr></thead><tbody>${rows.join('')}</tbody></table></div><p class="meta">同一委託方的完整波次一起移除，其他機構、歷史基礎盤、未表態處理與時間規則維持不變；此分析不調整正式預測機率。</p></section>`;
}

export function observatoryHTML(feed,model){
  const s=coverageStats(feed,model),rows=[...(feed.sources||[]).map(x=>recordSourceRow(x,feed,model)),...(feed.source_review||[]).map(reviewSourceRow)];
  const registryText=s.registryCount?`Pollster Registry 已登錄 ${s.registryCount} 個調查機構／狀態。`:'來源登錄正在建立中。';
  // These are separate clocks: discovery check != latest interview != publication.
  const checkedTime=s.checkedAt?Date.parse(s.checkedAt):NaN;
  const staleHours=Number(feed?.stale_after_hours||18);
  const overdue=Number.isFinite(checkedTime)&&Number.isFinite(staleHours)&&staleHours>0&&Date.now()-checkedTime>staleHours*3600000;
  const checkedLabel=s.checkedAt?String(s.checkedAt).slice(0,16).replace('T',' ')+' UTC':'未記錄';
  const healthLabel=overdue?'來源檢查時間已逾設定門檻':s.sourceStatus==='degraded'?'部分來源擷取失敗':'來源檢查紀錄';
  const healthHTML=`<div class="source-refresh-meta">${statusChip(overdue||s.sourceStatus==='degraded'?'degraded':'checked',healthLabel)}<span><strong>最近檢查</strong> ${esc(checkedLabel)}</span><span><strong>最近發布</strong> ${esc(s.lastPublished)}</span><span><strong>抓取／解析失敗</strong> ${s.failures} 項</span><small>最新訪期僅代表已收錄資料的訪問日期，不能單憑日期判定來源是否漏抓；來源檢查也不代表新資料已入模。</small></div>`;
  const commissionerSD=Number(model?.settings?.commissioned_house_sd);
  const externalCount=(feed?.records||[]).filter(r=>r.commissioning_type==='external_commissioned').length;
  const commissionerHTML=Number.isFinite(commissionerSD)&&commissionerSD>0
    ? `<div class="source-commission-policy"><strong>委託方不確定性：</strong>已標識 ${externalCount} 筆外部委託調查；同一委託方的波次視為可能共享誤差，對數相對支持尺度加上零均值標準差 ${commissionerSD.toFixed(2)}（尚未經歷史跨機構校準的敏感度假設）。<strong>不扣除任何陣營的支持度，也不是單筆調查固定乘以80%權重。</strong> 信民協會、凱達格蘭基金會、震傳媒及鉅聞天下等具名外部委託均採同一規則；原始民調數字不變。</div>`
    : '';
  return `<section class="source-observatory" id="pollSourceObservatory"><div class="source-observatory-head"><div><span class="eyebrow">Poll Ingestion 2.0 · Source Coverage v5.3</span><h2>民調來源觀測站</h2><p>把「自動發現」「資料核驗」「正式入模」拆成三個狀態；刊載媒體不冒充調查機構，資訊不完整時維持 fail-closed。${esc(registryText)}</p></div><span class="source-chip source-policy">發現 ≠ 入模</span></div><div class="source-metrics"><div><small>已識別調查機構</small><strong>${s.sourceCount}</strong></div><div><small>調查方法類型</small><strong>${s.methodCount}</strong></div><div><small>候選人模型納入</small><strong>${s.included}</strong></div><div><small>待核驗／受限來源</small><strong>${s.reviewQueue}</strong></div><div><small>最近訪期結束</small><strong>${esc(s.latest)}</strong></div></div>${healthHTML}${commissionerHTML}<div class="table-wrap source-table"><table><thead><tr><th>來源／pollster</th><th>狀態</th><th>方法類型</th><th>取得方式</th><th>已入模</th><th>限制與說明</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>${nonmajorResponseHTML(model)}${nonmajorHistoricalHTML(model)}${commissionerSensitivityHTML(model)}<p class="meta">同一調查的媒體轉載不建立新的 pollster_id；reviewed seed 只在方法、訪期、樣本與題目口徑足以核驗時收錄，且會被日後同調查的自動原始紀錄取代。</p>${discoveryQueueHTML(feed)}</section>`;
}
function recordTags(record,audit){
  const accepted=audit?.included;
  return `<div class="poll-provenance">${statusChip(accepted?'included':'excluded',accepted?'v5 已納入':'v5 未納入')}${record.pollster_id?statusChip('neutral',`pollster · ${record.pollster_id}`):''}${record.method_class?statusChip('neutral',methodLabel(record.method_class)):''}${record.commissioning_type==='external_commissioned'?statusChip('review','外部委託／加寬誤差'):''}${statusChip('verify',verificationLabel(record.verification_status||record.ingestion))}</div>`;
}
function matchRecord(card,feed,used){
  const title=card.querySelector('h3')?.textContent||'',meta=card.querySelector('.meta')?.textContent||'';
  return (feed.records||[]).find(r=>!used.has(r.id)&&title.includes(r.county)&&title.includes(r.source)&&meta.includes(r.field_start)&&meta.includes(r.date));
}
function enhanceCards(feed,model){
  const audit=new Map((model?.poll_audit||[]).map(x=>[x.id,x])),used=new Set();
  document.querySelectorAll('.poll-row').forEach(card=>{
    const old=card.querySelector('.poll-provenance');if(old)old.remove();
    const r=matchRecord(card,feed,used);if(!r)return;used.add(r.id);
    const meta=card.querySelector('.meta');if(meta)meta.insertAdjacentHTML('afterend',recordTags(r,audit.get(r.id)));
    const details=card.querySelector('details');if(details){
      const paragraphs=details.querySelectorAll(':scope > p');
      if(paragraphs[1])paragraphs[1].textContent=ingestionLabel(r);
      if(!details.dataset.sourceV52){
        details.dataset.sourceV52='1';
        details.insertAdjacentHTML('beforeend',`<dl class="provenance-dl"><dt>調查機構 ID</dt><dd>${esc(r.pollster_id||'未建立')}</dd><dt>方法類型</dt><dd>${esc(methodLabel(r.method_class))}</dd><dt>核驗狀態</dt><dd>${esc(verificationLabel(r.verification_status||r.ingestion))}</dd><dt>發布日期</dt><dd>${esc(r.published_at||'未提供')}</dd></dl>`);
      }
    }
  });
}
let cache=null,lastLoad=0,scheduled=false;
async function load(force=false){
  if(cache&&!force&&Date.now()-lastLoad<60000)return cache;
  const [fr,mr]=await Promise.all([fetch('polls.json',{cache:'no-store'}),fetch('candidate-model.json',{cache:'no-store'})]);
  if(!fr.ok||!mr.ok)throw Error('來源觀測資料讀取失敗');
  cache={feed:await fr.json(),model:await mr.json()};lastLoad=Date.now();return cache;
}
async function apply(force=false){
  if(typeof document==='undefined')return;
  const params=new URL(location.href).searchParams,view=params.get('view')||'overview';
  if(!['polls','methods'].includes(view))return;
  try{
    const {feed,model}=await load(force);
    if(view==='polls'){
      const anchor=document.querySelector('#sourceStatus');if(!anchor)return;
      document.querySelector('#pollSourceObservatory')?.remove();anchor.insertAdjacentHTML('beforebegin',observatoryHTML(feed,model));anchor.hidden=true;enhanceCards(feed,model);
    }else{
      const prose=document.querySelector('.prose');if(!prose||document.querySelector('#sourceGovernanceV52'))return;
      const s=coverageStats(feed,model);prose.insertAdjacentHTML('beforeend',`<section id="sourceGovernanceV52"><h2>民調來源治理 · Poll Ingestion 2.0</h2><p>目前資料庫識別 ${s.sourceCount} 個已出現 pollster、${s.registryCount||'—'} 個 Registry 狀態、${s.methodCount} 類調查方法，候選人 likelihood 實際納入 ${s.included} 題。來源流程分成自動發現、方法／回應品質核驗與候選人模型納入；資料不足時不以剩餘百分比自行推定未表態，也不把「已發現」等同「已入模」。</p><p>目前有 ${s.discoveryQueue} 筆自動發現頁面仍在待核驗佇列。<a href="?view=polls">查看來源觀測站、待核驗發現與每題 provenance</a></p></section>`);
    }
  }catch(error){console.warn('[source-v5.3]',error);}
}
function schedule(force=false){if(scheduled)return;scheduled=true;setTimeout(()=>{scheduled=false;apply(force);},0);}
if(typeof document!=='undefined'){
  const page=document.querySelector('#page');if(page)new MutationObserver(()=>schedule()).observe(page,{childList:true,subtree:false});
  document.addEventListener('click',e=>{if(e.target?.id==='reloadPolls')setTimeout(()=>apply(true),900);});
  window.addEventListener('popstate',()=>schedule());
  schedule();
}
