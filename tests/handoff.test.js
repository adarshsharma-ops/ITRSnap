'use strict';
// Local synthetic desktop sessions only. No browser profile or portal.
// Inbox tests use disposable folders and intercept every browser launch.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createInbox}=require('../portal/inbox.cjs');
const {createHandoff}=require('../portal/handoff.cjs');

function pickup(){
 return {code:'abcdefabcdefabcd',plan:'all',until:Date.now()+60000};
}
async function start(t,values={}){
 const batch={...pickup(),...values};
 const link=await createHandoff(batch);
 t.after(link.close);
 assert.equal(link.phase(),'waiting');
 return {link,batch,...connection(link.url,batch.code)};
}
function connection(address,code){
 const url=new URL(address),ticket=url.hash.slice(1);
 assert.equal(url.protocol,'http:');
 assert.equal(url.hostname,'127.0.0.1');
 assert.ok(url.port);
 assert.equal(url.pathname,'/itrsnap-handoff-v1');
 assert.equal(url.search,'');
 assert.match(ticket,/^[0-9a-f]{64}$/);
 assert.ok(!address.includes(code));
 function request(action='claim',token=ticket,{method='POST',extra={},body=''}={}){
   return new Promise((resolve,reject)=>{
     const path=url.pathname+(action?'/'+action:'');
     const headers=method==='POST'?{Origin:url.origin,'X-ITRSnap-Token':token}:{};
     const req=http.request({host:'127.0.0.1',port:url.port,path,method,headers:{...headers,...extra},agent:false},res=>{
       let data='';
       res.setEncoding('utf8');
       res.on('data',s=>{data+=s});
       res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,data}));
       res.on('error',reject);
     });
     req.on('error',reject);
     req.end(body);
   });
 }
 return {url,ticket,request};
}
function refused(response){
 assert.equal(response.status,404);
 assert.equal(response.data,'');
 assert.equal(response.headers['access-control-allow-origin'],undefined);
}
test('invalid plans, folder identifiers and deadlines cannot start a handoff',async()=>{
 for(const bad of [{plan:'custom'},{code:'../abc'},{code:'0123456789abcdef\n'},{code:['abcdefabcdefabcd']},
   {until:Date.now()-1},{until:Date.now()+610000},{until:Infinity},{until:'later'}]){
   await assert.rejects(createHandoff({...pickup(),...bad}),/Invalid pickup/);
 }
});
test('static launch page has no credentials, arbitrary resources, executable scripts or browser caching',async t=>{
 const x=await start(t);
 const {headers,data,status}=await x.request('',null,{method:'GET'});
 assert.equal(status,200);
 assert.match(data,/ITRSnap/);
 assert.match(data,/Keep this tab open/);
 assert.doesNotMatch(data,/<script|https?:\/\/|\bsrc=|\bhref=/i);
 assert.ok(!data.includes(x.batch.code)&&!data.includes(x.ticket));
 assert.match(headers['content-type'],/^text\/html/);
 assert.equal(headers['cache-control'],'no-store');
 assert.equal(headers['referrer-policy'],'no-referrer');
 assert.equal(headers['access-control-allow-origin'],undefined);
 const policy=headers['content-security-policy'];
 for(const rule of ["default-src 'none'","connect-src 'self'","frame-ancestors 'none'","form-action 'none'"]){
   assert.ok(policy.includes(rule));
 }
 assert.equal(x.link.phase(),'waiting');
});
test('only an exact same-origin claim with the correct host, secret and empty body can pair',async t=>{
 const x=await start(t);
 for(const extra of [
  {Host:'localhost:'+x.url.port},{Host:'example.invalid:'+x.url.port},
  {Origin:'null'},{Origin:'http://localhost:'+x.url.port},{Origin:x.url.origin+'/'},
  {Origin:x.url.origin+'.invalid'},{Origin:[x.url.origin,x.url.origin]},
  {'X-ITRSnap-Token':[x.ticket,x.ticket]},{'X-ITRSnap-Token':'0'.repeat(64)}
 ])refused(await x.request('claim',x.ticket,{extra}));
 for(const method of ['GET','OPTIONS','PUT'])refused(await x.request('claim',x.ticket,{method}));
 for(const action of ['claim?x=1','claim/','%63laim','../claim','check','ready','signed','stopped','finished','poll','files','']){
   refused(await x.request(action));
 }
 refused(await x.request('claim',x.ticket,{body:'unexpected'}));
 assert.equal(x.link.phase(),'waiting');
 assert.equal((await x.request()).status,200);
});
test('a single claim wins and rotates the key, status only moves forward and completion shuts down the listener',async t=>{
 const x=await start(t,{plan:'reports'});
 const results=await Promise.all([x.request(),x.request(),x.request()]);
 assert.deepEqual(results.map(r=>r.status).sort(),[200,404,404]);
 const accepted=results.find(r=>r.status===200);
 assert.equal(accepted.headers['cache-control'],'no-store');
 assert.equal(accepted.headers['access-control-allow-origin'],undefined);
 assert.match(accepted.headers['content-type'],/^application\/json/);
 const {key,...batch}=JSON.parse(accepted.data);
 assert.deepEqual(batch,x.batch);
 assert.match(key,/^[a-f0-9]{64}$/);
 assert.notEqual(key,x.ticket);
 assert.equal(x.link.phase(),'linked');
 refused(await x.request());
 refused(await x.request('check',x.ticket));
 refused(await x.request('ready',x.ticket));
 for(const action of ['claim','signed','finished','delete','ready/','check?status=ready'])refused(await x.request(action,key));
 for(const action of ['ready','signed','finished']){
   const phase=x.link.phase();
   assert.deepEqual(JSON.parse((await x.request('check',key)).data),{ok:true});
   assert.equal(x.link.phase(),phase);
   if(phase!=='linked')refused(await x.request(phase,key));
   assert.deepEqual(JSON.parse((await x.request(action,key)).data),{ok:true});
   assert.equal(x.link.phase(),action);
 }
 await assert.rejects(x.request('check',key));
 x.link.close();
 assert.equal(x.link.phase(),'finished');
});
test('separate sessions cannot control each other and either side can stop pickup',async t=>{
 const x=await start(t),y=await start(t);
 assert.notEqual(x.url.port,y.url.port);
 refused(await x.request('claim',y.ticket));
 const a=JSON.parse((await x.request()).data),b=JSON.parse((await y.request()).data);
 assert.notEqual(a.key,b.key);
 refused(await x.request('stopped',b.key));
 assert.deepEqual(JSON.parse((await x.request('stopped',a.key)).data),{ok:true});
 assert.equal(x.link.phase(),'stopped');
 await assert.rejects(x.request());
 assert.equal(y.link.phase(),'linked');
 y.link.close();
 y.link.close();
 assert.equal(y.link.phase(),'stopped');
 await assert.rejects(y.request('check',b.key));
});
test('an expired pickup cannot be claimed or updated, even before its timer runs',async t=>{
 const x=await start(t),y=await start(t);
 const {key}=JSON.parse((await y.request()).data);
 t.mock.method(Date,'now',()=>y.batch.until+1);
 refused(await x.request());
 refused(await y.request('signed',key));
 refused(await y.request('check',key));
});

