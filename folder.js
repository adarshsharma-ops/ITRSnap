// Read a newly selected, empty folder during this Documents session only.
// Keep no paths, names, files or handles in the return or browser storage.
const taxFolderWatch=(()=>{
 let active=null,message='',bound=false,onChange=()=>{};
 const visible=()=>typeof window.showDirectoryPicker==='function';
 function controls(){
   const busy=!!active,watching=!!active?.dir;
   const guidance=busy?'Save reports directly in your chosen folder, or move them there from Downloads. Stay on Documents. Changing years or leaving this screen stops pickup.':
     'Choose a private empty folder to read new supported files for 10 minutes. Files stay on disk. You can also choose individual files below.';
   return `<p class="small">${guidance}</p>
    <p id="folderMessage" class="small mt" role="status" aria-live="polite">${esc(message)}</p>
    <div class="flex mt">
     ${watching?'<button type="button" data-folder-watch="check">Check folder now</button>':''}
     <button type="button" class="${watching?'link':''}" data-folder-watch="${busy?'stop':'start'}">${busy?'Stop watching':'Choose an empty folder'}</button>
    </div>`;
 }
 function launch(){
   if(!visible())return '';
   return `<p class="small">Pick an empty private folder for the downloaded reports. ITRSnap reads new supported files there for up to 10 minutes while Documents stays open. Files stay on disk.</p>
    <div class="mt"><button type="button" data-folder-watch="signin" class="primary">Choose folder &amp; sign in</button></div>
    <div id="taxFolderLaunch" role="status" class="small">${esc(message)}</div>`;
 }
 function panel(){
   if(!visible())return '';
   return '<section class="box"><strong>Collect new downloads</strong>'+(intake.source==='tax'?'<p class="small">Sign-in alone won’t transfer reports. ITRSnap checks files saved on this device.</p>':'')+'<div id="taxFolderControls">'+controls()+'</div></section>';
 }
 function update(text,buttons=false){
   if(text===message&&!buttons)return;
   message=text;
   const host=el('taxFolderControls');
   if(host){
     const line=el('folderMessage');
     if(!buttons&&line)line.textContent=text;
     else host.innerHTML=controls();
   }
   const launchStatus=el('taxFolderLaunch');
   if(launchStatus)launchStatus.textContent=text;
 }
 function stop(reason='Folder collection stopped.'){
   const current=active,watching=!!current?.dir;
   active=null;
   if(current){
     clearInterval(current.timer);
     clearTimeout(current.end);
     current.dir=null;
     current.entries.clear();
   }
   update(current?reason:'',true);
   if(watching)onChange();
 }
 function current(w){
   if(!w||w!==active)return false;
   const p=intake.portal;
   const switching=w.handoff&&p.denied&&!p.pending&&!p.arriving;
   if(intake.session!==w.session||d.sample||page!=='documents'||intake.source!==w.source||p.active&&!switching){
     stop();return false;
   }
   if(Date.now()>=w.until){stop('10 minutes elapsed. Collection stopped.');return false}
   return true;
 }
 function allowed(w){
   if(!current(w))return false;
   if(intake.busy||intake.connecting||modal.open||
     [...document.querySelectorAll('#main textarea, #main input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=hidden])')].some(x=>x.value!==''||x===document.activeElement||x.validity?.badInput)){
     update('Paused. Finish the current entry or action to resume.');return false;
   }
   if(w.unlock){
     if((w.reference?intake.evidence:intake.rejected).some(x=>x.locked)){
       update('Paused. Unlock the protected file below or remove it to resume pickup.');return false;
     }
     w.unlock=false;
   }
   if(w.targeted&&!remainingDownloads().length){
     stop('Selected reports read. Folder collection stopped.');return false;
   }
   const used=w.reference?intake.evidence.length:d.inbox.files.length+intake.rejected.length;
   if(w.count>=32||used>=32){
     stop('File limit reached. Review the statements already added.');return false;
   }
   return true;
 }
 function report(w,unchanged){
   const checked=w.count+' '+(w.count===1?'file':'files')+' checked.';
   const waiting=w.count?'Waiting for more files.':'Waiting for your first download.';
   update(checked+' '+(unchanged?'No new files found. ':'')+(w.last||waiting));
 }
 async function poll(w,manual=false){
   if(w.running||!allowed(w))return;
   w.running=true;
   try{
     const seen=new Set(),previous=w.count;
     let settling=false;
     for await(const entry of w.dir.values()){
       if(!allowed(w))return;
       if(entry.kind!=='file'||!/^.+\.(pdf|xlsx|csv|tsv|json|txt|zip)$/i.test(entry.name)||entry.name.startsWith('.')||entry.name.startsWith('~$'))continue;
       // Use only an ephemeral fingerprint as a key. Matching sizes alone
       // cannot distinguish independent statements downloaded together.
       const key=await TaxMatch.hash(entry.name);
       if(!allowed(w))return;
       const old=w.entries.get(key);
       if(!old&&w.entries.size>=32){stop('Too many files. Choose the statements individually.');return}
       const file=await entry.getFile();
       if(!allowed(w))return;
       if(file.size>20*1024*1024){stop('A file exceeds 20 MB. Choose a smaller statement.');return}
       const signature=file.size+'-'+file.lastModified;
       // A later year may be saved over the same export name.
       if(seen.has(key))continue;
       seen.add(key);
       if(old?.done===signature)continue;
       if(!file.size||old?.pending!==signature){
         w.entries.set(key,{pending:signature});settling=true;continue;
       }
       w.entries.set(key,{done:signature});
       update('Reading a new file on this device…');
       const before=w.reference?intake.evidence.length:intake.rejected.length;
       const outstanding=w.targeted?remainingDownloads().length:0;
       await ingest([file]);
       if(!current(w))return;
       w.count++;
       w.last='';
       if(w.targeted&&remainingDownloads().length===outstanding){
         w.last=/duplicate/i.test(intake.hint||'')?'Duplicate skipped. Waiting for a different report.':
           'No new report matched. Check '+(w.reference?'Reference documents':'Your files')+'.';
       }
       const row=(w.reference?intake.evidence:intake.rejected)[before];
       if(w.targeted&&row?.locked)w.unlock=true;
       else if(w.reference?row?.error||row?.locked:row){
         stop('Stopped. Check the unread file under '+(w.reference?'Reference documents':'Your files')+'.');return;
       }
       if(!allowed(w))return;
     }
     if(!allowed(w))return;
     for(const id of w.entries.keys())if(!seen.has(id))w.entries.delete(id);
     if(settling)update('New file found. Waiting for the download to finish…');
     else report(w,manual&&previous===w.count);
   }catch{
     if(active===w)stop('Could not read the folder. Collection stopped. Choose files individually.');
   }finally{w.running=false}
 }
 async function start(handoff=false){
   const p=intake.portal;
   if(active||typeof reportDelivery!=='undefined'&&reportDelivery.active()||!visible()||page!=='documents'||d.sample||intake.connecting||intake.busy||modal.open)return;
   if(handoff&&(intake.source!=='tax'||!helper()||intake.taxBrowser))return;
   if(p.active&&(!handoff||!p.denied||p.pending||p.arriving))return;
   const w=active={session:intake.session,source:intake.source,handoff,reference:intake.source==='tax'&&evidenceOnly(),
     dir:null,entries:new Map(),count:0,until:Infinity};
   update('Checking the selected folder…',true);
   try{
     const dir=await window.showDirectoryPicker({mode:'read'});
     if(!current(w))return;
     // Never open a pre-existing file, even to inspect its size.
     for await(const entry of dir.values()){
       if(active===w)stop('This folder contains items. Choose a new empty folder. No files were opened.');
       return;
     }
     if(!current(w))return;
     // Only a user click may open the regular browser. Don't keep a watch
     // if the former session still owns an in-flight download or launch fails.
     if(handoff){
       const opened=await openTaxBrowser();
       w.handoff=false;
       if(!opened||!current(w)){
         if(active===w)stop('Folder pickup did not start.');
         return;
       }
     }
     w.targeted=w.source==='tax'&&remainingDownloads().length>0;
     w.dir=dir;
     w.until=Date.now()+600000;
     w.end=setTimeout(()=>{if(active===w)stop('10 minutes elapsed. Collection stopped.')},600000);
     w.timer=setInterval(()=>poll(w),2000);
     update('Folder pickup is on. Waiting for your first download.',true);
     onChange();
   }catch{
     if(active===w)stop(handoff?'No folder connected. Try again or sign in without a folder.':'No folder connected. You can still choose files individually.');
   }
 }
 function setup(changed=()=>{}){
   onChange=changed;
   if(bound||!visible())return;
   bound=true;
   document.addEventListener('click',event=>{
     const action=event.target.closest('button[data-folder-watch]')?.dataset.folderWatch;
     if(action==='signin')return start(true);
     if(action==='start')return start();
     if(action==='check'&&active?.dir)return poll(active,true);
     if(action==='stop')stop();
   });
   window.addEventListener('pagehide',()=>stop());
 }
 function takeDestination(){
   if(!active?.dir||active.running||!current(active))return;
   const dir=active.dir;
   stop('Switched to the extension.');
   return dir;
 }
 return {panel,stop,setup,launch,visible,takeDestination,watching:()=>!!active?.dir};
})();
function folderPanel(){return taxFolderWatch.panel()}
function setupFolder(){
 taxFolderWatch.setup(()=>{
   if(page==='documents'&&intake.source==='tax'&&intake.taxBrowser&&helper()&&reportBatch()){
     bridgeDisplay();return;
   }
   if(page==='documents'&&intake.source==='tax'&&intake.taxBrowser&&!evidenceOnly()&&
     !intake.busy&&!intake.rejected.length&&!modal.open){
     const area=el('responseArea');
     if(area&&(el('waitingFolder')||taxFolderWatch.watching()))area.innerHTML=evidencePanel()+returnReview();
   }
 });
}
function stopFolder(){taxFolderWatch.stop();if(typeof reportDelivery!=='undefined')reportDelivery.stop()}
