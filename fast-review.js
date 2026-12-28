// Previous returns and brokerage facts live in memory. Never store file
// contents, passwords, identifiers or answers in the current ITR snapshot.
function newCompareState(){
 return {answers:new Map(),filter:'all',limit:20,year:0,fields:[],openFiles:false};
}
function resetComparison(){
 const old=intake.comparison;
 const fresh=newCompareState();
 // Preserve corrections to the same source rows. Re-evaluate outcomes and
 // year choices whenever evidence changes, including revised returns.
 const ids=new Set([...intake.evidence.map(x=>x.hash),...d.inbox.files.map(x=>x.hash)]);
 for(const [key,value] of old.answers){
   const m=/^(?:inr|gain|issuer|date|resident):([a-f0-9]{64})(?:-|$)/.exec(key);
   if(m&&ids.has(m[1]))fresh.answers.set(key,value);
 }
 intake.comparison=fresh;
}
async function indexHistory(row,doc,automatic=false){
 row.history=null;
 const report=FastExchange.parse(doc);
 if(row.request?.startsWith('exchange-')&&!report.recognized||row.request?.startsWith('filed')&&report.recognized){
   row.history={issue:'This file does not match the requested report. Verify it before adding it separately.'};return;
 }
 if(report.recognized){
   const {pan,...exchange}=report;
   const identity=pan?await TaxMatch.hash('Taxfold FY25 · '+pan.toUpperCase()):'';
   const issue=!report.records.length?'No readable government rows. Check the report’s calendar year, tables and whether it shows any data.':
     row.request?.startsWith('exchange-')&&report.records.some(x=>x.year!==row.fy)?'The calendar year differs from the request. Check the PDF before adding it separately.':'';
   row.history={exchange,identity,issue};return;
 }
 const itr=FastITR.parse(doc);
 if(itr.returns){
   const {pan,...safe}=itr;
   const identity=pan?await TaxMatch.hash('Taxfold FY25 · '+pan.toUpperCase()):'';
   const year=itr.fy;
   if(automatic&&taxYears.includes(year)){
     row.fy=year;
     row.info=TaxEvidence.inspect(doc,year);
     row.residence=FastClues.inspect(doc,year);
   }
   const issue=!taxYears.includes(year)?'No single supported year. Use a full filed return for AY 2022–23 through 2026–27.':
     row.fy!==year||row.info?.period==='conflict'?'Year conflict. Check the requested year or upload separately on FAST-DS.':'';
   row.history={itr:safe,identity,issue};
   return;
 }
 if(row.request?.startsWith('filed')){
   row.history={issue:'No readable filed return. Check the download and add the full ITR.'};return;
 }
 if(!doc.json){
   const broker=FastBroker.parse(doc);
   if(broker.events.length||broker.provider){
     row.history={broker,issue:broker.events.length?'':'No readable transaction rows. Try a detailed CSV or Excel activity export.'};
   }
 }
}
function compareSources(){
 const sources=[],seen=new Set();
 function use(r,index){
   if(seen.has(r.hash))return;
   if(!r.history&&r.task!=='fast')return;
   seen.add(r.hash);
   const label='File '+(sources.length+1);
   const file=r.file?friendlyName(r.file.name):intake.names.get(r.hash)||'From Documents';
   sources.push({id:r.hash,index,label,file,residence:r.residence,locked:r.locked,governmentLock:exchangeLocks().includes(r),
     ...(r.history||{issue:r.error||'No readable records. Use a complete filed return, a Foreign Assets Information report or a detailed stock-plan statement.'})});
 }
 intake.evidence.forEach(use);
 for(const f of d.inbox.files){
   const row=intake.returnClues.get(f.hash);if(row?.history)use(row,-1);
 }
 return sources;
}
function compareNow(){
 return FastCompare.compare(compareSources(),intake.comparison.answers,d.inbox.files.map(f=>f.identity));
}
function compareKind(row){
 const e=row.ev;
 if(row.track!=='exchange')return FastCompare.names[e.kind];
 return e.kind==='other'&&/Account balance$/i.test(e.ref)?'Account balance':FastCompare.govNames[e.kind];
}
function compareName(ev){
 if(ev.provider==='Government report')return [ev.institution,ev.issuer,ev.country].filter(Boolean).join(' · ')||'Institution unclear';
 return [ev.issuer,ev.symbol&&ev.symbol!==ev.issuer?ev.symbol:''].filter(Boolean).join(' · ')||'Unidentified security';
}
function compareOrigin(ev){
 return [ev.file,ev.provider,ev.ref].filter(Boolean).join(' · ');
}
function compareAmount(ev){
 const pieces=[];
 if(Number.isFinite(ev.quantity))pieces.push(ev.quantity.toLocaleString('en-IN',{maximumFractionDigits:8})+' units');
 if(Number.isFinite(ev.amount)&&ev.currency!=='INR')pieces.push((ev.currency||'Currency unclear')+' '+ev.amount.toLocaleString('en-IN',{maximumFractionDigits:6}));
 if(Number.isFinite(ev.inr))pieces.push('₹'+ev.inr.toLocaleString('en-IN',{maximumFractionDigits:2}));
 if(Number.isFinite(ev.gain))pieces.push('Gain or loss ₹'+ev.gain.toLocaleString('en-IN',{maximumFractionDigits:2}));
 return pieces.join(' · ');
}
const compareStatuses={matched:'Dated match',gap:'Possible gap',listed:'Listed in return',total:'Annual total agrees',review:'Check details',outside:'FA generally not required',waiting:'Return needed',reported:'You found it',omitted:'You marked missing',exempt:'You marked inapplicable'};
const checkLabel=r=>r.track==='exchange'?'Government report · CY '+r.fy:r.track==='fa'?'FA · Jan–Dec '+r.fy:'Income · FY '+yearSpan(r.fy);
const comparisonKey=r=>r.decision||r.state;
function reviewCounts(rows){
 const gaps=rows.filter(r=>['gap','omitted'].includes(comparisonKey(r))).length;
 const pending=rows.filter(r=>['review','waiting','listed','total'].includes(comparisonKey(r))).length;
 return {gaps,pending};
}
function reviewText(report){
 const lines=['ITRSnap · FAST-DS foreign asset review','Local comparison only. Check originals and any revised returns. No filing or eligibility decision.',
   'FA covers calendar years. Income uses April to March. Two checks may refer to one event. Do not add these amounts.',
   'Government figures may be incomplete and overlap statements. Never add them to your transactions.',
   'An annual total or listed issuer does not prove a specific payment was disclosed. Never use proceeds as gains.',''];
 for(const s of report.files)lines.push(s.label+' · '+(s.itr?.fy?'FY '+yearSpan(s.itr.fy)+' return':s.exchange?'Foreign Assets Information':s.broker?.provider||'Reference file'));
 lines.push(...report.warnings);
 for(const q of report.duplicates)lines.push('Possible duplicate · '+compareOrigin(q.ev)+' / '+compareOrigin(q.prior));
 for(const e of report.unplaced)lines.push('Date needed · '+compareOrigin(e)+' · '+compareName(e));
 for(const b of report.years){
   lines.push('',yearLabel(b.fy)+' · '+(b.chosen?b.chosen.label:b.returns.length?'Choose applicable return':'Return not supplied'));
   for(const q of b.questions)lines.push('Check · '+q.title);
   for(const row of b.rows){
     const e=row.ev;
     lines.push([e.date,compareKind(row),compareName(e),compareAmount(e),checkLabel(row),compareStatuses[comparisonKey(row)]].filter(Boolean).join(' | '),
       row.text,[compareOrigin(e),...row.refs].join(' · '));
     if(!row.decision)for(const input of row.inputs)lines.push('Missing detail · '+input.title);
   }
 }
 for(const row of report.outside)lines.push('Outside review period · '+checkLabel(row)+' · '+compareOrigin(row.ev));
 if(report.skipped)lines.push('Skipped transactions · '+report.skipped);
 return lines.join('\n');
}
// The source documents and review decisions are deliberately separate from
// each year's return. Nothing here changes salary, income or disclosure values.
function compareField(q){
 const store=intake.comparison,index=store.fields.push(q)-1;
 const value=store.answers.get(q.key)??'';
 const title=esc(q.title);
 if(q.field==='select'){
   return `<label class="cmpQuestion">${title}<select data-cmp="${index}">
     <option value="">I’m not sure yet</option>${q.options.map(([key,text],i)=>`<option value="${i+1}" ${value===key?'selected':''}>${esc(text)}</option>`).join('')}
   </select></label>`;
 }
 const attr=q.field==='date'?'type="date" max="2099-12-31" min="1900-01-01"':q.field==='text'?'type="text" maxlength="90"':
    `type="number" min="${q.field==='gain'?-1e12:0}" max="1000000000000" step="0.01"`;
 return `<div class="cmpEdit"><label>${title}<input data-cmp-input="${index}" ${attr} value="${esc(value)}" autocomplete="off"></label>
   ${button('Use value','compare:enter:'+index)}</div>`;
}
function compareFileList(report){
 const open=intake.comparison.openFiles||report.blocked||report.files.some(s=>s.issue);
 return `<details id="cmpFiles" class="cmpInfo" ${open?'open':''}><summary>Review sources · ${report.files.length} files</summary>
 ${report.files.map(s=>{
    const type=s.itr?.returns?`${s.itr.fy?yearLabel(s.itr.fy):'Return'} · ${s.itr.entries.length} schedule entries`:
       s.exchange?`Foreign Assets Information · ${s.exchange.records.length} rows`:
       s.governmentLock?'Locked government report':s.broker?`${s.broker.provider||'Stock activity'} · ${s.broker.events.length} transactions`:'Check file';
    return `<div class="lined"><div class="spread"><div><b>${esc(s.label)} · ${esc(type)}</b><small class="filename">${esc(s.file)}</small></div>
       ${s.index>=0?button('Remove','compare:remove:'+s.index,'link danger'):button('Manage in Documents','go:documents','link')}</div>
       ${s.locked&&!s.governmentLock?`<div class="cmpEdit"><label>File password<input type="password" id="evidencePass${s.index}" autocomplete="off"></label>${button('Unlock','compare:unlock:'+s.index)}</div>`:''}</div>`;
 }).join('')}</details>`;
}
function compareUnplaced(report){
 const missing=report.unplaced,duplicate=report.duplicates;
 return `${missing.length?`<div class="box warn"><b>${missing.length} transactions need a date</b><p>Use the statement to place these in the right year.</p>
    ${missing.slice(0,6).map(ev=>`<div class="lined">${esc(compareName(ev)+' · '+FastCompare.names[ev.kind]+' · '+compareOrigin(ev))}${ev.inputs.map(compareField).join('')}</div>`).join('')}</div>`:''}
   ${duplicate.length?`<div class="box warn"><b>${duplicate.length} possible duplicate rows</b>
    <p>Only the first row is counted until you confirm the others.</p>
    ${duplicate.slice(0,6).map(({ev,prior,key})=>`<div class="lined"><strong>${esc([ev.date,compareName(ev),FastCompare.names[ev.kind],compareAmount(ev)].join(' · '))}</strong>
      <p>${esc(compareOrigin(prior))}<br>${esc(compareOrigin(ev))}</p>
      ${compareField({key,field:'select',title:'Did both rows describe the same event?',options:[['duplicate','Yes, count only once'],['distinct','No, these are separate transactions']]})}</div>`).join('')}</div>`:''}`;
}
function compareLine(row,b){
 const e=row.ev,state=comparisonKey(row);
 const cls=['gap','omitted'].includes(state)?'warn':(['matched','reported'].includes(state)?'':'gray');
 const what=compareKind(row)+' · '+compareName(e);
 const ref=[compareOrigin(e),b.chosen?.label,...row.refs].filter(Boolean).join(' · ');
 const verify=row.confirm?{key:row.confirm,field:'select',title:row.track!=='income'?'After checking Schedule FA, what did you find?':'After checking taxable income, what did you find?',options:[
   ['reported','I found this in the return'],['omitted','I confirmed a required entry is missing'],['exempt','I confirmed this did not need reporting']]}:null;
 return `<article class="cmpLine">
   <div><div class="spread"><b>${esc(what)}</b><span class="tag ${cls}">${compareStatuses[state]}</span></div>
    <div class="cmpMeta">${esc([e.date?fmt(e.date):'',checkLabel(row),compareAmount(e)].filter(Boolean).join(' · '))}</div>
    <p>${esc(row.text)}</p>
    <small>${esc(ref)}</small></div>
   ${row.decision?'':row.inputs.map(compareField).join('')}
   ${verify?`<details class="cmpVerify"><summary>${row.decision?'Change your finding':'Record what you found'}</summary>${compareField(verify)}</details>`:''}
  </article>`;
}
function compareYear(report){
 const state=intake.comparison,years=report.years;
 if(!years.length)return '';
 const b=years.find(x=>x.fy===state.year)||years.find(x=>reviewCounts(x.rows).gaps)||years.find(x=>x.rows.length)||years[0];
 state.year=b.fy;
 const {gaps,pending}=reviewCounts(b.rows);
 const filters={all:'All checks',gap:'Possible gaps',review:'Needs review',inputs:'Missing details',exchange:'Government reports',other:'Other results'};
 const rows=b.rows.filter(row=>{
   const key=comparisonKey(row);
   const type=['gap','omitted'].includes(key)?'gap':['review','listed','total','waiting'].includes(key)?'review':'other';
   if(state.filter==='exchange')return row.track==='exchange';
   if(state.filter==='inputs')return row.inputs.length&&!row.decision;
   return state.filter==='all'||type===state.filter;
 }).sort((x,y)=>{
   const rank=r=>['gap','omitted'].includes(comparisonKey(r))?0:r.inputs.length?1:comparisonKey(r)==='review'?2:3;
   return rank(x)-rank(y)||x.ev.date.localeCompare(y.ev.date);
 });
 const noReturn=!b.returns.length&&b.rows.length;
 const fastHelp=`<details class="cmpInfo"><summary>How the years and matches work</summary>
    <p>For AY ${yearSpan(b.fy+1)}, Schedule FA covers foreign assets held at any time in January–December ${b.fy}. Income covers April ${b.fy}–March ${b.fy+1}. A sale in February can appear in two different returns.</p>
    <p>One transaction can have an asset check and an income check. Never add the two. Sale proceeds are different from capital gains. Check vesting benefits against payroll, even if the shares appear in FA.</p>
    <p>The government report contains annual information received from other jurisdictions. It can miss accounts or years. Compare bank and custody accounts with FA A1 and A2. A payment total alone cannot identify its date or the income year.</p>
    <p>FA A3 lists overseas equity. FSI reports foreign income by country and income type. OS covers other sources and CG covers capital gains. An annual total or issuer match alone cannot prove a particular payment was included.</p>
    <p>Use verified rupee values from the applicable tax records. A difference may reflect currency rates, additional accounts or incomplete exports. Check every possible gap before making a disclosure.</p>
    ${external('https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-03/Step%20by%20Step%20Guide%20FA%20FSI.pdf','Department guidance')}
 </details>`;
 const disclosure=b.residence&&Object.hasOwn(fastResidencyNames,b.residence)?' · '+fastResidencyNames[b.residence]:'';
 return `<div id="cmpYears" class="cmpYears" role="group" aria-label="Review year">${years.map(y=>{
   const count=reviewCounts(y.rows);
   return `<button type="button" aria-pressed="${y===b}" data-action="compare:year:${y.fy}"><strong>FY ${yearSpan(y.fy)}</strong><small>${!y.rows.length?'No activity supplied':!y.returns.length?'ITR needed':y.returns.length&&!y.chosen?'Select ITR':count.gaps?count.gaps+' possible gap'+(count.gaps===1?'':'s'):count.pending?count.pending+' to review':'See results'}</small></button>`;
 }).join('')}</div>
 <div class="spread cmpTitle"><div><h3>${yearLabel(b.fy)}</h3>
 <small>${b.chosen?esc(b.chosen.label+disclosure):'Select the complete return'} · ${b.rows.length} checks</small></div>
 ${b.rows.length?`<select id="cmpFilter" aria-label="Filter checks">${Object.entries(filters).map(([k,v])=>`<option value="${k}" ${state.filter===k?'selected':''}>${v}${k==='gap'?' ('+gaps+')':k==='review'?' ('+pending+')':''}</option>`).join('')}</select>`:''}</div>
 ${noReturn?`<div class="box">Add your full AY ${yearSpan(b.fy+1)} return to check these rows. ${button('Get filed return','compare:fetch:'+b.fy,'link')}</div>`:''}
 ${reportYears.includes(b.fy)&&!b.rows.some(r=>r.track==='exchange')?`<p class="small mt">No government rows for calendar ${b.fy}. Add Foreign Assets Information if available. A missing report does not rule out a disclosure.</p>`:''}
 ${b.questions.length?`<div class="cmpAsk">${b.questions.slice(0,8).map(compareField).join('')}</div>`:''}
 ${!b.rows.length?`<p class="box">No dated activity supplied for this year. Add stock-plan history for calendar ${b.fy} and through March ${b.fy+1} for income.</p>`:''}
 ${rows.slice(0,state.limit).map(row=>compareLine(row,b)).join('')}
 ${rows.length>state.limit?button('Show more rows ('+(rows.length-state.limit)+' left)','compare:more','link'):''}
 ${b.rows.length&&!rows.length?'<p class="box">No checks in this filter. Other results may still need review.</p>':''}
 ${fastHelp}`;
}
function compareNext(report){
 if(report.blocked||!report.files.length)return '';
 const missing=report.years.filter(b=>!b.returns.length&&b.rows.length);
 const unreadable=report.files.filter(s=>s.issue&&!s.locked);
 const undecided=report.years.find(b=>b.returns.length>1&&!b.chosen);
 const gaps=report.years.find(b=>b.rows.some(r=>!r.decision&&r.state==='gap'));
 const need=report.years.find(b=>b.questions.length||b.rows.some(r=>r.inputs.length&&!r.decision));
 const note=(text,action='')=>`<div class="box cmpNext"><strong>Next step</strong><span>${esc(text)}</span>${action}</div>`;
 const jump=(b,mode='year')=>button('Open FY '+yearSpan(b.fy),'compare:'+mode+':'+b.fy,'link');
 if(report.files.some(s=>s.locked))return note('Unlock the remaining documents so their contents can be checked.');
 if(unreadable.length)return note('Check '+unreadable.map(x=>x.label).slice(0,4).join(', ')+'. These files could not be compared.');
 if(report.duplicates.length||report.unplaced.length)return note('Check the dates and possible overlaps below before relying on totals.');
 if(undecided)return note('Choose the applicable filed return for AY '+yearSpan(undecided.fy+1)+'.',jump(undecided));
 if(missing.length)return note('Add the complete return for '+missing.map(x=>'AY '+yearSpan(x.fy+1)).join(', ')+'.',jump(missing[0]));
 if(need)return note('Fill the missing details for FY '+yearSpan(need.fy)+' to refine the checks.',jump(need,need.questions.length?'year':'inputs'));
 if(gaps)return note('Compare the highlighted entries with your latest filed return and supporting documents.',jump(gaps,'gap'));
 if(!report.count)return note('Add your overseas account or stock-plan statements. Annual reports alone cannot identify each transaction.');
 if(!report.govCount&&report.years.some(b=>b.fy>=2022))return note('Add any available Foreign Assets Information reports for an independent check.');
 if(report.years.some(b=>reviewCounts(b.rows).pending))return note('Check the unresolved rows against your originals. Annual totals cannot verify a specific payment.');
 return note('Review any confirmed omissions and other years before checking FAST-DS eligibility.');
}
function historyPanel(){
 if(d.sample)return '';
 const state=intake.comparison;
 state.fields=[];
 const report=compareNow(),has=report.files.length>0;
 const gaps=report.years.reduce((n,y)=>n+reviewCounts(y.rows).gaps,0);
 const picker=`<input id="fastFiles" type="file" hidden multiple accept=".pdf,.csv,.tsv,.txt,.json,.xlsx,.zip">
   ${button(intake.busy?'Reading files…':has?'Add more files':'Add returns & statements','compare:pick','primary')}`;
 return `<section class="card cmpCard" id="historyDrop">
  <div class="spread"><div><div class="caps">FAST-DS · Year by year</div><h2>Compare foreign assets and income</h2></div>
  <div class="flex">${picker}${button('Get five years of records','plan:history','link')}</div></div>
  <p class="subhead">Drop complete filed ITRs, Foreign Assets Information reports and Morgan Stanley or Fidelity exports here together. Use one person’s records. ITRSnap sorts the years on this device.</p>
  <details class="cmpInfo"><summary>Which files work best?</summary>
    <p><b>Income Tax Department</b> · Under e-File → Income Tax Returns → View Filed Returns, get the filed JSON where available, or a complete text PDF with readable tables. Prefill and the acknowledgement alone can’t show what you filed.</p>
    <p><b>Foreign Assets Information</b> · AIS → Compliance Portal → Reports → Foreign Assets Information → choose a calendar year from 2022 onwards → Download PDF. Confirm the download if requested. This shows accounts and annual amounts shared under AEOI, including CRS or FATCA, where available.</p>
    <p><b>Morgan Stanley or Fidelity</b> · Export activity, vesting or release details, dividends, sales and holdings. Use CSV or XLSX with labelled columns, or a text PDF with clear tables. Include January through December for assets and April through March for income. Verify ownership and review split, missing or ambiguous entries.</p>
    <p>Automatic review covers FY 2021–22 through 2025–26. Up to 32 reference files, 20 MB each. This review stays in memory and is excluded from the encrypted ITR. Keep your originals.</p>
    ${external('https://www.incometax.gov.in/iec/foportal/help/how-to-know-the-itr-status','Find filed returns')}
  </details>
  ${intake.hint&&has?`<p class="small mt" role="status">${esc(intake.hint)}</p>`:''}
  ${has?`<div class="cmpTop">
   <div class="flex"><b>${report.years.length} ${report.years.length===1?'year':'years'}</b><span>${report.count} dated ${report.count===1?'transaction':'transactions'}</span><span>${report.govCount} government ${report.govCount===1?'row':'rows'}</span>${report.blocked||!gaps?'':`<span class="tag ${gaps?'warn':'gray'}">${gaps} possible ${gaps===1?'gap':'gaps'}</span>`}</div>
   <div class="flex">${state.answers.size?button('Review answers ('+state.answers.size+')','compare:answers','link'):''}${!report.blocked&&(report.count||report.govCount)?button('Save review','compare:save'):''}</div>
  </div>
  ${report.govCount?'<p class="small">Government amounts are checked separately. They can overlap your broker records and are never added to them.</p>':''}
  ${compareNext(report)}
  ${exchangeUnlock()}
  ${compareFileList(report)}
  ${report.warnings.length?`<div class="box warn">${report.warnings.slice(0,6).map(w=>'<p>'+esc(w)+'</p>').join('')}${report.warnings.length>6?`<details><summary>Other file warnings</summary>${report.warnings.slice(6).map(w=>'<p>'+esc(w)+'</p>').join('')}</details>`:''}</div>`:''}
  ${report.blocked?'':`${compareUnplaced(report)}${compareYear(report)}
   ${!report.years.length&&report.unplaced.length===0?'<p class="small mt">No comparable rows yet. Review the sources and add the missing records.</p>':''}
   ${report.outside.length?`<details class="cmpInfo"><summary>${report.outside.length} checks outside supported years</summary>${report.outside.slice(0,12).map(r=>`<p>${esc([checkLabel(r),r.ev.date,compareOrigin(r.ev)].join(' · '))}</p>`).join('')}</details>`:''}`}
   <p class="small muted mt">Check possible gaps before deciding whether to disclose anything. Unreadable records and incomplete years can hide missing entries. Results and answers stay in this window.</p>`:''}
 </section>`;
}
function rerunHistory(){
 if(page!=='fast'||!el('historyDrop'))return;
 const target=el('historyDrop');
 intake.comparison.openFiles=!!el('cmpFiles')?.open;
 target.outerHTML=historyPanel();
}
function setCompareField(q,value){
 if(!q)return;
 const model=intake.comparison;
 if(value===''||value==null)model.answers.delete(q.key);
 else model.answers.set(q.key,value);
 model.filter='all';rerunHistory();
}
function comparePrompt(){
 const store=intake.comparison;
 const items=[...store.answers.keys()];
 const descriptions={resident:'Tax residence',return:'Selected ITR',date:'Event date',name:'Issuer link',verify:'Your finding',issuer:'Issuer',repeat:'Possible duplicate',inr:'Gross INR amount',gain:'Taxable gain / loss'};
 promptBox('Review your answers',`<p>Clear an answer to check that item again. This keeps all your original files.</p><div class="cmpAnswers">
  ${items.map((key,i)=>{
     const value=store.answers.get(key),kind=key.split(':')[0];
     const label=kind==='return'?compareSources().find(x=>x.id===value)?.label:value;
     return `<label class="check"><input type="checkbox" name="a${i}">${esc(descriptions[kind]||'Review')} · ${esc(label)}</label>`;
   }).join('')}</div>`,'Clear selected',form=>{
    items.forEach((k,i)=>{if(form.elements['a'+i].checked)store.answers.delete(k)});
    store.filter='all';rerunHistory();
 });
}
async function compareAction(key,idx){
 if(intake.busy||intake.connecting||page!=='fast'||d.sample)return;
 const state=intake.comparison;
 if(key==='pick'){el('fastFiles').click();return}
 if(['year','inputs','gap'].includes(key)){
   state.year=+idx;state.filter=key==='year'?'all':key;state.limit=20;rerunHistory();
   el('cmpYears')?.scrollIntoView({block:'nearest'});return;
 }
 if(key==='more'){state.limit+=30;rerunHistory();return}
 if(key==='answers'){comparePrompt();return}
 if(key==='enter'){
   const input=el('historyDrop').querySelector('[data-cmp-input="'+Number(idx)+'"]');
   if(!input||!input.reportValidity()||!input.value.trim()){input?.focus();return}
   setCompareField(state.fields[idx],input.type==='number'?input.valueAsNumber:input.value.trim());return;
 }
 if(key==='remove'||key==='unlock'){
   await evidenceAction(key,idx);return;
 }
 if(key==='fetch'){
    if((!intake.portal.active||intake.portal.stage==='choose'||checkPlanStatus())&&taxYears.includes(+idx)){intake.fy=+idx;intake.onlyFY=true}
    el('fastEvidence')?.querySelector('[data-action="plan:history"]')?.click();return;
 }
 if(key==='save'){
   promptBox('Save a private review report?',`<p>This text report is unencrypted. It includes issuers, dates, amounts and your findings across all reviewed years. Keep it in a private folder. It does not file anything.</p>`,'Save text report',()=>{
     const report=compareNow();if(report.blocked)return;
     download(reviewText(report),'ITRSnap-review-'+today()+'.txt','text/plain;charset=utf-8');
   });
 }
}
function setupCompare(){
 document.addEventListener('change',async e=>{
   const input=e.target;
   if(page!=='fast'||d.sample)return;
   if(input.id==='fastFiles')await loadHistory(input.files);
   else if(input.id==='cmpFilter'){intake.comparison.filter=input.value;intake.comparison.limit=20;rerunHistory()}
   else if(input.dataset.cmp!==undefined){
     const q=intake.comparison.fields[input.dataset.cmp];if(q)setCompareField(q,q.options[Number(input.value)-1]?.[0]);
   }
 });
 document.addEventListener('click',e=>{
   const btn=e.target.closest('[data-action]');if(!btn)return;
   const [act,key,i]=btn.dataset.action.split(':');
   if(act==='compare')compareAction(key,i).catch(()=>alertUser('Could not complete this step. Check your source files.'));
 });
 for(const event of ['dragover','dragleave','drop'])document.addEventListener(event,e=>{
   if(page!=='fast'||!el('historyDrop')||modal.open||!e.dataTransfer?.types.includes('Files'))return;
   e.preventDefault();el('historyDrop').classList.toggle('over',event==='dragover');
   if(event==='drop')loadHistory(e.dataTransfer.files);
 });
}
async function loadHistory(list){
 if(intake.busy||d.sample||intake.connecting)return;
 const files=Array.from(list);if(!files.length)return;
 const session=intake.session;
 try{
   intake.hint='';const work=addEvidence(files,true);
   rerunHistory();await work;
   if(session===intake.session&&page==='fast'&&intake.hint)alertUser(intake.hint);
 }catch{if(session===intake.session)alertUser('Some files could not be read. Add them individually.')}
}
