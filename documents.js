// File objects and unlocking passwords are never part of the encrypted return.
const intake={rejected:[],names:new Map(),busy:false,progress:'',hint:'',session:0,portal:{},bridge:'',expanded:false};
const helper=()=>typeof window.itrSnapPortal==='function';
resetPickup();
function resetIntake(){
 stopFolder();resetPickup();
 intake.session++;intake.names.clear();intake.rejected=[];intake.busy=false;intake.progress='';intake.hint='';intake.bridge='';intake.portal={};intake.expanded=false;
 if(helper())window.itrSnapPortal('close').catch(()=>{});
}
const friendlyName=s=>String(s).replace(/[a-z]{5}\d{4}[a-z]|[a-z]{4}\d{5}[a-z]|\d{8,}/ig,'••••').slice(0,94);
function picker(){
 const manual=helper()&&intake.source==='tax'&&!intake.taxBrowser&&!intake.taxBlocked&&!evidenceOnly()&&!intake.busy;
 return `<section class="card intakeCard">
 <div id="portalPanel">${portalPane()}</div>
 ${manual?'<details class="mt"><summary>Add a document yourself</summary>':'<div class="boundary"><span>or add files yourself</span></div>'}
 <div id="drop" class="drop" aria-busy="${intake.busy}">
  <span class="docMark">${icon('upload')}</span>
  <h2>${intake.busy?'Reading documents…':evidenceOnly()?'Add reference documents':'Drop your documents here'}</h2>
  <p>${intake.busy?esc(intake.progress):evidenceOnly()?(reportBatch()?batchLabel():yearLabel(intake.fy))+' · For review only':'Form 16, AIS, 26AS, broker reports and RSU statements'}</p>
  <input id="docPicker" type="file" multiple accept=".pdf,.xlsx,.csv,.tsv,.json,.txt,.zip" hidden>
  <button class="primary" data-action="pickDocs" ${intake.busy?'disabled':''}>Choose files</button>
  <small>PDF, Excel (.xlsx), CSV, TSV, TXT, JSON or ZIP · 20 MB each</small>
 </div>
 <div class="spread intakeFoot"><small class="row">${icon('lock')}Read on this device</small></div>
 ${manual?'</details>':''}
 ${intake.hint?notes([intake.hint],''):''}
 </section>`;
}
function uploaded(){
 const list=d.inbox.files;
 const err=intake.rejected.map((r,i)=>`<div class="box warn">
  <div class="spread"><strong>${esc(friendlyName(r.file.name))}</strong>${button('Dismiss','dismissDoc:'+i,'bare danger')}</div>
  <p>${esc(r.reason)}</p>
  ${r.locked?`<label class="mt">Document password<input id="pass${i}" type="password" autocomplete="off" maxlength="512" placeholder="This file only"></label>`:''}
  ${r.retry?`<div class="row mt"><select id="kind${i}" aria-label="Document type">${Object.entries({auto:'Detect automatically',...TaxMatch.types}).map(([k,v])=>`<option value="${k}" ${r.type===k?'selected':''}>${v}</option>`).join('')}</select>${button(r.locked?'Unlock':'Retry','retryDoc:'+i)}</div>`:''}</div>`).join('');
 if(!list.length&&!err)return '';
 return `<section class="card fileList"><div class="spread"><h2>Your files</h2><span class="tag">${list.length} read</span></div>
 ${err}${list.map((f,i)=>`<div class="lined">
 <div class="spread"><div><b>${TaxMatch.types[f.type]} #${i+1}</b>
 <small class="filename">${esc(intake.names.get(f.hash)||'Saved figures · original file not stored')}</small></div>${button('Remove','removeDoc:'+i,'bare danger')}</div>
 <details><summary>${f.facts.length} figure${f.facts.length===1?"":"s"} · ${f.assets.length} holding${f.assets.length===1?"":"s"}</summary>
 ${f.facts.map(x=>`<div class="lined spread"><div>${esc(TaxMatch.labels[x.key])}<small class="filename">${esc(x.ref)}</small></div><b>${money(x.amount)}</b></div>`).join('')}
 ${f.issues.length?notes(f.issues.map(q=>q.message)):''}</details></div>`).join('')}</section>`;
}
function askCard(q){
 const buttons=q.options.map(([v,label])=>button(label,'reply:'+q.id+':'+v,v==='hold'?'link':'')).join('');
 return `<article class="query"><h3>${esc(q.title)}</h3><p>${esc(q.detail)}</p>
 <div class="flex mt">${buttons}</div>${q.manual?`<div class="row mt"><input aria-label="${esc(q.title)}" type="number" inputmode="decimal" step="1" min="${q.manual==='signed'?-1e12:0}" max="1000000000000" placeholder="Verified total in ₹" id="amount_${q.id}">${button('Use amount','numberDoc:'+q.id)}</div>`:''}</article>`;
}
function proposed(p){
 const keys=Object.keys(TaxMatch.labels).filter(k=>[p.reported[k],p.records[k],p.filed[k]].some(filled));
 if(!keys.length&&!p.assets.length&&!p.notes.length)return '';
 return `<section class="card"><div class="spread"><h2>${d.inbox.applied?'Last import':'Proposed totals'}</h2><span class="tag gray">${p.matches} matched</span></div>
 <p class="small muted">Only the “Use” column goes into your estimate. A dash means no comparable figure.</p>
 <div class="scroll"><table><thead><tr><th>Category</th><th>Reported</th>${p.seen.itr?'<th>Filed</th>':''}<th>Use</th></tr></thead><tbody>${keys.map(k=>`<tr><td>${esc(TaxMatch.labels[k])}</td><td>${money(p.reported[k])}</td>${p.seen.itr?'<td>'+money(p.filed[k])+'</td>':''}<td><b>${money(p.records[k])}</b></td></tr>`).join('')}</tbody></table></div>
 ${p.assets.length?`<p class="box">${p.assets.length} stock plan ${p.assets.length===1?"entry":"entries"} for the overseas worksheet. Check acquisition dates, peak values and cost basis there.</p>`:''}
 ${notes(p.notes,'')}${p.seen.itr?'<small>Only selected filed totals were read. Check all other schedules against the actual return.</small>':''}
 </section>`;
}
function readyPanel(p,gaps=false){
 const n=p.questions.length,done=d.inbox.applied&&!n,failed=intake.rejected.length;
 return `<section class="card"><div class="spread"><h2>${n?'Check these details':failed?'Check the unread files':done?'Figures applied':gaps?'Review available figures':'Ready to review'}</h2><span class="tag ${(n||failed)?'warn':''}">${n?n+' open':gaps||failed?'Partial review':'No open questions'}</span></div>
 ${n?`<p class="subhead">Matching figures are already filled. Only gaps or differences appear here.</p>${p.questions.map(askCard).join('')}`:''}
 ${failed?'<div class="box warn">Resolve or dismiss each unread file. Dismissed files contribute nothing.</div>':''}
 ${p.hold?'<div class="box warn">One or more items are set aside for professional review. Tax estimates are paused.</div>':''}
 ${!n&&!failed?(done?`<p>Your return now includes the reviewed figures. Check anything these documents do not cover.</p><div class="flex mt">${button('See filing plan','go:guide','primary')}${button('Check my figures','go:reconcile','link')}</div>`:
 `<p>Review the totals before adding them to your return. If anything is missing, upload the remaining documents first.</p><div class="mt">${button('Use these figures','applyDocs','primary')}</div>`):''}
 ${p.done.length?`<details class="mt"><summary>Review ${p.done.length} answer${p.done.length===1?"":"s"}</summary>${p.done.map(q=>`<div class="lined"><small>${esc(q.title)}</small><div class="spread"><b>${esc(q.options.find(o=>o[0]===q.value)?.[1]||money(Number(q.value.slice(1))))}</b>${button('Change','undoDoc:'+q.id,'link')}</div></div>`).join('')}</details>`:''}
 </section>`;
}
function returnReview(){
 const files=d.inbox.files,waiting=intake.source==='tax'&&!intake.portal.denied&&
    (intake.portal.stage==='login'&&intake.preplanned||intake.portal.stage==='fetch'&&(!checkPlanStatus()||intake.portal.pending||intake.portal.arriving));
 const portalFirst=helper()&&intake.source==='tax'&&!intake.taxBrowser&&!intake.taxBlocked;
 if(intake.taxBrowser&&taxFolderWatch.watching()&&!intake.rejected.length&&missingReports(files).length)
   return `<section class="card" id="waitingFolder" role="status"><h2>Waiting for downloads</h2>
   <p>Save ${new Intl.ListFormat('en-IN').format(missingReports(files).map(k=>requestNames[k]))} in the folder you chose. If your browser saves to Downloads, move just these files to the chosen folder.</p>
   <p class="small">Keep Documents open. After all three reports arrive, we’ll check for missing information. Choose <b>Stop watching</b> to review what you have now.</p></section>`;
 if(waiting)return `<section class="card" id="collectingReturn" role="status">
   <h2>${intake.portal.stage==='login'?'Finish signing in':'Checking your tax reports'}</h2>
   <p class="subhead">Keep Documents open. We’ll compare the reports together before asking for missing information.</p>
   <p>Handle any verification or approval in the portal window. You can skip an unavailable report.</p></section>`;
 const checklist=statementChecklist();
 if(!files.length&&!intake.returnChecked&&intake.source==='tax'&&helper()&&!intake.rejected.length&&(intake.taxBrowser||intake.taxBlocked)){
   return `<section class="card"><h2>Download from the official portal</h2>
     <p class="subhead">Your sign-in stays in your usual browser. Keep this screen open and ${taxFolderWatch.visible()?'save the reports to a folder you choose here, or ':''}drop them into Documents.</p>
     <p>We’ll check for missing evidence once we have your reports.</p></section>`;
 }
 if(!files.length&&!intake.returnChecked&&portalFirst&&!intake.portal.active&&!intake.rejected.length){
   return `<section class="card"><h2>How this works</h2>
   <div class="lined"><b>1. Sign in on the official website</b><p>Enter your password and OTP there. Your return stays on this device.</p></div>
   <div class="lined"><b>2. ${taxFolderWatch.visible()?'Save reports to your chosen folder':'Download your reports'}</b><p>${taxFolderWatch.visible()?'Download the reports there or move them from Downloads. Keep Documents open. ITRSnap picks up each file automatically.':'Drop the reports into Documents for local review.'}</p></div>
   <div class="lined"><b>3. Fill the gaps</b><p>We’ll ask for supporting records only when the reports suggest you need them. You review the figures before using them.</p></div></section>
   <details class="card"><summary>Plan my documents manually</summary>${checklist}</details>`;
 }
 const assisted=intake.returnChecked||files.some(f=>['ais','26as','prefill'].includes(f.type));
 if(assisted&&intake.rejected.length)return '<section class="card"><h2>Check unread reports first</h2><p>Look under Your files. Unlock a protected document, retry it or dismiss it if it doesn’t belong here. We’ll check for missing information afterwards.</p></section>';
 const missing=assisted&&!intake.busy?documentRequests(d):[];
 const summary=assisted?`<details class="card"><summary>Check other income or view all statements</summary>${checklist}</details>`:checklist;
 const skipped=intake.returnChecked?missingReports(files).filter(k=>k!=='prefill'):[];
 const left=skipped.length&&!intake.rejected.length?`<section class="card"><h2>Some reports are missing</h2><p>${skipped.map(k=>requestNames[k]).join(' and ')} could not be checked. ${intake.portal.active?'End the session and reconnect':'Reconnect'} to try again, or add the missing report yourself.</p></section>`:'';
 if(!files.length)return left+summary;
 try{
   const result=TaxMatch.plan(d);
   return left+missingDocuments(missing)+readyPanel(result,missing.length>0||!!left)+proposed(result)+summary;
 }catch{return notes(['Could not reconcile this batch. Remove the last document and check its year and totals.'],'bad')}
}
function documentsPage(){
 if(d.sample)return `<section class="card"><h2>Start with a clean return</h2><p>The example has made-up figures. Open a new return before adding your own files.</p><div class="mt">${button('Start a personal return','personalDocs','primary')}</div></section>`;
 const right=evidenceOnly()?'':returnReview();
 return `<div class="grid imports"><div class="stack">${picker()}${evidenceOnly()?'':uploaded()}
 <section class="card small"><h3>How matching works</h3><p class="mt">Repeated files are skipped. Matching figures across documents count once. Stock benefits are compared with payroll, never added automatically. Sales are kept separate from gains.</p>
 <p>Use files for one person only. We check taxpayer IDs when readable. Confirm ownership and year yourself. Save encrypted to keep recognised figures and answers. Originals, file names and unlocking passwords stay out of the saved return.</p>
 <details class="mt"><summary>Supported formats</summary><p>Select one or more files. Use PDFs with selectable text, a single statement per ZIP and unencrypted Excel workbooks. Scans and older .xls files need a fresh export. A portal prefill or a filed ITR JSON supplies selected figures only. Different layouts may need a manual check.</p>
 ${button('Import my own totals','import','link')}</details></section>
 </div><div class="stack" id="responseArea">${fastDownloadStatus()}${evidencePanel()}${right}</div></div>`;
}


