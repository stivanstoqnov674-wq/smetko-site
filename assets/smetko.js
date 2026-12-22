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

/* Сметко: данъчен календар. Чисти функции, без DOM. */
(function (root) {
  'use strict';
  // Почивни дни по чл. 154 от Кодекса на труда. По ал. 2 празник в събота или неделя (без Великден) се почива
  // в следващите работни дни: 4 май за 1 май (както през 2021 г.), 27 и 28 декември за Коледа.
  var HOLIDAYS = {
    2027: ['2027-01-01','2027-03-03','2027-04-30','2027-05-01','2027-05-02','2027-05-03','2027-05-04','2027-05-06','2027-05-24',
           '2027-09-06','2027-09-22','2027-12-24','2027-12-25','2027-12-26','2027-12-27','2027-12-28'],
    2028: ['2028-01-01','2028-01-03']
  };
  function pad(n){return (n<10?'0':'')+n;}
  function iso(d){return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());}
  function date(y,m,d){return new Date(Date.UTC(y,m-1,d));}
  function lastDay(y,m){return new Date(Date.UTC(y,m,0)).getUTCDate();}
  function isOff(d){var w=d.getUTCDay(); var h=HOLIDAYS[d.getUTCFullYear()]||[]; return w===0||w===6||h.indexOf(iso(d))>=0;}
  /** Ако срокът е в неработен ден, изтича в първия следващ работен ден. */
  function shift(d){var x=new Date(d.getTime()); while(isOff(x)) x.setUTCDate(x.getUTCDate()+1); return x;}
  var MONTHS=['януари','февруари','март','април','май','юни','юли','август','септември','октомври','ноември','декември'];

  var PROFILES = {
    self: 'Самоосигуряващ се (свободна професия, ЕТ, управител)',
    freelance: 'Доходи от свободна професия или граждански договори',
    et: 'Едноличен търговец (ЕТ)',
    company: 'Фирма (ЕООД, ООД)',
    vat: 'Регистриран по ДДС'
  };

  function build(year, profiles) {
    var p = {}; (profiles||[]).forEach(function(k){p[k]=true;});
    var list = [];
    function add(y,m,d,title,detail,who){ var legal=date(y,m,d); var due=shift(legal);
      list.push({legal:iso(legal), due:iso(due), shifted:iso(legal)!==iso(due), title:title, detail:detail, who:who}); }
    if (p.self) for (var m=1;m<=12;m++){ var ny=m===12?year+1:year, nm=m===12?1:m+1;
      // вноските за декември предходната година се внасят до 25 януари
      add(ny,nm,25,'Осигуровки за '+MONTHS[m-1],'Внасяне на осигурителните вноски на самоосигуряващо се лице за '+MONTHS[m-1]+' '+year+' г.','self'); }
    if (p.self) add(year,1,25,'Осигуровки за декември '+(year-1),'Внасяне на вноските за декември '+(year-1)+' г.','self');
    if (p.vat) for (var v=1;v<=12;v++){ var vy=v===12?year+1:year, vm=v===12?1:v+1;
      add(vy,vm,14,'ДДС за '+MONTHS[v-1],'Справка-декларация по ЗДДС и плащане на ДДС за '+MONTHS[v-1]+' '+year+' г.','vat'); }
    if (p.vat) add(year,1,14,'ДДС за декември '+(year-1),'Справка-декларация и плащане на ДДС за декември '+(year-1)+' г.','vat');
    if (p.freelance){
      add(year,4,30,'Авансов данък за I тримесечие','Авансов данък и декларация по чл. 55 ЗДДФЛ за януари–март (свободна професия, наем от физическо лице).','freelance');
      add(year,7,31,'Авансов данък за II тримесечие','Авансов данък за април–юни.','freelance');
      add(year,10,31,'Авансов данък за III тримесечие','Авансов данък за юли–септември. За IV тримесечие авансов данък не се внася.','freelance');
      add(year,3,31,'Отстъпка 5% по годишната декларация','Подадена по електронен път и платена до 31 март декларация по чл. 50 ЗДДФЛ дава 5% отстъпка от данъка за доплащане (до 255,65 €).','freelance');
      add(year,4,30,'Годишна данъчна декларация (чл. 50 ЗДДФЛ)','Декларация за доходите от '+(year-1)+' г., плащане на данъка и доплащане на осигуровките. Приема се от 10 януари.','freelance');
    }
    if (p.et) add(year,6,30,'Годишна декларация на ЕТ','Годишна данъчна декларация по чл. 50 ЗДДФЛ на едноличен търговец и плащане на данъка за '+(year-1)+' г.','et');
    if (p.company){
      add(year,6,30,'Годишна декларация по ЗКПО','Годишна данъчна декларация, годишен отчет за дейността и плащане на корпоративния данък за '+(year-1)+' г.','company');
      add(year,9,30,'Последен срок за коригираща декларация','Коригиране на годишната декларация по ЗКПО за '+(year-1)+' г.','company');
    }
    list.sort(function(a,b){return a.due<b.due?-1:a.due>b.due?1:0;});
    return list;
  }

  function icsEscape(s){return String(s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\n/g,'\\n');}
  /** Редовете в .ics са до 75 байта (RFC 5545); по-дългите продължават на нов ред с интервал. */
  function fold(line){
    var res='', size=0;
    Array.from(line).forEach(function(c){ var b=c.charCodeAt(0)<128?1:c.length>1?4:c.charCodeAt(0)<2048?2:3;
      if(size+b>75){res+='\r\n ';size=1;} res+=c;size+=b; });
    return res;
  }
  /** iCalendar файл с напомняне 3 дни преди всеки срок. */
  function toICS(list, stamp) {
    stamp = stamp || '20261222T000000Z';
    var out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Smetko//Danachen kalendar//BG','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:Данъчни срокове (Сметко)'];
    list.forEach(function(e,i){ var d=e.due.replace(/-/g,'');
      var end=iso(new Date(Date.UTC(+e.due.slice(0,4),+e.due.slice(5,7)-1,+e.due.slice(8,10)+1))).replace(/-/g,'');
      out.push('BEGIN:VEVENT','UID:'+d+'-'+e.who+'-'+i+'@smetko','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+d,'DTEND;VALUE=DATE:'+end,
        'SUMMARY:'+icsEscape(e.title),'DESCRIPTION:'+icsEscape(e.detail+(e.shifted?' Законовият срок е '+e.legal+', но е неработен ден.':'')),
        'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+icsEscape(e.title),'TRIGGER:-P3D','END:VALARM','END:VEVENT');
    });
    out.push('END:VCALENDAR'); return out.map(fold).join('\r\n')+'\r\n';
  }

  var api={PROFILES:PROFILES,HOLIDAYS:HOLIDAYS,build:build,toICS:toICS,shift:function(s){return iso(shift(new Date(s+'T00:00:00Z')));}};
  if (typeof module==='object'&&module.exports) module.exports=api; else root.SmetkoDeadlines=api;
})(this);

