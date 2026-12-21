#!/usr/bin/env python3
"""Генерира статичния сайт „Сметко“. Пуска се с: python3 build.py
Сменете SITE_URL с истинския домейн преди публикуване."""
import json, os, html, datetime

SITE_URL = os.environ.get("SITE_URL", "https://stivanstoqnov674-wq.github.io/smetko-site")
BRAND = "Сметко"
UPDATED = "21.12.2026"
ROOT = os.path.dirname(os.path.abspath(__file__))
# Вмъква се в <head> след одобрение от AdSense, напр. скрипта с ca-pub-XXXX.
ADS_HEAD = os.environ.get("ADS_HEAD", "")

NAV = [("/zaplata/", "Заплата"), ("/samoosiguryavane/", "Осигуровки"), ("/svobodna-profesia/", "Свободна професия"),
       ("/dds/", "ДДС"), ("/kredit/", "Кредит"), ("/danachen-kalendar/", "Срокове"), ("/shabloni/", "Шаблони"), ("/naruchnici/", "Наръчници")]

SOURCES = {
 "decl": ("Данъчна декларация: срокове (innovires.com)", "https://www.innovires.com/blog/danachna-deklaracia-2026.html"),
 "avans": ("Авансови вноски: правила и срокове (innovires.com)", "https://www.innovires.com/blog/avansovi-vnoski-danak.html"),
 "mrz": ("ПМС № 235/29.10.2026 г. за МРЗ 660 € (обзор: registri.bg)", "https://registri.bg/bg/articles/minimalna-zaplata-i-osiguritelen-tavan-2027/"),
 "vnoski": ("Размер и разпределение на осигурителните вноски 2026 (kik-info.com)", "https://kik-info.com/trz/naruchnik-osiguriavane/v/2026/FISH-I.I.7.1.php"),
 "npr": ("Нормативно признати разходи по чл. 29 ЗДДФЛ (innovires.com)", "https://www.innovires.com/blog/normativno-priznati-razhodi-25-40-60-zddfl.html"),
 "promeni": ("Данъчни промени 2027 (gotovdoc.bg)", "https://gotovdoc.bg/blog/danachni-promeni-2027"),
 "nra": ("Национална агенция за приходите", "https://nra.bg/"),
 "noi": ("Национален осигурителен институт", "https://www.nssi.bg/"),
}

def e(s): return html.escape(s, quote=True)

