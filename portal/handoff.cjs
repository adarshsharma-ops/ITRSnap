'use strict';
// One desktop pickup, one regular-browser tab. The launch fragment is never
// served in a page. After the first claim only the new key can update progress.
// This listener has no file, URL forwarding or portal session interface.
const http=require('node:http');
const {createHash,randomBytes,timingSafeEqual}=require('node:crypto');
const {once}=require('node:events');
const base='/itrsnap-handoff-v1';
const {browserFor,listing}=require('./stores.cjs');
const style=`*{box-sizing:border-box}
body{margin:0;background:#eff5f2;color:#163634;font:16px/1.55 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:22px}
main{max-width:555px;background:white;border:1px solid #d4e3dc;border-radius:20px;padding:clamp(24px,6vw,40px);box-shadow:0 8px 28px #123b2c08}
header{color:#076851;font-size:19px;font-weight:720;display:flex;align-items:center;gap:10px}
header b{color:#fff;background:#086854;width:32px;text-align:center;border-radius:9px}
h1{font-size:clamp(22px,5vw,29px);letter-spacing:-.035em;line-height:1.22;margin:22px 0 14px}
p{margin:12px 0}aside{margin-top:24px;background:#eaf5f0;color:#23584c;padding:16px 18px;border-radius:12px;font-size:14px}
a{display:block;margin-top:14px;border-radius:9px;background:#076851;color:white;font-weight:650;padding:11px 14px;text-align:center;text-decoration:none}
a:hover{background:#034c3c}footer{margin-top:18px;color:#526964;font-size:13px}
[data-itrsnap-connected] aside,[data-itrsnap-connected] .first,html:not([data-itrsnap-connected]) .linked{display:none}`;
// Only a user click on the pinned listing arms a single local reload when
// that tab returns. Never inspect the store, permissions or browser profile.
const resume=`(()=>{
 const link=document.getElementById('store');
 link.addEventListener('click',()=>{
   let away=false;
   function returned(){
     if(document.hidden){away=true;return}
     if(!away)return;
     document.removeEventListener('visibilitychange',returned);
     if(location.hash&&!document.documentElement.hasAttribute('data-itrsnap-connected'))location.reload();
   }
   document.addEventListener('visibilitychange',returned);
 },{once:true});
})();`;
const hash=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'";
const headers={
 'Cache-Control':'no-store','Referrer-Policy':'no-referrer',
 'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin',
 'Content-Security-Policy':"default-src 'none'; style-src "+hash(style)+"; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
};
function launchPage(agent){
 const browser=browserFor(agent);
 const store=listing(browser);
 const setup=store?`<strong>First time using ITRSnap?</strong>
 <p>Install the extension from the ${store.label}, approve it in your browser and return here. If the extension window does not open, refresh this tab once. Your browser will handle extension updates.</p>
 <a id="store" href="${store.url}" target="_blank" rel="noopener noreferrer">Install ITRSnap from ${store.label} ↗</a>`:
 browser?`<strong>No extension window?</strong>
 <p>${browser==='chrome'?'The Chrome extension is awaiting review and manual publication.':'This build has no link to Microsoft Edge Add-ons.'} You can download reports yourself and import them in Documents.</p>
 <p>Testing the extension? In Documents, open <strong>Set up the extension once</strong>. After installation, refresh this tab once to connect.</p>`:
 '<strong>Use Chrome or Edge on your computer.</strong><p>Set it as your default browser, then start a new pickup in ITRSnap. Manual downloads work without an extension.</p>';
 const html=`<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ITRSnap · Browser connection</title><style>${style}</style></head>
<body><main><header><b>↘</b> ITRSnap</header><h1>Keep this tab open during pickup</h1>
<p class="first">If the extension is installed, its window should open in a few seconds.</p>
<p class="linked"><strong>Connected to ITRSnap.</strong></p>
<p>Choose <strong>Allow &amp; sign in</strong> in the extension window. Sign in on the official Income Tax portal to start downloading your reports.</p>
<aside>${setup}</aside>
<footer>Enter your login details only on the official portal. This local connection expires within ten minutes.</footer>
</main>${store?'<script>'+resume+'</script>':''}</body></html>`;
 const policy=headers['Content-Security-Policy']+(store?'; script-src '+hash(resume):'');
 return {html,policy};
}
const secret=()=>randomBytes(32).toString('hex');
function accepts(expected,value){
 return !!expected&&typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)&&
   timingSafeEqual(Buffer.from(expected),Buffer.from(value));
}
async function createHandoff({code,plan,until}){
 const now=Date.now();
 if(typeof code!=='string'||!/^[0-9a-f]{16}$/.test(code)||!['all','reports'].includes(plan)||
    !Number.isSafeInteger(until)||until<=now||until>now+600000)throw Error('Invalid pickup');
 let state='waiting',ticket=secret(),key='',host,timer,closed=false;
 const server=http.createServer({headersTimeout:5000,requestTimeout:5000,maxHeaderSize:8192},(req,res)=>{
   function send(status,body='',type='application/json',policy=headers['Content-Security-Policy']){
     res.writeHead(status,{...headers,'Content-Type':type+'; charset=utf-8','Content-Security-Policy':policy});
     res.end(body);
   }
   const deny=()=>send(404);
   const h=req.headersDistinct;
   const one=(name,value)=>h[name]?.length===1&&h[name][0]===value;
   if(closed||Date.now()>=until||!one('host',host)||h['transfer-encoding']||
      h['content-length']&&!one('content-length','0'))return deny();
   const origin='http://'+host;
   if(req.method==='GET'&&req.url===base&&(!h.origin||one('origin',origin))){
     const page=launchPage(req.headers['user-agent']);
     return send(200,page.html,'text/html',page.policy);
   }
   if(req.method!=='POST'||!one('origin',origin)||h['x-itrsnap-token']?.length!==1)return deny();
   const token=h['x-itrsnap-token'][0];
   if(req.url===base+'/claim'&&state==='waiting'&&accepts(ticket,token)){
     ticket='';
     key=secret();
     state='linked';
     return send(200,JSON.stringify({code,plan,until,key}));
   }
   if(!accepts(key,token))return deny();
   if(req.url===base+'/ready'&&state==='linked')state='ready';
   else if(req.url===base+'/signed'&&state==='ready')state='signed';
   else if(req.url===base+'/finished'&&state==='signed')state='finished';
   else if(req.url===base+'/stopped')state='stopped';
   else if(req.url!==base+'/check')return deny();
   if(state==='finished'||state==='stopped'){
     // Revoke immediately but let the last response flush before shutdown.
     key='';
     res.once('finish',close);
   }
   send(200,'{"ok":true}');
 });
 function close(){
   if(closed)return;
   closed=true;
   if(state!=='finished')state='stopped';
   ticket=key='';
   clearTimeout(timer);
   server.close();
   server.closeAllConnections();
 }
 server.maxConnections=16;
 server.setTimeout(5000);
 server.listen(0,'127.0.0.1');
 await once(server,'listening');
 server.on('error',close);
 host='127.0.0.1:'+server.address().port;
 timer=setTimeout(close,Math.max(0,until-Date.now()));
 timer.unref();
 server.unref();
 return {url:'http://'+host+base+'#'+ticket,close,phase:()=>state};
}
module.exports={createHandoff,launchPage};
