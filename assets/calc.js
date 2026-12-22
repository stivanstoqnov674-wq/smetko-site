/* Сметко: изчисления. Чисти функции, без DOM. Всички суми са в евро. */
(function (root) {
  'use strict';

  // Параметри по години. Източници: ПМС № 235/29.10.2026 (МРЗ 2027), Закон за бюджета на ДОО за 2027 г.
  // (ДВ, бр. 115/22.12.2026), КСО, ЗЗО, ЗДДФЛ. Ако нова година е още по проект: draft:true и note с обяснение.
  var YEARS = {
    2026: {
      minWage: 620.20, maxInsurable: 2300, minSelfInsurable: 620.20,
      draft: false, note: 'Стойности в сила от 01.08.2026 г.'
    },
    2027: {
      minWage: 660, maxInsurable: 2400, minSelfInsurable: 660,
      draft: false, note: 'Стойности в сила от 01.01.2027 г.'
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
    while (grossToNet(g, opts).net < round2(net)) g = round2(g + 0.01); // закръгленията могат да отместят резултата с цент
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

  /**
   * Свободна професия за цяла година. Окончателният осигурителен доход е облагаемият доход след признатите разходи,
   * разделен на 12, между минимума и максимума (чл. 6, ал. 9 КСО). През годината се внася поне върху минимума,
   * а разликата се доплаща с годишната декларация. otherBase: месечен осигурителен доход по трудов договор.
   */
  function freelanceYear(annualIncome, opts) {
    opts = opts || {};
    var p = yearParams(opts.year), npr = opts.npr == null ? 25 : Number(opts.npr);
    var income = Math.max(0, Number(annualIncome) || 0), other = Math.max(0, Number(opts.otherBase) || 0);
    var room = Math.max(0, p.maxInsurable - other), rate = round2(SELF.pension + SELF.upf + SELF.health);
    var monthlyProfit = income * (1 - npr / 100) / 12;
    var base = income > 0 ? round2(Math.min(Math.max(monthlyProfit, p.minSelfInsurable), room)) : 0;
    var minBase = income > 0 ? Math.min(p.minSelfInsurable, room) : 0;
    var contributions = round2(base * 12 * rate / 100), advance = round2(round2(minBase * rate / 100) * 12);
    var t = freelanceTax(income, { npr: npr, contributions: contributions });
    t.insurable = base; t.rate = rate; t.advance = advance; t.topUp = Math.max(0, round2(contributions - advance)); t.params = p;
    return t;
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
    var rate = opts.rate == null ? 20 : Math.max(0, Number(opts.rate) || 0);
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
    var n = Math.min(600, Math.max(1, Math.round(Number(months) || 1)));
    var r = Math.min(100, Math.max(0, Number(annualRatePct) || 0)) / 100 / 12;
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


  var BGN_PER_EUR = 1.95583;
  /** Лева ↔ евро по фиксирания курс 1,95583. */
  function bgnEur(amount, dir) {
    var a = Math.max(0, Number(amount) || 0);
    return dir === 'eur2bgn' ? { from: round2(a), to: round2(a * BGN_PER_EUR), rate: BGN_PER_EUR }
                             : { from: round2(a), to: round2(a / BGN_PER_EUR), rate: BGN_PER_EUR };
  }

  /** Болнични при общо заболяване (средно месечно бруто за последните 18 месеца). */
  function sickPay(monthlyGross, workDays, opts) {
    opts = opts || {};
    var p = yearParams(opts.year);
    var perMonth = Math.max(1, Number(opts.daysPerMonth) || 21);
    var g = Math.max(0, Number(monthlyGross) || 0);
    var d = Math.max(0, Math.round(Number(workDays) || 0));
    var empDays = Math.min(d, 2), noiDays = Math.max(0, d - 2);
    var empDaily = round2(g / perMonth * 0.70);
    var insDaily = Math.min(g, p.maxInsurable) / perMonth;
    var netDaily = round2(grossToNet(g, { year: opts.year }).net / perMonth);
    var noiRaw = round2(insDaily * 0.80);
    var noiDaily = Math.min(noiRaw, netDaily);
    var employer = round2(empDaily * empDays), noi = round2(noiDaily * noiDays);
    return { employerDays: empDays, employerDaily: empDaily, employer: employer,
             noiDays: noiDays, noiDaily: noiDaily, noiCappedByNet: noiRaw > netDaily, noi: noi,
             total: round2(employer + noi), lostVsNet: round2(netDaily * d - employer - noi), params: p };
  }

  // Обезщетение за втората година майчинство (до 2-годишна възраст на детето)
  var SECOND_YEAR = { 2026: { full: 398.81, working: 199.41, draft: false }, 2027: { full: 450, working: 337.50, draft: false } };
  /** Майчинство: 90% от средното бруто за 24 месеца, но не повече от нетото и не по-малко от МРЗ. */
  function maternity(monthlyGross, opts) {
    opts = opts || {};
    var p = yearParams(opts.year);
    var perMonth = Math.max(1, Number(opts.daysPerMonth) || 21);
    var g = Math.max(0, Number(monthlyGross) || 0);
    var base = Math.min(g, p.maxInsurable);
    var raw = round2(base / perMonth * 0.90);
    var netDaily = round2(grossToNet(g, { year: opts.year }).net / perMonth);
    var minDaily = round2(p.minWage / perMonth);
    var daily = Math.max(Math.min(raw, netDaily), minDaily);
    var limit = daily === minDaily && raw < minDaily ? 'min' : (raw > netDaily ? 'net' : 'none');
    return { daily: round2(daily), monthly: round2(daily * perMonth), limitedBy: limit,
             secondYear: SECOND_YEAR[opts.year] || SECOND_YEAR[2027], params: p };
  }

  /** Данък върху наем за физическо лице: 10% признати разходи, 10% данък. */
  function rentTax(monthlyRent, months) {
    var r = Math.max(0, Number(monthlyRent) || 0), m = Math.max(0, Math.min(12, months == null ? 12 : Math.round(Number(months) || 0)));
    var annual = round2(r * m), expenses = round2(annual * 0.10), base = round2(annual - expenses), tax = round2(base * TAX_RATE);
    var q = round2(r * 3 * 0.90 * TAX_RATE);
    return { months: m, annual: annual, expenses: expenses, taxBase: base, tax: tax, net: round2(annual - tax),
             quarterlyAdvance: q, effectiveRate: annual > 0 ? round2(tax / annual * 100) : 0 };
  }

  /** Спестявания със сложна лихва, месечно олихвяване и месечни вноски. */
  function savings(initial, monthly, annualRatePct, years) {
    var P = Math.max(0, Number(initial) || 0), c = Math.max(0, Number(monthly) || 0);
    var n = Math.max(0, Math.min(720, Math.round((Number(years) || 0) * 12))), r = Math.min(100, Math.max(0, Number(annualRatePct) || 0)) / 100 / 12;
    var bal = P, byYear = [];
    for (var i = 1; i <= n; i++) { bal = bal * (1 + r) + c; if (i % 12 === 0 || i === n) byYear.push({ month: i, balance: round2(bal), paid: round2(P + c * i) }); }
    var paid = round2(P + c * n);
    return { balance: round2(bal), paid: paid, interest: round2(bal - paid), byYear: byYear };
  }


  /** Граждански договор: 25% признати разходи, осигуровки върху 75% (чл. 4, ал. 3, т. 5 КСО), данък 10%. */
  var CIVIL = { contractor: { pension: 8.78, health: 3.2 }, assignor: { pension: 11.02, health: 4.8 } };
  function civilContract(fee, opts) {
    opts = opts || {};
    var p = yearParams(opts.year);
    fee = Math.max(0, Number(fee) || 0);
    var other = Math.max(0, Number(opts.otherBase) || 0);
    var pensioner = !!opts.pensioner;
    var ins = round2(fee * 0.75);
    var room = Math.max(0, p.maxInsurable - other);
    // без друго осигуряване вноски се дължат само ако осигурителният доход е поне една минимална заплата
    var base = other > 0 ? Math.min(ins, room) : (ins >= p.minWage ? Math.min(ins, p.maxInsurable) : 0);
    var rc = pensioner ? CIVIL.contractor.health : CIVIL.contractor.pension + CIVIL.contractor.health;
    var ra = pensioner ? CIVIL.assignor.health : CIVIL.assignor.pension + CIVIL.assignor.health;
    var contractor = round2(base * rc / 100), assignor = round2(base * ra / 100);
    var taxable = Math.max(0, round2(ins - contractor));
    var tax = round2(taxable * TAX_RATE);
    var net = round2(fee - contractor - tax);
    return { fee: round2(fee), expenses: round2(fee - ins), insurable: ins, base: round2(base), contractorRate: round2(rc), assignorRate: round2(ra),
             contractor: contractor, assignor: assignor, taxable: taxable, tax: tax, net: net, totalCost: round2(fee + assignor),
             belowThreshold: other === 0 && ins > 0 && ins < p.minWage, params: p };
  }
  /** Граждански договор от желана сума на ръка. */
  function civilFromNet(net, opts) {
    net = Math.max(0, Number(net) || 0);
    // под прага не се дължат осигуровки и нетото е 92,5% от сумата; над прага пада рязко, затова първо пробваме отдолу
    var low = civilContract(Math.ceil(round2(net / 0.925 * 100)) / 100, opts);
    if (low.belowThreshold && low.net >= net) return low;
    var lo = net, hi = net * 2 + 10;
    for (var i = 0; i < 60; i++) { var mid = (lo + hi) / 2; if (civilContract(mid, opts).net < net) lo = mid; else hi = mid; }
    var g = Math.ceil(hi * 100) / 100;
    while (g > 0.01 && civilContract(g - 0.01, opts).net >= net) g = round2(g - 0.01);
    while (civilContract(g, opts).net < round2(net)) g = round2(g + 0.01); // закръгленията могат да отместят резултата с цент
    return civilContract(g, opts);
  }

  /** Данъчни облекчения за деца (чл. 22в, 22г, 22ж ЗДДФЛ). */
  var CHILD_RELIEF = {
    2026: { kids: [0, 3067.75, 6135.50, 9203.25], disabled: 6135.50, dev: [0, 0, 0, 0] },
    2027: { kids: [0, 5000, 10000, 15000], disabled: 12000, dev: [0, 2000, 4000, 6000] }
  };
  function childRelief(opts) {
    opts = opts || {};
    var R = CHILD_RELIEF[opts.year] || CHILD_RELIEF[2027];
    var n = Math.max(0, Math.min(3, Math.round(Number(opts.children) || 0)));
    var dis = Math.max(0, Math.min(Number(opts.children) >= 3 ? 9 : n, Math.round(Number(opts.disabled) || 0)));
    var base = Math.max(0, Number(opts.annualBase) || 0);
    var kids = R.kids[n], disabled = round2(dis * R.disabled);
    var dev = Math.min(Math.max(0, Number(opts.devExpenses) || 0), R.dev[n]);
    var total = round2(kids + disabled + dev);
    var used = Math.min(total, base);
    var saving = round2(used * TAX_RATE);
    return { kids: kids, disabled: disabled, dev: round2(dev), devCap: R.dev[n], total: total, used: round2(used), unused: round2(total - used),
             taxBefore: round2(base * TAX_RATE), taxAfter: round2((base - used) * TAX_RATE), saving: saving, monthly: round2(saving / 12) };
  }

  /** Една и съща месечна сума по трудов договор, граждански договор и като свободна професия. */
  function compareForms(amount, opts) {
    opts = opts || {};
    var a = Math.max(0, Number(amount) || 0);
    var emp = grossToNet(a, { year: opts.year, tzpb: 0.4 });
    var civ = civilContract(a, { year: opts.year });
    var si = selfInsurance(a * 0.75, { year: opts.year });
    var ft = freelanceTax(a * 12, { npr: 25, contributions: si.yearly });
    return {
      employment: { net: emp.net, contrib: emp.employeeContrib, tax: emp.tax, cost: emp.totalCost },
      civil: { net: civ.net, contrib: civ.contractor, tax: civ.tax, cost: civ.totalCost },
      freelance: { net: round2(ft.net / 12), contrib: si.monthly, tax: round2(ft.tax / 12), cost: round2(a) }
    };
  }

  /** Проценти: x% от y; x е какъв % от y; промяна от a до b. */
  function percent(mode, a, b) {
    a = Number(a) || 0; b = Number(b) || 0;
    if (mode === 'of') return round2(a / 100 * b);
    if (mode === 'share') return b === 0 ? null : round2(a / b * 100);
    return a === 0 ? null : round2((b - a) / a * 100);
  }

  var api = { YEARS: YEARS, EMPLOYEE: EMPLOYEE, EMPLOYER: EMPLOYER, SELF: SELF, VAT_THRESHOLD: VAT_THRESHOLD,
              round2: round2, grossToNet: grossToNet, netToGross: netToGross, selfInsurance: selfInsurance,
              freelanceTax: freelanceTax, freelanceYear: freelanceYear, vat: vat, loan: loan, bgnEur: bgnEur, sickPay: sickPay, maternity: maternity,
              SECOND_YEAR: SECOND_YEAR, rentTax: rentTax, savings: savings, percent: percent, BGN_PER_EUR: BGN_PER_EUR,
              CIVIL: CIVIL, civilContract: civilContract, civilFromNet: civilFromNet, CHILD_RELIEF: CHILD_RELIEF, childRelief: childRelief, compareForms: compareForms };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Smetko = api;
})(this);
