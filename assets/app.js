/* Сметко: връзка между формите и изчисленията. */
(function () {
  'use strict';
  var S = window.Smetko, KD = window.SmetkoDeadlines;
  var fmt = new Intl.NumberFormat('bg-BG', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
  function eur(x) { return fmt.format(x) + '\u00a0€'; }
  function bgn(x) { return fmt.format(x) + '\u00a0лв.'; }
  function pct(x) { return fmt.format(x) + '%'; }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { return Number(String(v).replace(/\s|\u00a0/g, '').replace(',', '.')) || 0; }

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
      else e.value = v;
    });
  }
  function toQuery(o) { return Object.keys(o).map(function (k) { var v = Array.isArray(o[k]) ? o[k].join(',') : o[k]; return encodeURIComponent(k) + '=' + encodeURIComponent(v); }).join('&'); }
  function store(key, o) { try { localStorage.setItem('smetko:' + key, JSON.stringify(o)); } catch (e) {} }
  function load(key) { try { return JSON.parse(localStorage.getItem('smetko:' + key) || 'null'); } catch (e) { return null; } }
  function toast(msg) { var t = $('toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); setTimeout(function () { t.classList.remove('on'); }, 1800); }

  function rows(list) { return list.map(function (r) { return '<tr' + (r[2] ? ' class="total"' : '') + '><td>' + r[0] + '</td><td class="n">' + r[1] + '</td></tr>'; }).join(''); }
  function head(label, value) { return '<div class="big-l">' + label + '</div><div class="big">' + value + '</div>'; }
  function bar(parts) {
    var total = parts.reduce(function (a, p) { return a + Math.max(0, p[1]); }, 0) || 1;
    return '<div class="bar" role="img" aria-label="' + esc(parts.map(function (p) { return p[0] + ' ' + Math.round(p[1] / total * 100) + '%'; }).join(', ')) + '">' +
      parts.map(function (p) { return '<span style="width:' + (Math.max(0, p[1]) / total * 100).toFixed(2) + '%;background:' + p[2] + '"></span>'; }).join('') + '</div>' +
      '<div class="legend">' + parts.map(function (p) { return '<span><b style="background:' + p[2] + '"></b>' + p[0] + ' ' + Math.round(p[1] / total * 100) + '%</span>'; }).join('') + '</div>';
  }
  function draftNote(p) { return p && p.draft ? '<div class="note">' + esc(p.note) + '</div>' : ''; }

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Плавно превърта голямото число от старата към новата стойност. */
  function countUp(el, from) {
    if (!el) return null;
    var text = el.textContent, m = text.match(/-?[\d\s\u00a0]+(,\d+)?/);
    if (!m) return null;
    var to = num(m[0]); if (reduce || from === null || from === to || !isFinite(from)) return to;
    var pre = text.slice(0, m.index), post = text.slice(m.index + m[0].length), dec = (m[1] || '').length - 1;
    var nf = new Intl.NumberFormat('bg-BG', { minimumFractionDigits: Math.max(0, dec), maximumFractionDigits: Math.max(0, dec), useGrouping: 'always' });
    var t0 = null, dur = 380;
    function step(t) { if (t0 === null) t0 = t; var k = Math.min(1, (t - t0) / dur); k = 1 - Math.pow(1 - k, 3);
      el.textContent = pre + nf.format(from + (to - from) * k) + post; if (k < 1) requestAnimationFrame(step); }
    requestAnimationFrame(step); return to;
  }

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
      var r = S.selfInsurance(num(v.amount), { year: +v.year, withSickness: v.sick === true });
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
        '<p class="hint">' + (year === 2026 ? 'За доходите от 2026 г. облекчението се иска с годишната декларация до 30 април 2027 г. или чрез работодателя.' : 'За 2027 г. може да го ползвате всеки месец чрез работодателя или наведнъж с декларацията през 2028 г.') + '</p>';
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
      var r = S.freelanceTax(num(v.amount), { npr: +v.npr, contributions: num(v.contrib) });
      return head('Годишен данък', eur(r.tax)) +
        bar([['Остават ви', r.net, 'var(--net)'], ['Осигуровки', r.contributions, 'var(--contrib)'], ['Данък', r.tax, 'var(--tax)']]) +
        '<table>' + rows([['Годишен доход', eur(r.income)], ['Признати разходи (' + r.npr + '%)', '−' + eur(r.expenses)],
          ['Осигуровки', '−' + eur(r.contributions)], ['Облагаем доход', eur(r.taxBase)], ['Данък (10%)', eur(r.tax), 1],
          ['Остават ви след осигуровки и данък', eur(r.net), 1], ['Ефективна данъчна ставка', pct(r.effectiveRate)]]) + '</table>';
    },
    dds: function (v) {
      var r = S.vat(num(v.amount), { rate: +v.rate, mode: v.mode });
      return head(v.mode === 'remove' ? 'Сума без ДДС' : 'Сума с ДДС', eur(v.mode === 'remove' ? r.net : r.gross)) +
        '<table>' + rows([['Сума без ДДС', eur(r.net)], ['ДДС (' + r.rate + '%)', eur(r.vat)], ['Сума с ДДС', eur(r.gross), 1]]) + '</table>';
    },
    kredit: function (v) {
      var r = S.loan(num(v.amount), num(v.rate), num(v.months));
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
        ['Работодател, първите ' + r.employerDays + ' дни (70%)', eur(r.employer)], ['Дневно от работодателя', eur(r.employerDaily)],
        ['НОИ, ' + r.noiDays + ' дни (80%' + (r.noiCappedByNet ? ', ограничено до нетното' : '') + ')', eur(r.noi)], ['Дневно от НОИ', eur(r.noiDaily)],
        ['Общо', eur(r.total), 1], ['Разлика спрямо нетната заплата за тези дни', '−' + eur(r.lostVsNet)]]) + '</table>';
    },
    maichinstvo: function (v) {
      var r = S.maternity(num(v.amount), { year: +v.year, daysPerMonth: num(v.dpm) || 21 });
      var lim = { net: 'ограничено до средното нетно възнаграждение', min: 'вдигнато до минималната работна заплата', none: '90% от брутното' }[r.limitedBy];
      return head('Обезщетение за пълен месец (първа година)', eur(r.monthly)) + '<table>' + rows([
        ['Дневно обезщетение (' + lim + ')', eur(r.daily)], ['За месец с ' + (num(v.dpm) || 21) + ' работни дни', eur(r.monthly), 1],
        ['Втора година, без работа', eur(r.secondYear.full) + ' / месец'], ['Втора година, ако се върнете на работа', eur(r.secondYear.working) + ' / месец']]) + '</table>' +
        (r.secondYear.draft ? '<div class="note">Сумите за втората година за 2027 г. (450 € и 337,50 €) са по проекта на бюджета на ДОО.</div>' : '');
    },
    naem: function (v) {
      var r = S.rentTax(num(v.amount), num(v.months));
      return head('Годишен данък', eur(r.tax)) + bar([['Остават ви', r.net, 'var(--net)'], ['Данък', r.tax, 'var(--tax)']]) + '<table>' + rows([
        ['Годишен наем', eur(r.annual)], ['Признати разходи (10%)', '−' + eur(r.expenses)], ['Облагаем доход', eur(r.taxBase)],
        ['Данък (10%)', eur(r.tax), 1], ['Авансово на тримесечие (I–III)', eur(r.quarterlyAdvance)], ['Ефективна ставка', pct(r.effectiveRate)]]) + '</table>';
    },
    spestyavania: function (v) {
      var r = S.savings(num(v.initial), num(v.monthly), num(v.rate), num(v.years));
      var tbl = r.byYear.map(function (y) { return '<tr><td>' + Math.ceil(y.month / 12) + '</td><td class="n">' + fmt.format(y.paid) + '</td><td class="n">' + fmt.format(y.balance) + '</td></tr>'; }).join('');
      return head('Натрупана сума', eur(r.balance)) + bar([['Вложено', r.paid, 'var(--net)'], ['Лихва', r.interest, 'var(--pink)']]) +
        '<table>' + rows([['Вложени пари', eur(r.paid)], ['Спечелена лихва (преди данък)', eur(r.interest)], ['Крайна сума', eur(r.balance), 1]]) + '</table>' +
        '<details><summary>По години</summary><div class="sched"><table><thead><tr><th>Година</th><th class="n">Вложено</th><th class="n">Сума</th></tr></thead><tbody>' + tbl + '</tbody></table></div></details>';
    },
    procent: function (v) {
      var a = num(v.a), b = num(v.b), r = S.percent(v.mode, a, b);
      var txt = v.mode === 'of' ? fmt.format(a) + '% от ' + fmt.format(b) + ' е' : v.mode === 'share' ? fmt.format(a) + ' е от ' + fmt.format(b) : 'Промяна от ' + fmt.format(a) + ' на ' + fmt.format(b);
      return head(txt, v.mode === 'of' ? fmt.format(r) : (r > 0 && v.mode === 'change' ? '+' : '') + pct(r));
    },
    kalendar: function (v) {
      var list = KD.build(+v.year, v.prof || []); window.__smetkoList = list;
      var t = new Date(), today = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      var dfmt = new Intl.DateTimeFormat('bg-BG', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' });
      var d = function (s) { return dfmt.format(new Date(s + 'T00:00:00Z')); };
      var btn = $('ics'); if (btn) btn.disabled = !list.length;
      if (!list.length) return '<p>Изберете поне една отметка.</p>';
      var next = list.filter(function (e) { return e.due >= today; })[0];
      return (next ? head('Следващ срок', d(next.due)) + '<p style="margin:4px 0 14px"><b>' + esc(next.title) + '</b></p>' : '') +
        '<table><thead><tr><th>Краен срок</th><th>Какво</th></tr></thead><tbody>' + list.map(function (e) {
          return '<tr' + (e.due < today ? ' style="opacity:.5"' : '') + '><td class="n" style="text-align:left">' + d(e.due) + (e.shifted ? '<br><small>законово ' + d(e.legal) + '</small>' : '') + '</td><td><b>' + esc(e.title) + '</b><br><small>' + esc(e.detail) + '</small></td></tr>';
        }).join('') + '</tbody></table>';
    }
  };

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

  // търсене в списъка с калкулатори
  Array.prototype.forEach.call(document.querySelectorAll('[data-filter]'), function (inp) {
    var box = inp.closest ? inp.parentNode.parentNode : document, idx = box.querySelector('.index'), empty = box.querySelector('.fempty');
    if (!idx) return;
    var norm = function (x) { return x.toLowerCase().replace(/ё/g, 'е').trim(); };
    inp.addEventListener('input', function () {
      var q = norm(inp.value), any = false;
      Array.prototype.forEach.call(idx.children, function (g) {
        var shown = 0;
        Array.prototype.forEach.call(g.querySelectorAll('a'), function (a) { var ok = !q || norm(a.textContent).indexOf(q) >= 0; a.hidden = !ok; if (ok) shown++; });
        g.hidden = shown === 0; if (shown) any = true;
      });
      if (empty) empty.hidden = any;
    });
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { var f = idx.querySelector('a:not([hidden])'); if (f) { ev.preventDefault(); location.href = f.href; } } });
  });

  // начална страница: следващ срок
  var nd = document.querySelector('[data-next-days]');
  if (nd && KD) {
    var now = new Date(), todayIso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    var all = KD.build(2027, ['self', 'freelance', 'vat', 'et', 'company']).filter(function (x) { return x.due >= todayIso; });
    if (all.length) {
      var n = all[0], diff = Math.round((Date.UTC(+n.due.slice(0, 4), +n.due.slice(5, 7) - 1, +n.due.slice(8, 10)) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
      var df = new Intl.DateTimeFormat('bg-BG', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(n.due + 'T00:00:00Z'));
      nd.innerHTML = (diff === 0 ? 'Днес' : diff + '<small>' + (diff === 1 ? 'ден' : 'дни') + ' до ' + df + '</small>');
      var tt = document.querySelector('[data-next-title]'), ts = document.querySelector('[data-next-sub]');
      if (tt) tt.textContent = n.title; if (ts) ts.textContent = n.detail;
    }
  }

  var ics = $('ics');
  if (ics) ics.addEventListener('click', function () {
    var list = window.__smetkoList || []; if (!list.length) return;
    var blob = new Blob([KD.toICS(list)], { type: 'text/calendar;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'danachni-srokove.ics';
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    toast('Файлът е изтеглен. Отворете го, за да добавите сроковете.');
  });
})();
