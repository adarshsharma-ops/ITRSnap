// FAST-DS 2026. Keep all form controls outside fastLive so typing preserves focus.
function emptyFast() {
  return {
    asset: '', income: '', overlap: '', explained: '',
    form1: '', issue: '', receipt: '', form3: '',
    resident: '', grounds: '', excluded: '', reviewed: false
  };
}

function emptyItem() {
  return { name: '', years: '', kind: '', amount: '', source: '' };
}

function fastEntries() {
  const items = d.items || [];
  const overlap = `<div id="fastOverlap" ${showFastOverlap()?'':'hidden'}>${field('fast.overlap', 'How much of this income paid for the same asset? (₹)', 'number', 'Only include the documented amount that qualifies under Rule 3(3). This avoids counting the same money twice. Leave blank if none.')}</div>`;
  const add = button('Add item', 'add:item', 'link');
  if (!items.length) return `
    <div class="spread box">
      <div><strong>Several accounts, shares or years?</strong><br><small>Add one row per item instead of using totals.</small></div>
      ${add}
    </div>
    <h3>Category A · Unexplained assets or unreported income</h3><p class="small muted">Up to ₹1 crore combined. Check where the money came from and whether the income was taxable in India.</p>
    <div class="fields">
      ${field('fast.asset', 'Assets with unexplained funding (₹)', 'number', 'Use the amount under the scheme’s valuation rules. Get help if only part of the funding is explained.')}
      ${field('fast.income', 'Foreign income left out (₹)', 'number', 'For example, a foreign dividend taxable in India that you missed. Enter it before any overlap adjustment.')}
    </div>
    ${overlap}
    <hr class="rule">
    <h3>Category B · Assets with explained funding</h3><p class="small muted">Up to ₹5 crore combined. Count an asset once even if you missed it in several years.</p>
    <div class="mt">${field('fast.explained', 'Assets you left out (₹)', 'number', 'For example, shares bought with income reported for tax in India, or qualifying earnings abroad while non-resident. Leave out assets already in A.')}</div>
    <small>Blank manual amounts count as zero.</small>`;

  const kinds = { '': 'Choose a category', asset: 'A · Unexplained asset', income: 'A · Untaxed income', explained: 'B · Explained asset' };
  return `<div class="box">
      <strong>Using worksheet amounts</strong>
      <p>Enter each asset once, even if omitted for several years. Include the acquisition year. List each income amount once and name the supporting document.</p>
      <p class="small">Manual amounts on hold · A assets ${esc(money(d.fast.asset))} · A income ${esc(money(d.fast.income))} · B assets ${esc(money(d.fast.explained))}. Remove all items to restore these amounts.</p>
    </div>
    <p class="small muted">A covers unexplained assets and omitted income taxable in India, up to ₹1 crore combined. B covers up to ₹5 crore in omitted assets funded from income offered to tax in India or qualifying overseas earnings while non-resident.</p>
    ${items.map((_, i) => {
      const path = 'items.' + i + '.';
      return `<section class="lined" aria-label="Worksheet item ${i + 1}">
        <div class="spread"><h3>Item ${i + 1}</h3>${button('Remove', 'remove:item:' + i, 'link danger')}</div>
        <div class="fields">
          ${field(path + 'name', 'Short name', 'text', 'For example, US employer shares. Omit account numbers.')}
          ${field(path + 'years', 'Years affected', 'text', 'Include acquisition and missed reporting years.')}
          ${select(path + 'kind', 'Category', kinds)}
          ${field(path + 'amount', 'Verified amount (₹)')}
        </div>
        ${field(path + 'source', 'Supporting document', 'text', 'Use a short reference, such as “March broker statement”.')}
      </section>`;
    }).join('')}
    <div class="flex end">${add}</div>
    <div class="mt">${overlap}</div>`;
}

// Only complete rows contribute to provisional subtotals. Never price a partial worksheet.
function fastWorksheet(items) {
  const sums = { asset: 0, income: 0, explained: 0 };
  const incomplete = [];
  items.forEach((item, i) => {
    const labelled = [item.name, item.years, item.source].every(value => typeof value === 'string' && value.trim());
    const valid = Object.hasOwn(sums, item.kind) && Number.isSafeInteger(item.amount) && item.amount > 0
      && Number.isSafeInteger(sums[item.kind] + item.amount);
    if (!labelled || !valid) incomplete.push(i + 1);
    else sums[item.kind] += item.amount;
  });
  return { sums, incomplete };
}

