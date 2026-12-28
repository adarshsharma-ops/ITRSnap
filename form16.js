// One employee Form 16 at a time, AY 2026–27. Read only explicitly labelled
// summary totals. Never add prior-employer salary or use net tax as TDS.
// https://www.incometaxindia.gov.in/documents/d/guest/103120000000007849-pdf
(() => {
  'use strict';

  function rupees(token) {
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.0{1,2})?$/.test(token)) return null;
    const amount = Number(token.replaceAll(',', ''));
    return Number.isSafeInteger(amount) && amount < 1e12 ? amount : null;
  }

  function grossSalary(text) {
    const headings = [...text.matchAll(/\bgross salary\b/gi)];
    if (headings.length !== 1) return null;
    const block = text.slice(headings[0].index, headings[0].index + 1600)
      .split(/\n(?:1\.? *)?\(e\)|\n2[.)] *less\b|\npart *[-:]? *[ab]\b/i)[0];
    const labels = [...block.matchAll(/^(?:1\.? *)?(?:\(d\)|d[.)]) *\btotal\b/gim)];
    if (labels.length !== 1) return null;
    // Only the printed 1(d) row. Allow a line break before the amount.
    const row = block.slice(labels[0].index + labels[0][0].length)
      .match(/^ *(?:[\[(] *(?:1?\(?a\)? *\+ *1?\(?b\)? *\+ *1?\(?c\)?) *[\])])? *[:=]? *(?:\n)?(?:(?:rs\.?|inr|₹) *[:.]? *(?:\n)?)?([\d.,]+) *(?:\n|$)/i);
    return row ? rupees(row[1]) : null;
  }

  function salaryTds(text) {
    const headers = [...text.matchAll(/\bsummary of amount paid *\/ *credited and tax deducted at source\b/gi)];
    if (headers.length !== 1) return null;
    const section = text.slice(headers[0].index + headers[0][0].length, headers[0].index + 2400)
      .split(/details of tax deducted|part *[-:]? *b\b|verification\b/i)[0];
    const totals = [...section.matchAll(/^total *\( *rs\.? *\) *:? *(.*)$/gim)];
    if (totals.length !== 1) return null;
    const header = section.slice(0, totals[0].index).replace(/\n/g, ' ');
    if (!/\bamount paid *\/ *credited\b.*\bamount of tax deducted\b.*\bamount of tax deposited\b/i.test(header)) return null;
    const amounts = totals[0][1].split(' ').map(rupees);
    if (amounts.length !== 3 || amounts.includes(null)) return null;
    const [paid, deducted, deposited] = amounts;
    return deducted === deposited && deducted <= paid ? deducted : null;
  }

  function read(raw) {
    const stop = message => ({ salary: null, tds: null, flags: [message] });
    if (typeof raw !== 'string' || !raw.trim() || raw.length > 160000) {
      return stop('Paste the salary and tax summary lines from one Form 16 at a time.');
    }
    const text = raw.replace(/\r\n?/g, '\n').replace(/[–—−]/g, '-')
      .replace(/[^\S\n]+|\|/g, ' ').replace(/ +/g, ' ').replace(/ *\n */g, '\n').replace(/\n+/g, '\n').trim();
    const years = [...text.matchAll(/\b(assessment year|financial year|[af]\.? *y\.?)\s*[:.-]?\s*(20\d{2}) *[-/] *(20\d{2}|\d{2})\b/gi)];
    for (const [, label, start, end] of years) {
      const expected = /^f/i.test(label) ? '2025' : '2026';
      if (start !== expected || Number(end.slice(-2)) !== Number(expected.slice(-2)) + 1) {
        return stop('The year does not match. Use FY 2025–26 or AY 2026–27.');
      }
    }
    for (const [, start, end] of text.matchAll(/\b(20\d{2}) *[-/] *(20\d{2}|\d{2})\b/g)) {
      if (Number(end.slice(-2)) === Number(start.slice(-2)) + 1 && !['2025','2026'].includes(start)) {
        return stop('Another year appears in this text. Check the certificate and paste only FY 2025–26 figures.');
      }
    }
    if ((text.match(/\bgross salary\b/gi) || []).length > 1 ||
        (text.match(/\bsummary of amount paid *\/ *credited/gi) || []).length > 1) {
      return stop('Several summaries found. Paste just one certificate. Check earlier employers separately.');
    }
    const flags = [];
    if (!years.length) flags.push('Confirm the year on the certificate. Use FY 2025–26, AY 2026–27 only.');
    const salary = grossSalary(text);
    const tds = salaryTds(text);
    if (salary === null) flags.push('Check Part B, Gross Salary, row 1(d). Enter its total manually if the label or amount is unclear.');
    else flags.push('Check Part B row 1(d) before exemptions. It excludes row 1(e) for previous employers. Count each employer once.');
    if (tds === null) flags.push('Enter salary TDS manually from the Part A summary and compare it with Form 26AS.');
    else flags.push('Compare Part A tax deducted with Form 26AS. Include any other TDS separately.');
    return { salary, tds, flags };
  }

  globalThis.Form16 = Object.freeze({ read });
  if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.Form16;
})();
