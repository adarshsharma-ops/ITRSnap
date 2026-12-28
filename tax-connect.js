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
function batchTargets(){
 const wanted=intake.batch==='all'?taxYears.map(y=>'filed-'+y):[];
 wanted.push(...reportYears.map(y=>'exchange-'+y));
 const files=compareSources();
 return wanted.filter(key=>{
   const year=Number(key.slice(-4));
   return !files.some(s=>!s.issue&&(key.startsWith('filed-')?s.itr?.fy===year&&s.itr?.returns:s.exchange?.records.some(r=>r.year===year)));
 });
}
const batchLabel=()=>intake.batch==='all'?'Five returns & foreign asset reports':'Foreign asset reports only';
const taxTargets=()=>intake.task==='fast'?(reportBatch()?batchTargets():['filed']):intake.fy===2025?reportPlan('tax',d):['ais','26as','prefill'];
function yearPicker(){
 const fast=intake.task==='fast';
 return `<div class="purpose mt"><h2>What do you need help with?</h2>
  <div role="group" aria-label="Choose a task" class="taxTasks">
    <button type="button" data-action="purpose:itr" aria-pressed="${!fast}">File or review an ITR</button>
    <button type="button" data-action="purpose:fast" aria-pressed="${fast}">FAST-DS 2026</button>
  </div>
  <label for="reportYear">${fast?'Which records do you need?':'When did you earn this income?'}</label>
  <select id="reportYear">${fast?`<option value="all" ${intake.batch==='all'?'selected':''}>Five ITRs + foreign asset reports</option>
   <option value="reports" ${intake.batch==='reports'?'selected':''}>Foreign asset reports only</option>`:''}${taxYears.map(y=>`<option value="${y}" ${!reportBatch()&&intake.fy===y?'selected':''}>${yearLabel(y)}${fast?' · ITR only':''}</option>`).join('')}</select>
  <p class="small muted mt">${reportBatch()?(intake.batch==='all'?'Filed returns for AY 2022–23 to 2026–27 and ':'')+'Foreign Assets Information for calendar years 2022–25, where available. We skip records already read.':`1 April ${intake.fy} to 31 March ${intake.fy+1}`}</p>
    ${fast?`<p class="small">FAST-DS is a separate disclosure covering eligible omissions across years. ${today()>'2026-12-31'?'The published Form 1 window ended on 31 December 2026.':'Published Form 1 window · 16 August to 31 December 2026.'}</p>`:
     intake.fy!==2025?'<p class="small">Earlier years support document review only. Tax calculations and reconciliation cover FY 2025–26.</p>':''}
  <p class="small mt"><b>${taxTargets().length?'Reports to get':'The selected reports are already in your files.'}</b>${taxTargets().length?'<br>':''}${taxTargets().map(k=>requestNames[k]).join(' · ')}</p>
 </div>`;
}
function reportHelp(){
 const fast=intake.task==='fast';
 return `<details class="mt" ${intake.taxBrowser?'open':''}><summary>Where to find these statements</summary>
 <ol class="small">${fast?`<li>e-File → Income Tax Returns → View Filed Returns.</li>
 <li>For ${reportBatch()?'each selected year':'AY '+yearSpan(intake.fy+1)}, choose the uploaded ITR JSON where available or the complete filed ITR PDF. Check any revisions yourself. The ITR-V acknowledgement alone is insufficient.</li>
 <li>Open AIS → Compliance Portal → Reports → Foreign Assets Information. Select a calendar year, choose Download PDF and confirm if prompted. Enter any PDF password here on your device.</li>`:
 `<li>AIS → Proceed → FY ${yearSpan(intake.fy)} → PDF or CSV.</li>
 <li>e-File → Income Tax Returns → View Form 26AS → TRACES → AY ${yearSpan(intake.fy+1)} → text or PDF.</li>
 <li>Income Tax Returns → Download Pre-Filled Data → AY ${yearSpan(intake.fy+1)} → JSON.</li>`}</ol>
 ${external(docs+(fast?'help/how-to-know-the-itr-status':'ais-faq'),'Official guide')}</details>`;
}
function taxPortalPane(sourceLabel){
 const state=intake.portal,stage=state.stage,fast=intake.task==='fast';
 const status=`<p id="bridge" role="status" class="small mt">${esc(intake.bridge)}</p>`;
 const show=button('Show portal','portal:start'),close=button('End session','portal:close','link');
 const connected=button('Connect & sign in','portal:connect','primary');
 const ready=taxTargets().length>0;
 const worksheet=fast?button(checkPlanStatus()?'Compare records on FAST-DS':'Open FAST-DS worksheet','go:fast',checkPlanStatus()?'primary':'link'):'';
 const mode=`<b>${fast?'FAST-DS 2026':'Income tax return'}</b><p class="small">${reportBatch()?batchLabel():yearLabel(intake.fy)}</p>`;
 if(stage==='login')return `${sourceLabel}<div id="pickup" class="connectBox mt">
    <div class="row"><i class="dot"></i><b>Waiting for your dashboard</b></div>
    <p>Choose Login and complete verification in the portal window. ITRSnap will come back when it recognises your dashboard.</p>
    <p class="small">If you’re already signed in, open Dashboard in that window. If access fails, end the session and choose manual download.</p>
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
 const regular=helper()?button('Open portal for manual download','externalProvider:tax','link'):external(reportSources.tax.url,'Open portal for manual download');
 if(!helper()||intake.taxBrowser||intake.taxBlocked||intake.chooseFirst){
   return `${sourceLabel}${yearPicker()}
    ${helper()&&!intake.taxBlocked&&!intake.taxBrowser&&ready?`<div class="mt">${button('Connect & fetch after sign-in','portal:planned','primary')}</div>`:''}
    ${worksheet}${status}
    <p class="small mt">${intake.taxBrowser?'Your browser stays separate. Download the selected reports there and add them below.':'Regular browser sign-in is manual. Download the reports and add them below.'}</p>
    ${intake.taxBrowser?'':`<div class="mt">${regular}</div>`}
    ${intake.taxBlocked?'<p class="small">For continuing access problems, use Contact Us on incometax.gov.in.</p>':''}
    ${reportHelp()}${folderPanel()}
    ${helper()&&!intake.taxBlocked?button(intake.taxBrowser?'Leave manual mode':'Back to sign-in','plan:home','link'):''}`;
 }
 return `${sourceLabel}
  <div class="connectBox mt">
   <strong>Get reports after sign-in</strong>
   <p>Sign in on the official site. ITRSnap will bring you back to choose an ITR year or FAST-DS 2026.</p>
   <div class="flex mt">${connected}${button('Choose year first','plan:choose','link')}</div>
   <small>Experimental · You handle OTPs and approvals. Nothing is filed.</small>
  </div>${status}
  <div class="mt">${regular}</div>
  <p class="small muted">Your regular browser can’t signal sign-in. Use it to download files if the connected window is blocked.</p>
  <details class="mt"><summary>Manual pickup in a connected window</summary>
   <p class="small">For FY 2025–26 only. Choose and download each report in the window yourself.</p>
   ${button('Open assisted window','portal:start','link')}</details>`;
}
function updateTaxSelection(task,fy){
 const batch=task==='fast'&&['all','reports'].includes(fy)?fy:'';
 if(batch)fy=2025;
 if(!['itr','fast'].includes(task)||!taxYears.includes(fy)||intake.busy||intake.connecting||
    intake.portal.active&&intake.portal.stage!=='choose')return;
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
 setAutomatic(false);bridgeDisplay();
 if(helper())await window.itrSnapPortal('return').catch(()=>{});
}
