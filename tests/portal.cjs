// Offline-only portal fixture. Every HTTPS request is handled or aborted by
// Playwright, and every browser context has network access disabled.
'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {trusted,install,requestStatement,launchBrowser}=require('../portal/start.cjs');
const appUrl=pathToFileURL(path.resolve(__dirname,'../ITRSnap.html')).href;
const home='https://www.incometax.gov.in/iec/foportal/';
const ais='https://ais.insight.gov.in/';
const traces='https://services.tdscpc.gov.in/';
const mockPrefill='https://eportal.incometax.gov.in/';
const other='https://example.invalid/';
const providers={
  groww:'https://groww.in/',
  shareworks:'https://shareworks.solium.com/solium/servlet/userLogin?requested_lang=en',
};
const fixtureTitle='<meta charset="utf-8"><link rel="icon" href="data:,">';
const html=(heading,year,label,file)=>'<h1>'+heading+'</h1><select><option selected>'+year+
  '</option></select><a href="'+file+'">'+label+'</a>';
const files=new Map([
  [ais+'ais.csv','key,amount\ninterest,1424\n'],
  [traces+'26as.txt','Total TDS^25000\n'],
  [mockPrefill+'prefill.json','{"synthetic":true}'],
  [ais+'not-supported.html','<p>Not a tax statement</p>'],
  [other+'other.csv','key,amount\ninterest,5000\n']
]);
const fixtures=new Map([
  [home,'<button>Sign in</button>'],
  [home+'public','<a href="'+ais+'">Annual Information Statement</a>'],
  [home+'dashboard','<button>Log out</button><a href="'+ais+'">Annual Information Statement</a>'],
  [home+'hidden','<p>Last login 12:00</p><button onmouseover="document.title=1">e-File</button>'],
  [home+'otp','<span>Dashboard</span><input autocomplete="one-time-code"><a href="'+ais+'">Annual Information Statement</a>'],
  [ais,html('Annual Information Statement','FY 2025-26','Download AIS','ais.csv')+'<span>Last login 11:15</span>'],
  [ais+'wrongBasis',html('Annual Information Statement','AY 2025-26','Download AIS','ais.csv')],
  [ais+'both',html('Annual Information Statement','FY 2025-26 and 2024-25','Download AIS','ais.csv')],
  [traces+'wrongBasis',html('Form 26AS','Financial Year 2026-27','Download Form 26AS','26as.txt')],
  [ais+'old',html('Annual Information Statement','FY 2024-25','Download AIS','ais.csv')],
  [ais+'submit','<form>'+html('Annual Information Statement','2025-26','Download AIS','ais.csv').replace('<a href="ais.csv">','<button type="submit">').replace('</a>','</button>')+'</form>'],
  [ais+'consent','<p>Confirm</p><button>I agree</button>'],
  [ais+'consentWithLink',html('Annual Information Statement','FY 2025-26','Download AIS','ais.csv')+'<p>I agree</p><button>I agree</button>'],
  [ais+'password',html('Annual Information Statement','FY 2025-26','Download AIS','ais.csv')+'<input type=password>'],
  [ais+'signinWithLink',html('Annual Information Statement','FY 2025-26','Download AIS','ais.csv')+'<span>Log in</span><button>Log in</button>'],
  [ais+'onlyText',html('Annual Information Statement','FY 2025-26','Download AIS','ais.csv').replace('<a href="ais.csv">','<span>').replace('</a>','</span>')],
  [ais+'mixed',html('Annual Information Statement','FY 2025-26','Download AIS','ais.csv')+'<select><option selected>FY 2024-25</option></select>'],
  [ais+'ambiguous',html('Annual Information Statement','FY 2025-26','Download AIS','ais.csv')+'<a href="ais.csv">Download AIS</a>'],
  [ais+'untrusted',html('Annual Information Statement','FY 2025-26','Download AIS',other+'other.csv')],
  [ais+'unsupported','<a href="not-supported.html">Manual download</a>'],
  [traces,html('Form 26AS','AY 2026-27','Download Form 26AS','26as.txt')],
  [traces+'old',html('Form 26AS','AY 2025-26','Download Form 26AS','26as.txt')],
  [mockPrefill,html('Download Pre-Filled Data','AY 2026-27','Download Pre-Filled JSON','prefill.json')],
  [mockPrefill+'old',html('Download Pre-Filled Data','AY 2025-26','Download Pre-Filled JSON','prefill.json')],
  [other,html('Annual Information Statement','FY 2025-26','Download AIS','other.csv')]
]);
for(const [id,url] of Object.entries(providers)){
  const report=new URL('/'+id+'.csv',url).href;
  files.set(report,'Symbol,Gain\\nDEMO,200\\n');
  fixtures.set(url,'<a href="'+report+'">Report</a><a href="'+ais+'ais.csv">Wrong provider</a>');
}
async function main(){
  for(const url of [home,ais,traces,mockPrefill,'https://tdscpc.gov.in/'])assert.ok(trusted(url),url);
  for(const url of ['file:///tmp/statement','about:blank','http://www.incometax.gov.in/',
    'https://www.incometax.gov.in.example.invalid/','https://exampleincometax.gov.in/',
    'https://example.invalid'+'@'+'www.incometax.gov.in/','https://tdscpc.gov.in:8080/',
    'https://evilinsight.gov.in/','https://insight.gov.in'+'@'+'evil.invalid/',
    'blob:https://www.incometax.gov.in/synthetic','https://tdscpc.gov.in./'])assert.equal(trusted(url),false,url);
  assert.equal(trusted('blob:https://ais.insight.gov.in/synthetic',true),true);
  assert.equal(trusted('blob:https://example.invalid/synthetic',true),false);
  for(const [id,url] of Object.entries(providers)){
    const host=new URL(url).hostname;
    assert.equal(trusted(url),false);
    assert.equal(trusted(url,false,id),true);
    assert.equal(trusted('blob:https://'+host+'/test',true,id),true);
    for(const unsafe of [home,other,'http://'+host+'/','https://'+host+'.example.invalid/',
       'https://bad'+host+'.example.invalid/','blob:https://ais.insight.gov.in/test']){
      assert.equal(trusted(unsafe,true,id),false);
    }
    for(const [otherId,otherUrl] of Object.entries(providers))if(otherId!==id)assert.equal(trusted(otherUrl,true,id),false);
  }
  for(const available of ['chrome','msedge',undefined]){
    const attempts=[];
    const fake={async launch(options){
      attempts.push(options.channel);
      assert.equal(options.headless,false);
      if(['win32','darwin'].includes(process.platform))assert.equal(options.chromiumSandbox,true);
      assert(!Object.hasOwn(options,'userDataDir'));
      if(options.channel!==available)throw Error('Not installed');
      return 'fresh session';
    }};
    assert.equal(await launchBrowser(fake),'fresh session');
    assert.deepEqual(attempts,['chrome','msedge',undefined].slice(0,attempts.length));
  }
  const browser=await launchBrowser(undefined,true);
  const requests=[],unexpected=[],downloads=[];
  let ctx=null;
  const factory={
    async newContext(options={}){
      ctx=await browser.newContext({...options,offline:true,serviceWorkers:'block'});
      await ctx.route('**/*',async route=>{
        const u=route.request().url();
        requests.push(u);
        if(fixtures.has(u)&&route.request().method()==='GET')
          return route.fulfill({contentType:'text/html',body:fixtureTitle+fixtures.get(u)});
        if(files.has(u)&&route.request().method()==='GET'){
          downloads.push(u);
          return route.fulfill({headers:{'content-disposition':'attachment; filename="'+u.split('/').pop()+'"'},
            contentType:'application/octet-stream',body:files.get(u)});
        }
        unexpected.push(u);
        return route.abort();
      });
      return ctx;
    }
  };
  try{
    const appContext=await browser.newContext({offline:true,serviceWorkers:'block'});
    await appContext.route(/^https?:/,route=>{unexpected.push(route.request().url());return route.abort()});
    const app=await appContext.newPage();
    app.setDefaultTimeout(5000);
    const launched=[];
    const close=await install(factory,app,appUrl,async id=>launched.push(id));
    const send=cmd=>app.evaluate(k=>window.itrSnapPortal(k),cmd);
    assert.equal((await send('status')).error,'unavailable');
    await app.goto(appUrl);
    assert.equal((await send('status')).active,false);
    assert.equal((await send('status')).provider,'');
    for(const invalid of ['start:__proto__','start:constructor','start:'+other,'start:','start:groww:path',{}]){
      assert.equal((await send(invalid)).error,'unavailable');
      assert.equal((await send('status')).active,false);
    }
    for(const id of ['fidelity','etrade','atwork','zerodha']){
      assert.equal((await send('start:'+id)).error,'unavailable');
      assert.equal((await send('external:'+id)).result,'external');
      assert.equal(launched.at(-1),id);
      assert.equal((await send('status')).active,false);
    }
    for(const id of ['groww','__proto__',other,'tax:foo','tax/'])assert.equal((await send('external:'+id)).error,'unavailable');
    assert.equal(launched.length,4);
    assert.equal((await send('start')).provider,'tax');
    assert.equal(requests[0],home);
    const portal=ctx.pages()[0];
    assert.equal(await portal.evaluate(()=>typeof window.itrSnapPortal),'undefined');
    assert.equal((await send('ais')).result,'signin');
    assert.equal((await send('check:ais')).result,'signin');
    assert.equal((await send('download:ais')).result,'signin');
    assert.equal((await send('start:groww')).error,'active');
    assert.equal((await send('status')).provider,'tax');
    const front=portal.bringToFront;
    const originalFocus=portal.bringToFront.bind(portal);
    let calls=0;
    portal.bringToFront=async()=>{calls++;return originalFocus()};
    for(const [link,result] of [[home+'public','waiting'],[home+'otp','signin'],[home+'hidden','manual'],
         [ais+'consentWithLink','manual'],[ais+'old','manual'],[ais+'mixed','manual'],[ais+'ambiguous','manual']]){
      await portal.goto(link);
      assert.equal((await send('check:ais')).result,result,link);
      assert.equal((await send('download:ais')).result,result,link);
      assert.equal(portal.url(),link);
      assert.equal(await portal.title(),'');
    }
    await portal.goto(home+'dashboard');
    assert.equal((await send('download:ais')).result,'manual');
    assert.equal(portal.url(),home+'dashboard');
    assert.equal((await send('check:ais')).result,'opened');
    await portal.waitForURL(ais);
    assert.equal(calls,0);
    portal.bringToFront=front;
    console.log('PASS trusted HTTPS domains, isolated origin, sign-in handoff and guarded background checks');
    for(const [kind,u] of [['ais',ais+'old'],['ais',ais+'both'],['ais',ais+'wrongBasis'],['26as',traces+'wrongBasis'],['ais',ais+'mixed'],['ais',ais+'submit'],['ais',ais+'ambiguous'],
      ['ais',ais+'consent'],['ais',ais+'consentWithLink'],['ais',ais+'signinWithLink'],['ais',ais+'password'],['ais',ais+'onlyText'],['ais',ais+'untrusted'],['ais',other],['26as',traces+'old'],['prefill',mockPrefill+'old']]){
      await portal.goto(u);
      const result=await requestStatement(portal,kind);
      assert.equal(result,u===ais+'signinWithLink'||u===ais+'password'?'signin':'manual',u);
      assert.equal(downloads.length,0,u);
    }
    console.log('PASS wrong year, mixed years, submit, duplicate, consent and off-site download gates');
    async function waitForCounts(expected){
      const start=Date.now();
      while(Date.now()-start<4500){
        const s=await send('status');
        if(s.arriving===0&&Object.entries(expected).every(([k,v])=>s[k]===v))return;
        await new Promise(resolve=>setTimeout(resolve,40));
      }
      assert.fail('Queue state did not match '+JSON.stringify(expected)+'. Actual '+JSON.stringify(await send('status')));
    }
    const expected=[];
    for(const [kind,u,file] of [['ais',ais,'ais.csv'],['26as',traces,'26as.txt'],['prefill',mockPrefill,'prefill.json']]){
      await portal.goto(u);
      assert.equal((await send(kind)).result,'requested');
      expected.push({name:file,base64:Buffer.from(files.get(u+file)).toString('base64')});
      await waitForCounts({pending:expected.length});
    }
    assert.equal(downloads.length,3);
    await portal.goto(ais+'unsupported');
    await portal.getByText('Manual download').click();
    await waitForCounts({pending:3,failed:1});
    await portal.goto(other);
    await portal.getByText('Download AIS').click();
    await waitForCounts({pending:3,failed:2});
    await app.goto('about:blank');
    assert.equal((await send('collect')).error,'unavailable');
    await app.goto(appUrl);
    const status=await send('status');
    assert.equal(status.pending,3);assert(!status.file);
    for(const item of expected)assert.deepEqual((await send('collect')).file,item);
    assert.equal((await send('collect')).pending,0);
    assert.equal((await send('unsupported')).error,'unavailable');
    assert.equal((await send('close')).active,false);
    assert.equal(ctx.pages().length,0);
    assert.equal((await send('collect')).error,'closed');
    await send('start');
    await ctx.pages()[0].goto(ais);
    await send('ais');
    await waitForCounts({pending:1});
    await close();
    assert.equal((await send('status')).pending,0);
    assert.equal((await send('status')).active,false);
    assert.equal((await send('start:tax')).provider,'tax');
    for(const [action,url] of [['check:ais',ais],['download:26as',traces],['download:prefill',mockPrefill]]){
      await ctx.pages()[0].goto(url);
      assert.equal((await send(action)).result,'requested');
      await waitForCounts({pending:1});
      assert.ok((await send('collect')).file);
    }
    await send('close');
    for(const [id,url] of Object.entries(providers)){
      const oldContext=ctx;
      const initial=await send('start:'+id);
      assert.equal(initial.provider,id);
      assert.equal(initial.pending,0);
      assert.equal(initial.failed,0);
      assert.notEqual(oldContext,ctx);
      const broker=ctx.pages()[0];
      assert.equal(broker.url(),url);
      assert.equal(await broker.evaluate(()=>typeof window.itrSnapPortal),'undefined');
      await broker.getByText('Report',{exact:true}).click();
      await waitForCounts({pending:1,failed:0});
      for(const cmd of ['start','start:'+(id==='groww'?'shareworks':'groww')]){
        const conflict=await send(cmd);
        assert.equal(conflict.provider,id);
        assert.equal(conflict.error,'active');
        assert.equal(conflict.pending,1);
      }
      await broker.getByText('Wrong provider').click();
      await waitForCounts({pending:1,failed:1});
      await broker.goto(ais);
      for(const action of ['ais','26as','prefill','check:ais','download:ais']){
        assert.equal((await send(action)).error,'unavailable');
      }
      await broker.getByText('Download AIS').click();
      await waitForCounts({pending:1,failed:2});
      // A trusted document URL linked from a foreign origin also fails.
      const report=new URL('/'+id+'.csv',url).href;
      await broker.goto(other);
      await broker.setContent('<a href="'+report+'">Wrong source page</a>');
      await broker.getByText('Wrong source page').click();
      await waitForCounts({pending:1,failed:3});
      await broker.close();
      assert.equal((await send('start:'+id)).pending,1);
      assert.equal(ctx.pages()[0].url(),url);
      assert.deepEqual((await send('collect')).file,{name:id+'.csv',base64:Buffer.from(files.get(report)).toString('base64')});
      assert.equal((await send('close')).provider,'');
      assert.equal(ctx.pages().length,0);
    }
    console.log('PASS external-only providers and two separate investment sessions, user-initiated pickup, provider isolation and queue preservation');
    assert.deepEqual(unexpected,[]);
    assert.equal(browser.contexts().length,1);
    console.log('PASS mocked statement queue, file types, same-app FIFO collection and cleanup');
    console.log('PASS offline only. No live portal requests or real accounts.');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
