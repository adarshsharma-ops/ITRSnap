'use strict';
// Every page is synthetic. Block external navigation in both browser contexts
// and replace the ordinary-browser handoff with a recording callback.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {install,launchBrowser}=require('../portal/start.cjs');
const appUrl=pathToFileURL(path.resolve(__dirname,'../ITRSnap.html')).href;
const home='https://www.incometax.gov.in/iec/foportal/';
const portal='https://eportal.incometax.gov.in/';
const insight='https://ais.insight.gov.in/';
const blocked='https://services.tdscpc.gov.in/blocked';
const groww='https://groww.in/';
const unauthorised='https://example.invalid/';
const file='key,amount\ninterest,1234\n';
const dashboard='<h1>Annual Information Statement</h1><p>Dashboard</p>'+
  '<select><option>FY 2025-26</option></select><a href="'+portal+'demo.csv">Download AIS</a>';
const fixtures=new Map([
  [home,[200,'<button>Sign in</button>']],
  [portal,[200,'<h1>Permission Denied!!</h1><button>Login</button>']],
  [insight,[200,'<p>You don’t have permission to access this page.</p>']],
  [blocked,[403,'<h1>Unavailable</h1>']],
  [portal+'normal',[200,dashboard+'<img src="/blocked.svg"><span hidden>Permission Denied!!</span>']],
  [portal+'blocked.svg',[403,'']],
  [groww,[200,'<p>Dashboard</p>']],
  [unauthorised,[403,'<h1>Permission Denied!!</h1>']]
]);
async function main(){
  const browser=await launchBrowser(undefined,true);
  const requests=[],unexpected=[],launched=[];
  let ctx,hold;
  const factory={async newContext(options){
    ctx=await browser.newContext({...options,offline:true,serviceWorkers:'block'});
    // Hold only the test download's path resolution so the arriving state
    // is covered deterministically without timing a large or slow transfer.
    ctx.on('page',p=>p.on('download',data=>{
      if(!hold)return;
      const wait=hold,read=data.path.bind(data);
      data.path=async()=>{await wait;return read()};
    }));
    await ctx.route('**/*',route=>{
      const req=route.request(),url=req.url();
      requests.push(url);
      if(req.method()==='GET'&&fixtures.has(url)){
        const [status,html]=fixtures.get(url);
        return route.fulfill({status,contentType:'text/html',body:'<meta charset="utf-8"><link rel="icon" href="data:,">'+html});
      }
      if(req.method()==='GET'&&url===portal+'demo.csv')
        return route.fulfill({contentType:'application/octet-stream',headers:{'content-disposition':'attachment; filename="demo.csv"'},body:file});
      unexpected.push(url);return route.abort();
    });
    return ctx;
  }};
  try{
    const local=await browser.newContext({offline:true,serviceWorkers:'block'});
    await local.route(/^https?:/,r=>{unexpected.push(r.request().url());return r.abort()});
    const app=await local.newPage();
    const close=await install(factory,app,appUrl,async id=>{launched.push(id)});
    const send=command=>app.evaluate(value=>window.itrSnapPortal(value),command);
    await app.goto(appUrl);
    const status=()=>send('status');
    async function expectState(expected){
      const until=Date.now()+4500;
      do{
        const s=await status();
        if(Object.keys(expected).every(k=>s[k]===expected[k]))return;
        await new Promise(r=>setTimeout(r,30));
      }while(Date.now()<until);
      assert.fail('Expected '+JSON.stringify(expected)+', got '+JSON.stringify(await status()));
    }
    async function start(){
      const s=await send('start');
      assert.equal(s.denied,false);
      assert.equal(s.provider,'tax');
      assert.equal(ctx.pages()[0].url(),home);
      return ctx.pages()[0];
    }
    assert.equal((await status()).denied,false);
    assert.equal((await send('external:tax')).result,'external');
    assert.deepEqual(launched,['tax']);
    assert.deepEqual(requests,[]);
    assert.equal((await status()).active,false);
    await send('start:groww');
    assert.ok((await send('external:tax')).error);
    assert.equal((await status()).provider,'groww');
    assert.deepEqual(launched,['tax']);
    await send('close');
    for(const url of [portal,insight,blocked]){
      const p=await start();
      await p.goto(portal+'normal');
      assert.ok(requests.includes(portal+'blocked.svg'));
      assert.equal((await status()).denied,false,'subresource 403 and hidden text must not trigger');
      await p.goto(unauthorised);
      assert.equal((await status()).denied,false,'off-site error must not control a tax session');
      await p.goto(url);
      await expectState({active:true,denied:true});
      // A delayed dashboard render must not reactivate the helper.
      await p.setContent(dashboard);
      const before=requests.length;
      for(const action of ['status','sync:ais','ais','check:ais','download:ais','start','status']){
        assert.equal((await send(action)).denied,true,action);
        assert.equal(requests.length,before,'no retry or download while denied');
      }
      assert.equal(ctx.pages().length,1);
      assert.deepEqual(launched,['tax']);
      await send('close');
      assert.equal((await status()).denied,false);
      assert.equal(ctx.pages().length,0);
    }
    console.log('PASS tax denial text, main-frame 403, hidden text, unrelated origins, subresources, latched stop and reset');
    const p=await start();
    await p.goto(portal+'normal');
    let release;
    hold=new Promise(resolve=>{release=resolve});
    try{
      await p.getByText('Download AIS').click();
      await expectState({arriving:1,pending:0});
      // An error in another trusted portal tab must pause the same session.
      const popup=await ctx.newPage();await popup.goto(insight);
      await expectState({denied:true});
      assert.equal((await send('external:tax')).error,'pending');
      assert.deepEqual(launched,['tax']);
    }finally{release();hold=null}
    await expectState({denied:true,arriving:0,pending:1});
    assert.equal((await send('external:tax')).error,'pending');
    assert.deepEqual(launched,['tax']);
    const download=await send('collect');
    assert.equal(download.file.name,'demo.csv');
    assert.equal(Buffer.from(download.file.base64,'base64').toString(),file);
    await expectState({pending:0,denied:true});
    assert.equal((await send('external:tax')).result,'external');
    assert.deepEqual(launched,['tax','tax']);
    assert.equal(ctx.pages().length,0);
    await expectState({active:false,denied:false,pending:0});
    assert.deepEqual(unexpected,[]);
    await close();
    console.log('PASS external tax handoff, provider isolation, arriving and queued file preservation, import and cleanup');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
