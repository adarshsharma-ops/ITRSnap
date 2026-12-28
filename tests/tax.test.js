'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
require('../tax.js');
const {calculate} = globalThis.TaxCalc;

// Hand-worked fixtures, not a certification of portal parity.
test('salary and tax credits, no offset until after cess', () => {
  const result = calculate({salary: 2000000, tds: 200000, otherCredits: 5});
  assert.deepEqual(result.old, {
    gross: 2000000, standard: 50000, deductions: 0, taxable: 1950000,
    slabTax: 397500, specialTax: 0, rebate: 0, cess: 15900, tax: 413400, balance: 213400
  });
  assert.deepEqual(result.new, {
    gross: 2000000, standard: 75000, deductions: 0, taxable: 1925000,
    slabTax: 185000, specialTax: 0, rebate: 0, cess: 7400, tax: 192400, balance: -7610
  });
});

test('all ordinary heads combine and salary deduction never exceeds salary', () => {
  const input = Object.freeze({
    salary: 40000, interest: 200000, dividends: 100000, fno: 80000,
    business: 40000, freelance: 140000, otherGains: 40000, oldDeductions: 100000
  });
  const result = calculate(input);
  assert.equal(result.new.standard, 40000);
  assert.equal(result.old.standard, 40000);
  assert.equal(result.old.taxable, 500000);
  assert.equal(result.old.rebate, 12500);
  assert.equal(result.new.taxable, 600000);
  assert.equal(result.new.rebate, 10000);
  assert.equal(result.new.tax, 0);
  assert.match(result.flags.join(), /10-IEA/);
});

test('new slab boundaries before rebate', () => {
  for (const [income, tax] of [[400000,0], [800000,20000], [1200000,60000],
      [1600000,120000], [2000000,200000], [2400000,300000], [5000000,1080000]]) {
    assert.equal(calculate({interest: income}).new.slabTax, tax);
  }
});

test('section 87A threshold, income rounding and new marginal relief', () => {
  assert.equal(calculate({salary: 1275004}).new.tax, 0);
  assert.equal(calculate({salary: 1275005}).new.tax, 10);
  assert.equal(calculate({salary: 1300000}).new.rebate, 38750);
  assert.equal(calculate({salary: 1300000}).new.tax, 26000);
  assert.equal(calculate({interest: 1271000}).new.rebate, 0);
  assert.equal(calculate({interest: 500010}).old.rebate, 0);
});

test('both special rates, section 112A threshold and cess', () => {
  const result = calculate({salary: 1675000, stcg: 100000, ltcg: 225000});
  assert.equal(result.new.slabTax, 120000);
  assert.equal(result.new.specialTax, 32500);
  assert.equal(result.new.tax, 158600);
  assert.equal(calculate({salary: 1675000, ltcg: 125000}).old.specialTax, 0);
});

test('rebate cannot extinguish 112A tax or new-regime 111A tax', () => {
  const r = calculate({interest: 100000, ltcg: 300000});
  assert.equal(r.old.tax, 3250);
  assert.equal(r.new.tax, 0);
  const mixed = calculate({interest: 400000, stcg: 100000});
  assert.equal(mixed.old.tax, 15600);
  assert.equal(mixed.new.tax, 20800);
  assert.equal(calculate({interest: 185000, stcg: 150000}).old.tax, 4680);
  assert.equal(calculate({interest: 600000, stcg: 100000}).new.tax, 20800);
});

test('negative values, invalid amounts, surcharge and unsupported mixes block both estimates', () => {
  for (const input of [null, [], {tds: '100'}, {salary: null}, {tds: Infinity}, {fno: -1000},
      {business: NaN}, {interest: 1.2}, {dividends: 1e16}, {ltcg: 80000, oldDeductions: 5000},
      {salary: 5050010}, {salary: 1000000, stcg: 450000}, {stcg: 3000, ltcg: 5000}]) {
    const result = calculate(input);
    assert.equal(result.new, null);
    assert.equal(result.old, null);
    assert.ok(result.flags.length > 0);
  }
});

test('no negative zero for small refunds and no mutation across calculations', () => {
  assert.equal(calculate({tds: 4}).new.balance, 0);
  assert.equal(calculate({tds: 5}).new.balance, -10);
  assert.equal(calculate({}).new.tax, 0);
});
