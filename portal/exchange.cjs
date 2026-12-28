'use strict';
// Read-only Foreign Assets Information (FAI) PDF. The department’s July
// 2026 FAI user guide, steps 5–7, describes AIS → Reports → FAI → CY →
// Download PDF. Confirmation and unlocking are always left to the user.
// https://www.incometax.gov.in/iec/foportal/ais-faq
// https://expatorbit.com/articles/foreign-assets-information-report-itr-guide/
const {validYear}=require('./period.cjs');
const controls='a[href],button,[role=link],[role=tab],[role=menuitem],[role=button]';
const signed=/^(?:dashboard|log ?out|sign out)$|^last login\b/i;
const ais=/^(?:View )?(?:Annual Information Statement(?:\s*\(AIS\))?|AIS)$/i;
const marker=/^Foreign Assets Information(?:\s*\(FAI\))?(?: Report)?$/i;
const pdf=/^(?:[↓⭳]\s*)?Download (?:Foreign Assets Information(?:\s*\(FAI\))?(?: Report)? |FAI(?: Report)? )?(?:as )?\(?PDF\)?$/i;
const cy=/\b(?:calendar\s*year|c\.?\s*y\.?)(?=\b|\d)/i;
const notCY=/\b(?:financial\s*year|assessment\s*year|[fa]\.?\s*y\.?)(?=\b|\d)|\b20\d\d\s*[-–—/]\s*(?:20)?\d\d\b/i;
const option=/^(?:(?:calendar\s*year(?:\s*\(c\.?\s*y\.?\))?|c\.?\s*y\.?)\s*[:.-]?\s*)?(20\d\d)$/i;
const calendarValue=(s,year)=>option.exec(s.trim())?.[1]===String(year);
const isPortal=host=>/^(?:(?:www|eportal)\.)?incometax\.gov\.in$/.test(host);
const isCompliance=host=>/(?:^|\.)insight\.gov\.in$/.test(host);

async function paused(p,h){
 const gate=await h.gate(p);
 if(gate)return gate==='manual'?'consent':gate;
 if(await p.locator('input[autocomplete=username]:visible,input[autocomplete=current-password]:visible').count())return 'signin';
 if(await p.locator('dialog:visible,[role=dialog]:visible,[aria-modal=true]:visible').count()||
    await p.getByText(/^(?:ok|continue|accept|agree|verify|allow|next|yes|decline|acknowledge)$/i).filter({visible:true}).count())return 'consent';
 return '';
}

