'use strict';
// Synthetic HTML screens only. Every request is locally routed in an offline context.
const assert=require('node:assert/strict');
const {launchBrowser,helpersFor}=require('../portal/start.cjs');
const {growwStep}=require('../portal/groww.cjs');
const h=helpersFor('groww');
const home='https://groww.in/';
const headings={stocks:'Stocks Capital Gains',funds:'Mutual Funds Capital Gains',fno:'F&O Tax report',dividend:'Dividend report'};
const year='<select aria-label="Financial year"><option>FY 2025-26</option></select>';
const panel=(kind='stocks')=>'<h1>'+headings[kind]+'</h1>';
const save='<a href="/report.csv">Download</a>';
async function main(){
 const browser=await launchBrowser(undefined,true);
 try{
  const ctx=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:true});
  const requests=[];
  let sent=0;
  await ctx.route('**/*',r=>{
    const url=r.request().url();
    if([home,'https://other.invalid/'].includes(url))return r.fulfill({contentType:'text/html',body:'<body>Mock</body>'});
    if(url===home+'report.csv'){
      sent++;
      return r.fulfill({headers:{'content-type':'application/octet-stream','content-disposition':'attachment; filename="report.csv"'},body:'test,only'});
    }
    requests.push(url);return r.abort();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(2500);
  await p.goto(home);
  const screen=async text=>p.setContent('<body>'+text+'<script>window.hits=0;document.addEventListener("click",()=>window.hits++);</script></body>');
  const hits=()=>p.evaluate(()=>window.hits);
  const step=(kind='stocks',progress={})=>growwStep(p,kind,h,progress);
  const progress={};
  for(const [label,html] of [
    ['profile','<h2>Dashboard</h2><button>Profile</button>'],
    ['menu','<b>Log out</b><button>Reports &amp; statements</button>'],
    ['entry','<h1>Reports</h1><button>Stocks-Capital gain</button><button>File Tax</button>']
  ]){
    await screen(html);
    assert.equal(await step('stocks',progress),'progress',label);
    assert.equal(await hits(),1);
    assert.equal(await step('stocks',progress),'waiting',label);
    assert.equal(await hits(),1);
  }
  await screen(panel()+'<select aria-label="Financial Year"><option>FY 2024-25</option><option>2025-26</option></select><button>View</button>');
  assert.equal(await step('stocks',progress),'progress');
  assert.equal(await p.locator('option:checked').innerText(),'2025-26');
  assert.equal(await step('stocks',progress),'progress');
  assert.equal(await step('stocks',progress),'waiting');
  assert.equal(await hits(),1);
  for(const [kind,name] of Object.entries(headings)){
    const state=kind==='stocks'?progress:{};
    const label=kind==='dividend'?'Download '+name:kind==='funds'?'Export as CSV':'Download';
    await screen('<main>'+panel(kind)+year+'<a href="/report.csv" aria-label="'+label+'">↓</a></main>');
    const download=p.waitForEvent('download');download.catch(()=>{});
    assert.equal(await step(kind,state),'requested',kind);
    assert.equal((await download).suggestedFilename(),'report.csv');
    assert.equal(await step(kind,state),'waiting');
    assert.equal(await hits(),1);
  }
  assert.equal(sent,4);
  console.log('PASS Groww visible report menu, FY selection, View, four exports once each');
  const full=panel()+year+save;
  for(const [html,answer] of [
    ['<input type=password>'+full,'signin'],
    ['<button>Confirm</button>'+full,'consent'],
    ['<button>Continue to ClearTax</button>'+full,'consent'],
    ['<button>Reports</button>','waiting'],
    ['<h1>Reports</h1><button>F&O Tax report</button>','manual'],
    [full+panel('funds'),'manual'],
    [full+save,'manual'],
    [full+year,'manual'],
    [full.replace('FY 2025-26','FY 2024-25'),'manual'],
    [full.replace('FY 2025-26','AY 2025-26'),'manual'],
    [full.replace(year,''),'manual'],
    [full.replace('/report.csv','https://example.invalid/test.csv'),'manual'],
    [full.replace('/report.csv','/trade'),'manual'],
    [full.replace(save,'<form><button>Download</button></form>'),'manual'],
    [full.replace(save,'<button>Send email</button>'),'manual'],
    [full.replace(save,'<button aria-label="Download">Buy</button>'),'manual'],
    [full.replace(save,'<button title="Send email">Download</button>'),'manual'],
    [full.replace(save,'<button>File Tax</button>'),'manual'],
    [panel()+year+'<button>Buy</button><button>Sell</button>','waiting']
  ]){
    await screen(html);
    assert.equal(await step(),answer,html);assert.equal(await hits(),0,html);
  }
  await p.goto('https://other.invalid/');await screen(full);
  assert.equal(await step(),'manual');
  assert.equal(await hits(),0);assert.equal(sent,4);assert.deepEqual(requests,[]);
  console.log('PASS sign-in, consent, ambiguous, unsafe, trading, sharing and wrong-year gates (offline)');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
