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
