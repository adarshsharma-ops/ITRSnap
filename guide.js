// A personal path through the same case used by the detailed worksheets.
const situations={
 job:['Salary','One or more employers','income',['salary']],
 bank:['Interest','Bank, fixed deposits or savings','file',['interest']],
 div:['Dividends','Company or fund payouts','income',['dividends']],
 saleOfShares:['Share or fund sales','Include sales through a broker','reconcile',['stcg','ltcg','otherGains']],
 awards:['Overseas accounts or shares','Including foreign RSUs or ESOPs','foreign',[]],
 options:['Futures & options','F&O trading profit or loss','overview',['fno']],
 consulting:['Freelance work','Fees from your own clients','file',['freelance']],
 trade:['Business','Other business profits or losses','income',['business']]
};
function blankGuide(){
 return {step:'0',...Object.fromEntries(Object.keys(situations).map(k=>[k,false]))};
}
function pick(k){
 return d.guide[k]||situations[k][3].some(key=>filled(d.records[key]))||k==='awards'&&d.assets.length>0;
}
function unanswered(){
 return Object.keys(situations).filter(k=>d.guide[k]&&situations[k][3].length&&!situations[k][3].some(f=>filled(d.records[f]))).map(k=>situations[k][0]);
}
function hasBusiness(){return activeBusiness()||['options','consulting','trade'].some(pick)}
function hasCredit(){return filled(d.records.tds)}
function needCheck(){
 return keys.filter(k=>filled(d.reported[k])&&d.records[k]!==d.reported[k]);
}
const returnGuide='https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/income-tax-returns';
function dueHelp(){
 return today()<='2026-12-31'?
 `<div class="box warn"><strong>Still need to file for 2025–26?</strong><p>For an eligible late return, the deadline is 31 December 2026 or completion of assessment, whichever comes first. Interest and a late fee may apply. ${external(returnGuide,'Check the dates')}</p></div>`:
 `<div class="box warn">The published late filing window for this year has ended. Check your options with a professional before proceeding. ${external(returnGuide,'Review the rules')}</div>`;
}
function welcome(){
 const connected=helper()&&!d.sample;
 return `<div class="grid welcome">
 <div class="stack">
  <section class="hero card welcomeHero">${scene()}
    <div class="caps">1 April 2025 – 31 March 2026</div>
    <h2>${connected?'Start with the tax portal':'Bring in your tax statements'}</h2>
    <p>${connected?'Choose how to collect your reports. We’ll compare the figures and ask for anything that’s still missing.':'Add your statements for offline review. For automatic collection, use the Mac or Windows app.'}</p>
    <div class="flex"><button data-action="go:documents">${icon(connected?'lock':'upload')} ${d.inbox.files.length?'Review documents':connected?'Get my reports':'Get or upload documents'}</button><button class="alt" data-action="step:1">Enter manually</button></div>
  </section>
  <section class="card"><h2>How it works</h2>
   ${[connected?['Connect to the tax portal','Complete sign-in on the official website.']:['Add your files','Choose a provider or drop your files in together.'],['Resolve differences','Check the sources and answer only what’s missing.'],['Check your tax and file','Review any differences, then submit and verify on the official portal.']].map(([t,p],i)=>`<div class="row lined"><span class="tile"><strong>${i+1}</strong></span><div><strong>${t}</strong><p class="muted">${p}</p></div></div>`).join('')}
  </section>
 </div>
 <div class="stack"><section class="card"><h2>Already filed or need help?</h2>
 ${task('corrections','Fix a mistake','See what changed and how to correct it.','blue')}
 ${task('notices','I received a tax notice','Check the deadline and draft a reply.','amber')}
 ${task('foreign','Check overseas shares or accounts','Review stock awards and foreign income.')}
 ${task('fast','I left out a foreign asset or income',today()<='2026-12-31'?'FAST-DS · Form 1 deadline 31 Dec 2026':'FAST-DS · Check an existing disclosure','amber')}
 </section><section class="card">${dueHelp()}<p class="small muted">Figures stay on your device. You don’t need your PAN, Aadhaar or a portal password to start.</p>
 <div class="spread mt">${button('Explore an example','demo','link')}${button('Import totals','import','link')}</div></section></div>
 </div>`;
}
function stepOne(){
 return `<section class="card">
  <h2>How did you earn money?</h2>
  <p class="subhead">Choose all that apply from April 2025 to March 2026. Include interest even if your bank didn’t deduct tax.</p>
  <div class="choices">${Object.entries(situations).map(([key,[title,detail,symbol]])=>{
    const fixed=key==='awards'?d.assets.length>0:situations[key][3].some(k=>filled(d.records[k]));
    return `<label class="choice"><span class="tile">${icon(symbol)}</span><span><b>${title}</b><small>${detail}</small>${fixed?'<small>Included from existing entries</small>':''}</span><input type="checkbox" data-path="guide.${key}" ${pick(key)?'checked':''} ${fixed?'disabled':''}></label>`;
  }).join('')}</div>
  ${check('complex','I have other income or adjustments, such as rent, housing loans, tax-exempt allowances, employer pension contributions or losses.')}
  <small>Some cases need extra calculations. You can still organise your figures here.</small>
  </section>
  <section class="card"><h2>Which describes you?</h2>
  ${select('profile','For the year ending 31 March 2026',{'':'Choose an option',resident:'Under 60 and ordinarily resident in India for tax purposes',other:'60 or older, different residency, or I’m unsure'})}
  <p class="small muted mt">Tax residency depends on your time in India, including earlier years. If you moved between countries, check your status first. We’ll pause the estimate if you’re unsure. ${external(docs+'help/individual/return-applicable-1','Who can use each form?')}</p></section>`;
}
function facts(){
 const input=(key,label,hint)=>field('records.'+key,label,'number',hint);
 const section=(title,body)=>`<section class="card"><h2>${title}</h2>${body}</section>`;
 let cards='';
 if(pick('job'))cards+=section('What was your gross salary?',`<p class="subhead">Find Form 16 from your employer. In Part B, look for <b>1(d) Total</b> under Gross Salary, before the standard deduction.</p>
 <div class="flex">${action('Paste from Form 16','form16','file')}</div>
 <div class="mt">${input('salary','Gross salary in rupees','Add all employers once. Include taxable stock benefits already in gross salary only once.')}</div>
 <details class="mt"><summary>Why is this higher than my take-home pay?</summary>Gross salary comes before tax and payroll deductions. The estimate subtracts the standard deduction automatically. If you changed jobs, check whether an earlier employer’s pay appears again elsewhere on the certificate.</details>`);
 if(pick('bank')||pick('div'))cards+=section('Interest and payouts',`<div class="stack">${pick('bank')?input('interest','Total taxable interest','Add interest from each bank’s annual interest certificate, including deposits and savings.'):''}
 ${pick('div')?input('dividends','Total dividends','Use the amount before tax was withheld. Count each payout once, including taxable foreign dividends.'):''}</div>`);
 if(pick('saleOfShares'))cards+=section('What did you gain on sales?',`<p class="subhead">Use the capital gains report from your broker or mutual fund. Enter only confirmed gains in the categories shown. A sale of ₹1,10,000 with a cost of ₹1,00,000 gives a gain of ₹10,000 before expenses.</p>
 <div class="stack">${input('stcg','Short-term equity gains','Use the section 111A line for eligible shares and equity funds.')}
 ${input('ltcg','Long-term equity gains','Use the section 112A amount before the ₹1.25 lakh threshold.')}
 ${input('otherGains','Other short-term gains','Only if you have confirmed these are taxed at regular slab rates.')}</div>
 <div class="box">Foreign shares, debt funds and losses may follow different rules. Flag anything uncertain below to pause this estimate.</div>`);
 if(hasBusiness())cards+=section('Work outside a salary',`<p class="subhead">Use your final taxable profit after allowable costs. Gross revenue and trading turnover are different figures. Enter a loss with a minus sign.</p><div class="stack">
 ${businessKeys.filter(k=>pick(({business:'trade',fno:'options',freelance:'consulting'})[k])||d.businessActive).map(k=>input(k,rows[k][0],rows[k][1])).join('')}
 </div><p class="small muted mt">Check audit requirements and any simplified profit rules with a CA. No automatic turnover calculation.</p>`);
 if(pick('awards'))cards+=section('Check overseas holdings',`<p>Match payroll benefits to Form 16. A later share sale and any dividends need separate checks. Foreign holdings can require disclosure even without a sale.</p>
 ${button('Review overseas shares and accounts','go:foreign','link')}<p class="small muted">Return to the guided steps afterwards. The overseas worksheet never adds amounts to income automatically.</p>`);
 return cards+section('Anything outside these amounts?',check('complex','Some income, losses, exemptions or adjustments are missing from this estimate. Pause the calculation.')+'<small>Leave unrelated amounts blank. If you earned zero in a selected category, enter 0 to confirm.</small>');
}
function creditsStep(){
 return `<section class="card"><h2>How much tax was already taken out?</h2>
 <p class="subhead">Tax deducted at source (TDS) is tax an employer or bank sent to the government for you.</p>
 ${field('records.tds','Total Indian TDS, including all employers and banks','number','Check Form 16 Part A and Form 16A. Enter 0 if no tax was deducted.')}
 <div class="mt">${field('reported.tds','TDS shown in Form 26AS','number','Leave blank if you don’t have this statement yet.')}</div>
 <details class="mt"><summary>Where is Form 26AS?</summary>Sign in on the income tax portal. Go to e-File → Income Tax Returns → View Form 26AS. Compare the same financial year and all deductors. ${external(docs+'help/all-topics/e-filing-services/tax-credit-mismatch','If the amounts differ')}</details>
 <div id="creditHint" aria-live="polite">${creditHint()}</div>
 </section>
 <section class="card"><h2>Other payments and deductions</h2>
 ${field('records.otherCredits','Other Indian tax payments, if any','number','Add advance tax, self-assessment tax and tax collected at source. Leave foreign tax out.')}
 <div class="mt">${field('records.oldDeductions','Deductions under the old regime, if any','number','Use your eligible total under Chapter VI-A, such as 80C and 80D. Do not add the standard deduction.')}</div>
 <p class="small muted mt">The old regime comparison depends on this figure. It may be unavailable for a late return.</p></section>`;
}
function creditHint(){
 const a=d.records.tds,b=d.reported.tds;
 return filled(a)&&filled(b)?(a===b?'<div class="box">The two TDS totals match.</div>':notes(['Your TDS totals differ by '+money(Math.abs(a-b))+'. Check each employer or bank before relying on the balance.'])):'';
}

