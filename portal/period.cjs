'use strict';
// Use the financial year start as the sole input. An assessment year begins
// one year later. Never infer a period from a dropdown index or a partial year.
const validYear=fy=>Number.isInteger(fy)&&fy>=2021&&fy<=2025;
function basisOf(label){
 const isFY=/\b(?:f\.?\s*y|financial\s*year)(?=\b|\d)/i.test(label);
 const isAY=/\b(?:a\.?\s*y|assessment\s*year)(?=\b|\d)/i.test(label);
 return isFY&&isAY?'mixed':isFY?'FY':isAY?'AY':'';
}
function target(label,basis,fy=2025){
 if(!validYear(fy)||!['FY','AY'].includes(basis))return false;
 const start=fy+(basis==='AY'?1:0);
 const text=String(label).replace(/[–—]/g,'-').trim();
 const year=/^(?:(?:assessment\s*year|financial\s*year|[af]\.?\s*y\.?)\s*[:.-]?\s*)?(20\d\d)\s*[-/]\s*(?:20)?(\d\d)$/i.exec(text);
 const kind=basisOf(text);
 return !!year&&(!kind||kind===basis)&&
   Number(year[1])===start&&Number(year[2])===(start+1)%100;
}
async function choosePeriod(p,basis,safe,fy=2025){
 if(!validYear(fy)||!['FY','AY'].includes(basis)||!await safe())return 'manual';
 const matchesPeriod=value=>target(value,basis,fy);
 const controls=p.locator('select:visible,mat-select:visible,[role=combobox]:visible,button[aria-haspopup=listbox]:visible');
 const count=await controls.count();
 if(count>20)return 'manual';
 const choices=[];
 for(let i=0;i<count;i++){
   const control=controls.nth(i);
   const info=await control.evaluate(el=>{
    const label=[el.getAttribute('aria-label'),el.getAttribute('placeholder'),
      ...(el.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)?.textContent),
      ...Array.from(el.labels||[],l=>{const c=l.cloneNode(true);c.querySelectorAll('select,button,[role=combobox]').forEach(x=>x.remove());return c.textContent}),
      el.closest('mat-form-field')?.querySelector('mat-label')?.textContent].filter(Boolean).join(' ');
    const native=el.tagName==='SELECT';
    const current=native?el.selectedOptions[0]?.textContent:el.textContent;
    const year=/\b(?:[af]\.?\s*y|financial\s*year|assessment\s*year)\b|20\d\d\s*[-–—/]\s*(?:20)?\d\d/i;
    const options=native?Array.from(el.options,o=>o.textContent.trim()):[];
    if(!year.test(label+' '+current)&&!options.some(v=>year.test(v)))return null;
    const blocked=el.matches('input,textarea,[contenteditable],:disabled,[aria-disabled=true],select[multiple],a')||
      el.hasAttribute('onchange')||el.hasAttribute('oninput')||!!el.closest('a,form,button[type=submit]')||!!el.form&&el.tagName==='BUTTON'&&el.type==='submit';
    return {native,blocked,label,current:current||'',options};
   },undefined,{timeout:1000});
   if(info)choices.push({control,...info});
 }
 if(!choices.length)return 'absent';
 if(choices.length!==1)return 'manual';
 const {native,blocked,label,current,options,control}=choices[0];
 const kind=basisOf(label+' '+current);
 if(blocked||kind&&kind!==basis)return 'manual';
 if(native){
   const matches=options.map((v,i)=>matchesPeriod(v)?i:-1).filter(i=>i>=0);
   if(matches.length!==1)return 'manual';
   if(matchesPeriod(current))return 'ready';
   if(!kind&&!basisOf(options[matches[0]]))return 'manual';
   if(!await safe()||await control.locator('option').nth(matches[0]).isDisabled())return 'manual';
   await control.selectOption({label:options[matches[0]]},{timeout:1400});
   return 'changed';
 }
 if(matchesPeriod(current))return 'ready';
 if(!kind||!await safe())return 'manual';
 if(await control.getAttribute('aria-expanded')!=='true')await control.click({timeout:1200});
 const menus=p.locator('[role=listbox]:visible');
 try{await menus.first().waitFor({timeout:900})}catch{return 'manual'}
 if(await menus.count()!==1)return 'manual';
 const refs=(await control.getAttribute('aria-controls')||await control.getAttribute('aria-owns')||'').split(/\s+/);
 if(!refs.includes(await menus.first().getAttribute('id')))return 'manual';
 const optionsUI=menus.getByRole('option').filter({visible:true});
 const labels=await optionsUI.allTextContents();
 const matches=labels.map((v,i)=>matchesPeriod(v)?i:-1).filter(i=>i>=0);
 if(matches.length!==1||!await safe())return 'manual';
 const option=optionsUI.nth(matches[0]);
 if(await option.evaluate(e=>!!e.closest('a,button[type=submit],[aria-disabled=true],[disabled]'))||!matchesPeriod(await option.textContent()))return 'manual';
 await option.click({timeout:1200});
 return 'changed';
}
module.exports={choosePeriod,target,validYear};
