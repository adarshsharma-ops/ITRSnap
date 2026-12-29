// Loaded only on a user request, in the active tab's isolated world.
// One visible action per call. A paired download first identifies its
// validated destination in memory for correlation with the browser event.
(()=>{
 'use strict';
 const tax=new Set(['www.incometax.gov.in','eportal.incometax.gov.in','incometax.gov.in']);
 const insight=new Set(['ais.insight.gov.in','compliance.insight.gov.in']);
 function site(url){
   if(url.protocol!=='https:'||url.port||url.username||url.password)return '';
   return tax.has(url.hostname)?'tax':insight.has(url.hostname)?'insight':'';
 }
 const controls='a[href],button,[role=link],[role=menuitem],[role=button],[role=tab]';
 const headings='h1,h2,h3,h4,h5,h6,[role=heading]';
 const rows='tr,[role=row],article,mat-card,.card,.return-card,[role=listitem],li';
 const selectors='select,mat-select,[role=combobox],button[aria-haspopup=listbox]';
 const disabled='[disabled],:disabled,[aria-disabled=true]';
 const blocked='form,input,textarea,[contenteditable],[form],[formaction],[type=submit],[type=reset],'+disabled;
 const history=/^View Filed Returns$/i;
 const ais=/^(?:View )?(?:Annual Information Statement(?:\s*\(AIS\))?|AIS)$/i;
 const foreign=/^Foreign Assets Information(?:\s*\(FAI\))?(?: Report)?$/i;
 const reportPDF=/^(?:[↓⭳]\s*)?Download (?:Foreign Assets Information(?:\s*\(FAI\))?(?: Report)? |FAI(?: Report)? )?(?:as )?\(?PDF\)?$/i;
 const json=/^Download (?:(?:Uploaded|Filed) )?(?:(?:ITR|Income Tax Return) )?JSON$/i;
 const full=/^Download (?:Complete |Filed |Full )?(?:ITR(?: Form)?|Income Tax Return)(?: as)? \(?PDF\)?$/i;
 const itr=/^Download (?:Complete |Filed |Full )?(?:ITR|Income Tax Return)$/i;
 const revision=/\b(?:revis\w*|updated|itr[-_ ]?u|defective|invalid|withdrawn|superseded|unverified|pending verification|e[- ]?verify)\b|139\s*\(\s*(?:5|8a)\s*\)/i;
 const unrelated=/(?:\back\b|acknowledg|itr[-_ ]?v\b|intimation|pre[\s+_-]*fill|draft|rectif|xml|challan|receipt|payment|verify|verification|revis|withdraw|orders?|file[-_ ]?now)/i;
 const risky=/\b(?:feedback|submit|log ?in|sign ?in|log ?out|sign ?out|verify|pay|consent|authori[sz]e|delete|confirm|agree|email|transfer|share data|subscribe|buy|sell|trade|exercise)\b/i;
 const denied=/^(?:(?:error\s*)?(?:403|429)\s*[-:–]?\s*)?(?:(?:permission|access)\s+(?:is\s+)?denied\b|forbidden\b|request (?:rejected|blocked)\b|too many requests\b|you (?:do not|don['’]t) have permission to access\b)/i;
 const login=/^(?:log ?in|sign ?in)\b|\b(?:enter (?:the )?OTP|verify OTP|captcha|forgot password)\b/i;
 const consent=/\b(?:proceed|i agree|confirm|consent|i accept|i authori[sz]e)\b|^(?:ok|continue|accept|agree|verify|allow|yes|decline|acknowledge)$/i;
 const signed=/^(?:log ?out|dashboard|sign out)$|^last login\b/i;
 const cy=/\b(?:calendar\s*year|c\.?\s*y\.?)(?=\b|\d)/i;
 const notCY=/\b(?:financial\s*year|assessment\s*year|[fa]\.?\s*y\.?)(?=\b|\d)|\b20\d\d\s*[-–—/]\s*(?:20)?\d\d\b/i;
 const option=/^(?:(?:calendar\s*year(?:\s*\(c\.?\s*y\.?\))?|c\.?\s*y\.?)\s*[:.-]?\s*)?(20\d\d)$/i;
 const clean=s=>(s||'').trim().replace(/\s+/g,' ');
 function visible(el){
   if(!el?.isConnected||el.closest('[hidden],[inert],[aria-hidden=true]'))return false;
   if(!el.getClientRects().length||!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false;
   const r=el.getBoundingClientRect();
   return r.width>0&&r.height>0;
 }
 const all=(selector,scope=document)=>Array.from(scope.querySelectorAll(selector)).filter(visible);
 const label=el=>clean(el.innerText);
 const matches=(re,scope=document,selector=controls)=>all(selector,scope).filter(el=>re.test(label(el)));
 function gate(){
   const input='input[type=password],input[autocomplete=username],input[autocomplete=current-password],input[autocomplete=one-time-code],[id*="captcha" i]';
   let signin=all(input).length>0,prompt=all('dialog,[role=dialog],[role=alertdialog],[aria-modal=true]').length>0;
   let session=false;
   // Test visible cues only. Never inspect input values or collect page text.
   const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
   for(let n=walker.nextNode();n;n=walker.nextNode()){
     const el=n.parentElement;
     if(!el||el.closest('script,style,noscript,textarea,option,[contenteditable]'))continue;
     const s=clean(n.nodeValue);
     if(!s||!(denied.test(s)||login.test(s)||consent.test(s)||signed.test(s))||!visible(el))continue;
     if(denied.test(s))return 'denied';
     if(login.test(s))signin=true;
     if(consent.test(s))prompt=true;
     if(signed.test(s))session=true;
   }
   // Include split headings and accessible button names in the same gates.
   for(const el of all(headings+','+controls+',[role=alert],p')){
     for(const s of [label(el),clean(el.getAttribute('aria-label'))]){
       if(denied.test(s))return 'denied';
       if(login.test(s))signin=true;
       if(consent.test(s))prompt=true;
       if(signed.test(s))session=true;
     }
   }
   if(signin)return 'signin';
   if(prompt)return 'consent';
   if(all('[aria-busy=true],[role=progressbar]').length)return 'waiting';
   return session?'signed':'';
 }
 function unavailable(el){
   return !visible(el)||!!el.closest(blocked)||!!el.form||getComputedStyle(el).pointerEvents==='none';
 }
 function position(el,key,state){
   if(unavailable(el))return 'review';
   const r=el.getBoundingClientRect();
   const x=r.left+r.width/2,y=r.top+r.height/2;
   if(y>=innerHeight||y<0){
     // A scroll is the only action on this tick. Re-resolve the page,
     // year and target from scratch on the next call before clicking.
     if(state.scrolled===key||x<0||x>=innerWidth)return 'review';
     state.scrolled=key;
     el.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'});
     return 'progress';
   }
   return el.contains(document.elementFromPoint(x,y))?'':'review';
 }
 // Reject mismatched years even when an otherwise valid action says "Download".
 function conflictingYear(s,year){
   for(const [,kind,start,end] of s.matchAll(/(?:\b(assessment[\s+_-]*year|financial[\s+_-]*year|[af]\.?\s*y\.?))[\s+=:_-]*(20\d\d)(?:[\s+_–—/-]*(?:20)?(\d\d))?/gi)){
     const expected=/^f/i.test(kind)?year-1:year;
     if(+start!==expected||end&&+end!==(expected+1)%100)return true;
   }
   // A bare export year can refer to the FY or the AY. An unrelated
   // year in an export name is a conflict, never a way to choose a row.
   for(const [,start] of s.matchAll(/\b(?:filed|itrs?|returns?|year|report)[\s+=:_-]*(20\d\d)(?!\d)/gi)){
     if(+start!==year&&+start!==year-1)return true;
   }
   return false;
 }
 function act(els,key,state,format=''){
   if(state[key])return 'waiting';
   if(els.length!==1)return 'review';
   const el=els[0],anchor=el.closest('a[href]');
   if(el.querySelector(controls)||anchor?.hasAttribute('ping'))return 'review';
   const name=el.getAttribute('download')||'';
   const hint=[el.title,el.getAttribute('aria-label'),name].join(' ');
   let path='',route='';
   if(anchor){
     const destination=new URL(anchor.href);
     const target=site(destination);
     if(!target||target!==site(location)&&!(key==='ais'&&target==='insight'))return 'review';
     path=decodeURIComponent(destination.pathname);
     route=path+decodeURIComponent(destination.search+destination.hash);
   }
   const meta=(hint+' '+route).replaceAll('_',' ');
   if(risky.test(meta+' '+el.textContent)||consent.test(clean(hint)))return 'review';
   if(format){
     const suffix=format==='json'?/\.json$/i:/\.pdf$/i;
     if([path,name].some(s=>/\.\w+$/i.test(s)&&!suffix.test(s)))return 'review';
     if(state.kind==='filed'){
       if(unrelated.test(meta)||revision.test(meta)||conflictingYear(meta,state.year))return 'review';
       if(format==='json'?/pdf/i.test(meta):/json/i.test(meta)||(!full.test(label(el))&&!suffix.test(path)))return 'review';
     }else if(notCY.test(meta)||/\b(?:ais|tis|26as|prefill|json|csv|zip|xlsx?|exe|html?)\b/i.test(meta)||
              (meta.match(/20\d\d/g)||[]).some(y=>+y!==state.year))return 'review';
   }else if(el.hasAttribute('download')||/\.(?:json|pdf|zip|csv)$/i.test(path))return 'review';
   const pause=position(el,key,state);
   if(pause)return pause;
   if(format&&state.route){
     const link=anchor?.href||'';
     if(state.route.prepare){
       state.route={link,format};
       return 'prepared';
     }
     if(link!==state.route.link||format!==state.route.format)return 'review';
   }
   state[key]=true;
   if((key==='menu'||key==='returns')&&el.hasAttribute('onmouseenter'))
     el.dispatchEvent(new MouseEvent('mouseenter',{view:window}));
   else el.click();
   return format?'requested':key==='ais'?'handoff':'progress';
 }
 function navigate(steps,state){
   for(const [key,re] of steps){
     const els=matches(re);
     if(els.length)return act(els,key,state);
   }
   return 'waiting';
 }
 function filed(year,state){
   const wanted=new RegExp('\\b(?:assessment\\s*year|a\\.?\\s*y\\.?)\\s*[:.-]?\\s*'+year+
     '\\s*[-–—/]\\s*(?:20)?'+String(year+1).slice(-2)+'(?!\\d)','i');
   const cards=matches(wanted,document,rows);
   if(cards.length!==1)return 'review';
   const row=cards[0],text=label(row);
   const periods=text.match(/\b20\d\d\s*[-–—/]\s*(?:20)?\d\d\b/g)||[];
   if(periods.length!==1||revision.test(text))return 'review';
   // Do not rely on an AY that appears only in transparent or hidden content.
   if([...row.querySelectorAll('*')].some(n=>!visible(n)&&/\b20\d\d\b/.test(n.textContent)))return 'review';
   const uploads=matches(json,row);
   if(uploads.length>1)return 'review';
   if(uploads.length&&!uploads[0].closest(disabled))return act(uploads,'download',state,'json');
   return act(all(controls,row).filter(n=>full.test(label(n))||itr.test(label(n))),'download',state,'pdf');
 }
 function onTaxPage(kind,year,state){
   const menu=[['returns',/^Income Tax Returns?$/i],['menu',/^e[- ]?File$/i]];
   const titles=matches(history,document,headings);
   if(titles.length>1)return 'review';
   if(kind==='exchange'){
     if(state.ais)return 'waiting';
     const back=titles.length?[['back',/^Dashboard$/i]]:[];
     return navigate([['ais',ais],...back,...menu],state);
   }
   if(!titles.length)return navigate([['entry',history],...menu],state);
   return filed(year,state);
 }
 function calendarLabel(el){
   const refs=(el.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>id&&document.getElementById(id));
   const labels=Array.from(el.labels||[],n=>{
     const clone=n.cloneNode(true);
     clone.querySelectorAll(selectors).forEach(child=>child.remove());
     return clone.textContent;
   });
   return clean([el.getAttribute('aria-label'),el.title,el.getAttribute('placeholder'),...refs.filter(visible).map(label),
     ...labels,el.closest('mat-form-field')?.querySelector('mat-label')?.innerText].join(' '));
 }
 function calendar(el,year,state){
   const native=el.tagName==='SELECT';
   const hint=calendarLabel(el),current=native?clean(el.selectedOptions[0]?.label):label(el);
   const labels=native?Array.from(el.options,o=>clean(o.label)):[];
   const exact=s=>option.exec(s)?.[1]===String(year);
   if(notCY.test([hint,current,...labels].join(' '))||!cy.test(hint+' '+current)&&!labels.some(s=>cy.test(s)&&exact(s)))return 'review';
   if(unavailable(el)||el.matches('select[multiple],[onclick],[onchange],[oninput]')||el.closest('a'))return 'review';
   if(native){
     const hits=Array.from(el.options).filter(o=>exact(clean(o.label)));
     if(!hits.length&&!state.changed&&!state.settled&&cy.test(hint)&&labels.length>=2&&labels.every(s=>option.test(s))){
       if(state.absent)return 'unlisted';
       state.absent=true;
       return 'waiting';
     }
     state.absent=false;
     if(hits.length!==1||hits[0].closest(disabled+', [hidden]'))return 'review';
     if(!exact(current)){
       if(state.changed||state.settled)return 'review';
       const pause=position(el,'calendar',state);
       if(pause)return pause;
       state.changed=true;
       el.selectedIndex=hits[0].index;
       el.dispatchEvent(new Event('change',{bubbles:true}));
       return 'progress';
     }
   }else if(!exact(current)){
     if(state.changed||state.settled)return 'review';
     if(el.getAttribute('aria-expanded')!=='true'){
       if(state.opened)return 'waiting';
       const pause=position(el,'calendar',state);
       if(pause)return pause;
       state.opened=true;
       el.click();
       return 'progress';
     }
     const lists=all('[role=listbox]');
     const refs=(el.getAttribute('aria-controls')||el.getAttribute('aria-owns')||'').split(/\s+/);
     if(lists.length!==1||!lists[0].id||!refs.includes(lists[0].id))return 'review';
     const options=all('[role=option]',lists[0]);
     const hits=options.filter(o=>exact(label(o)));
     if(hits.length!==1||options.some(o=>notCY.test(label(o)))||
        hits[0].closest('a,button,[onclick]'))return 'review';
     const pause=position(hits[0],'option',state);
     if(pause)return pause;
     state.changed=true;
     hits[0].click();
     return 'progress';
   }
   // Allow a separate rendering tick before clicking. Recheck the selected
   // calendar year, active report, prompts and export metadata on every call.
   if(!state.settled){state.settled=true;return 'progress'}
   return 'ready';
 }
 function onInsightPage(year,state,session){
   const active='[role=tab][aria-selected=true],a[aria-current=page]';
   const titles=matches(foreign,document,headings),tabs=matches(foreign,document,active);
   if(titles.length>1||tabs.length>1)return 'review';
   if(!titles.length&&!tabs.length){
     if(!session&&!state.reports&&!matches(/^Compliance Portal$/i,document,headings).length)return 'waiting';
     return navigate([['report',foreign],['reports',/^Reports$/i]],state);
   }
   const downloads=matches(reportPDF),years=all(selectors);
   if(downloads.length!==1||years.length!==1||matches(/^(?:download|export)\b/i).length!==1)return 'review';
   if(matches(/^(?:AIS|TIS|Annual Information Statement|Taxpayer Information Summary|Form 26AS)\b/i,document,headings).length)return 'review';
   const panel=downloads[0].closest('article,section,[role=tabpanel],mat-card,.card,main,[role=main]')||document.body;
   const refs=(panel.getAttribute('aria-labelledby')||'').split(/\s+/);
   if(!panel.contains(years[0])||![...titles,...tabs].some(el=>panel.contains(el)||el.id&&refs.includes(el.id)))return 'review';
   if(all(headings,panel).some(h=>!foreign.test(label(h))&&!/^(?:Reports|Compliance Portal)$/i.test(label(h))))return 'review';
   const result=calendar(years[0],year,state);
   return result==='ready'?act(downloads,'download',state,'pdf'):result;
 }
 // Sign-in readiness is a read-only check. Return only a small status to
 // the extension. The public homepage can advertise the very same links.
 globalThis.itrSnapDashboard=function(){
   try{
     if(window!==window.top||location.protocol!=='https:'||location.port||!tax.has(location.hostname))return 'review';
     if(!document.body||document.visibilityState!=='visible')return 'waiting';
     const status=gate();
     if(status!=='signed')return status||'waiting';
     if(location.hostname!=='eportal.incometax.gov.in')return 'waiting';
     // An OTP overlay may retain the authenticated navigation underneath.
     if(all('input[id*="otp" i],input[name*="otp" i],input[autocomplete~="one-time-code" i]').length||
        matches(/\b(?:OTP verification|verify (?:your )?OTP|one[- ]time password)\b/i,document,headings+',p,[role=alert]').length)return 'signin';
     // A lone Dashboard label or a link without a session cue is insufficient.
     const titles=matches(history,document,headings);
     if(titles.length)return titles.length===1?'signed':'waiting';
     for(const pattern of [history,/^Income Tax Returns?$/i,/^e[- ]?File$/i,ais]){
       const links=matches(pattern);
       if(links.length)return links.length===1&&!unavailable(links[0])?'signed':'waiting';
     }
     return 'waiting';
   }catch{return 'review'}
 };
 globalThis.itrSnapStep=function(kind,year,state){
   try{
     const origin=site(new URL(location.href));
     if(window!==window.top||!origin||!state||typeof state!=='object'||Array.isArray(state)||
        !Number.isInteger(year)||year<2022||!['filed','exchange'].includes(kind)||
        (kind==='filed'?(origin!=='tax'||year>2026):year>2025))return 'review';
     if(state.kind&&(state.year!==year||state.kind!==kind))return 'review';
     state.kind=kind;state.year=year;
     if(state.denied)return 'denied';
     if(!document.body||document.visibilityState!=='visible'||state.download)return 'waiting';
     const status=gate();
     if(status==='denied')state.denied=true;
     if(status&&status!=='signed')return status;
     if(origin==='tax')return status?onTaxPage(kind,year,state):'waiting';
     return onInsightPage(year,state,status==='signed');
   }catch{return 'review'}
 };
})();