// Do not reuse the FY/AY selector. CY uses one four-digit year and must be
// explicitly identified as a calendar year, never guessed from bare numbers.
async function calendar(p,year,state,safe,verifyOnly=false){
 const candidates=p.locator('select:visible,mat-select:visible,[role=combobox]:visible,button[aria-haspopup=listbox]:visible');
 const count=await candidates.count();
 if(!count||count>16)return 'manual';
 const choices=[];
 for(let i=0;i<count;i++){
   const el=candidates.nth(i);
   const meta=await el.evaluate(n=>{
     const native=n.tagName==='SELECT';
     const label=[n.getAttribute('aria-label'),n.getAttribute('placeholder'),
       ...(n.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(k=>document.getElementById(k)?.innerText),
       ...Array.from(n.labels||[],l=>{const c=l.cloneNode(true);c.querySelectorAll('select,[role=combobox],button').forEach(x=>x.remove());return c.textContent}),
       n.closest('mat-form-field')?.querySelector('mat-label')?.innerText].filter(Boolean).join(' ');
     const current=native?n.selectedOptions[0]?.textContent:n.innerText;
     const options=native?Array.from(n.options,o=>o.textContent.trim()):[];
     const unsafe=!!n.closest('form,[disabled],[aria-disabled=true],a,button[type=submit]')||!!n.form||
       n.matches('input,textarea,[contenteditable],select[multiple],:disabled,[onclick],[onchange],[oninput]');
     return {native,label,current:current||'',options,unsafe};
   });
   const hint=[meta.label,meta.current,...meta.options].join(' ');
   if(notCY.test(hint))return 'manual';
   if(cy.test(hint)||/\b20\d\d\b/.test(hint))choices.push({...meta,el});
 }
 if(choices.length!==1)return 'manual';
 const {el,native,label,current,options,unsafe}=choices[0];
 if(unsafe||(!cy.test(label)&&!cy.test(current)&&!options.some(s=>cy.test(s)&&calendarValue(s,year))))return 'manual';
 const match=s=>calendarValue(s,year);
 if(native){
   const hits=options.map((s,i)=>match(s)?i:-1).filter(i=>i>=0);
   // A populated selector may offer only earlier years. Recheck the
   // unchanged list on a later tick before moving past an unavailable year.
   if(!hits.length&&!verifyOnly&&!state.yearChanged&&cy.test(label)&&options.length>=2&&options.every(s=>option.test(s))){
     const observed=options.join('|');
     if(state.absent===observed)return 'unlisted';
     state.absent=observed;return 'waiting';
   }
   if(hits.length!==1||await el.locator('option').nth(hits[0]).isDisabled())return 'manual';
   if(match(current))return 'ready';
   if(verifyOnly||state.yearChanged)return 'manual';
   if(!await safe())return 'waiting';
   state.yearChanged=true;
   await el.selectOption({label:options[hits[0]]},{timeout:1500});
   return 'progress';
 }
 if(match(current))return 'ready';
 if(verifyOnly||state.yearChanged||!cy.test(label+' '+current)||!await safe())return 'manual';
 if(await el.getAttribute('aria-expanded')!=='true')await el.click({timeout:1500});
 const lists=p.locator('[role=listbox]:visible');
 try{await lists.first().waitFor({timeout:900})}catch{return 'manual'}
 if(await lists.count()!==1)return 'manual';
 const list=lists.first(),id=await list.getAttribute('id');
 const refs=(await el.getAttribute('aria-controls')||await el.getAttribute('aria-owns')||'').split(/\s+/);
 if(!id||!refs.includes(id))return 'manual';
 const opts=list.getByRole('option').filter({visible:true});
 const labels=await opts.allTextContents();
 const hits=labels.map((s,i)=>match(s)?i:-1).filter(i=>i>=0);
 if(hits.length!==1||labels.some(s=>notCY.test(s)))return 'manual';
 const choice=opts.nth(hits[0]);
 if(await choice.evaluate(o=>!!o.closest('a,button,form,[disabled],[aria-disabled=true],[onclick]'))||
    !await safe()||!match(await choice.textContent()))return 'manual';
 state.yearChanged=true;
 await choice.click({timeout:1400});
 return 'progress';
}

async function exchangeStep(p,kind,h,progress){
 if(kind!=='exchange'||!validYear(h.fy)||!h.trusted(p.url()))return 'manual';
 const start=p.url(),host=new URL(start).hostname;
 if(!isPortal(host)&&!isCompliance(host))return 'manual';
 const state=progress.exchangeSteps??={year:h.fy};
 if(state.year!==h.fy)return 'manual';
 const pause=await paused(p,h);
 if(pause)return pause;
 if(state.download)return 'waiting';
 const safe=async()=>p.url()===start&&h.trusted(start)&&!await paused(p,h);
 const visible=re=>p.getByText(re).filter({visible:true}).count();
 const matches=re=>p.locator(controls).filter({visible:true,hasText:re});
 async function act(name,loc,hover=false){
   if(state[name])return 'waiting';
   if(await loc.count()!==1)return 'manual';
   const info=await loc.evaluate(el=>({
     href:el.closest('a[href]')?.href||'',
     hint:[el.title,el.getAttribute('aria-label'),el.getAttribute('download')].join(' '),
     blocked:!!el.closest('form,[disabled],[aria-disabled=true],button[type=submit]')||!!el.form
   }));
   if(info.blocked)return 'manual';
   let path='';
   if(info.href){
     if(!h.trusted(info.href))return 'manual';
     const u=new URL(info.href);
     if(!isCompliance(u.hostname)&&!(isPortal(host)&&isPortal(u.hostname)))return 'manual';
     try{path=decodeURIComponent(u.pathname+u.search+u.hash)}catch{return 'manual'}
     if(name==='download'&&/\.\w+$/.test(u.pathname)&&!/\.pdf$/i.test(u.pathname))return 'manual';
   }
   const meta=path+' '+info.hint;
   if(/(?:^|[^\w])(?:feedback|submit|login|verify|logout|pay|consent|authori[sz]e|delete|confirm|agree|email)(?:$|[^\w])/i.test(meta.replaceAll('_',' ')))return 'manual';
   if(name==='download'){
     if(notCY.test(meta)||/(?:^|\W)(?:ais|tis|26as|prefill|json|csv|zip|xlsx?|exe|html?|feedback)(?:\W|$)/i.test(meta.replaceAll('_',' '))||
        (meta.match(/20\d\d/g)||[]).some(s=>s!==String(h.fy)))return 'manual';
     if(!await safe())return 'waiting';
     await p.bringToFront(); // explicit opt-in, taxpayer may need to confirm
     if(await calendar(p,h.fy,state,safe,true)!=='ready')return 'manual';
   }
   if(!await safe())return 'waiting';
   state[name]=true;
   if(!await h.clickVisible(p,loc,hover))return 'manual';
   return name==='download'?'requested':'progress';
 }
 const logged=await visible(signed);
 if(isPortal(host)){
   if(!logged||state.ais)return 'waiting';
   for(const [name,re,hover] of [['ais',ais,false],['returns',/^Income Tax Returns?$/i,true],['efile',/^e[- ]?File$/i,true]]){
     const loc=matches(re);
     if(await loc.count())return act(name,loc,hover);
   }
   return 'waiting';
 }
 const heading=p.getByRole('heading',{name:marker}).filter({visible:true});
 const active=p.locator('[role=tab][aria-selected=true],a[aria-current=page]').filter({visible:true,hasText:marker});
 const headings=await heading.count(),selected=await active.count();
 if(headings>1||selected>1)return 'manual';
 if(headings||selected){
   const stateCY=await calendar(p,h.fy,state,safe);
   if(stateCY!=='ready')return stateCY;
   const download=matches(pdf);
   if(await download.count()!==1)return 'manual';
   const other=matches(/^(?:download|export)\b/i);
   if(await other.count()>1)return 'manual';
   // Reject ambiguous exports where another report has its own section.
   if(await p.getByRole('heading',{name:/^(?:AIS|TIS|Annual Information Statement|Taxpayer Information Summary|Form 26AS)\b/i}).filter({visible:true}).count())return 'manual';
   // A generic Download PDF must not belong to a different card, report
   // panel or section from the verified title and the calendar selector.
   const scoped=await download.evaluate((el,pattern)=>{
     const report=new RegExp(pattern,'i');
     const card=el.closest('article,section,[role=tabpanel],mat-card,.card,main,[role=main]')||document.body;
     const selector='h1,h2,h3,h4,h5,h6,[role=heading],[role=tab][aria-selected=true],a[aria-current=page]';
     const visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden';
     const names=Array.from(card.querySelectorAll(selector)).filter(visible);
     const tabs=(card.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id))
       .filter(n=>n&&n.matches('[role=tab][aria-selected=true]')&&visible(n));
     if(![...names,...tabs].some(n=>report.test(n.innerText.trim())))return false;
     if(names.some(n=>!report.test(n.innerText.trim())&&!/^(?:Reports|Compliance Portal)$/i.test(n.innerText.trim())))return false;
     return [...card.querySelectorAll('select,mat-select,[role=combobox],button[aria-haspopup=listbox]')].some(visible);
   },marker.source);
   if(!scoped)return 'manual';
   return act('download',download);
 }
 if(!logged&&!state.ais&&!await visible(/^compliance portal$/i))return 'waiting';
 const report=matches(marker);
 if(await report.count())return act('report',report);
 const reports=matches(/^Reports$/i);
 if(await reports.count())return act('reports',reports);
 return 'waiting';
}
module.exports={exchangeStep};
