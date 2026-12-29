// No external services or personal information. HTML, reports and sign-in are simulated.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('../portal/start.cjs');
const {install}=require('../portal/start.cjs');
const {reportSources}=require('../statement-guide.js');
const url=pathToFileURL(path.resolve(__dirname,'../ITRSnap.html')).href;
const home=reportSources.tax.url,share=reportSources.shareworks.url,groww=reportSources.groww.url;
const insight='https://ais.insight.gov.in/',traces='https://services.tdscpc.gov.in/';
const dashboard=home+'dashboard',dashboardButton='<a href="'+dashboard+'">Dashboard</a>';
const year=(basis,range)=>'<select aria-label="'+basis+'"><option>2024-25</option><option>'+range+'</option></select>';
const fy=year('Financial Year','2025-26'),ay=year('Assessment Year','2026-27');
const text='Annual Information Statement\nFinancial Year 2025-26\n2 SFT-016(SB) Savings Interest Bank 1 80\n4 SFT-017 Sale of listed equity 2 1,00,000';
const stockText='Financial Year 2025-26\nSymbol,Country,Vest Date,Release Date,Taxable Perquisite (INR)\nTEST,United States,2025-11-02,2025-11-03,35000';
const login='<input type=password><button>Sign in</button>';
const report=(heading,year,url,label)=>'<h1>'+heading+'</h1>'+year+'<a href="'+url+'">'+label+'</a>';
const cases=new Map([
 [home,login],[groww,login],[share,login],
 [dashboard,'<h1>Dashboard</h1><a href="'+insight+'" target="_blank">Annual Information Statement</a><a href="'+traces+'">View Form 26AS</a><a href="prefill">Download Pre-Filled Data</a>'],
 [insight,report('Annual Information Statement',fy,'ais.txt','Download AIS')],
 [traces,report('Form 26AS',ay,'credits.txt','Download Form 26AS')+dashboardButton],
 [home+'prefill',report('Download Pre-Filled Data',ay,'prefill.json','Download JSON')],
 [groww+'reports','<h1>Reports &amp; statements</h1><a href="fno">F&amp;O Tax report</a><a href="stocks">Stocks Capital Gains</a>'],
 [groww+'fno',report('F&amp;O Tax report',fy,'report.csv','Download')],
 [new URL('/activity',share).href,report('Activity Statement',fy,'RSU.csv','Download CSV')]
]);
const files=new Map([[insight+'ais.txt',text],[traces+'credits.txt','FORM 26AS\nFY 2025-26\nPART I\n1 Sample Corp SYNA54321X 15,35,000 90,000 90,000'],
 [home+'prefill.json',JSON.stringify({metadata:{financialYear:'2025-26'},form24q:{incomeDeductions:{salary:1200000,profitsInSalary:0,perquisitesValue:35000}}})],
 [groww+'report.csv','Financial Year 2025-26\nSegment,Turnover,Taxable Profit (INR)\nF&O,810000,18000'],
 [new URL('/RSU.csv',share).href,stockText]]);
