'use strict';
const panelURL=chrome.runtime.getURL('panel.html');
const origins=chrome.runtime.getManifest().optional_host_permissions;
async function openPanel(){
 const contexts=await chrome.runtime.getContexts({contextTypes:['TAB']});
 return contexts.find(c=>c.documentUrl?.split('#')[0]===panelURL);
}
let opening=false;
async function showPanel(tab,stamp=''){
 if(opening||!Number.isInteger(tab?.id)||tab.incognito)return false;
 opening=true;
 try{
   const panel=await openPanel();
   if(panel){
     await chrome.windows.update(panel.windowId,{focused:true});
     return false;
   }
   await chrome.windows.create({type:'popup',width:430,height:770,focused:true,url:panelURL+'#'+tab.id+stamp});
   return true;
 }finally{opening=false}
}
chrome.action.onClicked.addListener(tab=>showPanel(tab).catch(()=>{}));
// The bridge is an isolated content script in one exact loopback document.
// Only identifiers supplied by Chrome address it. Nothing in its page can
// specify a portal, choose a tab, or grant download permissions.
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(message!=='itrsnap-connect'||sender.id!==chrome.runtime.id||sender.frameId!==0||
    !sender.tab?.active||sender.tab.incognito||sender.documentLifecycle!=='active'||
    !/^(?:[a-f0-9]{32}|[a-f0-9-]{36})$/i.test(sender.documentId)||
    !/^http:\/\/127\.0\.0\.1:\d{1,5}\/itrsnap-handoff-v1(?:#[0-9a-f]{64})?$/.test(sender.url))return;
 showPanel(sender.tab,':'+sender.documentId).then(reply,()=>reply(false));
 return true;
});
async function clearUnused(){
 if(!opening&&!await openPanel())await chrome.permissions.remove({origins,permissions:['downloads']});
}
chrome.windows.onRemoved.addListener(()=>clearUnused().catch(()=>{}));
chrome.runtime.onStartup.addListener(()=>clearUnused().catch(()=>{}));