function refreshInbox(){
 if(page==='documents')render();
}
async function ingest(input,type='auto',secret=''){
 if(intake.busy||d.sample)return;
 if(evidenceOnly())return addEvidence(input,reportBatch());
 const files=Array.from(input),session=intake.session;
 if(!files.length)return;
 if(files.length+intake.rejected.length+d.inbox.files.length>32){alertUser('Up to 32 files per return. Choose fewer or remove duplicates.');return}
 intake.busy=true;intake.hint='';let added=0,duplicates=0;
 try{
  for(const [i,file] of files.entries()){
    if(session!==intake.session)return;
    intake.progress=`File ${i+1} of ${files.length} · ${friendlyName(file.name)}`;
    refreshInbox();
    try{
      if(file.size>20*1024*1024)throw Error('This file is larger than 20 MB. Export a smaller statement.');
      const fingerprint=await TaxMatch.hash(await file.arrayBuffer());
      if(d.inbox.files.some(f=>f.hash===fingerprint)){duplicates++;continue}
      const data=await TaxFiles.read(file,secret);
      const result=await TaxMatch.parse({...data,type},fingerprint);
      if(session!==intake.session)return;
      let clue;
      if(result.type==='itr'||result.type==='rsu'||result.type==='broker'){
        clue={fy:2025,hash:fingerprint,info:TaxEvidence.inspect(data,2025),residence:FastClues.inspect(data,2025)};
        try{await indexHistory(clue,data)}catch{clue=null}
      }
      if(session!==intake.session)return;
      TaxMatch.add(d.inbox,result);
      if(clue?.history){intake.returnClues.set(fingerprint,clue);resetComparison()}
      intake.names.set(fingerprint,friendlyName(file.name));added++;mark();
    }catch(e){
      if(session!==intake.session)return;
      const message=String(e.message||'Unsupported statement.').slice(0,260);
      intake.rejected.push({file,reason:message,type,locked:e.code==='PASSWORD',retry:e.code==='PASSWORD'||(!e.code&&!/larger|size|exceed|different|elsewhere|taxpayer|split|unsupported or invalid/i.test(message))});
    }
  }
 }finally{
   secret='';
   if(session===intake.session){
      intake.busy=false;intake.progress='';
      intake.hint=(duplicates?`${duplicates} exact duplicate${duplicates>1?'s':''} skipped. `:'')+(added?'Figures are ready for review. Original files are not saved.':'');
      refreshInbox();
      if(page!=='documents')alertUser('Your files are ready to check in Documents.');
   }
 }
}
function optAnswer(id,choice){
 const current=TaxMatch.plan(d).questions.find(q=>q.id===id);
 if(!current)return;
 const next=structuredClone(d.inbox);
 next.answers[id]=choice;next.applied=false;
 const result=TaxMatch.plan({...d,inbox:next});
 if(result.questions.some(q=>q.id===id)){alertUser('Enter a valid whole-rupee amount.');return}
 d.inbox=next;mark();render();
 if(!result.questions.length)el('responseArea')?.scrollIntoView({block:'nearest'});
}
function removeInput(index){
 const box=d.inbox;
 intake.names.delete(box.files[index].hash);intake.returnClues.delete(box.files[index].hash);
 box.files.splice(index,1);resetComparison();box.answers={};box.applied=false;box.hold=false;
 if(!box.files.length){Object.assign(d,TaxMatch.base(d));d.inbox=TaxMatch.blank()}
 intake.hint='';d.checks.data=false;d.checks.utility=false;mark();render();
}
function setupInbox(){
 setupCompare();
 setupFolder();
 window.addEventListener('pagehide',()=>reportDelivery.stop());
 document.addEventListener('click',e=>{
   const key=e.target.closest('button[data-delivery]')?.dataset.delivery;
   if(key)reportDelivery.action(key);
 });
 if(helper())setInterval(checkDownloads,1600);
 document.addEventListener('change',e=>{
   if(e.target.id==='documentProvider')showSource(e.target.value);
   if(e.target.id==='docPicker')ingest(e.target.files);
   if(e.target.id==='reportYear')updateTaxSelection(intake.task,['all','reports'].includes(e.target.value)?e.target.value:Number(e.target.value));
 });
 for(const ev of ['dragover','dragleave','drop'])document.addEventListener(ev,e=>{
   if(!e.dataTransfer?.types.includes('Files'))return;
   if(ev!=='dragleave')e.preventDefault();
   if(!el('drop')||page!=='documents'||modal.open)return;
   el('drop').classList.toggle('over',ev==='dragover');
   if(ev==='drop')ingest(e.dataTransfer.files);
 });
 document.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&e.target.id?.startsWith('amount_')){
     e.preventDefault();e.target.parentElement.querySelector('button').click();
   }
 });
 document.addEventListener('click',async e=>{
   const btn=e.target.closest('[data-action]');if(!btn)return;
   const [kind,key,ans]=btn.dataset.action.split(':');
   if(!['plan','purpose','evidence','personalDocs','need','source','gapSource','skipReport','externalProvider','togglePickup','portal','pickDocs','retryDoc','dismissDoc','reply','numberDoc','undoDoc','removeDoc','applyDocs'].includes(kind))return;
   if(intake.busy){alertUser('Wait for the selected files to finish.');return}
   try{
    switch(kind){
     case 'purpose':updateTaxSelection(key,key==='fast'?(intake.task!=='fast'?'all':intake.batch||intake.fy):intake.fy);break;
     case 'evidence':await evidenceAction(key,ans);break;
     case 'plan':
       if(intake.connecting)break;
       if(key==='extension'){await saveBrowserHelper();break}
       if(key==='choose'){intake.chooseFirst=true;bridgeDisplay()}
       if(key==='home'&&!intake.portal.active){stopFolder();taxPlanReset();intake.bridge='';refreshInbox()}
       if(key==='history'){
         if(intake.portal.stage==='fetch'&&checkPlanStatus()&&!intake.portal.pending&&!intake.portal.arriving)await portalAction('changePlan');
         if((!intake.portal.active||intake.portal.stage==='choose')&&!d.sample){
           stopFolder();intake.source='tax';intake.task='fast';intake.batch=intake.onlyFY?'':'all';if(!intake.onlyFY)intake.fy=2025;intake.onlyFY=false;intake.chooseFirst=true;intake.bridge='';
         }
         page='documents';render(true);
         if(intake.portal.active&&intake.task!=='fast')alertUser('Finish your current connection before checking another return.');
       }
       if(key==='fetch')await startTaxPlan();
       break;
     case 'personalDocs':promptBox('Clear the example?','<p>All example figures and edits will be replaced with a blank personal return.</p>','Start fresh',()=>replaceCase(emptyCase(),'documents'));break;
     case 'source':showSource(key);break;
     case 'gapSource':await switchProvider(key);break;
     case 'externalProvider':{
       if(key==='tax'){await openTaxBrowser();break}
       if(!helper()||!['fidelity','zerodha','atwork','etrade'].includes(key))break;
       const result=await window.itrSnapPortal('external:'+key);
       if(result.error)alertUser('Open the provider in your regular browser and add the export here.');
       break;
     }
     case 'skipReport':{
       const target=nextReport();
       if(intake.connecting){alertUser('Wait for this step to finish.');break}
       if(target){intake.attempts[target]='skipped';intake.bridge='Skipped '+requestNames[target]+'.';showPickup();await handleProgress()}
       break;
     }
     case 'need':if(Object.hasOwn(situations,key)){
       d.guide[key]=!d.guide[key];d.checks.data=false;d.checks.utility=false;mark();
       if(d.inbox.files.length){
         d.inbox.applied=false;
         render();
       }else {el('finder').outerHTML=statementChecklist();if(!intake.portal.active&&intake.source==='groww')bridgeDisplay()}
     }break;
     case 'togglePickup':if(!intake.connecting){setAutomatic(!intake.auto);intake.bridge=intake.auto?'Watching for supported downloads.':'Automatic pickup is paused.';bridgeDisplay()}break;
     case 'portal':if(key==='close'&&(intake.portal.pending||intake.portal.arriving))promptBox('End the portal session?','<p>Uncollected downloads will be discarded.</p>','End session',()=>portalAction('close'));else await portalAction(key);break;
     case 'pickDocs':el('docPicker').click();break;
     case 'retryDoc':{
        const r=intake.rejected[key],password=el('pass'+key)?.value||'';
        if(r.locked&&!password){el('pass'+key).focus();alertUser('Enter the file password.');return}
        const type=el('kind'+key).value;
        intake.rejected.splice(+key,1);await ingest([r.file],type,password);break;
     }
     case 'dismissDoc':intake.rejected.splice(+key,1);render();break;
     case 'reply':optAnswer(key,ans);break;
     case 'numberDoc':{
        const input=el('amount_'+key);
        if(!input.value||!input.reportValidity()){input.focus();alertUser('Enter a whole-rupee figure first.');return}
        optAnswer(key,'n'+input.valueAsNumber);break;
     }
     case 'undoDoc':{
       delete d.inbox.answers[key];
       if(key==='profile')d.profile='';
       if(key==='benefit')delete d.inbox.answers.missing_salary;
       if(key.startsWith('copies_'))d.inbox.answers={};
       d.inbox.applied=false;mark();render();break;
     }
     case 'removeDoc':promptBox('Remove this statement?','<p>We will recheck the remaining documents and clear earlier matching decisions. Removing the final file restores earlier figures where you haven’t edited them.</p>','Remove',()=>removeInput(+key));break;
     case 'applyDocs':{
       if(intake.rejected.length)return;
       const next=structuredClone(d);
       TaxMatch.apply(next);d=restoreCase(next);page='guide';mark();render(true);alertUser('Reconciled amounts applied. Check your filing plan below.');break;
     }
    }
   }catch(error){alertUser(error.message||'Please review the statement again.')}
 });
}