/* Сметко: как изглежда всеки резултат. Връща HTML, без достъп до страницата, за да може build.py да го отпечата предварително. */
(function (root) {
  'use strict';
  var node = typeof module === 'object' && module.exports;
  var S = node ? require('./calc.js') : root.Smetko, KD = node ? require('./deadlines.js') : root.SmetkoDeadlines;
  var fmt = new Intl.NumberFormat('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
  function eur(x) { return fmt.format(x) + '\u00a0€'; }
  function bgn(x) { return fmt.format(x) + '\u00a0лв.'; }
  function pct(x) { return fmt.format(x) + '%'; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /** Чете сума, както я пише човек: 1500, 1 500, 1500,50, 1.500,50, 1,500.50, 1.500 (хиляда и петстотин). Всичко друго и отрицателните числа стават 0. */
  function num(v) {
    var s = String(v == null ? '' : v).replace(/[\s\u00a0\u202f'€%]/g, '').replace(/лв\.?$/i, '');
    var c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c >= 0) s = s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    var n = Number(s); return isFinite(n) && n > 0 ? n : 0;
  }
  /** Процент или лихва: точката винаги е десетична (6.125 е шест цяло и нещо, не шест хиляди). */
  function rate(v) { return num(/^\s*\d+\.\d+\s*%?\s*$/.test(String(v)) ? String(v).replace('.', ',') : v); }
  function rows(list) { return list.map(function (r) { return '<tr' + (r[2] ? ' class="total"' : '') + '><td>' + r[0] + '</td><td class="n">' + r[1] + '</td></tr>'; }).join(''); }
  function head(label, value) { return '<div class="big-l">' + label + '</div><div class="big"' + (value.length > 13 ? ' style="font-size:' + Math.max(1.4, 62 / value.length).toFixed(1) + 'rem"' : '') + '>' + value + '</div>'; }
  function bar(parts) {
    var total = parts.reduce(function (a, p) { return a + Math.max(0, p[1]); }, 0) || 1;
    return '<div class="bar" role="img" aria-label="' + esc(parts.map(function (p) { return p[0] + ' ' + Math.round(p[1] / total * 100) + '%'; }).join(', ')) + '">' +
      parts.map(function (p) { return '<span style="width:' + (Math.max(0, p[1]) / total * 100).toFixed(2) + '%;background:' + p[2] + '"></span>'; }).join('') + '</div>' +
      '<div class="legend">' + parts.map(function (p) { return '<span><b style="background:' + p[2] + '"></b>' + p[0] + ' ' + Math.round(p[1] / total * 100) + '%</span>'; }).join('') + '</div>';
  }
  function draftNote(p) { return p && p.draft ? '<div class="note">' + esc(p.note) + '</div>' : ''; }

  function days(n) { return n === 1 ? '1 ден' : n + ' дни'; }

  var R = {
    zaplata: function (v) {
      var o = { year: +v.year, tzpb: num(v.tzpb) };
      var r = v.mode === 'net' ? S.netToGross(num(v.amount), o) : S.grossToNet(num(v.amount), o);
      return (v.mode === 'net' ? head('Нужна брутна заплата', eur(r.gross)) : head('Нетна заплата („на ръка“)', eur(r.net))) +
        bar([['На ръка', r.net, 'var(--net)'], ['Осигуровки', r.employeeContrib, 'var(--contrib)'], ['Данък', r.tax, 'var(--tax)'], ['Осигуровки от работодателя', r.employerContrib, 'var(--er)']]) +
        '<table>' + rows([
          ['Брутна заплата', eur(r.gross)],
          ['Осигурителен доход' + (r.insurableBase < r.gross ? ' (таван ' + eur(r.params.maxInsurable) + ')' : ''), eur(r.insurableBase)],
          ['Осигуровки на работника (' + pct(r.employeeRate) + ')', '−' + eur(r.employeeContrib)],
          ['Данъчна основа', eur(r.taxable)],
          ['Данък общ доход (10%)', '−' + eur(r.tax)],
          ['Нетна заплата', eur(r.net), 1],
          ['Осигуровки от работодателя (' + pct(r.employerRate) + ')', eur(r.employerContrib)],
          ['Общ разход за работодателя', eur(r.totalCost), 1]]) + '</table>' +
        (r.belowMinWage ? '<div class="note">Сумата е под минималната работна заплата за ' + v.year + ' г. (' + eur(r.params.minWage) + ') при пълно работно време.</div>' : '') + draftNote(r.params);
    },
    samo: function (v) {
      var r = S.selfInsurance(num(v.amount), { year: +v.year, withSickness: v.sick === true || v.sick === 'true' });
      return head('Осигуровки на месец', eur(r.monthly)) + '<table>' + rows([
        ['Осигурителен доход' + (r.adjusted ? ' (коригиран до допустимите граници)' : ''), eur(r.base)],
        ['Фонд „Пенсии“ (14,8%)', eur(r.parts.pension)], ['Универсален пенсионен фонд (5%)', eur(r.parts.upf)],
        ['Здравно осигуряване (8%)', eur(r.parts.health)],
        ['Общо заболяване и майчинство (3,5%)', r.parts.sickness ? eur(r.parts.sickness) : 'не е избрано'],
        ['Общо на месец (' + pct(r.rate) + ')', eur(r.monthly), 1], ['Общо за година', eur(r.yearly), 1]]) + '</table>' +
        '<p class="hint">Допустим осигурителен доход за ' + v.year + ' г.: от ' + eur(r.params.minSelfInsurable) + ' до ' + eur(r.params.maxInsurable) + ' на месец.</p>' + draftNote(r.params);
    },
    grazhdanski: function (v) {
      var o = { year: +v.year, otherBase: num(v.other), pensioner: v.pens === '1' };
      var r = v.mode === 'net' ? S.civilFromNet(num(v.amount), o) : S.civilContract(num(v.amount), o);
      return (v.mode === 'net' ? head('Сума по договора', eur(r.fee)) : head('Получавате на ръка', eur(r.net))) +
        bar([['На ръка', r.net, 'var(--net)'], ['Осигуровки', r.contractor, 'var(--contrib)'], ['Данък', r.tax, 'var(--tax)'], ['Осигуровки от възложителя', r.assignor, 'var(--er)']]) +
        '<table>' + rows([
          ['Сума по договора', eur(r.fee)],
          ['Признати разходи (25%)', '−' + eur(r.expenses)],
          ['Осигурителен доход' + (r.base < r.insurable && r.base > 0 ? ' (осигуряват се ' + eur(r.base) + ')' : ''), eur(r.insurable)],
          ['Осигуровки на изпълнителя (' + pct(r.contractorRate) + ')', r.contractor ? '−' + eur(r.contractor) : 'няма'],
          ['Облагаем доход', eur(r.taxable)],
          ['Данък (10%)', '−' + eur(r.tax)],
          ['Получавате на ръка', eur(r.net), 1],
          ['Осигуровки от възложителя (' + pct(r.assignorRate) + ')', r.assignor ? eur(r.assignor) : 'няма'],
          ['Общ разход за възложителя', eur(r.totalCost), 1]]) + '</table>' +
        (r.belowThreshold ? '<div class="note">Осигурителният доход е под една минимална заплата (' + eur(r.params.minWage) + '), затова не се дължат осигуровки. Ако през месеца имате няколко граждански договора, сумите им се събират.</div>' : '') +
        (num(v.other) >= r.params.maxInsurable ? '<div class="note">Вече сте осигурени на максималния доход, затова по договора не се дължат осигуровки.</div>' : '') + draftNote(r.params);
    },
    deca: function (v) {
      var year = +v.year, g = S.grossToNet(num(v.salary), { year: year });
      var annualBase = S.round2(g.taxable * 12);
      var r = S.childRelief({ year: year, children: +v.kids, disabled: +v.dis, devExpenses: num(v.dev), annualBase: annualBase });
      return head('Връщат ви / не плащате', eur(r.saving)) +
        '<table>' + rows([
          ['Годишна данъчна основа (от заплатата)', eur(annualBase)],
          ['Облекчение за деца', eur(r.kids)],
          ['Облекчение за дете с увреждане', r.disabled ? eur(r.disabled) : 'няма'],
          ['Разходи за развитие на детето' + (r.devCap ? ' (до ' + eur(r.devCap) + ')' : ''), year === 2027 ? eur(r.dev) : 'не важи за 2026 г.'],
          ['Общо приспадане от основата', eur(r.total)],
          ['Данък без облекчения', eur(r.taxBefore)],
          ['Данък с облекчения', eur(r.taxAfter)],
          ['Спестявате за годината', eur(r.saving), 1],
          ['Средно на месец', eur(r.monthly)]]) + '</table>' +
        (r.unused > 0 ? '<div class="note">' + eur(r.unused) + ' от облекчението не се побират в основата ви. Неизползваната част може да ползва другият родител с неговата годишна декларация.</div>' : '') +
        '<p class="hint">' + (year === 2026 ? 'За доходите от 2026 г.: с декларация до работодателя най-късно на 31 декември 2026 г. или с годишната декларация до 30 април 2027 г.' :
          'От 2027 г. работодателят може да намалява данъка ви всеки месец. Разходите за развитие се приспадат накрая на годината или с декларацията през 2028 г.') + '</p>';
    },
    sravnenie: function (v) {
      var c = S.compareForms(num(v.amount), { year: +v.year });
      var list = [['Трудов договор', c.employment, 'var(--net)'], ['Граждански договор', c.civil, 'var(--contrib)'], ['Свободна професия', c.freelance, 'var(--tax)']];
      var best = list.slice().sort(function (a, b) { return b[1].net - a[1].net; })[0];
      var max = Math.max(c.employment.net, c.civil.net, c.freelance.net) || 1;
      return head('Най-много остава при ' + best[0].toLowerCase(), eur(best[1].net)) +
        '<div class="cmp">' + list.map(function (l) { return '<div class="cmp-row"><span>' + l[0] + '</span><b class="n">' + eur(l[1].net) + '</b><i><em style="width:' + (l[1].net / max * 100).toFixed(1) + '%;background:' + l[2] + '"></em></i></div>'; }).join('') + '</div>' +
        '<table class="cmpt"><thead><tr><td></td><th>Трудов</th><th>Граждански</th><th>Свободна</th></tr></thead><tbody>' +
        [['На ръка', 'net', 1], ['Осигуровки', 'contrib'], ['Данък', 'tax'], ['Струва на платеца', 'cost']].map(function (row) {
          return '<tr' + (row[2] ? ' class="total"' : '') + '><th scope="row">' + row[0] + '</th>' + list.map(function (l) { return '<td class="n">' + fmt.format(l[1][row[1]]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' +
        '<p class="hint">Сумите са за месец, в евро. При свободна професия приемаме, че се осигурявате върху 75% от дохода и плащате данъка с годишната декларация.</p>';
    },
    svobodna: function (v) {
      var r = S.freelanceYear(num(v.amount), { npr: +v.npr, otherBase: num(v.other) });
      return head('Годишен данък', eur(r.tax)) +
        bar([['Остават ви', r.net, 'var(--net)'], ['Осигуровки', r.contributions, 'var(--contrib)'], ['Данък', r.tax, 'var(--tax)']]) +
        '<table>' + rows([['Годишен доход', eur(r.income)], ['Признати разходи (' + r.npr + '%)', '−' + eur(r.expenses)],
          ['Осигуровки (' + pct(r.rate) + ' върху ' + eur(r.insurable) + ' на месец)', '−' + eur(r.contributions)], ['Облагаем доход', eur(r.taxBase)], ['Данък (10%)', eur(r.tax), 1],
          ['Остават ви след осигуровки и данък', eur(r.net), 1], ['Данъкът като дял от дохода', pct(r.effectiveRate)]]) + '</table>' +
        (r.topUp > 0 ? '<div class="note">Ако през годината се осигурявате върху минимума, внасяте ' + eur(r.advance) + '. Останалите ' + eur(r.topUp) + ' се доплащат с годишната декларация.</div>' : '') +
        (num(v.other) >= r.params.maxInsurable ? '<div class="note">Вече сте осигурени на максималния доход, затова не дължите други осигуровки.</div>' : '');
    },
    dds: function (v) {
      var r = S.vat(num(v.amount), { rate: +v.rate, mode: v.mode });
      return head(v.mode === 'remove' ? 'Сума без ДДС' : 'Сума с ДДС', eur(v.mode === 'remove' ? r.net : r.gross)) +
        '<table>' + rows([['Сума без ДДС', eur(r.net)], ['ДДС (' + r.rate + '%)', eur(r.vat)], ['Сума с ДДС', eur(r.gross), 1]]) + '</table>';
    },
    kredit: function (v) {
      if (num(v.months) < 1) return '<p>Въведете срока в месеци.</p>';
      var r = S.loan(num(v.amount), rate(v.rate), num(v.months));
      var sched = r.schedule.map(function (s) { return '<tr><td>' + s.month + '</td><td class="n">' + fmt.format(s.payment) + '</td><td class="n">' + fmt.format(s.principal) + '</td><td class="n">' + fmt.format(s.interest) + '</td><td class="n">' + fmt.format(s.balance) + '</td></tr>'; }).join('');
      return head('Месечна вноска', eur(r.payment)) + bar([['Главница', num(v.amount), 'var(--net)'], ['Лихва', r.totalInterest, 'var(--tax)']]) +
        '<table>' + rows([['Обща лихва', eur(r.totalInterest)], ['Общо платено', eur(r.totalPaid), 1]]) + '</table>' +
        '<details><summary>Погасителен план (' + r.schedule.length + ' вноски)</summary><div class="sched"><table><thead><tr><th>Месец</th><th class="n">Вноска</th><th class="n">Главница</th><th class="n">Лихва</th><th class="n">Остатък</th></tr></thead><tbody>' + sched + '</tbody></table></div></details>';
    },
    evro: function (v) {
      var r = S.bgnEur(num(v.amount), v.mode);
      return head(v.mode === 'eur2bgn' ? 'В лева' : 'В евро', v.mode === 'eur2bgn' ? bgn(r.to) : eur(r.to)) +
        '<table>' + rows([['Въведена сума', v.mode === 'eur2bgn' ? eur(r.from) : bgn(r.from)], ['Фиксиран курс', '1 € = 1,95583 лв.'], ['Резултат', v.mode === 'eur2bgn' ? bgn(r.to) : eur(r.to), 1]]) + '</table>';
    },
    bolnichni: function (v) {
      var r = S.sickPay(num(v.amount), num(v.days), { year: +v.year, daysPerMonth: num(v.dpm) || 21 });
      return head('Общо обезщетение', eur(r.total)) + '<table>' + rows([
        ['Работодател, ' + days(r.employerDays) + ' × ' + eur(r.employerDaily) + ' (70%)', eur(r.employer)],
        ['НОИ, ' + days(r.noiDays) + ' × ' + eur(r.noiDaily) + (r.noiCappedByNet ? ' (до дневното нето)' : ' (80%)'), eur(r.noi)],
        ['Общо', eur(r.total), 1], ['Разлика спрямо нетната заплата за тези дни', (r.lostVsNet > 0 ? '−' : '') + eur(r.lostVsNet)]]) + '</table>';
    },
    maichinstvo: function (v) {
      var r = S.maternity(num(v.amount), { year: +v.year, daysPerMonth: num(v.dpm) || 21 });
      var lim = { net: 'ограничено до средното нетно възнаграждение', min: 'вдигнато до минималната работна заплата', none: '90% от брутното' }[r.limitedBy];
      return head('Обезщетение за пълен месец (първа година)', eur(r.monthly)) + '<table>' + rows([
        ['Дневно обезщетение (' + lim + ')', eur(r.daily)], ['За месец с ' + (num(v.dpm) || 21) + ' работни дни', eur(r.monthly), 1],
        ['Втора година, без работа', eur(r.secondYear.full) + ' / месец'], ['Втора година, ако се върнете на работа', eur(r.secondYear.working) + ' / месец']]) + '</table>' +
        '<p class="hint">Първата година е 410 календарни дни, от които 45 преди термина. Втората година е до навършване на 2 години.</p>';
    },
    naem: function (v) {
      var r = S.rentTax(num(v.amount), num(v.months));
      return head('Годишен данък', eur(r.tax)) + bar([['Остават ви', r.net, 'var(--net)'], ['Данък', r.tax, 'var(--tax)']]) + '<table>' + rows([
        ['Наем за ' + r.months + (r.months === 1 ? ' месец' : ' месеца'), eur(r.annual)], ['Признати разходи (10%)', '−' + eur(r.expenses)], ['Облагаем доход', eur(r.taxBase)],
        ['Данък (10%)', eur(r.tax), 1], ['Авансово на тримесечие (I–III)', eur(r.quarterlyAdvance)], ['Ефективна ставка', pct(r.effectiveRate)]]) + '</table>';
    },
    spestyavania: function (v) {
      var r = S.savings(num(v.initial), num(v.monthly), rate(v.rate), rate(v.years));
      var tbl = r.byYear.map(function (y) { return '<tr><td>' + Math.ceil(y.month / 12) + '</td><td class="n">' + fmt.format(y.paid) + '</td><td class="n">' + fmt.format(y.balance) + '</td></tr>'; }).join('');
      return head('Натрупана сума', eur(r.balance)) + bar([['Вложено', r.paid, 'var(--net)'], ['Лихва', r.interest, 'var(--contrib)']]) +
        '<table>' + rows([['Вложени пари', eur(r.paid)], ['Спечелена лихва (преди данък)', eur(r.interest)], ['Крайна сума', eur(r.balance), 1]]) + '</table>' +
        '<details><summary>По години</summary><div class="sched"><table><thead><tr><th>Година</th><th class="n">Вложено</th><th class="n">Сума</th></tr></thead><tbody>' + tbl + '</tbody></table></div></details>';
    },
    procent: function (v) {
      var a = num(v.a), b = num(v.b), r = S.percent(v.mode, a, b);
      var fmt = new Intl.NumberFormat('bg-BG', { maximumFractionDigits: 2, useGrouping: 'always' }), pct = function (x) { return fmt.format(x) + '%'; };
      var txt = v.mode === 'of' ? fmt.format(a) + '% от ' + fmt.format(b) + ' е' : v.mode === 'share' ? fmt.format(a) + ' е от ' + fmt.format(b) : 'Промяна от ' + fmt.format(a) + ' на ' + fmt.format(b);
      if (r === null) return '<p>Не може да се дели на нула. Въведете друго число.</p>';
      return head(txt, v.mode === 'of' ? fmt.format(r) : (r > 0 && v.mode === 'change' ? '+' : '') + pct(r));
    },
    kalendar: function (v, today) {
      var list = KD.build(+v.year, v.prof || []); api.list = list;
      var t = new Date(); today = today || t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      var dfmt = new Intl.DateTimeFormat('bg-BG', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
      var d = function (s) { return dfmt.format(new Date(s + 'T00:00:00Z')); };
      if (!list.length) return '<p>Изберете поне една отметка.</p>';
      var next = list.filter(function (e) { return e.due >= today; })[0], month = new Intl.DateTimeFormat('bg-BG', { month: 'long', timeZone: 'UTC' }), prev = '';
      return (next ? head('Следващ срок', d(next.due)).replace('class="big"', 'class="big date"') + '<p class="hint"><b>' + esc(next.title) + '</b></p>' : head('За ' + v.year + ' г.', 'Готово')) +
        '<ol class="dates">' + list.map(function (e) {
          var t = new Date(e.due), m = month.format(t) + (t.getUTCFullYear() !== +v.year ? ' ' + t.getUTCFullYear() : ''), h = m !== prev ? '<li class="m">' + m + '</li>' : ''; prev = m;
          return h + '<li' + (e.due < today ? ' class="past"' : '') + '><time datetime="' + e.due + '">' + t.getUTCDate() + '</time><div><b>' + esc(e.title) + '</b><span>' + esc(e.detail) + (e.shifted ? ' По закон е ' + d(e.legal) + ', но денят е почивен.' : '') + '</span></div></li>';
        }).join('') + '</ol>';
    }
  };

  /** Лист от календар за най-близкия срок и следващите три дати. */
  function nextDeadlines(list, today) {
    var f = function (o) { o.timeZone = 'UTC'; return new Intl.DateTimeFormat('bg-BG', o); };
    var n = list[0], d = new Date(n.due), left = Math.round((d - today) / 864e5), same = list.filter(function (x) { return x.due === n.due; });
    var rest = list.filter(function (x) { return x.due > n.due; }).slice(0, 3);
    var when = left === 0 ? 'днес' : left === 1 ? 'утре' : 'след ' + left + ' дни';
    return '<div class="sheet"><span>' + f({ month: 'long' }).format(d) + '</span><b>' + d.getUTCDate() + '</b><small>' + f({ weekday: 'long' }).format(d) + '</small></div>' +
      '<div class="nx"><p class="nx-when">Следващият срок е ' + when + '</p><h2>' + same.map(function (x) { return esc(x.title); }).join(' и ') + '</h2><p>' + esc(n.detail) + '</p></div>' +
      '<ul class="nx-rest">' + rest.map(function (x) { return '<li><b>' + f({ day: 'numeric', month: 'long' }).format(new Date(x.due)) + '</b> ' + esc(x.title) + '</li>'; }).join('') + '</ul>';
  }

  var api = { nextDeadlines: nextDeadlines, R: R, num: num, esc: esc, eur: eur, fmt: fmt };
  if (node) module.exports = api; else root.SmetkoRender = api;
})(this);

/* Сметко: връзка между формите и изчисленията. */
(function () {
  'use strict';
  var KD = window.SmetkoDeadlines;
  var V = window.SmetkoRender, num = V.num, esc = V.esc, R = V.R;
  function $(id) { return document.getElementById(id); }

  function fieldsOf(form) { return Array.prototype.slice.call(form.querySelectorAll('input,select')).filter(function (e) { return e.name || e.id; }); }
  function read(form) {
    var o = {};
    fieldsOf(form).forEach(function (e) {
      var k = e.name || e.id;
      if (e.type === 'radio') { if (e.checked) o[k] = e.value; }
      else if (e.type === 'checkbox') { if (e.name) { o[k] = o[k] || []; if (e.checked) o[k].push(e.value); } else o[k] = e.checked; }
      else o[k] = e.value;
    });
    return o;
  }
  function write(form, o) {
    fieldsOf(form).forEach(function (e) {
      var k = e.name || e.id; if (!(k in o)) return;
      var v = o[k];
      if (e.type === 'radio') e.checked = (e.value === v);
      else if (e.type === 'checkbox') e.checked = e.name ? String(v).split(',').indexOf(e.value) >= 0 : (v === true || v === 'true' || v === '1');
      else if (e.tagName === 'SELECT') { if (Array.prototype.some.call(e.options, function (x) { return x.value === String(v); })) e.value = v; }
      else e.value = String(v).slice(0, 20);
    });
  }
  function toQuery(o) { return Object.keys(o).map(function (k) { var v = Array.isArray(o[k]) ? o[k].join(',') : o[k]; return encodeURIComponent(k) + '=' + encodeURIComponent(v); }).join('&'); }
  function store(key, o) { try { localStorage.setItem('smetko:' + key, JSON.stringify(o)); } catch (e) {} }
  function load(key) { try { return JSON.parse(localStorage.getItem('smetko:' + key) || 'null'); } catch (e) { return null; } }
  function toast(msg) { var t = $('toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); setTimeout(function () { t.classList.remove('on'); }, 1800); }

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Плавно превърта голямото число от старата към новата стойност. */
  function countUp(el, from) {
    if (!el || !/[€%]|лв/.test(el.textContent)) return null;
    var text = el.textContent, m = text.match(/-?[\d\s\u00a0]+(,\d+)?/);
    if (!m) return null;
    var to = Number(m[0].replace(/[\s\u00a0]/g, '').replace(',', '.')); if (reduce || from === null || from === to || !isFinite(from)) return to;
    var pre = text.slice(0, m.index), post = text.slice(m.index + m[0].length), dec = (m[1] || '').length - 1;
    var nf = new Intl.NumberFormat('bg-BG', { minimumFractionDigits: Math.max(0, dec), maximumFractionDigits: Math.max(0, dec), useGrouping: 'always' });
    var t0 = null, dur = 380;
    function step(t) { if (t0 === null) t0 = t; var k = Math.min(1, (t - t0) / dur); k = 1 - Math.pow(1 - k, 3);
      el.textContent = pre + nf.format(from + (to - from) * k) + post; if (k < 1) requestAnimationFrame(step); }
    requestAnimationFrame(step); return to;
  }

  Array.prototype.forEach.call(document.querySelectorAll('form[data-calc]'), function (form) {
    var name = form.getAttribute('data-calc'), out = form.querySelector('[data-out]');
    var q = new URLSearchParams(location.search), fromUrl = {};
    q.forEach(function (v, k) { fromUrl[k] = v; });
    var saved = Object.keys(fromUrl).length ? fromUrl : (form.hasAttribute('data-nostore') ? null : load(name));
    if (saved) write(form, saved);
    var prevBig = null;
    function run() {
      var v = read(form);
      try { out.innerHTML = R[name](v); } catch (e) { out.innerHTML = '<p>Проверете въведените стойности.</p>'; }
      if ($('ics')) $('ics').disabled = !(V.list || []).length;
      prevBig = countUp(out.querySelector('.big'), prevBig);
      if (!form.hasAttribute('data-nostore')) store(name, v);
      if (pill) { var l = out.querySelector('.big-l'), b = out.querySelector('.big'); pill.innerHTML = l && b ? '<span><small>' + esc(l.textContent) + '</small></span><b>' + esc(b.textContent) + '</b>' : ''; }
    }
    var pill = null;
    if (!form.classList.contains('mini')) {
      pill = document.createElement('button'); pill.type = 'button'; pill.className = 'pill off'; pill.title = 'Към резултата';
      document.body.appendChild(pill);
      pill.addEventListener('click', function () { out.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      if ('IntersectionObserver' in window) {
        var seen = new IntersectionObserver(function (en) { pill.classList.toggle('off', en[0].isIntersecting); }, { threshold: 0.15 });
        seen.observe(out);
        window.addEventListener('input', function () { var r = out.getBoundingClientRect(); pill.classList.toggle('off', r.top < window.innerHeight && r.bottom > 0); });
      }
    }
    // клавишите на апарата
    var lcd = form.querySelector('.lcd input'), fresh = true, paper = form.querySelector('.receipt-wrap');
    function reprint() { if (reduce || !paper) return; paper.style.animation = 'none'; void paper.offsetWidth; paper.style.animation = ''; }
    var pad = form.querySelector('.pad');
    if (pad && lcd) pad.addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      var k = b.getAttribute('data-k'), v = fresh ? '' : lcd.value;
      if (k === '=') { fresh = true; run(); reprint(); return; }
      if (k === 'C') v = ''; else if (k === '<') v = lcd.value.slice(0, -1);
      else if (k === ',') { if (v.indexOf(',') < 0) v = (v || '0') + ','; }
      else if (v.replace(/\D/g, '').length < 7) v += k;
      fresh = false; lcd.value = v; lcd.dispatchEvent(new Event('input', { bubbles: true }));
    });
    Array.prototype.forEach.call(form.querySelectorAll('.seg input'), function (r) { r.addEventListener('change', reprint); });
    form.addEventListener('input', run); form.addEventListener('change', run);
    form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
    run();
    var share = form.querySelector('[data-share]');
    if (share) share.addEventListener('click', function () {
      var url = location.origin + location.pathname + '?' + toQuery(read(form));
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ title: document.title, url: url }).catch(function () {}); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Линкът е копиран'); }, function () { prompt('Копирайте линка:', url); });
      else prompt('Копирайте линка:', url);
    });
    var fb = form.querySelector('[data-fb]');
    if (fb) fb.addEventListener('click', function () {
      var url = location.origin + location.pathname + '?' + toQuery(read(form));
      window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url), 'fb', 'width=600,height=520,noopener');
    });
    var pr = form.querySelector('[data-print]'); if (pr) pr.addEventListener('click', function () { window.print(); });
  });

  // търсене и групи в списъка с калкулатори
  Array.prototype.forEach.call(document.querySelectorAll('[data-finder]'), function (box) {
    var inp = box.querySelector('input[type=search]'), items = box.querySelectorAll('.tks li'), empty = box.querySelector('.fempty'), group = '';
    var norm = function (x) { return x.toLowerCase().replace(/[^a-zа-я0-9%]+/g, ' ').trim(); };
    function apply() {
      var words = norm(inp.value).split(' ').filter(Boolean), any = false;
      Array.prototype.forEach.call(items, function (li) {
        var hay = norm(li.getAttribute('data-q') + ' ' + li.textContent);
        var ok = (!group || li.getAttribute('data-g') === group) && words.every(function (w) { return hay.indexOf(w) >= 0; });
        li.hidden = !ok; any = any || ok;
      });
      empty.hidden = any;
    }
    inp.addEventListener('input', apply);
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { var f = box.querySelector('.tks li:not([hidden]) a'); if (f && inp.value.trim()) { ev.preventDefault(); location.href = f.href; } } });
    box.addEventListener('change', function (ev) { if (ev.target.name === 'grp') { group = ev.target.value; apply(); } });
    if (inp.value) apply();
  });

  // начална страница: откъснатият лист от календара показва следващия срок
  var cal = document.querySelector('[data-next]');
  if (cal && KD) {
    var now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    var ups = KD.build(2027, ['self', 'freelance', 'vat', 'et', 'company']).filter(function (x) { return Date.parse(x.due) >= today; });
    if (ups.length) cal.innerHTML = V.nextDeadlines(ups, today); else cal.closest('.cal').remove();
  }

  var menu = document.querySelector('.menu');
  if (menu) {
    document.addEventListener('click', function (ev) { if (menu.open && !menu.contains(ev.target)) menu.open = false; });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
  }

  var ics = $('ics');
  if (ics) ics.addEventListener('click', function () {
    var list = V.list || []; if (!list.length) return;
    var blob = new Blob([KD.toICS(list)], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'danachni-srokove.ics';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('Файлът е изтеглен. Отворете го, за да добавите сроковете.');
  });
})();
