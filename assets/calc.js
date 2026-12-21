/* Сметко: изчисления. Чисти функции, без DOM. Всички суми са в евро. */
(function (root) {
  'use strict';

  // Параметри по години. Източници: ПМС № 235/29.10.2026 (МРЗ 2027), Закон за бюджета на ДОО,
  // КСО, ЗЗО, ЗДДФЛ. Стойностите с draft:true са по проектобюджета и трябва да се проверят при обнародване.
  var YEARS = {
    2026: {
      minWage: 620.20, maxInsurable: 2300, minSelfInsurable: 620.20,
      draft: false, note: 'Стойности в сила от 01.08.2026 г.'
    },
    2027: {
      minWage: 660, maxInsurable: 2400, minSelfInsurable: 660,
      draft: true, note: 'МРЗ 660 € е окончателна (ПМС № 235). Максималният осигурителен доход 2 400 € и минималният за самоосигуряващи се 660 € са по проекта на бюджета на ДОО за 2027 г.'
    }
  };

  // Осигурителни вноски за трета категория труд, родени след 31.12.1959 г. (в %)
  var EMPLOYEE = { pension: 6.58, sickness: 1.4, unemployment: 0.4, upf: 2.2, health: 3.2 }; // = 13.78
  var EMPLOYER = { pension: 8.22, sickness: 2.1, unemployment: 0.6, upf: 2.8, health: 4.8 }; // = 18.52
  var SELF = { pension: 14.8, upf: 5, health: 8, sickness: 3.5 }; // 27.8 без ОЗМ, 31.3 с ОЗМ
  var TAX_RATE = 0.10;

  function round2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
  function sum(o) { var s = 0; for (var k in o) s += o[k]; return round2(s); }
  function yearParams(year) { return YEARS[year] || YEARS[2027]; }

  /** Брутна → нетна заплата за трудов договор. */
  function grossToNet(gross, opts) {
    opts = opts || {};
    var p = yearParams(opts.year);
    var tzpb = opts.tzpb == null ? 0.4 : opts.tzpb;
    gross = Math.max(0, Number(gross) || 0);
    var base = Math.min(gross, p.maxInsurable);
    var empRate = sum(EMPLOYEE);
    var erRate = round2(sum(EMPLOYER) + tzpb);
    var employeeContrib = round2(base * empRate / 100);
    var taxable = Math.max(0, gross - employeeContrib);
    var tax = round2(taxable * TAX_RATE);
    var net = round2(gross - employeeContrib - tax);
    var employerContrib = round2(base * erRate / 100);
    return {
      gross: round2(gross), insurableBase: round2(base), employeeRate: empRate,
      employeeContrib: employeeContrib, taxable: round2(taxable), tax: tax, net: net,
      employerRate: erRate, employerContrib: employerContrib,
      totalCost: round2(gross + employerContrib),
      belowMinWage: gross > 0 && gross < p.minWage, params: p
    };
  }

  /** Нетна → брутна (двоично търсене до 1 цент). */
  function netToGross(net, opts) {
    net = Math.max(0, Number(net) || 0);
    var lo = net, hi = net * 2 + 100;
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2;
      if (grossToNet(mid, opts).net < net) lo = mid; else hi = mid;
    }
    var g = Math.ceil(hi * 100) / 100;
    // най-малкото бруто, което дава поне желаното нето
    while (g > 0.01 && grossToNet(g - 0.01, opts).net >= net) g = round2(g - 0.01);
    return grossToNet(g, opts);
  }

  /** Месечни осигуровки на самоосигуряващо се лице. */
  function selfInsurance(income, opts) {
    opts = opts || {};
    var p = yearParams(opts.year);
    var withSickness = !!opts.withSickness;
    var requested = Math.max(0, Number(income) || 0);
    var base = Math.min(Math.max(requested, p.minSelfInsurable), p.maxInsurable);
    var parts = {
      pension: round2(base * SELF.pension / 100),
      upf: round2(base * SELF.upf / 100),
      health: round2(base * SELF.health / 100),
      sickness: withSickness ? round2(base * SELF.sickness / 100) : 0
    };
    var rate = round2(SELF.pension + SELF.upf + SELF.health + (withSickness ? SELF.sickness : 0));
    var total = round2(parts.pension + parts.upf + parts.health + parts.sickness);
    return { base: round2(base), adjusted: base !== requested, rate: rate, parts: parts,
             monthly: total, yearly: round2(total * 12), params: p };
  }

  /** Годишен данък при свободна професия / граждански договор / авторски. */
  function freelanceTax(annualIncome, opts) {
    opts = opts || {};
    var npr = opts.npr == null ? 25 : Number(opts.npr); // 25 или 40
    var contributions = Math.max(0, Number(opts.contributions) || 0);
    var income = Math.max(0, Number(annualIncome) || 0);
    var expenses = round2(income * npr / 100);
    var base = Math.max(0, round2(income - expenses - contributions));
    var tax = round2(base * TAX_RATE);
    var net = round2(income - contributions - tax);
    return { income: round2(income), npr: npr, expenses: expenses, contributions: round2(contributions),
             taxBase: base, tax: tax, net: net,
             effectiveRate: income > 0 ? round2(tax / income * 100) : 0 };
  }

  /** ДДС: добавяне или изваждане. */
  function vat(amount, opts) {
    opts = opts || {};
    var rate = opts.rate == null ? 20 : Number(opts.rate);
    var a = Math.max(0, Number(amount) || 0);
    if (opts.mode === 'remove') {
      var netv = round2(a / (1 + rate / 100));
      return { net: netv, vat: round2(a - netv), gross: round2(a), rate: rate };
    }
    var v = round2(a * rate / 100);
    return { net: round2(a), vat: v, gross: round2(a + v), rate: rate };
  }

  var VAT_THRESHOLD = { 2026: 51130, 2027: 60000, 2028: 70000, 2029: 75000 };

  /** Месечна вноска по кредит (анюитет). */
  function loan(principal, annualRatePct, months) {
    var P = Math.max(0, Number(principal) || 0);
    var n = Math.max(1, Math.round(Number(months) || 1));
    var r = Math.max(0, Number(annualRatePct) || 0) / 100 / 12;
    var payment = r === 0 ? P / n : P * r / (1 - Math.pow(1 + r, -n));
    payment = round2(payment);
    var schedule = [], bal = P, totalInterest = 0;
    for (var i = 1; i <= n; i++) {
      var interest = round2(bal * r);
      var princ = i === n ? round2(bal) : round2(payment - interest);
      bal = round2(bal - princ);
      totalInterest = round2(totalInterest + interest);
      schedule.push({ month: i, payment: round2(princ + interest), principal: princ, interest: interest, balance: Math.max(0, bal) });
    }
    return { payment: payment, totalInterest: totalInterest, totalPaid: round2(P + totalInterest), schedule: schedule };
  }

  var api = { YEARS: YEARS, EMPLOYEE: EMPLOYEE, EMPLOYER: EMPLOYER, SELF: SELF, VAT_THRESHOLD: VAT_THRESHOLD,
              round2: round2, grossToNet: grossToNet, netToGross: netToGross, selfInsurance: selfInsurance,
              freelanceTax: freelanceTax, vat: vat, loan: loan };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Smetko = api;
})(this);
