// All documents below are fictional. No external site, account or credentials.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const pw=require('node:module').createRequire(require('node:path').resolve(__dirname,'../portal/package.json'))('playwright-core');
const portal=require('../portal/start.cjs');
const {ZipWriter,TextReader,Uint8ArrayWriter}=require('@zip.js/zip.js');
const appUrl=pathToFileURL(path.resolve(__dirname,'../ITRSnap.html')).href;
const sample=path.join(os.tmpdir(),'taxfold-synthetic','Example-Form16.pdf');
const file=(name,text)=>({name,buffer:Buffer.from(text),mimeType:'application/octet-stream'});
const form=file('form16.txt','Form 16\nAssessment Year 2026-27\nPart B\nGross salary 1535000\n(b) Value of perquisites under section 17(2) Rs. 35,000\n(d) Total 1535000');
const credit='FORM 26AS\nFY 2025-26\nPART I\n1 Sample Corp SYNA54321X 15,35,000 90,000 90,000';
const statement='Annual Information Statement\nFinancial Year 2025-26\n1 SFT-015 Dividend income Example 1 1,500\n2 SFT-016(SB) Savings Interest Bank 1 80\n3 SFT-016(TD) Term deposits Bank 3 1,250\n4 SFT-017 Sale of listed equity 2 1,00,000';
const broker=file('broker.csv','Financial Year 2025-26\nSymbol,Sale Date,Sell Value (INR),STCG 111A (INR),LTCG 112A (INR),Gross Dividend (INR)\nABC,2025-06-12,100000,12000,4200,1500');
const rsu=file('RSU.csv','Financial Year 2025-26\nSymbol,Country,Vest Date,Release Date,Taxable Perquisite (INR)\nTEST,United States,2025-11-02,2025-11-03,35000');
(async()=>{
 const engine=process.env.ENGINE||'chromium';
 const browser=engine==='chromium'?await portal.launchBrowser(undefined,true):await pw[engine].launch({headless:true});
 const ctx=await browser.newContext({offline:engine!=='webkit',viewport:{width:1380,height:960}});
 // WebKit's offline mode also blocks file: navigation. Block HTTP(S) at the routing layer.
 await ctx.route(/^https?:/i,route=>route.abort());
 const p=await ctx.newPage(),errors=[];
 p.setDefaultTimeout(7000);
 const shot=async name=>{if(process.env.TAXFOLD_SHOTS)await p.screenshot({path:path.join(process.env.TAXFOLD_SHOTS,'taxfold-'+name+'.png')})};
 const click=s=>p.locator('[data-action="'+s+'"]').first().click();
 const upload=async list=>{await p.locator('#docPicker').setInputFiles(list);await p.waitForFunction(()=>!intake.busy)};
 const waitIdle=()=>p.waitForFunction(()=>!intake.busy&&!intake.connecting);
 const submit=()=>p.locator('dialog [type=submit]').click();
 p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('unexpected HTTP')});
 try{
  await p.goto(appUrl);await shot('files-start');
  await click('go:documents');await shot('docs-empty');
  const zip=new ZipWriter(new Uint8ArrayWriter(),{useWebWorkers:false});
  await zip.add('26as.txt',new TextReader(credit),{useWebWorkers:false});
  const locked=fs.existsSync(sample);
  await upload([locked?file('Form16.pdf',fs.readFileSync(sample)):form,file('AIS.txt',statement),file('26AS.zip',await zip.close()),broker,rsu]);
  if(locked){
    await p.locator('#pass0').fill('incorrect');await click('retryDoc:0');await waitIdle();
    await p.locator('#pass0').fill('example2026');await click('retryDoc:0');await waitIdle();
  }
  await shot('docs-review');
  console.log('Recognised',await p.evaluate(()=>d.inbox.files.map(f=>f.type)),await p.evaluate(()=>intake.rejected.map(r=>r.reason)));
  assert.equal(await p.evaluate(()=>d.inbox.files.length),5);
  await upload([broker]);assert.match(await p.locator('#main').innerText(),/duplicate/);
  if(await p.locator('[data-action="reply:period:yes"]').count())await click('reply:period:yes');
  await click('reply:profile:resident');
  assert.deepEqual(await p.evaluate(()=>TaxMatch.plan(d).questions.map(q=>q.id)),[]);
  await shot('docs-ready');
  await click('applyDocs');await p.getByRole('heading',{name:'Your filing plan'}).waitFor();
  assert.deepEqual(await p.evaluate(()=>[d.records.salary,d.records.dividends,d.records.interest,d.records.stcg,d.records.ltcg,d.records.tds,d.assets[0].perquisite]),[1535000,1500,1330,12000,4200,90000,35000]);
  assert.ok(!(await p.evaluate(()=>JSON.stringify(d))).includes('example2026'));
  await click('go:documents');
  await p.setViewportSize({width:390,height:844});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=391));await shot('docs-mobile');
  await p.setViewportSize({width:1380,height:960});
  console.log('PASS batch + ZIP + password recovery ('+locked+'), duplicates, reconciliation, 7 linked figures, phone layout');
  const pass='synthetic test only';
  await click('save');await p.locator('[name=pass]').fill(pass);await p.locator('[name=repeat]').fill(pass);
  const down=p.waitForEvent('download');await submit();
  const data=fs.readFileSync(await (await down).path());
  await click('new');await submit();
  await click('open');await p.locator('dialog [name=upload]').setInputFiles(file('sample.taxfold',data));await p.locator('[name=pass]').fill(pass);await submit();await p.locator('dialog').waitFor({state:'hidden'});
  assert.equal(await p.evaluate(()=>d.inbox.files.length),5);
  assert.equal(await p.evaluate(()=>d.assets.length),1);
  await click('go:documents');
  await upload([file('bad.txt',statement.replace('2025-26','2024-25'))]);
  assert.match(await p.locator('#main').innerText(),/different year/);await click('dismissDoc:0');
  await click('removeDoc:0');await submit();
  assert.equal(await p.evaluate(()=>d.inbox.files.length),4);
  console.log('PASS encrypted evidence round trip, year rejection, statement removal');
  await click('new');await submit();await click('go:documents');
  if(engine!=='chromium'){assert.deepEqual(errors,[]);return}
  let remote;
  const home='https://www.incometax.gov.in/iec/foportal/';
  const close=await portal.install({async newContext(){
    const x=await browser.newContext({offline:true,acceptDownloads:true});
    x.on('page',v=>remote=v);
    await x.route('**/*',r=>{
      if(r.request().url()===home)return r.fulfill({contentType:'text/html',body:'<h1>Annual Information Statement</h1><select><option selected>FY 2025-26</option></select><a href="AIS.txt">Download AIS</a>'});
      if(r.request().url()===home+'AIS.txt')return r.fulfill({contentType:'application/octet-stream',headers:{'Content-Disposition':'attachment; filename="AIS.txt"'},body:statement});
      return r.abort();
    });
    return x;
  }},p);
  await p.reload();await click('go:documents');await p.getByText('Manual pickup in a connected window',{exact:true}).click();await click('portal:start');await waitIdle();
  await p.getByText('Find one statement manually').click();const download=remote.waitForEvent('download');await click('portal:ais');await download;
  await p.locator('[data-action="portal:collect"]').waitFor();await click('portal:collect');await waitIdle();
  assert.equal(await p.evaluate(()=>d.inbox.files[0].type),'ais');
  await click('portal:close');await waitIdle();await close();
  assert.deepEqual(errors,[]);
  console.log('PASS portal UI through a simulated download to a parsed AIS without live access');
 }catch(e){
   console.log(errors,await p.locator('body').innerText().then(x=>x.slice(0,2700)));throw e
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
