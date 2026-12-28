// FAST-DS 2026 planning estimates. Form 2 determines the payment.
// Finance Act 2026, ss. 133, 135. Rule 3(3) and supplementary FAQs 69–72, 82–84.
// https://www.incometaxindia.gov.in/documents/d/guest/supplementary-faqs-fast-ds-pdf
// https://www.incometax.gov.in/iec/foportal/newdownloads/form3-um
(function () {
  'use strict';

  // Inputs are already valued in rupees for this declarant's consolidated Form 1.
  // The caller must confirm the connection between the income and the investment.
  function calculate(input = {}) {
    const flags = [];
    function amount(key, label) {
      let value = input[key];
      if (value === undefined || value === '') return 0;
      if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
        value = Number(value);
      }
      if (!Number.isSafeInteger(value) || value < 0) {
        flags.push('Enter ' + label + ' as a non-negative whole number of rupees.');
        return 0;
      }
      return value;
    }

    const asset = amount('asset', 'Category A assets');
    const income = amount('income', 'Category A income');
    const overlap = amount('overlap', 'the Rule 3(3) adjustment');
    const b = amount('explained', 'Category B assets');
    function blocked(a) {
      return { a, b, tax: 0, additional: 0, fee: 0, total: null, flags };
    }
    if (flags.length) return blocked(0);
    if (overlap > income || overlap > asset) {
      flags.push('Check the Rule 3(3) adjustment. It cannot exceed either the income or the related asset amount in this estimate.');
      return blocked(0);
    }

    const a = asset + (income - overlap);
    if (!Number.isSafeInteger(a)) {
      flags.push('Recheck the Category A amounts. Their sum is too large to calculate accurately.');
      return blocked(0);
    }
    if (a > 10000000) flags.push('The Category A amount exceeds the ₹1 crore limit.');
    if (b > 50000000) flags.push('The Category B amount exceeds the ₹5 crore limit.');
    if (a === 0 && b === 0) flags.push('Enter an asset or income amount to see an estimate.');
    if (flags.length) return blocked(a);

    // Avoid premature rupee rounding. The portal calculates the combined 60%.
    const tax = (a * 3) / 10;
    const fee = b > 0 ? 100000 : 0;
    return { a, b, tax, additional: tax, fee, total: (a * 6 + fee * 10) / 10, flags };
  }

  // Calendar dates, independent of the local time zone. Day zero is the last
  // day of the preceding month, including February and year boundaries.
  function monthEnd(iso, months) {
    if (!iso) return '';
    const [year, month] = iso.split('-').map(Number);
    return new Date(Date.UTC(year, month + months, 0)).toISOString().slice(0, 10);
  }

  function dates(input = {}) {
    const flags = [];
    function read(key, label) {
      const value = input[key];
      if (value === undefined || value === '') return '';
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          value < '1000-01-01' || value > '9998-12-31' ||
          !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
        flags.push('Check the ' + label + ' date. Use a valid calendar date in YYYY-MM-DD format.');
        return '';
      }
      return value;
    }
    const form1 = read('form1', 'Form 1 filing');
    const issue = read('issue', 'Form 2 issue');
    const receipt = read('receipt', 'Form 2 receipt');
    const form3 = read('form3', 'Form 3 filing');
    const form2Due = monthEnd(form1, 1);
    const paymentDue = monthEnd(receipt, 2);
    const outerDue = monthEnd(issue, 4);
    const form4Due = monthEnd(form3, 1);

    if (form1 && (form1 < '2026-08-16' || form1 > '2026-12-31')) {
      flags.push('The Form 1 date is outside the published window of 16 August to 31 December 2026.');
    }
    if (issue && !receipt) flags.push('Enter the Form 2 receipt date to calculate the regular payment deadline.');
    if (receipt && !issue) flags.push('Enter the Form 2 issue date to check the outer payment and Form 3 deadline.');
    if (issue && receipt && receipt < issue) {
      flags.push('Form 2 receipt cannot precede its issue date. Verify both dates.');
    } else if (issue && receipt && issue.slice(0, 7) !== receipt.slice(0, 7)) {
      flags.push('Form 2 issue and receipt fall in different months. Confirm both deadlines against the order and portal before relying on them.');
    }
    if (form1 && ((issue && issue < form1) || (receipt && receipt < form1))) {
      flags.push('Check the dates. Form 2 cannot precede the Form 1 declaration.');
    }
    if (form3 && [form1, issue, receipt].some(date => date && form3 < date)) {
      flags.push('Check the dates. Form 3 follows Form 1, receipt of Form 2 and full payment.');
    }
    if (form3 && outerDue && form3 > outerDue) {
      flags.push('The Form 3 date is past the published outer deadline. Verify the declaration status with the department.');
    }
    return { form2Due, paymentDue, outerDue, form4Due, flags };
  }

  const api = { calculate, dates };
  globalThis.TaxFast = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
