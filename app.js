let d=emptyCase(), page='guide', dirty=false, timer;
const el=id=>document.getElementById(id);
const modal=el('dialog');
const docs='https://www.incometax.gov.in/iec/foportal/';
const icons={
 documents:'M6 3h8l5 5v13H6zM14 3v6h5M9 14l2 2 5-5',
 guide:'M4 12 12 4l8 8v9h-6v-6h-4v6H4z',
 overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 income:'M3 18V6h18v12zM6 12h.1M18 12h.1M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
 reconcile:'M3 7h17l-4-4M21 17H4l4 4M20 7l-4 4M4 17l4-4',
 foreign:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0M2 12h20M12 2q9 10 0 20-9-10 0-20',
 fast:'M4 5l8-3 8 3v6q0 7-8 11-8-4-8-11zM8 12l3 3 5-6',
 corrections:'M4 5v6h6M4 11a8.5 8.5 0 1 1 2 7M12 8v5l3 2',
 notices:'M3 5h18v14H3zM3 6l9 7 9-7',
 sources:'M3 4q4-2 9 1 5-3 9-1v15q-4-2-9 1-5-3-9-1zM12 5v15',
 open:'M3 17V5h6l2 3h9v3M3 20l3-9h16l-3 9z',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 right:'M5 12h14m-6-6 6 6-6 6', chevron:'M9 6l6 6-6 6',
 plus:'M5 12h14M12 5v14',date:'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16',
 file:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h6',
 upload:'M4 15v5h16v-5M12 16V3M7 8l5-5 5 5'
};
function icon(key){return `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`}
const pages={
 guide:['Guided steps','What would you like to do?','Indian income tax for 1 April 2025 to 31 March 2026.',guidePage],
 documents:['Documents','Your tax documents','Add files for one person. ITRSnap checks for missing figures and differences.',documentsPage],
 overview:['Overview','Tax overview','A working summary of your income, credits and follow-ups.',overview],
 income:['Income & tax','Income & credits','Compare both regimes using your own figures in whole rupees.',incomePage],
 reconcile:['Check my figures','Check my figures','Check like-for-like totals across your records, tax statements and filed return.',reconcilePage],
 foreign:['Foreign assets','Foreign assets & stock awards','Track overseas accounts, RSUs, ESOPs and shares separately from your tax estimate.',foreignPage],
 fast:['FAST-DS 2026','FAST-DS 2026','An optional check for foreign assets or income missing from a past Indian return.',fastPage],
 corrections:['Fix a return','Corrections & revisions','Compare the filed figures and identify what needs correcting.',correctionsPage],
 notices:['Notices','Notices & responses','Record deadlines, collect evidence and prepare a draft for review.',noticesPage],
 sources:['Help & sources','Sources & limits','What this prototype does, where the rules come from and what to verify.',sourcesPage]
};
function action(label,command,symbol,cls=''){return `<button type="button" data-action="${command}" class="${cls}">${icon(symbol)}${esc(label)}</button>`}
function nav(){
  let count={reconcile:needCheck().length,notices:d.notices.filter(n=>!n.done).length};
  const sections={guide:'Start here',foreign:'Overseas',corrections:'After filing',sources:'Help'};
  el('nav').innerHTML=`<div class="brand"><svg viewBox="0 0 36 36" aria-hidden="true"><defs><linearGradient id="itrTeal" x2="35%" y2="100%"><stop stop-color="#0d8169"/><stop offset="1" stop-color="#073637"/></linearGradient></defs><rect width="36" height="36" rx="8" fill="url(#itrTeal)"/><circle cx="18" cy="18" r="13.2" fill="#fffbea" stroke="#acdbc1" stroke-width=".6"/><path d="M18 6.6v2.1M18 27.3v2.1M6.6 18h2.1M27.3 18h2.1" stroke="#07584e" stroke-width="1.1" stroke-linecap="round"/><path d="M15.2 15.55 20.8 20.45 11.27 25.65Z" fill="#075449"/><path d="M15.2 15.55 18 18 11.27 25.65Z" fill="#10937a"/><path d="M15.2 15.55 24.73 10.35 20.8 20.45Z" fill="#d77726"/><path d="M15.2 15.55 24.73 10.35 18 18Z" fill="#ffb431"/><circle cx="18" cy="18" r="1.4" fill="#074d42" stroke="#feffee" stroke-width="1"/></svg><span>ITRSnap</span></div>`+
  '<select id="mobilePage" aria-label="Choose workspace page">'+Object.entries(pages).map(([k,p])=>'<option value="'+k+'" '+(k===page?'selected':'')+'>'+esc(p[0])+'</option>').join('')+'</select>'+
  Object.entries(pages).map(([k,p])=>`${k==='sources'?'<div class="push"></div>':''}${sections[k]?'<div class="caps">'+sections[k]+'</div>':''}<button class="nav" data-action="go:${k}" ${page===k?'aria-current="page"':''}>${icon(k)}${p[0]}${count[k]?'<span class="count">'+count[k]+'</span>':''}</button>`).join('')+
  `<div class="safe"><div class="row highlight">${icon('lock')}<b>Local workspace</b></div><p style="margin-top:7px">No automatic uploads. Save an encrypted file before closing.</p></div>`;
}
el('nav').addEventListener('change',e=>{
  if(e.target.id!=='mobilePage')return;
  const invalid=el('main').querySelector('input:invalid');
  if(invalid){e.target.value=page;invalid.reportValidity();return}
  page=e.target.value;render(true);
});
function toolsBar(){
  el('tools').innerHTML=`<div class="flex"><b class="row">${icon('date')} ${page==='documents'&&evidenceOnly()?(reportBatch()?'FAST-DS 2026':yearLabel(intake.fy)):page==='fast'?'FAST-DS 2026':'AY 2026–27'}</b> <span class="tag ${d.sample?'warn':''}"><i class="dot"></i>${d.sample?'Sample data':'Personal return'}</span><small id="dirty">${dirty?'Unsaved changes':''}</small></div>
  <div class="flex tools">${action('New return','new','plus','bare')} <span style="width:3px"></span>${action('Open','open','open')}${action('Save encrypted','save','lock','primary')}</div>`;
}
function render(scroll=false){
  if(page!=='documents')stopFolder();
  let [,title,subtitle,body]=pages[page];
  if(page==='documents'&&helper()&&!d.sample&&intake.source==='tax'){
   subtitle='Get reports for one person at a time. ITRSnap checks the figures on this device.';
  }
  if(page==='guide'&&d.guide.step!=='0'){
   title=['','Let’s get started','Enter your income','Check tax already paid','Your filing plan'][Number(d.guide.step)];
   subtitle=['','We’ll only ask about the options you choose.','Use whole rupees. Leave unrelated fields blank.','See what has already been paid on your behalf.','Use this checklist to finish on the official portal.'][Number(d.guide.step)];
  }
  clearTimeout(timer);el('toast').textContent='';nav();toolsBar();
  el('main').innerHTML=`<div class="spread heading"><div><h1>${title}</h1><p>${subtitle}</p></div>${['overview','reconcile','income'].includes(page)?action('Import totals','import','upload'):''}</div>`+body()+
    `<footer>${page==='documents'&&evidenceOnly()?'Reference review':page==='fast'?'FAST-DS 2026':'FY 2025–26'} · Prototype for review only. Confirm all figures and dates in the official utility or portal. ${button('Sources & limits','go:sources','link')}</footer>`;
  if(scroll)window.scrollTo(0,0);
  if(page==='reconcile')refreshValues();
  if(page==='guide'&&d.sample)el('main').querySelector('.heading').insertAdjacentHTML('afterend','<div class="box warn">You are viewing a fictional example. Choose <b>New return</b> before entering personal figures.</div>');
}
function scene(){
  let curves='';
  for(let i=0;i<26;i++)curves+=`<path d="M170 ${157+i*5} C260 ${176+i*4} 320 ${15+i*5} 420 ${85+i*4} S565 ${132+i*3} 706 ${20+i*5}"/>`;
  return `<svg class="scene" viewBox="0 0 650 265" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <defs><linearGradient id="fade"><stop offset="0" stop-color="#103e3b"/><stop offset=".37" stop-color="#103e3b"/><stop offset="1" stop-color="#103e3b" stop-opacity=".08"/></linearGradient><linearGradient id="land" x2="0" y2="1"><stop stop-color="#419887"/><stop offset="1" stop-color="#103e3b"/></linearGradient></defs>
    <rect width="650" height="265" fill="#15564f"/>
    <circle cx="524" cy="78" r="46" fill="#dee89d"/><circle cx="524" cy="78" r="58" fill="none" stroke="#e6f7c0" opacity=".28"/>
    <path d="M190 111 Q290 37 372 98 T531 93 Q619 33 674 97V265H190" fill="#38887b"/>
    <path d="M280 151 C372 155 384 56 462 96S553 168 670 83V265H280" fill="url(#land)"/>
    <g fill="none" stroke="#bde5bc" stroke-width="1.15" opacity=".5">${curves}</g>
    <path d="M256 130 Q380 99 485 149T680 162V265H256Z" fill="#103e3b" opacity=".76"/>
    <rect width="650" height="265" fill="url(#fade)"/></svg>`;
}
function task(key,title,sub,tone=''){
  return `<button class="task" data-action="go:${key}"><span class="tile ${tone}">${icon(key)}</span><span><strong>${esc(title)}</strong><small>${esc(sub)}</small></span>${icon('chevron')}</button>`;
}
function overview(){
 const calc=estimate(), current=calc.new, total=sumFields(d.records,incomeKeys), credits=sumFields(d.records,['tds','otherCredits']);
 const mismatches=needCheck(), filed=deltas('filed');
 const todo=d.notices.filter(n=>!n.done).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
 const mix=[['Salary',['salary'],'#156b5a'],['Business & freelance',businessKeys,'#67b59e'],['Shares & funds',['stcg','ltcg','otherGains'],'#e4b963'],['Interest & dividends',['interest','dividends'],'#8995c0']].map(([name,list,color])=>[name,sumFields(d.records,list),color]);
 const route=possibleForm()[0], canBalance=hasCredit()&&!mismatches.length;
 const fastDate=TaxFast.dates(d.fast);
 let fastInfo=!d.fast.form1?(today()>'2026-12-31'?'Published window ended 31 Dec 2026':'Form 1 deadline · 31 Dec 2026'):d.fast.form3?'Check Form 4 · '+fmt(fastDate.form4Due):fastDate.paymentDue?'Check payment by '+fmt(fastDate.paymentDue):'Check your Form 2 order';
 return `<div class="grid"><div class="stack">
  <section class="card hero">${scene()}<div class="caps">${current&&!canBalance?'Tax before credits':current?(current.balance<0?'Estimated refund':current.balance>0?'Estimated balance due':'Estimated balance'):'Tax estimate'}</div>
   <div class="money">${current?money(canBalance?Math.abs(current.balance):current.tax):'—'}</div>
   <small>${current?'New regime · Before fees, interest and foreign tax relief':'Review inputs to calculate'}</small>
   <div class="foot"><div><small>Estimated tax</small><b>${money(current?.tax)}</b></div><div><small>Tax credits</small><b>${money(hasCredit()?credits:null)}</b></div>
   <button class="link" data-action="go:income" aria-label="Compare regimes">Compare ${icon('right')}</button></div>
  </section>
  ${!current?notes(calc.flags):''}
  <section class="card"><div class="spread"><h2>Income mix</h2>${button('Edit income','go:income','link')}</div>
    <div class="amount">${money(total)}</div><small>From your records, before deductions</small>
    ${total>0&&mix.every(([,v])=>v>=0)?`<div class="track">${mix.filter(([,v])=>v).map(([,v,c])=>`<span style="background:${c};flex:${v}"></span>`).join('')}</div>`:''}
    ${mix.map(([name,v,c])=>`<div class="lined spread"><div class="row"><span class="legend" style="background:${c}"></span>${name}</div><b>${money(v)}</b></div>`).join('')}
  </section>
  </div><div class="stack">
  <section class="card"><h2>Next actions</h2>
  ${todo.length?task('notices',todo.length+' open notice'+(todo.length>1?'s':''),todo[0].due?(todo[0].due<today()?'Past due · ':todo[0].due===today()?'Due today · ':'Earliest date · ')+fmt(todo[0].due):'Enter the response deadline','amber'):''}
  ${d.inbox.files.length?task('documents',d.inbox.applied?'Review source documents':'Finish document review',d.inbox.files.length+' files read'):''}
  ${!current?task('income','Check estimate inputs','Enter your profile and supported amounts'):''}
  ${task('fast','Review FAST-DS 2026',fastInfo,'amber')}
  ${task('reconcile',mismatches.length?mismatches.length+' statement difference'+(mismatches.length===1?'':'s'):'Check statements',mismatches.length?mismatches.map(k=>rows[k][0]).join(' · '):'Compare with AIS and Form 26AS','blue')}
  ${task('foreign',d.assets.length?'Check foreign disclosures':'Add overseas holdings',d.assets.length?d.assets.length+' holding'+(d.assets.length===1?'':'s')+' · Verify Schedule FA':'Review RSUs, ESOPs and foreign accounts')}
  ${filed.length?task('corrections','Review filed return',filed.length+' changed figure'+(filed.length>1?'s':'')+' since filing','blue'):''}
  </section>
  <section class="card"><div class="spread"><h2>Filing checklist</h2><span class="tag gray" id="doneCount">${Object.values(d.checks).filter(Boolean).length} / 4</span></div>
    <p class="subhead"><b>${route}.</b> Confirm the form and eligibility in the department’s utility.</p>
    ${check('checks.data','Reconcile records and schedules')}${check('checks.utility','Validate in the official utility')}${check('checks.ack','Save the filing acknowledgement')}${check('checks.verified','Confirm verification status')}
    <div class="mt">${external(docs+'downloads/income-tax-returns','Official filing utility')}</div>
  </section></div></div>`;
}