async function desktop(t,plan='all',fail=false){
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'itrsnap-link-'));
 const launches=[];
 const command=createInbox(root,async address=>{
   launches.push(connection(address,code));
   if(fail)throw Error('Synthetic browser unavailable');
 });
 t.after(async()=>{
   await command('inbox:close');
   await fs.rm(root,{recursive:true,force:true});
 });
 const {code}=await command('inbox:start:direct:'+plan);
 assert.match(code,/^[0-9a-f]{16}$/);
 assert.equal(launches.length,0);
 const send=(op,receipt)=>command('inbox:'+op+':'+code+(receipt?':'+receipt:''));
 return {command,send,launches,code,folder:path.join(root,'ITRSnap-'+code)};
}
test('inbox launches only once for the matching code and polls progress without returning the URL or keys',async t=>{
 const {command,send,launches,code}=await desktop(t);
 const wrong=code.replace(/^./,v=>v==='a'?'b':'a');
 assert.deepEqual(await command('inbox:link:'+wrong),{error:'closed'});
 assert.deepEqual(await send('poll'),{});
 assert.equal(launches.length,0);
 assert.deepEqual(await Promise.all([send('link'),send('link')]),[{phase:'waiting'},{error:'unavailable'}]);
 assert.deepEqual(await send('poll'),{phase:'waiting'});
 assert.equal(launches.length,1);
 const {request}=launches[0];
 const batch=JSON.parse((await request()).data);
 assert.equal(batch.plan,'all');
 assert.equal(batch.code,code);
 assert.ok(batch.until>Date.now()&&batch.until<=Date.now()+600000);
 assert.deepEqual(await send('poll'),{phase:'linked'});
 for(const phase of ['ready','signed','finished']){
   assert.equal((await request(phase,batch.key)).status,200);
   assert.deepEqual(await send('poll'),{phase});
 }
 await assert.rejects(request('check',batch.key));
 assert.deepEqual(await send('link'),{error:'unavailable'});
 assert.equal(launches.length,1);
});
test('unlink cuts off browser messages but keeps the same inbox available for manual pickup',async t=>{
 const {send,launches,folder}=await desktop(t,'reports');
 assert.deepEqual(await send('link'),{phase:'waiting'});
 const {request}=launches[0];
 const {plan,key}=JSON.parse((await request()).data);
 assert.equal(plan,'reports');
 assert.deepEqual(await send('unlink'),{ok:true});
 await assert.rejects(request('check',key));
 assert.deepEqual(await send('poll'),{});
 assert.deepEqual(await send('link'),{error:'unavailable'});
 assert.equal(launches.length,1);
 await fs.writeFile(path.join(folder,'fai-2025.pdf'),'synthetic');
 assert.deepEqual(await send('poll'),{});
 const {file,receipt}=await send('poll');
 assert.equal(file.report,'exchange-2025');
 assert.deepEqual(await send('ack',receipt),{ok:true});
 assert.deepEqual(await send('stop'),{ok:true});
 assert.deepEqual(await fs.readdir(folder),['fai-2025.pdf']);
});
test('launch failure closes the listener and leaves manual pickup available without reopening a window',async t=>{
 const {send,launches}=await desktop(t,'all',true);
 assert.deepEqual(await send('link'),{error:'unavailable'});
 assert.equal(launches.length,1);
 await assert.rejects(launches[0].request());
 assert.deepEqual(await send('poll'),{});
 assert.deepEqual(await send('link'),{error:'unavailable'});
 assert.equal(launches.length,1);
});
test('stopping pickup, closing the app or expiring the inbox closes the local listener',async t=>{
 for(const mode of ['stop','close','expire']){
   const {command,send,launches,folder}=await desktop(t);
   assert.deepEqual(await send('link'),{phase:'waiting'});
   const {request}=launches[0];
   if(mode==='expire'){
     const future=Date.now()+600001;
     t.mock.method(Date,'now',()=>future);
     assert.deepEqual(await send('poll'),{error:'expired'});
   }else{
     assert.deepEqual(await (mode==='stop'?send('stop'):command('inbox:close')),{ok:true});
   }
   await assert.rejects(request());
   await assert.rejects(fs.stat(folder),{code:'ENOENT'});
   assert.deepEqual(await send('poll'),{error:'closed'});
 }
});
test('an unsafe download stops the browser handoff immediately and leaves the entry untouched',async t=>{
 const {send,launches,folder}=await desktop(t);
 await send('link');
 const {request}=launches[0];
 const {key}=JSON.parse((await request()).data);
 const badEntry=path.join(folder,'itr-2026.json');
 await fs.mkdir(badEntry);
 assert.deepEqual(await send('poll'),{error:'unsafe'});
 await assert.rejects(request('check',key));
 assert.ok((await fs.lstat(badEntry)).isDirectory());
});
