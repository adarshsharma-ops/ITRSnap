// Desktop sign-in is isolated from the local return. Only accepted downloads
// and coarse status codes cross the bridge. A return never stores a session.
function resetPickup(){
 Object.assign(intake,{source:'tax',returnChecked:false,evidence:[],returnClues:new Map(),comparison:newCompareState(),taxBlocked:false,connecting:false,auto:false,attempts:{},misses:{},nextCheck:0,until:0,queue:[],poll:false});taxPlanReset();
}
const finishedReport=v=>['received','review','skipped','unlisted'].includes(v);
const nextReport=()=>intake.queue.find(k=>!finishedReport(intake.attempts[k]));
const connectionText={
 tax:'We’ll look for the outstanding statements and select the right year. Approve required prompts on the portal.',
 groww:'We’ll look for the reports below and choose FY 2025–26. We won’t request reports by email or share data with a filing service.',
 shareworks:'For standalone Shareworks plans that allow assisted downloads. We’ll look for FY activity and calendar 2025 holdings. For a linked brokerage account, use its own export.'
};
const statusWords={unlisted:'Year not listed',received:'Read',review:'Check file',skipped:'Skipped',requested:'Downloading',progress:'Finding report',waiting:'Looking',manual:'Needs help',consent:'Your approval',signin:'Sign in'};
function portalPane(){
 const info=intake.portal,active=!!info.active,id=info.provider||intake.source||'tax',src=reportSources[id];
 const targets=active?intake.queue:reportPlan(id,d);
 const options=Object.entries(reportSources).map(([key,value])=>`<option value="${key}" ${id===key?'selected':''}>${esc(value.name)}</option>`).join('');
 const sourceLabel=active?`<b>${esc(src.name)}</b>`:`<label>${helper()?'Connect a provider':'Where are your statements?'}<select id="documentProvider">${options}</select></label>`;
 const directions=providerInstructions(id);
 const supported=Object.hasOwn(connectionText,id);
 const open=helper()&&supported;
 const summary=targets.length?`<div class="small mt"><b>${open?'To collect':'Suggested reports'}</b> · ${targets.map(k=>requestNames[k]).join(', ')}</div>`:
   id==='tax'&&!active?'<div class="small mt">AIS or TIS, 26AS and prefill already read.</div>':'';
 const help=`<details class="mt" ${intake.expanded||!supported?'open':''}><summary>Where to find these statements</summary>${directions}</details>`;
 if(open&&id==='tax'&&info.denied){
   const waiting=info.arriving||info.pending;
   return `${sourceLabel}
   <section class="box warn" role="alert">
    <strong>The tax portal denied access in the assisted window</strong>
    <p class="small">The site gave no reason. ITRSnap stopped and won’t retry. Your selection is still here.</p>
    <div id="pickup">${info.arriving?'<p>Waiting for a download to finish…</p>':info.pending?
     `<p>Import the files already downloaded before switching browsers.</p>${button('Import downloads','portal:collect','primary')}`:
     `<p class="small"><b>${reportBatch()?batchLabel():yearLabel(intake.fy)}</b></p>
      <p class="small">Switch to your usual browser to sign in and download the reports yourself. This closes the assisted window. ITRSnap can’t see your sign-in.</p>${browserSignIn()}`}</div>
    <div class="mt">${button('End session','portal:close','link')}${waiting?'<small>Ending clears uncollected files.</small>':''}</div>
   </section><p id="bridge" role="status" class="small">${esc(intake.bridge)}</p>${reportHelp()}${browserHelp()}`;
 }
 if(id==='tax'&&(!active||info.stage))return taxPortalPane(sourceLabel);
 const externalLink=src.url?(helper()&&!supported?button('Open '+src.name,'externalProvider:'+id,'primary'):external(src.url,'Open '+src.name)):'';
 const off=`${summary}<p class="small mt">${externalLink}</p>
 ${!supported?'<p class="small muted">Export in your regular browser. ITRSnap only reads the files you supply locally.</p>':
 '<p class="small muted">Download and drop files below, or open <b>ITRSnap.app</b> on Mac or <b>ITRSnap.cmd</b> on Windows to try automatic retrieval.</p>'}
 ${id==='fidelity'?'<small>Fidelity does not endorse, sponsor or have any affiliation with ITRSnap.</small>':''}
 ${folderPanel()}`;
 return `${sourceLabel}
 ${open?!active?`${summary}<p class="small mt">${connectionText[id]}</p><div class="flex mt">${targets.length?button('Sign in & collect','portal:sync','primary'):''}${button('Open only','portal:start',targets.length?'link':'primary')}</div>
 <small class="muted">Sign in on the provider’s site. Collection runs for up to 10 minutes. If we can’t verify a report or period, we’ll pause for you.</small>`:
 `<div class="flex mt">${button('Show window','portal:start')}${button('End session','portal:close','link')}</div>
 <div class="box"><div class="spread"><strong>${intake.auto?'Collection on':'Manual pickup'}</strong>${button(intake.auto?'Pause':intake.queue.length?'Resume':'Start collecting','togglePickup','link')}</div><div id="pickup">${pickup()}</div></div>
 ${id==='tax'?`<details><summary>Find one statement manually</summary><div class="flex mt">${['ais','26as','prefill'].map(key=>button('Fetch '+requestNames[key],'portal:'+key)).join('')}</div></details>`:''}`:off}
 <p class="small mt" id="bridge" role="status">${esc(intake.bridge)}</p>${help}`;
}
function pickup(){
 const {pending,arriving,failed}=intake.portal;
 const next=nextReport();
 return `${intake.queue.map(k=>`<div class="spread reportProgress"><span>${requestNames[k]}</span><b>${statusWords[intake.attempts[k]]||'Queued'}</b></div>`).join('')}
 ${intake.auto&&next?button('Skip this report','skipReport','link'):''}
 ${intake.queue.length&&!next?'<b>Finished checking reports. Review the results.</b>':''}
 ${pending||arriving?`<div>${pending||0} ready to import ${arriving?'· downloading…':''}</div>`:''}
 ${pending?button('Import downloads','portal:collect','primary'):''}
 <p class="small">Closing the session clears temporary downloads. ${failed?'An export failed or came from an unsupported site. Use a regular browser and upload that file.':''}</p>`;
}
function setAutomatic(on,fresh=false){
 intake.auto=on;intake.nextCheck=0;
 if(fresh){intake.queue=[];intake.attempts={};intake.misses={};intake.until=0}
 if(on){
   if(!intake.until||Date.now()>=intake.until)intake.until=Date.now()+600000;
   if(!intake.queue.length)intake.queue=intake.portal.stage==='fetch'?taxTargets():reportPlan(intake.source,d);
 }
}
const bridgeDisplay=()=>{if(el('portalPanel'))el('portalPanel').innerHTML=portalPane()};
function showPickup(){
 if(el('pickup')&&(!intake.portal.stage||intake.portal.stage==='fetch'))el('pickup').innerHTML=pickup();
 if(el('bridge'))el('bridge').textContent=intake.bridge;
}
function reportUpdate(key,result){
 if(result==='waiting'){
   intake.misses[key]=(intake.misses[key]||0)+1;
   if(intake.misses[key]>=12)result='manual';
 }else intake.misses[key]=0;
 intake.attempts[key]=result;
 const text={
   unlisted:'That calendar year was not offered. Add a report separately if available.',
   requested:key.startsWith('exchange-')?'Confirm the PDF download in the portal if asked. Unlock it here once it arrives.':'Download requested. The file will appear here when ready.',
   manual:'We couldn’t verify the report, dates or controls. Finish this download in the provider window or skip it.',
   consent:'Review the prompt in the provider window yourself. We’ll wait for your decision.',
   progress:'Setting up the report in the provider window.',
   waiting:'Waiting for the report page. Complete sign-in or any prompts in the provider window.',
   signin:'Sign in and complete verification on the provider’s website.'
 };
 intake.bridge=requestNames[key]+' · '+(text[result]||text.manual);
}
function stopDenied(state){
 intake.portal=state;intake.taxBlocked=true;intake.preplanned=false;intake.bridge='';setAutomatic(false);
}
async function openTaxBrowser(){
 if(!helper()||intake.busy||intake.connecting||intake.source!=='tax')return;
 const session=intake.session;
 intake.connecting=true;
 try{
   const state=await window.itrSnapPortal('external:tax');
   if(session!==intake.session)return;
   if(state.denied)stopDenied(state);
   if(state.error==='pending'||state.result==='external'&&state.active){
     intake.portal=state;
     intake.bridge='A download is still in the assisted window. Import it before continuing.';
   }
   else if(state.error||state.result!=='external')throw Error('Browser launch failed');
   else{
     setAutomatic(false,true);
     intake.portal=state;intake.taxBrowser=true;
     intake.bridge='';
     return true;
   }
 }catch{
   if(session===intake.session)intake.bridge='Couldn’t open your browser. Visit www.incometax.gov.in directly, choose Login and add your downloads here.';
 }finally{
   if(session===intake.session){intake.connecting=false;refreshInbox()}
 }
}
async function portalAction(command){
 if(!helper()||intake.busy||intake.connecting)return;
 if(intake.taxBlocked&&intake.source==='tax'&&command!=='collect'&&command!=='close')return;
 if(command==='collect'&&evidenceOnly()&&intake.evidence.length>=32){alertUser('Remove a reference before importing another.');return}
 intake.connecting=true;const session=intake.session;
 const connect=command==='connect'||command==='planned',planned=command.startsWith('plan:');
 const starting=command==='start'||command==='sync'||connect,auto=command==='sync';
 if(connect){intake.preplanned=command==='planned';intake.taxBrowser=false}
 const requested=command.split(':').at(-1),quiet=command.startsWith('sync:');
 if(starting)stopFolder();
 if(!quiet){intake.bridge='Working in the provider window…';if(el('bridge'))el('bridge').textContent=intake.bridge}
 try{
   const action=connect?'connect':starting?(intake.source==='tax'?'start':'start:'+intake.source):command;
   let status=await window.itrSnapPortal(action);
   if(session!==intake.session){await window.itrSnapPortal('close');return}
   if(status.provider)intake.source=status.provider;
   if(auto&&!status.error)setAutomatic(true,true);
   if(command==='close'||status.error&&!status.active)setAutomatic(false,true);
   const items=[],jobs=[];
   while(status.file){
     const {name,base64}=status.file;
     const binary=atob(base64),bytes=new Uint8Array(binary.length);
     for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
     items.push(new File([bytes],name));jobs.push(status.report||'');
     delete status.file;
     if(!status.pending||items.length>=12||evidenceOnly()&&items.length+intake.evidence.length>=32)break;
     status=await window.itrSnapPortal('collect');
     if(session!==intake.session)return;
   }
   intake.portal=status;
   if(status.denied)stopDenied(status);
   else if(planned&&!status.error&&status.stage==='fetch'){
     setAutomatic(true,true);intake.bridge='Looking for your selected reports…';
   }else if(command==='changePlan'&&!status.error){
     setAutomatic(false,true);intake.bridge='';intake.preplanned=false;
   }else if(connect&&!status.error)intake.bridge='';
   else if(command==='close'&&!status.error){
     if(intake.taxBlocked&&intake.source==='tax')intake.chooseFirst=true;
     else taxPlanReset();
     intake.bridge='Session closed. You can choose another provider.';
   }
   else if(status.error){setAutomatic(false);intake.bridge='Could not finish automatically. Check the open window or add your downloaded files.'}
   else if(starting&&status.stage)intake.bridge='Check the connected portal window.';
   else if(starting)intake.bridge='Complete sign-in on the provider’s website. Keep Documents open while collecting.';
   else if(command==='collect')intake.bridge=evidenceOnly()?'Check Reference documents.':'Downloads received. Check Your files below.';
   else reportUpdate(requested,status.result);
   for(const [i,file] of items.entries()){
     if(evidenceOnly()){
       const count=intake.evidence.length;
       const job=jobs[i]||'';
       await addEvidence([file],!job&&reportBatch(),job);
       if(session!==intake.session)return;
       const item=intake.evidence[count];
       const manual=item?.history?.itr?.fy?'filed-'+item.history.itr.fy:
         item?.history?.exchange?.records[0]?'exchange-'+item.history.exchange.records[0].year:'';
       const key=job||(reportBatch()?manual:item?.info?.kind);
       if(key&&intake.queue.includes(key)){
         const year=Number(key.slice(-4));
         const match=key.startsWith('exchange-')?item?.history?.exchange?.records.some(x=>x.year===year):
          key.startsWith('filed-')?item?.history?.itr?.fy===year:item?.info?.period==='match'&&item.info.kind===key;
         if(job||match)intake.attempts[key]=match&&!item?.history?.issue?'received':'review';
       }
       continue;
     }
     const before=d.inbox.files.length;
     await ingest([file]);
     if(session!==intake.session)return;
     const key=jobs[i],fresh=d.inbox.files[before];
     if(key&&intake.queue.includes(key)){
       const type=intake.source==='tax'?key:intake.source==='groww'?'broker':'rsu';
       intake.attempts[key]=fresh?.type===type?'received':'review';
     }
     if(intake.rejected.length)intake.bridge='Check unread files below. A protected statement needs its document password.';
   }
   if(items.length&&intake.source==='tax'&&!evidenceOnly())for(const key of intake.queue){
     if(d.inbox.files.some(f=>f.type===key))intake.attempts[key]='received';
   }
 }catch{setAutomatic(false);intake.bridge='Automatic collection paused. Download your statement normally and add it below.'}
 finally{
  if(session===intake.session){
    intake.connecting=false;
    if(command==='close'||command==='changePlan'||connect||planned)refreshInbox();
    else if(!quiet||!intake.auto||!el('bridge'))bridgeDisplay();
    else showPickup();
    if(command==='collect')await handleProgress();
    // The dashboard may already be ready when the connected window opens.
    if(connect&&intake.preplanned&&statusReadyForPlan()&&page==='documents'){
      intake.preplanned=false;await startTaxPlan();
    }
  }
 }
}
function statusReadyForPlan(){
 return intake.portal.stage==='choose'&&!intake.portal.denied&&!intake.portal.error&&intake.portal.active;
}
async function checkDownloads(){
 if(intake.portal.denied&&!intake.portal.arriving)return;
 if(!helper()||!intake.portal.active||intake.connecting||intake.poll||page!=='documents'||!el('pickup')||modal.open||intake.busy)return;
 const session=intake.session;
 intake.poll=true;
 try{
   const state=await window.itrSnapPortal('status');
   if(session!==intake.session||!el('pickup')||intake.connecting||intake.busy||modal.open)return;
   if(state.denied){
     if(!intake.portal.denied||JSON.stringify(state)!==JSON.stringify(intake.portal)){stopDenied(state);refreshInbox()}
     return;
   }
   if(!state.active){setAutomatic(false,true);intake.portal={};intake.bridge='Window closed.';return refreshInbox()}
   if(state.stage&&state.stage!=='fetch'){
     if(JSON.stringify(state)!==JSON.stringify(intake.portal)){
       const justSignedIn=state.stage==='choose'&&intake.portal.stage==='login';
       intake.portal=state;intake.bridge='';setAutomatic(false);refreshInbox();
       if(justSignedIn){
         el('portalPanel')?.scrollIntoView({block:'nearest'});
         if(intake.preplanned&&statusReadyForPlan()){intake.preplanned=false;await startTaxPlan()}
       }
     }
     return;
   }
   if(JSON.stringify(state)!==JSON.stringify(intake.portal)){
     intake.portal=state;showPickup();
   }
   if(!intake.auto)return;
   if(Date.now()>=intake.until){
     setAutomatic(false);intake.bridge='Automatic pickup paused after 10 minutes.';return bridgeDisplay();
   }
   if(state.pending){
     if(evidenceOnly()?state.pending+intake.evidence.length>32:state.pending+d.inbox.files.length+intake.rejected.length>32){
       setAutomatic(false);intake.bridge='Remove files before importing more. Limit · 32 references or 32 return documents.';return bridgeDisplay();
     }
     if(el('main').querySelector('input:focus')||Array.from(el('main').querySelectorAll('input:not([type=file])')).some(n=>n.value))return;
     return await portalAction('collect');
   }
   if(state.arriving||Date.now()<intake.nextCheck)return;
   if(intake.source==='tax'&&!evidenceOnly())for(const key of intake.queue){
     if(d.inbox.files.some(x=>x.type===key)&&intake.attempts[key]!=='received'){intake.attempts[key]='received';showPickup()}
   }
   const target=nextReport();
   if(!target)return await handleProgress();
   if(['manual','requested'].includes(intake.attempts[target]))return;
   intake.nextCheck=Date.now()+1400;
   await portalAction('sync:'+target);
 }catch{setAutomatic(false);intake.bridge='Pickup paused. Check the provider window.';bridgeDisplay()}
 finally{if(session===intake.session)intake.poll=false}
}
async function switchProvider(id){
 if(!Object.hasOwn(reportSources,id)||intake.connecting||intake.busy)return;
 if(!intake.portal.active||intake.source===id)return showSource(id);
 if(intake.portal.pending||intake.portal.arriving||!checkPlanStatus()){
   alertUser('Finish the current collection or end the session before switching.');return;
 }
 const session=intake.session;
 promptBox('Switch to '+reportSources[id].name+'?',
  '<p>This ends the current portal session. Figures already read will stay in this return.</p>',
  'End session and switch',async()=>{
   if(intake.session!==session||intake.portal.pending||intake.portal.arriving||!checkPlanStatus())return;
   await portalAction('close');
   if(intake.session===session&&!intake.portal.active)showSource(id);
  });
}
function showSource(id){
 if(!Object.hasOwn(reportSources,id))return;
 if(intake.connecting||intake.portal.active&&intake.source!==id){bridgeDisplay();alertUser('Finish this session before opening another provider.');return}
 if(id!==intake.source){stopFolder();taxPlanReset()}
 intake.source=id;intake.expanded=true;intake.bridge='';refreshInbox();
 el('portalPanel')?.scrollIntoView({block:'nearest'});
}
