// Evidence is temporary and never enters the current tax year's matching engine.
function exchangeLocks(){
 return intake.evidence.filter(r=>r.locked&&r.request?.startsWith('exchange-')&&/\.pdf$/i.test(r.file.name));
}
function exchangeUnlock(){
 const n=exchangeLocks().length;
 if(!n)return '';
 return `<div class="box mt"><b>Unlock ${n===1?'the government report':n+' government reports'}</b>
   <p class="small">Use the PDF password shown by the Compliance Portal. For individuals this is usually your lowercase PAN followed by your date of birth in DDMMYYYY format. This stays on your device.</p>
   <label>PDF password<input id="exchangePassword" type="password" autocomplete="off" maxlength="512"></label>
   ${button(n===1?'Unlock report':'Use for these '+n+' reports','evidence:batch')}</div>`;
}
async function unlockExchange(){
 const input=el('exchangePassword');
 if(!input?.value)return input?.focus();
 const secret=input.value,session=intake.session,locked=exchangeLocks();
 input.value='';intake.busy=true;
 try{
   for(const r of locked){
     if(session!==intake.session)break;
     await readEvidence(r,secret);
     if(session===intake.session&&intake.queue.includes(r.request)&&!r.locked)
       intake.attempts[r.request]=r.history?.exchange&&!r.history.issue?'received':'review';
   }
 }finally{
   if(session===intake.session){
     intake.busy=false;resetComparison();
     if(page==='fast')render();else refreshInbox();
     if(locked.some(r=>r.locked))alertUser('Some PDFs are still locked. Check the password for those reports.');
   }
 }
}
function evidencePanel(records=intake.evidence){
 if(!records.length&&!evidenceOnly())return '';
 const fast=(intake.task==='fast'||records.some(x=>x.task==='fast'));
 return `<section class="card" id="taxEvidence"><div class="spread">
  <h2>Reference documents</h2><span class="tag gray">${records.length} added</span></div>
  <p class="subhead">For review only. These files stay in this window, outside your current ITR and encrypted save. Keep your originals.</p>
  ${exchangeUnlock()}
  ${records.map((row,i)=>{
    const {info,file,fy}=row;
    const recognised=info&&info.kind!=='unknown',broker=row.history?.broker,exchange=row.history?.exchange;
    const itr=row.history?.itr;
    const readReturn=itr?.returns&&Number.isInteger(itr.fy)&&!row.history.issue;
    const needsReturn=row.task==='fast'&&!row.error&&!row.history;
    const title=readReturn?'Filed ITR · AY '+yearSpan(itr.fy+1):
      needsReturn?(info?.kind==='prefill'?'Pre-filled data':info?.kind==='filed'?'Check return document':'Check file'):
      info?.kind==='filed'?'Return document':recognised?requestNames[info.kind]:'Check document';
    const guidance=needsReturn?'No filed ITR matched. In View Filed Returns, download the uploaded JSON or complete ITR PDF. An ITR-V only confirms receipt.':'';
    const schedules=info?[info.fa?'FA':'',info.fsi?'FSI':''].filter(Boolean):[];
    const period=!info?'':info.period==='match'?'Year label matches':info.period==='conflict'?'Year conflict · check the original':'Year unconfirmed · check the original';
    return `<div class="lined">
     <div class="spread"><b>${broker?esc(broker.provider||'Stock plan')+' · '+broker.events.length+' transactions':exchange?'Foreign Assets Information · '+exchange.records.length+' rows':title}</b>${button('Remove','evidence:remove:'+i,'bare danger')}</div>
     <p class="small">${row.request?.startsWith('exchange-')?'Requested CY '+fy+' · ':broker||exchange||row.autoYear||needsReturn||readReturn?'':(Number.isInteger(fy)?yearLabel(fy)+' · ':'')}${esc(friendlyName(file.name))}</p>
     <p class="small">${esc(row.error||row.history?.issue||guidance||(broker||exchange?'See the year-by-year comparison on FAST-DS.':readReturn?'Return year detected. Check the filing version.':period))}</p>
     ${schedules.length?`<p class="small">Schedule headings found · ${schedules.join(', ')}. Check the entries yourself.</p>`:''}
     ${row.locked&&!exchangeLocks().includes(row)?`<label>Document password<input type="password" autocomplete="off" id="evidencePass${i}"></label>${button('Unlock document','evidence:unlock:'+i)}`:''}
     ${typeof window.showSaveFilePicker==='function'?button('Save original locally','evidence:save:'+i,'link'):''}
    </div>`;
  }).join('')}
  ${fast?`<div class="box"><h3>For FAST-DS</h3><p class="small">Add Fidelity, Morgan Stanley and Foreign Assets Information reports on FAST-DS. ITRSnap compares readable rows by year. Review the results before deciding whether anything was missed.</p>
   <p class="small">Review all affected years together. You can include years outside the download list in the itemised worksheet.</p>
   ${button('Review FAST-DS 2026','go:fast','link')}</div>`:''}
 </section>`;
}
async function readEvidence(row,secret=''){
 row.info=null;row.history=null;row.residence='';row.locked=false;row.error='';
 try{
   const data=await TaxFiles.read(row.file,secret);
   row.info=TaxEvidence.inspect(data,row.fy);
   await indexHistory(row,data,row.autoYear);
   if(row.info.kind==='filed'&&row.info.period==='match')row.residence=FastClues.inspect(data,row.fy);
 }catch(e){
   row.locked=e.code==='PASSWORD';
   row.error=row.locked?'Enter the file password to check the year.':'Could not read this document. Check the original file.';
 }
}
async function addEvidence(input,autoYear=false,request=''){
 if(intake.busy||d.sample)return;
 const session=intake.session,fy=Number(request.split('-')[1])||intake.fy,task=autoYear?'fast':intake.task;
 const files=Array.from(input);
 if(files.length+intake.evidence.length>32){alertUser('Keep at most 32 reference files here. Remove a file first.');return}
 intake.busy=true;intake.hint='';
 try{
   for(const file of files){
     if(!file.size||file.size>20*1024*1024||!/\.(pdf|xlsx|txt|json|tsv|csv|zip)$/i.test(file.name)){
       intake.hint='Use a supported, non-empty document up to 20 MB.';continue;
     }
     const hash=await TaxMatch.hash(await file.arrayBuffer());
     if(session!==intake.session)return;
     if(intake.evidence.some(x=>x.hash===hash)){intake.hint='Duplicate reference file skipped.';continue}
     const row={file,fy,task,hash,autoYear,request};
     await readEvidence(row);
     if(session!==intake.session)return;
     intake.evidence.push(row);resetComparison();
   }
 }finally{if(session===intake.session){intake.busy=false;if(page==='fast')render();else refreshInbox()}}
}
async function evidenceAction(action,index){
 if(action==='batch'&&!intake.busy)return unlockExchange();
 const row=intake.evidence[index],session=intake.session;
 if(!row||intake.busy)return;
 if(action==='remove'){intake.evidence.splice(Number(index),1);resetComparison();if(page==='fast')render();else refreshInbox();return}
 if(action==='unlock'){
   const input=el('evidencePass'+index);if(!input?.value)return input?.focus();
   intake.busy=true;
   try{await readEvidence(row,input.value)}
   finally{input.value='';if(session===intake.session){intake.busy=false;resetComparison();if(page==='fast')render();else refreshInbox()}}
 }
 if(action==='save'&&window.showSaveFilePicker){
   try{
     const ext=row.file.name.split('.').at(-1).toLowerCase();
     const handle=await window.showSaveFilePicker({suggestedName:'ITRSnap-reference-'+(Number(index)+1)+'.'+ext});
     if(session!==intake.session)return;
     const sink=await handle.createWritable();
     await sink.write(row.file);await sink.close();alertUser('Original saved locally.');
   }catch(e){if(e.name!=='AbortError')alertUser('Could not save. Keep the original in a private folder.')}
 }
}
