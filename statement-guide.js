// Report names and public instructions, never accounts, credentials or live credentials APIs.
const reportSources={
 tax:{name:'Income Tax Department',url:'https://www.incometax.gov.in/iec/foportal/',help:'https://www.incometax.gov.in/iec/foportal/ais-faq',
    steps:['AIS → Proceed → FY 2025–26. Choose a text PDF or CSV.',
    'e-File → Income Tax Returns → View Form 26AS → TRACES. Choose AY 2026–27 and get a text file or PDF.',
    'Income Tax Returns → Download Pre-Filled Data → AY 2026–27. Use the JSON for an extra cross-check.']},
 zerodha:{name:'Zerodha Console',url:'https://console.zerodha.com/reports/taxpnl',help:'https://support.zerodha.com/category/console/reports/taxation/articles/i-need-a-profit-and-loss-report-for-a-tax-audit-where-can-i-get-this-from',
    steps:['Reports → Tax P&L. Choose FY 2025–26, Q1 through Q4 and the arrow.',
      'Download all segments. Include Coin and F&O where applicable. The workbook may already include your dividends.']},
 groww:{name:'Groww',url:'https://groww.in/',help:'https://groww.in/blog/post-trade-analysis-on-groww',
    steps:['Profile → Reports & statements → Tax. Choose FY 2025–26.',
      'Get Stocks Capital Gains, Mutual Funds Capital Gains and F&O Tax report for the activities you had. For payouts, use Profit & Loss → Dividend report.']},
 shareworks:{name:'Morgan Stanley · Shareworks',url:'https://shareworks.solium.com/solium/servlet/userLogin?requested_lang=en',help:'https://view.ceros.com/solium/shareworks-participant-training-public-awards/p/6',stock:true,
    steps:['Activity → run an activity statement for your plan. Include releases, option exercises and sales. Look under Documents for supporting records.']},
 atwork:{name:'Morgan Stanley at Work',url:'https://atwork.morganstanley.com/solium/servlet/userLogin.do',help:'https://www.morganstanley.com/atwork/employees/login',stock:true,
    steps:['Use this for former StockPlan Connect accounts. Try Activity → Reports for transactions and holdings, and Documents for statements and release confirmations. The plan determines the menu.']},
 etrade:{name:'Morgan Stanley · E*TRADE',url:'https://us.etrade.com/etx/sp/stockplan/',help:'https://www.morganstanley.com/cs/pdf/et_account_management_etrade_com_non_us_english.pdf#page=4',stock:true,
    steps:['Stock Plan Account → My Account → Stock Plan Confirmations and Benefit History. Verify sold lots under Gains & Losses. Get the Stock Plan Transactions Supplement if issued.']},
 fidelity:{name:'Fidelity NetBenefits',url:'https://www.netbenefits.com/',stock:true,
    steps:['Stock plans → Stock Plan Summary → plan menu → Transaction history. Under Statements & records, get account statements, confirmations and available tax documents. Labels vary by plan.']},
 other:{name:'Another broker or stock plan',steps:['In your own provider’s portal, look under Reports, Statements or Activity. Export a tax P&L or realised gains report, gross dividends and award activity for FY 2025–26. Use CSV or XLSX where possible.','For stock plans, include vesting or exercise dates, sale proceeds, acquisition costs, currency, tax withheld and calendar 2025 holdings. Drop the files here.']}
};
const requestNames={filed:'Complete filed ITR (PDF)',ais:'AIS','26as':'Form 26AS',prefill:'Prefill',stocks:'Stocks capital gains',funds:'Fund capital gains',fno:'F&O tax report',dividend:'Dividend report',activity:'Activity · FY 2025–26',holdings:'Holdings · calendar 2025'};
function reportPlan(id,state){
 if(id==='tax')return missingReports(state.inbox.files);
 if(id==='shareworks')return ['activity','holdings'];
 if(id!=='groww')return [];
 const hints=(...keys)=>keys.some(k=>!!state.records[k]||state.inbox.files.some(f=>f.facts.some(v=>v.key===k&&v.amount)));
 const reports=[];
 if(state.guide.saleOfShares||hints('stcg','ltcg','otherGains','saleProceeds'))reports.push('stocks','funds');
 if(state.guide.options||hints('fno'))reports.push('fno');
 if(state.guide.div||hints('dividends'))reports.push('dividend');
 return reports.length?reports:['stocks','funds','fno','dividend'];
}
function missingReports(files){
 return ['ais','26as','prefill'].filter(key=>!files.some(f=>f.type===key));
}
// "Read" only identifies a document. A file cannot prove account completeness.
function statementNeeds(state){
 const files=state.inbox.files,seen=t=>files.some(f=>f.type===t);
 const fact=(k,t)=>files.some(f=>(!t||f.type===t)&&f.facts.some(x=>x.key===k&&x.amount!==0));
 const chosen=(key,...fields)=>state.guide[key]||fields.some(k=>fact(k)||!!state.records[k]);
 const stock=chosen('awards')||seen('rsu')||state.assets.length>0;
 const sale=chosen('saleOfShares','stcg','ltcg','otherGains')||fact('saleProceeds','ais')||fact('saleProceeds','broker');
 const payouts=chosen('div','dividends'),derivatives=chosen('options','fno');
 const rows=[];
 const add=(id,title,detail,sources=[],status='Get file')=>rows.push({id,title,detail,sources,status});
 add('ais','Annual Information Statement','Check income and sales reported to the department. Use FY 2025–26. Review TIS separately if available.',['tax'],seen('ais')?'AIS / TIS read':'Get file');
 add('26as','Form 26AS','Compare Indian tax credits across employers and banks. Use AY 2026–27.',['tax'],seen('26as')?'Read':'Get file');
 if(chosen('job','salary','salaryTds')||seen('form16')||files.some(f=>f.issues?.some(q=>q.key==='salary'))||fact('perquisite','rsu'))add('form16','Form 16 from each employer','Download Parts A and B from payroll or request them from HR, including any previous employer. For stock awards also check the payslip and benefit breakdown.',[],seen('form16')?'Check employers':'Get file');
 if(chosen('bank','interest'))add('bank','Bank interest certificates','Use the interest certificate in each bank’s net banking or ask the branch for April 2025 through March 2026. Check savings and deposits against AIS. Compare Form 16A if tax was withheld. Enter missing totals in Income & tax.',[],'Check manually');
 if(sale||payouts||derivatives||seen('broker')){
    const what=[sale?'realised capital gains including purchase cost':'',derivatives?'F&O tax P&L with turnover and expenses':'',payouts?'gross dividends and withholding':''].filter(Boolean);
    const hasGain=['stcg','ltcg','otherGains'].some(k=>fact(k,'broker'));
    const partial=sale&&!hasGain||derivatives&&!fact('fno','broker')||payouts&&!fact('dividends','broker');
    add('broker','Broker or fund tax reports','Get '+(what.join(', ')||'a tax P&L')+' for each account. For mutual funds held directly, request a capital gains statement from the fund or its registrar. Check that sales include costs.',['zerodha','groww','other'],seen('broker')?(partial?'Check coverage':'Report read'):'Get file');
 }
 if(stock){
   add('rsu','Stock awards and overseas accounts','Get release and exercise confirmations, sales including sell-to-cover, cost per lot, dividends and withholding for April 2025 through March 2026. Include all stock plans.',['shareworks','atwork','etrade','fidelity','other'],seen('rsu')?'Report read':'Get file');
   add('holdings','Calendar 2025 overseas holdings','Find account statements from January through December 2025, even for shares still held. Check peak and closing values, dates and income in Foreign assets. A vesting report alone can miss these.',[],'Check manually');
 }
 if(chosen('consulting','freelance')||chosen('trade','business')||fact('businessReceipts')||state.businessActive)
    add('business','Books and professional receipts','Collect invoices, ledgers, expense records and tax certificates from your accounting software or clients. Reconcile with bank statements and compute taxable profit separately from gross receipts.',[],'Check manually');
 if(state.correction||state.notices.length||seen('itr')||state.checks.ack)
   add('itr','Filed return and acknowledgement','From e-File → Income Tax Returns → View Filed Returns, download the filed JSON and keep the acknowledgement. Compare the original notice or intimation separately.',['tax'],seen('itr')?'Selected totals read':'Get file');
 add('prefill','Pre-filled return JSON','An extra comparison of income and credits. It may omit transactions.',['tax'],seen('prefill')?'Read':'Optional');
 return rows;
}
// Requests are evidence prompts, separate from totals. A prefilled salary
// does not mean we have seen an employer's certificate.
function documentRequests(state){
 const files=state.inbox.files,requests=[];
 const has=(kind,key)=>files.some(f=>f.type===kind&&(!key||f.facts.some(x=>x.key===key)));
 for(const item of statementNeeds(state)){
   if(item.id==='form16'){
     const partial=has('form16');
     const otherEmployer=files.filter(f=>f.type==='form16'&&f.facts.some(x=>x.key==='salary')).length===1&&files.some(f=>f.type==='form16'&&f.issues?.some(i=>/another employer/i.test(i.message)));
     if(has('form16','salary')&&!otherEmployer)continue;
     const title=otherEmployer?'Another employer’s Form 16':partial?'Form 16 · Part B':'Form 16 from your employer';
     const why=otherEmployer?'Your certificate mentions another employer. Check that you included their salary once.':
       partial?'The certificate we read is missing the gross salary total. Look for Part B, row 1(d).':
       'There’s a salary entry or payroll benefit to check. Your employer provides Form 16. Get Parts A and B from payroll or HR for each employer.';
     requests.push({id:item.id,title,why});
   }else if(item.id==='broker'&&['Get file','Check coverage'].includes(item.status)){
     requests.push({id:item.id,title:item.status==='Get file'?'Broker or fund statement':'Missing details from your broker',why:item.detail,sources:item.sources});
   }else if(item.id==='rsu'&&item.status==='Get file'){
     requests.push({id:item.id,title:'Stock plan statement',why:item.detail,sources:item.sources});
   }
 }
 return requests;
}
function missingDocuments(requests){
 if(!requests.length)return '';
 return `<section class="card" id="missingDocuments"><h2>What’s still missing?</h2>
 <p class="subhead">Use these records to check the figures. You can also review the amounts below without adding files.</p>
 ${requests.map(item=>`<article class="query" data-needed="${item.id}"><h3>${item.title}</h3><p>${item.why}</p>
 ${item.sources&&helper()?'<div class="flex">'+item.sources.filter(id=>id!=='other').map(id=>button(reportSources[id].name,'gapSource:'+id,'link')).join('')+'</div>':''}
 <div class="flex mt">${button(item.id==='form16'?'Add Form 16':'Add statement','pickDocs')}</div></article>`).join('')}</section>`;
}
function statementChecklist(){
 const list=statementNeeds(d);
 return `<section class="card finder" id="finder"><div class="spread"><h2>Which files do I need?</h2><span class="tag gray">FY 2025–26</span></div>
 <p class="subhead">We use your documents and selections. Add any activities the files might miss.</p>
 <div class="flex chips">${Object.entries({job:'Salary',bank:'Interest',div:'Dividends',saleOfShares:'Shares & funds',options:'F&O',awards:'RSUs & foreign assets',consulting:'Freelance',trade:'Business'}).map(([k,t])=>`<button data-action="need:${k}" aria-pressed="${d.guide[k]}">${d.guide[k]?'✓ ':''}${t}</button>`).join('')}</div>
 ${list.map(item=>`<details class="lined"><summary><span>${item.title}</span><small class="tag ${item.status.includes('read')||item.status==='Read'?'':'gray'}">${item.status}</small></summary>
 <p class="small">${item.detail}</p><div class="flex">${item.sources.map(id=>button(reportSources[id].name,'source:'+id,'link')).join('')}
 ${item.id==='holdings'?button('Review foreign assets','go:foreign','link'):item.status==='Check manually'?button('Check totals','go:income','link'):''}</div></details>`).join('')}
 <small class="muted">Open a row for instructions. A file can cover only part of a year or one account. Check that you have included all of them.</small></section>`;
}
function providerInstructions(id){
 const source=reportSources[id];
 return `<ol class="small">${source.steps.map(x=>'<li>'+esc(x)+'</li>').join('')}${source.stock?'<li>Include April 2025 through March 2026 for income and January through December 2025 for holdings. Check sales, costs, dividends and foreign tax. Prefer CSV or Excel.</li>':''}</ol>
 ${source.help?external(source.help,'Official guide'):''}${source.stock&&id!=='fidelity'?' · '+external('https://www.morganstanley.com/atwork/employees/login','Find my stock plan'):''}`;
}
if(typeof module!=='undefined'&&module.exports)module.exports={documentRequests,statementNeeds,missingReports,reportSources,reportPlan};
