'use strict';
// Public report labels and intended routes:
// https://groww.in/blog/post-trade-analysis-on-groww
// https://groww.in/help/stocks%2C-f%26o%2C-ipo-%26-mtf/sx-reports/what-is-a-capital-gain-or-tax-p-l-report--20
// One user-selected report, one visible action per step. No trading API.
const {target}=require('./period.cjs');
const names={
  stocks:'Stocks?\\s*[-–]?\\s*Capital\\s+Gains?(?:\\s+Report)?',
  funds:'Mutual\\s+Funds?\\s*[-–]?\\s*Capital\\s+Gains?(?:\\s+Report)?',
  fno:'F\\s*&\\s*O\\s+Tax\\s+Report',
  dividend:'Dividends?\\s+Report'
};
const exact=s=>new RegExp('^(?:'+s+')$','i');
const allReports=exact(Object.values(names).join('|')+'|(?:Stocks?|F\\s*&\\s*O)\\s+P&L|Holdings(?: Statement)?|GST Invoice|ELSS Statement');
const reports=/^Reports(?:\s*(?:&|and)\s*Statements)?$/i;
const signed=/^(?:log\s*out|sign\s*out|my account|dashboard|my profile)$/i;
const formats='(?:XLSX|CSV|Excel|PDF)';
const generic=exact('(?:Download|Export)(?: Report)?(?: (?:as )?'+formats+')?');
const hostOK=url=>['groww.in','www.groww.in'].includes(new URL(url).hostname);
const visible=(p,matcher)=>p.getByText(matcher).filter({visible:true});
function controls(p,matcher){
  // Match the entire accessible name, including icon-only Download buttons.
  return ['button','link','menuitem','tab'].map(role=>p.getByRole(role,{name:matcher}))
    .reduce((a,b)=>a.or(b)).filter({visible:true});
}

async function growwStep(p,kind,helpers,progress){
  const {trusted,gate,period,clickVisible}=helpers;
  if(!Object.hasOwn(names,kind)||!trusted(p.url())||!hostOK(p.url()))return 'manual';
  const seen=progress.growwSteps??={kind};
  if(seen.kind!==kind)return 'manual';
  if(seen.download)return 'waiting';
  const pause=await gate(p);
  if(pause)return pause==='signin'?'signin':'consent';
  if(await visible(p,/^(?:continue to cleartax|allow access|authorize|share data|share with cleartax)$/i).count())return 'consent';
  if(await p.locator('[aria-busy=true]:visible,[role=progressbar]:visible').count())return 'waiting';
  const report=exact(names[kind]);
  const specific=exact('(?:Download|Export) '+names[kind]+'(?: (?:as )?'+formats+')?');
  const headings=p.getByRole('heading',{name:report}).filter({visible:true});
  const count=await headings.count();
  const reportList=await p.getByRole('heading',{name:reports}).filter({visible:true}).count();
  const signedIn=reportList||await visible(p,signed).count()||await controls(p,/^(?:log\s*out|sign\s*out)$/i).count();
  if(count>1)return 'manual';
  async function act(step,loc){
    if(seen[step])return 'waiting';
    if(await loc.count()!==1)return 'manual';
    // An accessible name may override the visible text. Both must describe
    // the approved action, except for an icon without a text label.
    const matches={profile:/^(?:my )?profile$/i,menu:reports,entry:report,
      view:/^(?:View|View Report)$/i,download:exact(specific.source+'|'+generic.source)};
    const approved=matches[step];
    if(!await loc.evaluate((el,source)=>{
      const exact=new RegExp(source,'i');
      const normalise=text=>String(text||'').trim().replace(/\s+/g,' ');
      const text=normalise(el.innerText), title=normalise(el.getAttribute('title'));
      return (!/[a-z0-9]/i.test(text)||exact.test(text))&&(!title||exact.test(title));
    },approved.source))return 'manual';
    const destination=await loc.evaluate(el=>el.closest('a[href]')?.href||'');
    if(destination){
      if(!trusted(destination)||!hostOK(destination))return 'manual';
      const path=new URL(destination).pathname;
      if(/(?:^|\/)(?:trade|orders?|buy|sell|file-tax|email|share|cleartax)(?:\/|$)/i.test(path))return 'manual';
      if(step==='download'&&/\.[a-z0-9]{1,5}$/i.test(path)&&!/\.(?:xlsx|csv|pdf|zip)$/i.test(path))return 'manual';
    }
    if(!trusted(p.url())||!hostOK(p.url()))return 'waiting';
    seen[step]=true;
    if(!await clickVisible(p,loc))return 'manual';
    return step==='download'?'requested':'progress';
  }
  if(!count){
    if(!signedIn)return 'waiting';
    if(seen.entry)return 'waiting';
    const entry=controls(p,report);
    if(await entry.count())return act('entry',entry);
    if(reportList||await p.getByRole('heading',{name:allReports}).filter({visible:true}).count())return 'manual';
    if(seen.menu)return 'waiting';
    const menu=controls(p,reports);
    if(await menu.count())return act('menu',menu);
    const profile=controls(p,/^(?:my )?profile$/i);
    if(await profile.count())return act('profile',profile);
    return 'waiting';
  }
  // Never apply a generic year, View or Download to another visible report.
  if(await p.getByRole('heading',{name:allReports}).filter({visible:true}).count()!==1)return 'manual';
  if(await p.locator('form:visible select:visible,form:visible [role=combobox]:visible').count())return 'manual';
  if(seen.year){
    const labels=await p.locator('select:visible option:checked,[role=combobox]:visible,mat-select:visible,button[aria-haspopup=listbox]:visible').allTextContents();
    if(!labels.some(label=>target(label,'FY')))return 'waiting';
  }
  const current=await period(p,'FY');
  if(current==='changed'){seen.year=true;return 'progress'}
  if(current!=='ready')return 'manual';
  const labelled=controls(p,specific);
  if(await labelled.count())return act('download',labelled);
  // Restrict generic controls to the report's own panel if one is present.
  const panels=p.locator('section,article,main,[role=main],[role=dialog],[role=region]').filter({has:headings,visible:true});
  const scope=await panels.count()?panels.last():p;
  const downloads=controls(scope,generic);
  if(await downloads.count()){
    if(await controls(p,generic).count()!==1)return 'manual';
    return act('download',downloads);
  }
  const view=controls(scope,/^(?:View|View Report)$/i);
  if(await view.count())return act('view',view);
  if(await controls(p,/^(?:send email|file tax|share|email report)$/i).count())return 'manual';
  return 'waiting';
}
module.exports={growwStep};
