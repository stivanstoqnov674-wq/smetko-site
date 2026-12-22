// Рисува картинките за споделяне (1200×630) и иконите от assets/og/pages.json. Пуска се: node tests/og.js
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(__dirname, '..'), { date, pages } = JSON.parse(fs.readFileSync(path.join(root, 'assets/og/pages.json'), 'utf8'));
const f = n => 'file://' + path.join(root, 'assets/fonts', n), sprite = fs.readFileSync(path.join(root, 'assets/icons.svg'), 'utf8');
const logo = '<svg viewBox="0 0 30 36" width="50" height="60"><path d="M2 1h26v31l-3.25-2.4-3.25 2.4-3.25-2.4L15 34l-3.25-2.4-3.25 2.4-3.25-2.4L2 34z" fill="#fff"/><path d="M7 8h12M7 13h16M7 18h9" stroke="#1f3fd1" stroke-width="2.4" stroke-linecap="round"/><circle cx="21.5" cy="23.5" r="4.2" fill="none" stroke="#e8412f" stroke-width="2.2"/></svg>';
const lat = 'unicode-range:U+0000-00FF,U+2000-206F,U+20AC,U+2190-2212';
const face = (n, c, l) => `@font-face{font-family:"${n}";font-weight:1 1000;src:url(${f(c)})}@font-face{font-family:"${n}";font-weight:1 1000;src:url(${f(l)});${lat}}`;
const css = face('Sofia', 'sofia-sans-cyr.woff2', 'sofia-sans-latin.woff2') + face('Sofia Cond', 'sofia-sans-extra-condensed-cyr.woff2', 'sofia-sans-extra-condensed-latin.woff2') + face('M', 'mono-cyr.woff2', 'mono-latin.woff2') + `
body{margin:0;width:1200px;height:630px;background:#1f3fd1;color:#fff;font-family:Sofia;position:relative;overflow:hidden}
.l{position:absolute;left:64px;top:48px;display:flex;align-items:center;gap:14px;font:900 54px/1 "Sofia Cond"}
h1{position:absolute;left:64px;top:140px;width:620px;height:430px;display:flex;align-items:flex-end;font:900 124px/.88 "Sofia Cond";margin:0}
.dev{position:absolute;left:730px;top:64px;width:410px;height:270px;background:#ffc62e;border-radius:34px;box-shadow:inset 0 -16px 0 #e09a00,inset 0 3px 0 #ffe08a,0 30px 50px rgba(8,16,60,.4)}
.dev svg{position:absolute;left:125px;top:30px;width:160px;height:160px}.lcd{position:absolute;inset:28px 28px auto;height:166px;border:4px solid #0d1b4a;border-radius:18px;background:#1f3fd1}
.slot{position:absolute;left:20px;right:20px;bottom:30px;height:20px;border-radius:10px;background:#050b26}
.r{--z:11px;position:absolute;left:780px;top:296px;width:310px;height:290px;box-sizing:border-box;background:linear-gradient(rgba(13,27,74,.3),#fff 14px);color:#0d1b4a;padding:34px 26px;-webkit-mask:linear-gradient(#000 0 0) top/100% calc(100% - var(--z)) no-repeat,conic-gradient(from -45deg at bottom,#0000,#000 1deg 90deg,#0000 91deg) bottom/calc(2*var(--z)) var(--z) repeat-x}
.v{font:600 22px/1.3 Sofia;color:#3f4a72}.big{font:900 76px/.9 "Sofia Cond";margin-top:8px}.big.m{font-size:50px}
.s{position:absolute;left:940px;top:510px;transform:rotate(-8deg);border:4px solid #d93a26;color:#d93a26;border-radius:12px;padding:8px 14px 5px;font:900 30px/1 "Sofia Cond";text-align:center}.s small{display:block;font:700 17px/1.3 M}`;
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const it of pages) {
    const [a, c] = it.sub.replace(/(\d) (?=\d{3}|€)/g, '$1\u00a0').split('→').map(x => x.trim()), tmp = path.join(root, 'assets/fonts', '_og.html');
    fs.writeFileSync(tmp, `<html lang="bg"><head><meta charset="utf-8"><style>${css}</style></head><body><div style="display:none">${sprite}</div><div class="l">${logo}сметко</div><h1><span>${it.title}</span></h1>
      <div class="dev"><div class="lcd"></div><svg><use href="#${it.slug || 'zaplata'}"/></svg><div class="slot"></div></div>
      <div class="r"><div class="v">${a}</div>${c ? `<div class="big${c.length > 9 ? ' m' : ''}">${c}</div>` : ''}</div><div class="s">ПРОВЕРЕНО<small>${date}</small></div></body></html>`);
    await p.goto('file://' + tmp, { waitUntil: 'load' }); fs.unlinkSync(tmp);
    await p.evaluate(() => { const h = document.querySelector('h1'), s = h.firstElementChild; let z = 124; while ((s.scrollHeight > 430 || s.offsetWidth > 620 || h.scrollWidth > 620) && z > 50) h.style.fontSize = (z -= 4) + 'px'; });
    await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(root, 'assets/og', it.file), type: 'png' });
  }
  for (const s of [180, 512]) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<body style="margin:0;width:${s}px;height:${s}px;background:#1f3fd1;display:grid;place-items:center">${logo.replace('width="50" height="60"', `width="${s * .5}" height="${s * .6}"`)}</body>`);
    await p.screenshot({ path: path.join(root, 'assets/og', `icon-${s}.png`) });
  }
  await b.close(); console.log(pages.length + ' картинки + 2 икони');
})();