function possibleForm(){
 if(hasBusiness())return ['Review ITR-3','You have business or professional activity. Ask whether you qualify for the simpler ITR-4 and whether an audit applies.'];
 if(d.profile!=='resident'||d.complex)return ['Confirm your form on the portal','You have a situation this estimate doesn’t fully cover.'];
 if(pick('awards'))return ['Review ITR-2','Foreign assets or income can rule out ITR-1. Check Schedule FA for overseas holdings.'];
 if(d.records.stcg||d.records.otherGains||d.records.ltcg>125000||sumFields(d.records,incomeKeys)>5000000)return ['Review ITR-2','Your gain type or income may put you outside the simpler form.'];
 return ['Check whether ITR-1 fits','This is often the starting point for salary and interest. Directorships, unlisted shares, deferred ESOP tax and losses can change the form.'];
}
function outcome(){
 const result=estimate(),r=result.new,changed=needCheck();
 const [form,why]=possibleForm(), balanceKnown=hasCredit()&&!changed.length;
 return `<section class="card">
 <div class="spread"><h2>What your numbers show</h2><span class="tag gray">New regime</span></div>
 ${d.inbox.files.length?`<div class="box">${d.inbox.applied?d.inbox.files.length+' statements reviewed. Check for anything outside these files.':'Your documents still need review.'}<div class="spread">${button('Review documents','go:documents','link')}${button('Add other income','step:1','link')}</div></div>`:''}
 ${r?`<div class="amount">${money(balanceKnown?Math.abs(r.balance):r.tax)}</div><p>${balanceKnown?(r.balance<0?'Possible refund':r.balance?'Estimated amount left to pay':'Estimated balance'):'Estimated tax before credits'}</p>
 <p class="small muted mt">Before late fees, interest or foreign tax relief. ${!hasCredit()?'Enter TDS, even if it was zero, to see the balance.':''}</p>
 <details class="mt"><summary>How was this worked out?</summary>
 <p>From ${money(r.gross)} of income, we subtracted ${money(r.standard)} as the salary deduction. Rounded taxable income is ${money(r.taxable)}.</p>
 <p>Income tax of ${money(r.slabTax+r.specialTax)} less ${money(r.rebate)} in rebate or relief, plus ${money(r.cess)} for health and education, gives ${money(r.tax)} before credits.</p>
 <p>${balanceKnown?'We deducted '+money(sumFields(d.records,['tds','otherCredits']))+' of tax already paid and rounded the balance to the nearest ₹10.':'Review tax already paid before relying on any refund or balance.'}</p></details>`:''}
 ${notes(result.flags)}
 ${changed.length?notes(['Check '+changed.map(k=>rows[k][0]).join(', ')+'. Your records and the statement differ, or a value is missing.']):''}
 ${!filled(d.reported.tds)?'<div class="box">You haven’t compared your tax credit with Form 26AS yet.</div>':''}
 <div class="spread mt">${button('Check my figures','go:reconcile','link')}${button('See both regimes','go:income','link')}</div>
 </section>
 <section class="card"><h2>What to do next</h2>
 <h3>1. ${form}</h3><p class="muted">${why} ${external(docs+'help/individual/return-applicable-1','Check eligibility')}</p>
 ${pick('awards')?task('foreign','Check your overseas holdings','Verify stock benefits, sale gains and any foreign tax.'):''}
 <hr class="rule"><h3>2. Review the official return</h3>
 <p>On the ${external(docs,'income tax portal')}, open e-File → Income Tax Returns → File Income Tax Return. Select <strong>AY 2026–27</strong> for income earned April 2025 to March 2026. Choose ${external(docs+'help/identification-and-generation-of-applicable-itr-individual','Help me decide')} if unsure about the form.</p>
 <p>Check pre-filled amounts against all of your records. Confirm the filing type, tax regime, fees and tax payable. Resolve any differences before submitting.</p>
 <hr class="rule"><h3>3. Verify and keep the receipt</h3><p>After you submit, verify promptly and keep the acknowledgement. The usual verification window is ${external(docs+'itr-v-faqs','30 days')}. ITRSnap cannot submit or verify for you.</p>
 </section>`;
}
function guidePage(){
 const step=Number(d.guide.step);
 if(!step)return welcome();

 const documents=[
  ...(pick('job')?['Form 16 from each employer']:[]),
  ...(pick('bank')?['Annual interest certificates from your banks']:[]),
  ...(pick('div')||pick('saleOfShares')?['Broker or fund tax report and dividend statements']:[]),
  ...(hasBusiness()?['Profit and loss statement for each activity']:[]),
  ...(pick('awards')?['Overseas statements, stock awards and payroll records']:[]),
  'Annual Information Statement (AIS) for reported income','Form 26AS for tax credits'];
 return `<div class="steps">${['Your situation','Your income','Tax already paid','Review'].map((label,i)=>`<div class="${step>i?'past':''} ${step===i+1?'on':''}"><span>${i+1}</span>${label}</div>`).join('')}</div>
 <div class="grid"><div class="stack">${[null,stepOne,facts,creditsStep,outcome][step]()}
 <div class="spread">${button('Back','step:'+(step-1))}${step===4?button('View my summary','go:overview','primary'):button(['','Continue to income','Continue to tax paid','Review my return'][step],'step:'+(step+1),'primary')}</div></div>
 <div class="stack">
 ${step===1?`<section class="card"><h2>Which year is this for?</h2><p>Use income earned between <b>1 April 2025 and 31 March 2026</b>. The filing portal calls this assessment year <b>2026–27</b>.</p><p class="small muted">The new Act applies to income from 1 April 2026. This return still follows the 1961 Act. ${external(returnGuide,'Year guide')}</p>${dueHelp()}</section>`:
 `<section class="card"><h2>Your document checklist</h2>${documents.map(item=>'<div class="row lined">'+icon('file')+'<span>'+item+'</span></div>').join('')}<p class="small muted mt">Keep originals on your device. The portal’s pre-filled return may miss items.</p>${button('Find or collect my statements','go:documents','link')}</section>`}
 ${step===4?dueHelp():''}
 <section class="card"><h3>Need to stop here?</h3><p class="subhead mt">Download an encrypted copy. Next time, choose Open to pick up where you left off.</p>${action('Save my progress','save','lock')}</section>
 <div>${button('Back to the start','step:0','link')}</div>
 </div></div>`;
}
function moveTo(step){
 if(!['0','1','2','3','4'].includes(step))return;
 if(step==='2'&&d.guide.step==='1'){
  if(!Object.keys(situations).some(pick)&&!d.complex){
    document.querySelector('[data-path="guide.job"]').focus();return alertUser('Choose an income source or select other income.');
  }
  if(!d.profile){
   document.querySelector('[data-path="profile"]').focus();return alertUser('Choose your age and residency group. Select unsure if needed.');
  }
 }
 d.guide.step=step;page='guide';render(true);
}
function readSalary(){
 promptBox('Find my salary on Form 16',`<p>Copy the Gross Salary lines from Part B of <b>one</b> certificate, including row 1(d). You can also include the Part A tax summary with its headings.</p>
 <label>Paste only the relevant lines<textarea name="lines" maxlength="160000" spellcheck="false" required placeholder="1. Gross Salary …&#10;(d) Total Rs. …"></textarea></label>
 <small>Leave out names and identification numbers. The pasted text is discarded after preview. It stays on this device.</small>`,'Find amounts',form=>{
   const found=Form16.read(form.elements.lines.value);
   const usable=['salary','tds'].filter(k=>found[k]!==null);
   const amountRows=usable.map(k=>`<label class="check"><input type="checkbox" name="${k}"><span>${k==='salary'?'Gross salary':'Employer TDS'} · <b>${money(found[k])}</b><small>${filled(d.records[k])?'Replaces '+money(d.records[k]):'No amount entered yet'}</small></span></label>`).join('');
   promptBox(usable.length?'Check against the certificate':'Enter the figures manually',`${amountRows}${notes(found.flags,'')}${usable.length?'<p>Tick only figures you checked. This replaces each selected total. If you had multiple employers, enter their combined figures manually.</p>':''}`,usable.length?'Use checked figures':'',f=>{
    const chosen=usable.filter(k=>f.elements[k].checked);
    if(!chosen.length)throw Error('Check at least one amount to use it.');
    for(const k of chosen){if(d.records[k]!==found[k])recheckEdited(d,"records",k);d.records[k]=found[k]}
    d.checks.data=false;d.checks.utility=false;mark();render();
   });
 });
}
