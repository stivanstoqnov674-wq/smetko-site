#!/usr/bin/env python3
"""Генерира статичния сайт „Сметко“: python3 build.py
Променливи: SITE_URL (адрес на сайта), ADS_HEAD (код на AdSense за <head>), PRODUCT_URL (линк за покупка на шаблона)."""
import json, subprocess, os, re, html, datetime

SITE_URL = os.environ.get("SITE_URL", "https://stivanstoqnov674-wq.github.io/smetko-site").rstrip("/")
ADS_HEAD = os.environ.get("ADS_HEAD", "")
PRODUCT_URL = os.environ.get("PRODUCT_URL", "")
BRAND = "Сметко"
UPDATED = "21.12.2026"
UPDATED_ISO = "2026-12-21"
ROOT = os.path.dirname(os.path.abspath(__file__))
e = lambda s: html.escape(s, quote=True)
LOGO = ('<svg viewBox="0 0 30 36" aria-hidden="true"><path d="M2 1h26v31l-3.25-2.4-3.25 2.4-3.25-2.4L15 34l-3.25-2.4-3.25 2.4-3.25-2.4L2 34z" fill="#fff"/>'
        '<path d="M7 8h12M7 13h16M7 18h9" stroke="#1f3fd1" stroke-width="2.4" stroke-linecap="round"/><circle cx="21.5" cy="23.5" r="4.2" fill="none" stroke="#e8412f" stroke-width="2.2"/></svg>')
STAMP = '<div class="stamp" aria-hidden="true">ПРОВЕРЕНО<br>21.12.2026</div>'
CHECK_ICON = '<svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><rect x="2" y="2" width="24" height="24" rx="6" stroke="currentColor" stroke-width="2" transform="rotate(-8 14 14)"/><path d="M8.5 14.5l3.5 3.5 7.5-8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'

SOURCES = {
 "mrz": ("Минимална заплата и осигурителен таван 2027 (registri.bg)", "https://registri.bg/bg/articles/minimalna-zaplata-i-osiguritelen-tavan-2027/"),
 "vnoski": ("Размер и разпределение на осигурителните вноски 2026 (kik-info.com)", "https://kik-info.com/trz/naruchnik-osiguriavane/v/2026/FISH-I.I.7.1.php"),
 "npr": ("Нормативно признати разходи по чл. 29 ЗДДФЛ (innovires.com)", "https://www.innovires.com/blog/normativno-priznati-razhodi-25-40-60-zddfl.html"),
 "promeni": ("Данъчни промени 2027 (gotovdoc.bg)", "https://gotovdoc.bg/blog/danachni-promeni-2027"),
 "decl": ("Данъчна декларация: срокове (innovires.com)", "https://www.innovires.com/blog/danachna-deklaracia-2026.html"),
 "avans": ("Авансови вноски: правила и срокове (innovires.com)", "https://www.innovires.com/blog/avansovi-vnoski-danak.html"),
 "bolnichni": ("Болнични: обезщетение за временна неработоспособност (innovires.com)", "https://www.innovires.com/blog/bolnichni-obezshtetenie-vremenna-nerabotosposobnost.html"),
 "maichinstvo": ("Майчинство: обезщетения при бременност и раждане (innovires.com)", "https://www.innovires.com/blog/maychinstvo-obezshtetenie-bremennost-razhdane.html"),
 "naem": ("Данък върху доходите от наем (innovires.com)", "https://www.innovires.com/blog/danak-naem.html"),
 "nra": ("Национална агенция за приходите", "https://nra.bg/"),
 "noi": ("Национален осигурителен институт", "https://www.nssi.bg/"),
}

def year_select(): return '<div><label for="year">Година</label><select id="year"><option value="2027" selected>2027</option><option value="2026">2026</option></select></div>'
def seg(name, opts, checked):
    return '<div class="seg" role="radiogroup">' + "".join(
        f'<label><input type="radio" name="{name}" value="{v}"{" checked" if v == checked else ""}>{e(t)}</label>' for v, t in opts) + "</div>"
def money(id_, label, val, hint="", eur=True):
    inp = f'<input id="{id_}" inputmode="decimal" autocomplete="off" value="{val}">'
    return f'<div><label for="{id_}">{e(label)}</label>' + (f'<div class="money">{inp}</div>' if eur else inp) + (f'<div class="hint">{hint}</div>' if hint else "") + "</div>"
def plain(id_, label, val, hint=""): return money(id_, label, val, hint, eur=False)

