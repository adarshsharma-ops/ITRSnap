// Read a newly selected, empty folder during this Documents session only.
// Keep no paths, names, files or handles in the return or browser storage.
const taxFolderWatch=(()=>{
 let active=null,message='',bound=false;
 const visible=()=>typeof window.showDirectoryPicker==='function';
 function controls(){
   const busy=!!active;
   return '<button type="button" data-folder-watch="'+(busy?'stop':'start')+'">'+
     (busy?'Stop watching':'Choose an empty folder')+'</button>'+
     '<p class="small mt" role="status" aria-live="polite">'+esc(message)+'</p>';
 }
 function panel(){
   if(!visible())return '';
   return '<section class="box"><strong>Collect new downloads</strong><p class="small">Choose an empty, private folder. Save only this person’s statements there. For 10 minutes ITRSnap reads new supported files on this screen. Files stay on disk. No subfolders.</p><div id="taxFolderControls">'+controls()+'</div></section>';
 }
 function update(text){
   if(text===message)return;
   message=text;
   const host=el('taxFolderControls');
   if(host)host.innerHTML=controls();
 }
 function stop(reason='Folder collection stopped.'){
   const current=active;
   active=null;
   if(current){
     clearInterval(current.timer);
     clearTimeout(current.end);
     current.dir=null;
     current.entries.clear();
   }
   update(current?reason:'');
 }
 function current(w){
   if(!w||w!==active)return false;
   if(intake.session!==w.session||d.sample||page!=='documents'||intake.portal.active){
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
   if(w.count>=32||d.inbox.files.length+intake.rejected.length>=32){
     stop('File limit reached. Review the statements already added.');return false;
   }
   return true;
 }
 function report(w){
   update('Watching for new statements · '+w.count+' processed. Stop before saving unrelated files.');
 }
 async function poll(w){
   if(w.running||!allowed(w))return;
   w.running=true;
   try{
     report(w);
     const seen=new Set();
     for await(const entry of w.dir.values()){
       if(!allowed(w))return;
       if(entry.kind!=='file'||!/^.+\.(pdf|xlsx|csv|tsv|json|txt|zip)$/i.test(entry.name)||entry.name.startsWith('.')||entry.name.startsWith('~$'))continue;
       // Use only an ephemeral fingerprint as a key. Matching sizes alone
       // cannot distinguish independent statements downloaded together.
       const key=await TaxMatch.hash(entry.name);
       if(!allowed(w))return;
       const old=w.entries.get(key);
       if(old==='done')continue;
       if(!old&&w.entries.size>=32){stop('Too many files. Choose the statements individually.');return}
       const file=await entry.getFile();
       if(!allowed(w))return;
       if(file.size>20*1024*1024){stop('A file exceeds 20 MB. Choose a smaller statement.');return}
       const signature=file.size+'-'+file.lastModified;
       if(!file.size||old!==signature||seen.has(key)){
         w.entries.set(key,signature);seen.add(key);continue;
       }
       w.entries.set(key,'done');
       w.count++;
       const rejected=intake.rejected.length;
       await ingest([file]);
       if(!current(w))return;
       if(intake.rejected.length>rejected){stop('Stopped. Check the unread file under Your files before continuing.');return}
       if(!allowed(w))return;
       report(w);
     }
     for(const [id,v] of w.entries)if(v!=='done'&&!seen.has(id))w.entries.delete(id);
   }catch{
     if(active===w)stop('Could not read the folder. Collection stopped. Choose files individually.');
   }finally{w.running=false}
 }
 async function start(){
   if(active||!visible()||page!=='documents'||d.sample||intake.portal.active||intake.connecting||intake.busy||modal.open)return;
   const w=active={session:intake.session,dir:null,entries:new Map(),count:0,until:Infinity};
   update('Checking the selected folder…');
   try{
     const dir=await window.showDirectoryPicker({mode:'read'});
     if(!current(w))return;
     // Never open a pre-existing file, even to inspect its size.
     for await(const entry of dir.values()){
       if(active===w)stop('This folder contains items. Choose a new empty folder. No files were opened.');
       return;
     }
     if(!current(w))return;
     w.dir=dir;
     w.until=Date.now()+600000;
     w.end=setTimeout(()=>{if(active===w)stop('10 minutes elapsed. Collection stopped.')},600000);
     w.timer=setInterval(()=>poll(w),2000);
     report(w);
   }catch{
     if(active===w)stop('No folder connected. You can still choose files individually.');
   }
 }
 function setup(){
   if(bound||!visible())return;
   bound=true;
   document.addEventListener('click',event=>{
     const action=event.target.closest('button[data-folder-watch]')?.dataset.folderWatch;
     if(action==='start')return start();
     if(action==='stop')stop();
   });
   window.addEventListener('pagehide',()=>stop());
 }
 return {panel,stop,setup};
})();
function folderPanel(){return taxFolderWatch.panel()}
function setupFolder(){taxFolderWatch.setup()}
function stopFolder(){taxFolderWatch.stop()}
