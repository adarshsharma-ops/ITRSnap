'use strict';
// Only offline fixtures. No real logins, data or portal traffic.
const assert=require('node:assert/strict');
const {launchBrowser,helpersFor}=require('../portal/start.cjs');
const {shareworksStep}=require('../portal/shareworks.cjs');
const helpers=helpersFor('shareworks');
const home='https://shareworks.solium.com/';
const activity='<h1>Activity Statement</h1>';
const holdings='<h1>Holdings Report</h1>';
const dates='<input type=date aria-label="Start date"><input type=date aria-label="End date">';
const calendar='<select aria-label="Calendar Year"><option>2025</option></select>';
const fiscal='<select aria-label="Financial Year"><option>2024-25</option><option>2025-26</option></select>';
const button='<button onclick="document.title+=1">Download CSV</button>';
(async()=>{
  const browser=await launchBrowser(undefined,true);
  try{
    const ctx=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:true});
    const bad=[],files=[];
    await ctx.route('**/*',route=>{
      const url=route.request().url();
      if(url===home||url==='https://us.etrade.com/'||url==='https://atwork.morganstanley.com/')
        return route.fulfill({contentType:'text/html',body:'<link rel="icon" href="data:,">'});
      if(url===home+'demo.csv'){
        files.push(url);
        return route.fulfill({contentType:'application/octet-stream',headers:{'Content-Disposition':'attachment; filename="demo.csv"'},body:'synthetic\n'});
      }
      bad.push(url);return route.abort();
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(2000);
    await p.goto(home);
    let progress={};
    const step=(kind='activity')=>shareworksStep(p,kind,helpers,progress);
    for(const name of ['Activity','Reports','Activity Statement']){
      await p.setContent('<h2>Dashboard</h2><button onclick="document.title+=1">'+name+'</button>');
      assert.equal(await step(),'progress');
      assert.equal(await step(),'waiting');
      assert.equal(await p.title(),'1');
    }
    for(const [kind,h,start,end] of [['activity',activity,'2025-04-01','2026-03-31'],['holdings',holdings,'2025-01-01','2025-12-31']]){
      if(kind==='holdings')progress={};
      await p.setContent(h+dates+'<button onclick="document.title+=1">Save as PDF</button><a href="demo.csv">Export CSV</a>');
      assert.equal(await step(kind),'progress');
      assert.equal(await step(kind),'progress');
      assert.equal(await p.getByLabel('Start date').inputValue(),start);
      assert.equal(await p.getByLabel('End date').inputValue(),end);
      const file=p.waitForEvent('download');
      assert.equal(await step(kind),'requested');
      await file;
      assert.equal(await step(kind),'waiting');
      assert.equal(await p.title(),'');
    }
    assert.equal(files.length,2);
    progress={};await p.setContent(activity+fiscal+button);
    assert.equal(await step(),'progress');assert.equal(await step(),'requested');
    progress={};await p.setContent(holdings+calendar+button);
    assert.equal(await step('holdings'),'requested');
    progress={};await p.setContent(holdings+calendar.replace('<option>','<option>2026</option><option>')+button);
    assert.equal(await step('holdings'),'progress');
    assert.equal(await p.getByRole('combobox').inputValue(),'2025');
    assert.equal(await step('holdings'),'requested');
    console.log('PASS Shareworks Activity and Reports, distinct FY and calendar dates, CSV priority and single export');
    for(const [html,kind='activity',expected='manual'] of [
      [activity+dates+button+'<button>Confirm</button>','activity','consent'],
      [activity+dates+button+'<input type=password>','activity','signin'],
      [activity+dates+button+button],[activity+dates+holdings+button],[activity+button],
      [activity+dates+calendar+button],[activity+dates.replace('Start date','Birth Date')+button],
      [activity+'<form>'+dates+'</form>'+button],[activity+dates+'<form>'+button+'</form>'],
      [activity+dates+'<a href="https://us.etrade.com/demo.csv">Download CSV</a>'],
      [activity+calendar+button],[holdings+fiscal+button,'holdings'],
      [holdings+calendar.replace('2025','2024')+button,'holdings'],
      [holdings+calendar.replace('Calendar Year','Financial Year')+button,'holdings'],
      [activity+dates+button+'<p>All history</p>'],['<button>Activity</button>','activity','waiting']
    ]){
      progress={};await p.setContent(html);
      let result;
      for(let i=0;i<3;i++){result=await step(kind);if(result!=='progress')break}
      assert.equal(result,expected,html);assert.equal(await p.title(),'');
    }
    for(const url of ['https://us.etrade.com/','https://atwork.morganstanley.com/']){
      progress={};await p.goto(url);await p.setContent(activity+dates+button);
      assert.equal(await step(),'manual');assert.equal(await p.getByLabel('Start date').inputValue(),'');
    }
    assert.deepEqual(bad,[]);
    console.log('PASS Shareworks rejects consent, password prompts, forms, all history, ambiguous dates, other plans and cross-site links');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
