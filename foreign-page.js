// FY 2025–26 worksheet. These entries never feed the estimator automatically.
function emptyAsset() {
  return {
    name: '', country: '', kind: '', eventDate: '', acquired: '', disposed: '',
    peak: '', closing: '', cyIncome: '', cyProceeds: '',
    perquisite: '', sale: '', basis: '', dividends: '', foreignTax: '',
    salaryChecked: false, dividendsChecked: false
  };
}

function foreignSummary() {
  const holdings = d.assets;
  const known = value => Number.isSafeInteger(value) && value >= 0;
  function total(key) {
    const values = holdings.map(a => a[key]).filter(known);
    if (!values.length) return '';
    const sum = values.reduce((s, n) => s + n, 0);
    return Number.isSafeInteger(sum) ? sum : '';
  }
  const issues = [];
  const sales = [];
  const perks = total('perquisite');
  const dividends = total('dividends');
  if (perks > 0 && (!known(d.records.salary) || perks > d.records.salary)) {
    issues.push('Stock perquisites exceed the salary entered. Check the gross figure on Form 16.');
  }
  if (dividends > 0 && (!known(d.records.dividends) || dividends > d.records.dividends)) {
    issues.push('Foreign dividends exceed the dividends entered. Check gross amounts before withholding.');
  }
  holdings.forEach((a, index) => {
    const label = 'Holding ' + (index + 1);
    const review = message => issues.push(label + ' · ' + message);
    const outsideCY = a.acquired > '2025-12-31' || (a.disposed && a.disposed < '2025-01-01');
    const datesReversed = a.acquired && a.disposed && a.disposed < a.acquired;
    const outsideFY = a.disposed && (a.disposed < '2025-04-01' || a.disposed > '2026-03-31');
    if (!a.name.trim() || !a.country.trim() || !a.kind || !a.acquired) {
      review('Complete the label, country, holding type and acquisition date.');
    }
    if (datesReversed) {
      review('The sale or closure predates acquisition.');
    } else if (outsideCY) {
      review('These dates fall outside calendar 2025. Review the disclosure period.');
    } else if (a.acquired && ['bank','custody','rsu','esop','equity'].includes(a.kind) &&
               (!known(a.peak) || !known(a.closing))) {
      review('Check peak and closing values for calendar 2025. Enter zero for a nil balance.');
    }
    if (known(a.peak) && known(a.closing) && a.closing > a.peak) {
      review('Closing value exceeds peak value. Check the dates and currency conversion.');
    }
    if (a.perquisite > 0 && !a.salaryChecked) review('Check if payroll already included the perquisite.');
    if (a.dividends > 0 && !a.dividendsChecked) review('Match gross dividends to the income entry once.');
    if (known(a.sale) || known(a.basis)) {
      if (!a.disposed || !known(a.sale) || !known(a.basis)) {
        review('Pair a sale date with both proceeds and cost for the units sold.');
      } else if (outsideFY) {
        review('Sale date is outside FY 2025–26. Check which year includes these proceeds.');
      } else if (!datesReversed && a.acquired) {
        sales.push('<div class="lined spread"><span>' + label + ' · sale less cost</span><strong>' +
          money(a.sale - a.basis) + '</strong></div>');
      }
    } else if (a.disposed && !outsideFY && ['rsu','esop','equity'].includes(a.kind)) {
      review('Check sale proceeds and cost for this financial year.');
    }
  });
  const row = (text, val) => '<div class="lined spread"><span>' + text +
    '</span><strong>' + (val === '' ? '—' : money(val)) + '</strong></div>';
  return `<section class="card">
    <div class="spread"><h2>Income cross-check</h2><span class="tag gray">FY 2025–26</span></div>
    <div>${row('Stock perquisites', perks)}${row('Gross dividends', dividends)}
      ${row('Foreign tax paid', total('foreignTax'))}${sales.join('')}</div>
    ${sales.length ? '<p class="small muted mt">Sale less cost is a comparison before expenses. Check exchange rates, holding period and tax treatment separately.</p>' : ''}
    <div class="box">Only entered amounts appear here. Review each against your income records. This worksheet never adds income or claims tax credit.</div>
    ${button('Go to income', 'go:income', 'link')}
  </section>
  ${holdings.length ? `<section class="card mt">
    <div class="spread"><h2>Review</h2><span class="tag ${issues.length ? 'warn' : 'gray'}">${issues.length} checks</span></div>
    ${issues.length ? '<ul>' + issues.map(msg => '<li>' + esc(msg) + '</li>').join('') + '</ul>'
      : '<p class="muted">No conflicts detected in these fields. Verify the schedules and supporting documents separately.</p>'}
  </section>` : ''}`;
}

