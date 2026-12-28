'use strict';
// Synthetic tax navigation. Every request is mocked or blocked.
const assert=require('node:assert/strict');
const {launchBrowser,helpers}=require('../portal/start.cjs');
const {taxStep}=require('../portal/tax-reports.cjs');
const {target,choosePeriod}=require('../portal/period.cjs');
const home='https://eportal.incometax.gov.in/';
const ais='https://ais.insight.gov.in/';
const traces='https://services.tdscpc.gov.in/';
const FY='<select aria-label="Financial Year"><option>FY 2024-25</option><option>FY 2025-26</option></select>';
const AY='<select aria-label="Assessment Year"><option>AY 2025-26</option><option>AY 2026-27</option></select>';
const ready=s=>s.replace('</option><option>','</option><option selected>');
const heading='<h1>Annual Information Statement</h1>';
const button='<button onclick="document.title+=1">Download AIS PDF</button>';
const docs=new Map([
  [ais+'test.pdf','fictional'],[traces+'statement.txt','fictional'],[home+'prefill.json','{}']
]);
async function main(){
  for(let year=2021;year<=2025;year++){
    assert.equal(target('FY '+year+'–'+(year+1),'FY',year),true);
    assert.equal(target('Assessment Year '+(year+1)+'/'+String(year+2).slice(-2),'AY',year),true);
    assert.equal(target('AY '+year+'–'+(year+1),'FY',year),false);
    assert.equal(target('FY '+(year+1)+'–'+(year+2),'AY',year),false);
  }
  for(const year of [2020,2026,2024.5,'2024',null,NaN]){
    assert.equal(target('2024-25','FY',year),false);
    assert.equal(await choosePeriod(null,'FY',()=>assert.fail('Unsupported year touched portal'),year),'manual');
  }
  for(const label of ['AY2024-25','AssessmentYear2024-25','FY 2024','2024-26','2024–25 / 2025–26','FY 2025-26'])assert.equal(target(label,'FY',2024),false);
  assert.equal(target('FY2024-25','FY',2024),true);
  assert.equal(target('2025-26','FY'),true);
  assert.equal(target('AY 2026-27','AY'),true);
  assert.equal(target('FY 2024-25','FY'),false);
  const browser=await launchBrowser(undefined,true);
  try{
    const ctx=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:true});
    const fetched=[],bad=[];
    let testPage;
    await ctx.route('**/*',r=>{
      const url=r.request().url();
      if(r.request().method()==='GET'){
        if(url===home||url===ais||url===traces||url==='https://groww.in/')
          return r.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'+testPage});
        if(docs.has(url)){
          fetched.push(url);
          return r.fulfill({contentType:'application/octet-stream',headers:{'Content-Disposition':'attachment; filename="'+url.split('/').pop()+'"'},body:docs.get(url)});
        }
      }
      bad.push(url);
      return r.abort();
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(1800);
    async function show(url,html){
      testPage=html;
      await p.goto(url);
    }
    let state={};
    const step=kind=>taxStep(p,kind,helpers,state);
    const aisStep=async expected=>assert.equal(await step('ais'),expected);
    const download=async kind=>{
      const file=p.waitForEvent('download');
      assert.equal(await step(kind),'requested');
      await file;
      assert.equal(await step(kind),'waiting');
    };
    await show(home,'<p>Dashboard</p><button onmouseenter="document.querySelector(\'#ret\').hidden=false">e-File</button>'+
      '<button id=ret hidden onmouseenter="document.querySelector(\'#ais\').hidden=false">Income Tax Returns</button>'+
      '<button id=ais hidden onclick="document.title+=1">View AIS</button>');
    await aisStep('progress');await aisStep('progress');await aisStep('progress');
    await aisStep('waiting');
    assert.equal(await p.title(),'1');
    await show(home,'<h1>Dashboard</h1><button>Proceed</button>');
    await aisStep('consent');
    await show(ais,'<button>AIS</button>');
    await aisStep('progress');await aisStep('waiting');
    await show(ais,heading+FY+'<a href="/encrypted.json">Download AIS JSON</a><a href="test.pdf">AIS PDF</a>');
    await aisStep('progress');
    assert.equal(await p.locator('select').inputValue(),'FY 2025-26');
    await download('ais');
    console.log('PASS e-File hover menus, consent pause, AIS tile, financial year and PDF preference');
    state={};
    await show(home,'<span>Log out</span><button>View Form 26AS (Tax Credit)</button>');
    assert.equal(await step('26as'),'progress');
    await show(traces,'<button>View Form 26AS</button>');
    assert.equal(await step('26as'),'progress');
    await show(traces,'<h1>Form 26AS</h1>'+AY+'<select aria-label="View As"><option>HTML</option><option>Text</option></select><a href="statement.txt">View / Download</a>');
    assert.equal(await step('26as'),'progress');
    assert.equal(await step('26as'),'progress');
    assert.equal(await p.getByLabel('View As').inputValue(),'Text');
    await download('26as');
    state={};
    await show(home,'<span>Last login today</span><button>Download Pre-Filled Data</button>');
    assert.equal(await step('prefill'),'progress');
    await show(home,'<h1>Download Pre-Filled Data</h1>'+AY+'<a href="prefill.json">Download Pre-Filled JSON</a>');
    assert.equal(await step('prefill'),'progress');
    await download('prefill');
    assert.deepEqual(fetched,[...docs.keys()]);
    console.log('PASS TRACES View As text, pre-filled JSON, assessment years and single download per request');
    // Earlier FY, with the next AY for prefill and tax credits. Confirm
    // the selected period again before requesting any export.
    const past={...helpers,fy:2024,period:(page,basis)=>choosePeriod(page,basis,async()=>!await helpers.gate(page),2024)};
    for(const [kind,url,name,period,action,choice] of [
      ['ais',ais,heading,ready(FY),'Download AIS PDF','FY 2024-25'],
      ['26as',traces,'<h1>Form 26AS</h1>',ready(AY),'Download Form 26AS','AY 2025-26'],
      ['prefill',home,'<h1>Download Pre-Filled Data</h1>',ready(AY),'Download JSON','AY 2025-26']
    ]){
      const progress={};
      const earlier=()=>taxStep(p,kind,past,progress);
      await show(url,name+period+button.replace('Download AIS PDF',action));
      assert.equal(await earlier(),'progress');
      assert.equal(await p.locator('select').inputValue(),choice);
      assert.equal(await p.title(),'');
      await p.locator('select').selectOption({index:1});
      assert.equal(await earlier(),'waiting');
      assert.equal(await p.title(),'');
      await p.locator('select').selectOption({label:choice});
      assert.equal(await earlier(),'requested');
      assert.equal(await earlier(),'waiting');
      assert.equal(await p.title(),'1');
    }
    for(const years of [
      AY, FY+AY, FY.replace('FY 2024-25','FY 2023-24'),
      FY.replace('FY 2024-25','FY 2024-25 / 2025-26'),
      FY.replace('FY 2025-26','FY 2024-2025'),
      FY.replace('Financial Year','Assessment Year')
    ]){
      await show(ais,heading+years+button);
      assert.equal(await taxStep(p,'ais',past,{}),'manual',years);
      assert.equal(await p.title(),'');
    }
    assert.equal(await taxStep(p,'ais',{...past,fy:2026},{}),'manual');
    console.log('PASS FY 2021–25 range, previous-year AIS, 26AS and prefill, changed selection and ambiguous periods');
    const report=heading+ready(FY);
    for(const [url,html,expected] of [
      [home,report+'<input type=password>'+button,'signin'],
      [home,report+'<input autocomplete=one-time-code>'+button,'signin'],
      [home,report+'<button>I agree</button>'+button,'consent'],
      [home,'<button>AIS</button>','waiting'],
      [ais,report+button+button,'manual'],
      [ais,report+'<form>'+button+'</form>','manual'],
      [ais,report+'<a href="test.json">Download AIS PDF</a>','manual'],
      [ais,report+'<a href="https://example.invalid/file.pdf">Download AIS PDF</a>','manual'],
      [ais,report+'<a href="'+traces+'file.pdf">Download AIS PDF</a>','manual'],
      [ais,heading+ready(AY)+button,'manual'],
      [ais,heading+ready(FY)+ready(FY)+button,'manual'],
      [ais,heading+button,'waiting'],
      [traces,report+button,'manual'],
      ['https://groww.in/',report+button,'manual']
    ]){
      state={};await show(url,html);
      assert.equal(await step('ais'),expected,html);
      assert.equal(await p.title(),'');
    }
    assert.equal(await step('constructor'),'manual');
    assert.equal(fetched.length,3);
    assert.deepEqual(bad,[]);
    console.log('PASS no credentials, consent, ambiguous links, submit, crossed origins, wrong years or wrong formats');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
