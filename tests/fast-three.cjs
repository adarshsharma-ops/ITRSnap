'use strict';
// Local-only through the same file input a user sees. No real identities or external requests.
const {launchBrowser}=require('../portal/start.cjs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const itr=JSON.stringify({ITR:{ITR2:{Form_ITR2:{AssessmentYear:'2025'},
  PartA_GEN1:{PersonalInfo:{PAN:'SYNPT1234X'},FilingStatus:{ResidentialStatus:'ROR'}},
  ScheduleFA:{DtlsForeignEquityDebtInterest:[{CountryName:'United States of America',NameOfEntity:'Example Inc',InterestAcquiringDate:'2024-05-03',ClosingBalance:10000,TotGrossAmtPaidCredited:123,TotGrossProceeds:500}],
    DtlsForeignCustodialAcc:[{FinancialInstName:'Fidelity',CountryName:'United States',AccOpenDate:'2023-05-04',ClosingBalance:15000,GrossAmtPaidCredited:123,NatureOfAmount:'D'}]},
  ScheduleFSI:{ScheduleFSIDtls:[{CountryName:'United States',IncOthSrc:{IncFrmOutsideInd:123},IncCapGain:{IncFrmOutsideInd:50}}]},
  ScheduleOS:{IncOthThanOwnRaceHorse:{DividendGross:123}}}}});
const broker='Transaction Date,Transaction Type,Symbol,Company Name,Country,Currency,Quantity,Gross Amount,Gross Amount (INR)\n';
const govt='Foreign Assets Information\nCalendar Year: 2024\nPAN: SYNPT1234X\nCountry Name,Financial Institution Name,Currency,Dividend (A),Dividend (INR)\nUS,Fidelity,USD,1.5,123';
const file=(name,s)=>({name,buffer:Buffer.from(s),mimeType:'text/plain'});
(async()=>{
 const browser=await launchBrowser(undefined,true);
 try{
   const p=await browser.newPage({offline:true,viewport:{width:1200,height:900}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Unexpected network request')});
   p.setDefaultTimeout(5000);
   const click=act=>p.locator('[data-action="'+act+'"]').first().click();
   const upload=async files=>{
     const n=await p.evaluate(()=>intake.evidence.length);
     await p.locator('#fastFiles').setInputFiles(files);
     await p.waitForFunction(m=>!intake.busy&&intake.evidence.length===m,n+files.length);
   };
   const snap=async tag=>{if(process.env.ITRSNAP_QA)await p.screenshot({path:path.join(process.env.ITRSNAP_QA,'three-'+tag+'.png')})};
   await p.goto(pathToFileURL(path.resolve(__dirname,'../ITRSnap.html')).href);
   await click('go:fast');await snap('start');
   await upload([file('Filed.json',itr),file('Fidelity.csv',broker+'2024-09-12,Dividend,EXM,Example Inc,US,USD,,1.5,123'),
     file('Morgan Stanley.csv',broker+'2024-05-03,Vest,EXM,Example Inc,US,USD,2,80,6600\n2025-02-04,Sale,EXM,Example Inc,US,USD,1,4,320'),
     file('FAI.csv',govt)]);
   const report=await p.evaluate(()=>compareNow());
   assert.equal(report.govCount,1,report.warnings.join(' '));assert.equal(report.count,3);
   assert.deepEqual(report.years.map(x=>x.fy),[2025,2024]);
   const y=report.years[1],g=y.rows.find(x=>x.track==='exchange');
   assert.equal(y.residence,'ROR');assert.equal(g.state,'total',JSON.stringify(g));assert.match(g.text,/Fidelity/);
   assert.equal(y.rows.filter(r=>r.state==='matched').length,1);
   assert.equal(y.rows.filter(r=>r.state==='total').length,3);
   assert.equal(y.rows.find(r=>r.ev.kind==='sale').track,'income');
   assert.equal(report.years[0].rows[0].state,'waiting');
   await click('compare:year:2024');await snap('result');
   const view=p.locator('#historyDrop');
   assert.match(await view.innerText(),/Government report · CY 2024/);
   await p.locator('#cmpFilter').selectOption('exchange');
   assert.equal(await view.locator('.cmpLine').count(),1);
   await p.locator('#cmpFilter').selectOption('inputs');
   assert.equal(await view.locator('.cmpLine').count(),1);
   const gain=view.locator('input[data-cmp-input]').first();await gain.fill('-45');
   await view.locator('[data-action^="compare:enter:"]').first().click();
   assert.equal(await p.evaluate(()=>compareNow().years[1].rows.find(r=>r.ev.kind==='sale').ev.gain),-45);
   const save=await p.evaluate(()=>reviewText(compareNow()));
   assert.match(save,/Government report/);assert.doesNotMatch(save,/SYNPT1234X/);
   await p.setViewportSize({width:375,height:824});await snap('mobile');
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await upload([file('Other.csv',govt.replace('SYNPT','OTHRT'))]);
   assert.match(await view.innerText(),/different taxpayer IDs/i);
   assert.equal(await view.locator('.cmpLine').count(),0);
   assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(d)),/2024-09-12|SYNPT|OTHRT|Example Inc|Fidelity|Filed\.json/);
   await click('compare:remove:4');await click('plan:history');
   assert.deepEqual(await p.evaluate(()=>taxTargets()),['filed-2025','filed-2023','filed-2022','filed-2021','exchange-2025','exchange-2023','exchange-2022']);
   await p.locator('#reportYear').selectOption('reports');
   assert.deepEqual(await p.evaluate(()=>taxTargets()),['exchange-2025','exchange-2023','exchange-2022']);
   assert.deepEqual(errors,[]);
   console.log('PASS three-source review, calendar split, local corrections, identity block, privacy, mobile layout and skipping known years');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
