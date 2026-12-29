'use strict';
// Exercise the browser handoff without installing anything or contacting a store.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {launchBrowser}=require('../portal/start.cjs');
const {launchPage}=require('../portal/handoff.cjs');
const {listing,browserFor}=require('../portal/stores.cjs');
const chrome='Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36';
const edge=chrome+' Edg/130.0.0.0';
const ids={chrome:'ndfppfkffojlgjkpjapikgpooieklffo',edge:'ijklmnop'.repeat(4)};
// Exercise the future published build in a disposable directory. No runtime
// argument, page content, environment variable or app setting enables a link.
function preview(edit){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'itrsnap-store-'));
 try{
   const source=fs.readFileSync(require.resolve('../portal/stores.cjs'),'utf8');
   fs.writeFileSync(path.join(dir,'stores.cjs'),edit(source));
   fs.copyFileSync(require.resolve('../portal/handoff.cjs'),path.join(dir,'handoff.cjs'));
   return require(path.join(dir,'handoff.cjs')).launchPage;
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
(async()=>{
 // Run all publication states even after the production Chrome switch changes.
 const states=(chrome,edge)=>source=>source.replace(
   /chrome:(?:false|true),edge:(?:false|true)/,
   'chrome:'+chrome+',edge:'+edge);
 const pending=preview(states(false,false));
 const chromeOnly=preview(states(true,false));
 const future=preview(source=>states(true,true)(source.replace("edge:''","edge:'"+ids.edge+"'")));
 assert.deepEqual(chromeOnly(chrome),future(chrome));
 assert.deepEqual(chromeOnly(edge),pending(edge));
 assert.equal(browserFor(chrome),'chrome');
 assert.equal(browserFor(edge),'edge');
 for(const agent of ['Mozilla Safari/605',chrome+' OPR/124','Android '+edge,undefined]){
   assert.equal(browserFor(agent),'');
   assert.doesNotMatch(future(agent).html,/href=|<script/);
 }
 for(const id of ['https://example.invalid','z'.repeat(32),ids.chrome+'#foo',ids.chrome+'/path']){
   assert.throws(()=>preview(source=>source.replace(ids.chrome,id)),/Invalid ITRSnap store ID/);
 }
 assert.throws(()=>preview(states(false,true)),/Invalid ITRSnap store ID/);
 assert.equal(listing('toString'),null);
 for(const agent of [chrome,edge]){
   const previewPage=pending(agent);
   // Actual app callers cannot inject a store ID or override publication.
   const current=launchPage(agent,ids);
   const linked=listing(browserFor(agent));
   if(agent===edge)assert.equal(linked,null);
   assert.deepEqual(current,linked?chromeOnly(agent):previewPage);
   if(linked)assert.equal(linked.url,'https://chromewebstore.google.com/detail/'+ids.chrome);
   assert.doesNotMatch(previewPage.html,/href=|<script|Developer mode/);
   assert.doesNotMatch(previewPage.policy,/script-src/);
   assert.ok(!previewPage.html.includes(ids.chrome));
   assert.match(previewPage.html,agent===chrome?/awaiting review and manual publication/:/no link to Microsoft Edge/);
   assert.match(previewPage.html,/refresh this tab once/);
 }
 const browser=await launchBrowser(undefined,true);
 try{
   const ctx=await browser.newContext({offline:true});
   const address='http://127.0.0.1:42001/itrsnap-handoff-v1';
   const ticket='#'+'f'.repeat(64);
   for(const [agent,domain,id] of [[chrome,'chromewebstore.google.com',ids.chrome],[edge,'microsoftedge.microsoft.com',ids.edge]]){
     const tab=await ctx.newPage();
     const errors=[];
     let loads=0;
     tab.setDefaultTimeout(5000);
     tab.on('pageerror',err=>errors.push(err.message));
     tab.on('console',line=>{if(line.type()==='error')errors.push(line.text())});
     await tab.route('**/*',route=>{
       if(route.request().url()!==address){errors.push('Unexpected navigation');return route.abort()}
       const {html,policy}=future(agent);
       loads++;
       return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':policy},body:html});
     });
     await tab.goto(address+ticket);
     const link=tab.locator('#store');
     assert.equal(await tab.locator('a').count(),1);
     assert.equal(await link.getAttribute('href'),'https://'+domain+(agent===chrome?'/detail/':'/addons/detail/')+id);
     assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
     assert.equal(await link.getAttribute('target'),'_blank');
     // Simulate returning to the tab after an explicit action. Prevent
     // store navigation so the test never sends a network request.
     await tab.evaluate(()=>{
       window.awayAndBack=()=>{
         for(const hidden of [true,false]){
           Object.defineProperty(document,'hidden',{value:hidden,configurable:true});
           document.dispatchEvent(new Event('visibilitychange'));
         }
       };
       window.awayAndBack();
       document.querySelector('#store').addEventListener('click',e=>e.preventDefault());
     });
     assert.equal(loads,1);
     await link.click();
     const reloaded=tab.waitForEvent('load');
     await tab.evaluate(()=>window.awayAndBack());
     await reloaded;
     assert.equal(loads,2);
     assert.equal(tab.url(),address+ticket);
     await tab.evaluate(()=>document.documentElement.setAttribute('data-itrsnap-connected',''));
     assert.equal(await link.isVisible(),false);
     assert.equal(await tab.locator('.linked').isVisible(),true);
     assert.deepEqual(errors,[]);
     await tab.close();
   }
   console.log('PASS submitted Chrome ID, pending and published configurations, store links, no external request, one local retry on return and setup hidden once connected');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
