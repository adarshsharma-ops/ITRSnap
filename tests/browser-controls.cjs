'use strict';
// Synthetic pages and attachments only. Inject the same DOM script used in the regular browser.
const assert=require('node:assert/strict');
const path=require('node:path');
const {launchBrowser}=require('../portal/start.cjs');
const portal='https://eportal.incometax.gov.in/',ais='https://ais.insight.gov.in/';
const outside='https://eportal.incometax.gov.in.example.invalid/';
const homepage='https://www.incometax.gov.in/',insecure='http://eportal.incometax.gov.in/',otherPort='https://eportal.incometax.gov.in:8443/';
const auth='<span>Log out</span>',history='<h1>View Filed Returns</h1>';
const heading='<h1>Foreign Assets Information</h1>';
const json='<a href="return.json">Download uploaded JSON</a>';
const card=(ay,actions=json,style='')=>'<article style="'+style+'">AY '+ay+' '+actions+'</article>';
const assessment=[2026,2025,2024,2023,2022],calendar=[2025,2024,2023,2022];
const filedName=year=>'filed-'+year+(year===2023?'.pdf':'.json');
const exchangeName=year=>'exchange-'+year+'.pdf';
const expected=[...assessment.map(filedName),...calendar.map(exchangeName)];
const select=years=>'<select aria-label="Calendar Year (C.Y.)">'+
 years.map(y=>'<option>'+y+'</option>').join('')+'</select>';
const pdf='<a id="export" href="exchange-2025.pdf">Download PDF</a>';