function showFastOverlap(){
 const sums=d.items.length?fastWorksheet(d.items).sums:d.fast;
 return filled(d.fast.overlap)||(sums.asset>0&&sums.income>0);
}
function fastPage() {
  const source = 'https://www.incometax.gov.in/iec/foportal/newdownloads/';
  const extra = fastExamples;
  const estimating=fastScreened(d.fast)||d.fast.grounds!=='no'&&d.fast.resident!=='no'&&d.fast.excluded!=='yes'&&(d.items.length||['asset','income','overlap','explained'].some(k=>filled(d.fast[k])));
  const tracking=['form1','issue','receipt','form3'].some(k=>d.fast[k]);
  const comparing=compareSources().some(x=>x.broker?.events.length||x.exchange?.records.length);
  return `${historyPanel()}<div class="grid fastPage">
    <div class="stack">
      ${comparing?`<details class="card fastPanel"><summary>Check eligibility after reviewing the gaps</summary><div id="fastQuestions">${fastQuestions()}</div></details>`:`<section id="fastQuestions" class="card">${fastQuestions()}</section>`}
      <details class="card fastPanel" id="fastAmounts" ${estimating?'open':''}>
        <summary>Estimate the cost <small>Optional</small></summary>
        <p class="subhead">Fill only the amounts that apply. Use whole rupees for one declaration across all affected years. Value assets under the scheme’s rules as of 31 March 2026.</p>
        ${fastEntries()}
        <details class="mt">
          <summary>How to check the amounts</summary>
          <ul class="small">
            <li>Use your share of each asset once across all years. Review jointly held assets and mixed sources with a tax professional.</li>
            <li>For a foreign bank account, generally add deposits since opening through 31 March 2026, excluding qualifying redeposits. Closing balances can mislead. Check the small-account example in FAQ 67.</li>
            <li>For quoted shares, generally compare acquisition cost with the value at the midpoint of the day’s high and low prices. Use the higher amount and the prescribed exchange rate.</li>
            <li>Shares bought with taxed income can fall in B while omitted taxable dividends fall in A. Keep proof of funding, statements and any required valuation reports.</li>
          </ul>
          ${external(extra, 'Supplementary FAQs 51–93')}
        </details>
        ${check('fast.reviewed', 'I checked the valuations, funding sources and any overlap for these amounts.')}
      </details>
      <details class="card fastPanel" id="fastTracker" ${tracking?'open':''}>
        <summary>Already filed Form 1? Track deadlines</summary>
        <p class="subhead">Skip this if you haven’t filed a FAST-DS declaration. Copy only events that have happened. The dates help estimate your next deadlines.</p>
        <div class="fields">
          ${field('fast.form1', 'When did you file Form 1?', 'date', 'Use the declaration acknowledgement. This starts the wait for Form 2.')}
          ${field('fast.issue', 'When was Form 2 issued?', 'date', 'The date on the order sets the outer payment limit.')}
          ${field('fast.receipt', 'When did you receive Form 2?', 'date', 'Receipt starts the regular payment period. It may differ from the issue date.')}
          ${field('fast.form3', 'When did you file Form 3?', 'date', 'Use the payment intimation receipt to estimate when to expect Form 4.')}
        </div>
        <small>These entries only track dates on this device. They do not file a disclosure or make a payment.</small>
      </details>
    </div>
    <div class="stack">
      ${fastSources()}
      <div id="fastLive" aria-live="polite">${fastSummary()}</div>
      <details class="card fastPanel">
        <summary>Could I revise my ITR instead?</summary>
        <p>In one official example, the only gap was a foreign account and interest for FY 2025–26. A valid revised return covering both could resolve it. Check whether revision is still available and covers your own situation.</p>
        <div class="spread mt">${button('Review corrections', 'go:corrections', 'link')} ${external(extra + '#page=5', 'Example 68')}</div>
      </details>
      <details class="card fastPanel">
        <summary>How Forms 1 to 4 work</summary>
        <p class="subhead">Under e-File → Income Tax Forms → File Income Tax Forms, open <strong>Forms as per other Acts</strong> and search for FADS 2026.</p>
        <ol>
          <li>Submit and verify one consolidated <strong>Form 1</strong>. A replacement is possible within the window before the department accepts it in Form 2.</li>
          <li>Check the <strong>Form 2</strong> order. Pay through e-Pay Tax using challan ITNS 289. Confirm all details first. Payments are non-refundable.</li>
          <li>Match the challans to the full payment including any interest, then file and verify <strong>Form 3</strong>. You can submit it only once per PAN.</li>
          <li>Save <strong>Form 4</strong>, the department’s certificate, with your receipts.</li>
        </ol>
        <div class="mt">${external('https://www.incometax.gov.in/iec/foportal/', 'Open Income Tax e-Filing')}</div>
        <hr class="rule">
        <div class="flex small">
          ${external(source + 'form1/of%20fast-ds-faq', 'Scheme FAQ')}
          ${external(source + 'form%201%20of%20fads-um', 'Form 1 guide')}
          ${external(source + 'form3-um', 'Payment & Form 3')}
        </div>
      </details>
    </div>
  </div>`;
}

