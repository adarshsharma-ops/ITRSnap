'use strict';
// Only a fresh, private folder belongs to this session. Never scan Downloads,
// accept a path from the caller, or recursively remove a folder.
const fs=require('node:fs/promises');
const {constants,lstatSync,unlinkSync}=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {randomBytes,createHash}=require('node:crypto');
const maxBytes=20*1024*1024;
const statOptions={bigint:true};
const unsafe=Object.freeze({error:'unsafe'});

function reportFor(name,plan){
 const exchange=/^fai-(202[2-5])\.pdf$/.exec(name);
 if(exchange)return 'exchange-'+exchange[1];
 const filed=plan==='all'&&/^itr-(202[2-6])\.(?:json|pdf)$/.exec(name);
 if(filed)return 'filed-'+(Number(filed[1])-1);
}
function sameEntry(a,b){
 return a&&b.dev===a.dev&&b.ino===a.ino&&b.birthtimeNs===a.birthtimeNs;
}
function unchanged(a,b){
 return sameEntry(a,b)&&b.isFile()&&b.nlink===1n&&a.size===b.size&&
        a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
}
async function ownFolder(s){
 if(!(await fs.lstat(s.root)).isDirectory())return false;
 const current=await fs.lstat(s.folder,statOptions);
 return current.isDirectory()&&sameEntry(s.identity,current)&&
   (process.platform==='win32'||(current.mode&0o077n)===0n);
}
async function findReady(s){
 const observed=new Map();
 let ready;
 for(const name of (await fs.readdir(s.folder)).sort()){
  const report=reportFor(name,s.plan);
  if(!report||s.done.has(report))continue;
  const target=path.join(s.folder,name);
  const stat=await fs.lstat(target,statOptions);
  if(!stat.isFile()||stat.nlink!==1n||stat.size>maxBytes)throw Error();
  if(!stat.size)continue;
  observed.set(name,stat);
  if(!ready&&unchanged(s.seen.get(name),stat))ready={name,report,target,stat};
 }
 s.seen=observed;
 return ready;
}
// Read at most the previously observed size, even if a writer resumes.
// Check the opened object and the name separately to detect replacements.
async function readChecked(s,item){
 const {target,stat}=item;
 if(!await ownFolder(s)||!unchanged(stat,await fs.lstat(target,statOptions)))throw Error();
 const file=await fs.open(target,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  if(!unchanged(stat,await file.stat(statOptions)))throw Error();
  const bytes=Buffer.alloc(Number(stat.size));
  for(let offset=0;offset<bytes.length;){
   const {bytesRead}=await file.read(bytes,offset,bytes.length-offset,offset);
   if(!bytesRead)throw Error();
   offset+=bytesRead;
  }
  const digest=createHash('sha256').update(bytes).digest('hex');
  if(item.digest&&digest!==item.digest)throw Error();
  if(!unchanged(stat,await file.stat(statOptions)))throw Error();
  item.digest=digest;
  return bytes;
 }finally{await file.close()}
}
function createInbox(root=path.join(os.homedir(),'Downloads'),launch){
 let session;
 async function stop(){
  const s=session;
  session=null;
  if(s){
   s.link?.close();
   try{
    if(await ownFolder(s))await fs.rmdir(s.folder);
   }catch{} // Nonempty or no longer ours. Leave everything intact.
  }
  return {ok:true};
 }
 // No filesystem watcher or background polling. Check the deadline before
 // each command and again before handing off or removing a file.
 async function inbox(command){
  if(typeof command!=='string')return {error:'unavailable'};
  if(command==='inbox:close')return stop();
  const start=/^inbox:start:(direct|custom):(all|reports)$/.exec(command);
  const op=/^inbox:(poll|stop|link|unlink):([a-f0-9]{16})$/.exec(command)||
           /^inbox:(ack):([a-f0-9]{16}):([a-f0-9]{32})$/.exec(command);
  if(!start&&!op)return {error:'unavailable'};
  if(session&&Date.now()>=session.until){
   await stop();
   if(!start)return {error:'expired'};
  }
  if(start){
   if(session)return {error:'active'};
   const code=randomBytes(8).toString('hex');
   const folder=path.join(root,'ITRSnap-'+code);
   try{
    if(!(await fs.lstat(root)).isDirectory())return unsafe;
    await fs.mkdir(folder,{mode:0o700});
    const identity=await fs.lstat(folder,statOptions);
    if(!identity.isDirectory())return unsafe;
    session={code,root,folder,identity,mode:start[1],plan:start[2],until:Date.now()+600000,
             seen:new Map(),done:new Set(),pending:null};
    return {code};
   }catch{return {error:'unavailable'}}
  }
  const s=session;
  if(!s||op[2]!==s.code)return {error:'closed'};
  if(op[1]==='stop')return stop();
  if(op[1]==='unlink'){
   s.link?.close();s.link=null;return {ok:true};
  }
  if(op[1]==='link'){
   if(!launch||s.link||s.attempted)return {error:'unavailable'};
   s.attempted=true;
   try{
    const {createHandoff}=require('./handoff.cjs');
    s.link=await createHandoff({code:s.code,plan:s.plan,until:s.until});
    await launch(s.link.url);
    return {phase:s.link.phase()};
   }catch{
    s.link?.close();s.link=null;return {error:'unavailable'};
   }
  }
  const ack=op[1]==='ack';
  if(ack&&s.pending?.receipt!==op[3])return {error:'receipt'};
  try{
   if(!await ownFolder(s))throw Error();
   const item=s.pending||await findReady(s);
   if(!item)return s.link?{phase:s.link.phase()}:{};
   const bytes=await readChecked(s,item);
   if(!await ownFolder(s))throw Error();
   if(Date.now()>=s.until){await stop();return {error:'expired'}}
   // Keep the last identity check and any unlink in one event-loop turn.
   if(!unchanged(item.stat,lstatSync(item.target,statOptions)))throw Error();
   if(ack){
    if(s.mode==='custom')unlinkSync(item.target);
    s.done.add(item.report);
    s.pending=null;
    return {ok:true};
   }
   if(!item.receipt)item.receipt=randomBytes(16).toString('hex');
   s.pending=item;
   return {file:{name:item.name,base64:bytes.toString('base64'),report:item.report},receipt:item.receipt};
  }catch{s.link?.close();return unsafe}
 }
 // The window's close event may arrive while a command is in flight. Queue it
 // without retaining delivered file bytes once a command has completed.
 let idle=Promise.resolve();
 return async command=>{
  const result=idle.then(()=>inbox(command));
  idle=result.then(()=>{},()=>{});
  return result;
 };
}
module.exports={createInbox};