function foreignPage() {
  const add = button('Add holding', 'add:asset', 'primary');
  const kinds = {
    '': 'Choose a type', rsu: 'RSU shares', esop: 'ESOP shares', equity: 'Shares or funds',
    bank: 'Bank account', custody: 'Custodial account', other: 'Other foreign asset'
  };
  const forms = d.assets.map((asset, i) => {
    const prefix = 'assets.' + i + '.';
    const input = (key, label, type = 'number', hint = '') => field(prefix + key, label, type, hint);
    return `<section class="card">
      <div class="spread"><h2>Holding ${i + 1}</h2>${button('Remove', 'remove:asset:' + i, 'bare danger')}</div>
      <div class="fields">
        ${input('name', 'Account or lot label', 'text', 'Use a nickname, omit account numbers.')}
        ${input('country', 'Country or territory', 'text')}
        ${select(prefix + 'kind', 'Holding type', kinds)}
        ${input('eventDate', 'Vesting or exercise date', 'date', 'For employee awards, if applicable.')}
        ${input('acquired', 'Acquired, allotted or opened', 'date')}
        ${input('disposed', 'Sold or closed', 'date', 'Leave blank if still held.')}
      </div>
      <hr class="rule">
      <div class="spread"><h3>Schedule FA working figures</h3><span class="tag">Jan – Dec 2025</span></div>
      <div class="fields">
        ${input('peak', 'Peak value')}
        ${input('closing', 'Value on 31 Dec 2025')}
        ${input('cyIncome', 'Gross income credited')}
        ${input('cyProceeds', 'Gross sale proceeds')}
      </div>
      <hr class="rule">
      <div class="spread"><h3>Income and sale records</h3><span class="tag gray">Apr 2025 – Mar 2026</span></div>
      <div class="fields">
        ${input('perquisite', 'Payroll perquisite')}
        ${input('dividends', 'Gross dividends')}
        ${input('sale', 'Sale proceeds')}
        ${input('basis', 'Cost of units sold')}
        ${input('foreignTax', 'Foreign tax paid')}
      </div>
      ${check(prefix + 'salaryChecked', 'I counted this perquisite once in gross salary.')}
      ${check(prefix + 'dividendsChecked', 'I counted these dividends once in income.')}
    </section>`;
  }).join('');
  return `<div class="spread heading">
    <div class="narrow"><strong>One entry per account or share lot</strong>
      <p>Use whole rupees and keep the exchange rate evidence. Leave unrelated fields blank.</p></div>${add}
  </div>
  <div class="grid">
    <div class="stack">
      ${forms || `<section class="card">
        <h2>Two reporting periods</h2>
        <div class="lined"><span class="tag">Jan – Dec 2025</span>
          <p class="mt">For Schedule FA, check holdings at any point in the calendar year, even if sold before December ended.</p></div>
        <div class="lined"><span class="tag gray">Apr 2025 – Mar 2026</span>
          <p class="mt">Use the financial year for income. For example, a February 2026 sale falls in this financial year and outside calendar 2025.</p></div>
      </section>`}
      ${d.assets.length ? '<div class="flex end">' + add + '</div>' : ''}
    </div>
    <div class="stack">
      <div id="foreignLive">${foreignSummary()}</div>
      <section class="card">
        <h2>What to verify</h2>
        <p><strong>Residency.</strong> Check Schedule FA if you are resident and ordinarily resident in India. Review accounts and holdings separately, including those sold during 2025.</p>
        <p><strong>Employee shares.</strong> Match vesting, exercise and allotment to payroll and broker records. For ESOP sales, verify the fair market value used for payroll tax when checking acquisition cost.</p>
        <p><strong>Overlapping records.</strong> A broker and a share lot may show the same dividend. Record each financial-year receipt once. Check any foreign bank interest under income.</p>
        <p><strong>Foreign tax.</strong> Review schedules FSI and TR and Form 67 before claiming credit. Never add foreign withholding to Indian TDS.</p>
        <hr class="rule">
        <div class="stack">
          ${external('https://www.incometax.gov.in/iec/foportal/sites/default/files/2026-02/Step%20by%20Step%20Guide%20FA%20FSI.pdf', 'Department guide to FA, FSI and TR')}
          ${external('https://www.incometaxindia.gov.in/income-from-salary', 'Department guide to salary and ESOPs')}
        </div>
      </section>
    </div>
  </div>`;
}
