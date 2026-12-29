'use strict';
// Isolated in the one local launch document. No page messages, arbitrary
// URLs, portal data, persistent storage or requests to another origin.
(async()=>{
 const path='/itrsnap-handoff-v1';
 const fragment=location.hash.slice(1);
 if(window!==top||window.opener||location.protocol!=='http:'||location.hostname!=='127.0.0.1'||
    !location.port||location.username||location.password||location.pathname!==path||
    location.search||!/^([a-f0-9]{64})$/.test(fragment)||chrome.extension.inIncognitoContext)return;
 const post=async(action,token)=>{
   const response=await fetch(location.origin+path+'/'+action,{method:'POST',credentials:'omit',
     mode:'cors',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(3500),
     headers:{'X-ITRSnap-Token':token}});
   if(!response.ok)throw Error();
   return response.json();
 };
 try{
   const {code,plan,until,key}=await post('claim',fragment);
   if(!/^[a-f0-9]{16}$/.test(code)||!/^[a-f0-9]{64}$/.test(key)||
      !['all','reports'].includes(plan)||!Number.isSafeInteger(until)||until<=Date.now()||until>Date.now()+600000)return;
   history.replaceState(null,'',path);
   // Hide first-time setup once this tab is linked. Expose no session data.
   document.documentElement.setAttribute('data-itrsnap-connected','');
   const panel=chrome.runtime.getURL('panel.html');
   let delivered=false,closed=false;
   chrome.runtime.onMessage.addListener((action,sender,reply)=>{
     if(closed||sender.id!==chrome.runtime.id||sender.url?.split('#')[0]!==panel||Date.now()>=until)return;
     if(action==='plan'&&!delivered){
       delivered=true;reply({code,plan,until});return;
     }
     if(!delivered||!['check','ready','signed','finished','stopped'].includes(action))return;
     if(action==='finished'||action==='stopped')closed=true;
     post(action,key).then(r=>reply(r?.ok===true)).catch(()=>reply(false));
     return true;
   });
   if(!await chrome.runtime.sendMessage('itrsnap-connect'))await post('stopped',key);
 }catch{} // No retry, no clipboard access and no automatic portal fallback.
})();
