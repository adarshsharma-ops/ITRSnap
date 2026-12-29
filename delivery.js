// A pairing lives in this Documents session. Never persist a folder handle,
// code or report contents in the current return.
const reportDelivery=(()=>{
 let active=null,message='';
 const available=()=>helper()&&intake.source==='tax'&&reportBatch()&&!intake.portal.active&&!d.sample;
 const valid=s=>active===s&&s.session===intake.session&&page==='documents'&&available()&&intake.batch===s.plan;
 const buttonFor=(action,label,style='')=>`<button type="button" class="${style}" data-delivery="${action}">${label}</button>`;
 const send=command=>window.itrSnapPortal('inbox:'+command);
 function status(text){
   message=text;
   const line=el('deliveryStatus');
   if(line)line.textContent=text;
 }
 function progress(s,phase){
   if(!valid(s)||s.manual||s.phase===phase)return;
   s.phase=phase;
   const messages={
     waiting:'Connecting to the extension in your default browser…',
     linked:'Connected. Select Allow & sign in in the extension window.',
     ready:'Waiting for your dashboard. Finish signing in on the official portal.',
     signed:'Dashboard detected. The extension is collecting your reports.',
     finished:'The browser finished. Checking the files it saved. Review any missing years below.',
     stopped:'The extension stopped. Check its window and the years already matched. Close the previous extension window before starting again.'
   };
   if(messages[phase])status(messages[phase]);
 }
 function panel(){
   if(!available())return '';
   if(taxFolderWatch.watching())return `<div class="connectBox mt" id="pairedDelivery">
     <strong>Save reports here automatically</strong>
     <p class="small">Allow ITRSnap to write to your watched folder. It will switch to receiving only this extension batch.</p>
     ${buttonFor('reuse','Use watched folder with extension','primary')}
     <p class="small" id="deliveryStatus" role="status">${esc(message)}</p></div>`;
   const s=active;
   const controls=s?.code?`<strong>${s.manual?'Manual connection':'Automatic report pickup'}</strong>
     <p class="small">${s.dir?'Selected folder · '+esc(s.dir.name):'Private folder in Downloads'}</p>
     ${s.manual?`<p class="small">Automatic connection is unavailable. For manual pickup, paste this code in the extension on the signed-in portal tab and choose <b>Start downloads</b>.</p>
       <div class="deliveryCode"><code>${s.code}</code>${buttonFor('copy','Copy code')}</div>
       ${buttonFor('login','Copy code & sign in','primary')}`:`<p class="small mt">In the extension, select <b>Allow &amp; sign in</b>. Finish login in the portal tab it opens. Your reports will download automatically.</p>
       <p class="small">Keep Documents, the local connection tab and the extension open for this batch. Pickup lasts up to 10 minutes.</p>
       <details class="mt"><summary>No extension window?</summary>
         <p class="small">Check the local connection tab for an official installation link or setup instructions. Close any earlier ITRSnap extension window. If needed, stop pickup and start again.</p>
         ${buttonFor('manual','Switch to manual connection','link')}</details>`}
     ${buttonFor('stop','Stop automatic import','link')}`:s?'Preparing your folder…':`<strong>Save and compare automatically</strong>
     <p class="small mt">Choose where to save your reports. ITRSnap opens the extension in your default browser and starts collecting once you sign in.</p>
     <p class="small">Use Chrome or Edge as your default browser with the standard Downloads location. The connection tab will guide you through setup.</p>
     <div class="flex mt">${buttonFor('direct','Use a private Downloads folder','primary')}
       ${taxFolderWatch.visible()?buttonFor('custom','Choose my own folder'):''}</div>
     <p class="small mt">Choose a private folder and allow writes. ITRSnap transfers reports there from Downloads. Existing files are left alone.</p>`;
   return `<div class="connectBox mt" id="pairedDelivery">${controls}
      <p class="small" id="deliveryStatus" role="status">${esc(message)}</p></div>`;
 }
 function stop(reason=''){
   const s=active;
   active=null;message=reason;
   if(!s)return;
   clearInterval(s.timer);clearTimeout(s.expire);clearTimeout(s.warning);s.dir=null;
   if(s.code)send('stop:'+s.code).catch(()=>{});
 }
 function end(s,reason){
   if(active!==s)return;
   stop(reason);
   if(page==='documents')bridgeDisplay();
 }
 async function start(mode){
   if(active||!available()||intake.connecting||intake.busy||modal.open||page!=='documents')return;
   const reuse=mode==='reuse';
   if(taxFolderWatch.watching()!==reuse)return;
   const watched=reuse?taxFolderWatch.takeDestination():null;
   if(reuse&&!watched){status('Wait for the current document check to finish, then try again.');return}
   if(reuse)mode='custom';
   const s=active={session:intake.session,plan:intake.batch,count:0,idlePolls:0};
   message='';
   try{
     if(mode==='custom'){
       const access={mode:'readwrite'};
       // No directory listing or old file reads. The picker grants access
       // for a new destination. A read-only watch needs an explicit upgrade.
       const dir=watched||await window.showDirectoryPicker(access);
       if(watched&&await dir.requestPermission(access)!=='granted'){
         end(s,'Write access declined. Folder pickup stopped. You can select a different destination.');return;
       }
       if(!valid(s))return;
       s.dir=dir;
     }
     if(!valid(s))return;
     const {code}=await send('start:'+mode+':'+s.plan);
     if(!/^[a-f0-9]{16}$/.test(code))throw Error();
     if(!valid(s)){await send('stop:'+code);return}
     s.code=code;
     s.until=Date.now()+600000;
     progress(s,'waiting');
     s.expire=setTimeout(()=>end(s,'Pickup expired. Check Downloads for any reports that arrived late.'),600000);
     intake.taxBrowser=true;intake.bridge='';
     refreshInbox();
     el('pairedDelivery')?.scrollIntoView({block:'nearest'});
     const link=await send('link:'+code).catch(()=>({error:'unavailable'}));
     if(!valid(s))return;
     if(link.error){
       s.manual=true;message='Check the extension and browser settings, or use the manual option.';
       bridgeDisplay();
     }else progress(s,link.phase);
     s.timer=setInterval(()=>poll(s),1500);
     s.warning=setTimeout(()=>{
       if(valid(s)&&!s.manual&&s.phase==='waiting')status('No extension detected yet. Open the local connection tab in your browser for setup.');
     },10000);
   }catch(e){
     end(s,e?.name==='AbortError'?'Folder choice cancelled.':'Could not start pickup. Check folder permissions and the standard Downloads location.');
   }
 }
 async function saveCopy(s,file){
   const dir=s.dir;
   // Use a fresh random suffix and never reuse an existing output file.
   const name=file.name.replace(/\.(json|pdf)$/,'-'+crypto.randomUUID()+'.$1');
   try{await dir.getFileHandle(name);throw Error('Name in use')}
   catch(e){if(e.name!=='NotFoundError')throw e}
   if(!valid(s))throw Error();
   const out=await dir.getFileHandle(name,{create:true});
   if(!valid(s)||(await out.getFile()).size!==0)throw Error();
   const stream=await out.createWritable();
   try{
     if(!valid(s))throw Error();
     await stream.write(file);
     if(!valid(s))throw Error();
     await stream.close();
   }catch(e){await stream.abort().catch(()=>{});throw e}
   const saved=await out.getFile();
   if(saved.size!==file.size||await TaxMatch.hash(await saved.arrayBuffer())!==await TaxMatch.hash(await file.arrayBuffer()))throw Error();
 }
 const busy=()=>intake.busy||intake.connecting||modal.open||Array.from(document.querySelectorAll('#main input[type=password]')).some(n=>n.value||n===document.activeElement);
 async function poll(s){
   if(!valid(s)||s.running||busy())return;
   if(Date.now()>=s.until)return end(s,'Pickup expired. Check Downloads for remaining files.');
   if(intake.evidence.length>=32)return end(s,'Reference file limit reached. Remaining downloads stay in Downloads.');
   s.running=true;
   try{
     if(s.deferred){
       const {file,report}=s.deferred;s.deferred=null;
       await received(s,file,report);return;
     }
     const item=await send('poll:'+s.code);
     if(!valid(s)||busy()||item.error==='busy')return;
     if(item.error)throw Error();
     if(item.phase)progress(s,item.phase);
     if(!item.file){
       // The inbox needs two observations before returning a stable file.
       // A final extension message can arrive before the first observation.
       if(!s.manual&&(item.phase==='finished'||item.phase==='stopped')){
         if(++s.idlePolls>=3)finishPartial(s,item.phase);
       }else s.idlePolls=0;
       return;
     }
     s.idlePolls=0;
     const {name,report,base64}=item.file;
     if(!batchPlan().includes(report)||!/^([a-f0-9]{32})$/.test(item.receipt))throw Error();
     const binary=atob(base64),bytes=new Uint8Array(binary.length);
     for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
     const file=new File([bytes],name);
     if(s.dir)await saveCopy(s,file);
     if(!valid(s))return;
     const ack=await send('ack:'+s.code+':'+item.receipt);
     if(!valid(s))return;
     if(!ack.ok)throw Error();
     s.count++;
     // Preserve the original file, including protected PDFs, and use the
     // same year and identity checks as a connected FAST-DS download.
     if(busy()){
       s.deferred={file,report};return;
     }
     await received(s,file,report);
   }catch{
     end(s,'Import stopped. Check the chosen folder and Downloads/ITRSnap-'+s.code+' for remaining files. You can drop them into Documents.');
   }finally{s.running=false}
 }
 function receiptText(s){
   return s.count+(s.count===1?' report':' reports')+' received. ';
 }
 function finishPartial(s,phase){
   const missing=batchTargets().length;
   const summary=missing?missing+(missing===1?' report still needs':' reports still need')+' a match. ':'All selected years matched. ';
   const review=exchangeLocks().length?'Unlock protected reports in Reference documents. ':'';
   const retry=missing?'Close the extension window and choose a folder again to retry.':'Review the comparison on FAST-DS.';
   const reason=phase==='finished'?'The browser finished. ':'The extension stopped. Check Downloads for any late files. ';
   end(s,reason+receiptText(s)+summary+review+retry);
 }
 async function received(s,file,report){
   await addEvidence([file],false,report);
   if(!valid(s))return;
   const text=receiptText(s)+(exchangeLocks().length?'Unlock protected reports in Reference documents.':'Check matched years and the automatic comparison.');
   if(s.count===batchPlan().length)end(s,text+' Import finished.');
   else status(text);
 }
 async function action(key){
   if(['custom','direct','reuse'].includes(key))return start(key);
   const s=active;
   if(!s||!s.code||!valid(s))return;
   if(key==='stop')return end(s,'Automatic import stopped. Stop the extension too. Remaining reports stay in Downloads.');
   if(key==='manual'&&!s.manual){
     const result=await send('unlink:'+s.code).catch(()=>null);
     if(!valid(s))return;
     if(!result?.ok)return end(s,'Connection closed. Start a new pickup.');
     s.manual=true;message='Close the automatic extension window before using the manual connection.';
     bridgeDisplay();return;
   }
   if(!s.manual||key!=='copy'&&key!=='login')return;
   try{await navigator.clipboard.writeText(s.code);if(valid(s))status('Code copied. Paste it into the ITRSnap extension.')}
   catch{if(valid(s))status('Select the folder code and copy it manually.')}
   if(key==='login'&&valid(s))await openTaxBrowser()
 }
 return {panel,action,stop,active:()=>!!active};
})();
