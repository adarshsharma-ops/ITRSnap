'use strict';
// End-to-end FAST-DS history collection. Only synthetic pages and documents,
// with all external requests blocked and no real login or credentials.
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {install,launchBrowser}=require('../portal/start.cjs');

const url=pathToFileURL(path.resolve(__dirname,'../ITRSnap.html')).href;
const home='https://www.incometax.gov.in/iec/foportal/',dashboard=home+'dashboard';
const compliance='https://ais.insight.gov.in/';
const returns=[
 [2025,'2026-27'],[2024,'2025-26'],[2023,'2024-25'],[2022,'2023-24'],[2021,'2022-23']
];
const calendars=[2025,2024,2023,2022];
const locked=process.platform==='darwin'&&process.env.ITRSNAP_LOCK_TEST==='1';
function encrypt(pdf){
 const program=`import PDFKit
let input=FileHandle.standardInput.readDataToEndOfFile()
let file=PDFDocument(data: input)!
let options:[PDFDocumentWriteOption:Any] = [.userPasswordOption:"fictional-test-only",.ownerPasswordOption:"fictional-test-owner"]
FileHandle.standardOutput.write(file.dataRepresentation(options:options)!)
`;
 return require('node:child_process').execFileSync('swift',['-e',program],{input:pdf});
}
const expected=[...returns.map(([y])=>'filed-'+y),...calendars.map(y=>'exchange-'+y)];
const annual='<a href="'+compliance+'" target="_blank">Annual Information Statement</a>';
const cards=[returns[2],returns[4],returns[0],[2020,'2021-22'],returns[3],returns[1]]
 .map(([fy,ay])=>'<article>Assessment Year '+ay+' <a href="filed-'+fy+'.pdf">Download complete ITR PDF</a> '+
   '<a href="wrong.pdf">Download Acknowledgement</a></article>').join('');
const pages=new Map([
 [home,'<input type="password"><button>Sign in</button>'],
 [dashboard,'<h1>Dashboard</h1><a href="history">View Filed Returns</a>'+annual],
 [home+'history','<a href="'+dashboard+'">Dashboard</a><p>Log out</p><h1>View Filed Returns</h1>'+cards+annual],
 [compliance,'<h1>Compliance Portal</h1><a href="reports">Reports</a><a href="wrong.pdf">Download AIS</a>'],
 [compliance+'reports','<h1>Compliance Portal</h1><a href="foreign">Foreign Assets Information</a>'],
 [compliance+'foreign','<h1>Foreign Assets Information</h1>'+
   '<select id="cy" aria-label="Calendar Year (C.Y.)">'+
   [2021,2024,2022,2025,2023].map(y=>'<option>'+y+'</option>').join('')+'</select>'+
   '<a id="export" href="exchange-2021.pdf">Download PDF</a><a href="feedback">Feedback</a>'+
   '<script>document.querySelector("#cy").addEventListener("change",function(){'+
   'document.querySelector("#export").href="exchange-"+this.value+".pdf"})</script>']
]);

async function documents(ctx){
 const page=await ctx.newPage(),files=new Map();
 for(const [fy,ay] of returns){
  await page.setContent('<p>INDIAN INCOME TAX RETURN</p><p>Assessment Year '+ay+'</p>'+
   '<p>Schedule FA - Details of assets</p><p>Schedule FSI - Foreign income</p>');
  files.set(home+'filed-'+fy+'.pdf',await page.pdf());
 }
 for(const cy of calendars){
  await page.setContent('<p>Foreign Assets Information</p><p>Calendar Year '+cy+'</p><p>Country Name: US</p><p>Financial Institution Name: Fidelity</p><p>Currency: USD</p><p>Dividend (A): 3</p>');
  const pdf=await page.pdf();
  files.set(compliance+'exchange-'+cy+'.pdf',locked&&cy>=2024?encrypt(pdf):pdf);
 }
 await page.close();
 return files;
}

