// No answers are inferred from a login, a profile or the presence of a schedule.
// Read only the coarse facts the local document readers already captured.
const fastFAQ='https://www.incometax.gov.in/iec/foportal/newdownloads/form1/of%20fast-ds-faq';
const fastExamples='https://www.incometaxindia.gov.in/documents/d/guest/supplementary-faqs-fast-ds-pdf';
const fastManual='https://www.incometax.gov.in/iec/foportal/newdownloads/form%201%20of%20fads-um';
const fastResidencyNames={ROR:'Resident and ordinarily resident',RNOR:'Resident but not ordinarily resident',NR:'Non-resident',resident:'Resident'};
const fastScreened=f=>f.grounds==='yes'&&f.resident==='yes'&&f.excluded==='no';
function fastReturnFacts(){
 const records=intake.evidence.filter(x=>!x.request?.startsWith('exchange-')&&!x.history?.broker&&!x.history?.exchange&&(x.task==='fast'||x.info?.kind==='filed'));
 for(const f of d.inbox.files){
   const clue=intake.returnClues.get(f.hash);
   if(clue?.info?.kind==='filed'&&!records.some(x=>x.hash===f.hash))records.push(clue);
 }
 return records;
}
function fastSources(){
 const records=fastReturnFacts();
 const usable=records.filter(x=>x.info?.kind==='filed'&&x.info.period==='match');
 const inSession=intake.portal.provider==='tax'&&!intake.portal.denied;
 const where=intake.portal.denied?'The portal blocked the connection.':
   inSession&&intake.portal.stage==='login'?'Waiting for the portal dashboard.':
   inSession&&['choose','fetch'].includes(intake.portal.stage)?'The app recognised the portal dashboard.':
   intake.taxBrowser?'Regular browser sign-in is separate from ITRSnap.':'';
 const filingcount=d.inbox.files.filter(f=>['ais','26as','prefill'].includes(f.type)).length;
 return `<section class="card fastSources" id="fastEvidence">
   <div class="spread"><h2>What ITRSnap found</h2>${usable.length?`<span class="tag">${usable.length} year match${usable.length===1?'':'es'}</span>`:''}</div>
   ${where?`<p>${where}</p>`:''}
   ${!usable.length?`<p><b>No matching filed return checked here yet.</b> ${filingcount?'AIS, Form 26AS or prefill can help with a regular ITR. For this check, use the complete return you filed.':'Signing in alone doesn’t import a return. Select the year and request the full ITR or add a copy.'}</p>`:''}
   ${records.map(x=>{
     const match=x.info?.kind==='filed'&&x.info.period==='match';
     const found=match?[x.info.fa?'FA (foreign assets)':'',x.info.fsi?'FSI (foreign income)':''].filter(Boolean):[];
     const status=Object.hasOwn(fastResidencyNames,x.residence)?fastResidencyNames[x.residence]:'';
     const reason=x.locked?'Unlock this file in Documents.':x.info?.period==='conflict'?'The year conflicts with your selection. Check the original.':x.info?.kind!=='filed'?'Couldn’t identify a complete return. Check the file in Documents.':'Couldn’t verify the year. Check the original.';
     return `<div class="lined"><strong>${match?'':'Requested '}${yearLabel(x.fy)}</strong>
      ${match?`<p>${status?'Tax status shown · '+status:'Tax status unclear. Check the residential status in your ITR.'}</p>
      <p>${found.length?'Headings found · '+found.join(' and '):'No FA or FSI headings recognised. Check the original before drawing conclusions.'}</p>`:`<p>${reason}</p>`}</div>`;
   }).join('')}
   ${usable.length?'<p class="small muted">Check the latest return for each year. A heading alone cannot tell us what you entered or whether it was complete.</p>':''}
   ${d.sample?'<p>This is a fictional example. Start a personal return to check your own files.</p>':button(usable.length?'Review files in Documents':'Get or add a filed return','plan:history','link')}
   <details class="mt"><summary>Why do I need to answer after signing in?</summary>
    <p>Sign-in lets the connected app request a return. The return shows what you reported. Your overseas statements show what you actually held or earned. ITRSnap compares readable entries. Annual totals, missing records and legal conditions can still need your confirmation.</p>
    <p>On the government site, Form 1 fills in basic details like your name, address and PAN. You still identify the assets and income yourself.</p>
    ${external(fastManual,'Official Form 1 guide')}
   </details>
 </section>`;
}
function fastAsk(key,label,yes,no,explanation,details){
 const options={'':'I’m not sure yet',yes,no};
 const chosen=d.fast[key];
 const number={grounds:1,resident:2,excluded:3}[key];
 return `<div class="fastAsk" id="fastAsk-${key}">
   <div class="caps">Check ${number} of 3</div>
   <label for="fast-${key}">${esc(label)}</label>
   <div id="fastHint-${key}">${explanation}</div>
   <select id="fast-${key}" data-path="fast.${key}" aria-describedby="fastHint-${key}">
   ${Object.entries(options).map(([value,text])=>`<option value="${value}" ${value===chosen?'selected':''}>${esc(text)}</option>`).join('')}</select>
   <details class="mt"><summary>What does this mean?</summary>${details}</details>
 </div>`;
}
function fastQuestions(){
 const f=d.fast,hasStock=d.guide.awards||d.inbox.files.some(f=>f.type==='rsu')||d.assets.some(a=>a.kind==='rsu'||a.kind==='esop');
 const stock=`<p><b>${hasStock?'For your stock awards':'Example · employee shares'}</b> Your employer may have counted vested shares as salary. Check whether the shares were listed in Schedule FA (foreign assets) when required. Check any dividends and taxable gains separately.</p>`;
 const grounds=fastAsk('grounds','Did you leave out a foreign asset or income?',
   'Yes, one of these situations applies','No, I found no missing items',
   `<p>Check for items you had to report, such as overseas shares or taxable bank interest, missing from a return filed before 16 August 2026. Also check for a required return you never filed.</p>
    <p>If the tax department is reviewing an item it may have missed, see the explanation below before answering.</p>`,
   `<p>Owning foreign shares or an overseas account by itself does not mean you need this scheme. Check the actual entries, including any revised return.</p><p>A separate rule covers a foreign asset or income that escaped assessment under section 147. A notice alone doesn’t settle this. If it might apply, check the notice with a tax adviser.</p>
   ${hasStock?'':stock}<p>For example, if you reported every required holding and all taxable foreign income and no other situation applies, choose “No”. If you haven’t compared the records yet, leave this undecided.</p>
   ${external(fastFAQ,'Official FAQ · question 3')}`);
 let html=`<div class="spread"><h2>Do I need to look into FAST-DS?</h2></div>
 <p class="subhead">Review the comparison and originals first. A possible gap alone does not mean a disclosure is due. These questions are only for an estimate. You can leave them undecided.</p>
 ${hasStock?`<div class="box">${stock}</div>`:''}${grounds}`;
 if(f.grounds!=='yes')return html+(f.grounds==='no'?`<div class="box"><strong>You can stop this estimate here.</strong><p>Based on your answer, there’s no missing item to price. Continue with your regular return if needed.</p>${button('Go to my ITR','go:guide','link')}</div>`:'');
 const years=fastReturnFacts().filter(r=>r.info?.kind==='filed'&&r.info.period==='match'&&Object.hasOwn(fastResidencyNames,r.residence));
 const evidence=years.length?`<div class="box">${years.map(x=>`<p><b>FY ${yearSpan(x.fy)}</b> · ${fastResidencyNames[x.residence]}</p>`).join('')}<p>${years.some(x=>['RNOR','NR'].includes(x.residence))?'If you moved to India later, check when you first had to report the asset. This status alone does not rule you out.':'Confirm which of these years apply to the missing items.'}</p></div>`:
   d.profile==='resident'?'<p>Your profile covers FY 2025–26. It cannot confirm earlier years.</p>':'';
 html+=fastAsk('resident','Were you an Indian tax resident in the relevant years?',
  'Yes, I checked the years for each item','No, the residence conditions don’t fit',
  `<p>For income, check the year you earned it. For an asset, check when you acquired it and when you first had to report it in India. Your tax status may have changed since then.</p>${evidence}`,
  `<p>Look for “Residential Status” in each Indian return. Tax residence is different from citizenship. Living abroad today does not automatically rule you out.</p>
  <p>For example, you may have acquired shares while living abroad and later had to report them in India. If you moved countries or were resident but not ordinarily resident (RNOR), leave this undecided until you’ve checked the reporting years.</p>
  ${external(fastExamples+'#page=3','Official examples 62 and 63')}`);
 if(f.resident!=='yes')return html+(f.resident==='no'?'<div class="box warn">Pause the estimate. Confirm the relevant years and reporting duties with a tax adviser.</div>':'');
 html+=fastAsk('excluded','Does either of these legal restrictions apply?',
   'Yes, a restriction may apply','No, neither applies',
   `<p>Check any orders or notices for the years and assets involved. These situations can prevent use of the scheme.</p>
    <ul><li>A completed Black Money Act assessment for the year, or completed penalty proceedings for the item.</li>
    <li>Assets or income linked to proceeds of crime where money-laundering proceedings have started or are pending.</li></ul>
    <p>A routine tax notice alone is not a reason to choose “Yes”.</p>`,
   `<p>ITRSnap doesn’t retrieve your entire case history. Receiving a notice is different from a completed assessment. An appeal does not undo a completed assessment for this purpose. If you received an order and are unsure, have it reviewed before estimating.</p>
   ${external(fastExamples+'#page=4','Official examples 64 and 65')} · ${external(fastFAQ,'Scheme exclusions')}`);
 if(f.excluded==='yes')html+='<div class="box warn">The estimate is paused. Ask a tax adviser to review the order and the affected year or item before you proceed.</div>';
 if(fastScreened(f))html+=`<div class="box"><strong>You can now prepare a rough estimate.</strong><p>Check the amounts below. These answers alone do not establish eligibility.</p></div>`;
 return html;
}
function refreshFastChecks(path){
 if(page!=='fast'||!['fast.grounds','fast.resident','fast.excluded'].includes(path))return;
 d.fast.reviewed=false;
 document.querySelector('[data-path="fast.reviewed"]').checked=false;
 el('fastQuestions').innerHTML=fastQuestions();
 if(fastScreened(d.fast))el('fastAmounts').open=true;
 else el('fastAmounts').open=false;
 document.querySelector('[data-path="'+path+'"]')?.focus({preventScroll:true});
 refreshValues();
}
