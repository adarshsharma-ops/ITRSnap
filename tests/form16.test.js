'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {read} = require('../form16.js');

const a = `FORM NO. 16
PART A
Assessment Year 2026-27
Summary of amount paid/credited and tax deducted at source thereon in respect of the employee
Quarter(s) Amount paid/credited (Rs.) Amount of tax deducted (Rs.) Amount of tax deposited/remitted (Rs.)
Q4 15,35,000.00 1,20,000.00 1,20,000.00
Total (Rs.) 15,35,000.00 1,20,000.00 1,20,000.00
I. DETAILS OF TAX DEDUCTED AND DEPOSITED IN THE CENTRAL GOVERNMENT ACCOUNT
Total (Rs.) 14,000.00`;
const b = `PART B (Annexure-I)
1. Gross Salary
(a) Salary as per provisions contained in section 17(1) Rs. 15,00,000.00
(b) Value of perquisites under section 17(2) Rs. 35,000.00
(c) Profits in lieu of salary under section 17(3) Rs. 0.00
(d) Total Rs. 15,35,000.00
(e) Reported total amount of salary received from other employer(s) Rs. 60,000.00
3. Total amount of salary received from current employer 14,00,000.00
6. Income chargeable under the head "Salaries" 14,85,000.00`;

test('one complete summary pair, no raw document content in outputs', () => {
  const r = read(a + '\n' + b + '\nprivate-example-identifier');
  assert.equal(r.salary, 1535000);
  assert.equal(r.tds, 120000);
  assert.deepEqual(Object.keys(r).sort(), ['flags','salary','tds']);
  assert.doesNotMatch(JSON.stringify(r), /private-example-identifier/);
});

test('Part B alone, Indian and international grouping, split rows, year reminder', () => {
  assert.equal(read(b).tds,null);
  assert.match(read(b).flags[0], /year/);
  for (const line of ['1(d) Total ₹1,535,000', '(d) Total (a+b+c) 1535000', 'd) Total\nRs. 15,35,000.00', '(d) Total [1(a)+1(b)+1(c)] 1535000.00']) {
    assert.equal(read('FY 2025–26\r\n1. Gross salary\r\n' + line).salary, 1535000, line);
  }
});

test('incomplete, malformed or multiple salary figures stay manual', () => {
  for (const value of ['-50000','50,00,0', '50000.05','50000 50001','unknown','']) {
    assert.equal(read('1. Gross Salary\n(d) Total ' + value).salary, null, value);
  }
  for (const value of ['', 'Gross total income 1500000', '(d) Total 5000', b + '\n' + b, b.replace('(d) Total', '(d) Total 123\n(d) Total')]) {
    assert.equal(read(value).salary,null);
  }
});

test('TDS relies only on the ordered summary with matching deducted and deposited amounts', () => {
  assert.equal(read(a).tds,120000);
  assert.equal(read(a).salary,null);
  assert.equal(read(a.replace('Total (Rs.) 15,35,000.00 1,20,000.00','Total (Rs.) 15,35,000.00 80,000')).tds, null);
  assert.equal(read(a.replace('Amount of tax deducted','Net tax')).tds,null);
  assert.equal(read(a + '\n' + a).tds,null);
  assert.equal(read('Total tax payable 50000\nTax deducted at source 45000').tds,null);
});

test('wrong or conflicting year stops both fields', () => {
  for (const year of ['AY 2025-26','Assessment Year\n2024-25','F.Y. 2026-27','Financial Year: 2024/2025','2022-23']) {
    const r = read(year + '\n' + a + '\n' + b);
    assert.equal(r.salary,null);
    assert.equal(r.tds,null);
    assert.match(r.flags[0],/year/i);
  }
});