(async()=>{
 const browser=await launchBrowser(undefined,true);
 const ctx=await browser.newContext({offline:true});
 const app=await ctx.newPage();
 app.setDefaultTimeout(9000);
 const errors=[],requests=[],open=[];
 app.on('pageerror',e=>errors.push(e.message));
 const click=key=>app.locator('[data-action="'+key+'"]').first().click();
 const idle=()=>app.waitForFunction(()=>!intake.connecting&&!intake.busy&&!intake.poll);
 const tick=async()=>{await idle();await app.evaluate(async()=>{intake.nextCheck=0;await checkDownloads()});await idle()};
 async function until(key){
   // Wait for actual asynchronous download completion, including when multiple
   // browser engines are running concurrently. Only accelerate report polling.
   const untilTime=Date.now()+14000;
   while(Date.now()<untilTime){
     await tick();
     const result=await app.evaluate(k=>intake.attempts[k],key);
     if(result==='received')return;
     if(['skipped','manual','review'].includes(result))break;
     await new Promise(resolve=>setTimeout(resolve,90));
   }
   assert.fail('Expected '+key+' · '+await app.locator('#portalPanel').innerText());
 }
 let win,remote;
 try{
  const close=await install({async newContext(){
    const x=remote=await browser.newContext({offline:true,acceptDownloads:true});
    x.on('page',p=>win=p);
    await x.route('**/*',route=>{
      const u=route.request().url();requests.push(u);
      if(route.request().method()!=='GET'){errors.push('non-GET');return route.abort()}
      if(cases.has(u))return route.fulfill({contentType:'text/html',body:cases.get(u)});
      if(files.has(u))return route.fulfill({contentType:'application/octet-stream',headers:{'Content-Disposition':'attachment; filename="'+u.split('/').pop()+'"'},body:files.get(u)});
      errors.push('Unexpected link '+u);return route.abort();
    });
    return x;
  }},app,url,async id=>open.push(id));
  await app.goto(url);await click('go:documents');
  assert.equal(await app.locator('[data-action="portal:planned"]').isVisible(),true);
  assert.equal(await app.locator('#drop').isVisible(),false);
  assert.equal(await app.locator('#finder').isVisible(),false);
  await app.getByText('Plan my documents manually',{exact:true}).click();
  assert.doesNotMatch(await app.locator('#finder').innerText(),/Form 16 from/);
  await click('need:job');
  assert.match(await app.locator('#finder').innerText(),/Form 16 from/);
  let focus=0;
  const front=app.bringToFront.bind(app);
  app.bringToFront=async()=>{focus++;await front()};
  assert.equal(await app.locator('[data-action="portal:connect"]').isVisible(),true);
  const taxButton=app.locator('[data-action="externalProvider:tax"]');
  const pickup=app.locator('[data-folder-watch="signin"]');
  assert.equal(await pickup.isVisible(),true);
  assert.equal(await app.locator('#portalPanel button.primary').innerText(),'Choose folder & sign in');
  assert.equal(await taxButton.innerText(),'Sign in without a folder');
  await app.evaluate(()=>{window.showDirectoryPicker=async()=>{throw new DOMException('Canceled','AbortError')}});
  await pickup.click();
  await app.getByText(/No folder connected/).waitFor();
  assert.deepEqual(open,[]);assert.equal(remote,undefined);
  await taxButton.click();await idle();
  assert.deepEqual(open.splice(0),['tax']);assert.equal(remote,undefined);
  await app.locator('#taxFolderControls').waitFor();
  assert.equal(await taxButton.count(),0);
  await click('plan:home');await click('portal:connect');await idle();
  const deniedURL='https://eportal.incometax.gov.in/iec/foservices/';
  cases.set(deniedURL,'Permission Denied!!');
  await win.goto(deniedURL+'#/login');await tick();
  assert.equal(await app.evaluate(()=>intake.auto),false);
  assert.match(await app.locator('#portalPanel').innerText(),/denied access/);
  assert.equal(await app.locator('[data-action="togglePickup"]').count(),0);
  assert.equal(await taxButton.innerText(),'Sign in without a folder');
  await taxButton.click();await idle();
  assert.deepEqual(open.splice(0),['tax']);assert.equal(remote.pages().length,0);
  assert.equal(await app.evaluate(()=>d.guide.job),true);
  assert.equal(await app.locator('[data-action="portal:planned"]').count(),0);
  console.log('PASS usual browser, cancelled picker, login denial, no retry, explicit handoff and return preserved');

  // Stand-in for the directory picker. No access to the real filesystem.
  async function mockFolder(){
    await app.evaluate(()=>{
      const entries=window.downloads=[];
      window.showDirectoryPicker=async({mode})=>{
        if(mode!=='read')throw Error('Unexpected folder permission');
        return {async *values(){yield* entries}};
      };
      const interval=window.setInterval;
      window.setInterval=(fn,ms)=>ms===2000?(window.scan=fn,interval(()=>{},60000)):interval(fn,ms);
    });
  }
  async function save(name,text){
    await app.evaluate(async([name,text])=>{
      const file=new File([text],name);
      window.downloads.push({kind:'file',name,getFile:async()=>file});
      await window.scan();await window.scan();
    },[name,text]);await idle();
  }
  await app.reload();await click('go:documents');await mockFolder();
  await pickup.click();await app.locator('#waitingFolder').waitFor();await idle();
  assert.deepEqual(open.splice(0),['tax']);
  assert.equal(await app.evaluate(()=>intake.portal.active),false);
  await save('income.txt','Annual Information Statement\nFinancial Year 2025-26\n1 TDS-192 Salary Employer 1 1235000');
  assert.equal(await app.locator('#missingDocuments,.query,#finder').count(),0);
  assert.deepEqual(await app.evaluate(()=>remainingDownloads()),['26as','prefill']);
  await save('credits.txt',files.get(traces+'credits.txt'));
  assert.equal(await app.locator('#waitingFolder').count(),1);
  await save('prefill.json',files.get(home+'prefill.json'));
  assert.equal(await app.locator('#waitingFolder').count(),0);
  assert.equal(await app.evaluate(()=>taxFolderWatch.watching()),false);
  assert.equal(await app.locator('[data-needed="form16"]').isVisible(),true);
  assert.deepEqual(await app.evaluate(()=>d.inbox.files.map(f=>f.type)),['ais','26as','prefill']);
  console.log('PASS ordinary browser pickup, three new downloads, no upload, deferred questions, automatic stop');

  await app.reload();await click('go:documents');await mockFolder();
  await click('plan:choose');await click('purpose:fast');
  await pickup.click();await app.locator('[data-folder-watch="check"]').waitFor();await idle();
  assert.deepEqual(open.splice(0),['tax']);
  const status=app.locator('#fastDownloadStatus'),next=app.locator('#nextDownload');
  assert.match(await app.locator('#batchHelper').innerText(),/connects to the extension/);
  assert.equal(await app.locator('[data-delivery="reuse"]').isVisible(),true);
  assert.equal(await app.locator('.deliveryCode').count(),0);
  assert.equal(await app.locator('[data-action="plan:extension"]').count(),1);
  const returnJSON=y=>JSON.stringify({ITR:{ITR2:{Form_ITR2:{AssessmentYear:String(y)},ScheduleFA:{DtlsForeignEquityDebtInterest:[]}}}});
  assert.match(await status.innerText(),/0 of 9 matched/);
  assert.match(await next.innerText(),/AY 2026–27/);
  await save('return.json',returnJSON(2026));
  assert.match(await status.innerText(),/1 of 9 matched/);
  assert.equal(await status.locator('.readYear').count(),1);
  assert.match(await status.locator('.readYear').innerText(),/AY 2026–27/);
  assert.match(await next.innerText(),/AY 2025–26/);
  assert.match(await app.locator('#taxEvidence').innerText(),/Filed ITR · AY 2026–27/);
  assert.match(await app.locator('#folderMessage').innerText(),/1 file checked/);
  await save('copy.json',returnJSON(2026));
  assert.match(await status.innerText(),/1 of 9 matched/);
  assert.match(await app.locator('#folderMessage').innerText(),/Duplicate skipped/);
  await save('prefill.json',files.get(home+'prefill.json'));
  assert.match(await status.innerText(),/1 of 9 matched/);
  assert.match(await app.locator('#taxEvidence').innerText(),/Pre-filled data/);
  assert.match(await app.locator('#taxEvidence').innerText(),/No filed ITR matched/);
  await app.evaluate(text=>{
    const replacement=new File([text+' '],'return.json');
    window.downloads[0].getFile=async()=>replacement;
  },returnJSON(2025));
  const recheck=app.locator('[data-folder-watch="check"]');
  await recheck.click();
  await app.getByText(/New file found/).waitFor();
  await app.evaluate(()=>window.scan());
  assert.match(await status.innerText(),/2 of 9 matched/);
  assert.match(await next.innerText(),/AY 2024–25/);
  await app.locator('[data-folder-watch="stop"]').click();
  assert.match(await status.innerText(),/2 of 9 matched/);
  assert.equal(await app.evaluate(()=>d.inbox.files.length),0);
  await app.locator('#reportYear').selectOption('reports');
  assert.match(await status.innerText(),/0 of 4 matched/);
  assert.match(await next.innerText(),/CY 2025/);
  assert.equal(await status.locator('[data-period^="filed"]').count(),0);
  console.log('PASS FAST-DS folder progress, current AY JSON, duplicates, prefill, replacement, preserved evidence and reports-only request');

  await app.reload();await click('go:documents');await mockFolder();
  await click('plan:choose');await click('purpose:fast');await app.locator('#reportYear').selectOption('2024');
  await click('portal:planned');await idle();
  await win.goto(deniedURL+'#/login');await tick();
  assert.match(await app.locator('#pickup').innerText(),/AY 2025–26/);
  await pickup.click();await app.locator('[data-folder-watch="stop"]').waitFor();await idle();
  assert.deepEqual(open.splice(0),['tax']);assert.equal(remote.pages().length,0);
  assert.deepEqual(await app.evaluate(()=>[intake.task,intake.fy,intake.taxBlocked,intake.auto]),['fast',2024,true,false]);
  assert.doesNotMatch(await app.locator('#reportDirections').innerText(),/Foreign Assets Information/);
  await save('ack.txt','INDIAN INCOME TAX RETURN ACKNOWLEDGEMENT\nAssessment Year 2025-26');
  assert.match(await app.locator('#taxEvidence').innerText(),/No filed ITR matched/);
  assert.match(await app.locator('#fastDownloadStatus').innerText(),/0 of 1 matched/);
  assert.equal(await app.evaluate(()=>taxFolderWatch.watching()),true);
  assert.deepEqual(await app.evaluate(()=>remainingDownloads()),['filed']);
  await save('history.txt','INDIAN INCOME TAX RETURN\nAssessment Year 2025-26\nSchedule FA - Details of assets');
  assert.deepEqual(await app.evaluate(()=>[intake.evidence.at(-1).info.period,d.inbox.files.length]),['match',0]);
  assert.equal(await app.evaluate(()=>taxFolderWatch.watching()),false);
  await app.locator('#reportYear').selectOption('reports');
  assert.doesNotMatch(await app.locator('#reportDirections').innerText(),/View Filed Returns/);
  await app.evaluate(()=>{window.downloads.length=0});
  await app.locator('[data-folder-watch="start"]').click();await app.locator('[data-folder-watch="stop"]').waitFor();
  await click('go:guide');
  assert.equal(await app.evaluate(()=>taxFolderWatch.watching()),false);
  console.log('PASS assisted denial to regular browser, chosen year retained, FAST-DS references separate, stop on navigation');
  requests.length=0;
  await app.reload();await click('go:documents');
  await click('portal:connect');await idle();await tick();
  assert.deepEqual(requests,[home]);
  const parent=win;focus=0;
  const stage=()=>app.evaluate(()=>intake.portal.stage);
  await parent.setContent('<b>Dashboard</b><b>Log out</b><input autocomplete=one-time-code>');
  await tick();assert.equal(await stage(),'login');assert.equal(focus,0);
  await parent.setContent('<b>Dashboard</b><b>Last login</b><button>I agree</button>');
  await tick();assert.equal(await stage(),'login');assert.equal(focus,0);
  await parent.goto(dashboard);
  await app.locator('#reportYear').waitFor({timeout:7000});await tick();
  assert.equal(await stage(),'choose');assert.equal(focus,1);
  assert.deepEqual(requests,[home,dashboard]);
  assert.equal(await app.locator('#reportYear').inputValue(),'2025');
  assert.equal(await app.evaluate(async()=>!!(await window.itrSnapPortal('sync:ais')).error),true);
  await click('plan:fetch');await idle();
  assert.equal(await stage(),'fetch');
  await click('togglePickup');await idle();
  await click('togglePickup');
  await until('ais');
  assert.equal(await app.locator('#collectingReturn').count(),1);
  assert.equal(await app.locator('#missingDocuments,.query,#finder').count(),0);
  await until('26as');await until('prefill');
  await tick();await tick();
  for(const u of [insight+'ais.txt',traces+'credits.txt',home+'prefill.json'])assert.equal(requests.filter(x=>x===u).length,1,u);
  assert.equal(remote.pages().length,1);
  assert.deepEqual(await app.evaluate(()=>d.inbox.files.map(f=>f.type)),['ais','26as','prefill']);
  assert.equal(focus,2);
  assert.equal(await app.locator('[data-needed="form16"]').isVisible(),true);
  assert.equal(await app.locator('[data-needed="broker"]').isVisible(),true);
  assert.match(await app.locator('#finder').textContent(),/interest certificates/);
  await click('gapSource:groww');
  await app.locator('dialog [type=submit]').click();await idle();
  await app.locator('[data-action="portal:sync"]').waitFor();
  assert.equal(await app.evaluate(()=>intake.portal.active),false);
  assert.equal(await app.evaluate(()=>d.inbox.files.length),3);
  await app.locator('#documentProvider').selectOption('tax');
  console.log('PASS automatic dashboard return, pauses during OTP and consent, auto-selected years, collected AIS popup, 26AS and prefill once each, updated checklist');
  await click('plan:choose');await click('purpose:fast');
  await app.locator('#reportYear').selectOption('2024');
  await click('portal:planned');await idle();
  const pdfPage=await ctx.newPage();
  await pdfPage.setContent('<p>INDIAN INCOME TAX RETURN</p><p>Assessment Year 2025-26</p><p>Schedule FA - Details of assets</p><p>Schedule FSI - Foreign income</p>');
  files.set(home+'report.pdf',await pdfPage.pdf());await pdfPage.close();
  cases.set(home+'history','<p>Log out</p><h1>View Filed Returns</h1><article>AY 2025-26 <a href="report.pdf">Download complete ITR PDF</a></article><article>AY 2026-27 <a href="wrong.pdf">Download ITR PDF</a></article>');
  cases.set(dashboard,'<h1>Dashboard</h1><a href="history">View Filed Returns</a>');
  await win.goto(dashboard);
  await app.waitForFunction(()=>intake.attempts.filed==='received',null,{timeout:18000});await idle();
  assert.equal(requests.filter(x=>x===home+'report.pdf').length,1);
  assert.deepEqual(await app.evaluate(()=>intake.evidence[0].info),{period:'match',kind:'filed',fa:true,fsi:true});
  assert.equal(await app.evaluate(()=>d.inbox.files.length),3);
  assert.equal(await app.evaluate(()=>JSON.stringify(d).includes('report.pdf')),false);
  assert.equal(await app.evaluate(async()=>!!(await window.itrSnapPortal('sync:ais')).error),true);
  await click('portal:changePlan');await idle();await click('purpose:itr');
  await app.locator('#reportYear').selectOption('2023');
  cases.set(dashboard,'<h1>Dashboard</h1><a href="'+insight+'">Annual Information Statement</a>');
  cases.set(insight,report('Annual Information Statement','<select aria-label="Financial Year"><option>2025-26</option><option>2023-24</option></select>','past.txt','Download AIS'));
  files.set(insight+'past.txt',text.replace('2025-26','2023-24'));
  await win.goto(dashboard);
  await click('plan:fetch');await idle();await until('ais');
  assert.equal(await win.locator('select').inputValue(),'2023-24');
  assert.equal(await app.evaluate(()=>intake.evidence[1].info.period),'match');
  assert.equal(await app.evaluate(()=>d.inbox.files.length),3);
  await click('portal:close');await idle();
  await click('go:fast');await click('plan:history');
  assert.equal(await app.evaluate(()=>intake.task),'fast');
  await app.locator('#reportYear').selectOption('2022');
  await app.locator('#docPicker').setInputFiles({name:'different-year.txt',mimeType:'text/plain',buffer:Buffer.from('INDIAN INCOME TAX RETURN\nAY 2026-27')});
  await idle();assert.equal(await app.evaluate(()=>intake.evidence.at(-1).info.period),'conflict');
  assert.equal(await app.evaluate(()=>d.inbox.files.length),3);
  await click('plan:home');
  console.log('PASS FAST-DS PDF, preselected plan, schedule flags, changed year and previous-year evidence kept separate');
  const expandGuide=()=>app.getByText('Check other income or view all statements',{exact:true}).click();
  await expandGuide();await click('need:awards');await expandGuide();
  await app.locator('#finder').getByText('Stock awards and overseas accounts',{exact:true}).click();
  await app.locator('#finder [data-action="source:fidelity"]').click();
  assert.equal(await app.locator('[data-action="portal:sync"]').count(),0);
  await click('externalProvider:fidelity');assert.deepEqual(open,['fidelity']);
  assert.equal(await app.evaluate(()=>intake.portal.active),false);
  await app.locator('#documentProvider').selectOption('shareworks');
  await click('portal:sync');await idle();await win.goto(new URL('/activity',share).href);
  await until('activity');
  assert.equal(await app.evaluate(()=>d.inbox.files.at(-1).type),'rsu');
  await click('skipReport');await tick();
  assert.equal(await app.evaluate(()=>intake.attempts.holdings),'skipped');
  await click('portal:close');await idle();
  console.log('PASS external-only provider uses no automation, Shareworks activity export and skip');
  await click('new');await app.locator('dialog [type=submit]').click();await click('go:documents');
  await app.getByText('Plan my documents manually',{exact:true}).click();
  await click('need:options');await app.locator('#documentProvider').selectOption('groww');
  await click('portal:sync');await idle();await win.goto(groww+'reports');
  await until('fno');await tick();
  assert.deepEqual(await app.evaluate(()=>intake.queue),['fno']);
  assert.equal(await app.evaluate(()=>TaxMatch.plan(d).records.fno),18000);
  assert.equal(requests.filter(x=>x===groww+'report.csv').length,1);
  await click('portal:close');await idle();
  assert.equal(await app.evaluate(()=>intake.portal.active),false);
  await click('new');await app.locator('dialog [type=submit]').click();await click('go:documents');
  cases.set(dashboard,'<h1>Dashboard</h1><a href="'+insight+'" target="_blank">Annual Information Statement</a><a href="'+traces+'">View Form 26AS</a><a href="prefill">Download Pre-Filled Data</a>');
  cases.set(insight,report('Annual Information Statement',fy,'ais.txt','Download AIS'));
  files.set(insight+'ais.txt','Annual Information Statement\nFinancial Year 2025-26\n1 TDS-192 Salary Employer 1 1235000');
  requests.length=0;
  await click('portal:planned');await idle();
  await win.setContent('<b>Dashboard</b><input autocomplete=one-time-code>');await tick();
  assert.deepEqual(requests,[home]);
  assert.equal(await stage(),'login');
  await win.goto(dashboard);
  await until('ais');
  assert.equal(await app.locator('#missingDocuments,.query,#finder').count(),0);
  await until('26as');await until('prefill');await tick();
  assert.deepEqual(await app.evaluate(()=>d.inbox.files.map(f=>f.type)),['ais','26as','prefill']);
  for(const u of [insight+'ais.txt',traces+'credits.txt',home+'prefill.json'])assert.equal(requests.filter(x=>x===u).length,1,u);
  assert.deepEqual(await app.locator('[data-needed]').evaluateAll(nodes=>nodes.map(n=>n.dataset.needed)),['form16']);
  const picker=app.waitForEvent('filechooser');
  await app.locator('[data-needed="form16"] button').click();
  await (await picker).setFiles({name:'payroll.txt',mimeType:'text/plain',buffer:Buffer.from('Form 16\nAssessment Year 2026-27\nPart B\nGross salary 1235000\nSalary TDS 90000')});await idle();
  assert.equal(await app.locator('#missingDocuments').count(),0);
  assert.equal(await app.evaluate(()=>TaxMatch.plan(d).records.salary),1235000);
  await click('portal:close');await idle();
  assert.equal(await app.locator('[data-action="portal:planned"]').count(),0);
  console.log('PASS portal-first return, no initial file or second fetch click, OTP wait, deferred gaps, Form 16 prompt cleared without double counting');
  assert.deepEqual(errors,[]);await close();
  console.log('PASS Groww selection from income profile, correct year export, automatic import, idle and cleanup');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