def page(path, title, desc, body, schema=None, crumbs=None):
    url = SITE_URL + path
    nav = "".join(f'<a href="{h}">{e(t)}</a>' for h, t in NAV)
    crumb_html = ""
    if crumbs:
        crumb_html = '<div class="crumbs"><a href="/">Начало</a> › ' + " › ".join(
            f'<a href="{h}">{e(t)}</a>' if h else e(t) for h, t in crumbs) + "</div>"
    schemas = [schema] if isinstance(schema, dict) else (schema or [])
    ld = "".join(f'<script type="application/ld+json">{json.dumps(s, ensure_ascii=False)}</script>' for s in schemas)
    doc = f"""<!doctype html>
<html lang="bg"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:type" content="website"><meta property="og:url" content="{url}"><meta property="og:locale" content="bg_BG">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/style.css">
{ADS_HEAD}{ld}
</head><body>
<header class="site"><div class="wrap"><a class="logo" href="/">Смет<span>ко</span></a><nav class="main">{nav}</nav></div></header>
<main><div class="wrap">{crumb_html}{body}</div></main>
<footer class="site"><div class="wrap">
<p>{BRAND} е безплатен справочен инструмент. Резултатите са ориентировъчни и не са данъчна или правна консултация. За конкретния си случай проверете в <a href="https://nra.bg/" rel="nofollow">НАП</a> или при счетоводител.</p>
<p><a href="/za-nas/">За нас</a> · <a href="/poveritelnost/">Поверителност</a> · Последна проверка на ставките: {UPDATED}</p>
</div></footer>
<script src="/assets/calc.js"></script><script src="/assets/deadlines.js"></script><script src="/assets/app.js"></script>
</body></html>"""
    out = os.path.join(ROOT, path.strip("/"), "index.html") if path != "/404.html" else os.path.join(ROOT, "404.html")
    if path == "/": out = os.path.join(ROOT, "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f: f.write(relativize(doc, path))
    return path

def relativize(doc, path):
    """Прави вътрешните връзки относителни, за да работи сайтът и в подпапка (напр. GitHub Pages)."""
    import re
    depth = 0 if path in ("/", "/404.html") else path.strip("/").count("/") + 1
    prefix = "../" * depth if depth else "./"
    def fix(m):
        attr, target = m.group(1), m.group(2)
        if target.startswith("//"): return m.group(0)
        rel = prefix + target.lstrip("/")
        return f'{attr}="{rel}"'
    return re.sub(r'(href|src)="(/[^"]*)"', fix, doc)

def faq_block(items):
    h = "<h2>Често задавани въпроси</h2>" + "".join(f"<details><summary>{e(q)}</summary><p>{a}</p></details>" for q, a in items)
    schema = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": html.unescape(a)}} for q, a in items]}
    return h, schema

def app_schema(name, path, desc):
    return {"@context": "https://schema.org", "@type": "WebApplication", "name": name, "url": SITE_URL + path,
            "applicationCategory": "FinanceApplication", "operatingSystem": "Any", "inLanguage": "bg",
            "description": desc, "offers": {"@type": "Offer", "price": "0", "priceCurrency": "EUR"}}

def sources(keys):
    return "<h2>Източници</h2><ul>" + "".join(f'<li><a href="{SOURCES[k][1]}" rel="nofollow">{e(SOURCES[k][0])}</a></li>' for k in keys) + "</ul>"

def related(exclude):
    tiles = [(h, t) for h, t in NAV if h != exclude and h not in ("/naruchnici/", "/shabloni/")]
    return "<h2>Други калкулатори</h2><div class='tiles'>" + "".join(f'<a class="tile" href="{h}"><b>{e(t)}</b></a>' for h, t in tiles) + "</div>"

YEAR_SELECT = '<div><label for="year">Година</label><select id="year"><option value="2027" selected>2027</option><option value="2026">2026</option></select></div>'

pages = []

# ---------- Начало ----------
tiles = [
 ("/zaplata/", "Брутна ↔ нетна заплата", "Колко получавате „на ръка“ и колко струвате на работодателя през 2027 г."),
 ("/samoosiguryavane/", "Осигуровки на самоосигуряващи се", "Месечни вноски за свободни професии, ЕТ и съдружници."),
 ("/svobodna-profesia/", "Данък при свободна професия", "Годишен данък с 25% или 40% нормативно признати разходи."),
 ("/dds/", "ДДС калкулатор", "Добавяне и изваждане на ДДС 20% и 9%, праг за регистрация."),
 ("/kredit/", "Вноска по кредит", "Месечна вноска, обща лихва и погасителен план."),
 ("/danachen-kalendar/", "Данъчен календар 2027", "Всички срокове към НАП за вас, с напомняне в телефона."),
 ("/shabloni/", "Excel шаблон за фрийлансъри", "Бюджет, осигуровки и годишен данък на едно място."),
 ("/naruchnici/", "Наръчници", "Кратки и проверени обяснения за данъци и осигуровки."),
]
body = f"""<h1>Финансови калкулатори в евро за 2027 г.</h1>
<p class="lead">Безплатни калкулатори за заплата, осигуровки, данъци и ДДС по актуалните български ставки. Без регистрация, всичко се смята във вашия браузър.</p>
<div class="tiles">{''.join(f'<a class="tile" href="{h}"><b>{e(t)}</b><span>{e(d)}</span></a>' for h,t,d in tiles)}</div>
<div class="card"><h2 style="margin-top:0">Какво се променя от 1 януари 2027 г.</h2>
<ul><li>Минималната работна заплата става 660 € (3,98 € на час).</li>
<li>Прагът за задължителна регистрация по ДДС се вдига на 60 000 €.</li>
<li>По проекта на бюджета на ДОО максималният осигурителен доход става 2 400 €, а минималният за самоосигуряващи се 660 €.</li>
<li>Ставките на осигуровките и данъкът от 10% остават същите.</li></ul>
<p><a href="/naruchnici/promeni-2027/">Всички промени за 2027 г. →</a></p></div>"""
pages.append(page("/", "Калкулатори за заплата, осигуровки и данъци 2027 | Сметко",
  "Безплатни калкулатори в евро: брутна и нетна заплата, осигуровки, данък при свободна професия, ДДС и кредит по ставките за 2027 г.", body,
  {"@context":"https://schema.org","@type":"WebSite","name":BRAND,"url":SITE_URL,"inLanguage":"bg"}))

# ---------- Заплата ----------
faq_h, faq_s = faq_block([
 ("Колко е нетната заплата при 1 000 € бруто през 2027 г.?", "При 1 000 € бруто работникът плаща 137,80 € осигуровки (13,78%) и 86,22 € данък (10% от 862,20 €). Нетната заплата е 775,98 €."),
 ("Какви осигуровки плаща работникът?", "За родени след 1959 г. и трета категория труд: 6,58% пенсии, 1,4% общо заболяване и майчинство, 0,4% безработица, 2,2% универсален пенсионен фонд и 3,2% здравно осигуряване, общо 13,78%."),
 ("Какво е максималният осигурителен доход?", "Осигуровки се плащат до тавана: 2 300 € за 2026 г. и 2 400 € за 2027 г. по проекта на бюджета на ДОО. Над тавана се плаща само данък."),
 ("Колко струва служителят на работодателя?", "Работодателят плаща още 18,52% плюс вноска за трудова злополука от 0,4% до 1,1% според дейността."),
])
body = f"""<h1>Калкулатор брутна ↔ нетна заплата 2027</h1>
<p class="lead">Въведете брутна или желана нетна заплата. Калкулаторът показва осигуровките, данъка и общия разход за работодателя.</p>
<form class="card" id="f-zaplata"><div class="grid">
<div><label>Изчисли от</label><div class="seg"><label><input type="radio" name="mode" value="gross" checked> Бруто</label><label><input type="radio" name="mode" value="net"> Нето</label></div></div>
<div><label for="amount">Сума (€ на месец)</label><input id="amount" inputmode="decimal" value="1500"></div>
{YEAR_SELECT}
<div><label for="tzpb">Вноска за трудова злополука</label><select id="tzpb"><option value="0.4">0,4%</option><option value="0.5">0,5%</option><option value="0.6">0,6%</option><option value="0.7">0,7%</option><option value="0.8">0,8%</option><option value="0.9">0,9%</option><option value="1">1,0%</option><option value="1.1">1,1%</option></select></div>
</div><div class="result" id="out" aria-live="polite"></div></form>
<h2>Как се изчислява</h2>
<p>Нетна заплата = бруто − осигуровки на работника − данък. Осигуровките са 13,78% от осигурителния доход, който не може да надвишава максималния. Данъкът е 10% от брутото минус осигуровките.</p>
<p>Калкулаторът е за трудов договор, трета категория труд, лица родени след 31.12.1959 г. Не включва данъчни облекчения (например новите облекчения за деца от 2027 г., които се ползват при годишното данъчно облагане).</p>
{faq_h}{sources(['vnoski','mrz','promeni'])}{related('/zaplata/')}"""
pages.append(page("/zaplata/", "Калкулатор нетна заплата 2027 в евро | Сметко",
  "Изчислете нетната заплата от брутната и обратно по ставките за 2027 г.: осигуровки 13,78%, данък 10%, разход за работодателя.", body,
  [app_schema("Калкулатор брутна ↔ нетна заплата", "/zaplata/", "Изчисляване на нетна и брутна заплата в България."), faq_s], [(None, "Заплата")]))

# ---------- Самоосигуряване ----------
faq_h, faq_s = faq_block([
 ("Колко са минималните осигуровки на самоосигуряващо се лице през 2027 г.?", "При минимален осигурителен доход 660 € (по проекта на бюджета на ДОО) и без общо заболяване и майчинство вноските са 27,8%, или 183,48 € на месец."),
 ("Задължително ли е осигуряването за общо заболяване и майчинство?", "Не, то е по избор. Ставката е 3,5% и дава право на болнични и майчинство. С него общата ставка става 31,3%."),
 ("Мога ли сам да избера осигурителния си доход?", "Да, между минималния и максималния осигурителен доход за годината. По-високият доход означава по-високи вноски и по-голяма бъдеща пенсия."),
])
body = f"""<h1>Калкулатор осигуровки за самоосигуряващи се 2027</h1>
<p class="lead">За свободни професии, едноличните търговци и съдружниците, които сами плащат осигуровките си.</p>
<form class="card" id="f-samo"><div class="grid">
<div><label for="amount">Избран осигурителен доход (€ на месец)</label><input id="amount" inputmode="decimal" value="660"></div>
{YEAR_SELECT}
<div><label>&nbsp;</label><div class="seg"><label><input type="checkbox" id="sick"> С общо заболяване и майчинство (3,5%)</label></div></div>
</div><div class="result" id="out" aria-live="polite"></div></form>
<h2>Как се изчислява</h2>
<p>Вноските са 14,8% за фонд „Пенсии“, 5% за универсален пенсионен фонд и 8% здравно осигуряване, общо 27,8%. По желание се добавят 3,5% за общо заболяване и майчинство. Ако въведете доход извън допустимите граници, калкулаторът го коригира автоматично.</p>
{faq_h}{sources(['vnoski','npr','promeni','noi'])}{related('/samoosiguryavane/')}"""
pages.append(page("/samoosiguryavane/", "Осигуровки самоосигуряващи се 2027 калкулатор | Сметко",
  "Месечни осигуровки на самоосигуряващо се лице за 2026 и 2027 г.: пенсии, УПФ, здравно и по избор болнични и майчинство.", body,
  [app_schema("Калкулатор осигуровки на самоосигуряващи се", "/samoosiguryavane/", "Месечни осигуровки за самоосигуряващи се лица."), faq_s], [(None, "Осигуровки")]))

# ---------- Свободна професия ----------
faq_h, faq_s = faq_block([
 ("Какви разходи признава законът при свободна професия?", "25% от дохода за свободни професии и граждански договори, 40% за авторски и лицензионни възнаграждения (чл. 29 ЗДДФЛ). Не е нужно да ги доказвате с документи."),
 ("Какъв е ефективният данък?", "При 25% признати разходи данъкът е около 7,5% от дохода преди осигуровките, а при 40% около 6%."),
 ("Плащат ли се осигуровки върху авторски възнаграждения?", "Авторските и лицензионните възнаграждения не са осигурителен доход за самоосигуряващите се, затова не се дължат вноски върху тях. При съмнение проверете в НАП."),
])
body = f"""<h1>Калкулатор данък при свободна професия</h1>
<p class="lead">Годишен данък за свободни професии, граждански договори и авторски хонорари с нормативно признатите разходи.</p>
<form class="card" id="f-svobodna"><div class="grid">
<div><label for="amount">Годишен доход (€)</label><input id="amount" inputmode="decimal" value="24000"></div>
<div><label for="npr">Признати разходи</label><select id="npr"><option value="25">25% (свободна професия, граждански договор)</option><option value="40">40% (авторски и лицензионни)</option></select></div>
<div><label for="contrib">Внесени осигуровки за годината (€)</label><input id="contrib" inputmode="decimal" value="2201.76"></div>
</div><div class="result" id="out" aria-live="polite"></div></form>
<p>Не знаете осигуровките си? Изчислете ги с <a href="/samoosiguryavane/">калкулатора за самоосигуряващи се</a> (по подразбиране: 660 € × 27,8% × 12 месеца = 2 201,76 €).</p>
<h2>Как се изчислява</h2>
<p>Облагаем доход = доход − признати разходи − осигуровки. Данъкът е 10% от облагаемия доход. Авансовият данък през годината и годишната декларация по чл. 50 ЗДДФЛ се уреждат с НАП.</p>
{faq_h}{sources(['npr','promeni','nra'])}{related('/svobodna-profesia/')}"""
pages.append(page("/svobodna-profesia/", "Данък свободна професия калкулатор 2027 | Сметко",
  "Изчислете годишния данък при свободна професия, граждански договор или авторски хонорар с 25% или 40% признати разходи.", body,
  [app_schema("Калкулатор данък при свободна професия", "/svobodna-profesia/", "Годишен данък при свободна професия в България."), faq_s], [(None, "Свободна професия")]))

# ---------- ДДС ----------
faq_h, faq_s = faq_block([
 ("Кога съм задължен да се регистрирам по ДДС?", "Когато облагаемият ви оборот за календарната година надхвърли прага: 51 130 € за 2026 г., 60 000 € от 1 януари 2027 г., 70 000 € от 2028 г. и 75 000 € от 2029 г. Заявлението се подава до 7 дни след надхвърлянето."),
 ("Как се изважда ДДС от сума?", "Сумата с ДДС се дели на 1,20. Например 120 € с ДДС = 100 € без ДДС и 20 € ДДС."),
 ("За какво се прилага ставка 9%?", "Намалената ставка от 9% се прилага за определени доставки, например настаняване в хотели. Проверете актуалния списък в ЗДДС."),
])
body = f"""<h1>ДДС калкулатор: добавяне и изваждане на ДДС</h1>
<p class="lead">Смятайте сума с ДДС и без ДДС по ставка 20% или 9%.</p>
<form class="card" id="f-dds"><div class="grid">
<div><label>Действие</label><div class="seg"><label><input type="radio" name="mode" value="add" checked> Добави ДДС</label><label><input type="radio" name="mode" value="remove"> Извади ДДС</label></div></div>
<div><label for="amount">Сума (€)</label><input id="amount" inputmode="decimal" value="100"></div>
<div><label for="rate">Ставка</label><select id="rate"><option value="20">20%</option><option value="9">9%</option><option value="0">0%</option></select></div>
</div><div class="result" id="out" aria-live="polite"></div></form>
<h2>Праг за регистрация по ДДС</h2>
<table><thead><tr><th>Година</th><th class="n">Праг на оборота</th></tr></thead><tbody>
<tr><td>2026</td><td class="n">51 130 €</td></tr><tr><td>2027</td><td class="n">60 000 €</td></tr><tr><td>2028</td><td class="n">70 000 €</td></tr><tr><td>2029</td><td class="n">75 000 €</td></tr></tbody></table>
{faq_h}{sources(['promeni','npr','nra'])}{related('/dds/')}"""
pages.append(page("/dds/", "ДДС калкулатор 20% и 9% + праг за регистрация 2027 | Сметко",
  "Добавете или извадете ДДС от сума по ставка 20% или 9%. Праг за задължителна регистрация по ДДС: 60 000 € от 2027 г.", body,
  [app_schema("ДДС калкулатор", "/dds/", "Добавяне и изваждане на ДДС."), faq_s], [(None, "ДДС")]))

# ---------- Кредит ----------
faq_h, faq_s = faq_block([
 ("Как се изчислява месечната вноска?", "Калкулаторът използва равни (анюитетни) вноски: всяка месечна вноска е еднаква, като в началото по-голямата ѝ част е лихва."),
 ("Включени ли са таксите на банката?", "Не. Таксите и застраховките увеличават реалната цена на кредита. Сравнявайте годишния процент на разходите (ГПР), който банката е длъжна да посочи."),
])
body = f"""<h1>Кредитен калкулатор: месечна вноска и погасителен план</h1>
<p class="lead">Изчислете вноската, общата лихва и погасителния план на потребителски или ипотечен кредит.</p>
<form class="card" id="f-kredit"><div class="grid">
<div><label for="amount">Размер на кредита (€)</label><input id="amount" inputmode="decimal" value="10000"></div>
<div><label for="rate">Годишна лихва (%)</label><input id="rate" inputmode="decimal" value="6"></div>
<div><label for="months">Срок (месеци)</label><input id="months" inputmode="numeric" value="60"></div>
</div><div class="result" id="out" aria-live="polite"></div></form>
{faq_h}{related('/kredit/')}"""
pages.append(page("/kredit/", "Кредитен калкулатор в евро: вноска и погасителен план | Сметко",
  "Месечна вноска, обща лихва и погасителен план за кредит в евро. Безплатен калкулатор с равни вноски.", body,
  [app_schema("Кредитен калкулатор", "/kredit/", "Месечна вноска и погасителен план."), faq_s], [(None, "Кредит")]))

# ---------- Данъчен календар ----------
PRODUCT_URL = os.environ.get("PRODUCT_URL", "")
faq_h, faq_s = faq_block([
 ("Какво става, ако срокът е в събота или празник?", "Срокът изтича в първия работен ден след него. Календарът отчита съботите, неделите и официалните празници за 2027 г.; допълнително обявени почивни дни не са включени."),
 ("Как да добавя сроковете в телефона си?", "Натиснете „Изтегли за календара“ и отворете файла. Google Calendar, Apple Calendar и Outlook го приемат и ви напомнят 3 дни преди всеки срок."),
 ("До кога се внасят осигуровките на самоосигуряващите се?", "До 25-о число на месеца, следващ месеца, за който се отнасят."),
])
body = f"""<h1>Данъчен календар 2027: сроковете към НАП за вас</h1>
<p class="lead">Изберете какво се отнася за вас и вижте всички крайни срокове. Изтеглете ги в календара на телефона си с напомняне 3 дни по-рано.</p>
<form class="card" id="f-kalendar"><div class="grid">
<div><label>Аз съм</label>
<div class="seg" style="flex-direction:column;align-items:flex-start">
<label><input type="checkbox" name="prof" value="self" checked> Самоосигуряващ се</label>
<label><input type="checkbox" name="prof" value="freelance" checked> Свободна професия / граждански договори</label>
<label><input type="checkbox" name="prof" value="et"> Едноличен търговец</label>
<label><input type="checkbox" name="prof" value="company"> Фирма (ЕООД, ООД)</label>
<label><input type="checkbox" name="prof" value="vat"> Регистриран по ДДС</label></div></div>
<div><label for="year">Година</label><select id="year"><option value="2027" selected>2027</option></select>
<p><button type="button" id="ics" style="margin-top:12px;padding:12px 16px;font-size:16px;border:0;border-radius:8px;background:var(--brand);color:var(--brand-ink);cursor:pointer">Изтегли за календара (.ics)</button></p></div>
</div><div id="out" aria-live="polite"></div></form>
<div class="note">Календарът е справочен. Някои срокове зависят от вида на дейността (например ЕТ плащат авансов данък по реда на ЗКПО). При съмнение проверете в НАП.</div>
{faq_h}{sources(['decl','avans','nra'])}{related('/danachen-kalendar/')}"""
pages.append(page("/danachen-kalendar/", "Данъчен календар 2027: срокове НАП с напомняне | Сметко",
  "Всички данъчни и осигурителни срокове за 2027 г. според вашата дейност, с изтегляне в Google и Apple календар.", body,
  [app_schema("Данъчен календар", "/danachen-kalendar/", "Персонален календар на данъчните срокове в България."), faq_s], [(None, "Срокове")]))

# ---------- Шаблони (дигитален продукт) ----------
buy = (f'<a class="tile" style="text-align:center;background:var(--brand);color:var(--brand-ink)" href="{PRODUCT_URL}"><b style="color:var(--brand-ink)">Купи за 9,90 €</b><span style="color:var(--brand-ink)">Моментално изтегляне</span></a>'
       if PRODUCT_URL else '<div class="note">Продажбите започват съвсем скоро.</div>')
body = f"""<h1>Excel шаблон: бюджет, осигуровки и данъци на фрийлансър 2027</h1>
<p class="lead">Въвеждате приходите си всеки месец, а шаблонът смята осигуровките, авансовия и годишния данък и колко реално ви остава.</p>
<div class="card"><h2 style="margin-top:0">Какво получавате</h2><ul>
<li>Месечен отчет на приходи, разходи, осигуровки и авансов данък с графика.</li>
<li>Годишна данъчна декларация по чл. 50 ЗДДФЛ: облагаем доход, данък, доплащане или възстановяване.</li>
<li>Предупреждение, когато оборотът наближи прага по ДДС от 60 000 €.</li>
<li>Ставките за 2027 г. са в отделен лист и се сменят с едно число.</li>
<li>Работи в Excel, Google Sheets и LibreOffice.</li></ul>{buy}</div>
<h2>Безплатна алтернатива</h2><p>Ако ви трябва бързо изчисление, ползвайте <a href="/svobodna-profesia/">калкулатора за свободна професия</a> и <a href="/samoosiguryavane/">калкулатора за осигуровки</a>.</p>"""
pages.append(page("/shabloni/", "Excel шаблон за фрийлансъри 2027: осигуровки и данъци | Сметко",
  "Excel шаблон за бюджет, осигуровки и годишен данък на свободна професия в България за 2027 г.", body,
  {"@context":"https://schema.org","@type":"Product","name":"Бюджет, осигуровки и данъци на фрийлансър 2027","description":"Excel шаблон за фрийлансъри в България",
   "offers":{"@type":"Offer","price":"9.90","priceCurrency":"EUR","availability":"https://schema.org/PreOrder"}}, [(None, "Шаблони")]))

# ---------- Наръчници ----------
GUIDES = [
 ("promeni-2027", "Данъци и осигуровки 2027: какво се променя", "Минимална заплата 660 €, праг по ДДС 60 000 €, нови облекчения за деца и осигурителен таван 2 400 €.",
  """<p>От 1 януари 2027 г. влизат в сила няколко промени, които засягат почти всеки работещ. Ето кои са окончателни и кои все още са само в проект.</p>
<h2>Окончателно приети</h2>
<ul><li><b>Минимална работна заплата 660 € на месец</b> (3,98 € на час) с ПМС № 235 от 29.10.2026 г.</li>
<li><b>Праг за регистрация по ДДС 60 000 €</b> (досега 51 130 €), 70 000 € от 2028 г. и 75 000 € от 2029 г.</li>
<li><b>Облекчение за деца</b> чрез приспадане от годишната данъчна основа: 5 000 € за едно дете, 10 000 € за две и 15 000 € за три и повече. При данък 10% това е до 500, 1 000 и 1 500 €.</li>
<li><b>Облекчение за развитие на децата</b> за разходи за здраве, образование, култура и спорт: до 2 000, 4 000 и 6 000 €.</li>
<li>Данъкът върху доходите остава 10%, а ставките на осигуровките не се променят.</li></ul>
<h2>Все още в проект</h2>
<ul><li>Максимален осигурителен доход 2 400 € (досега 2 300 €).</li>
<li>Минимален осигурителен доход за самоосигуряващи се 660 € (досега 620,20 €).</li></ul>
<p>Двете стойности са в бюджета на ДОО за 2027 г. Ще обновим калкулаторите веднага след окончателното им обнародване.</p>
<p>Вижте как промените засягат вас: <a href="/zaplata/">нетна заплата</a>, <a href="/samoosiguryavane/">осигуровки на самоосигуряващи се</a>, <a href="/dds/">ДДС</a>.</p>""", ['mrz','promeni']),
 ("dds-registracia", "Кога трябва да се регистрирам по ДДС", "Прагове 2026–2029, срок от 7 дни и какво се брои в оборота.",
  """<p>Регистрацията по ДДС става задължителна, когато облагаемият ви оборот за текущата календарна година надхвърли законовия праг.</p>
<table><thead><tr><th>Година</th><th class="n">Праг</th></tr></thead><tbody><tr><td>2026</td><td class="n">51 130 €</td></tr><tr><td>2027</td><td class="n">60 000 €</td></tr><tr><td>2028</td><td class="n">70 000 €</td></tr><tr><td>2029</td><td class="n">75 000 €</td></tr></tbody></table>
<h2>Срок</h2><p>Заявлението за регистрация се подава в НАП до 7 дни след надхвърляне на прага. Закъснението се санкционира, затова следете оборота си месечно.</p>
<h2>Изключение от 2027 г.</h2><p>Доставчиците на нови сгради и прилежащите им терени се регистрират задължително, независимо от оборота.</p>
<h2>Доброволна регистрация</h2><p>Може да се регистрирате и под прага, например ако клиентите ви са фирми, които ползват данъчен кредит.</p>
<p>Сметнете суми с и без ДДС с <a href="/dds/">ДДС калкулатора</a>.</p>""", ['promeni','npr','nra']),
 ("svobodna-profesia-danaci", "Как се облага доходът от свободна професия", "Нормативно признати разходи 25% и 40%, осигуровки, ефективна ставка и пример.",
  """<p>Доходът от свободна професия се облага с 10%, но не върху цялата сума. Законът признава част от него като разход, без да е нужно да доказвате разходите с документи.</p>
<h2>Признати разходи</h2><ul><li><b>25%</b> за свободни професии и граждански договори.</li><li><b>40%</b> за авторски и лицензионни възнаграждения и за адвокати.</li></ul>
<h2>Пример</h2><p>Годишен доход 24 000 € при 25% признати разходи и осигуровки 2 201,76 € (минимален доход 660 € през 2027 г.):</p>
<table><tbody><tr><td>Доход</td><td class="n">24 000,00 €</td></tr><tr><td>Признати разходи 25%</td><td class="n">−6 000,00 €</td></tr><tr><td>Осигуровки</td><td class="n">−2 201,76 €</td></tr><tr><td>Облагаем доход</td><td class="n">15 798,24 €</td></tr><tr class="total"><td>Данък 10%</td><td class="n">1 579,82 €</td></tr></tbody></table>
<h2>Осигуровки</h2><p>Самоосигуряващите се плащат 27,8% (31,3% с общо заболяване и майчинство) върху избран доход между минималния и максималния. Изчислете ги с <a href="/samoosiguryavane/">калкулатора</a>.</p>
<p>Изчислете своя случай с <a href="/svobodna-profesia/">калкулатора за свободна професия</a>.</p>""", ['npr','vnoski','nra']),
]
for slug, title, desc, content, src in GUIDES:
    path = f"/naruchnici/{slug}/"
    body = f"<h1>{e(title)}</h1><p class='updated'>Проверено на {UPDATED}</p>{content}{sources(src)}"
    pages.append(page(path, f"{title} | Сметко", desc, body,
      {"@context":"https://schema.org","@type":"Article","headline":title,"inLanguage":"bg","dateModified":"2026-12-21","publisher":{"@type":"Organization","name":BRAND}},
      [("/naruchnici/", "Наръчници"), (None, title)]))
body = "<h1>Наръчници</h1><p class='lead'>Кратки обяснения, проверени по официални източници.</p><div class='tiles'>" + "".join(
    f'<a class="tile" href="/naruchnici/{s}/"><b>{e(t)}</b><span>{e(d)}</span></a>' for s, t, d, _, _ in GUIDES) + "</div>"
pages.append(page("/naruchnici/", "Наръчници за данъци и осигуровки | Сметко", "Кратки и проверени наръчници за данъци, осигуровки и ДДС в България.", body, None, [(None, "Наръчници")]))

# ---------- Служебни ----------
pages.append(page("/za-nas/", "За нас | Сметко", "Какво е Сметко и как проверяваме ставките.",
  f"<h1>За нас</h1><p>{BRAND} е безплатен сайт с финансови калкулатори за България. Ставките се проверяват по официални източници (НАП, НОИ, Държавен вестник) и се обновяват при всяка законова промяна.</p><p>Резултатите са ориентировъчни. За конкретно решение се консултирайте със счетоводител.</p><p>Открихте грешка? Пишете ни и ще я поправим.</p>"))
pages.append(page("/poveritelnost/", "Политика за поверителност | Сметко", "Как Сметко обработва данни и бисквитки.",
  f"""<h1>Политика за поверителност</h1><p class='updated'>В сила от {UPDATED}</p>
<p>Всички изчисления се извършват във вашия браузър. Числата, които въвеждате, не се изпращат и не се съхраняват на наш сървър.</p>
<h2>Реклама и бисквитки</h2><p>Сайтът може да показва реклами чрез Google AdSense. Google и партньорите му използват бисквитки, за да показват реклами според предишните ви посещения на този и други сайтове. Можете да изключите персонализираните реклами в <a href="https://adssettings.google.com/" rel="nofollow">настройките за реклами на Google</a>. Повече информация: <a href="https://policies.google.com/technologies/ads" rel="nofollow">как Google използва бисквитки в рекламите</a>.</p>
<h2>Партньорски връзки</h2><p>Някои връзки може да са партньорски. Ако направите покупка чрез тях, може да получим комисиона без допълнителна цена за вас.</p>
<h2>Вашите права</h2><p>Съгласно GDPR имате право на достъп, корекция и изтриване на лични данни. Ние не събираме лични данни директно.</p>"""))
page("/404.html", "Страницата не е намерена | Сметко", "Страницата не е намерена.",
  "<h1>Страницата не е намерена</h1><p><a href='/'>Към всички калкулатори →</a></p>")

# ---------- sitemap, robots, favicon ----------
today = datetime.date.today().isoformat()
with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
            "".join(f"  <url><loc>{SITE_URL}{p}</loc><lastmod>{today}</lastmod></url>\n" for p in pages) + "</urlset>\n")
with open(os.path.join(ROOT, "robots.txt"), "w") as f:
    f.write(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n")
with open(os.path.join(ROOT, "assets", "favicon.svg"), "w") as f:
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0b6e4f"/><text x="32" y="44" font-size="36" text-anchor="middle" fill="#fff" font-family="Arial" font-weight="700">€</text></svg>')
print(f"Готово: {len(pages)} страници")
