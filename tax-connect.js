// The selected evidence year applies only to this Documents session.
// The calculator and encrypted return remain locked to FY 2025–26.
const taxYears=[2025,2024,2023,2022,2021];
const yearSpan=y=>y+'–'+String(y+1).slice(-2);
const yearLabel=y=>'FY '+yearSpan(y)+' · AY '+yearSpan(y+1);
const evidenceOnly=()=>intake.source==='tax'&&(intake.task==='fast'||intake.fy!==2025);
const reportYears=taxYears.filter(y=>y>=2022);
const reportBatch=()=>intake.task==='fast'&&['all','reports'].includes(intake.batch);
for(const y of taxYears)requestNames['filed-'+y]='ITR · AY '+yearSpan(y+1);
for(const y of reportYears)requestNames['exchange-'+y]='Foreign Assets Information · CY '+y;
function batchPlan(){
 const wanted=intake.batch==='all'?taxYears.map(y=>'filed-'+y):[];
 wanted.push(...reportYears.map(y=>'exchange-'+y));
 return wanted;
}
function batchTargets(){
 const wanted=batchPlan();
 const files=compareSources();
 return wanted.filter(key=>{
   const year=Number(key.slice(-4));
   return !files.some(s=>!s.issue&&(key.startsWith('filed-')?s.itr?.fy===year&&s.itr?.returns:s.exchange?.records.some(r=>r.year===year)));
 });
}
const batchLabel=()=>intake.batch==='all'?'Five returns & foreign asset reports':'Foreign asset reports only';
const taxTargets=()=>intake.task==='fast'?(reportBatch()?batchTargets():['filed']):intake.fy===2025?reportPlan('tax',d):['ais','26as','prefill'];
// A manual download counts only when the reader identifies its kind and year.
function remainingDownloads(){
 const targets=taxTargets();
 if(!evidenceOnly()||reportBatch())return targets;
 return targets.filter(key=>!intake.evidence.some(row=>!row.error&&!row.history?.issue&&
   row.fy===intake.fy&&row.info?.kind===key&&row.info.period==='match'&&
   (key!=='filed'||row.history?.itr?.returns&&row.history.itr.fy===intake.fy)));
}
function helperInstructions(){
 if(!reportBatch())return '';
 return `<div class="box mt" id="batchHelper">
  <strong>Get several years in Chrome or Edge</strong>
  <p class="small mt">${helper()?'The desktop app connects to the extension when you choose a folder for automatic pickup.':'After sign-in, start the extension on the portal tab and drop the downloaded files here.'}</p>
  <details class="mt"><summary>Set up the extension once</summary>
   <p class="small">${helper()?'Choose a folder above to open the local connection page in your default browser. If an official listing is available, select Install ITRSnap there and approve it in the browser. Return to the connection tab to continue.':'Use the desktop app to connect automatically. In this HTML edition, you can import downloaded files yourself.'} Your browser handles updates for store installs.</p>
   <p class="small">If there’s no listing yet, you can still download manually. For development builds only, use the steps below.</p>
   <details><summary>Test an unpacked extension</summary><ol class="small">
   <li>${helper()?'Save the helper below. Keep the new folder in Downloads or move it to a permanent location first.':'Use the browser-helper folder included with the desktop app or the project source.'}</li>
   <li>Open <b>chrome://extensions</b> or <b>edge://extensions</b>. Turn on Developer mode, choose <b>Load unpacked</b> and select that folder.</li>
   <li>If you updated the same folder, click Reload. Check for version 0.3.1. If your old extension was a separate copy, remove that copy and load the new folder. Allow access to the local connection page. Use this browser as your default.</li>
   </ol>
   ${helper()?button('Save extension folder','plan:extension'):''}
   <p id="extensionStatus" role="status" class="small mt"></p></details>
  </details>
  <p class="small mt">Each run requests the selected group again. Review prompts on the portal yourself.</p>
 </div>`;
}
async function saveBrowserHelper(){
 const status=el('extensionStatus');
 if(!status||!helper()||intake.portal.active||intake.connecting)return;
 const session=intake.session;
 intake.connecting=true;
 try{
   const result=await window.itrSnapPortal('export-helper');
   if(!/^ITRSnap-helper-[a-zA-Z0-9]{6}$/.test(result?.folder))throw Error();
   status.textContent='Saved in Downloads → '+result.folder+'. Choose this folder in Load unpacked.';
 }catch{status.textContent='Couldn’t save the extension. Use the browser-helper folder from the project instead.'}
 finally{if(session===intake.session)intake.connecting=false}
}
function browserSignIn(){
 const folder=taxFolderWatch.visible();
 return `${taxFolderWatch.launch()}
   <div class="mt">${button(folder?'Sign in without a folder':'Sign in with my browser','externalProvider:tax',folder?'link':'primary')}</div>`;
}
function browserHelp(){
 return `<details class="mt"><summary>Permission denied in your usual browser?</summary>
   <p class="small">Open the official homepage and select Login. Check that your browser allows cookies and JavaScript for this site. If access is still denied, contact the e-Filing helpdesk.</p>
   <div class="small">${external(docs+'using-the-portal/browser-support','Browser requirements')} · ${external(docs+'contact-us','e-Filing helpdesk')}</div></details>`;
}
// Track the selected periods, independently of how many files were opened.
function regularFastReview(){
 return intake.source==='tax'&&intake.task==='fast'&&!intake.portal.active&&(intake.taxBrowser||!helper());
}
function reconciliationProgress(){
 if(!intake.evidence.length)return '';
 const report=compareNow();
 if(report.blocked)return '<div class="box warn" role="alert">Comparison stopped. The taxpayer IDs differ. Check your reference documents.</div>';
 const totals=report.years.reduce((total,year)=>{
   const {gaps,pending}=reviewCounts(year.rows);
   return {gaps:total.gaps+gaps,pending:total.pending+pending};
 },{gaps:0,pending:0});
 const locks=intake.evidence.filter(f=>f.locked).length;
 return `<div class="box mt" id="autoComparison" role="status">
  <strong>Automatic comparison</strong>
  <p class="small">${report.govCount} government rows · ${report.count} dated transactions</p>
  <p class="small">${locks?locks+' locked. Unlock in Reference documents to compare.':report.govCount||report.count?totals.gaps+' possible gaps · '+totals.pending+' checks pending. Review the worksheet before drawing conclusions.':'Waiting for readable foreign asset reports or broker records.'}</p>
 </div>`;
}
function fastDownloadStatus(){
 if(!regularFastReview())return '';
 const plan=reportBatch()?batchPlan():['filed'];
 const missing=remainingDownloads();
 const count=plan.length-missing.length;
 const group=(label,kind)=>{
   const keys=plan.filter(k=>k.startsWith(kind));
   if(!keys.length)return '';
   return `<h3 class="mt">${label}</h3><div class="reportYears">${keys.map(k=>{
     const year=k==='filed'?intake.fy:Number(k.slice(-4));
     const period=kind==='filed'?'AY '+yearSpan(year+1):'CY '+year;
     const read=!missing.includes(k);
     return `<span class="${read?'readYear':''}" data-period="${k}">${period} <b>${read?'✓ Matched':'Pending'}</b></span>`;
   }).join('')}</div>`;
 };
 return `<section class="card" id="fastDownloadStatus">
   <h2>FAST-DS reports</h2>
   <p role="status" class="mt"><b>${count} of ${plan.length} matched</b> · ${missing.length} pending</p>
   <progress value="${count}" max="${plan.length}" aria-label="Matched reports"></progress>
   ${group('Filed returns','filed')}${group('Foreign Assets Information','exchange')}${reconciliationProgress()}
   <p class="small muted mt">Each matching report and year counts once. Some years may be unavailable. Check any revisions before comparing.</p>
   ${count?`<div class="mt">${button('Review available records','go:fast')}</div><p class="small">Opening the worksheet stops folder pickup. Your records stay in this window.</p>`:''}
 </section>`;
}
function nextDownload(remaining){
 if(reportDelivery.active())return '';
 if(!remaining.length)return '<p class="small mt">All selected years matched. Review your records on FAST-DS.</p>';
 const total=reportBatch()?batchPlan().length:1;
 const key=remaining[0];
 const filed=key.startsWith('filed');
 const year=key==='filed'?intake.fy:Number(key.slice(-4));
 return `<div class="mt" id="nextDownload">
  <span class="mobileMatchCount">${total-remaining.length} of ${total} matched · ${remaining.length} pending</span>
  <b>Next download · ${filed?'ITR for AY '+yearSpan(year+1):'Foreign assets for CY '+year}</b>
  <p class="small">${filed?'In View Filed Returns, get the uploaded JSON or complete ITR PDF. An acknowledgement or pre-filled JSON won’t count.':'Go to AIS → Compliance Portal → Reports → Foreign Assets Information. Select the calendar year and download the PDF.'}</p>
  <p class="small">You can add available years in any order.</p></div>`;
}
function yearPicker(){
 const remaining=intake.portal.active?taxTargets():remainingDownloads();
 const fast=intake.task==='fast';
 return `<div class="purpose mt"><h2>What do you need help with?</h2>
  <div role="group" aria-label="Choose a task" class="taxTasks">
    <button type="button" data-action="purpose:itr" aria-pressed="${!fast}">File or review an ITR</button>
    <button type="button" data-action="purpose:fast" aria-pressed="${fast}">FAST-DS 2026</button>
  </div>
  <label for="reportYear">${fast?'Which records do you need?':'When did you earn this income?'}</label>
  <select id="reportYear">${fast?`<option value="all" ${intake.batch==='all'?'selected':''}>Five ITRs + foreign asset reports</option>
   <option value="reports" ${intake.batch==='reports'?'selected':''}>Foreign asset reports only</option>`:''}${taxYears.map(y=>`<option value="${y}" ${!reportBatch()&&intake.fy===y?'selected':''}>${yearLabel(y)}${fast?' · ITR only':''}</option>`).join('')}</select>
  <p class="small muted mt">${reportBatch()?(intake.batch==='all'?'Filed returns for AY 2022–23 to 2026–27 and ':'')+'Foreign Assets Information for calendar years 2022–25, where available. Each year counts once.':`1 April ${intake.fy} to 31 March ${intake.fy+1}`}</p>
    ${fast?`<p class="small">FAST-DS is a separate disclosure covering eligible omissions across years. ${today()>'2026-12-31'?'The published Form 1 window ended on 31 December 2026.':'Published Form 1 window · 16 August to 31 December 2026.'}</p>`:
     intake.fy!==2025?'<p class="small">Earlier years support document review only. Tax calculations and reconciliation cover FY 2025–26.</p>':''}
  ${regularFastReview()?nextDownload(remaining):`<p class="small mt"><b>${remaining.length?'Reports to get':'The selected reports are already in your files.'}</b>${remaining.length?'<br>':''}${remaining.map(k=>requestNames[k]).join(' · ')}</p>`}
 </div>`;
}
function reportHelp(){
 const fast=intake.task==='fast';
 const wanted=intake.portal.active?taxTargets():remainingDownloads();
 const steps=[];
 if(fast){
   if(intake.batch!=='reports'&&wanted.some(k=>k.startsWith('filed'))){
     steps.push('e-File → Income Tax Returns → View Filed Returns.');
     steps.push('For '+(reportBatch()?'each missing assessment year':'AY '+yearSpan(intake.fy+1))+', choose the uploaded ITR JSON where available or the complete filed ITR PDF. Check revisions yourself. The ITR-V acknowledgement alone is insufficient.');
   }
   if(reportBatch()&&wanted.some(k=>k.startsWith('exchange-')))
     steps.push('AIS → Compliance Portal → Reports → Foreign Assets Information. Select each missing calendar year and download the PDF. Confirm if prompted.');
 }else{
   if(wanted.includes('ais'))steps.push('AIS → Proceed → FY '+yearSpan(intake.fy)+' → PDF or CSV.');
   if(wanted.includes('26as'))steps.push('e-File → Income Tax Returns → View Form 26AS → TRACES → AY '+yearSpan(intake.fy+1)+' → text or PDF.');
   if(wanted.includes('prefill'))steps.push('Income Tax Returns → Download Pre-Filled Data → AY '+yearSpan(intake.fy+1)+' → JSON.');
 }
 if(!steps.length)return '';
 return `<details class="mt" ${intake.taxBrowser?'open':''}><summary>Where to find these statements</summary>
 <ol id="reportDirections" class="small">${steps.map(s=>'<li>'+s+'</li>').join('')}</ol>
 ${external(docs+(fast?'help/how-to-know-the-itr-status':'ais-faq'),'Official guide')}</details>`;
}
function taxPortalPane(sourceLabel){
 const state=intake.portal,stage=state.stage,fast=intake.task==='fast';
 const status=`<p id="bridge" role="status" class="small mt">${esc(intake.bridge)}</p>`;
 const show=button('Show portal','portal:start'),close=button('End session','portal:close','link');
 const connected=button('Choose after sign-in','portal:connect','link');
 const ready=(state.active?taxTargets():remainingDownloads()).length>0;
 const worksheet=fast?button(checkPlanStatus()?'Compare records on FAST-DS':'Open FAST-DS worksheet','go:fast',checkPlanStatus()?'primary':'link'):'';
 const mode=`<b>${fast?'FAST-DS 2026':'Income tax return'}</b><p class="small">${reportBatch()?batchLabel():yearLabel(intake.fy)}</p>`;
 if(stage==='login')return `${sourceLabel}<div id="pickup" class="connectBox mt">
    <div class="row"><i class="dot"></i><b>Waiting for your dashboard</b></div>
    <p>Choose Login in the portal window and complete verification there. ${intake.preplanned?'ITRSnap will fetch the selected reports when it detects your dashboard.':'ITRSnap will come back so you can choose a year and reports.'}</p>
    ${intake.preplanned?mode:''}
    <p class="small">If you’re already signed in, open Dashboard in that window. If sign-in fails, end the session and use your usual browser.</p>
    <div class="flex mt">${show}${close}</div></div>${status}`;
 if(stage==='expired'||stage==='closed')return `${sourceLabel}<div id="pickup" class="connectBox mt">
   <b>${stage==='closed'?'Portal window closed':'The collection window expired'}</b>
   <p>End this session before starting another connection.</p>
   ${state.pending?button('Import downloads','portal:collect','primary'):''} ${close}</div>${status}`;
 if(stage==='choose')return `<div class="spread">${sourceLabel}<span class="tag">Dashboard detected</span></div>
   <div id="pickup">${yearPicker()}
   <div class="flex mt">${state.pending||state.arriving?(state.pending?button('Import downloads','portal:collect'):'Finishing a download…'):
    ready?button(reportBatch()?'Get missing reports':fast?'Get filed return':'Get my reports','plan:fetch','primary'):fast?'':button('Review figures','go:guide','primary')}${worksheet}</div>
   <p class="small muted mt">Leave Documents open. Collection runs for up to 10 minutes. You handle approvals on the portal.</p>
   <div class="flex mt">${show}${close}</div></div>${status}`;
 if(stage==='fetch'){
   const complete=intake.queue.length&&!nextReport();
   return `<div class="spread"><div>${mode}</div><span class="tag">${complete?'Review files':intake.auto?'Collecting':'Paused'}</span></div>
   <div class="box"><div id="pickup">${pickup()}</div></div>
   ${status}
   <div class="flex mt">${show}${complete?button('Choose another year','portal:changePlan'):button(intake.auto?'Pause':'Resume','togglePickup','link')}${close}</div>
   ${worksheet}${reportHelp()}`;
 }
 if(!helper()||intake.taxBrowser){
   return `${sourceLabel}${yearPicker()}${status}
    ${intake.taxBrowser?'':'<div class="mt">'+external(reportSources.tax.url,'Open the official portal')+'</div>'}
    ${intake.taxBrowser?'':'<p class="small mt">Download the reports in your browser. ITRSnap can only read files you share here.</p>'}
    ${reportDelivery.panel()}${helperInstructions()}${reportDelivery.active()?'':folderPanel()+reportHelp()}${worksheet}${browserHelp()}
    ${helper()?button('Back to sign-in options','plan:home','link'):''}`;
 }
 const choose=intake.chooseFirst;
 const attempted=intake.taxBlocked;
 return `${sourceLabel}${choose?yearPicker():''}
  ${reportDelivery.panel()}
  <div class="connectBox mt">
   <strong>${ready?reportBatch()?'Manual downloads':'Sign in with your browser':'Tax reports already added'}</strong>
   ${choose?'':'<p>'+yearLabel(intake.fy)+'</p>'}
   ${ready?`<p>${choose?'Download the selected reports':'Download '+new Intl.ListFormat('en-IN').format(taxTargets().map(k=>k==='prefill'?'pre-filled data':requestNames[k]))} on the official portal. Your login stays in your browser.</p>
    ${browserSignIn()}`:'<p>Review the figures and any gaps.</p>'}
   ${choose?'':'<div class="mt">'+button('Another year or FAST-DS','plan:choose','link')+'</div>'}
  </div>${status}${worksheet}${helperInstructions()}
  ${attempted?'':`<div class="mt">
    <b>Automatic fetch · Experimental</b>
    <p class="small">Sign in through a separate window for automatic downloads. The portal may refuse access.</p>
    <div class="flex mt">${ready?button('Try automatic fetch','portal:planned'):''}${connected}</div>
   </div>`}
  ${choose?reportHelp()+button('Back to sign-in options','plan:home','link'):''}
  ${browserHelp()}
  ${choose||attempted?'':`<details class="mt"><summary>Manual pickup in a connected window</summary>
   <p class="small">For FY 2025–26 only. Choose and download each report in the window yourself.</p>
   ${button('Open assisted window','portal:start','link')}</details>`}`;
}
function updateTaxSelection(task,fy){
 const batch=task==='fast'&&['all','reports'].includes(fy)?fy:'';
 if(batch)fy=2025;
 if(!['itr','fast'].includes(task)||!taxYears.includes(fy)||intake.busy||intake.connecting||
    intake.portal.active&&intake.portal.stage!=='choose')return;
 if(task===intake.task&&batch===intake.batch&&fy===intake.fy)return;
 stopFolder();intake.task=task;intake.fy=fy;intake.batch=batch;intake.bridge='';
 render();
}
async function startTaxPlan(){
 if(intake.portal.stage!=='choose'||!taxTargets().length||intake.busy||intake.connecting)return;
 await portalAction('plan:'+(reportBatch()?(intake.batch==='all'?'history':'reports'):intake.task)+':'+intake.fy);
 if(intake.auto&&intake.portal.stage==='fetch')await portalAction('sync:'+nextReport());
}
function taxPlanReset(){
 intake.chooseFirst=false;intake.preplanned=false;intake.taxBrowser=false;
 intake.fy=2025;intake.task='itr';intake.batch='';intake.onlyFY=false;
}
function checkPlanStatus(){
 return intake.portal.stage==='fetch'&&intake.queue.length>0&&!nextReport();
}
async function handleProgress(){
 if(!checkPlanStatus()||!intake.auto)return;
 if(intake.source==='tax'&&!evidenceOnly())intake.returnChecked=true;
 setAutomatic(false);
 if(page==='documents'&&!evidenceOnly())refreshInbox();
 else bridgeDisplay();
 if(helper())await window.itrSnapPortal('return').catch(()=>{});
}
