'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate, dates } = require('../fast.js');

test('classic script and Node expose the same API', () => {
  assert.equal(globalThis.TaxFast.calculate, calculate);
  assert.equal(globalThis.TaxFast.dates, dates);
});

test('explained shares and untaxed dividends use both categories', () => {
  assert.deepEqual(calculate({income: '400000', explained: 3000000}), {
    a: 400000, b: 3000000, tax: 120000, additional: 120000,
    fee: 100000, total: 340000, flags: []
  });
});

test('Rule 3(3) removes only the verified overlap before the cap and tax', () => {
  const result = calculate({asset: 8000000, income: 5000000, overlap: 3000000});
  assert.deepEqual(result, {
    a: 10000000, b: 0, tax: 3000000, additional: 3000000,
    fee: 0, total: 6000000, flags: []
  });
  assert.equal(calculate({asset: 500, income: 500, overlap: 500}).total, 300);
  assert.equal(calculate({asset: 1}).total, 0.6);
});

test('B fee applies once, including at the limit', () => {
  assert.equal(calculate({explained: 50000000}).total, 100000);
  assert.equal(calculate({income: 10000000, explained: 50000000}).total, 6100000);
});

test('invalid, empty or over-limit totals never give an amount due', () => {
  for (const values of [
    {}, {income: '', explained: 0}, {asset: 5, income: 2, overlap: 3},
    {asset: 2, income: 5, overlap: 3}, {asset: 1, income: 10000000},
    {explained: 50000001}, {income: 1, asset: Number.MAX_SAFE_INTEGER}
  ]) {
    const result = calculate(values);
    assert.equal(result.total, null);
    assert.ok(result.flags.length);
  }
  for (const invalid of [NaN, Infinity, -1, 4.5, true, null, '1e5', '0x11', '5xyz', ' ']) {
    assert.equal(calculate({income: invalid, explained: 5000}).total, null);
  }
  assert.equal(calculate({asset: 10000001, explained: 50000001}).flags.length, 2);
});

test('Form 3 manual example and Form 4 month end', () => {
  assert.deepEqual(dates({
    form1: '2026-08-16', issue: '2026-08-31', receipt: '2026-08-31', form3: '2026-12-31'
  }), {
    form2Due: '2026-09-30', paymentDue: '2026-10-31', outerDue: '2026-12-31',
    form4Due: '2027-01-31', flags: []
  });
});

test('December filings and different issue and receipt months', () => {
  const result = dates({form1: '2026-12-31', issue: '2026-12-31', receipt: '2027-01-01'});
  assert.equal(result.form2Due, '2027-01-31');
  assert.equal(result.paymentDue, '2027-03-31');
  assert.equal(result.outerDue, '2027-04-30');
  assert.match(result.flags.join(' '), /different months/);
  assert.equal(dates({receipt: '2026-12-31'}).paymentDue, '2027-02-28');
});

test('absent dates stay empty and deadline sources are never guessed', () => {
  assert.deepEqual(dates({}), {
    form2Due: '', paymentDue: '', outerDue: '', form4Due: '', flags: []
  });
  assert.equal(dates({issue: '2026-12-21'}).paymentDue, '');
  assert.equal(dates({receipt: '2026-12-21'}).outerDue, '');
});

test('impossible dates, late declarations and inconsistent milestones are flagged', () => {
  for (const receipt of ['2026-02-29', '2026-09-31', '2026-13-01', '12/11/2026', '2026-11-11Z']) {
    const result = dates({receipt});
    assert.ok(result.flags.length);
    assert.equal(result.paymentDue, '');
  }
  for (const values of [
    {form1: '2026-08-15'}, {form1: '2027-01-01'},
    {form1: '2026-10-20', issue: '2026-10-19', receipt: '2026-10-21'},
    {issue: '2026-11-11', receipt: '2026-11-10'},
    {issue: '2026-09-01', receipt: '2026-09-02', form3: '2026-09-01'},
    {issue: '2026-08-30', receipt: '2026-08-31', form3: '2027-01-01'}
  ]) assert.ok(dates(values).flags.length);
});

test('Department FAST-DS FAQ 18 worked example', () => {
  // https://www.incometaxindia.gov.in/documents/d/guest/fast-ds-faqs#page=3
  const result = calculate({asset: 6000000, income: 2000000});
  assert.equal(result.tax, 2400000);
  assert.equal(result.additional, 2400000);
  assert.equal(result.total, 4800000);
});