function calcCard(){
  const q=estimate(), r=q.new;
  return `<section class="card"><div class="spread"><h2>Regime comparison</h2><span class="tag gray">Estimate</span></div>
    ${!r?'':`<div class="scroll"><table><thead><tr><th>In rupees</th><th>Old<br><small>Illustrative</small></th><th>New</th></tr></thead><tbody>
      ${Object.entries({gross:'Total income entered',standard:'Standard deduction',deductions:'Other deductions',taxable:'Taxable income',slabTax:'Slab tax',specialTax:'Equity gains tax',rebate:'Rebate / relief',cess:'Cess',tax:'Tax incl. cess',balance:'Balance*'}).filter(([key])=>key!=='balance'||hasCredit()&&!needCheck().length).map(([k,label])=>`<tr class="${['balance','tax'].includes(k)?'total':''}"><td>${label}</td><td>${money(q.old[k])}</td><td>${money(r[k])}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted mt">${!hasCredit()||needCheck().length?'Confirm your tax credits and resolve differences before estimating a balance.':`* After ${money(sumFields(d.records,['tds','otherCredits']))} of credits. Negative amounts indicate a possible refund.`}</p>
      <div class="box">${r.tax===q.old.tax?'Both estimates are equal.':`The ${r.tax<q.old.tax?'new':'old'} regime is lower by <strong>${money(Math.abs(r.tax-q.old.tax))}</strong>.`} For late filings, the old regime may be unavailable. Check eligibility before choosing.</div>`}
    ${notes(q.flags)}
    <p class="small muted mt">Only your records feed this estimate. Blank amounts count as zero. Excludes interest, fees, foreign tax credits, employer NPS and other exemptions. Business elections, Form 10-IEA and filing dates may limit your options.</p>
    <hr class="rule">${button('Compare against statements','go:reconcile','link')}
  </section>`;
}
function incomePage(){
  const section=(heading,list,detail='')=>`<section class="card"><h2>${heading}</h2>${detail?'<p class="subhead">'+detail+'</p>':''}<div class="fields">${list.map(k=>field('records.'+k,rows[k][0],'number',rows[k][1])).join('')}</div></section>`;
  return `<div class="grid"><div class="stack income">
  <section class="card"><h2>Estimate settings</h2>
    ${select('profile','FY 2025–26 taxpayer profile',{'':'Choose profile',resident:'Resident and ordinarily resident, under 60',other:'Other or unsure'})}
    ${check('businessActive','I carried on business, F&O or freelance activity, even if the result was zero.')}
    ${check('complex','My case includes other income, exemptions or adjustments outside the fields below. Pause the estimate.')}
    <small>Examples include property income, foreign long-term gains, HRA relief, capital losses or loss carry-forwards.</small>
  </section>
  ${section('Employment & other income',keys.slice(0,3))}
  ${section('Shares & mutual funds',keys.slice(3,6),'Enter net positive gains after checking eligibility. Use your broker’s gain report. Sale proceeds alone cannot establish your gain. Foreign shares and debt funds require separate classification.')}
  ${section('Business & profession',businessKeys,'Use net amounts from your books. Review turnover, presumptive eligibility and audit obligations separately. A loss pauses the estimate.')}
  ${section('Deductions & tax paid',keys.slice(9))}
  </div><div id="estimateLive" aria-live="polite">${calcCard()}</div></div>`;
}
function compareInput(s,k){
  return `<td><input data-path="${s}.${k}" type="number" aria-label="${rows[k][0]} · ${s}" min="${businessKeys.includes(k)?-1e12:0}" max="1000000000000" step="1" value="${esc(d[s][k])}" placeholder="—" autocomplete="off"></td>`;
}
function compareSummary(){
  const complete=keys.filter(k=>filled(d.records[k])&&filled(d.reported[k]));
  const diffs=deltas('reported'), missing=keys.filter(k=>filled(d.reported[k])&&!filled(d.records[k]));
  const filed=deltas('filed');
  const note=(k)=>`<div class="lined spread"><strong>${rows[k][0]}</strong><span>${money(d.records[k]-d.reported[k])} vs statement</span></div>`;
  return `<div class="spread"><h2>Reconciliation</h2><span class="tag ${diffs.length?'warn':''}">${complete.length-diffs.length} of ${complete.length} compared pairs match</span></div>
    ${!complete.length?'<p class="muted">Enter a value on both sides to compare. Leave unknowns blank.</p>':''}
    ${diffs.map(note).join('')}
    ${missing.length?notes(['Missing in your records for '+missing.map(k=>rows[k][0]).join(', ')]):''}
    ${diffs.includes('tds')?`<div class="box warn">Check Form 16 or 16A against Form 26AS by deductor. If the deductor reported incorrectly, request a correction from them. ${external(docs+'help/all-topics/e-filing-services/tax-credit-mismatch','Department guidance')}</div>`:''}
    <div class="spread mt"><p>${filed.length} differences against comparable filed figures</p>${button('Review corrections','go:corrections','link')}</div>`;
}
function changeTable(){
 const recorded=keys.filter(k=>filled(d.filed[k])||filled(d.records[k]));
 if(!recorded.length||!keys.some(k=>filled(d.filed[k])))return `<p class="muted">Add previously filed totals to see the changes.</p>${button('Enter filed figures','go:reconcile','link')}`;
 return `<div class="scroll"><table><thead><tr><th>Item</th><th>Filed</th><th>Records</th><th>Change</th></tr></thead><tbody>${recorded.map(k=>`<tr><td>${rows[k][0]}</td><td>${money(d.filed[k])}</td><td>${money(d.records[k])}</td><td>${filled(d.filed[k])&&filled(d.records[k])?money(d.records[k]-d.filed[k]):'—'}</td></tr>`).join('')}</tbody></table></div><small>A dash means no figure was entered.</small>`;
}
function reconcilePage(){
 return `<div class="stack"><section class="card" id="compareLive" aria-live="polite">${compareSummary()}</section>
   <section class="card"><div class="spread"><h2>Statement totals</h2>${button('Download example CSV','template','link')}</div>
   <p class="subhead">Use whole rupees. Your records drive estimates. Match income to AIS, tax credits to Form 26AS and prior figures to the submitted ITR. Leave missing amounts blank and enter 0 for a known zero.</p>
   <div class="scroll"><table class="edit"><thead><tr><th>Item</th><th>Your records</th><th>AIS / 26AS</th><th>Filed ITR</th></tr></thead><tbody>
   ${keys.map(k=>`<tr data-key="${k}"><td>${rows[k][0]}<small>${k}</small></td>${sources.map(s=>compareInput(s,k)).join('')}</tr>`).join('')}
   </tbody></table></div><div class="box">Compare gains only to confirmed gains. Keep gross sales, gross business receipts and other incomparable totals out of these columns.</div>
   ${field('memo','Review notes','textarea','Record document references or reasons for differences. Avoid account numbers and PAN.')}
  </section></div>`;
}
function sourcesPage(){
  const sourcesList=[
    ['Official ITR utility, schemas & validation rules','downloads/income-tax-returns'],['How to download AIS','ais-faq'],['Portal API requirements','api-specifications'],['How to submit and verify','help/offline-utility'],['Rates, deductions and regimes','help/individual/return-applicable-1'],['Business and professional income','help/individual-business-profession'],['Revisions and the transition between Acts','help/all-topics/e-filing-services/income-tax-returns'],['Rectification','help/perform-rectification-faq'],['Respond to e-Proceedings','help/respond-to-e-proceedings'],['FAST-DS Form 1 FAQ','newdownloads/form1/of%20fast-ds-faq'],['FAST-DS payment and Form 3','newdownloads/form3-um']];
  return `<div class="grid"><div class="stack">
    <section class="card"><h2>What you can rely on</h2><p>ITRSnap is a local working paper for FY 2025–26. The estimate assumes a resident and ordinarily resident individual under 60. Results have been tested with synthetic cases only. Reconcile every figure with source documents and the official utility.</p>
    <div class="box warn">The desktop helper can collect selected downloads after you sign in. ITRSnap cannot pay, file, e-verify, respond to notices or monitor your account. A ticked box is your note, never a government acknowledgement.</div>
    <p>Standard deductions and eligible positive 111A and 112A gains are included. No automatic classification, loss adjustment, surcharge, interest, late fee, additional exemption, audit determination, exchange rate conversion or treaty relief. Gross estimates exclude separate FAST-DS amounts.</p>
    <p>Seek professional review for foreign disclosures, F&O turnover and losses, business audits, disputes and material notices. Rules checked on 28 December 2026. Confirm dates and changes online before acting.</p></section>
    <section class="card"><h2>Control your data</h2><p>All scripts and styles are in this file. Calculations run in this tab. No analytics or app-managed browser storage. Files are parsed locally. External links and the optional desktop portal session use the internet when requested. Enter portal credentials only on the department’s sign-in page.</p>
    <p>Save downloads an encrypted copy. Keep it in a private folder outside cloud sync and use a unique passphrase. Anyone with access to this unlocked window can see your entries. Browser extensions, screen capture, session restore, original documents and printouts remain outside ITRSnap’s protection.</p>
    <div class="flex mt">${button('Load example','demo')}${button('Clear workspace','new')}</div></section></div>
    <section class="card"><h2>Official references</h2>${sourcesList.map(([label,url])=>'<div class="lined">'+external(docs+url,label)+'</div>').join('')}<div class="lined">${external('https://www.incometaxindia.gov.in/documents/d/guest/supplementary-faqs-fast-ds-pdf','FAST-DS worked examples')}</div></section>
  </div>`;
}


function mark(){
  dirty=true;
  el('dirty').textContent='Unsaved changes';
}
function alertUser(text){
  clearTimeout(timer);
  el('toast').textContent=text;
  timer=setTimeout(()=>{el('toast').textContent=''},5500);
}
function refreshValues(){
  const invalid=el('main').querySelector('input:invalid');
  const live={income:['estimateLive',calcCard],reconcile:['compareLive',compareSummary],fast:['fastLive',fastSummary],foreign:['foreignLive',foreignSummary]}[page];
  if(live)el(live[0]).innerHTML=invalid?notes(['Check the highlighted input. Use whole rupees within the supported range and valid calendar dates.'],'bad'):live[1]();
  if(page==='fast'&&el('fastOverlap'))el('fastOverlap').hidden=!showFastOverlap();
  if(page==='reconcile'){
    const diffs=deltas('reported');
    for(const tr of document.querySelectorAll('[data-key]'))tr.classList.toggle('diff',diffs.includes(tr.dataset.key));
    nav();
  }
  if(page==='guide'&&el('creditHint'))el('creditHint').innerHTML=invalid?'':creditHint();
  if(page==='overview')el('doneCount').textContent=Object.values(d.checks).filter(Boolean).length+' / 4';
}
function recheckEdited(state,src,k){
  if(!state.inbox.files.length)return;
  for(const prefix of ['choice_','missing_','filed_','overlap_'])delete state.inbox.answers[prefix+k];
  if(state.inbox.owned.some(o=>o.group===src&&o.key===k))state.inbox.applied=false;
}
el('main').addEventListener('input',e=>{
  const target=e.target,path=target.dataset.path;
  if(!path)return;
  if(target.validity.valid){
    const v=target.type==='number'&&target.value!==''?target.valueAsNumber:target.type==='checkbox'?target.checked:target.value;
    setPath(path,v);
    const [src,k]=path.split('.');
    if(sources.includes(src))recheckEdited(d,src,k);
    if(/^(records|reported|filed|assets|guide)\./.test(path)||['businessActive','profile','complex'].includes(path)){
      d.checks.data=false;d.checks.utility=false;
    }
    if(/^fast\.(asset|income|overlap|explained)$/.test(path)||path.startsWith('items.')){
      d.fast.reviewed=false;
      document.querySelector('[data-path="fast.reviewed"]').checked=false;
    }
  }
  mark();refreshValues();
});
el('main').addEventListener('change',e=>{
  if(page==='fast'&&e.target.tagName==='SELECT')refreshFastChecks(e.target.dataset.path);
  if(['notices','corrections'].includes(page)&&e.target.matches('select,input[type=checkbox]')&&!el('main').querySelector('input:invalid')){
    const path=e.target.dataset.path;render();
    document.querySelector('[data-path="'+path+'"]')?.focus({preventScroll:true});
  }
});
function download(text,name,type='application/octet-stream'){
  const a=document.createElement('a'), u=URL.createObjectURL(new Blob([text],{type}));
  a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),15000);
}
function promptBox(title,content,submit,work){
  modal.innerHTML=`<form autocomplete="off"><h2 id="dialogHeading">${esc(title)}</h2>${content}<div role="alert" id="error"></div>
    <div class="flex end">${button(submit?'Cancel':'Close','cancel')}${submit?'<button type="submit" class="primary">'+esc(submit)+'</button>':''}</div></form>`;
  const form=modal.querySelector('form');
  form.onsubmit=async event=>{
    event.preventDefault();
    if(!submit)return;
    const btn=form.querySelector('[type=submit]');
    if(btn.disabled)return;
    btn.disabled=true;el('error').textContent='';
    try{await work(form);if(form.isConnected)modal.close()}
    catch(error){if(form.isConnected){el('error').textContent=error.message;btn.disabled=false}}
  };
  if(!modal.open)modal.showModal();
}
modal.addEventListener('close',()=>{if(!modal.open)modal.replaceChildren()});
function replaceCase(next,where='overview',changed=false){
  resetIntake();d=next;dirty=changed;page=where;render(true);
}
function save(){
 promptBox('Save an encrypted copy',`${intake.evidence.length?'<p>Reference documents are temporary and excluded from this save. Keep the originals separately.</p>':''}<p>${d.sample?'This file includes the example figures. Use New return for your own data. ':''}Choose a unique passphrase of 12 or more characters. There is no recovery option.</p>
  <label>Passphrase<input required type="password" autocomplete="new-password" minlength="12" maxlength="4096" name="pass"></label>
  <label>Repeat passphrase<input required type="password" autocomplete="new-password" minlength="12" maxlength="4096" name="repeat"></label>
  <small>Keep the download in a private, unsynced folder. Existing copies are separate files.</small>`,'Download copy',async form=>{
    const pwd=form.elements.pass.value;
    if(pwd!==form.elements.repeat.value)throw Error('The passphrases do not match.');
    const text=await TaxVault.seal(restoreCase(d),pwd);
    if(!modal.open||!form.isConnected)return;
    download(text,'ITRSnap-'+(d.sample?'sample-':'')+today()+'.itrsnap');
    dirty=false;toolsBar();alertUser('Download requested. Confirm the file is saved before closing.');
 });
}
function openFile(){
 promptBox('Open an encrypted return',`<p>This will replace all current entries. Save any changes you want to keep first.</p>
 <label>Encrypted return (.itrsnap or .taxfold)<input type="file" accept=".itrsnap,.taxfold" name="upload" required></label>
 <label>Passphrase<input type="password" autocomplete="off" maxlength="4096" name="pass" required></label>`,'Open return',async form=>{
    const file=form.elements.upload.files[0];
    if(file.size>9*1024*1024)throw Error('File is too large.');
    const obj=await TaxVault.open(await file.text(),form.elements.pass.value);
    if(!modal.open||!form.isConnected)return;
    const clean=restoreCase(obj);replaceCase(clean,clean.inbox.files.length&&!clean.inbox.applied?'documents':clean.guide.step!=='0'?'guide':'overview');alertUser('Encrypted return opened locally.');
 });
}
function importFile(){
 promptBox('Import totals',`<p>Choose an ITRSnap CSV or JSON file, or an AY 2026–27 ITR-1 to ITR-4 JSON to compare selected filed figures.</p>
 <p class="small muted">This tool accepts structured totals. Use Documents for PDFs, spreadsheets and portal downloads.</p>
 ${button('Download example CSV','template','link')}
 <details><summary>Supported CSV fields</summary><p>Columns are source, key and amount. Use records, reported or filed as the source. Enter whole rupees without commas. Repeated rows add up within a file.</p><p>${keys.join(', ')}</p></details>
 <label>CSV or JSON file<input required type="file" name="upload" accept=".csv,.json"></label>`,'Preview',async form=>{
  const f=form.elements.upload.files[0];
  if(f.size>8*1024*1024)throw Error('Choose a file smaller than 8 MiB.');
  const incoming=TaxImport.parse(await f.text());
  if(!modal.open||!form.isConnected)return;
  const next=d.sample?emptyCase():structuredClone(d);
  const list=[];
  for(const s of sources){
    for(const [k,v] of Object.entries(incoming[s])){
      list.push(`<tr><td>${rows[k][0]}<small> · ${s}</small></td><td>${money(next[s][k])}</td><td>${money(v)}</td></tr>`);
      if(next[s][k]!==v)recheckEdited(next,s,k);
      next[s][k]=v;
    }
  }
  next.checks.data=false;next.checks.utility=false;
  const clean=restoreCase(next);
  promptBox('Check imported totals',`<div class="box warn">${d.sample?'Applying this file starts a personal return and clears all sample data and edits.':'Only listed amounts will be replaced. Check that these figures belong to the same person and year.'}</div>
  ${notes(incoming.warnings)}<div class="scroll" style="max-height:40vh"><table><thead><tr><th>Item</th><th>Before</th><th>After</th></tr></thead><tbody>${list.join('')}</tbody></table></div>`,'Apply totals',()=>replaceCase(clean,'reconcile',true));
 });
}
function addEntry(type){
 const isNotice=type==='notice',isItem=type==='item',list=isNotice?d.notices:isItem?d.items:d.assets;
 if(list.length>=250)return alertUser('This version can hold up to 250 entries of each type.');
 list.push(isNotice?emptyNotice():isItem?emptyItem():emptyAsset());
 if(isItem)d.fast.reviewed=false;
 else if(!isNotice){d.checks.data=false;d.checks.utility=false}
 mark();render();
 const start=document.querySelector('[data-path="'+(isNotice?'notices':isItem?'items':'assets')+'.'+(list.length-1)+'.'+(isNotice?'kind':'name')+'"]');
 start?.closest(isItem?'section.lined':'.card')?.scrollIntoView({block:'start'});start?.focus({preventScroll:true});
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('button[data-action]');
 if(!btn)return;
 const [act,key,index]=btn.dataset.action.split(':');
 const invalid=el('main').querySelector('input:invalid');
 if(invalid&&page!=='documents'&&act!=='cancel'&&act!=='new'){invalid.reportValidity();return}
 if(intake.busy&&['new','demo','save','open','import'].includes(act)){alertUser('Wait for the selected files to finish.');return}
 switch(act){
   case 'form16': readSalary();break;
   case 'step': moveTo(key);break;
   case 'go': page=key;render(true);break;
   case 'cancel':modal.close();break;
   case 'new':case 'demo':{
    const demo=act==='demo';
    const change=()=>replaceCase(demo?example():emptyCase(),demo?'overview':'guide');
    if(!intake.evidence.length&&demo&&!dirty&&JSON.stringify(d)===JSON.stringify(emptyCase())){change();break}
    if(!intake.evidence.length&&(d.sample||JSON.stringify(d)===JSON.stringify(emptyCase()))&&!dirty&&!demo){change();break}
    promptBox(demo?'Open example data?':'Start a blank return?', '<p>The current workspace and temporary reference documents will be cleared. Save changes and keep original files first.</p>',demo?'Load example':'Start fresh',change);break;
   }
   case 'save':save();break;
   case 'open':openFile();break;
   case 'template':download(TaxImport.template,'ITRSnap-example.csv','text/csv');break;
   case 'import':importFile();break;
   case 'add':addEntry(key);break;
   case 'remove':promptBox('Remove this '+(key==='notice'?'notice':key==='item'?'disclosure item':'holding')+'?','<p>This clears the entry from the current workspace.</p>','Remove',()=>{
     (key==='notice'?d.notices:key==='item'?d.items:d.assets).splice(Number(index),1);
     if(key==='item')d.fast.reviewed=false;
     else if(key!=='notice'){d.checks.data=false;d.checks.utility=false}
     mark();render();
   });break;
   case 'draft':promptBox('Review working draft',`<p>Check the original notice and have any disputed response reviewed. Nothing is sent. Edits in this preview are temporary.</p>
    <label>Draft text<textarea spellcheck="false" id="draftText" style="height:45vh">${esc(noticeDraft(Number(key)))}</textarea></label>
    ${button('Select text for copying','selectDraft','link')}`);break;
   case 'selectDraft':el('draftText').select();break;
 }
});
setupInbox();
window.addEventListener('beforeunload',event=>{if(dirty||intake.evidence.length){event.preventDefault();event.returnValue=''}});
render();
