'use strict';
// Offline app and desktop inbox. Only this test's temporary synthetic reports
// are accessible to the native binding. Use real sandboxed browser file handles.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os'),path=require('node:path');
const {install,launchBrowser}=require('../portal/start.cjs');
(async()=>{
 const browser=await launchBrowser(undefined,true);
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'itrsnap-receive-'));
 try{
  const url='https://itrsnap.test/';
  const ctx=await browser.newContext({offline:true});
  const app=await ctx.newPage(),opens=[],errors=[];
  app.setDefaultTimeout(8000);
  app.on('pageerror',e=>errors.push(e.message));
  let automatic;
  const close=await install(browser,app,url,id=>opens.push(id),root,async address=>{
   if(!automatic)throw Error('No automatic launch in the manual test');
   await automatic(address);
  });
  // File origins lack OPFS in Chromium. Serve the same bundle from a
  // synthetic secure origin without a server or any network requests.
  await app.route(url,route=>route.fulfill({path:path.resolve(__dirname,'../ITRSnap.html'),contentType:'text/html'}));
  await app.goto(url);
  await app.evaluate(()=>{
   const interval=window.setInterval;
   window.setInterval=(fn,ms)=>interval(fn,ms===1500?120:ms);
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async code=>{window.copied=code}}});
  });
  const click=key=>app.locator('[data-action="'+key+'"]').first().click();
  const action=key=>app.locator('[data-delivery="'+key+'"]').click();
  const start=async key=>{
   await action(key);
   const code=await app.locator('.deliveryCode code').innerText();
   assert.match(code,/^[0-9a-f]{16}$/);
   return path.join(root,'ITRSnap-'+code);
  };
  const json=y=>JSON.stringify({ITR:{ITR2:{Form_ITR2:{AssessmentYear:String(y)},ScheduleFA:{DtlsForeignEquityDebtInterest:[]}}}});
  await click('go:documents');await click('plan:choose');await click('purpose:fast');
  const dir=await start('direct');
  await action('login');
  await app.waitForFunction(()=>!intake.connecting&&window.copied);
  assert.deepEqual(opens,['tax']);
  assert.equal('ITRSnap-'+await app.evaluate(()=>window.copied),path.basename(dir));
  const pg=await ctx.newPage();
  await pg.setContent('<p>Foreign Assets Information</p><p>Calendar Year 2025</p><p>Country Name: US</p><p>Financial Institution Name: Fidelity</p><p>Currency: USD</p><p>Dividend (A): 3</p>');
  const pdf=await pg.pdf();
  await pg.close();
  await fs.writeFile(path.join(dir,'itr-2026.json'),json(2026));
  await fs.writeFile(path.join(dir,'fai-2025.pdf'),pdf);
  await app.waitForFunction(()=>intake.evidence.length===2&&!intake.busy);
  assert.deepEqual(errors,[]);
  assert.match(await app.locator('#autoComparison').innerText(),/1 government/);
  assert.deepEqual(await app.evaluate(()=>[compareNow().govCount,batchTargets().length,d.inbox.files.length]),[1,7,0]);
  await action('stop');
  assert.deepEqual(await fs.readdir(dir).then(x=>x.sort()),['fai-2025.pdf','itr-2026.json']);
  console.log('PASS paired sign-in, direct import, preserved files, automatic comparison with two reports matched');
  await app.evaluate(async()=>{
   const root=await navigator.storage.getDirectory();
   const dest=window.chosen=await root.getDirectoryHandle('private',{create:true});
   window.showDirectoryPicker=async options=>{
    if(options.mode!=='readwrite')throw Error();
    return dest;
   };
  });
  const transfer=await start('custom');
  await fs.writeFile(path.join(transfer,'itr-2025.json'),json(2025));
  await app.waitForFunction(()=>intake.evidence.length===3&&!intake.busy);
  assert.deepEqual(await fs.readdir(transfer),[]);
  const [name,contents]=await app.evaluate(async()=>{
   for await(const file of window.chosen.values())return [file.name,await (await file.getFile()).text()];
  });
  assert.match(name,/^itr-2025-[\da-f-]+\.json$/);
  assert.equal(contents,json(2025));
  await action('stop');
  const again=await start('custom');
  await fs.writeFile(path.join(again,'itr-2024.json'),json(2024));
  await app.waitForFunction(()=>intake.evidence.length===4&&!intake.busy);
  assert.equal(await app.evaluate(async name=>await (await (await window.chosen.getFileHandle(name)).getFile()).text(),name),contents);
  await action('stop');
  console.log('PASS verified copy to chosen folder, temporary downloads removed and existing files preserved');
  await app.evaluate(async()=>{
    const root=await navigator.storage.getDirectory();
    const watched=await root.getDirectoryHandle('watched',{create:true});
    window.showDirectoryPicker=async()=>({
     name:watched.name,values:()=>watched.values(),
     requestPermission:async({mode})=>{window.writeRequested=mode;return 'granted'},
     getFileHandle:(...args)=>watched.getFileHandle(...args)
    });
  });
  await app.click('[data-folder-watch="start"]');
  const reuse=await start('reuse');
  assert.equal(await app.evaluate(()=>window.writeRequested),'readwrite');
  assert.equal(await app.evaluate(()=>taxFolderWatch.watching()),false);
  await fs.writeFile(path.join(reuse,'itr-2023.json'),json(2023));
  await app.waitForFunction(()=>intake.evidence.length===5&&!intake.busy);
  assert.deepEqual(await fs.readdir(reuse),[]);
  await action('stop');
  console.log('PASS existing watcher hands over its folder after requesting write access');
  await app.evaluate(()=>{
   window.showDirectoryPicker=async()=>({
    name:'failed',async *values(){},
    async getFileHandle(name,{create}={}){
     if(!create)throw new DOMException('Missing','NotFoundError');
     let written=false;
     return {async getFile(){return new File([written?'wrong':''],name)},
      async createWritable(){return {async write(){written=true},async close(){}}}};
    }
   });
  });
  const failed=await start('custom');
  const original=path.join(failed,'itr-2022.json');
  await fs.writeFile(original,json(2022));
  await app.waitForFunction(()=>document.querySelector('#deliveryStatus')?.textContent.includes('Import stopped'));
  assert.equal(await fs.readFile(original,'utf8'),json(2022));
  assert.equal(await app.evaluate(()=>intake.evidence.length),5);
  // Finish before the first desktop poll. A fresh file takes a second
  // observation to become available, even after the browser reports success.
  const report=await ctx.newPage();
  await report.setContent('<p>Foreign Assets Information</p><p>Calendar Year 2024</p><p>Country Name: US</p><p>Financial Institution Name: Fidelity</p><p>Currency: USD</p><p>Dividend (A): 4</p>');
  const anotherPDF=await report.pdf();
  await report.close();
  const terminal=async phase=>{
   let folder;
   automatic=async address=>{
    const target=new URL(address);
    assert.equal(target.hostname,'127.0.0.1');
    const post=async(op,token)=>{
     const result=await fetch(target.origin+target.pathname+'/'+op,{method:'POST',redirect:'error',
       headers:{Origin:target.origin,'X-ITRSnap-Token':token}});
     assert.equal(result.status,200);
     return result.json();
    };
    const {code,key}=await post('claim',target.hash.slice(1));
    folder=path.join(root,'ITRSnap-'+code);
    if(phase==='finished'){
     await post('ready',key);
     await post('signed',key);
     await fs.writeFile(path.join(folder,'itr-2022.json'),json(2022));
     await fs.writeFile(path.join(folder,'fai-2024.pdf'),anotherPDF);
    }
    await post(phase,key);
   };
   await action('direct');
   await app.waitForFunction(()=>!reportDelivery.active()&&document.querySelector('[data-delivery="direct"]'));
   automatic=null;
   assert.ok(folder);
   assert.equal(await app.locator('.deliveryCode').count(),0);
   return folder;
  };
  const stopped=await terminal('stopped');
  assert.match(await app.locator('#deliveryStatus').innerText(),/The extension stopped\..*0 reports received.*4 reports still need a match.*retry/);
  const partial=await terminal('finished');
  assert.match(await app.locator('#deliveryStatus').innerText(),/The browser finished\. 2 reports received\. 2 reports still need a match.*retry/);
  assert.deepEqual(await app.evaluate(()=>[intake.evidence.length,batchTargets().length,compareNow().govCount]),[7,2,2]);
  assert.deepEqual((await fs.readdir(partial)).sort(),['fai-2024.pdf','itr-2022.json']);
  assert.deepEqual(await fs.readdir(stopped).catch(e=>e.code),'ENOENT');
  console.log('PASS stopped extension releases pickup, retry drains fresh files and returns to ready with unmatched reports');
  const empty=await start('direct');
  await click('go:fast');
  assert.equal(await app.evaluate(()=>reportDelivery.active()),false);
  await close();
  await assert.rejects(fs.stat(empty),{code:'ENOENT'});
  assert.deepEqual(errors,[]);
  console.log('PASS failed verification retains the original, navigation stops pickup and removes only an empty staging folder');
 }finally{await browser.close();await fs.rm(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