# ---------- готови сметки за заплата ----------
AMOUNTS = [660] + list(range(700, 3001, 50)) + list(range(3100, 5001, 100))
_js = "const S=require('./assets/calc.js');console.log(JSON.stringify(%s.map(g=>{const a=S.grossToNet(g,{year:2027,tzpb:0.4}),b=S.grossToNet(g,{year:2026,tzpb:0.4});return {g,net:a.net,c:a.employeeContrib,tax:a.tax,er:a.employerContrib,total:a.totalCost,net26:b.net}})))" % json.dumps(AMOUNTS)
SAL = json.loads(subprocess.run(["node", "-e", _js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
def eur(x, d=2):
    s = f"{x:,.{d}f}".replace(",", "\u00a0").replace(".", ",")
    return s + "\u00a0€"
POPULAR = [800, 1000, 1200, 1500, 2000, 2500, 3000]
def popular_html():
    return ('<div class="promo"><b>Готови сметки</b><p>' + " ".join(f'<a class="chip" href="/zaplata/{g}-evro-bruto/">{g} €</a>' for g in POPULAR) +
            ' <a class="chip" href="/zaplata/tablica/">Цялата таблица →</a></p></div>')
PROMO = ('<div class="promo"><b>Цялата година наведнъж</b><p>Excel шаблонът смята осигуровките, авансовия данък и годишната декларация от месечните ви приходи. '
         '<a href="/shabloni/">Вижте шаблона за 9,90 € →</a></p></div>')
# ---------- калкулатори ----------
CALCS = [
 dict(slug="zaplata", calc="zaplata", group="Заплата и работа", nav="Заплата", short="Нетна заплата",
  ex="1 500 € бруто → 1 163,97 € на ръка",
  title="Калкулатор нетна заплата 2027 в евро", h1="Колко ще получите на\u00a0ръка",
  lead="Въведете брутната заплата от договора или сумата, която искате да получавате. Ще видите осигуровките, данъка и колко струвате на работодателя.",
  desc="Калкулатор нетна заплата за 2027 г. в евро: от бруто към нето и обратно, с осигуровките (13,78%), данъка (10%) и разхода за работодателя.",
  fields=f'<div><span class="lbl">Знам</span>{seg("mode", [("gross","Брутната заплата"),("net","Нетната заплата")], "gross")}</div>' + money("amount","Сума на месец","1500") + year_select() +
   '<div><label for="tzpb">Вноска за трудова злополука</label><select id="tzpb">' + "".join(f'<option value="{v}">{str(v).replace(".", ",")}%</option>' for v in (0.4,0.5,0.6,0.7,0.8,0.9,1.0,1.1)) + '</select><div class="hint">Определя се от дейността на фирмата. Променя само разхода на работодателя, не вашата заплата.</div></div>',
  how='<div class="formula">нето = бруто − осигуровки (13,78%) − данък<br>данък = (бруто − осигуровки) × 10%</div><p>Осигуровките се смятат до максималния осигурителен доход: 2 300 € през 2026 г. и 2 400 € през 2027 г. (по проекта на бюджета на ДОО). Над тази граница плащате само данък.</p><p>Сметката е за трудов договор, трета категория труд и родени след 1959 г. Облекченията за деца от 2027 г. не намаляват месечната заплата, а се ползват с годишната декларация.</p>',
  faq=[("Колко е нетната заплата при 1 000 € бруто през 2027 г.?","775,98 €. От брутото се удържат 137,80 € осигуровки и 86,22 € данък."),
       ("Какви осигуровки плаща работникът?","Общо 13,78%: 6,58% за пенсия, 1,4% за болнични и майчинство, 0,4% за безработица, 2,2% за универсален пенсионен фонд и 3,2% здравни."),
       ("Колко струва служителят на фирмата?","Брутната заплата плюс още 18,52% осигуровки и между 0,4% и 1,1% за трудова злополука."),
       ("Защо при висока заплата осигуровките спират да растат?","Защото се плащат най-много върху 2 400 € на месец (през 2027 г. по проекта на бюджета). Върху остатъка се дължи само данък.")],
  src=["vnoski","mrz","promeni"]),
 dict(slug="samoosiguryavane", calc="samo", group="Заплата и работа", nav="Осигуровки", short="Осигуровки на самоосигуряващи се",
  ex="минимум 183,48 € на месец през 2027 г.",
  title="Осигуровки на самоосигуряващи се 2027: калкулатор", h1="Осигуровки на самоосигуряващи се",
  lead="За фрийлансъри, еднолични търговци и управители, които сами си плащат осигуровките. Изберете дохода, върху който се осигурявате.",
  desc="Колко са месечните осигуровки на самоосигуряващо се лице през 2026 и 2027 г.: пенсия, УПФ, здравни и по желание болнични.",
  fields=money("amount","Осигурителен доход на месец","660") + year_select() + '<label class="check"><input type="checkbox" id="sick"> Искам право на болнични и майчинство (+3,5%)</label>',
  how='<div class="formula">вноски = доход × (14,8% + 5% + 8%) = доход × 27,8%<br>с болнични и майчинство: доход × 31,3%</div><p>Доходът се избира между минималния и максималния за годината. По-висок доход означава по-големи вноски сега и по-висока пенсия после. Ако въведете сума извън границите, калкулаторът я поправя сам.</p>',
  faq=[("Колко са минималните осигуровки през 2027 г.?","183,48 € на месец, при минимален доход 660 € (по проекта на бюджета на ДОО) и без болнични."),
       ("Трябва ли да се осигурявам за болнични?","Не е задължително. Струва още 3,5%, но без него нямате право на болнични и майчинство от НОИ."),
       ("До кога се плащат?","До 25-о число на следващия месец. Вижте всички дати в данъчния календар.")],
  src=["vnoski","npr","promeni","noi"]),
 dict(slug="svobodna-profesia", calc="svobodna", group="Данъци", nav="Свободна професия", short="Данък при свободна професия",
  ex="24 000 € годишно → 1 579,82 € данък",
  title="Данък свободна професия 2027: калкулатор", h1="Колко данък ще платите като фрийлансър",
  lead="За свободни професии, граждански договори и авторски хонорари. Законът приспада част от дохода като разход, без да събирате фактури.",
  desc="Годишен данък при свободна професия, граждански договор или авторски хонорар с 25% или 40% признати разходи за 2027 г.",
  fields=money("amount","Доход за годината","24000") + '<div><label for="npr">Вид доход</label><select id="npr"><option value="25">Свободна професия, граждански договор (25%)</option><option value="40">Авторски и лицензионни (40%)</option></select></div>' +
   money("contrib","Платени осигуровки за годината","2201.76", 'Не знаете колко са? <a href="/samoosiguryavane/">Сметнете ги тук</a>. Попълнили сме минималните за 2027 г.'),
  how='<div class="formula">облагаем доход = доход − признати разходи − осигуровки<br>данък = облагаем доход × 10%</div><p>Признатите разходи са 25% или 40% от дохода. През годината плащате авансов данък за първите три тримесечия, а с годишната декларация до 30 април изравнявате сметката.</p>',
  faq=[("Колко данък плащам реално?","Около 7,5% от дохода при 25% разходи и около 6% при 40%, още преди да приспаднете осигуровките."),
       ("Има ли отстъпка, ако платя по-рано?","Да. 5% от данъка (до 255,65 €), ако подадете декларацията онлайн и платите до 31 март."),
       ("Трябват ли ми фактури за разходите?","Не. 25% или 40% се признават автоматично.")],
  src=["npr","decl","promeni"]),
 dict(slug="naem", calc="naem", group="Данъци", nav="Наем", short="Данък върху наем",
  ex="600 € на месец → 648 € данък за годината",
  title="Данък върху наем 2027: калкулатор", h1="Данък върху наема",
  lead="Отдавате жилище или офис? Вижте колко данък дължите за годината и колко да внасяте всяко тримесечие.",
  desc="Калкулатор за данък върху наем на физическо лице: 10% признати разходи и 10% данък, ефективно 9%, с авансовите вноски.",
  fields=money("amount","Наем на месец","600") + plain("months","Колко месеца е отдаден имотът","12"),
  how='<div class="formula">данък = наем × 90% × 10% = 9% от наема</div><p>Авансовият данък се плаща до 30 април, 31 юли и 31 октомври. За последното тримесечие аванс няма: разликата се урежда с годишната декларация. Краткосрочното отдаване (например през Airbnb) се облага по други правила.</p>',
  faq=[("Колко е данъкът при наем 500 € на месец?","540 € за година: от 6 000 € се приспадат 600 € разходи и върху 5 400 € се плаща 10%."),
       ("Ако не съм внасял аванси, какво става?","Дължите целия данък с декларацията, но НАП може да начисли лихва за закъснелите аванси.")],
  src=["naem","decl","nra"]),
 dict(slug="dds", calc="dds", group="Данъци", nav="ДДС", short="ДДС калкулатор",
  ex="100 € → 120 € с ДДС",
  title="ДДС калкулатор 20% и 9% и праг за регистрация 2027", h1="ДДС калкулатор",
  lead="Добавете ДДС към цена или го извадете от сума. Отдолу е и прагът, над който регистрацията е задължителна.",
  desc="Добавете или извадете ДДС от сума по ставка 20% или 9%. Праг за задължителна регистрация по ДДС: 60 000 € от 2027 г.",
  fields=f'<div><span class="lbl">Искам да</span>{seg("mode", [("add","Добавя ДДС"),("remove","Извадя ДДС")], "add")}</div>' + money("amount","Сума","100") +
   '<div><label for="rate">Ставка</label><select id="rate"><option value="20">20% (основна)</option><option value="9">9% (настаняване и др.)</option><option value="0">0%</option></select></div>',
  how='<div class="formula">с ДДС = сума × 1,20<br>без ДДС = сума ÷ 1,20</div><h3>Праг за регистрация</h3><table><thead><tr><th>Година</th><th class="n">Оборот над</th></tr></thead><tbody><tr><td>2026</td><td class="n">51 130 €</td></tr><tr><td>2027</td><td class="n">60 000 €</td></tr><tr><td>2028</td><td class="n">70 000 €</td></tr><tr><td>2029</td><td class="n">75 000 €</td></tr></tbody></table>',
  faq=[("Кога трябва да се регистрирам по ДДС?","Когато оборотът ви от началото на годината мине 60 000 € (от 2027 г.). Имате 7 дни да подадете заявление в НАП."),
       ("Защо за изваждане се дели, а не се вади 20%?","Защото ДДС е 20% от цената без данък. 120 € минус 20% са 96 €, а правилният отговор е 100 €.")],
  src=["promeni","nra"]),
 dict(slug="bolnichni", calc="bolnichni", group="Заплата и работа", nav="Болнични", short="Болнични",
  ex="7 дни при 1 500 € заплата → 377,15 €",
  title="Калкулатор болнични 2027: колко плащат фирмата и НОИ", h1="Колко ще получите за болничните",
  lead="Първите два дни плаща работодателят, след това НОИ. Въведете средната си заплата и колко работни дни сте в болнични.",
  desc="Калкулатор болнични: 70% от работодателя за първите 2 дни и 80% от НОИ от третия ден, но не повече от нетната заплата.",
  fields=money("amount","Средна брутна заплата","1500", "За последните 18 месеца.") + plain("days","Работни дни в болничен","7") +
   year_select() + plain("dpm","Работни дни в месеца","21"),
  how='<div class="formula">дни 1–2: дневна заплата × 70% (плаща работодателят)<br>от ден 3: дневен осигурителен доход × 80%, но не повече от дневното нето (плаща НОИ)</div><p>За да ви плати НОИ, трябва да имате поне 6 месеца осигуровки за болнични и майчинство. Сметката е ориентировъчна: НОИ ползва точните ви доходи за всеки от последните 18 месеца.</p>',
  faq=[("Колко ще получа за седмица болничен при заплата 1 500 €?","Около 377 €: 100 € от работодателя за първите 2 дни и 277 € от НОИ за следващите 5."),
       ("Защо НОИ плаща по-малко от 80%?","Обезщетението не може да е повече от нетната ви заплата за деня. При средни заплати това ограничение често се прилага."),
       ("Кога НОИ не плаща?","Ако нямате 6 месеца осигуровки за болнични. Изключение има при трудова злополука и за ненавършили 18 г.")],
  src=["bolnichni","noi"]),
 dict(slug="maichinstvo", calc="maichinstvo", group="Заплата и работа", nav="Майчинство", short="Майчинство",
  ex="при 1 500 € заплата → около 1 164 € на месец",
  title="Калкулатор майчинство 2027: първа и втора година", h1="Колко ще получавате по майчинство",
  lead="Първите 410 дни НОИ плаща процент от заплатата ви. През втората година сумата е еднаква за всички.",
  desc="Калкулатор майчинство 2027: 90% от средното бруто за 24 месеца, ограничено до нетното, и 450 € през втората година.",
  fields=money("amount","Средна брутна заплата","1500", "За последните 24 месеца.") + year_select() + plain("dpm","Работни дни в месеца","21"),
  how='<div class="formula">дневно = средно дневно бруто × 90%<br>но не повече от дневното нето и не по-малко от минималната дневна заплата</div><p>Нужни са 12 месеца осигуровки за болнични и майчинство. През втората година сумата е 398,81 € на месец за 2026 г. и 450 € за 2027 г. (по проекта на бюджета на ДОО), а ако се върнете на работа, получавате 75% от нея.</p>',
  faq=[("Колко е майчинството при заплата 1 500 €?","Около 55 € на ден, или около 1 164 € за месец с 21 работни дни. Практически колкото нетната заплата."),
       ("Колко е втората година през 2027 г.?","450 € на месец или 337,50 €, ако се върнете на работа (по проекта на бюджета на ДОО).")],
  src=["maichinstvo","noi","promeni"]),
 dict(slug="kredit", calc="kredit", group="Пари", nav="Кредит", short="Вноска по кредит",
  ex="10 000 € за 5 години при 6% → 193,33 € на месец",
  title="Кредитен калкулатор в евро: вноска и погасителен план", h1="Каква ще е вноската по кредита",
  lead="Въведете сумата, лихвата и срока. Ще видите месечната вноска, колко лихва ще платите общо и целия погасителен план.",
  desc="Кредитен калкулатор в евро: месечна вноска, обща лихва и погасителен план с равни вноски.",
  fields=money("amount","Сума на кредита","10000") + plain("rate","Годишна лихва, %","6") + plain("months","Срок в месеци","60", "20 години са 240 месеца."),
  how='<div class="formula">вноска = сума × r ÷ (1 − (1 + r)^−n)<br>r = годишна лихва ÷ 12, n = брой месеци</div><p>Вноските са равни, но в началото по-голямата част от тях е лихва. Таксите и застраховките не са включени, затова сравнявайте банките и по ГПР (годишния процент на разходите).</p>',
  faq=[("Как да платя по-малко лихва?","С по-кратък срок или с предсрочни погасявания. Дори една допълнителна вноска годишно съкращава кредита."),
       ("Каква е разликата между лихва и ГПР?","ГПР включва и таксите, затова показва истинската цена на кредита.")], src=[]),
 dict(slug="spestyavania", calc="spestyavania", group="Пари", nav="Спестявания", short="Спестявания",
  ex="1 000 € + 100 € на месец, 10 г. при 4% → 16 215,81 €",
  title="Калкулатор за спестявания и сложна лихва", h1="Колко ще спестите",
  lead="Начална сума, месечна вноска и очаквана доходност. Вижте как лихвата върху лихвата прави разлика с годините.",
  desc="Калкулатор за сложна лихва: начална сума, месечни вноски, доходност и срок, с таблица по години.",
  fields=money("initial","Начална сума","1000") + money("monthly","Всеки месец добавям","100") + plain("rate","Годишна доходност, %","4") + plain("years","За колко години","10"),
  how='<p>Лихвата се добавя всеки месец и следващия месец носи лихва и тя. Сумата е преди данъци и такси. Доходността на инвестициите не е гарантирана и може да е отрицателна.</p>',
  faq=[("Какво е сложна лихва?","Лихва, която се начислява и върху вече спечелената лихва, не само върху вложените пари.")], src=[]),
 dict(slug="leva-evro", calc="evro", group="Пари", nav="Лева ↔ евро", short="Лева в евро",
  ex="1 000 лв. → 511,29 €",
  title="Лева в евро по курс 1,95583: калкулатор", h1="Лева в евро и обратно",
  lead="За стари договори, наеми и цени в лева. Курсът е фиксиран и не се променя.",
  desc="Превалутирайте лева в евро и евро в лева по фиксирания курс 1,95583.",
  fields=f'<div><span class="lbl">Посока</span>{seg("mode", [("bgn2eur","Лева → евро"),("eur2bgn","Евро → лева")], "bgn2eur")}</div>' + plain("amount","Сума","1000"),
  how='<div class="formula">евро = лева ÷ 1,95583</div><p>България плаща в евро от 1 януари 2026 г. Резултатът се закръгля до цент.</p>',
  faq=[("Колко евро са 1 000 лева?","511,29 €."),("Колко лева е 1 евро?","1,95583 лв.")], src=[]),
 dict(slug="procent", calc="procent", group="Пари", nav="Проценти", short="Проценти",
  ex="20% от 150 → 30",
  title="Процентен калкулатор онлайн", h1="Процентен калкулатор",
  lead="Процент от число, какъв дял е едно число от друго и с колко процента се е променила цена.",
  desc="Процентен калкулатор: процент от число, дял в проценти и процентна промяна между две стойности.",
  fields=f'<div><span class="lbl">Какво търсите</span>{seg("mode", [("of","% от число"),("share","Дял"),("change","Промяна")], "of")}</div>' + plain("a","Първо число","20") + plain("b","Второ число","150"),
  how='<div class="formula">% от число = a ÷ 100 × b<br>дял = a ÷ b × 100<br>промяна = (b − a) ÷ a × 100</div>', faq=[], src=[]),
]
CAL = dict(slug="danachen-kalendar", group="Данъци", nav="Срокове", short="Данъчен календар 2027", ex="всички срокове към НАП в телефона ви")
TEMPLATE = dict(slug="shabloni", nav="Шаблони")
NAV = [("/zaplata/", "Заплата"), ("/bolnichni/", "Болнични"), ("/svobodna-profesia/", "Данъци"), ("/danachen-kalendar/", "Срокове"),
       ("/kalkulatori/", "Всички калкулатори"), ("/naruchnici/", "Наръчници")]

# ---------- наръчници ----------
GUIDES = [
 ("promeni-2027", "Данъци и осигуровки 2027: какво се променя", "Минимална заплата 660 €, праг по ДДС 60 000 €, облекчения за деца и осигурителен таван 2 400 €.",
  """<p>От 1 януари 2027 г. влизат в сила промени, които засягат почти всеки работещ. Ето кои са окончателни и кои още са в проект.</p>
<h2>Окончателно приети</h2><ul><li><b>Минимална работна заплата 660 € на месец</b> (3,98 € на час) с ПМС № 235 от 29.10.2026 г.</li>
<li><b>Праг за регистрация по ДДС 60 000 €</b> (досега 51 130 €), 70 000 € от 2028 г. и 75 000 € от 2029 г.</li>
<li><b>Облекчение за деца</b> чрез приспадане от годишната данъчна основа: 5 000 € за едно дете, 10 000 € за две, 15 000 € за три и повече. При данък 10% това е до 500, 1 000 и 1 500 €.</li>
<li><b>Облекчение за развитие на децата</b> за разходи за здраве, образование, култура и спорт: до 2 000, 4 000 и 6 000 €.</li>
<li>Данъкът върху доходите остава 10%, а ставките на осигуровките не се променят.</li></ul>
<h2>Все още в проект</h2><ul><li>Максимален осигурителен доход 2 400 € (досега 2 300 €).</li><li>Минимален осигурителен доход за самоосигуряващи се 660 € (досега 620,20 €).</li>
<li>Майчинство през втората година 450 € на месец (досега 398,81 €).</li></ul>
<p>Обновяваме калкулаторите веднага след окончателното обнародване. Вижте как промените засягат вас: <a href="/zaplata/">нетна заплата</a>, <a href="/samoosiguryavane/">осигуровки</a>, <a href="/maichinstvo/">майчинство</a>.</p>""", ["mrz","promeni","maichinstvo"]),
 ("bolnichni-2027", "Болнични 2027: кой плаща и колко", "Първите 2 дни плаща работодателят, след това НОИ. Пример с изчисление.",
  """<p>При болничен заради общо заболяване получавате обезщетение, а не заплата. То идва от два източника.</p>
<h2>Кой плаща</h2><ul><li><b>Работодателят</b>: първите 2 работни дни, по 70% от средното дневно брутно възнаграждение.</li>
<li><b>НОИ</b>: от третия работен ден, по 80% от средния дневен осигурителен доход за последните 18 месеца, но не повече от средното дневно нетно възнаграждение.</li></ul>
<h2>Пример</h2><p>Заплата 1 500 € бруто, 7 работни дни болничен, 21 работни дни в месеца:</p>
<table><tbody><tr><td>Работодател, 2 дни × 50,00 €</td><td class="n">100,00 €</td></tr><tr><td>НОИ, 5 дни × 55,43 € (ограничено до нетното)</td><td class="n">277,15 €</td></tr><tr class="total"><td>Общо</td><td class="n">377,15 €</td></tr></tbody></table>
<h2>Условие</h2><p>Нужни са поне 6 месеца осигуровки за общо заболяване и майчинство. Те не трябва да са последователни или при един работодател.</p>
<p>Сметнете своя случай с <a href="/bolnichni/">калкулатора за болнични</a>.</p>""", ["bolnichni","noi"]),
 ("maichinstvo-2027", "Майчинство 2027: колко се получава", "410 дни по 90% от брутното, ограничено до нетното, и 450 € през втората година.",
  """<p>Майчинството се състои от два периода с различни правила.</p>
<h2>Първите 410 дни</h2><p>НОИ плаща 90% от средното дневно брутно възнаграждение за последните 24 месеца. Сумата не може да е повече от средното дневно нетно възнаграждение и не може да е под минималната дневна заплата. Нужни са 12 месеца осигуровки за общо заболяване и майчинство.</p>
<h2>Втората година</h2><p>До 2-годишна възраст на детето сумата е фиксирана: 398,81 € на месец през 2026 г. и 450 € през 2027 г. по проекта на бюджета на ДОО. Ако майката се върне на работа, получава 337,50 € (75%) през 2027 г.</p>
<p>Сметнете своята сума с <a href="/maichinstvo/">калкулатора за майчинство</a>.</p>""", ["maichinstvo","promeni","noi"]),
 ("svobodna-profesia-danaci", "Как се облага доходът от свободна професия", "Признати разходи 25% и 40%, осигуровки, ефективна ставка и пример.",
  """<p>Доходът от свободна професия се облага с 10%, но не върху цялата сума. Законът признава част от него като разход без документи.</p>
<h2>Признати разходи</h2><ul><li><b>25%</b> за свободни професии и граждански договори.</li><li><b>40%</b> за авторски и лицензионни възнаграждения и за адвокати.</li></ul>
<h2>Пример</h2><p>Годишен доход 24 000 € при 25% признати разходи и осигуровки 2 201,76 € (минимален доход 660 € през 2027 г.):</p>
<table><tbody><tr><td>Доход</td><td class="n">24 000,00 €</td></tr><tr><td>Признати разходи 25%</td><td class="n">−6 000,00 €</td></tr><tr><td>Осигуровки</td><td class="n">−2 201,76 €</td></tr><tr><td>Облагаем доход</td><td class="n">15 798,24 €</td></tr><tr class="total"><td>Данък 10%</td><td class="n">1 579,82 €</td></tr></tbody></table>
<h2>Срокове</h2><p>Авансов данък до 30 април, 31 юли и 31 октомври, годишна декларация до 30 април. Ако я подадете по електронен път и платите до 31 март, получавате 5% отстъпка от данъка. Вижте всички срокове в <a href="/danachen-kalendar/">данъчния календар</a>.</p>""", ["npr","decl","avans"]),
 ("dds-registracia", "Кога трябва да се регистрирам по ДДС", "Прагове 2026–2029, срок от 7 дни и доброволна регистрация.",
  """<p>Регистрацията по ДДС става задължителна, когато облагаемият оборот за текущата календарна година надхвърли законовия праг.</p>
<table><thead><tr><th>Година</th><th class="n">Праг</th></tr></thead><tbody><tr><td>2026</td><td class="n">51 130 €</td></tr><tr><td>2027</td><td class="n">60 000 €</td></tr><tr><td>2028</td><td class="n">70 000 €</td></tr><tr><td>2029</td><td class="n">75 000 €</td></tr></tbody></table>
<h2>Срок</h2><p>Заявлението се подава в НАП до 7 дни след надхвърляне на прага. Следете оборота си всеки месец.</p>
<h2>Изключение от 2027 г.</h2><p>Доставчиците на нови сгради и прилежащите им терени се регистрират задължително, независимо от оборота.</p>
<h2>Доброволна регистрация</h2><p>Може да се регистрирате и под прага, например ако клиентите ви са фирми, които ползват данъчен кредит. Сметнете суми с и без ДДС с <a href="/dds/">ДДС калкулатора</a>.</p>""", ["promeni","nra"]),
 ("danak-naem", "Данък върху наема: колко и кога се плаща", "10% признати разходи, ефективно 9%, авансови вноски по тримесечия.",
  """<p>Доходът от отдаден под наем имот се облага с 10%, след като се приспаднат 10% нормативно признати разходи. Ефективно това е 9% от наема.</p>
<h2>Пример</h2><table><tbody><tr><td>Наем 1 000 € × 12 месеца</td><td class="n">12 000 €</td></tr><tr><td>Признати разходи 10%</td><td class="n">−1 200 €</td></tr><tr><td>Облагаем доход</td><td class="n">10 800 €</td></tr><tr class="total"><td>Данък 10%</td><td class="n">1 080 €</td></tr></tbody></table>
<h2>Авансов данък</h2><p>Внася се за първите три тримесечия до 30 април, 31 юли и 31 октомври. За четвъртото не се плаща аванс, а разликата се урежда с годишната декларация.</p>
<p>Сметнете своя случай с <a href="/naem/">калкулатора за наем</a>.</p>""", ["naem","decl"]),
]

# ---------- общи части ----------
def relativize(doc, path):
    depth = 0 if path in ("/", "/404.html") else path.strip("/").count("/") + 1
    prefix = "../" * depth if depth else "./"
    return re.sub(r'(href|src)="/(?!/)([^"]*)"', lambda m: f'{m.group(1)}="{prefix}{m.group(2)}"', doc)

def faq_html(items):
    if not items: return "", None
    h = "<h2>Въпроси</h2>" + "".join(f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in items)
    return h, {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q, a in items]}

def sources_html(keys):
    if not keys: return ""
    return '<h2>Източници</h2><ul class="sources">' + "".join(f'<li><a href="{SOURCES[k][1]}" rel="nofollow noopener">{e(SOURCES[k][0])}</a></li>' for k in keys) + "</ul>"

def checked_html():
    return f'<div class="checked">{CHECK_ICON}<div><b>Проверено на {UPDATED}.</b> Ставките са сверени с НАП, НОИ и Държавен вестник, а формулите минават автоматични тестове. <a href="/za-nas/">Как проверяваме</a></div></div>'

def crumbs_schema(trail):
    items = [("Начало", "/")] + trail
    return {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":i+1,"name":n,"item":SITE_URL+u} for i,(n,u) in enumerate(items)]}

ALL = CALCS + [CAL]
def side(exclude):
    links = [(f"/{c['slug']}/", c["short"]) for c in ALL if c["slug"] != exclude][:9]
    return '<aside class="side"><h3>Други калкулатори</h3>' + "".join(f'<a href="{h}">{e(t)}</a>' for h, t in links) + '<a href="/kalkulatori/">Всички</a></aside>'

def footer():
    groups = {}
    for c in ALL: groups.setdefault(c["group"], []).append((f"/{c['slug']}/", c["short"]))
    cols = f'<div><a class="logo" href="/" style="font-size:22px">{LOGO}сметко</a><p style="margin:12px 0 0;max-width:30ch">Калкулатори за заплата, осигуровки и данъци в България. Безплатни и без регистрация.</p></div>'
    cols += "".join(f"<div><h4>{e(g)}</h4>" + "".join(f'<a href="{h}">{e(t)}</a>' for h, t in links) + "</div>" for g, links in groups.items())
    cols += '<div><h4>Още</h4><a href="/naruchnici/">Наръчници</a><a href="/shabloni/">Excel шаблон</a><a href="/za-nas/">Как проверяваме</a><a href="/poveritelnost/">Поверителност</a></div>'
    return f"""<footer class="site"><div class="wrap"><div class="fcols">{cols}</div>
<p class="fine">Сметко е справочен инструмент. Резултатите са ориентировъчни и не заместват съвет от счетоводител, НАП или НОИ. Последна проверка на ставките: {UPDATED}.</p></div></footer>"""

PAGES = []
def page(path, title, desc, hero, body, schemas=(), og="og.png", nav_active=None, home=False):
    url = SITE_URL + path
    nav = "".join(f'<a href="{h}"' + (' aria-current="page"' if h == nav_active else "") + f'>{e(t)}</a>' for h, t in NAV)
    ld = "".join(f'<script type="application/ld+json">{json.dumps(s, ensure_ascii=False)}</script>' for s in schemas if s)
    full_title = title if home else f"{title} | {BRAND}"
    doc = f"""<!doctype html>
<html lang="bg"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(full_title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#1f3fd1">
<meta property="og:site_name" content="{BRAND}"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:type" content="website"><meta property="og:url" content="{url}"><meta property="og:locale" content="bg_BG">
<meta property="og:image" content="{SITE_URL}/assets/og/{og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/og/icon-180.png">
<link rel="preload" href="/assets/fonts/onest-cyrillic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css">
{ADS_HEAD}{ld}
</head><body>
<div class="band"><div class="wrap"><header class="top"><a class="logo" href="/" aria-label="Сметко, начало">{LOGO}сметко</a><nav class="main" aria-label="Главно меню">{nav}</nav></header>{hero}</div></div>
<main>{body}</main>
{footer()}
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<script src="/assets/calc.js" defer></script><script src="/assets/deadlines.js" defer></script><script src="/assets/app.js" defer></script>
</body></html>"""
    out = os.path.join(ROOT, "404.html") if path == "/404.html" else os.path.join(ROOT, path.strip("/"), "index.html") if path != "/" else os.path.join(ROOT, "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f: f.write(relativize(doc, path))
    if path != "/404.html": PAGES.append(path)

def hero(h1, lead, trail):
    cr = '<div class="crumbs"><a href="/">Начало</a>' + "".join(f' / <a href="{u}">{e(n)}</a>' if i < len(trail) - 1 else f" / {e(n)}" for i, (n, u) in enumerate(trail)) + "</div>"
    return f'<div class="hero">{cr}<h1>{e(h1)}</h1><p class="lead">{e(lead)}</p></div>'

SHARE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>'
PRINT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2"/><path d="M6 14h12v7H6z"/></svg>'
FB_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v7h4v-7H16l.6-4h-3.1V8.9c0-.6.3-.9.5-.9z"/></svg>'
def receipt(label, extra=""):
    return f"""<div class="receipt-wrap"><div class="receipt">{STAMP}<div class="rhead"><span>сметко · {e(label)}</span></div><div data-out aria-live="polite"></div>{extra}</div></div>"""

def calc_card(name, label, fields, extra_actions=""):
    return f"""<form class="panel calc" data-calc="{name}" novalidate><div class="fields">{fields}</div>
<div>{receipt(label)}<div class="actions"><button type="button" class="btn ghost" data-share>{SHARE_ICON}Сподели</button><button type="button" class="btn ghost" data-fb aria-label="Сподели във Facebook">{FB_ICON}Facebook</button><button type="button" class="btn ghost" data-print>{PRINT_ICON}Принтирай</button>{extra_actions}</div></div></form>"""

# ---------- калкулатори ----------
for c in CALCS:
    path = f"/{c['slug']}/"
    fh, fs = faq_html(c["faq"])
    extra = ""
    if c["slug"] in ("svobodna-profesia", "samoosiguryavane"): extra = PROMO
    if c["slug"] == "zaplata": extra = popular_html()
    body = f"""<div class="wrap pull">{calc_card(c['calc'], c['short'].lower(), c['fields'])}
<div class="content"><div class="prose">{extra}<h2>Как се смята</h2>{c['how']}{fh}{sources_html(c['src'])}{checked_html()}</div>{side(c['slug'])}</div></div>"""
    app = {"@context":"https://schema.org","@type":"WebApplication","name":c["title"],"url":SITE_URL+path,"applicationCategory":"FinanceApplication",
           "operatingSystem":"Any","inLanguage":"bg","description":c["desc"],"offers":{"@type":"Offer","price":"0","priceCurrency":"EUR"}}
    page(path, c["title"], c["desc"], hero(c["h1"], c["lead"], [(c["short"], path)]), body, [app, fs, crumbs_schema([(c["short"], path)])],
         og=f"{c['slug']}.png", nav_active=path if any(path == n[0] for n in NAV) else None)

# страници за всяка заплата
def sal_rows(items):
    return "".join(f'<tr><td><a href="/zaplata/{r["g"]}-evro-bruto/">{eur(r["g"], 0)}</a></td><td><b>{eur(r["net"])}</b></td><td>{eur(r["c"])}</td><td>{eur(r["tax"])}</td><td>{eur(r["total"])}</td></tr>' for r in items)
SAL_HEAD = '<table class="sal"><thead><tr><th>Бруто</th><th>Нето</th><th>Осигуровки</th><th>Данък</th><th>Разход за фирмата</th></tr></thead><tbody>'
zap = next(c for c in CALCS if c["slug"] == "zaplata")
for i, r in enumerate(SAL):
    g = r["g"]; path = f"/zaplata/{g}-evro-bruto/"
    near = SAL[max(0, i - 3): i + 4]
    diff = "" if abs(r["net26"] - r["net"]) < 0.005 else f' През 2026 г. същата заплата даваше {eur(r["net26"])} нето, защото таванът на осигурителния доход беше 2 300 €.'
    title = f"{g} € бруто колко е нето през 2027 г."
    h1 = f"{eur(g, 0)} бруто = {eur(r['net'])} на ръка"
    lead = f"Сметка за 2027 г. по трудов договор. Сменете сумата, ако заплатата ви е друга."
    fields = zap["fields"].replace('value="1500"', f'value="{g}"')
    form = calc_card("zaplata", "нетна заплата", fields).replace('data-calc="zaplata"', 'data-calc="zaplata" data-nostore', 1)
    q = f"Колко е нетната заплата при {g} € бруто през 2027 г.?"
    a = (f"При брутна заплата {eur(g, 0)} през 2027 г. получавате {eur(r['net'])} на ръка. От заплатата се удържат {eur(r['c'])} осигуровки (13,78%) "
         f"и {eur(r['tax'])} данък (10%). Работодателят плаща общо {eur(r['total'])}.")
    body = f"""<div class="wrap pull">{form}
<div class="content"><div class="prose"><h2>Сметката накратко</h2><p>{e(a)}{e(diff)}</p>
<h2>Близки заплати</h2><div class="tw">{SAL_HEAD}{sal_rows(near)}</tbody></table></div>
<p><a href="/zaplata/tablica/">Всички заплати от 660 € до 5 000 € →</a></p>{PROMO if g >= 1500 else ""}{checked_html()}</div>{side("zaplata")}</div></div>"""
    faq = {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}}]}
    page(path, title, a[:155], hero(h1, lead, [("Нетна заплата", "/zaplata/"), (f"{eur(g, 0)} бруто", path)]), body,
         [faq, crumbs_schema([("Нетна заплата", "/zaplata/"), (f"{eur(g, 0)} бруто", path)])], og="zaplata.png")
page("/zaplata/tablica/", "Таблица бруто нето заплата 2027", "Нетната заплата за 2027 г. при брутна заплата от 660 € до 5 000 €: осигуровки, данък и разход за работодателя.",
     hero("Таблица: бруто и нето заплата 2027", "Всички суми от минималната заплата 660 € до 5 000 €. Натиснете сума за подробна сметка.", [("Нетна заплата", "/zaplata/"), ("Таблица", "/zaplata/tablica/")]),
     f'<div class="wrap pull"><div class="panel"><div class="tw">{SAL_HEAD}{sal_rows(SAL)}</tbody></table></div><p class="fine-dark">Трудов договор, трета категория труд, вноска за трудова злополука 0,4%. Над 2 400 € осигуровките спират да растат (проект на бюджета на ДОО за 2027 г.).</p></div></div>',
     [crumbs_schema([("Нетна заплата", "/zaplata/"), ("Таблица", "/zaplata/tablica/")])], og="zaplata.png")

# ---------- данъчен календар ----------
fh, fs = faq_html([("Какво става, ако срокът се падне в събота или празник?","Изтича в първия работен ден след това. Календарът отчита почивните дни и официалните празници за 2027 г., но не и допълнително обявените почивни дни."),
                   ("Как да сложа сроковете в телефона си?","Натиснете „Добави в календара“ и отворете файла. Google Calendar, Apple Calendar и Outlook ще ви напомнят 3 дни преди всеки срок."),
                   ("До кога се плащат осигуровките на самоосигуряващите се?","До 25-о число на следващия месец.")])
profs = [("self","Сам си плащам осигуровките",True),("freelance","Имам доходи от свободна професия или граждански договори",True),("et","Имам ЕТ",False),("company","Имам фирма (ЕООД, ООД)",False),("vat","Регистриран съм по ДДС",False)]
fields = '<div><span class="lbl">Кое важи за вас</span><div class="fields" style="gap:12px">' + "".join(f'<label class="check"><input type="checkbox" name="prof" value="{v}"{" checked" if ch else ""}> {e(t)}</label>' for v, t, ch in profs) + '</div></div><input type="hidden" id="year" value="2027">'
body = f"""<div class="wrap pull">{calc_card('kalendar', 'срокове 2027', fields, '<button type="button" class="btn red" id="ics">Добави в календара</button>')}
<div class="content"><div class="prose"><div class="note" style="margin-top:0">Някои срокове зависят от вида на дейността (например ЕТ плащат авансов данък по реда на ЗКПО). Ако не сте сигурни, проверете в НАП.</div>{fh}{sources_html(['decl','avans','nra'])}{checked_html()}</div>{side(CAL['slug'])}</div></div>"""
page("/danachen-kalendar/", "Данъчен календар 2027: всички срокове към НАП", "Вашите данъчни и осигурителни срокове за 2027 г. според дейността ви, с напомняне в Google и Apple календар.",
     hero("Данъчен календар 2027", "Отметнете какво важи за вас. Ще видите всички крайни срокове и можете да ги сложите в телефона си с напомняне 3 дни по-рано.", [("Данъчен календар", "/danachen-kalendar/")]),
     body, [fs, crumbs_schema([("Данъчен календар", "/danachen-kalendar/")])], og="danachen-kalendar.png", nav_active="/danachen-kalendar/")

# ---------- индекс на калкулаторите ----------
def index_html():
    groups = {}
    for c in ALL: groups.setdefault(c["group"], []).append(c)
    return '<div class="index">' + "".join(f"<div><h3>{e(g)}</h3>" + "".join(f'<a href="/{c["slug"]}/"><b>{e(c["short"])}</b><i>{e(c["ex"])}</i></a>' for c in items) + "</div>" for g, items in groups.items()) + "</div>"
page("/kalkulatori/", "Всички калкулатори", "Всички калкулатори на Сметко: заплата, осигуровки, данъци, болнични, майчинство, наем, кредит и спестявания.",
     hero("Всички калкулатори", "Всеки ред показва пример с реални числа. Натиснете, за да сметнете своя случай.", [("Всички калкулатори", "/kalkulatori/")]),
     f'<div class="wrap pull"><div class="panel">{index_html()}</div></div>', [crumbs_schema([("Всички калкулатори", "/kalkulatori/")])], nav_active="/kalkulatori/")

# ---------- шаблон ----------
buy = (f'<a class="btn red" href="{PRODUCT_URL}">Купи за 9,90 €</a>' if PRODUCT_URL else '<span class="btn ghost" style="cursor:default">Продажбите започват скоро</span>')
body = f"""<div class="wrap pull"><div class="panel product"><div class="prose"><h2>Какво има вътре</h2><ul>
<li>Месечен отчет: приходи, разходи, осигуровки и авансов данък, с графика.</li>
<li>Годишната декларация по чл. 50 ЗДДФЛ, сметната предварително: колко доплащате или ви връщат.</li>
<li>Червен сигнал, когато оборотът мине прага за ДДС от 60 000 €.</li>
<li>Ставките за 2027 г. са на едно място. Ако се променят, сменяте едно число.</li>
<li>Отваря се в Excel, Google Sheets и LibreOffice.</li></ul><p>Формулите са същите като в калкулаторите на сайта и са проверени с примерни данни.</p></div>
<div>{receipt('excel шаблон', '<div class="big-l">Еднократно плащане</div><div class="price">9,90 €</div><p style="margin:10px 0 18px">Изтегляте файла веднага след плащането.</p>' + buy)}</div></div></div>"""
page("/shabloni/", "Excel шаблон за фрийлансъри 2027", "Excel шаблон за бюджет, осигуровки и годишен данък на свободна професия в България за 2027 г.",
     hero("Excel шаблон за фрийлансъри 2027", "Въвеждате приходите си всеки месец. Шаблонът смята осигуровките, данъка и колко реално ви остава.", [("Excel шаблон", "/shabloni/")]), body,
     [{"@context":"https://schema.org","@type":"Product","name":"Бюджет, осигуровки и данъци на фрийлансър 2027","description":"Excel шаблон за фрийлансъри в България","brand":{"@type":"Brand","name":BRAND},
       "offers":{"@type":"Offer","price":"9.90","priceCurrency":"EUR","availability":"https://schema.org/PreOrder"}}, crumbs_schema([("Excel шаблон","/shabloni/")])])

# ---------- наръчници ----------
def guides_html(items): return '<div class="guides">' + "".join(f'<a href="/naruchnici/{s}/"><b>{e(t)}</b><span>{e(d)}</span></a>' for s, t, d, _, _ in items) + "</div>"
for slug, title, desc, content, src in GUIDES:
    path = f"/naruchnici/{slug}/"
    trail = [("Наръчници", "/naruchnici/"), (title, path)]
    body = f'<div class="wrap pull"><div class="panel"><div class="content" style="margin:0"><article class="prose">{content}{sources_html(src)}{checked_html()}</article>{side("")}</div></div></div>'
    art = {"@context":"https://schema.org","@type":"Article","headline":title,"description":desc,"inLanguage":"bg","dateModified":UPDATED_ISO,"datePublished":UPDATED_ISO,
           "author":{"@type":"Organization","name":BRAND},"publisher":{"@type":"Organization","name":BRAND},"mainEntityOfPage":SITE_URL+path}
    page(path, title, desc, hero(title, desc, trail), body, [art, crumbs_schema(trail)])
page("/naruchnici/", "Наръчници за данъци и осигуровки", "Кратки наръчници с примери за данъци, осигуровки, болнични, майчинство и ДДС в България.",
     hero("Наръчници", "Кратко, с примерни сметки и с източник за всяка цифра.", [("Наръчници", "/naruchnici/")]),
     f'<div class="wrap pull"><div class="panel">{guides_html(GUIDES)}</div></div>', [crumbs_schema([("Наръчници", "/naruchnici/")])], nav_active="/naruchnici/")

# ---------- начало ----------
QUICK = [("samoosiguryavane", "Осигуровки за самоосигуряващи", "от 183,48 € / мес."), ("bolnichni", "Болнични", "7 дни → 377,15 €"),
         ("maichinstvo", "Майчинство", "≈ 1 164 € / мес."), ("svobodna-profesia", "Данък при свободна професия", "24 000 € → 1 579,82 €")]
hero_home = f"""<div class="home"><div class="hi"><h1>Колко остава <u>на\u00a0ръка</u>?</h1>
<p class="sub">Заплата, осигуровки, болнични и данъци по правилата за 2027 г. Въвеждате сумата, останалото го смятаме ние.</p>
</div>
<form data-calc="zaplata" data-nostore novalidate class="mini"><div class="receipt-wrap"><div class="receipt">{STAMP}<div class="rhead"><span>сметко · фиш за заплата 2027</span></div>
<div class="fields" style="gap:14px;margin-bottom:18px"><div>{seg("mode", [("gross","От бруто"),("net","От нето")], "gross")}</div>
<div class="money"><input id="amount" inputmode="decimal" value="1500" aria-label="Заплата на месец в евро"></div></div>
<input type="hidden" id="year" value="2027"><input type="hidden" id="tzpb" value="0.4"><div data-out aria-live="polite"></div>
<div class="rfoot"><a href="/zaplata/">Пълна сметка с разхода за работодателя →</a></div></div></div></form>
<nav class="quick" aria-label="Бързи сметки">{''.join(f'<a href="/{slug}/"><b>{e(name)}</b><span>{e(ex)}</span></a>' for slug, name, ex in QUICK)}</nav></div>"""
body = f"""<div class="after"></div>
<section class="sec"><div class="wrap"><h2>Какво можете да сметнете</h2><p class="intro">До всеки калкулатор има пример с реални числа, за да видите веднага какво получавате.</p>{index_html()}</div></section>
<section class="sec"><div class="wrap"><h2>Какво се променя от 1 януари 2027 г.</h2><p class="intro">Сумите, които засягат най-много хора. Със звездичка са тези, които още чакат окончателно гласуване.</p>
<div class="figures"><div><strong>660 €</strong><span>минимална работна заплата</span></div><div><strong>2 400 €<sup>*</sup></strong><span>максимален осигурителен доход</span></div>
<div><strong>60 000 €</strong><span>праг за регистрация по ДДС</span></div><div><strong>450 €<sup>*</sup></strong><span>майчинство през втората година</span></div><div><strong>1 500 €</strong><span>облекчение при три и повече деца</span></div></div>
<p style="margin-top:18px"><a href="/naruchnici/promeni-2027/">Всички промени, обяснени накратко</a></p>
<div class="cal"><div><h2 data-next-title>Следващият срок към НАП</h2><p data-next-sub>Отметнете какво важи за вас и сложете всички дати в телефона си.</p><a class="btn white" href="/danachen-kalendar/">Отвори данъчния календар</a></div><div class="days" data-next-days></div></div></div></section>
<section class="sec"><div class="wrap"><h2>Наръчници</h2><p class="intro">Кратко, с примерни сметки и с източник за всяка цифра.</p>{guides_html(GUIDES[:3])}</div></section>"""
page("/", "Сметко: колко остава на ръка. Калкулатори за заплата и данъци 2027", "Калкулатори в евро за нетна заплата, осигуровки, болнични, майчинство, данък при свободна професия и наем по правилата за 2027 г.",
     hero_home, body, [{"@context":"https://schema.org","@type":"WebSite","name":BRAND,"url":SITE_URL + "/","inLanguage":"bg"},
                       {"@context":"https://schema.org","@type":"Organization","name":BRAND,"url":SITE_URL + "/","logo":SITE_URL + "/assets/og/icon-512.png"}], home=True)

# ---------- служебни ----------
page("/za-nas/", "Как проверяваме", "Откъде са ставките в Сметко, как проверяваме формулите и колко често обновяваме.",
     hero("Как проверяваме", "Една грешна ставка струва пари. Затова всяка цифра на сайта има източник и всяка формула има тест.", [("Как проверяваме", "/za-nas/")]),
     f"""<div class="wrap pull"><div class="panel prose" style="max-width:none"><h2>Откъде са ставките</h2><p>От закона и официалните институции: Кодекса за социално осигуряване, ЗДДФЛ, ЗДДС, закона за бюджета на ДОО, постановленията на Министерския съвет, НАП и НОИ. Под всеки калкулатор са изброени източниците, които сме ползвали.</p>
<h2>Как проверяваме формулите</h2><p>Всяка формула е сверена с публикуван пример. Например калкулаторът за болнични дава 377,15 € за 7 дни при заплата 1 500 €, колкото и примерът на източника. Тези сверки се пускат автоматично при всяка промяна на сайта.</p>
<h2>Какво още не е окончателно</h2><p>Максималният осигурителен доход от 2 400 €, минималният доход за самоосигуряващи се от 660 € и майчинството от 450 € през втората година са от проекта на бюджета на ДОО за 2027 г. На сайта са отбелязани така и ще ги обновим веднага щом законът бъде обнародван.</p>
<h2>Какво не правим</h2><p>Не събираме данните, които въвеждате: всичко се смята във вашия браузър. Не даваме индивидуални данъчни съвети. За конкретен случай се обърнете към счетоводител.</p>{checked_html()}</div></div>""")
page("/poveritelnost/", "Поверителност", "Как Сметко обработва данни и бисквитки.", hero("Поверителност", f"В сила от {UPDATED}.", [("Поверителност", "/poveritelnost/")]),
     """<div class="wrap pull"><div class="panel prose" style="max-width:none"><p>Всички сметки се правят във вашия браузър. Числата, които въвеждате, не стигат до наш сървър. За удобство последните ви стойности се пазят само във вашия браузър (localStorage). Изтриват се, когато изчистите данните на сайта.</p>
<h2>Реклама и бисквитки</h2><p>Сайтът може да показва реклами чрез Google AdSense. Google и партньорите му използват бисквитки, за да показват реклами според посещенията ви на този и други сайтове. Можете да изключите персонализираните реклами в <a href="https://adssettings.google.com/" rel="nofollow noopener">настройките за реклами на Google</a>. Повече: <a href="https://policies.google.com/technologies/ads" rel="nofollow noopener">как Google използва бисквитки</a>.</p>
<h2>Партньорски връзки</h2><p>Някои връзки може да са партньорски. Ако купите нещо чрез тях, може да получим комисиона, без това да ви струва повече.</p>
<h2>Вашите права</h2><p>По GDPR имате право на достъп, корекция и изтриване на лични данни. Ние не събираме лични данни директно.</p></div></div>""")
page("/404.html", "Няма такава страница", "Страницата не е намерена.", '<div class="hero"><h1>Тази страница я няма</h1><p class="lead">Може би търсите някой от калкулаторите.</p></div>',
     f'<div class="wrap pull"><div class="panel">{index_html()}</div></div>')

# ---------- sitemap, robots, favicon ----------
with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{SITE_URL}{p}</loc><lastmod>{UPDATED_ISO}</lastmod></url>\n" for p in PAGES) + "</urlset>\n")
with open(os.path.join(ROOT, "robots.txt"), "w") as f: f.write(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n")
with open(os.path.join(ROOT, "assets", "favicon.svg"), "w") as f:
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#1f3fd1"/><g transform="translate(17 12) scale(1)">'
            '<path d="M2 1h26v31l-3.25-2.4-3.25 2.4-3.25-2.4L15 34l-3.25-2.4-3.25 2.4-3.25-2.4L2 34z" fill="#fff"/><path d="M7 8h12M7 13h16M7 18h9" stroke="#1f3fd1" stroke-width="2.4" stroke-linecap="round"/>'
            '<circle cx="21.5" cy="23.5" r="4.2" fill="none" stroke="#e8412f" stroke-width="2.2"/></g></svg>')
os.makedirs(os.path.join(ROOT, "assets", "og"), exist_ok=True)
with open(os.path.join(ROOT, "assets", "og", "pages.json"), "w", encoding="utf-8") as f:
    json.dump([{"file": "og.png", "title": "Колко остава на ръка?", "sub": "Заплата, осигуровки и данъци 2027"}] +
              [{"file": c["slug"] + ".png", "title": c["h1"], "sub": c["ex"]} for c in CALCS] +
              [{"file": "danachen-kalendar.png", "title": "Данъчен календар 2027", "sub": "Всички срокове към НАП в телефона ви"}], f, ensure_ascii=False)
print(f"Готово: {len(PAGES)} страници")
