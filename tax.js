/* ITRSnap | FY 2025–26 only | Resident individual under 60 | INR
 * Estimate only, before fees, interest and reliefs such as foreign tax credit.
 * Inputs are whole-rupee figures already classified for both regimes. No HRA,
 * other salary exemptions, employer NPS, loss set-off, AMT or presumptive rules.
 * Rates and regime elections:
 * https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1
 * https://wm.incometaxindia.gov.in/w/deductions-allowable-to-tax-payer
 * https://wm.incometaxindia.gov.in/w/tax-rates-and-computation
 * Gains and rebate:
 * https://www.incometaxindia.gov.in/en/sale-of-shares
 * https://wm.incometaxindia.gov.in/w/section-112a-60
 * https://wmstatic-prd.incometaxindia.gov.in/web/guest/w/section-20-111
 * Income and settlement rounding (Income-tax Act 1961, ss. 288A–288B):
 * https://www.incometaxindia.gov.in/hi/w/section-288a-58
 * https://www.incometaxindia.gov.in/hi/w/section-288b-58
 */
(() => {
  'use strict';

  const ordinaryKeys = ['salary', 'interest', 'dividends', 'otherGains', 'fno', 'business', 'freelance'];
  const fields = [...ordinaryKeys, 'stcg', 'ltcg', 'oldDeductions', 'tds', 'otherCredits'];
  // The rate applies to the slice above this floor, ending at the next floor.
  const oldRates = [[250000, 5], [500000, 20], [1000000, 30]];
  const newRates = [[400000, 5], [800000, 10], [1200000, 15], [1600000, 20],
                    [2000000, 25], [2400000, 30]];

  const nearestTen = n => {
    const answer = Math.floor((Math.abs(n) + 5) / 10) * 10;
    return n < 0 && answer ? -answer : answer;
  };

  function slabTaxOn(income, rates) {
    let paise = 0;
    for (let i = 0; i < rates.length; i++) {
      const [floor, percent] = rates[i];
      const end = rates[i + 1]?.[0] ?? Infinity;
      paise += Math.max(0, Math.min(income, end) - floor) * percent;
    }
    return Math.round(paise / 100);
  }

  function regime(x, gross, modern) {
    const rates = modern ? newRates : oldRates;
    const standard = Math.min(x.salary, modern ? 75000 : 50000);
    // Chapter VI-A cannot be set against the special-rate gains here.
    const deductions = modern ? 0 : x.oldDeductions;
    const taxable = nearestTen(gross - standard - deductions);
    if (taxable > 5000000) {
      return 'Taxable income exceeds ₹50 lakh in at least one regime. Use the official utility for surcharge and marginal relief.';
    }
    const ordinary = Math.max(0, taxable - x.stcg - x.ltcg);
    const unused = Math.max(0, rates[0][0] - ordinary);
    if (unused && x.stcg && x.ltcg) {
      return 'Both types of equity gain share an unused basic exemption. Check the allocation in the official utility.';
    }
    // Different marginal relief readings can diverge if only the gains
    // bring income past ₹12 lakh, or the ordinary income is near the cutoff.
    // Above ₹12,71,000 ordinary income, excess already exceeds normal tax.
    if (modern && taxable > 1200000 && ordinary > 400000 && ordinary < 1271000 && (x.stcg || x.ltcg)) {
      return 'Special-rate gains affect the ₹12 lakh rebate or marginal relief calculation. Check section 87A in the official utility.';
    }

    const slabTax = slabTaxOn(ordinary, rates);
    const shortTax = Math.round(Math.max(0, x.stcg - unused) / 5);
    const longTax = Math.round(Math.max(0, x.ltcg - unused - 125000) / 8);
    const specialTax = shortTax + longTax;
    // Section 112A(6) excludes tax on eligible long-term gains from rebate.
    // The second proviso to 87A also caps the new-regime rebate at slab tax.
    let rebate = 0;
    if (modern) {
      rebate = taxable <= 1200000
        ? Math.min(60000, slabTax)
        : Math.max(0, slabTax - (taxable - 1200000));
    } else if (taxable <= 500000) {
      rebate = Math.min(12500, slabTax + shortTax);
    }
    const afterRebate = slabTax + specialTax - rebate;
    const cess = Math.round(afterRebate * 4 / 100);
    const tax = afterRebate + cess;
    // Round the final payable/refund only after subtracting credits.
    const balance = nearestTen(tax - x.tds - x.otherCredits);
    return {gross, standard, deductions, taxable, slabTax, specialTax, rebate, cess, tax, balance};
  }

  function calculate(input = {}) {
    const blocked = message => ({old: null, new: null, flags: [message]});
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return blocked('Enter income and credits in whole rupees.');
    }
    const x = {};
    for (const key of fields) {
      const amount = Object.hasOwn(input, key) ? input[key] : 0;
      if (!Number.isSafeInteger(amount) || Math.abs(amount) > 1e12) {
        return blocked('Check the amounts. Use whole rupees within the supported range.');
      }
      if (amount < 0) {
        return blocked('A negative entry needs review. Check signs and use the official utility for loss set-off or carry-forward.');
      }
      x[key] = amount;
    }
    const regularIncome = ordinaryKeys.reduce((sum, key) => sum + x[key], 0);
    if (x.oldDeductions > regularIncome - Math.min(50000, x.salary)) {
      return blocked('Old-regime deductions exceed eligible ordinary income after the standard deduction. Check the amounts.');
    }

    const gross = regularIncome + x.stcg + x.ltcg;
    const old = regime(x, gross, false);
    const modern = regime(x, gross, true);
    const errors = [old, modern].filter(value => typeof value === 'string');
    if (errors.length) return {old: null, new: null, flags: [...new Set(errors)]};
    const flags = [];
    if (x.fno || x.business || x.freelance) {
      flags.push('Confirm net taxable profits and check Form 10-IEA, past regime elections and any audit requirements.');
    }
    if (x.stcg || x.ltcg) {
      flags.push('Verify equity gains against broker statements. Only eligible sections 111A and 112A amounts qualify for these rates.');
    }
    return {old, new: modern, flags};
  }

  globalThis.TaxCalc = Object.freeze({calculate});
})();
