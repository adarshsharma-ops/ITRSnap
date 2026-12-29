'use strict';
// This window owns the queue. Closing it leaves no timer or listener in the
// taxpayer's tab. A vetted link is used transiently to match its download.
const $=id=>document.getElementById(id);
const handoff=/^#(\d+):([a-f0-9]{32}|[a-f0-9-]{36})$/i.exec(location.hash);
let initial=handoff?null:Number(location.hash.slice(1)),pair=null;
const grantedSites=chrome.runtime.getManifest().optional_host_permissions;
const origins=grantedSites.filter(site=>site.endsWith('.insight.gov.in/*'));
const homepage='https://www.incometax.gov.in/iec/foportal/';
const contact=async action=>{
 if(!handoff)return false;
 try{
   return await chrome.tabs.sendMessage(Number(handoff[1]),action,{documentId:handoff[2]});
 }catch{return false}
};
const taxSites=['https://eportal.incometax.gov.in','https://www.incometax.gov.in','https://incometax.gov.in'];
const batch=mode=>[
 ...(mode==='exchange'?[]:[2026,2025,2024,2023,2022].map(year=>({kind:'filed',year}))),
 ...(mode==='filed'?[]:[2025,2024,2023,2022].map(year=>({kind:'exchange',year})))
].map(item=>({...item,state:{},status:'pending',steps:0}));
const label=item=>item.kind==='filed'?'ITR · AY '+item.year+'–'+String(item.year+1).slice(-2):'Foreign assets · CY '+item.year;
const names={pending:'Pending',working:'Checking',requested:'Requested',saved:'Saved',saving:'Saving…',unlisted:'Not listed',review:'Check portal',skipped:'Skipped'};
let run=null,source='',shutdown=false,held=false,downloadsHeld=false;
function site(tab){
 try{
   const url=new URL(tab.url);
   if(url.username||url.password||url.protocol!=='https:'||url.port)return '';
   if(taxSites.includes(url.origin))return 'tax';
   if(origins.includes(url.origin+'/*'))return 'ais';
 }catch{}
 return '';
}
async function release(){
 if(!held&&!downloadsHeld)return;
 const permissions=downloadsHeld?['downloads']:[];
 const sites=held?(handoff?grantedSites:origins):[];
 held=downloadsHeld=false;
 await chrome.permissions.remove({origins:sites,permissions}).catch(()=>{});
}
async function stopLink(complete=false){
 if(!pair)return;
 pair=null;
 await contact(complete?'finished':'stopped');
}
function show(message){$('notice').textContent=message}
function render(r){
 const completed=r.items.filter(i=>['requested','saved','skipped','unlisted'].includes(i.status)).length;
 const total=r.items.length;
 const requested=r.items.filter(i=>i.status==='requested'||i.status==='saved').length;
 $('counts').textContent=requested+' of '+total+(r.router?' saved by browser':' requested');
 $('meter').max=total;$('meter').value=completed;
 $('phase').textContent=r.done?(r.index===total?'Finished':'Stopped'):r.paused?'Paused':r.awaitLogin?'Waiting for sign-in':'Running';
 $('list').replaceChildren(...r.items.map(item=>{
   const row=document.createElement('div'),tag=document.createElement('b');
   row.className='row';tag.className=item.status;
   tag.textContent=names[item.status];row.append(label(item),tag);return row;
 }));
 $('pause').hidden=r.done;$('pause').textContent=r.paused?'Resume':'Pause';
 $('skip').hidden=r.done||!r.paused||r.inFlight||r.awaitLogin;
 $('stop').hidden=r.done;$('close').hidden=!r.done;
}
function finish(r,message){
 if(r.done)return;
 r.done=true;clearTimeout(r.timer);clearTimeout(r.expire);
 clearInterval(r.watch);
 r.children.clear();r.router?.close();
 stopLink(r.index===r.items.length);
 for(const item of r.items)item.state={};
 render(r);show(message);release();
}
function pause(r,reason){
 if(r.done)return;
 r.paused=true;clearTimeout(r.timer);
 if(!r.inFlight)r.items[r.index].status='review';
 render(r);show(reason);
}
function live(r){
 if(r.done||shutdown)return false;
 if(Date.now()>=r.until){finish(r,'Ten minutes elapsed. Check the saved files before starting again.');return false}
 return !r.paused;
}
async function connected(r){
 if(!handoff)return true;
 if(r.done||shutdown)return false;
 if(!await contact('check')){
   finish(r,'The desktop connection ended. No more reports will be requested. Check ITRSnap for any files already saved.');
   return false;
 }
 return !r.done&&!shutdown;
}
function schedule(r,delay=1400){
 clearTimeout(r.timer);
 if(live(r))r.timer=setTimeout(()=>tick(r),delay);
}
function advance(r,result){
 r.items[r.index].status=result;
 r.index++;
 if(r.index===r.items.length){
   finish(r,r.router?'Browser batch finished. Keep Documents open until ITRSnap checks the reports. Review missing years and any locked PDFs there.':'Batch finished. Complete any outstanding confirmations and check Downloads. Review skipped or missing years in ITRSnap.');return;
 }
 render(r);
 if(r.paused)return;
 show(result==='requested'?'Download requested. Approve any prompts in your browser.':'Moving to the next year.');
 schedule(r,result==='requested'?3500:1400);
}
// Consider only a direct child opened from this e-Filing tab during the AIS
// handoff. Never enumerate existing tabs or follow unrelated browser activity.
chrome.tabs.onCreated.addListener(tab=>{
 const r=run;
 if(!r||r.done||!r.follow||tab.openerTabId!==initial||r.children.size>=3)return;
 if(!r.handing&&!r.awaitLogin)return;
 r.children.add(tab.id);
});
async function target(r,item){
 let tab=await chrome.tabs.get(r.tab).catch(()=>null);
 if(!live(r))return null;
 // Some homepages launch Login in a new tab. Follow a single foreground
 // e-Filing child of this launch, never an existing signed-in tab.
 if(tab&&r.awaitLogin&&r.children.size&&!r.followedLogin){
   const matches=[];
   for(const id of r.children){
     const child=await chrome.tabs.get(id).catch(()=>null);
     if(child&&child.openerTabId===initial&&child.windowId===tab.windowId&&site(child)==='tax'&&
        new URL(child.url).hostname==='eportal.incometax.gov.in')matches.push(child);
   }
   if(matches.length>1){finish(r,'More than one login tab opened. Start a new batch from Documents.');return null}
   if(matches[0]?.active){
     tab=matches[0];initial=r.tab=tab.id;r.followedLogin=true;r.children.clear();
   }
 }
 const kind=tab&&site(tab);
 // Chrome can return a new tab before its initial URL has committed.
 // Do not inspect a page until navigation to a recognised origin completes.
 if(r.awaitLogin&&tab&&(tab.status==='loading'||tab.pendingUrl||!kind&&!r.sawPortal&&Date.now()<r.openingUntil)){
   schedule(r);return null;
 }
 if(r.awaitLogin&&kind==='tax')r.sawPortal=true;
 if(r.awaitLogin&&kind==='ais'){finish(r,'The sign-in tab changed site. Start again from Documents.');return null}
 if(item.kind==='exchange'&&r.handing&&r.tab===initial&&kind!=='ais'){
   const children=[];
   for(const id of r.children){
     const child=await chrome.tabs.get(id).catch(()=>null);
     if(child&&site(child)==='ais')children.push(child);
   }
   if(children.length>1){finish(r,'Several AIS tabs opened. Close the helper and run it on the intended Compliance Portal tab.');return null}
   if(children.length===1){
     r.tab=children[0].id;r.handing=false;r.children.clear();
     return target(r,item);
   }
 }
 if(!tab||!kind||kind==='ais'&&item.kind!=='exchange'||r.onAIS&&kind!=='ais'){
   finish(r,'The portal tab closed or changed site. If AIS opened separately, close this helper and run it from that tab.');return null;
 }
 if(kind==='ais'){r.onAIS=true;r.handing=false}
 if(!tab.active||tab.status==='loading'||tab.pendingUrl){
   show(r.handing?'If AIS opened in a separate tab, close this helper and start it on that tab. Otherwise keep the portal tab active.':'Keep the selected portal tab active and complete any approvals there.');
   schedule(r);return null;
 }
 return tab;
}
async function step(r,item,tab){
 const injection=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['controls.js']});
 const id=injection[0]?.documentId;
 if(!live(r))return null;
 if(!id)return 'review';
 async function attempt(route){
   const result=await chrome.scripting.executeScript({
     target:{tabId:tab.id,documentIds:[id]},
     func:(kind,year,state,route)=>{
       if(route)state.route=route;
       const status=globalThis.itrSnapStep(kind,year,state);
       const destination=status==='prepared'?state.route:null;
       delete state.route;
       return {status,state,destination};
     },args:[item.kind,item.year,item.state,route]
   });
   const output=result[0]?.result;
   if(!output||!output.state)throw Error('Page changed');
   item.state=output.state;
   return output;
 }
 if(!await connected(r)||!live(r))return null;
 const result=await attempt(r.router?{prepare:true}:null);
 if(result.status!=='prepared')return result.status;
 if(!live(r))return null;
 if(!await connected(r)||!live(r))return null;
 const {format,link}=result.destination;
 if(!r.router.arm({kind:item.kind,year:item.year,format},new URL(tab.url).origin,link||undefined))return 'review';
 const click=await attempt(result.destination);
 if(click.status!=='requested'){r.router.cancel();return click.status}
 if(r.done||shutdown)return null;
 item.status='saving';render(r);
 show('Waiting for the browser to save this report. Approve prompts in the portal or browser.');
 const status=await r.router.wait();
 if(status!=='saved'){
   finish(r,'Couldn’t confirm the destination. Check browser Downloads and ITRSnap before starting again. No retry was made.');
   return null;
 }
 return 'saved';
}
// Observe only the tab created by this request. A reload during login is
// normal. Never click login controls or restart after a post-login sign-out.
async function waitForDashboard(r,tab){
 const waiting='Sign in on the official portal and complete verification. Downloads start when your dashboard is ready.';
 let probe;
 try{
   const [script]=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['controls.js']});
   if(!live(r))return;
   if(!script?.documentId){schedule(r);return}
   const [result]=await chrome.scripting.executeScript({target:{tabId:tab.id,documentIds:[script.documentId]},
     func:()=>globalThis.itrSnapDashboard()});
   probe=result?.result;
 }catch{
   if(!live(r))return;
   const current=await chrome.tabs.get(tab.id).catch(()=>null);
   if(current&&site(current)==='tax'&&(current.status==='loading'||current.pendingUrl||current.url!==tab.url)){
     schedule(r);return;
   }
   finish(r,'Cannot check the portal tab. Confirm site access and start again in ITRSnap.');return;
 }
 if(!live(r))return;
 if(probe==='denied'){finish(r,'The portal denied access. Collection stopped. No retry was made.');return}
 if(probe!=='signed'){
   show(probe==='consent'?'Review the portal prompt yourself. We’ll wait.':waiting);
   schedule(r);return;
 }
 if(!await contact('signed')){finish(r,'ITRSnap stopped waiting. Start again from Documents.');return}
 r.awaitLogin=false;r.children.clear();render(r);
 show('Dashboard detected. Collecting your selected reports.');
 schedule(r,0);
}
async function tick(r){
 if(!live(r)||r.inFlight)return;
 r.inFlight=true;
 const item=r.items[r.index];
 try{
   if(item.kind==='exchange'&&!r.onAIS&&!r.follow){
     finish(r,'Open AIS → Compliance Portal yourself. Close this window, then click ITRSnap in that tab to request the four foreign asset reports.');return;
   }
   if(!await connected(r)||!live(r))return;
   const tab=await target(r,item);
   if(!tab||!live(r))return;
   if(r.awaitLogin){await waitForDashboard(r,tab);return}
   if(item.kind==='exchange'&&!r.onAIS)r.handing=true;
   item.status='working';render(r);
   const result=await step(r,item,tab);
   if(!result||r.done||shutdown)return;
   if(result==='denied'){finish(r,'The portal denied access. Collection stopped. No retry was made.');return}
   if(result==='signin'){finish(r,'Sign in or complete verification yourself. Run the helper again only after the dashboard opens.');return}
   if(result==='saved'||result==='requested'||result==='unlisted'){advance(r,result);return}
   if(!live(r))return;
   if(result==='consent'){
     show('A portal prompt is waiting. Review it yourself. The helper will wait for it to close.');schedule(r,2200);return;
   }
   if(result==='handoff'){
     show('Complete any AIS handoff prompts. Waiting for the Compliance Portal.');schedule(r,1800);return;
   }
   if(result==='progress'||result==='waiting'){
     if(++item.steps<20){
       show(r.handing?'Waiting for AIS. If the portal asks, complete the handoff yourself.':'Looking for '+label(item)+'. Keep the report tab active.');
       schedule(r);return;
     }
   }
   pause(r,item.kind==='filed'?'Couldn’t verify a unique return for this year. Open View Filed Returns and resume, or check revisions yourself and skip this year.':
    'Open AIS → Reports → Foreign Assets Information. Check the calendar year, then resume or skip. For a separate AIS tab, restart the helper there.');
 }catch{
   if(!r.done)finish(r,'The page changed or access was unavailable. Check Downloads. You can run the helper again from the signed-in report tab.');
 }finally{
   r.inFlight=false;
   if(r.paused&&!r.done)render(r);
 }
}
function hint(){
 const mode=$('mode').value;
 $('range').textContent=(mode!=='exchange'?'AY 2022–23 to 2026–27. ':'')+(mode!=='filed'?'Calendar years 2022–25.':'');
 $('access').hidden=mode==='filed'||source==='ais';
}
function begin(mode,follow,router,until,awaitLogin=false){
 $('setup').hidden=true;$('automatic').hidden=true;$('run').hidden=false;$('intro').hidden=true;
 if(router)$('foot').textContent='Leave Documents open while ITRSnap checks the saved years. Stop here before switching returns.';
 const r=run={tab:initial,index:0,children:new Set(),follow,onAIS:source==='ais',items:batch(mode),router,
   until,awaitLogin,openingUntil:Date.now()+15000,paused:false,done:false,inFlight:false};
 r.expire=setTimeout(()=>finish(r,'The ten-minute session ended. Check your downloads.'),Math.max(0,r.until-Date.now()));
 if(handoff)r.watch=setInterval(()=>{if(r.paused||r.inFlight)connected(r)},2500);
 render(r);show(awaitLogin?'Sign in on the official portal. ITRSnap will wait for your dashboard.':'Keep this window and the selected portal tab open.');
 schedule(r,0);
}
function abandon(text){
 $('automatic').hidden=true;$('close').hidden=false;show(text);
 stopLink();release();
}
async function approve(){
 if(!pair||run||shutdown||$('approve').disabled)return;
 $('approve').disabled=$('decline').disabled=true;
 let router;
 try{
   const allowed=await chrome.permissions.request({permissions:['downloads'],origins:grantedSites});
   if(!allowed)return abandon('Access declined. No portal was opened and no reports were requested.');
   held=downloadsHeld=true;
   if(shutdown||!pair||Date.now()>=pair.until||!await contact('ready'))throw Error();
   if(shutdown||!pair)throw Error();
   const bridge=await chrome.tabs.get(Number(handoff[1]));
   router=itrSnapRouting.create(pair.code);
   const tab=await chrome.tabs.create({url:homepage,windowId:bridge.windowId,active:true});
   if(shutdown||!pair||!tab?.id)throw Error();
   initial=tab.id;source='tax';
   begin(pair.plan==='reports'?'exchange':'all',true,router,pair.until,true);
   await chrome.windows.update(bridge.windowId,{focused:true}).catch(()=>{});
 }catch{
   router?.close();abandon('Couldn’t start automatic collection. Check the local connection and restart from Documents.');
 }
}
$('approve').onclick=approve;
$('decline').onclick=()=>abandon('Cancelled. No report requested.');
async function start(){
 if(run||shutdown||$('start').disabled)return;
 const code=$('code').value.trim().toLowerCase();
 if(code&&!itrSnapRouting.valid(code)){
   show('Paste the 16 characters shown in ITRSnap, or clear the code to use normal Downloads.');return;
 }
 $('start').disabled=true;$('mode').disabled=true;$('code').disabled=true;
 const mode=$('mode').value;
 const wantsAIS=source==='tax'&&mode!=='filed';
 let follow=false,router=null;
 if(wantsAIS||code){
   try{
     const granted=await chrome.permissions.request({
       origins:wantsAIS?origins:[],permissions:code?['downloads']:[]
     });
     held=follow=granted&&wantsAIS;downloadsHeld=granted&&!!code;
     if(downloadsHeld&&!shutdown)router=itrSnapRouting.create(code);
   }catch{}
 }
 if(shutdown){router?.close();release();return}
 if(code&&!router){
   await release();
   $('start').disabled=false;$('mode').disabled=false;$('code').disabled=false;
   show('Folder routing needs download access. No report requested. Grant access or clear the code for ordinary downloads.');return;
 }
 $('code').value='';
 begin(mode,follow,router,Date.now()+600000);
}
$('mode').onchange=hint;
$('start').onclick=start;
$('close').onclick=()=>window.close();
$('stop').onclick=()=>finish(run,'Stopped. Requests already made may still download.');
$('pause').onclick=()=>{
 const r=run;
 if(!r||r.done)return;
 if(!r.paused){pause(r,'Paused. An action already in progress may finish.');return}
 if(r.inFlight)return;
 r.paused=false;r.items[r.index].steps=0;
 render(r);schedule(r,0);
};
$('skip').onclick=()=>{
 const r=run;
 if(!r||r.done||!r.paused||r.inFlight)return;
 r.paused=false;advance(r,'skipped');
};
window.addEventListener('pagehide',()=>{shutdown=true;if(run)finish(run,'Stopped.');stopLink();release()});
async function setup(){
 if(handoff){
   const data=await contact('plan');
   if(!data||!itrSnapRouting.valid(data.code)||!['all','reports'].includes(data.plan)||
      !Number.isSafeInteger(data.until)||data.until<=Date.now()||data.until>Date.now()+600000){
     abandon('This connection has expired. Start again in ITRSnap.');return;
   }
   pair=data;
   $('intro').hidden=true;
   $('automaticPlan').textContent=pair.plan==='reports'?'4 foreign asset reports':'5 filed returns + 4 foreign asset reports';
   $('automatic').hidden=false;
   $('foot').textContent='Keep the local connection tab and Documents open. Approve login and portal prompts yourself.';
   show('Connected to Documents. No code needed.');
   const watch=setInterval(async()=>{
     if(run||!pair||shutdown||$('approve').disabled){clearInterval(watch);return}
     if(!await contact('check')&&!run&&!$('approve').disabled)abandon('Connection ended. Start again in ITRSnap.');
   },2500);
   return;
 }
 if(Number.isInteger(initial)&&initial>0){
   const tab=await chrome.tabs.get(initial).catch(()=>null);
   source=tab&&site(tab);
 }
 if(!source){
   show('Close this window. Click ITRSnap on the signed-in Income Tax dashboard or the AIS Compliance Portal.');
   $('close').hidden=false;return;
 }
 if(source==='ais'){
   $('mode').value='exchange';
   for(const option of $('mode').options)option.disabled=option.value!=='exchange';
 }
 hint();$('setup').hidden=false;
 show('Only use this for your own records where permitted. Requests stop after ten minutes.');
}
setup();
