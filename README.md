# Сметко

Безплатни финансови калкулатори в евро за България: заплата, осигуровки, данък при свободна професия, ДДС, кредит и данъчен календар. Статичен сайт без сървър и без бисквитки по подразбиране.

## Структура

- `assets/calc.js`: всички формули (чисти функции, с тестове).
- `assets/deadlines.js`: данъчен календар и iCalendar файл.
- `assets/app.js`: връзка между формите и формулите.
- `build.py`: генерира всички HTML страници, `sitemap.xml` и `robots.txt`.
- `tests/`: тестове на формулите (`node tests/calc.test.js`, `node tests/deadlines.test.js`) и `tests/og.js`, който рисува картинките за споделяне с Playwright.
- `assets/fonts/`: шрифтът Onest (SIL Open Font License), качен на сайта, без връзка към Google Fonts.

## Обновяване

```sh
SITE_URL=https://вашият-домейн python3 build.py
node tests/calc.test.js && node tests/deadlines.test.js
```

Ставките по години са в `YEARS` в `assets/calc.js`. Стойностите с `draft: true` са от проектобюджета и се проверяват при обнародване.

Променливи на `build.py`: `SITE_URL` (домейн), `ADS_HEAD` (кодът на AdSense за `<head>`), `PRODUCT_URL` (линк за покупка на шаблона).

## Публикуване

Статичен сайт: публикува се директно от корена на хранилището (Cloudflare Pages или GitHub Pages), без команда за build.
