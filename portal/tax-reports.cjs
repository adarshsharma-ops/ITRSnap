'use strict';
// An allowlist of read-only routes. Never type into the site, accept a
// declaration, submit a form, or touch the filing or verification controls.
// https://www.incometax.gov.in/iec/foportal/ais-faq (questions 7 and 9)
// https://traces61contents.tdscpc.gov.in/en/faq-taxpayer-26AS-general.html
// https://www.incometax.gov.in/iec/foportal/help/offline-utility
const {target,validYear}=require('./period.cjs');
const routes={
  ais:{
    basis:'FY',
    entry:/^(?:Annual Information Statement(?:\s*\(AIS\))?|View AIS|AIS)$/i,
    marker:/^(?:Annual Information Statement(?:\s*\(AIS\))?|AIS)$/i,
    formats:[
      /^(?:Download )?(?:AIS|Annual Information Statement(?: \(AIS\))?)\s*(?:[-–:] |as )?\(?PDF\)?$/i,
      /^(?:Download )?(?:AIS|Annual Information Statement(?: \(AIS\))?)\s*(?:[-–:] |as )?\(?CSV\)?$/i,
      /^Download (?:AIS|Annual Information Statement(?: \(AIS\))?)$/i
    ]
  },
  '26as':{
    basis:'AY',
    entry:/^View Form 26AS(?:\s*\((?:Tax Credit|Annual Tax Statement)\))?$/i,
    marker:/^(?:View )?(?:Form 26AS(?:\s*\((?:Tax Credit|Annual Tax Statement)\))?|Annual Tax Statement(?:\s*\(Form 26AS\))?)$/i,
    formats:[
      /^(?:Download Form 26AS(?: as)? \(?(?:Text|TXT)\)?|(?:Export|Download) as (?:Text|TXT))$/i,
      /^(?:Download Form 26AS(?: as)? \(?PDF\)?|(?:Export|Download) as PDF)$/i,
      /^Download (?:Form 26AS|Annual Tax Statement)$/i
    ]
  },
  prefill:{
    basis:'AY',
    entry:/^Download Pre[- ]?Filled Data$/i,
    marker:/^(?:Download )?Pre[- ]?Filled Data(?: \(JSON\))?$/i,
    formats:[/^Download Pre[- ]?Filled (?:JSON|Data(?: as JSON| \(JSON\)))$/i,/^Download JSON$/i]
  }
};
const controls='a[href],button,[role=link],[role=menuitem],[role=button],[role=tab]';
const loggedIn=/^(?:log ?out|dashboard|sign out)$|^last login\b/i;
const official=(host,root)=>host===root||host.endsWith('.'+root);
async function taxStep(p,kind,helpers,progress){
  const {trusted,clickVisible,gate,period,fy=2025}=helpers;
  if(!validYear(fy)||!Object.hasOwn(routes,kind)||!trusted(p.url()))return 'manual';
  const route=routes[kind], host=new URL(p.url()).hostname;
  const main=official(host,'incometax.gov.in');
  const insight=kind==='ais'&&official(host,'insight.gov.in');
  const traces=kind==='26as'&&official(host,'tdscpc.gov.in');
  if(!main&&!insight&&!traces)return 'manual';
  const seen=progress.taxSteps??={};
  if(seen.download)return 'waiting';
  const pause=await gate(p);
  if(pause)return pause==='signin'?'signin':'consent';
  const visible=re=>p.getByText(re).filter({visible:true}).count();
  const matches=re=>p.locator(controls).filter({hasText:re,visible:true});
  // Only one action per poll. Mark attempts before clicking so an uncertain
  // navigation or a delayed popup never causes a second request.
  async function act(name,control,hover=false){
    if(seen[name])return 'waiting';
    if(await control.count()!==1)return 'manual';
    const dest=await control.evaluate(el=>el.closest('a[href]')?.href||'');
    if(dest){
      if(!trusted(dest))return 'manual';
      const link=new URL(dest);
      if(!official(link.hostname,'incometax.gov.in')&&
         !(kind==='ais'&&official(link.hostname,'insight.gov.in'))&&
         !(kind==='26as'&&official(link.hostname,'tdscpc.gov.in')))return 'manual';
      if(name==='download'){
        const ext=link.pathname.match(/\.(pdf|json|txt|zip|csv|xlsx?|exe|html?)$/i)?.[1].toLowerCase();
        if(ext&&!({ais:['pdf','csv','txt'],'26as':['pdf','txt','zip'],prefill:['json']})[kind].includes(ext))return 'manual';
      }
    }
    if(!trusted(p.url())||new URL(p.url()).hostname!==host)return 'waiting';
    seen[name]=true;
    if(!await clickVisible(p,control,hover))return 'manual';
    return name==='download'?'requested':'progress';
  }
  const heading=await p.getByRole('heading',{name:route.marker}).filter({visible:true}).count();
  const marker=heading||await visible(route.marker);
  // A menu link by itself is not a report page. Restrict year selection
  // to the report heading or a statement alongside a specific export action.
  let download;
  if(marker){
    for(const regex of route.formats){
      const controls=matches(regex);
      if(await controls.count()){download=controls;break}
    }
  }
  const signedIn=await visible(loggedIn);
  if(!heading&&!signedIn&&!(seen.entry&&(insight||traces)))return 'waiting';
  if(heading||marker&&(download||insight||traces)){
    if(heading>1)return 'manual';
    if(seen.yearChanged){
      const labels=await p.locator('select:visible option:checked,mat-select:visible,[role=combobox]:visible,button[aria-haspopup=listbox]:visible').allTextContents();
      if(!labels.some(x=>target(x,route.basis,fy)))return 'waiting';
    }
    const state=await period(p,route.basis);
    if(state==='changed'){
      seen.yearChanged=true;
      return 'progress';
    }
    if(state==='manual')return 'manual';
    if(state==='ready'){
      if(download)return act('download',download);
      if(insight){
        // The AIS page can show a file-format menu before the PDF/CSV links.
        const chooser=matches(/^Download$/i);
        if(await chooser.count()&& !await visible(/^(?:TIS|Taxpayer Information Summary|AIS Consolidated Feedback)$/i))
          return act('chooser',chooser);
      }
      if(traces){
        const view=matches(/^View\s*\/\s*Download$/i);
        if(await view.count()){
          // TRACES also offers a View As menu alongside View/Download.
          const format=p.getByRole('combobox',{name:/^(?:View As|Download Format|File Format)\s*:?$/i}).filter({visible:true});
          if(await format.count()!==1||await view.count()!==1)return 'manual';
          if(await format.evaluate(el=>el.tagName!=='SELECT'||!!el.closest('form,[disabled],[aria-disabled=true]')||el.multiple||el.hasAttribute('onchange')))return 'manual';
          const selected=await format.locator('option:checked').allTextContents();
          if(selected.length===1&&/^(?:text|txt|pdf)$/i.test(selected[0].trim()))return act('download',view);
          const formats=(await format.locator('option').allTextContents()).filter(x=>/^(?:text|txt)$/i.test(x.trim()));
          if(seen.format)return 'waiting';
          if(formats.length!==1||await gate(p)||!trusted(p.url()))return 'manual';
          seen.format=true;
          await format.selectOption({label:formats[0]},{timeout:1200});
          return 'progress';
        }
      }
      if(heading)return 'waiting';
    }
  }
  if(insight||traces){
    const tile=matches(route.entry);
    if(await tile.count())return act('tile',tile);
    return 'waiting';
  }
  if(!signedIn||heading||seen.entry)return 'waiting';
  const link=matches(route.entry);
  if(await link.count())return act('entry',link);
  const returns=matches(/^Income Tax Returns?$/i);
  if(await returns.count())return act('returns',returns,true);
  const menu=matches(/^e[- ]?File$/i);
  if(await menu.count())return act('menu',menu,true);
  return 'waiting';
}
module.exports={taxStep};