function fastSummary() {
  const f = d.fast;
  const items = d.items || [];
  const { sums, incomplete } = fastWorksheet(items);
  const result = incomplete.length ? { total: null, flags: ['Complete the worksheet before estimating the cost.'] }
    : TaxFast.calculate(items.length ? { ...sums, overlap: f.overlap } : f);
  const dates = TaxFast.dates(f);
  const now = today();
  const closed = now > '2026-12-31';
  const status = closed ? 'Window closed' : now < '2026-08-16' ? 'Opens 16 Aug 2026'
    : now === '2026-12-31' ? 'Due today' : 'Filing window open';
  const screened=fastScreened(f);
  const ready=screened && f.reviewed===true && result.total!==null;
  const message = result.total===null ? result.flags.join(' ')
    : !f.reviewed ? 'Confirm that you checked the values and funding sources to see the breakdown.'
    : 'Planning estimate before late interest. The department determines the amount in Form 2.';
  const row = (label, value) => `<tr><td>${esc(label)}</td><td>${esc(value)}</td></tr>`;
  const timeline = [
    ['Form 2 order expected by', dates.form2Due],
    ['Regular payment due', dates.paymentDue],
    ['Outer limit for payment and Form 3', dates.outerDue],
    ['Form 4 certificate expected by', dates.form4Due]
  ];
  return `<div class="stack">
    <section class="card">
      <div class="spread"><h2>Form 1 deadline</h2><span class="tag ${closed ? 'gray' : 'warn'}">${status}</span></div>
      <div class="amount">31 December 2026</div>
      <small>Today in India · ${esc(fmt(now))}</small>
      <div class="box ${closed || f.form1 ? '' : 'warn'}">${f.form1
        ? 'Form 1 date recorded. Match it against the official acknowledgement and check for Form 2.'
        : closed ? 'The published window has ended. Existing filings may still require payment and Form 3.'
        : 'The declaration and payment have separate deadlines. Verify the live portal before filing.'}</div>
    </section>
    ${items.length ? `<section class="card">
      <div class="spread"><h2>Worksheet subtotals</h2><span class="tag gray">${items.length - incomplete.length} / ${items.length} complete</span></div>
      ${incomplete.length ? `<div class="box warn">Check ${incomplete.length === 1 ? 'item' : 'items'} ${incomplete.join(', ')}. Fill every field and use a positive whole-rupee amount. Only completed items appear below.</div>` : ''}
      <table><tbody>
        ${row('A · Unexplained assets', money(sums.asset))}
        ${row('A · Income before overlap', money(sums.income))}
        ${row('B · Explained assets', money(sums.explained))}
      </tbody></table>
      <small>The shared overlap adjustment applies to Category A when calculating the estimate.</small>
    </section>` : ''}
    ${screened?`<section class="card hero">
      <div class="caps">Estimated scheme cost</div>
      <div class="money">${ready ? esc(money(result.total)) : '—'}</div>
      <p><small>${esc(message)}</small></p>
      ${ready ? `<div class="foot"><div><small>Category A</small><b>${esc(money(result.a))}</b></div><div><small>Category B</small><b>${esc(money(result.b))}</b></div></div>` : ''}
    </section>`:''}
    ${ready ? `<section class="card"><h2>Cost breakdown</h2>
      <table><tbody>
        ${row('Tax on A · 30%', money(result.tax))}
        ${row('Matching amount · 30%', money(result.additional))}
        ${row('One fee for B', money(result.fee))}
      </tbody></table>
      <p class="small muted mt">The calculation uses your verified inputs. It does not establish eligibility or immunity.</p>
    </section>` : ''}
    ${timeline.some(item=>item[1])||dates.flags.length ? `<section class="card">
      <h2>Dates to watch</h2>
      ${timeline.some(item => item[1]) ? `<table><tbody>${timeline.map(([label, date]) => row(label, date ? fmt(date) : '—')).join('')}</tbody></table>`
        : '<p class="subhead">Enter dates from your documents to calculate the next milestones.</p>'}
      ${dates.flags.length ? `<div class="box warn">${dates.flags.map(flag => '<p>' + esc(flag) + '</p>').join('')}</div>` : ''}
      <p class="small muted mt">Pay by the end of the second month after the month you received Form 2. Late payment can incur 1% simple interest per month or part on the unpaid amount for up to two more months. Check the outer limit against the issue date.</p>
    </section>`:''}
  </div>`;
}