async function main(){
 const browser=await launchBrowser(undefined,true);
 try{
  const ctx=await browser.newContext({offline:true,serviceWorkers:'block'});
  const app=await ctx.newPage(),files=await documents(ctx);
  app.setDefaultTimeout(9000);
  const errors=[],requests=[],downloads=[];
  app.on('pageerror',e=>errors.push(e.message));
  let remote;
  const close=await install({async newContext(){
   assert.equal(remote,undefined,'Expected one shared portal session');
   remote=await browser.newContext({offline:true,serviceWorkers:'block',acceptDownloads:true});
   remote.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
   await remote.route('**/*',route=>{
    const req=route.request(),u=req.url();
    requests.push(u);
    if(req.method()==='GET'&&pages.has(u))
     return route.fulfill({contentType:'text/html',body:'<meta charset="utf-8"><link rel="icon" href="data:,">'+pages.get(u)});
    if(req.method()==='GET'&&files.has(u)){
     const name=u.split('/').pop();
     downloads.push(name.replace(/\.pdf$/,''));
     return route.fulfill({contentType:'application/pdf',headers:{'Content-Disposition':'attachment; filename="'+name+'"'},body:files.get(u)});
    }
    errors.push('Unexpected request '+req.method()+' '+u);
    return route.abort();
   });
   return remote;
  }},app,url,async id=>errors.push('Unexpected external browser '+id));
  const click=key=>app.locator('[data-action="'+key+'"]').first().click();
  const idle=()=>app.waitForFunction(()=>!intake.connecting&&!intake.busy&&!intake.poll);
  const tick=async()=>{await idle();await app.evaluate(async()=>{intake.nextCheck=0;await checkDownloads()});await idle()};
  async function until(key){
   const deadline=Date.now()+16000;
   while(Date.now()<deadline){
    await tick();
    const state=await app.evaluate(k=>intake.attempts[k],key);
    if(['received','review'].includes(state))return;
    if(['skipped','manual'].includes(state))break;
    await new Promise(resolve=>setTimeout(resolve,80));
   }
   assert.fail('Expected '+key+', collected '+downloads.join(', ')+'\n'+await app.locator('#portalPanel').innerText());
  }
  await app.goto(url);await click('go:documents');
  await click('portal:connect');await idle();await tick();
  assert.deepEqual(requests,[home]);
  await remote.pages()[0].goto(dashboard);await tick();
  await click('purpose:fast');await app.locator('#reportYear').selectOption('all');await idle();
  assert.deepEqual(requests,[home,dashboard],'No report access before the user starts collection');
  await click('plan:fetch');await idle();
  assert.deepEqual(await app.evaluate(()=>intake.queue),expected);
  for(const command of ['sync:exchange-2021','sync:ais']){
   const result=await app.evaluate(c=>window.itrSnapPortal(c),command);
   assert.equal(result.error,'unavailable',command);
  }
  for(const key of expected)await until(key);
  await tick();await tick();
  assert.deepEqual(downloads,expected,'One download per exact AY or CY, in plan order');
  assert.equal(await app.evaluate(()=>intake.evidence.length),expected.length);
  assert.deepEqual(await app.evaluate(()=>d.inbox.files),[],'History must stay separate from current filing');
  assert.equal(await app.evaluate(()=>!!nextReport()),false);
  if(locked){
    assert.equal(await app.evaluate(()=>exchangeLocks().length),2);
    await click('go:fast');
    for(const password of ['wrong','fictional-test-only']){
      await app.locator('#exchangePassword').fill(password);
      await click('evidence:batch');await idle();
      assert.equal(await app.evaluate(()=>exchangeLocks().length),password==='wrong'?2:0);
    }
    assert.doesNotMatch(await app.evaluate(()=>JSON.stringify([d,intake])),/fictional-test-only/);
    await click('go:documents');
    console.log('PASS encrypted government PDFs, incorrect password, local one-time batch unlock and no password in state');
  }
  assert.equal(await app.evaluate(()=>compareNow().govCount),4);
  assert.deepEqual(await app.evaluate(()=>compareNow().years.map(y=>y.fy)),[2025,2024,2023,2022,2021]);
  await click('portal:changePlan');await idle();
  assert.equal((await app.evaluate(()=>window.itrSnapPortal('plan:reports:2023'))).error,'unavailable');
  assert.equal((await app.evaluate(()=>window.itrSnapPortal('plan:reports:2025'))).stage,'fetch');
  assert.equal((await app.evaluate(()=>window.itrSnapPortal('sync:filed-2025'))).error,'unavailable');
  // The direct bridge probes above change the provider plan without the UI.
  // Exercise a poll between those probes and cleanup, then restore the plan
  // picker so a background refresh cannot replace its End session button.
  await tick();
  assert.equal((await app.evaluate(()=>window.itrSnapPortal('changePlan'))).stage,'choose');
  await tick();
  assert.deepEqual(downloads,expected,'Out-of-plan probes must not download further records');
  await click('portal:close');await idle();
  assert.equal(await app.evaluate(()=>!!intake.portal.active),false,'End session must disconnect');
  await close();
  assert.deepEqual(errors,[]);
  console.log('PASS offline FAST-DS history with one sign-in, five exact assessment years, four calendar years, denied out-of-plan commands and no duplicate downloads');
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
