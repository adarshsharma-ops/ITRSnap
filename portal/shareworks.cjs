'use strict';
// Only the participant report path. No trading, grants or plan actions.
// https://www.morganstanley.com/atwork/employees/support/support-center/how-do-i-produce-a-statement-summary-of-my-account
const {target}=require('./period.cjs');
const specs={
  activity:{title:/^Activity (?:Report|Statement)$/i,start:'2025-04-01',end:'2026-03-31'},
  holdings:{title:/^Holdings (?:Report|Statement)$/i,start:'2025-01-01',end:'2025-12-31'}
};
const controls='button,a[href],[role=link],[role=menuitem],[role=button],[role=tab]';
const years='select:visible,mat-select:visible,[role=combobox]:visible,button[aria-haspopup=listbox]:visible';
const signedIn=/^(?:Dashboard|My Profile|Log ?out|Sign out|Participant Dashboard)$/i;
async function shareworksStep(p,kind,helpers,progress){
  const {trusted,gate,clickVisible,period}=helpers;
  function valid(url){
    if(!trusted(url))return false;
    const host=new URL(url).hostname;
    return host==='shareworks.solium.com'||host==='shareworks.com'||host.endsWith('.shareworks.com');
  }
  if(!Object.hasOwn(specs,kind)||!valid(p.url()))return 'manual';
  const spec=specs[kind],seen=progress.shareworksSteps??={};
  if(seen.download)return 'waiting';
  const visible=re=>p.getByText(re).filter({visible:true}).count();
  const match=re=>p.locator(controls).filter({hasText:re,visible:true});
  const heading=re=>p.getByRole('heading',{name:re}).filter({visible:true}).count();
  const stop=await gate(p);
  if(stop)return stop==='signin'?'signin':'consent';
  if(await visible(/\b(?:accept terms|accept agreement|grant consent|terms and conditions)\b/i))return 'consent';
  if(await visible(/^(?:plan administration|administrator dashboard|participant search)$/i))return 'manual';
  const reports=await heading(/^(?:Activity|Holdings) (?:Statement|Report)$/i);
  const report=await heading(spec.title);
  async function action(id,loc){
    if(seen[id])return 'waiting';
    if(await loc.count()!==1||!valid(p.url()))return 'manual';
    const href=await loc.evaluate(el=>el.closest('a[href]')?.href||'');
    if(href){
      if(!valid(href))return 'manual';
      const url=new URL(href);
      if(/\b(?:exercise|sell|orders?|transfer|accept|trade|all[-_ ]?history)\b/i.test(url.pathname+url.search))return 'manual';
      const ext=url.pathname.match(/\.(csv|xlsx?|pdf|exe|html?|zip|json)$/i)?.[1].toLowerCase();
      if(ext&&(id!=='download'||!['csv','xlsx','pdf'].includes(ext)))return 'manual';
    }
    seen[id]=true;
    if(!await clickVisible(p,loc))return 'manual';
    return id==='download'?'requested':'progress';
  }
  if(reports>1)return 'manual';
  if(!report){
    if(!await visible(signedIn))return 'waiting';
    if(seen.report)return 'waiting';
    for(const [id,re] of [['report',spec.title],['reports',/^Reports$/i],['activity',/^Activity$/i]]){
      const control=match(re);
      if(await control.count())return action(id,control);
    }
    return 'waiting';
  }
  // A report with an active "all history" filter, two period selectors,
  // or an incomplete interval must never produce an automatic export.
  if(await visible(/^(?:all history|all dates|all time|since inception)$/i)||
     await p.locator('select:visible option:checked').filter({hasText:/all history|all dates|all time|since inception/i}).count())return 'manual';
  const dates=p.locator('input[type=date]:visible');
  const count=await dates.count();
  const selectors=p.locator(years);
  if(count){
    if(count!==2||await selectors.count())return 'manual';
    const start=p.getByLabel(/^(?:Start Date|From(?: Date)?)\s*:?$/i).and(dates);
    const end=p.getByLabel(/^(?:End Date|To(?: Date)?)\s*:?$/i).and(dates);
    if(await start.count()!==1||await end.count()!==1||await start.and(end).count())return 'manual';
    if(await dates.evaluateAll(els=>els.some(el=>el.form||el.closest('form,a,button,[aria-disabled=true]')||
       el.readOnly||el.disabled||el.hasAttribute('onchange')||el.hasAttribute('oninput'))))return 'manual';
    for(const [key,field] of [['start',start],['end',end]]){
      if(await field.inputValue()!==spec[key]){
        if(seen[key]||!valid(p.url())||await gate(p)||await heading(spec.title)!==1)return 'manual';
        seen[key]=true;
        await field.fill(spec[key],{timeout:1300});
        return await field.inputValue()===spec[key]?'progress':'manual';
      }
      if(!await field.evaluate(el=>el.validity.valid))return 'manual';
    }
  }else{
    if(await selectors.count()!==1||await selectors.evaluate(el=>!!el.closest('form')||!!el.form||el.hasAttribute('onchange')))return 'manual';
    const selected=await selectors.evaluate(el=>el.tagName==='SELECT'?el.selectedOptions[0]?.textContent:el.textContent);
    if(kind==='activity'){
      if(seen.year&&!target(selected,'FY'))return 'manual';
      const state=await period(p,'FY');
      if(state==='changed'){seen.year=true;return 'progress'}
      if(state!=='ready')return 'manual';
    }else{
      const calendar=p.getByRole('combobox',{name:/^(?:Calendar Year|CY)\s*:?$/i}).and(selectors);
      if(!/^(?:Calendar Year|CY)\s*:?\s*2025$/i.test(selected?.trim())&&
        !(await calendar.count()===1&&selected?.trim()==='2025')){
        if(seen.year||await calendar.count()!==1||!await calendar.evaluate(el=>el.tagName==='SELECT'&&!el.multiple&&!el.disabled))return 'manual';
        const years=(await calendar.locator('option:not(:disabled)').allTextContents())
          .filter(t=>/^(?:(?:CY|Calendar Year)\s*:?\s*)?2025$/i.test(t.trim()));
        if(years.length!==1||!valid(p.url())||await gate(p))return 'manual';
        seen.year=true;
        await calendar.selectOption({label:years[0]},{timeout:1300});
        return 'progress';
      }
    }
  }
  if(!valid(p.url())||await heading(spec.title)!==1||await gate(p))return 'manual';
  for(const re of [/^(?:Download|Export|Save)(?: as| to)? CSV$/i,
      /^(?:Download|Export|Save)(?: as| to)? (?:Excel|XLSX)$/i,
      /^(?:Download|Export|Save)(?: Statement| Report)?(?: as| to)? PDF$/i]){
    const control=match(re);
    if(await control.count())return action('download',control);
  }
  return 'manual';
}
module.exports={shareworksStep};
