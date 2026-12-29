'use strict';
// Synthetic events and timers only. No live browser, portal, or disk downloads.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const script=require('node:fs').readFileSync(require.resolve('../browser-helper/route.js'),'utf8');
const tax='https://eportal.incometax.gov.in',ais='https://ais.insight.gov.in';
const code='0123456789abcdef',folder='ITRSnap-'+code+'/';
const filed={kind:'filed',year:2026,format:'json'},asset={kind:'exchange',year:2025,format:'pdf'};
function mock(){
 let now=1_800_000_000_000;
 const timers=new Map();
 const events=[];
 function event(){
   const listeners=new Set();
   events.push(listeners);
   return {addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn),
     fire(...args){for(const fn of listeners)fn(...args)}};
 }
 const downloads={onDeterminingFilename:event(),onChanged:event(),onErased:event()};
 const permissions={onRemoved:event()};
 const ctx={URL,chrome:{downloads,permissions},Date:class extends Date{static now(){return now}},
   setTimeout(fn,ms){timers.set(fn,now+ms);return fn},clearTimeout(fn){timers.delete(fn)}};
 vm.runInNewContext(script,ctx);
 function item(overrides={}){
   return {id:7,startTime:new Date(now).toISOString(),url:tax+'/itr-2026.json',finalUrl:tax+'/itr-2026.json',
     referrer:tax+'/history',filename:'itr-2026.json',mime:'application/json',danger:'safe',state:'in_progress',...overrides};
 }
 function determine(overrides={}){
   let result,calls=0;
   downloads.onDeterminingFilename.fire(item(overrides),suggestion=>{
     calls++;
     if(suggestion)result={...suggestion};
   });
   assert.equal(calls,1,'every browser download must be released exactly once');
   return result;
 }
 function changed(fields,id=7){downloads.onChanged.fire({id,...fields})}
 function save(path,id=7){
   changed({filename:{current:path}},id);
   changed({state:{current:'complete'}},id);
 }
 function advance(ms){
   now+=ms;
   for(const [fn,end] of timers)if(end<=now)fn();
 }
 function clean(){assert.ok(events.every(set=>!set.size));assert.equal(timers.size,0)}
 return {api:ctx.itrSnapRouting,downloads,permissions,determine,changed,save,advance,clean,item};
}
test('only exact anonymous folder codes and valid portal plans can arm a route',async()=>{
 const x=mock();
 for(const bad of [null,1,[code],code.toUpperCase(),' '+code,code+'\n',code+'0',code.slice(1),'../'+code,'ITRSnap-'+code]){
   assert.equal(x.api.valid(bad),false);assert.throws(()=>x.api.create(bad));
 }
 x.clean();assert.equal(x.api.valid(code),true);
 const router=x.api.create(code);
 assert.equal(x.determine(),undefined);
 for(const args of [[filed,ais],[asset,tax],[filed,tax+'/'],[filed,tax+'.invalid'],[filed,tax,ais+'/fake'],
   [asset,ais,'bad url'],[{...filed,year:2021},tax],[{...asset,year:2026},ais],[{...asset,format:'json'},ais],
   [{...filed,kind:'prefill'},tax],[{...filed,format:'zip'},tax]]){
   assert.equal(router.arm(...args),false);assert.equal(x.determine(),undefined);
   assert.equal(await router.wait(),'failed');
 }
 router.close();x.clean();
});
test('all nine direct reports are unique, wait for completion and allow the browser to avoid collisions',async()=>{
 const x=mock(),router=x.api.create(code);
 let id=0;
 for(const source of [filed,asset]){
   for(let year=source.year;year>=2022;year--){
     const isReturn=source.kind==='filed';
     const format=isReturn&&year!==2024?'json':'pdf';
     const origin=isReturn?tax:ais,base=(isReturn?'itr-':'asset-')+year;
     const filename=base+'.'+format,url=origin+'/'+filename;
     assert.equal(router.arm({...source,year,format},origin,url+'#link'),true);
     const entry={id:++id,url,finalUrl:url,referrer:origin+'/',filename,mime:'application/octet-stream'};
     const name=(isReturn?'itr-':'fai-')+year;
     assert.deepEqual(x.determine(entry),{filename:folder+name+'.'+format,conflictAction:'uniquify'});
     assert.equal(x.determine({...entry,id:100+id}),undefined);
     x.save('/unrelated.pdf',id+50);
     const actual=folder+name+'.'+format;
     x.save(id%2?'/tmp/downloads/'+actual:'C:\\Downloads\\'+actual.replaceAll('/','\\'),id);
     assert.equal(await router.wait(),'saved'); // Even if completion preceded wait().
     assert.equal(x.determine(entry),undefined);
   }
 }
 assert.equal(id,9);router.close();x.clean();
});
test('stale, unrelated, unsafe and conflicting exports retain the browser defaults',async()=>{
 const x=mock(),router=x.api.create(code);
 const stale=x.item();x.advance(1);
 assert.equal(router.arm(filed,tax,tax+'/itr-2026.json'),true);
 const spoof='https://eportal.incometax.gov.in.invalid/itr-2026.json';
 for(const bad of [stale,{id:-1},{state:'complete'},{startTime:'?'},{byExtensionId:'other'},{incognito:true},
   {danger:'file'},{error:'FILE_BLOCKED'},{url:tax+'/different.json'},{url:spoof},{url:'file:///itr-2026.json'},
   {finalUrl:spoof},{finalUrl:'blob:'+spoof},{finalUrl:'http://eportal.incometax.gov.in/itr-2026.json'},
   {finalUrl:Object.assign(new URL(tax),{username:'user'}).href},{referrer:spoof},{referrer:ais},{referrer:'bad'},
   {filename:'itr-2026.json.exe'},{filename:'itr-2026.pdf',mime:'application/pdf'},{filename:'ITR-V.json'},
   {filename:'acknowledgement.json'},{filename:'pre-filled.json'},{filename:'ITR_AY_2025.json'},
   {mime:'text/html'},{mime:'application/pdf'},{mime:'application/x-msdownload'}])assert.equal(x.determine(bad),undefined);
 assert.ok(x.determine());x.save('/Downloads/'+folder+'itr-2026.json');
 assert.equal(await router.wait(),'saved');router.close();x.clean();
});
test('button downloads need matching portal, report hints and suffix, including blob exports without a referrer',async()=>{
 const x=mock(),router=x.api.create(code);
 assert.ok(router.arm(asset,ais));
 const blob='blob:'+ais+'/random-id';
 const report={url:blob,finalUrl:blob,referrer:'',filename:'FAI_2025.PDF',mime:'application/pdf'};
 for(const wrong of [{url:'blob:'+tax+'/random-id'},{filename:'invoice.pdf'},{filename:'ITR.pdf'},
   {filename:'FAI-2024.pdf'},{filename:'FAI.json',mime:'application/json'},{filename:'FAI.pdf.exe'}]){
   assert.equal(x.determine({...report,...wrong}),undefined);
 }
 assert.deepEqual(x.determine(report),{filename:folder+'fai-2025.pdf',conflictAction:'uniquify'});
 x.save('/Downloads/'+folder+'fai-2025.pdf');
 assert.equal(await router.wait(),'saved');router.close();x.clean();
});
test('a redirect, changed destination, missing path, erasure, interruption or expiry never marks a report saved',async()=>{
 for(const mode of ['redirect','different','collision','missing','erased','interrupted','expiry','cancel','close','permission']){
   const x=mock(),router=x.api.create(code);assert.ok(router.arm(filed,tax));
   assert.ok(x.determine());
   const result=router.wait();
   x.changed({filename:{current:'/Downloads/'+folder+'itr-2026.json'}},mode==='missing'?20:7);
   if(mode==='redirect')x.changed({finalUrl:{current:'https://other.invalid/report.json'}});
   if(mode==='different')x.changed({filename:{current:'/Downloads/ITRSnap-0000000000000000/itr-2026.json'}});
   if(mode==='collision')x.changed({filename:{current:'/Downloads/'+folder+'itr-2026 (1).json'}});
   if(mode==='erased')x.downloads.onErased.fire(7);
   if(mode==='interrupted')x.changed({state:{current:'interrupted'}});
   if(mode==='expiry')x.advance(75000);
   if(mode==='cancel')router.cancel();
   if(mode==='close')router.close();
   if(mode==='permission')x.permissions.onRemoved.fire({permissions:['downloads']});
   x.changed({state:{current:'complete'}});
   assert.equal(await result,'failed',mode);
   if(mode==='permission'||mode==='close'){x.clean();assert.equal(router.arm(filed,tax),false)}
   router.close();x.clean();
 }
});
test('rearming retires stale requests, ignores unrelated permission events and cleans up partial listener setup',async()=>{
 const x=mock(),router=x.api.create(code);
 assert.ok(router.arm(filed,tax));const pending=router.wait();
 router.cancel();assert.equal(await pending,'failed');assert.equal(x.determine(),undefined);
 assert.ok(router.arm(filed,tax));const stale=router.wait();
 assert.ok(router.arm(filed,tax));assert.equal(await stale,'failed');
 x.permissions.onRemoved.fire({origins:[ais+'/*']});
 x.advance(75000);assert.equal(await router.wait(),'failed');assert.equal(x.determine(),undefined);
 assert.ok(router.arm(filed,tax));assert.ok(x.determine());x.save('/Downloads/'+folder+'itr-2026.json');
 assert.equal(await router.wait(),'saved');
 router.close();x.clean();
 x.downloads.onChanged.addListener=()=>{throw Error('access denied')};
 assert.throws(()=>x.api.create(code));x.clean();
});
