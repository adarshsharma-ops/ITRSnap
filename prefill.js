// Local comparison of selected fields from the Income Tax Department's prefill
// schema https://www.incometax.gov.in/iec/foportal/sites/default/files/2021-11/PreFillSchemaJSON_V6.5.zip
// The same amount can appear under several providers. Independently compare
// redundant sources, never sum them. Do not touch lastFiledITR or banking data.
(() => {
  'use strict';
  function parse(doc){
    if(!doc||doc.type&&!['prefill','auto'].includes(doc.type))return null;
    const data=doc.json;
    if(!data||typeof data!=='object'||Array.isArray(data)||data.ITR)return null;
    if(!data.form24q&&!data.form26as&&!data.insights?.salaries&&
      !data.insights?.cumulativeSalary&&!data.ais?.scheduleOS&&
      !(data.personalInfo&&(data.insights||data.filingStatus))&&doc.type!=='prefill')return null;
    const result={type:'prefill',facts:[],issues:[]};
    if(typeof data.personalInfo?.pan==='string'&&/^[A-Z]{5}\d{4}[A-Z]$/i.test(data.personalInfo.pan))result.identity=data.personalInfo.pan.toUpperCase();
    const ok=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
    const sum=ns=>ns.every(ok)?ns.reduce((a,b)=>a+b,0):null;
    const present=x=>x!==undefined&&x!==null;
    const choices=X=>{
      const options=[...new Set(X.filter(present))];
      return options.length===1&&ok(options[0])?options[0]:null;
    };
    const issue=(key,message)=>result.issues.push({key,message});
    function offer(key,options,ref){
      if(!options.some(v=>v!==undefined))return;
      const amount=choices(options);
      if(options.includes(null)||amount===null)issue(key,'Check '+ref+'. The prefilled figures conflict or are incomplete.');
      else result.facts.push({key,amount,ref:'Prefill · '+ref});
    }
    const q=data.form24q||{}, sources=data.insights||{}, credits=data.form26as||{};
    for(const [key,field] of [['salary','grossSalary'],['perquisite','valueOfPerquisites']]){
      const options=[];
      for(const rows of [q.salaries?.salary,sources.salaries?.salary]){
        if(!Array.isArray(rows)||!rows.length)continue;
        if(rows.some(r=>present(r?.salarys?.[field])))options.push(sum(rows.map(r=>r?.salarys?.[field])));
      }
      for(const record of [q.incomeDeductions,sources.cumulativeSalary]){
        if(!record)continue;
        if(key==='salary'&&[record.salary,record.perquisitesValue,record.profitsInSalary].every(ok))
          options.push(sum([record.salary,record.perquisitesValue,record.profitsInSalary]));
        else if(key==='perquisite'&&present(record.perquisitesValue))options.push(record.perquisitesValue);
      }
      offer(key,options,key==='salary'?'gross salary':'taxable benefits');
    }
    const sched=[q,sources,credits,data.ais].map(s=>s?.scheduleOS?.incOthThanOwnRaceHorse);
    offer('dividends',sched.map(s=>s?.dividendGross).filter(present),'gross dividends');
    const interest=[
      [sources.intrstFrmSavingBank,q.intrstFrmSavingBank],
      [sources.intrstFrmTermDeposit,credits.intrstFrmTermDeposit],
      sched.map(s=>s?.intrstFrmOthers)
    ].filter(a=>a.some(present)).map(choices);
    if(interest.length)offer('interest',[sum(interest)],'reported interest');
    const salaryRows=credits.tdsOnSalaries?.tdsOnSalary;
    const otherRows=credits.tdsOnOthThanSals?.tdSonOthThanSal;
    const tenantRows=credits.scheduleTDS3Dtls?.tds3Details;
    const tdsEntries=[];
    for(const rows of [salaryRows,otherRows,tenantRows]){
      if(!present(rows))continue;
      if(!Array.isArray(rows)){tdsEntries.push(null);continue}
      for(const r of rows){
        if(rows===salaryRows){tdsEntries.push(r?.totalTDSSal);continue}
        const current=choices([r?.tdsDeducted,r?.totTDSOnAmtPaid,r?.taxDeductCreditDtls?.taxDeductedOwnHands]);
        const old=!!r?.broughtFwdTDSAmt||r?.deductedYr&&!/^2025(?:-26)?$/.test(r.deductedYr);
        tdsEntries.push(old?null:current);
      }
    }
    if(tdsEntries.length)offer('tds',[sum(tdsEntries)],'TDS across reported sources');
    // Salary TDS and chargeable income can identify payroll but cannot supply gross salary.
    const salaryCredit=Array.isArray(salaryRows)&&salaryRows.every(r=>ok(r?.totalTDSSal))&&
      salaryRows.some(r=>(!r.status||/^(?:active|final|f)$/i.test(r.status))&&
        (r.totalTDSSal>0||ok(r.incChrgSal)&&r.incChrgSal>0));
    if(salaryCredit&&!result.facts.some(x=>x.key==='salary')&&!result.issues.some(x=>x.key==='salary'))
      issue('salary','A salary tax entry appears in this statement. Add Form 16 Part B from each employer or confirm gross salary.');
    const tcs=credits.scheduleTCS?.tcs;
    const payments=credits.taxPayments;
    const other=[];
    if(Array.isArray(tcs)&&tcs.length)other.push(sum(tcs.map(t=>t?.collectedYr&&!/^2025(?:-26)?$/.test(t.collectedYr)?null:choices([t?.totalTCS,t?.amtTaxCollected,t?.amtfrm26AS]))));
    const items=payments?.taxPayment;
    const total=payments?.totalTaxPayments;
    if(Array.isArray(items)&&items.length){
      const paid=sum(items.map(t=>t?.amt));
      other.push(paid===null?null:choices([total,paid]));
    }else if(present(total))other.push(total);
    if(other.length)offer('otherCredits',[sum(other)],'tax payments and TCS');
    if(!result.issues.length&&!result.facts.length)issue('','No supported totals in this prefill. Check your Form 16, AIS and 26AS.');
    return result;
  }
  globalThis.TaxPrefill=Object.freeze({parse});
  if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.TaxPrefill;
})();
