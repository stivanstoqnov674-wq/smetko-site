// Рисува картинките за споделяне (1200×630) и иконите от assets/og/pages.json. Пуска се: node tests/og.js
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(__dirname, '..'), list = JSON.parse(fs.readFileSync(path.join(root, 'assets/og/pages.json'), 'utf8'));
const f = n => 'file://' + path.join(root, 'assets/fonts', n);
const logo = '<svg viewBox="0 0 30 36" width="54" height="65"><path d="M2 1h26v31l-3.25-2.4-3.25 2.4-3.25-2.4L15 34l-3.25-2.4-3.25 2.4-3.25-2.4L2 34z" fill="#fff"/><path d="M7 8h12M7 13h16M7 18h9" stroke="#1f3fd1" stroke-width="2.4" stroke-linecap="round"/><circle cx="21.5" cy="23.5" r="4.2" fill="none" stroke="#e8412f" stroke-width="2.2"/></svg>';
const css = `@font-face{font-family:O;src:url(${f('onest-cyrillic-wght-normal.woff2')})}@font-face{font-family:O;src:url(${f('onest-latin-wght-normal.woff2')});unicode-range:U+0000-00FF,U+20AC,U+2192}@font-face{font-family:M;src:url(${f('jetbrains-mono-cyrillic-wght-normal.woff2')})}@font-face{font-family:M;src:url(${f('jetbrains-mono-latin-wght-normal.woff2')});unicode-range:U+0000-00FF,U+20AC,U+2192}
body{margin:0;width:1200px;height:630px;background:#1f3fd1;color:#fff;font-family:O,sans-serif;position:relative;overflow:hidden}
.l{position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:16px;font-size:44px;font-weight:800;letter-spacing:-.03em}
h1{position:absolute;left:72px;top:230px;width:620px;font-size:76px;line-height:1.02;margin:0;font-weight:820;letter-spacing:-.04em}
.r{width:380px;background:#fff;color:#121a33;padding:28px 28px 46px}
.rw{position:absolute;right:70px;top:70px;transform:rotate(3deg);filter:drop-shadow(0 30px 40px rgba(0,0,0,.3))}.r{--z:12px;-webkit-mask:linear-gradient(#000 0 0) top/100% calc(100% - var(--z)) no-repeat,conic-gradient(from -45deg at bottom,#0000,#000 1deg 90deg,#0000 91deg) bottom/calc(2*var(--z)) var(--z) repeat-x}
.r .h{font-family:M;font-size:15px;color:#68718d;border-bottom:2px dashed #c9cedd;padding-bottom:12px;margin-bottom:18px}
.r .v{font-family:M;font-size:21px;line-height:1.4;font-weight:500;color:#3b4462}.r .big{font-size:54px;font-weight:850;letter-spacing:-.04em;line-height:1.05;margin-top:10px}
.r .d{border-top:2px dashed #c9cedd;margin-top:60px;padding-top:12px;font-family:M;font-size:15px;color:#68718d}
.s{position:absolute;right:92px;top:345px;transform:rotate(-10deg);border:3px solid #e8412f;color:#e8412f;border-radius:10px;padding:6px 12px;font-family:M;font-weight:800;font-size:17px;text-align:center;line-height:1.25}`;
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const it of list) {
    const tmp = path.join(root, 'assets/fonts', '_og.html');
    fs.writeFileSync(tmp, `<html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="l">${logo}сметко</div><h1>${it.title}</h1>
      <div class="rw"><div class="r"><div class="h">сметко · 2027</div>${it.sub.includes("→") ? `<div class="v">${it.sub.split("→")[0].trim()}</div><div class="big">${it.sub.split("→")[1].trim()}</div>` : `<div class="v">${it.sub}</div>`}<div class="d">безплатно · в евро</div></div></div><div class="s">ПРОВЕРЕНО<br>21.12.2026</div></body></html>`);
    await p.goto('file://' + tmp, { waitUntil: 'load' }); fs.unlinkSync(tmp);
    await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(root, 'assets/og', it.file), type: 'png' });
  }
  for (const s of [180, 512]) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<body style="margin:0;width:${s}px;height:${s}px;background:#1f3fd1;display:grid;place-items:center">${logo.replace('width="54" height="65"', `width="${s * .5}" height="${s * .6}"`)}</body>`);
    await p.screenshot({ path: path.join(root, 'assets/og', `icon-${s}.png`) });
  }
  await b.close(); console.log(list.length + ' картинки + 2 икони');
})();
