'use strict';
// Only locally fulfilled synthetic pages and attachments. No real session.
const assert=require('node:assert/strict');
const {launchBrowser,helpers}=require('../portal/start.cjs');
const {exchangeStep}=require('../portal/exchange.cjs');
const home='https://eportal.incometax.gov.in/',ais='https://ais.insight.gov.in/';
const other='https://services.tdscpc.gov.in/';
const heading='<h1>Foreign Assets Information</h1>';
const year='<select aria-label="Calendar Year (C.Y.)"><option>2023</option><option>2024</option></select>';
const exportPDF='<a href="/fai.pdf">Download PDF</a>';
const current=year.replace('>2024',' selected>2024');
const ready=heading+current+exportPDF;
async function main(){
 const browser=await launchBrowser(undefined,true);
 try{
   const ctx=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:true});
   let html,state={};
   const requests=[],invalid=[];
   await ctx.route('**/*',route=>{
     const req=route.request(),url=req.url();
     if(req.method()==='GET'&&[home,ais,other].includes(url))
       return route.fulfill({contentType:'text/html',body:'<meta charset="UTF-8"><link rel=icon href="data:,">'+html});
     if(req.method()==='GET'&&url===ais+'fai.pdf'){
       requests.push(url);
       return route.fulfill({contentType:'application/pdf',headers:{'Content-Disposition':'attachment; filename="fai.pdf"'},body:'%PDF-1.4\n%%EOF'});
     }
     invalid.push(url);return route.abort();
   });
   const p=await ctx.newPage();
   p.setDefaultTimeout(2500);
   const show=async(body,url=ais)=>{html=body;await p.goto(url)};
   const step=(fy=2024,kind='exchange')=>exchangeStep(p,kind,{...helpers,fy},state);
   const download=async fy=>{
     const file=p.waitForEvent('download').catch(()=>null);
     assert.equal(await step(fy),'requested');
     assert.equal((await file).suggestedFilename(),'fai.pdf');
     assert.equal(await step(fy),'waiting');
   };
   await show('<h1>Dashboard</h1><button onmouseenter="document.querySelector(\'#income\').hidden=false">e-File</button>'+
    '<button hidden id=income onmouseenter="document.querySelector(\'#ais\').hidden=false">Income Tax Returns</button>'+
    '<button hidden id=ais onclick="document.title+=1">View Annual Information Statement (AIS)</button>',home);
   for(let i=0;i<3;i++)assert.equal(await step(),'progress');
   assert.equal(await step(),'waiting');assert.equal(await p.title(),'1');
   await show('<button>Proceed</button><button>Reports</button>');assert.equal(await step(),'consent');
   await show('<button onclick="document.querySelector(\'#fai\').hidden=false">Reports</button>'+
     '<button id=fai hidden onclick="document.title+=1">Foreign Assets Information</button>');
   assert.equal(await step(),'progress');assert.equal(await step(),'progress');
   assert.equal(await p.title(),'1');assert.equal(await step(),'waiting');
   await show(heading+year+exportPDF);
   assert.equal(await step(),'progress');
   assert.equal(await p.locator('select').inputValue(),'2024');
   await download(2024);
   assert.equal(await step(2023),'manual');
   state={};
   assert.equal(await step(2023),'progress');
   assert.equal(await p.locator('select').inputValue(),'2023');
   await download(2023);
   state={};await show(heading+'<select><option>CY 2024</option></select>'+exportPDF);
   await download(2024);
   state={};await show(heading+
    '<button role=combobox aria-label="Calendar Year" aria-controls="list" aria-expanded="true">2023</button>'+
    '<div id=list role=listbox><div role=option>2023</div><div id=target role=option>2024</div></div>'+
    '<script>document.getElementById("target").addEventListener("click",()=>{document.querySelector("button").innerText="2024";document.getElementById("list").hidden=true})</script>'+exportPDF);
   assert.equal(await step(),'progress');await download(2024);
   assert.equal(requests.length,4);
   console.log('PASS AIS → Reports → Foreign Assets Information, exact CY, repeat with fresh year, labelled listbox and one PDF per request');
   for(const [prefix,expected] of [['<button>Login</button>','signin'],['<input type=password>','signin'],
    ['<button>Confirm download</button>','consent'],['<button>OK</button>','consent'],
    ['<dialog open>Action needed</dialog>','consent'],['<p>Permission Denied!!</p>','denied']]){
     state={};await show(prefix+ready);assert.equal(await step(),expected);
   }
   for(const bad of [
     ready.replace('Calendar Year (C.Y.)','Financial Year'),ready.replace('Calendar Year (C.Y.)','Assessment Year'),
     ready.replace('Calendar Year (C.Y.)','Year'),ready.replace('2024','2024-25'),
     ready.replace('2023','2024'),
     ready.replace('<select','<select disabled'),ready.replace('<select','<select onchange="document.title+=1"'),
     '<form>'+ready+'</form>',ready+current,ready+heading,ready+exportPDF,
     ready.replace('Download PDF','Download'),ready.replace('Download PDF','Download AIS PDF'),
     ready.replace('Download PDF','Submit feedback'),ready.replace('/fai.pdf','/confirm'),
     ready.replace('/fai.pdf','/report-2023.pdf'),ready.replace('/fai.pdf','/report.zip'),
     ready.replace('/fai.pdf','/ais.pdf'),ready.replace('/fai.pdf','https://ais.insight.gov.in.evil.invalid/report.pdf'),
     ready.replace('/fai.pdf',other+'report.pdf'),ready.replace('/fai.pdf','/email/report.pdf'),
     heading+current+'<button type=submit>Download PDF</button>',
     ready+'<a href="/other.pdf">Download Annual Information Statement</a>',
     ready+'<h2>Annual Information Statement</h2>',
     heading+current+'<section><h2>Tax credits</h2>'+exportPDF+'</section>',
     ready+'<h2>Another report</h2>'
   ]){
     state={};await show(bad);assert.equal(await step(),'manual',bad);
     assert.equal(await p.title(),'');
   }
   state={};await show(ready.replace('2024','2025'));
   assert.equal(await step(),'waiting');assert.equal(await step(),'unlisted');
   state={};await show(ready,other);assert.equal(await step(),'manual');
   await show(ready,home);assert.equal(await step(),'waiting');
   await show(ready);
   for(const y of [2020,2026,2024.1,null,'2024'])assert.equal(await step(y),'manual');
   assert.equal(await step(2024,'ais'),'manual');
   state={};await show(heading+year+exportPDF);assert.equal(await step(),'progress');
   await p.locator('select').selectOption({index:0});assert.equal(await step(),'manual');
   assert.equal(requests.length,4);assert.deepEqual(invalid,[]);
   console.log('PASS login, consent, ambiguous years, drift, unrelated reports, submissions, wrong origins and denied access paused');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
