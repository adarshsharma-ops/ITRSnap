'use strict';
// Submission reserves an ID. Approval alone does not publish a staged item.
// Change only in source, after checking the public listing and installed ID.
const submitted=Object.freeze({chrome:'ndfppfkffojlgjkpjapikgpooieklffo',edge:''});
const published=Object.freeze({chrome:false,edge:false});
const stores=Object.freeze({
 chrome:{label:'Chrome Web Store',base:'https://chromewebstore.google.com/detail/'},
 edge:{label:'Microsoft Edge Add-ons',base:'https://microsoftedge.microsoft.com/addons/detail/'}
});
function browserFor(agent){
 if(typeof agent!=='string'||/Android|Mobile|OPR\/|Vivaldi\//i.test(agent))return '';
 if(/\bEdg\/\d+/.test(agent))return 'edge';
 if(/\bChrome\/\d+/.test(agent))return 'chrome';
 return '';
}
function listing(browser){
 if(!Object.hasOwn(stores,browser))return null;
 const id=submitted[browser];
 if(id===''&&published[browser]===false)return null;
 if(typeof id!=='string'||!/^[a-p]{32}$/.test(id))throw Error('Invalid ITRSnap store ID');
 if(published[browser]!==true)return null;
 return {label:stores[browser].label,url:stores[browser].base+id};
}
for(const browser of Object.keys(stores))listing(browser);
module.exports={browserFor,listing};
