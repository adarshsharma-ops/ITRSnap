'use strict';
// Offline integration smoke test with Chrome for Testing and a fresh profile.
// This temporary fixture models a toolbar grant. Never install the test copy.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const workspace=process.env.ITRSNAP_TEST_DESKTOP||path.resolve(__dirname,'..');
const {chromium}=require(path.join(workspace,'portal/node_modules/playwright-core'));
const root=path.join(workspace,'browser-helper');
const manifest=require(path.join(root,'manifest.json'));
const home='https://eportal.incometax.gov.in/',ais='https://ais.insight.gov.in/';
const assessment=[2026,2025,2024,2023,2022],calendar=[2025,2024,2023,2022];
const cards=[2023,2025,2024,2022,2026].map(y=>'<article>AY '+y+'-'+String(y+1).slice(-2)+' <a href="itr-'+y+'.json">Download uploaded JSON</a> <a href="wrong.pdf">Download acknowledgement</a></article>').join('');
const fixtures=new Map([
 [home,'<p>Dashboard</p><a href="history">View Filed Returns</a>'],
 [home+'history','<p>Log out</p><h1>View Filed Returns</h1>'+cards+'<a href="'+ais+'" target="_blank" rel="opener">AIS</a>'],
 [ais,'<h1>Compliance Portal</h1><a href="reports">Reports</a>'],
 [ais+'reports','<p>Log out</p><a href="foreign">Foreign Assets Information</a>'],
 [ais+'foreign','<h1>Foreign Assets Information</h1><select aria-label="Calendar Year">'+[2022,2024,2025,2023].map(y=>'<option>'+y+'</option>').join('')+
  '</select><a id="export" href="asset-2022.pdf">Download PDF</a><script>document.querySelector("select").onchange=function(){document.getElementById("export").href="asset-"+this.value+".pdf"}</script>']
]);
const expected=[...assessment.map(y=>home+'itr-'+y+'.json'),...calendar.map(y=>ais+'asset-'+y+'.pdf')];
async function main(){
 assert.deepEqual(manifest.permissions,['activeTab','scripting']);
 for(const key of ['host_permissions','externally_connectable','web_accessible_resources'])assert.equal(key in manifest,false);
 assert.deepEqual(manifest.content_scripts,[{matches:['http://127.0.0.1/itrsnap-handoff-v1'],js:['bridge.js'],run_at:'document_idle',all_frames:false,world:'ISOLATED'}]);
 assert.deepEqual(manifest.optional_host_permissions,['https://www.incometax.gov.in/*',home+'*','https://incometax.gov.in/*',ais+'*','https://compliance.insight.gov.in/*']);
 assert.deepEqual(manifest.optional_permissions,['downloads']);
 const scenario=process.argv.find(x=>x.startsWith('--auto'));
 const submitted=scenario==='--auto-decline';
 const auto=!!scenario,landing='https://www.incometax.gov.in/iec/foportal/';
 if(auto)fixtures.set(home+'otp','<p>Dashboard</p><input autocomplete="one-time-code"><a href="history">View Filed Returns</a>');
 if(auto)fixtures.set(landing,'<h1>Welcome</h1><button id="login">Login</button>');
 const only=scenario==='--auto-reports';
 if(only){
   fixtures.set(landing,'<a id="login" href="'+home+'otp" target="_blank" rel="opener">Login</a>');
   fixtures.set(home,'<h1>Dashboard</h1><a href="'+ais+'" target="_blank" rel="opener">AIS</a>');
 }
 let linkURL,permissionRequest;
 const routed=auto||process.env.ITRSNAP_ROUTED_TEST==='1'||process.argv.includes('--paired');
 const sandbox=fs.mkdtempSync(path.join(os.tmpdir(),'itrsnap-fixture-'));
 const tmp=submitted?process.env.ITRSNAP_TEST_EXTENSION:path.join(sandbox,'extension');
 if(submitted)assert.ok(tmp,'The submitted ZIP is prepared by tools/test_desktop.py');
 else fs.mkdirSync(tmp);
 let ctx,desktop,app;
 try{
   if(!submitted)for(const f of ['panel.html','panel.css','worker.js','panel.js','controls.js','route.js','bridge.js'])fs.copyFileSync(path.join(root,f),path.join(tmp,f));
   // No extension toolbar in headless tests. Model only the three test grants.
   const mock={...manifest,host_permissions:manifest.optional_host_permissions};
   const profile=path.join(sandbox,'test-profile'),dest=path.join(sandbox,'test-downloads');
   let code;
   const bodies=new Map();
   if(routed){
     // Grants and browser preferences are confined to this offline test profile.
     if(!submitted){
       mock.permissions=[...manifest.permissions,'downloads'];delete mock.optional_permissions;
     }
     fs.mkdirSync(dest);fs.mkdirSync(path.join(profile,'Default'),{recursive:true});
     fs.writeFileSync(path.join(profile,'Default','Preferences'),JSON.stringify({
       download:{default_directory:dest,prompt_for_download:false},
       profile:{default_content_setting_values:{automatic_downloads:1}}
     }));
   }
   if(routed){
     const {launchBrowser,install}=require(path.join(workspace,'portal/start.cjs'));
     desktop=await launchBrowser(undefined,true);
     const isolated=await desktop.newContext({offline:true});
     const pdf=await isolated.newPage();
     for(const y of calendar){
       await pdf.setContent('<p>Foreign Assets Information</p><p>Calendar Year '+y+'</p><p>Country Name: US</p><p>Financial Institution Name: Fidelity</p><p>Currency: USD</p><p>Dividend (A): 3</p>');
       bodies.set(ais+'asset-'+y+'.pdf',await pdf.pdf());
     }
     await pdf.close();
     for(const y of assessment)bodies.set(home+'itr-'+y+'.json',Buffer.from(JSON.stringify({ITR:{ITR2:{
       Form_ITR2:{AssessmentYear:String(y)},ScheduleFA:{DtlsForeignEquityDebtInterest:[]}
     }}})));
     const bundle=require('node:url').pathToFileURL(path.join(workspace,'ITRSnap.html')).href;
     app=await isolated.newPage();
     app.setDefaultTimeout(12000);
     await install(desktop,app,bundle,()=>{throw Error('External browser not allowed')},dest,auto?url=>{linkURL=url}:null);
     await app.goto(bundle);
     await app.evaluate(()=>{
       const interval=window.setInterval;
       window.setInterval=(fn,delay)=>interval(fn,delay===1500?120:delay);
     });
     for(const key of ['go:documents','plan:choose','purpose:fast'])await app.locator('[data-action="'+key+'"]').first().click();
     if(only)await app.selectOption('#reportYear','reports');
     await app.click('[data-delivery="direct"]');
     if(auto){
       for(let i=0;i<100&&!linkURL;i++)await app.waitForTimeout(40);
       assert.ok(linkURL&&linkURL.startsWith('http://127.0.0.1:'));
       assert.equal(await app.locator('.deliveryCode').count(),0);
       code=fs.readdirSync(dest)[0].slice(8);
     }else code=await app.locator('.deliveryCode code').innerText();
     assert.match(code,/^[a-f0-9]{16}$/);
   }
   if(!submitted)fs.writeFileSync(path.join(tmp,'manifest.json'),JSON.stringify(mock));
   ctx=await chromium.launchPersistentContext(routed?profile:'',{channel:'chromium',executablePath:process.env.ITRSNAP_TEST_BROWSER||chromium.executablePath(),
     headless:true,offline:true,acceptDownloads:true,chromiumSandbox:process.platform==='darwin',
     args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--disable-extensions-except='+tmp,'--load-extension='+tmp]});
   const clicked=[],errors=[],saved=[];
   ctx.on('page',p=>{
     p.on('pageerror',e=>errors.push(e.message));
     p.on('download',d=>saved.push(d.suggestedFilename()));
   });
   await ctx.route(/^https?:/,async route=>{
     const u=route.request().url();
     if(auto&&u.startsWith(new URL(linkURL).origin+'/')){
       // Only the synthetic desktop session above can receive real HTTP.
       // Use Playwright's request client so Chrome stays offline throughout.
       if(!new URL(u).pathname.startsWith('/itrsnap-handoff-v1'))return route.fulfill({status:204});
       try{return await route.fulfill({response:await route.fetch({maxRedirects:0})})}
       catch{return route.abort()}
     }
     if(fixtures.has(u))return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><link rel="icon" href="data:,">'+fixtures.get(u)});
     if(expected.includes(u)){
       clicked.push(u);
       return route.fulfill({contentType:'application/octet-stream',headers:{'Content-Disposition':'attachment; filename="'+u.split('/').pop()+'"'},body:bodies.get(u)||'sample'});
     }
     errors.push('Unexpected web request');return route.abort();
   });
   const sw=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:8000});
   const site=await ctx.newPage();if(!auto)await site.goto(home);
   if(routed){
     // Let Chrome itself determine filenames instead of the automation harness.
     const browser=await ctx.newCDPSession(site);
     await browser.send('Browser.setDownloadBehavior',{behavior:'default',eventsEnabled:true});
   }
   async function controller(){
     const id=await sw.evaluate(async u=>(await chrome.tabs.query({url:u+'*'}))[0].id,home);
     const ready=ctx.waitForEvent('page');
     await sw.evaluate(tabId=>chrome.windows.create({type:'popup',url:chrome.runtime.getURL('panel.html')+'#'+tabId,width:430,height:690}),id);
     const panel=await ready;
     await panel.waitForSelector('#start',{timeout:5000});
     await panel.evaluate(()=>{
       const set=window.setTimeout;
       window.setTimeout=(callback,delay)=>set(callback,delay===600000?delay:Math.min(delay,190));
       // The test manifest already has these synthetic origins granted.
       chrome.permissions.request=async()=>true;
     });
     return panel;
   }
   if(auto){
     const next=ctx.waitForEvent('page',{timeout:6500});
     await site.goto(linkURL);
     const panel=await next.catch(async e=>{console.error('No controller',await app.locator('#deliveryStatus').innerText(),errors);throw e});
     await panel.waitForSelector('#approve',{timeout:6000});
     assert.equal(await panel.locator('#setup').isVisible(),false);
     assert.match(await panel.locator('#automaticPlan').innerText(),only?/^4 foreign asset reports$/:/5 filed returns/);
     assert.deepEqual(clicked,[]);
     assert.equal(new URL(site.url()).hash,'');
     assert.ok(await site.locator('html[data-itrsnap-connected]').count());
     if(submitted){
       const installed=await sw.evaluate(()=>chrome.runtime.getManifest());
       assert.equal(installed.version,manifest.version);
       assert.deepEqual(installed.permissions,manifest.permissions);
       assert.ok(installed.icons['128']);
       await panel.click('#decline');
       await app.waitForFunction(()=>!reportDelivery.active());
       assert.ok(await app.locator('[data-delivery="direct"]').isVisible());
       assert.deepEqual(clicked,[]);
       assert.deepEqual(errors,[]);
       assert.ok(!ctx.pages().some(p=>p.url().startsWith('https:')));
       for(let i=0;i<50&&fs.readdirSync(dest).length;i++)await app.waitForTimeout(50);
       assert.deepEqual(fs.readdirSync(dest),[]);
       console.log('PASS submitted package connects without a code, clears the token and cancels before portal access');
       return;
     }
     await panel.evaluate(reject=>{
       const timer=window.setTimeout;
       window.setTimeout=(cb,delay)=>timer(cb,delay>30000?delay:Math.min(delay,170));
       chrome.permissions.request=async p=>{window.grants=p;return !reject};
       // Chrome may begin loading extension-created tabs before Playwright
       // attaches network routing. Start blank and navigate via the fixture.
       const create=chrome.tabs.create.bind(chrome.tabs);
       chrome.tabs.create=({url,...options})=>{
         window.requestedURL=url;
         return create({...options,url:'about:blank'});
       };
     },scenario==='--auto-deny');
     const opening=scenario==='--auto-deny'?null:ctx.waitForEvent('page',{timeout:6000});
     await panel.click('#approve');
     permissionRequest=await panel.evaluate(()=>window.grants);
     assert.deepEqual(permissionRequest,{permissions:['downloads'],origins:manifest.optional_host_permissions});
     if(!opening){
       assert.match(await panel.locator('#notice').innerText(),/declined/);
       assert.deepEqual(clicked,[]);
       assert(!ctx.pages().some(p=>p.url()===landing));
       await app.waitForFunction(()=>!reportDelivery.active());
       assert.ok(await app.locator('[data-delivery="direct"]').isVisible());
       console.log('PASS refusing permission opens no portal, requests no files and allows a retry');return;
     }
     let current=await opening;
     assert.equal(await panel.evaluate(()=>window.requestedURL),landing);
     await current.goto(landing);
     await current.locator('#login').waitFor({timeout:3000});
     await current.waitForTimeout(430);
     assert.deepEqual(clicked,[]);
     assert.match(await panel.locator('#phase').innerText(),/sign-in/);
     if(only){
       const child=ctx.waitForEvent('page',{timeout:4500});
       await current.click('#login');current=await child;await current.waitForURL(home+'otp');
     }else await current.goto(home+'otp');
     await current.waitForTimeout(420);
     assert.deepEqual(clicked,[]);
     assert.match(await panel.locator('#phase').innerText(),/sign-in/);
     if(scenario==='--auto-stop'){
       await app.click('[data-delivery="stop"]');
       await current.goto(home);
       await panel.waitForFunction(()=>document.querySelector('#phase').textContent==='Stopped',null,{timeout:4500});
       assert.deepEqual(clicked,[]);
       console.log('PASS stopping Documents pickup while waiting prevents further portal actions');return;
     }
     await current.goto(home);
     try{await panel.waitForFunction(()=>document.querySelector('#phase').textContent==='Finished',null,{timeout:22000})}
     catch(e){console.error(await panel.locator('#notice').innerText(),clicked.length,errors);throw e}
     const size=only?4:9;
     assert.equal(await panel.locator('#list .saved').count(),size);
     await app.waitForFunction(n=>intake.evidence.length===n&&!reportDelivery.active(),size);
     assert.deepEqual(await app.evaluate(()=>[batchTargets().length,compareNow().govCount,d.inbox.files.length]),[0,4,0]);
     assert.deepEqual(clicked,only?expected.slice(5):expected);
     assert.deepEqual(errors,[]);
     assert.equal(fs.readdirSync(path.join(dest,'ITRSnap-'+code)).length,size);
     console.log('PASS automatic connection, pre-login approval, login and OTP wait, '+size+' automatic downloads and reconciliation');
     return;
   }
   const panel=await controller();
   assert.deepEqual(clicked,[]);
   if(routed)await panel.fill('#code',code);
   await panel.click('#start');
   await panel.click('#pause');await panel.waitForTimeout(350);
   assert.deepEqual(clicked,[]);
   await panel.click('#pause');
   try{await panel.waitForFunction(()=>document.getElementById('phase').textContent==='Finished',null,{timeout:17000})}
   catch(e){console.error(await panel.locator('body').innerText(),clicked,errors);throw e}
   // The panel counts requested downloads. Browser events can arrive later.
   if(routed){
     const dir=path.join(dest,'ITRSnap-'+code);
     const files=[...assessment.map(y=>'itr-'+y+'.json'),...calendar.map(y=>'fai-'+y+'.pdf')];
     assert.deepEqual(fs.readdirSync(dir).sort(),files.sort());
     for(const f of files)assert.deepEqual(fs.readFileSync(path.join(dir,f)),bodies.get(f.startsWith('itr')?home+f:ais+f.replace('fai-','asset-')));
     await app.waitForFunction(()=>intake.evidence.length===9&&!reportDelivery.active());
     assert.deepEqual(await app.evaluate(()=>[batchTargets().length,compareNow().govCount,d.inbox.files.length]),[0,4,0]);
     assert.match(await app.locator('#fastDownloadStatus').innerText(),/9 of 9 matched/);
     assert.match(await app.locator('#autoComparison').innerText(),/4 government/);
     assert.deepEqual(clicked,expected);
     assert.equal(await panel.locator('#list .saved').count(),9);
     assert.deepEqual(errors,[]);
     console.log('PASS Chrome saved all nine reports, desktop matched nine years and compared four government rows automatically');
     return;
   }
   for(let i=0;i<60&&saved.length<expected.length;i++)await panel.waitForTimeout(50);
   assert.deepEqual(clicked,expected);
   assert.deepEqual(saved,expected.map(u=>u.split('/').pop()));
   assert.deepEqual(errors,[]);
   // A denied page ends the run without a single retry.
   await panel.close();
   await site.bringToFront();
   await site.goto(home);
   await site.setContent('<h1>Permission Denied!!</h1><h2>Dashboard</h2>');
   const blocked=await controller();
   await blocked.selectOption('#mode','filed');
   await blocked.click('#start');
   await blocked.waitForFunction(()=>document.getElementById('phase').textContent==='Stopped',null,{timeout:5000});
   assert.match(await blocked.locator('#notice').innerText(),/denied access/);
   await blocked.waitForTimeout(300);
   assert.deepEqual(clicked,expected);
   await blocked.close();
   // Declining AIS access must leave the browser on the same tab.
   await site.bringToFront();await site.goto(home);
   const noAccess=await controller();
   await noAccess.evaluate(()=>{chrome.permissions.request=async()=>false});
   // A malformed code or denial of the downloads permission must not fall
   // back to an ordinary batch or click any portal control.
   await noAccess.selectOption('#mode','filed');
   await noAccess.fill('#code','invalid');
   await noAccess.click('#start');
   assert.match(await noAccess.locator('#notice').innerText(),/16 characters/);
   await noAccess.fill('#code','abcdabcdabcdabcd');
   await noAccess.click('#start');
   await noAccess.waitForFunction(()=>document.getElementById('notice').textContent.includes('No report requested'));
   assert.equal(site.url(),home);assert.deepEqual(clicked,expected);
   await noAccess.fill('#code','');
   await noAccess.selectOption('#mode','exchange');
   await noAccess.click('#start');
   await noAccess.waitForFunction(()=>document.getElementById('phase').textContent==='Stopped',null,{timeout:5000});
   assert.match(await noAccess.locator('#notice').innerText(),/Open AIS/);
   assert.equal(site.url(),home);assert.deepEqual(clicked,expected);
   assert.deepEqual(errors,[]);
   console.log('PASS access denial and declined optional consent stop without retries');
   console.log('PASS unpacked MV3 in a fresh offline test browser, pause, navigation, AIS child tab, five AY and four CY downloads');
 }finally{
   if(desktop)await desktop.close();
   if(ctx)await ctx.close();
   fs.rmSync(sandbox,{recursive:true,force:true,maxRetries:5,retryDelay:150});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
