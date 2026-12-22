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
