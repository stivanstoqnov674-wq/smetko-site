// Рисува картинките за споделяне (1200×630) от assets/og/pages.json. Пуска се: node tests/og.js
const path = require('path'), fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const root = path.resolve(__dirname, '..'), list = JSON.parse(fs.readFileSync(path.join(root, 'assets/og/pages.json'), 'utf8'));
const font = 'file://' + path.join(root, 'assets/fonts/onest-cyrillic-wght-normal.woff2');
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  for (const it of list) {
    await p.setContent(`<html><head><style>@font-face{font-family:O;src:url(${font})}body{margin:0;width:1200px;height:630px;background:#0a2540;color:#fff;font-family:O,sans-serif;display:flex;flex-direction:column;justify-content:space-between;padding:72px;box-sizing:border-box}
      .l{display:flex;align-items:center;gap:18px;font-size:40px;font-weight:800}.l i{display:grid;place-items:center;width:64px;height:64px;border-radius:16px;background:#ff5c8a;color:#0a2540;font-style:normal}
      h1{font-size:72px;line-height:1.04;margin:0;font-weight:780;letter-spacing:-.02em;max-width:980px}.f{font-size:30px;color:#8fd3ff}</style></head>
      <body><div class="l"><i>€</i>Сметко</div><h1>${it.title}</h1><div class="f">Безплатно · в евро · по ставките за 2027 г.</div></body></html>`, { waitUntil: 'load' });
    await p.waitForTimeout(150);
    await p.screenshot({ path: path.join(root, 'assets/og', it.file), type: 'png' });
  }
  await b.close(); console.log(list.length + ' картинки');
})();
