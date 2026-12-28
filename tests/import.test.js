'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parse, template } = require('../import.js');

test('browser and Node share the API and sample rows reconcile separately', () => {
  assert.equal(globalThis.TaxImport.parse, parse);
  const result = parse(template);
  assert.deepEqual(result.records, { salary: 1500000, interest: 18000, tds: 99500 });
  assert.equal(result.reported.interest, 18000);
  assert.equal(result.filed.interest, 15000);
  assert.match(result.warnings.join(' '), /added together/);
});

test('BOM, CRLF, column order, zero, losses and absent totals', () => {
  const text = '\uFEFF"key",Amount,Source\r\ninterest,"0",filed\r\n\r\nfno,-220,records';
  assert.deepEqual(parse(text), {
    records: { fno: -220 }, reported: {}, filed: { interest: 0 }, warnings: []
  });
});

test('JSON rows sum, JSON totals use exactly the same keys', () => {
  const rows = [
    { source: 'records', key: 'business', amount: -20 },
    { source: 'records', key: 'business', amount: 50 },
    { source: 'records', key: 'freelance', amount: -10 }
  ];
  const totals = parse('{"records":{"business":30,"freelance":-10},"reported":{"stcg":950}}');
  assert.deepEqual(parse(JSON.stringify(rows)).records, totals.records);
  assert.match(totals.warnings.join(' '), /sale proceeds/);
});

test('no silent coercion, ambiguity, unrecognised fields, empty input or overflow', () => {
  for (const text of [
    '', 'source,key,amount', 'source,key,amount,notes\nrecords,salary,1,x',
    'source,key,key\nrecords,salary,10', 'source,key,amount\nrecords,salary,"2,500"',
    'source,key,amount\nreported,salary,', 'source,key,amount\nrecords,interest,1.5',
    'source,key,amount\nrecords,interest,1e4', 'source,key,amount\nfiled,tds,-1',
    'source,key,amount\nrecords,tds,9007199254740991\nrecords,tds,1',
    '[]', '{}', '{"records":{}}', '{"filed":{"salary":"2"}}', '{"reported":{"stcg":null}}',
    '{"records":{"tds":true}}', '{"records":{"salary":5,"salary":7}}',
    '{"records":{"__proto__":1}}', '{"reported":{"toString":1}}', '{"ITR":{}}',
    '{"other":{"salary":1}}', '[{"source":"records","key":"salary","amount":1,"id":"x"}]'
  ]) assert.throws(() => parse(text), Error, text);
});

test('errors never echo source documents or unknown identifiers', () => {
  for (const text of ['{"private-marker"', '{"records":{"private-marker":22}}',
    'source,key,amount\nprivate-marker,tds,10']) {
    assert.throws(() => parse(text), e => !e.message.includes('private-marker'));
  }
});

function makeReturn(number) {
  const form = 'ITR' + number;
  const data = {
    ['Form_' + form]: { FormName: 'ITR-' + number, AssessmentYear: '2026' },
    PersonalInfo: { PAN: 'private-marker', Note: 'quoted "name": discarded' }
  };
  const TaxPaid = { TaxesPaid: { TDS: 42000, TCS: 0, AdvanceTax: 1000, SelfAssessmentTax: 400, TotalTaxesPaid: 43400 } };
  if (number === 1 || number === 4) {
    data[number === 1 ? 'ITR1_IncomeDeductions' : 'IncomeDeductions'] = { GrossSalary: 900000, Salary: 820000 };
    data.TaxPaid = TaxPaid;
    data.LTCG112A = { LongCap112A: 800, TotSaleCnsdrn: 2600 };
  } else {
    data.ScheduleS = { TotalGrossSalary: 900000 };
    data.PartB_TTI = { TaxPaid };
  }
  return { ITR: { [form]: data } };
}

for (const number of [1, 2, 3, 4]) {
  test('AY 2026–27 ITR-' + number + ' imports comparable amounts into filed only', () => {
    const result = parse(JSON.stringify(makeReturn(number)));
    const expected = { salary: 900000, tds: 42000, otherCredits: 1400 };
    if ([1, 4].includes(number)) expected.ltcg = 800;
    assert.deepEqual(result.filed, expected);
    assert.deepEqual(result.records, {});
    assert.deepEqual(result.reported, {});
    assert.match(result.warnings.join(' '), /Partial/);
    assert.doesNotMatch(JSON.stringify(result), /private-marker/);
  });
}

test('partial credits and gross sale consideration remain unassigned', () => {
  const sample = makeReturn(1);
  delete sample.ITR.ITR1.LTCG112A.LongCap112A;
  delete sample.ITR.ITR1.TaxPaid.TaxesPaid.AdvanceTax;
  const result = parse(JSON.stringify(sample));
  assert.deepEqual(result.filed, { salary: 900000, tds: 42000 });
  assert.match(result.warnings.join(' '), /credits omitted/);
});

test('mismatched ITR years, negative credits and multiple forms are rejected', () => {
  const sample = makeReturn(3);
  sample.ITR.ITR3.Form_ITR3.AssessmentYear = '2025';
  assert.throws(() => parse(JSON.stringify(sample)), /year/);
  const badCredits = makeReturn(4);
  badCredits.ITR.ITR4.TaxPaid.TaxesPaid.TCS = -50;
  assert.throws(() => parse(JSON.stringify(badCredits)), /credits/);
  assert.throws(() => parse('{"ITR":{"ITR1":{},"ITR4":{}}}'), /one ITR/);
});
