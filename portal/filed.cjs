'use strict';
// Read-only history for the selected year. Never start a return, open an
// acknowledgement or infer a tax year from the order of cards.
// https://www.incometax.gov.in/iec/foportal/help/how-to-know-the-itr-status
const controls='a[href],button,[role=link],[role=menuitem],[role=button],[role=tab]';
const rows='tr,[role=row],article,mat-card,.card,.return-card,[role=listitem],li';
const loggedIn=/^(?:log ?out|dashboard|sign out)$|^last login\b/i;
const history=/^View Filed Returns$/i;
const pdf=/^Download (?:Complete |Filed |Full )?(?:ITR(?: Form)?|Income Tax Return)(?: as)? \(?PDF\)?$/i;
const itr=/^Download (?:Complete |Filed |Full )?(?:ITR|Income Tax Return)$/i;
const json=/^Download (?:(?:Uploaded|Filed) )?(?:(?:ITR|Income Tax Return) )?JSON$/i;
const unrelated=/(?:\back\b|acknowledg|itr[-_ ]?v\b|intimation|pre[\s+_-]*fill|draft|rectif|xml|challan|receipt|payment|verify|verification|consent|login|submit|revis|delete|withdraw|orders?|file[-_ ]?now)/i;

async function filedStep(p,kind,h,progress){
 const fy=h.fy;
 const official=url=>h.trusted(url)&&/^(?:(?:www|eportal)\.)?incometax\.gov\.in$/.test(new URL(url).hostname);
 const start=p.url();
 if(kind!=='filed'||!Number.isInteger(fy)||fy<2021||fy>2025||!official(start))return 'manual';
 const seen=progress.filedSteps??={fy};
 if(seen.fy!==fy)return 'manual';
 if(seen.download)return 'waiting';
 const pause=await h.gate(p);
 if(pause)return pause==='manual'?'consent':pause;
 if(await p.locator('input[autocomplete=username]:visible,input[autocomplete=current-password]:visible').count())return 'signin';
 if(!await p.getByText(loggedIn).filter({visible:true}).count())return 'waiting';
 if(await p.locator('dialog:visible,[role=dialog]:visible,[aria-modal=true]:visible').count())return 'manual';

 async function act(key,control,hover=false,jsonFile=false){
   if(seen[key])return 'waiting';
   if(await control.count()!==1)return 'manual';
   const meta=await control.evaluate(el=>({
     url:el.closest('a[href]')?.href||'',
     label:el.innerText.trim().replace(/\s+/g,' '),
     hint:[el.title,el.getAttribute('aria-label'),el.getAttribute('download')].join(' '),
     filename:el.getAttribute('download')||'',
     blocked:!!el.closest('form,[aria-disabled=true],:disabled,[type=submit]')||!!el.form
   }));
   const suffix=jsonFile?/\.json$/i:/\.pdf$/i;
   const conflict=value=>{
     if(unrelated.test(value))return true;
     if(!jsonFile)return /json/i.test(value);
     if(/pdf|updated|itr[-_ ]?u\b|defective|invalid|superseded|139\s*\(\s*(?:5|8a)\s*\)/i.test(value))return true;
     // A button cannot override the AY shown on its own card.
     for(const [,year,end] of value.matchAll(/(?:assessment[\s+_-]*year|a\.?\s*y\.?)[\s+=:_-]*(20\d\d)(?:[\s+_–—/-]*(?:20)?(\d\d))?/gi)){
       if(+year!==fy+1||end&&+end!==(fy+2)%100)return true;
     }
     return false;
   };
   if(meta.blocked||conflict(meta.hint)||(/\.\w+$/i.test(meta.filename)&&!suffix.test(meta.filename)))return 'manual';
   let directPDF=false;
   if(meta.url){
     if(!official(meta.url))return 'manual';
     const dest=new URL(meta.url);
     let route;
     try{route=decodeURIComponent(dest.pathname+dest.search+dest.hash)}catch{return 'manual'}
     if(conflict(route))return 'manual';
     directPDF=/\.pdf$/i.test(dest.pathname);
     if(key==='download'&&/\.\w+$/i.test(dest.pathname)&&!suffix.test(dest.pathname))return 'manual';
   }
   if(key==='download'){
     const labelled=jsonFile?json.test(meta.label):pdf.test(meta.label)||(directPDF&&itr.test(meta.label));
     if(!labelled)return 'manual';
   }
   if(p.url()!==start||await h.gate(p))return 'waiting';
   seen[key]=true;
   if(!await h.clickVisible(p,control,hover))return 'manual';
   return key==='download'?'requested':'progress';
 }
 const headings=await p.getByRole('heading',{name:history}).filter({visible:true}).count();
 if(!headings){
   if(seen.entry)return 'waiting';
   for(const [name,label,hover] of [['entry',history,false],['returns',/^Income Tax Returns$/i,true],['menu',/^e[- ]?File$/i,true]]){
     const match=p.locator(controls).filter({visible:true,hasText:label});
     if(await match.count())return act(name,match,hover);
   }
   return 'waiting';
 }
 if(headings!==1)return 'manual';
 const ay=fy+1;
 const wanted=new RegExp('(?:assessment\\s*year|a\\.?\\s*y\\.?)\\s*[:.-]?\\s*'+ay+'\\s*[-–—/]\\s*(?:20)?'+String(ay+1).slice(-2)+'(?!\\d)','i');
 // An explicit, visible AY must belong to exactly one card, even if a
 // second card for this year has no download button. Never guess a revision.
 const row=p.locator(rows).filter({visible:true,hasText:wanted});
 if(await row.count()!==1)return 'manual';
 const safe=await row.evaluate((el,source)=>{
   const text=el.innerText;
   const years=text.match(/\b20\d\d\s*[-–—/]\s*(?:20)?\d\d\b/g)||[];
   return years.length===1&&new RegExp('\\b'+source+'\\b','i').test(text)&&
     !/\b(?:revis\w*|updated|itr[- ]?u|defective|invalid|withdrawn|superseded|unverified|pending verification|e[- ]?verify)\b|139\s*\(\s*(?:5|8a)\s*\)/i.test(text);
 },wanted.source);
 if(!safe)return 'manual';
 // Uploaded JSON is available for offline-utility filers. Only the
 // multi-year review requests it. A conflicting action needs human review.
 if(progress.preferJson===true){
   const uploaded=row.locator(controls).filter({visible:true,hasText:json});
   const count=await uploaded.count();
   if(count>1)return 'manual';
   if(count===1&&await uploaded.isEnabled())return act('download',uploaded,false,true);
 }
 const match=row.locator(controls).filter({visible:true,hasText:pdf})
    .or(row.locator(controls).filter({visible:true,hasText:itr}));
 return act('download',match);
}
module.exports={filedStep};