async function main(){
 const browser=await launchBrowser(undefined,true);
 try{
   const ctx=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:true});
   let html;
   const files=new Map([...assessment.map(y=>[portal+filedName(y),filedName(y)]),
     ...calendar.map(y=>[ais+exchangeName(y),exchangeName(y)])]);
   const requests=[],errors=[];
   await ctx.route('**/*',route=>{
     const req=route.request(),url=req.url();
     if(req.method()==='GET'&&[portal,ais,outside,homepage,insecure,otherPort].includes(url))
       return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><link rel="icon" href="data:,">'+html});
     if(req.method()==='GET'&&files.has(url)){
       const name=files.get(url);
       requests.push(name);
       return route.fulfill({contentType:'application/octet-stream',headers:{'Content-Disposition':'attachment; filename="'+name+'"'},
         body:name.endsWith('.json')?'{}':'%PDF-1.4\n%%EOF'});
     }
     errors.push(req.method()+' '+url);
     return route.abort();
   });
   const page=await ctx.newPage();
   page.setDefaultTimeout(4000);
   page.on('pageerror',error=>errors.push(error.message));
   async function show(url,body){
     html=body;
     await page.goto(url);
     await page.addScriptTag({path:path.resolve(__dirname,'../browser-helper/controls.js')});
     await page.evaluate(()=>{
       window.actions=[];
       for(const type of ['click','change','submit']){
         document.addEventListener(type,e=>window.actions.push([type,e.target.innerText||e.target.value]),true);
       }
     });
   }
   // Each job keeps its state across polls, with a fresh object for the next year.
   async function steps(kind,year,...expectedSteps){
     const results=await page.evaluate(({kind,year,count})=>{
       const state={};
       return Array.from({length:count},()=>{
         const result=window.itrSnapStep(kind,year,state);
         if(typeof result!=='string')throw Error('Expected a synchronous status string');
         return result;
       });
     },{kind,year,count:expectedSteps.length});
     assert.deepEqual(results,expectedSteps,kind+' '+year+' on '+page.url()+' '+html);
   }
   async function download(kind,year,name,...preparation){
     const [file]=await Promise.all([page.waitForEvent('download'),steps(kind,year,...preparation,'requested','waiting')]);
     assert.equal(file.suggestedFilename(),name);
     assert.equal(await file.failure(),null);
   }
   async function paused(url,body,kind,year,...statuses){
     await show(url,body);
     await steps(kind,year,...statuses);
     assert.deepEqual(await page.evaluate(()=>window.actions),[],body);
     assert.equal(page.url(),url);
   }

   const dashboard='<p>Dashboard</p><a href="history">View Filed Returns</a>';
   for(const [url,body,expectedStatus] of [
     [homepage,'<button>Login</button>','signin'],[homepage,dashboard,'waiting'],
     [outside,dashboard,'review'],[ais,dashboard,'review'],[insecure,dashboard,'review'],
     [otherPort,dashboard,'review'],[portal,'<h1>Dashboard</h1>','waiting'],
     [portal,'<a href="history">View Filed Returns</a>','waiting'],
     [portal,'<p hidden>Dashboard</p><button>e-File</button>','waiting'],
     [portal,auth+'<button disabled>e-File</button>','waiting'],
     [portal,auth+'<div hidden><button>e-File</button></div>','waiting'],
     [portal,dashboard+dashboard,'waiting'],[portal,auth+history+history,'waiting'],
     [portal,auth+history+card('2026-27'),'signed'],
     [portal,auth+'<button>e-File</button>','signed'],
     [portal,'<span>Last login</span><button>AIS</button>','signed'],
     [portal,dashboard,'signed'],[portal,dashboard+'<input type=password>','signin'],
     [portal,dashboard+'<input autocomplete=username>','signin'],
     [portal,dashboard+'<input autocomplete=one-time-code>','signin'],
     [portal,dashboard+'<input id=otpCode>','signin'],
     [portal,dashboard+'<h2>OTP verification</h2>','signin'],
     [portal,dashboard+'<dialog open>Confirm</dialog>','consent'],
     [portal,dashboard+'<div role=progressbar>Loading</div>','waiting'],
     [portal,dashboard+'<h1>Permission Denied!!</h1>','denied']
   ]){
     await show(url,body);
     const probe=await page.evaluate(()=>{
       let reads=0;
       Object.defineProperty(HTMLInputElement.prototype,'value',{get(){reads++;return ''}});
       const status=window.itrSnapDashboard();
       return {status,reads,actions:window.actions};
     });
     assert.deepEqual(probe,{status:expectedStatus,reads:0,actions:[]},url+' '+body);
     assert.equal(page.url(),url);
   }
   await show(portal,dashboard);
   assert.equal(await page.evaluate(()=>{
     Object.defineProperty(document,'visibilityState',{value:'hidden'});
     return window.itrSnapDashboard();
   }),'waiting');
   await show(portal,'<iframe></iframe>');
   html=dashboard;
   const child=page.frames()[1];
   await child.goto(portal);
   await child.addScriptTag({path:path.resolve(__dirname,'../browser-helper/controls.js')});
   assert.equal(await child.evaluate(()=>window.itrSnapDashboard()),'review');
   assert.deepEqual(requests,[]);
   console.log('PASS read-only dashboard detection, login and OTP waits, permission gates, public home, frames and origin checks');

   await show(portal,auth+'<button onmouseenter="document.getElementById(\'returns\').hidden=false">e-File</button>'+
     '<button hidden id=returns onmouseenter="document.getElementById(\'history\').hidden=false">Income Tax Returns</button>'+
     '<button hidden id=history>View Filed Returns</button>');
   await steps('filed',2026,'progress','progress','progress','waiting');
   assert.deepEqual(await page.evaluate(()=>window.actions),[['click','View Filed Returns']]);

   // Shuffled cards include an older year, an unrelated export and a PDF fallback.
   await show(portal,auth+history+[2024,2023,2026,2021,2025,2022].map(year=>
     card(year+'-'+String(year+1).slice(-2),'<a href="ack.pdf">Download ITR-V</a> '+
       '<a href="filed-'+year+'.pdf">Download complete ITR PDF</a> '+
       (year===2023?'':'<a href="filed-'+year+'.json">Download uploaded JSON</a>'),
       year===2022?'margin-top:140vh':'')).join(''));
   for(const year of assessment){
     // The last target requires scrolling and a second visibility check.
     await download('filed',year,filedName(year),...(year===2022?['progress']:[]));
   }
   assert.deepEqual(requests,assessment.map(filedName));
   console.log('PASS visible e-File menu, five exact assessment years, uploaded JSON preference and PDF fallback');

   await show(portal,auth+'<button>Annual Information Statement (AIS)</button>');
   await steps('exchange',2025,'handoff');
   assert.deepEqual(await page.evaluate(()=>window.actions),[['click','Annual Information Statement (AIS)']]);
   await show(ais,'<h1>Compliance Portal</h1><button onclick="document.getElementById(\'report\').hidden=false">Reports</button>'+
     '<button id=report hidden>Foreign Assets Information</button>');
   await steps('exchange',2025,'progress','progress','waiting');
   assert.deepEqual(await page.evaluate(()=>window.actions),[['click','Reports'],['click','Foreign Assets Information']]);
   await show(ais,heading+select([2023,2025,2022,2024])+pdf.replace('2025','2023')+
     '<script>document.querySelector("select").addEventListener("change",function(){'+
     'document.getElementById("export").href="exchange-"+this.value+".pdf"})</script>');
   for(const year of calendar.slice(0,-1)){
     await download('exchange',year,exchangeName(year),'progress','progress');
     assert.equal(await page.locator('select').inputValue(),String(year));
   }
   await show(ais,heading+
     '<button role=combobox aria-label="Calendar Year" aria-controls=list aria-expanded=true>2023</button>'+
     '<div id=list role=listbox><div role=option>2023</div><div id=target role=option>2022</div></div>'+
     pdf.replace('2025','2023')+
     '<script>document.getElementById("target").addEventListener("click",function(){'+
     'document.querySelector("button").innerText=this.innerText;document.getElementById("list").hidden=true;'+
     'document.getElementById("export").href="exchange-"+this.innerText+".pdf"})</script>');
   await download('exchange',2022,exchangeName(2022),'progress','progress');
   assert.equal(await page.getByRole('combobox').innerText(),'2022');
   assert.deepEqual(requests,expected);
   console.log('PASS AIS handoff and Reports menu, verified calendar selection and one foreign asset PDF per year');

   const row=card('2026-27'),ready=auth+history+row;
   const current=select([2025,2024]),report=heading+current+pdf;
   for(const [prefix,reason] of [
     ['<p>Permission Denied!!</p>','denied'],['<input type=password>','signin'],
     ['<input autocomplete=one-time-code>','signin'],['<button>Login</button>','signin'],
     ['<button>I agree</button>','consent'],['<dialog open>Proceed</dialog>','consent']
   ]){
     await paused(portal,prefix+ready,'filed',2026,reason);
     await paused(ais,prefix+report,'exchange',2025,reason);
   }
   await paused(outside,ready,'filed',2026,'review');
   await paused(outside,report,'exchange',2025,'review');
   await paused(portal,history+row,'filed',2026,'waiting');
   for(const bad of [
     row+'<div style="position:fixed;inset:0"></div>',row+row,card('2026-27 Revised return'),card('2026-27 u/s 139(5)'),card('2025-26'),
     card('2026-27 FY 2025-26'),card('2026-27',json+json),
     card('2026-27','<button disabled>Download JSON</button>'),card('2026-27','<form>'+json+'</form>'),
     card('2026-27','<a href="ack.pdf">Download ITR-V</a>'),
     ...['prefill.json','filed-2024.json','return.json?ay=2024-25',outside+'return.json'].map(href=>
       card('2026-27',json.replace('return.json',href)))
   ])await paused(portal,auth+history+bad,'filed',2026,'review');
   await paused(portal,ready,'filed',2021,'review');
   await paused(ais,report,'exchange',2026,'review');
   await paused(ais,heading+select([2023,2024])+pdf,'exchange',2025,'waiting','unlisted');
   for(const bad of [
     current+current,select([2025,2025]),current.replace('Calendar','Financial'),
     current.replace('<select','<select disabled'),'<form>'+current+'</form>'
   ])await paused(ais,heading+bad+pdf,'exchange',2025,'review');
   await show(ais,heading+select([2023,2025])+pdf+
     '<script>document.querySelector("select").addEventListener("change",()=>{'+
     'document.body.insertAdjacentHTML("beforeend","<button>Proceed</button>")})</script>');
   await steps('exchange',2025,'progress','consent');
   assert.deepEqual(await page.evaluate(()=>window.actions.map(([type])=>type)),['change']);
   await paused(ais,report+'<button>Download AIS PDF</button>','exchange',2025,'review');
   await paused(ais,report.replace('exchange-2025.pdf','exchange-2024.pdf'),'exchange',2025,'progress','review');
   assert.deepEqual(requests,expected);
   assert.deepEqual(errors,[]);
   console.log('PASS login, consent, denied access, wrong origins, revisions, ambiguous controls and mismatched or unavailable years');
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
