/* ITRSnap imports only whole-rupee totals. No filenames, identifiers or raw rows
   are returned, even in an error. CSV uses source,key,amount. JSON accepts the
   same rows as objects, or maps such as {"records":{"salary":1200000}}. */
(function () {
  'use strict';

  const sources = ['records', 'reported', 'filed'];
  const signed = ['fno', 'business', 'freelance'];
  const keys = ['salary', 'interest', 'dividends', 'stcg', 'ltcg', 'otherGains',
    ...signed, 'oldDeductions', 'tds', 'otherCredits'];
  const columns = ['source', 'key', 'amount'];
  const template = [
    'source,key,amount',
    'records,salary,1500000', 'reported,salary,1500000', 'filed,salary,1500000',
    'records,interest,15000', 'records,interest,3000',
    'reported,interest,18000', 'filed,interest,15000',
    'records,tds,99500', 'reported,tds,99500', 'filed,tds,99500', ''
  ].join('\n');

  const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  // Simple tokens only. Quoted cells are fine. Commas in amounts are ambiguous.
  function readCsv(text, add) {
    let header;
    for (const [index, line] of text.split(/\r\n?|\n/).entries()) {
      if (!line.trim()) continue;
      const cells = line.split(',').map(cell => cell.trim().replace(/^"([^"]*)"$/, '$1'));
      if (!header) {
        header = cells.map(cell => cell.toLowerCase());
        check(header.length === 3 && columns.every(c => header.includes(c)),
          'Use only the CSV columns source, key and amount. Download the sample to get started.');
        continue;
      }
      const where = 'CSV line ' + (index + 1);
      check(cells.length === 3, where + ' needs three columns. Remove commas from amounts.');
      const [source, key, raw] = columns.map(c => cells[header.indexOf(c)]);
      check(/^-?\d+$/.test(raw), where + ' needs a whole rupee amount without separators.');
      add(source, key, Number(raw), where);
    }
  }

  // JSON.parse silently overwrites duplicate object keys. Count names before
  // and after parsing so an accidental duplicate cannot erase a figure.
  function readJson(text) {
    let count = 0;
    let data;
    try {
      data = JSON.parse(text, (key, value) => {
        if (isObject(value)) count += Object.keys(value).length;
        return value;
      });
    } catch {
      throw new Error('Invalid JSON. Check the format and try again.');
    }
    for (const token of text.matchAll(/"(?:[^"\\]|\\.)*"\s*(:)?/g)) {
      if (token[1]) count--;
    }
    check(count === 0, 'Duplicate JSON field. Use an array of rows to add amounts together.');
    return data;
  }

  // AY 2026–27 ITR-1 v1.1, ITR-2 v1.2, ITR-3 v1.1, ITR-4 v1.1.
  // https://www.incometax.gov.in/iec/foportal/downloads/income-tax-returns
  // Extract only comparable totals. Never infer gains from sale consideration.
  function readReturn(data, add, warnings) {
    const forms = isObject(data.ITR) ? Object.keys(data.ITR) : [];
    check(Object.keys(data).length === 1 && forms.length === 1 && /^ITR[1-4]$/.test(forms[0]),
      'Expected one ITR-1, 2, 3 or 4 return in the JSON file.');
    const form = forms[0];
    const itr = data.ITR[form];
    const meta = itr?.['Form_' + form];
    check(meta?.AssessmentYear === '2026' && meta.FormName === 'ITR-' + form[3],
      'Check the ITR form and year. Import supports AY 2026–27 only.');
    const simple = form === 'ITR1' || form === 'ITR4';
    const salary = simple ? (form === 'ITR1' ? itr.ITR1_IncomeDeductions : itr.IncomeDeductions)?.GrossSalary
      : itr.ScheduleS?.TotalGrossSalary;
    const taxes = (simple ? itr : itr.PartB_TTI)?.TaxPaid?.TaxesPaid;
    const put = (key, value) => {
      if (value !== undefined) add('filed', key, value, 'ITR');
    };
    put('salary', salary);
    if (simple) put('ltcg', itr.LTCG112A?.LongCap112A);
    put('tds', taxes?.TDS);
    if (taxes !== undefined) {
      const credits = [taxes?.TCS, taxes?.AdvanceTax, taxes?.SelfAssessmentTax];
      if (credits.every(value => value !== undefined)) {
        check(credits.every(value => Number.isSafeInteger(value) && value >= 0),
          'Check the ITR tax credits. Each must be a non-negative whole rupee amount.');
        put('otherCredits', credits.reduce((sum, value) => sum + value, 0));
      } else {
        warnings.push('Other credits omitted. Check TCS, advance tax and self-assessment tax manually.');
      }
    }
    warnings.push('Partial ' + meta.FormName + ' comparison for AY 2026–27. Check omitted schedules and confirm filing against your acknowledgement.');
  }

  function parse(text) {
    check(typeof text === 'string' && text.trim(), 'Choose a CSV or JSON file with at least one amount.');
    text = text.trim();
    const result = { records: {}, reported: {}, filed: {}, warnings: [] };
    let repeated = false;
    let hasData = false;
    function add(source, key, amount, where) {
      check(sources.includes(source), where + ' needs a source of records, reported or filed.');
      check(keys.includes(key), where + ' has an unknown key. Use a supported field name.');
      check(Number.isSafeInteger(amount), where + ' needs a numeric amount in whole rupees within the safe integer range.');
      check(amount >= 0 || signed.includes(key), where + ' allows a negative amount only for fno, business or freelance.');
      const group = result[source];
      if (Object.hasOwn(group, key)) repeated = true;
      const total = (group[key] ?? 0) + amount;
      check(Number.isSafeInteger(total), where + ' would make the total too large.');
      group[key] = total;
      hasData = true;
    }

    if (text.startsWith('{') || text.startsWith('[')) {
      const data = readJson(text);
      if (Array.isArray(data)) {
        data.forEach((row, index) => {
          const where = 'JSON row ' + (index + 1);
          check(isObject(row) && Object.keys(row).length === 3 && columns.every(c => Object.hasOwn(row, c)),
            where + ' must contain only source, key and amount.');
          add(row.source, row.key, row.amount, where);
        });
      } else if (Object.hasOwn(data, 'ITR')) {
        readReturn(data, add, result.warnings);
      } else {
        for (const [source, amounts] of Object.entries(data)) {
          check(sources.includes(source) && isObject(amounts), 'Use JSON objects named records, reported or filed.');
          for (const [key, amount] of Object.entries(amounts)) add(source, key, amount, 'JSON');
        }
      }
    } else {
      readCsv(text, add);
    }
    check(hasData, 'No supported amounts found. Check your file against the sample.');
    if (repeated) result.warnings.push('Repeated entries were added together. Check for duplicate transactions.');
    if (['stcg', 'ltcg', 'otherGains'].some(key => Object.hasOwn(result.reported, key))) {
      result.warnings.push('Check reported capital gains against broker calculations. AIS sale proceeds do not measure gains.');
    }
    return result;
  }

  globalThis.TaxImport = Object.freeze({ parse, template });
  if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.TaxImport;
})();
