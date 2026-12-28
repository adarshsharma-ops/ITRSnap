'use strict';
// No network or account. Only synthetic pages and mock attachment responses.
const assert=require('node:assert/strict');
const {launchBrowser,helpers}=require('../portal/start.cjs');
const {newSequence}=require('../portal/reports.cjs');
const {filedStep}=require('../portal/filed.cjs');
const home='https://eportal.incometax.gov.in/';
const auth='<span>Log out</span>',heading='<h1>View Filed Returns</h1>';
const link='<a href="return.pdf">Download complete ITR PDF</a>';
const card=(year,action=link)=>'<article><div>'+year+'</div> '+action+'</article>';
const current=card('AY 2026-27');
const earlier=card('AY 2025-26','<a href="wrong.pdf">Download ITR PDF</a>');
async function main(){
 const browser=await launchBrowser(undefined,true);
 try{
   const ctx=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:true});
   let content;
   const fetched=[],bad=[];
   const other='https://ais.insight.gov.in/';
   await ctx.route('**/*',route=>{
     const req=route.request(),url=req.url();
     if(req.method()==='GET'&&(url===home||url===other))
       return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><link rel=icon href="data:,">'+content});
     if(req.method()==='GET'&&url===home+'return.pdf'){
       fetched.push(url);
       return route.fulfill({contentType:'application/pdf',headers:{'Content-Disposition':'attachment; filename="return.pdf"'},body:'%PDF-1.4\n%%EOF'});
     }
     if(req.method()==='GET'&&url===home+'return.json'){
       fetched.push(url);
       return route.fulfill({contentType:'application/json',headers:{'Content-Disposition':'attachment; filename="return.json"'},body:'{}'});
     }
     bad.push(url);return route.abort();
   });
   const p=await ctx.newPage();
   p.setDefaultTimeout(2200);
   let progress={};
   const step=(fy=2025,kind='filed')=>filedStep(p,kind,{...helpers,fy},progress);
   const show=async(html,url=home)=>{content=html;await p.goto(url)};
   const download=async fy=>{
     const file=p.waitForEvent('download').catch(()=>null);
     assert.equal(await step(fy),'requested');
     assert.equal((await file).suggestedFilename(),'return.pdf');
     assert.equal(await step(fy),'waiting');
   };
   await show(auth+'<button onmouseenter="document.querySelector(\'#returns\').hidden=false">e-File</button>'+
    '<button id=returns hidden onmouseenter="document.querySelector(\'#history\').hidden=false">Income Tax Returns</button>'+
    '<button hidden id=history onclick="document.title+=1">View Filed Returns</button>');
   for(let i=0;i<3;i++)assert.equal(await step(),'progress');
   assert.equal(await step(),'waiting');assert.equal(await p.title(),'1');
   await show(auth+heading+earlier+current);
   await download(2025);
   progress={};
   await show(auth+heading+'<table><tr><td>Assessment Year</td><td>2022–2023</td>'+
    '<td><a href="ack.pdf">Download ITR-V</a><button>Download JSON</button><a href="return.pdf">Download ITR</a></td></tr></table>');
   await download(2021);
   assert.equal(fetched.length,2);
   console.log('PASS history menu, scoped AY card and table, signed-in session and single PDF request');
   const attempt='<button onclick="document.title+=1">Download ITR PDF</button>';
   for(const [row,expected='manual'] of [
     [current+current],[current+card('A.Y. 2026-27','')],[earlier],[card('FY 2026-27')],[card('2026-27')],
     [card('AY 2026–27 FY 2025–26')],[card('AY 2026-27 Revised return')],[card('AY 2026-27 u/s 139(5)')],
     [card('AY 2026-27',attempt+link)],[card('AY 2026-27','<form>'+attempt+'</form>')],
     [card('AY 2026-27','<a href="itr-v.pdf">Download ITR PDF</a>')],
     [card('AY 2026-27','<a href="ack.pdf">Download ITR PDF</a>')],
     [card('AY 2026-27','<a href="return.pdf" download="return.zip">Download ITR PDF</a>')],
     [current+'<input autocomplete=username>','signin'],
     [card('AY 2026-27','<a href="return.json">Download ITR PDF</a>')],
     [card('AY 2026-27','<a href="https://ais.insight.gov.in/file.pdf">Download ITR PDF</a>')],
     [card('AY 2026-27','<a href="https://example.invalid/file.pdf">Download ITR PDF</a>')],
     [card('AY 2026-27','<a href="return.pdf">Download Form</a>')],
     [card('AY 2026-27','<a href="ack.pdf">Download ITR-V</a>')],
     [card('AY 2026-27','<button aria-label="Verify return">Download ITR PDF</button>')],
     [card('<span hidden>AY 2026-27</span>',attempt)],
     [heading+current],[current+'<input type=password>','signin'],[current+'<button>I agree</button>','consent'],
     [current+'<div role=dialog>Action needed</div>'],[current+'<p>Permission Denied!!</p>','denied']
   ]){
     progress={};await show(auth+heading+row);assert.equal(await step(),expected,row);assert.equal(await p.title(),'');
   }
   progress={};await show(heading+current);assert.equal(await step(),'waiting');
   await show(auth+heading+current,other);assert.equal(await step(),'manual');
   await show(auth+heading+current);
   for(const fy of [2020,2026,'2025',null])assert.equal(await step(fy),'manual');
   assert.equal(await step(2025,'ais'),'manual');
   assert.equal(fetched.length,2);assert.deepEqual(bad,[]);
   console.log('PASS wrong or ambiguous years, revisions, consent, denied access, unsupported actions and origins paused');
   const uploaded=(label='Download JSON',url='return.json',attrs='')=>'<a href="'+url+'" '+attrs+'>'+label+'</a>';
   const request=async(key,action,ext)=>{
     const queue=newSequence();
     await show(auth+heading+card('AY 2025-26',uploaded('Download JSON','wrong.json'))+card('AY 2026-27',action));
     const file=p.waitForEvent('download').catch(()=>null);
     assert.equal(await queue.step(ctx,'tax',key,helpers),'requested');
     assert.equal((await file).suggestedFilename(),'return.'+ext);
     const job=queue.record(p);
     assert.equal(queue.receive(job),key);
     assert.equal(queue.receive(job),'');
   };
   await request('filed',link+uploaded(),'pdf');
   for(const label of ['Download JSON','Download uploaded JSON','Download ITR JSON'])
     await request('filed-2025',link+uploaded(label),'json');
   await request('filed-2025',link+'<button disabled>Download JSON</button>','pdf');
   await request('filed-2025',link+uploaded('Download pre-filled JSON','prefill.json'),'pdf');
   await request('filed-2025',link,'pdf');
   assert.equal(fetched.length,9);
   console.log('PASS multi-year JSON preference, unchanged single-year PDF, fallback and year-specific queue identity');
   for(const row of [
     card('AY 2026-27',uploaded()+uploaded('Download ITR JSON')+link),
     card('AY 2026-27',uploaded())+current,
     card('AY 2026-27 revised u/s 139(5)',uploaded()),
     card('AY 2026-27 AY 2025-26',uploaded()),
     card('AY 2026-27','<form><button>Download JSON</button></form>'),
     card('AY 2026-27',uploaded('Download JSON','return.json','download="prefilled.json"')),
     card('AY 2026-27',uploaded('Download JSON','return.json','title="Download pre-filled data"')),
     card('AY 2026-27',uploaded('Download JSON','return.json','aria-label="Download ITR-V"')),
     card('AY 2026-27',uploaded('Download JSON','return.json','download="return.pdf"')),
     ...['pre%20fill.json','return.json?type=pre_filled','return.pdf','return.json?ay=2024-25','return.json?type=ack',
        'https://example.invalid/return.json','draft.json','return.json?type=revised'].map(url=>
       card('AY 2026-27',uploaded('Download JSON',url)+link))
   ]){
     progress={preferJson:true};
     await show(auth+heading+row);
     assert.equal(await step(),'manual',row);
   }
   assert.equal(fetched.length,9);assert.deepEqual(bad,[]);
   console.log('PASS prefill, conflicting JSON metadata, other years, revisions and ambiguous actions paused');
 }finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1});
