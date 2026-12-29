'use strict';
// A separate, temporary portal window. No browser profile reuse, credential
// fields, screenshots, cookie export, or API interception. The separate opt-in folder
// handoff accepts only temporary local pairing and fixed progress messages.
const {newSequence,returnKeys,exchangeKeys}=require('./reports.cjs');
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs/promises');
const os=require('node:os');
const {randomUUID}=require('node:crypto');
const appUrl=pathToFileURL(path.resolve(__dirname,'../ITRSnap.html')).href;
// This is the entire list of launch destinations. Never accept a URL from
// the app, a return file or a provider. Only listed read-only reports can be requested.
// Morgan Stanley's participant links are listed at
// https://www.morganstanley.com/atwork/employees/login
const providers={
  tax:{url:'https://www.incometax.gov.in/iec/foportal/',domains:['incometax.gov.in','insight.gov.in','tdscpc.gov.in']},
  zerodha:{url:'https://console.zerodha.com/reports/taxpnl',domains:['zerodha.com']},
  groww:{url:'https://groww.in/',domains:['groww.in']},
  shareworks:{url:'https://shareworks.solium.com/solium/servlet/userLogin?requested_lang=en',domains:['shareworks.solium.com','shareworks.com']},
  etrade:{url:'https://us.etrade.com/etx/sp/stockplan/',domains:['etrade.com']},
  atwork:{url:'https://atwork.morganstanley.com/solium/servlet/userLogin.do',domains:['atwork.morganstanley.com']},
  fidelity:{url:'https://www.netbenefits.com/',domains:['fidelity.com','netbenefits.com']}
};
const externalOnly=new Set(['zerodha','fidelity','etrade','atwork']);
const ordinaryBrowser=new Set(['tax',...externalOnly]);
// These links open in the user's ordinary browser with no control channel.
async function openProvider(id){
 if(!ordinaryBrowser.has(id))throw Error('Unsupported provider');
 return openURL(providers[id].url);
}
async function openHandoff(url){
 if(!/^http:\/\/127\.0\.0\.1:\d{1,5}\/itrsnap-handoff-v1#[a-f0-9]{64}$/.test(url))throw Error('Invalid handoff');
 return openURL(url);
}
async function openURL(url){
 const {execFile}=require('node:child_process');
 const [executable,args]=process.platform==='win32'?
   [path.join(process.env.SystemRoot||'C:\\Windows','System32','rundll32.exe'),['url.dll,FileProtocolHandler',url]]:
   process.platform==='darwin'?['/usr/bin/open',[url]]:['xdg-open',[url]];
 await require('node:util').promisify(execFile)(executable,args,{timeout:10000,windowsHide:true});
}
// Export just the allowlisted extension code. Never install an extension or
// change the user's browser settings. A fresh directory avoids overwrites.
async function exportBrowserHelper(){
 const root=path.resolve(__dirname,'../browser-helper');
 const files=['manifest.json','controls.js','route.js','bridge.js','worker.js','panel.js','panel.css','panel.html'];
 const data=await Promise.all(files.map(name=>fs.readFile(path.join(root,name))));
 const folder=await fs.mkdtemp(path.join(os.homedir(),'Downloads','ITRSnap-helper-'));
 await Promise.all(files.map((name,i)=>fs.writeFile(path.join(folder,name),data[i],{flag:'wx',mode:0o600})));
 return path.basename(folder);
}
function trusted(url,allowBlob=false,provider='tax'){
  if(!Object.hasOwn(providers,provider)||externalOnly.has(provider))return false;
  const {domains}=providers[provider];
  try{
    const u=new URL(url);
    if(allowBlob&&u.protocol==='blob:')return trusted(u.origin,false,provider);
    return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&domains.some(d=>u.hostname===d||u.hostname.endsWith('.'+d));
  }catch{return false}
}
const routes={
 ais:{link:/^(?:Annual Information Statement\s*(?:\(AIS\))?|View AIS|AIS)$/i,
      marker:/^(?:Annual Information Statement(?:\s*\(AIS\))?|AIS)$/i,
      year:/\b2025\s*[-–/]\s*(?:20)?26\b/,
      download:/^(?:Download AIS(?: as PDF| PDF)?|Download Annual Information Statement(?: \(PDF\))?|AIS PDF)$/i},
 '26as':{link:/^View Form 26AS(?:\s*\(Tax Credit\))?$/i,marker:/^(?:Form 26AS|Annual Tax Statement|View Form 26AS)$/i,
      year:/\b2026\s*[-–/]\s*(?:20)?27\b/,download:/^(?:Download Form 26AS|Export as PDF|Download as PDF)$/i},
 prefill:{link:/^Download Pre[- ]?Filled Data$/i,marker:/^Download Pre[- ]?Filled Data$/i,
      year:/\b2026\s*[-–/]\s*(?:20)?27\b/,download:/^Download Pre[- ]?Filled (?:JSON|Data \(JSON\))$/i}
};
async function only(page,pattern){
  const hits=page.getByText(pattern).filter({visible:true});
  return await hits.count()===1?hits.first():null;
}
// Detect a denial even when it is a plain text page returned with HTTP 200.
// Keep only the boolean. Never send page contents, incident IDs or login data.
async function denialScreen(page){
  if(!trusted(page.url()))return false;
  const denied=/^(?:(?:error\s*)?(?:403|429)\s*[-:–]?\s*)?(?:(?:permission|access)\s+(?:is\s+)?denied\b|forbidden\b|request (?:rejected|blocked)\b|too many requests\b|you (?:do not|don['’]t) have permission to access\b)/i;
  return await page.getByText(denied).filter({visible:true}).count()>0;
}
async function gate(page){
  if(await denialScreen(page))return 'denied';
  // Any visible sign-in or consent cue leaves the action to the taxpayer,
  // even if it appears twice or alongside a valid-looking download control.
  const visible=pattern=>page.getByText(pattern).filter({visible:true}).count();
  if(await page.locator('input[type=password]:visible,input[autocomplete=one-time-code]:visible').count()||
     await visible(/^(?:log ?in|sign ?in)\b|\b(?:enter (?:the )?OTP|verify OTP|captcha|forgot password)\b/i))return 'signin';
  if(await visible(/\b(?:proceed|i agree|confirm|consent|i accept|i authori[sz]e)\b/i))return 'manual';
  return null;
}
async function clickVisible(p,loc,hover=false,provider='tax'){
  if(!loc||!trusted(p.url(),false,provider)||await gate(p))return false;
  // Avoid even a labelled action if it submits a form or links off-site.
  const dest=await loc.evaluate(el=>{
    const n=el.closest('a[href],button,[role=link],[role=menuitem],[role=button],[role=tab]');
    if(!n||n.closest('form,input,button[type=submit],[disabled],[aria-disabled=true]')||n.form)return 'blocked';
    const unsafe=/\b(?:buy|sell|trade|exercise|subscribe|pay|sign|verify|email|submit|delete|consent|authorize|authorise|transfer|share data|place order)\b/i;
    if(unsafe.test([n.textContent,n.title,n.getAttribute('aria-label')].join(' ')))return 'blocked';
    return n.closest('a[href]')?.href||'local';
  });
  if(dest!=='local'){
    if(!trusted(dest,false,provider))return false;
    const route=new URL(dest);
    if(/(?:^|[/?&=#_-])(?:orders?|sell|buy|exercise|trade|transfer|authorize|consent|login|logout|email|pay|verify|submit|delete)(?:[/?&=#_-]|$)/i.test(route.pathname+route.search+route.hash))return false;
  }
  if(!trusted(p.url(),false,provider)||await gate(p))return false;
  if(hover)await loc.hover({timeout:1500});else await loc.click({timeout:2000});
  return true;
}
// Only visible navigation, never select a tax year, accept a consent, or submit.
// A user can always continue manually when labels or the portal layout change.
async function requestStatement(p,kind,background=false,downloadOnly=false){
 const route=Object.hasOwn(routes,kind)?routes[kind]:null;
 if(!route||!trusted(p.url()))return 'manual';
 if(!background)await p.bringToFront();
 const pause=await gate(p);
 if(pause)return pause;
 // Only a user-initiated tax retrieval may poll this path. A marketing
 // page can also contain an "AIS" link. Require a dashboard cue or a
 // statement heading and check sign-in gates again before any click.
 let statementPage=false;
 if(background){
   statementPage=await p.getByRole('heading',{name:route.marker}).filter({visible:true}).count()>0;
   if(!statementPage&&!await p.getByText(/^(?:log ?out|dashboard)$|^last login\b/i).filter({visible:true}).count())return 'waiting';
 }
 const heading=await only(p,route.marker);
 const years=p.locator('select:visible option:checked,[role=combobox]:visible,mat-select:visible,.mat-select-value:visible,.mat-mdc-select-value:visible');
 const selected=await years.allTextContents();
 // One unambiguous period, including when a custom widget renders
 // more than one year inside a single selected option.
 const periods=selected.filter(label=>/\b20\d\d\s*[-–/]\s*\d{2,4}\b/.test(label));
 const wrongBasis=kind==='ais'?/\b(?:a\.?\s*y|assessment\s+year)\b/i:/\b(?:f\.?\s*y|financial\s+year)\b/i;
 if(heading&&periods.length===1&&route.year.test(periods[0])&&!wrongBasis.test(periods[0])&&
    periods[0].match(/\b20\d\d\s*[-–/]\s*\d{2,4}\b/g).length===1){
   const download=await only(p,route.download);
   if(download&&await clickVisible(p,download))return 'requested';
 }
 if(!/\.?incometax\.gov\.in$/.test(new URL(p.url()).hostname))return 'manual';
 if(downloadOnly||(background&&statementPage))return 'manual';
 let target=await only(p,route.link);
 if(!target&&!background){
   if(!await clickVisible(p,await only(p,/^e[- ]?File$/i),true))return 'manual';
   await clickVisible(p,await only(p,/^Income Tax Returns?$/i),true);
   target=await only(p,route.link);
 }
 return await clickVisible(p,target)?'opened':'manual';
}
// Only the connected, user-opened window can signal a return. No URL,
// identity, form value, token or cookie is passed to the local workspace.
async function taxDashboard(p){
 if(!p||p.isClosed()||!trusted(p.url()))return false;
 const url=new URL(p.url());
 if(!/^(?:www\.|eportal\.)?incometax\.gov\.in$/i.test(url.hostname)||await gate(p))return false;
 if(await p.locator('input[autocomplete=username]:visible,input[autocomplete=current-password]:visible,[role=dialog]:visible,dialog[open]:visible').count())return false;
 const visible=pattern=>p.getByText(pattern).filter({visible:true}).count();
 const session=await visible(/^(?:log ?out|sign out)$|^last login\b/i);
 const dashboard=await visible(/^dashboard$/i);
 const onRoute=/(?:^|[\/#])dashboard(?:[\/?#]|$)/i.test(url.pathname+url.hash);
 const menu=await visible(/^(?:e[- ]?file|annual information statement(?:\s*\(AIS\))?|AIS|view filed returns|download pre[- ]?filled data)$/i);
 return !!((session&&(dashboard||menu||onRoute))||(dashboard&&onRoute&&menu));
}
async function install(browser,app,localURL=appUrl,external=openProvider,downloadsRoot,launch=external===openProvider?openHandoff:null){
 const inbox=require('./inbox.cjs').createInbox(downloadsRoot,launch);
 // The inbox serializes pickup, acknowledgment and close without retaining report bytes.
 const deliver=command=>inbox(command).catch(()=>({error:'unavailable'}));
 let sequence=newSequence();
 let portal=null,provider='',busy=false,queue=[],seen=0,failed=0,denied=false;
 let flow=null;
 const status=()=>({active:!!portal,provider,pending:queue.length,arriving:seen,failed,denied,
   ...(flow?{stage:flow.stage,fy:flow.fy,task:flow.task}:{})});
 const focusApp=async()=>{if(!app.isClosed()&&app.url()===localURL)await app.bringToFront().catch(()=>{})};
 function newFlow(stage='login'){
   return {stage,until:Date.now()+600000,task:'',fy:0,returned:false};
 }
 async function updateFlow(){
   const current=flow,ctx=portal;
   if(!current||!ctx||denied||provider!=='tax'||busy)return;
   const p=ctx.pages().at(-1);
   if(!p&&!queue.length&&!seen){current.stage='closed';return}
   if(Date.now()>=current.until){current.stage='expired';return}
   if(current.stage!=='login')return;
   if(await taxDashboard(p).catch(()=>false)&&flow===current&&portal===ctx&&!denied&&current.stage==='login'&&
      p===ctx.pages().at(-1)&&!p.isClosed()){
     current.stage='choose';
     await focusApp();
   }
 }
 function latch(context){
   if(!context||context!==portal||provider!=='tax'||denied)return;
   denied=true;
   if(!app.isClosed()&&app.url()===localURL)app.bringToFront().catch(()=>{});
 }
 async function inspect(context,p){
   if(!context||context!==portal||provider!=='tax'||denied||!p||p.isClosed())return;
   if(await denialScreen(p).catch(()=>false))latch(context);
 }
 async function checkWindow(){
   if(!portal||denied||provider!=='tax')return;
   const ctx=portal;
   await inspect(ctx,ctx.pages().at(-1));
 }
 // Keep the original session and report identity with each download.
 function attach(context,p,id){
  if(id==='tax'){
   p.on('response',r=>{
     if(portal!==context||denied||![403,429].includes(r.status()))return;
     const request=r.request();
     if(!request.isNavigationRequest()||!trusted(r.url()))return;
     try{if(request.frame()===p.mainFrame())latch(context)}catch{}
   });
   p.on('domcontentloaded',()=>inspect(context,p).catch(()=>{}));
  }
  p.on('download',async data=>{
   if(portal!==context)return;
   const job=sequence.record(p);
   const name=data.suggestedFilename();
   if(!trusted(p.url(),false,id)||!trusted(data.url(),true,id)||!/\.(json|pdf|csv|tsv|txt|zip|xlsx)$/i.test(name)||queue.length+seen>=12){failed++;return}
   seen++;
   try{
     const location=await data.path();
     if(!location||(await fs.stat(location)).size>20*1024*1024)throw Error();
     if(portal===context)queue.push({name,location,job});
   }catch{if(portal===context)failed++}
   finally{if(portal===context)seen--}
  });
 }
 async function close(){
  await deliver('inbox:close');
  const ctx=portal;portal=null;flow=null;denied=false;sequence=newSequence();provider='';queue=[];seen=0;failed=0;
  if(ctx)await ctx.close().catch(()=>{});
 }
 await app.exposeBinding('itrSnapPortal',async ({page,frame},command)=>{
  if(page!==app||frame!==app.mainFrame()||frame.url()!==localURL)return {error:'unavailable'};
  if(typeof command!=='string')return {error:'unavailable'};
  if(command.startsWith('inbox:'))return portal?{error:'unavailable'}:deliver(command);
  if(command==='status'){await checkWindow();await updateFlow();return status()}
  if(busy)return {...status(),error:'busy'};
  busy=true;
  try{
   if(command==='close'){await close();return status()}
   if(command==='export-helper'&&!portal)return {folder:await exportBrowserHelper()};
   if(command.startsWith('external:')){
     const id=command.slice(9);
     if(!ordinaryBrowser.has(id))return {...status(),error:'unavailable'};
     if(portal&&!(denied&&id==='tax'&&provider==='tax'))return {...status(),error:'unavailable'};
     if(queue.length||seen)return {...status(),error:'pending'};
     await external(id);
     // An explicit handoff ends only the refused session. Preserve any
     // download that arrived while the OS was opening the default browser.
     if(portal&&!queue.length&&!seen)await close();
     return {...status(),result:'external'};
   }
   if(command!=='collect'){
     await checkWindow();
     if(denied)return {...status(),result:'denied'};
   }
   if(command==='connect'&&portal)return {...status(),error:'active'};
   if(command==='connect'||command==='start'||command.startsWith('start:')){
     const id=command==='start'||command==='connect'?'tax':command.slice(6);
     if(!Object.hasOwn(providers,id)||externalOnly.has(id))return {...status(),error:'unavailable'};
     if(portal&&provider!==id)return {...status(),error:'active'};
     if(!portal){
       portal=await browser.newContext({acceptDownloads:true,viewport:null});
       provider=id;flow=command==='connect'?newFlow():null;
       const ctx=portal;
       ctx.on('page',p=>attach(ctx,p,id));
     }
     // The user may have closed the remote window while downloads were
     // waiting for collection. Reopen the same site, preserving the queue.
     let last=portal.pages().at(-1);
     if(!last&&flow&&command!=='connect')return {...status(),error:'closed'};
     if(!last){
       last=await portal.newPage();
       await last.goto(providers[id].url,{waitUntil:'domcontentloaded',timeout:30000});
     }
     await inspect(portal,last);
     if(!denied)await last.bringToFront();
     return status();
   }
   if(!portal)return {error:'closed'};
   if(command==='collect'){
     const head=queue[0];
     if(!head)return status();
     const bytes=await fs.readFile(head.location);
     queue.shift();
     return {...status(),report:sequence.receive(head.job),file:{name:head.name,base64:bytes.toString('base64')}};
   }
   if(flow){
     if(command==='return'){
       if(!flow.returned){flow.returned=true;await focusApp()}
       return status();
     }
     if(Date.now()>=flow.until||!portal.pages().length)return {...status(),error:'expired'};
     if(command==='changePlan'&&flow.stage==='fetch'&&!queue.length&&!seen){
       flow=newFlow('choose');sequence=newSequence();return status();
     }
     const plan=/^plan:(itr|fast):(202[1-5])$/.exec(command)||
       /^plan:(history|reports):(2025)$/.exec(command);
     if(plan&&flow.stage==='choose'&&!queue.length&&!seen){
       // This is the only point at which a connected session authorises retrieval.
       flow.stage='fetch';flow.fy=Number(plan[2]);flow.task=plan[1];flow.until=Date.now()+600000;
       return status();
     }
     const allowed=flow.task==='history'?[...returnKeys,...exchangeKeys]:
       flow.task==='reports'?exchangeKeys:flow.task==='fast'?['filed']:
       flow.task==='itr'?['ais','26as','prefill']:[];
     if(flow.stage!=='fetch'||!command.startsWith('sync:')||!allowed.includes(command.slice(5)))
       return {...status(),error:'unavailable'};
   }else if(/^sync:(?:filed|exchange)/.test(command))return {...status(),error:'unavailable'};
   if(command.startsWith('sync:')){
     if(queue.length||seen)return {...status(),result:'waiting'};
     const key=command.slice(5);
     const year=returnKeys.includes(key)||exchangeKeys.includes(key)?Number(key.split('-')[1]):flow?.fy||2025;
     const answer=await sequence.step(portal,provider,key,helpersFor(provider,year));
     if(answer==='denied')latch(portal);
     if(flow&&!denied){
       // Return control to the taxpayer for a fresh portal prompt, once.
       const prompt=['signin','consent'].includes(answer)?answer:'';
       const p=portal.pages().at(-1);
       if(prompt&&flow.prompt!==prompt&&p&&trusted(p.url()))await p.bringToFront().catch(()=>{});
       flow.prompt=prompt;
     }
     return answer==='unavailable'?{...status(),error:'unavailable'}:{...status(),result:answer};
   }
   const downloadOnly=command.startsWith('download:');
   const background=downloadOnly||command.startsWith('check:');
   const kind=background?command.slice(command.indexOf(':')+1):command;
   if(provider==='tax'&&Object.hasOwn(routes,kind)){
     const pages=portal.pages().filter(p=>trusted(p.url()));
     const suffix=kind==='ais'?'insight.gov.in':kind==='26as'?'tdscpc.gov.in':'incometax.gov.in';
     const target=pages.filter(p=>new URL(p.url()).hostname.endsWith(suffix)).at(-1)||pages.filter(p=>new URL(p.url()).hostname.endsWith('incometax.gov.in')).at(-1);
     // Do not act behind a newer login or consent popup during a check.
     if(background&&target&&portal.pages().at(-1)!==target)return {...status(),result:'waiting'};
     const result=target?await requestStatement(target,kind,background,downloadOnly):'manual';
     return {...status(),result};
   }
   return {...status(),error:'unavailable'};
  }catch{return {...status(),error:'manual'}}
  finally{busy=false}
 });
 app.on('close',()=>close().catch(()=>{}));
 return close;
}
// Every launch is ephemeral. Do not attach to the taxpayer's usual profile.
const nativeSandbox=['darwin','win32'].includes(process.platform)?{chromiumSandbox:true}:{};
async function launchBrowser(engine=chromium,headless=false){
 for(const channel of ['chrome','msedge',undefined]){
   try{return await engine.launch({...nativeSandbox,...(channel?{channel}:{}),headless})}
   catch(error){if(!channel)throw error}
 }
}
// Chrome's app mode gives the local workspace a standalone window. Passing
// an empty directory creates a fresh temporary profile for each launch.
async function desktopWindow(testing){
 for(const channel of ['chrome','msedge',undefined]){
   let local;
   try{
     local=await chromium.launchPersistentContext('',{
       ...nativeSandbox,channel,headless:false,viewport:null,acceptDownloads:true,offline:testing,
       args:['--app='+appUrl,'--window-size=1240,860'],ignoreDefaultArgs:['about:blank'],timeout:14000
     });
     const app=local.pages().find(x=>x.url()===appUrl)||local.pages()[0];
     if(!app||!local.browser())throw Error('No workspace window');
     return {app,browser:local.browser()};
   }catch{if(local)await local.close().catch(()=>{})}
 }
 const browser=await launchBrowser();
 const local=await browser.newContext({acceptDownloads:true,viewport:null,offline:testing});
 return {app:await local.newPage(),browser};
}
async function main(){
 const testing=process.argv.includes('--self-test');
 const {app,browser}=await desktopWindow(testing);
 try{
   const close=await install(browser,app);
   // Only explicit file exports from the local app. Portal files are temporary.
   app.on('download',async file=>{
     const sample=file.suggestedFilename()==='ITRSnap-example.csv';
     const review=/^ITRSnap-review-\d{4}-\d\d-\d\d\.txt$/.test(file.suggestedFilename());
     if(app.url()!==appUrl||(!sample&&!review&&!/^ITRSnap-(sample-)?\d{4}-\d{2}-\d{2}\.itrsnap$/.test(file.suggestedFilename())))return;
     const dest=path.join(os.homedir(),'Downloads','ITRSnap-'+randomUUID().slice(0,10)+(sample?'.csv':review?'-review.txt':'.itrsnap'));
     try{
       await file.saveAs(dest);
       await app.evaluate(()=>alertUser('Saved in your Downloads folder.'));
     }catch{
       if(!app.isClosed())await app.evaluate(()=>{mark();alertUser('Could not save to Downloads. Keep this window open and retry.');});
     }
   });
   app.on('close',async()=>{await close();await browser.close().catch(()=>{})});
   await app.goto(appUrl);
   await app.evaluate(()=>{page='documents';render(true)});
   await app.locator('[data-action="externalProvider:tax"]').waitFor({state:'visible',timeout:6000});
   if(await app.title()!=='ITRSnap · Indian tax workspace')throw Error('Incorrect local page');
   if(testing){
     if(!(await app.evaluate(async()=>typeof window.itrSnapPortal==='function'&&
       (await window.itrSnapPortal('status')).active===false)))throw Error('Unexpected portal state');
     console.log('PASS desktop launcher · ITRSnap window, Documents, regular browser sign-in, no signed-in session');
     await browser.close();return;
   }
   if(process.env.ITRSNAP_LAUNCHER==='1'){
     process.stdout.write('ITRSnap ready · Documents · provider session closed\n');
     process.stdin.setEncoding('utf8');
     process.stdin.on('data',text=>{
       if(text.trim()==='focus'&&!app.isClosed())app.bringToFront().catch(()=>{});
     });
     process.stdin.unref?.();
   }
   await app.bringToFront();
 }catch(e){await browser.close();throw e}
}
if(require.main===module)main().catch(()=>{console.error('ITRSnap could not start. Check the local helper and install Chrome, Edge or Playwright Chromium. You can still open ITRSnap.html.');process.exitCode=1});
const {choosePeriod}=require('./period.cjs');
function helpersFor(provider,fy=2025){
 const valid=url=>trusted(url,false,provider);
 return {only,gate,fy,trusted:valid,clickVisible:(p,x,hover)=>clickVisible(p,x,hover,provider),
   period:(p,basis)=>choosePeriod(p,basis,async()=>valid(p.url())&&!await gate(p),provider==='tax'?fy:2025)};
}
const helpers=helpersFor('tax');
module.exports={externalOnly,trusted,install,requestStatement,launchBrowser,helpers,helpersFor};
