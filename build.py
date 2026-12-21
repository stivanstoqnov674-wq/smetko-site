#!/usr/bin/env python3
"""Генерира статичния сайт „Сметко“: python3 build.py
Променливи: SITE_URL (адрес на сайта), ADS_HEAD (код на AdSense за <head>), PRODUCT_URL (линк за покупка на шаблона)."""
import json, os, re, html, datetime

SITE_URL = os.environ.get("SITE_URL", "https://stivanstoqnov674-wq.github.io/smetko-site").rstrip("/")
ADS_HEAD = os.environ.get("ADS_HEAD", "")
PRODUCT_URL = os.environ.get("PRODUCT_URL", "")
BRAND = "Сметко"
UPDATED = "21.12.2026"
UPDATED_ISO = "2026-12-21"
ROOT = os.path.dirname(os.path.abspath(__file__))
e = lambda s: html.escape(s, quote=True)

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
def money(id_, label, val, hint=""):
    return f'<div><label for="{id_}">{e(label)}</label><input id="{id_}" inputmode="decimal" autocomplete="off" value="{val}">' + (f'<div class="hint">{hint}</div>' if hint else "") + "</div>"

# ---------- калкулатори ----------
CALCS = [
 dict(slug="zaplata", calc="zaplata", group="Работа и заплата", nav="Заплата", short="Брутна ↔ нетна заплата",
  tile="Колко получавате „на ръка“ и колко струвате на работодателя.", tag="Най-търсен",
  title="Калкулатор нетна заплата 2027 в евро", h1="Калкулатор брутна и нетна заплата 2027",
  lead="Въведете брутна или желана нетна заплата и вижте осигуровките, данъка и общия разход за работодателя по ставките за 2027 г.",
  desc="Изчислете нетната заплата от брутната и обратно по ставките за 2027 г.: осигуровки 13,78%, данък 10%, разход за работодателя.",
  fields=f'<div><span class="lbl">Изчисли от</span>{seg("mode", [("gross","Бруто"),("net","Нето")], "gross")}</div>' + money("amount","Сума в евро на месец","1500") + year_select() +
   '<div><label for="tzpb">Вноска за трудова злополука</label><select id="tzpb">' + "".join(f'<option value="{v}">{str(v).replace(".", ",")}%</option>' for v in (0.4,0.5,0.6,0.7,0.8,0.9,1.0,1.1)) + '</select><div class="hint">Зависи от дейността на работодателя. Влияе само на неговия разход.</div></div>',
  how="<p>Нетна заплата = бруто − осигуровки на работника − данък. Осигуровките на работника са 13,78% от осигурителния доход, който не може да надвиши максималния (2 400 € за 2027 г. по проекта на бюджета на ДОО). Данъкът е 10% от брутото след осигуровките.</p><p>Калкулаторът е за трудов договор, трета категория труд и родени след 31.12.1959 г. Не включва данъчните облекчения (например новите облекчения за деца от 2027 г.), които се ползват при годишното облагане.</p>",
  faq=[("Колко е нетната заплата при 1 000 € бруто през 2027 г.?","Осигуровките са 137,80 € (13,78%), данъкът е 86,22 € (10% от 862,20 €), а нетната заплата е 775,98 €."),
       ("Какви осигуровки плаща работникът?","6,58% пенсии, 1,4% общо заболяване и майчинство, 0,4% безработица, 2,2% универсален пенсионен фонд и 3,2% здравно осигуряване, общо 13,78%."),
       ("Какъв е максималният осигурителен доход?","2 300 € за 2026 г. и 2 400 € за 2027 г. по проекта на бюджета на ДОО. Над тавана се плаща само данък."),
       ("Колко струва служителят на работодателя?","Работодателят плаща още 18,52% плюс вноска за трудова злополука от 0,4% до 1,1% според дейността.")],
  src=["vnoski","mrz","promeni"]),
 dict(slug="samoosiguryavane", calc="samo", group="Работа и заплата", nav="Осигуровки", short="Осигуровки на самоосигуряващи се",
  tile="Месечни вноски за свободни професии, ЕТ и съдружници.",
  title="Осигуровки самоосигуряващи се 2027: калкулатор", h1="Осигуровки на самоосигуряващи се 2027",
  lead="Месечни вноски за свободни професии, еднолични търговци и съдружници, които сами плащат осигуровките си.",
  desc="Месечни осигуровки на самоосигуряващо се лице за 2026 и 2027 г.: пенсии, УПФ, здравно и по избор болнични и майчинство.",
  fields=money("amount","Избран осигурителен доход (€ на месец)","660") + year_select() + '<label class="check"><input type="checkbox" id="sick"> С общо заболяване и майчинство (още 3,5%)</label>',
  how="<p>Вноските са 14,8% за фонд „Пенсии“, 5% за универсален пенсионен фонд и 8% здравно осигуряване, общо 27,8%. По желание се добавят 3,5% за общо заболяване и майчинство, които дават право на болнични. Доход извън допустимите граници се коригира автоматично.</p>",
  faq=[("Колко са минималните осигуровки през 2027 г.?","При минимален доход 660 € (по проекта на бюджета на ДОО) и без болнични вноските са 27,8%, или 183,48 € на месец."),
       ("Задължително ли е осигуряването за болнични и майчинство?","Не, по избор е. Ставката е 3,5% и с нея общата става 31,3%."),
       ("До кога се плащат вноските?","До 25-о число на месеца, следващ месеца, за който се отнасят.")],
  src=["vnoski","npr","promeni","noi"]),
 dict(slug="svobodna-profesia", calc="svobodna", group="Данъци", nav="Свободна професия", short="Данък при свободна професия",
  tile="Годишен данък с 25% или 40% признати разходи.",
  title="Данък свободна професия 2027: калкулатор", h1="Данък при свободна професия и авторски",
  lead="Годишен данък за свободни професии, граждански договори и авторски хонорари с нормативно признатите разходи.",
  desc="Изчислете годишния данък при свободна професия, граждански договор или авторски хонорар с 25% или 40% признати разходи.",
  fields=money("amount","Годишен доход (€)","24000") + '<div><label for="npr">Признати разходи</label><select id="npr"><option value="25">25%: свободна професия, граждански договор</option><option value="40">40%: авторски и лицензионни</option></select></div>' +
   money("contrib","Внесени осигуровки за годината (€)","2201.76", 'Не ги знаете? <a href="/samoosiguryavane/">Сметнете ги тук</a>. По подразбиране: 660 € × 27,8% × 12.'),
  how="<p>Облагаем доход = доход − признати разходи − осигуровки. Данъкът е 10% от облагаемия доход. Авансовият данък за първите три тримесечия и годишната декларация по чл. 50 ЗДДФЛ се уреждат с НАП.</p>",
  faq=[("Какви разходи признава законът?","25% за свободни професии и граждански договори и 40% за авторски и лицензионни възнаграждения (чл. 29 ЗДДФЛ), без документи."),
       ("Какъв е ефективният данък?","Около 7,5% от дохода при 25% признати разходи и около 6% при 40%, преди осигуровките."),
       ("Има ли отстъпка за ранно плащане?","Да, 5% от данъка (до 255,65 €) при подадена по електронен път декларация и платен данък до 31 март.")],
  src=["npr","decl","promeni"]),
 dict(slug="naem", calc="naem", group="Данъци", nav="Наем", short="Данък върху наем",
  tile="Колко данък дължите за отдаден под наем имот.", tag="Нов",
  title="Данък наем 2027: калкулатор за физически лица", h1="Калкулатор данък върху наем",
  lead="Годишен и тримесечен авансов данък за доход от наем на физическо лице.",
  desc="Изчислете данъка върху наема: 10% признати разходи, 10% данък, ефективно 9%, с авансовите вноски по тримесечия.",
  fields=money("amount","Месечен наем (€)","600") + '<div><label for="months">Месеци под наем през годината</label><input id="months" inputmode="numeric" value="12"></div>',
  how="<p>При дългосрочен наем законът признава 10% разходи. Данъкът е 10% от останалото, или ефективно 9% от наема. Авансов данък се внася за първите три тримесечия до 30 април, 31 юли и 31 октомври, а годишната декларация урежда разликата.</p><p>При краткосрочно отдаване (например Airbnb) без регистрация като ЕТ правилата са други.</p>",
  faq=[("Колко е данъкът при наем 500 € на месец?","Годишно 6 000 €, минус 10% разходи = 5 400 €, данък 540 €."),
       ("Кога се плаща авансовият данък?","До 30 април, 31 юли и 31 октомври за първите три тримесечия. За четвъртото не се плаща аванс.")],
  src=["naem","decl","nra"]),
 dict(slug="dds", calc="dds", group="Данъци", nav="ДДС", short="ДДС калкулатор",
  tile="Добавяне и изваждане на ДДС 20% и 9%, праг за регистрация.",
  title="ДДС калкулатор 20% и 9% + праг 2027", h1="ДДС калкулатор: добавяне и изваждане",
  lead="Сметнете сума с ДДС и без ДДС по ставка 20% или 9% и проверете прага за регистрация.",
  desc="Добавете или извадете ДДС от сума по ставка 20% или 9%. Праг за задължителна регистрация по ДДС: 60 000 € от 2027 г.",
  fields=f'<div><span class="lbl">Действие</span>{seg("mode", [("add","Добави ДДС"),("remove","Извади ДДС")], "add")}</div>' + money("amount","Сума (€)","100") +
   '<div><label for="rate">Ставка</label><select id="rate"><option value="20">20%</option><option value="9">9%</option><option value="0">0%</option></select></div>',
  how='<p>Добавяне: сума × 1,20. Изваждане: сума ÷ 1,20. Задължителната регистрация по ДДС настъпва при оборот над прага за годината.</p><table><thead><tr><th>Година</th><th class="n">Праг</th></tr></thead><tbody><tr><td>2026</td><td class="n">51 130 €</td></tr><tr><td>2027</td><td class="n">60 000 €</td></tr><tr><td>2028</td><td class="n">70 000 €</td></tr><tr><td>2029</td><td class="n">75 000 €</td></tr></tbody></table>',
  faq=[("Кога съм задължен да се регистрирам по ДДС?","Когато облагаемият оборот за годината надхвърли прага: 60 000 € от 2027 г. Заявлението се подава до 7 дни след това."),
       ("За какво е ставката 9%?","За определени доставки, например настаняване в хотели. Проверете актуалния списък в ЗДДС.")],
  src=["promeni","nra"]),
 dict(slug="bolnichni", calc="bolnichni", group="Работа и заплата", nav="Болнични", short="Болнични",
  tile="Колко ще получите от работодателя и от НОИ.", tag="Нов",
  title="Калкулатор болнични 2027: колко плаща НОИ", h1="Калкулатор болнични",
  lead="Обезщетение при общо заболяване: първите 2 работни дни от работодателя, останалите от НОИ.",
  desc="Изчислете болничните: 70% от работодателя за първите 2 дни и 80% от НОИ от третия ден, ограничено до нетното възнаграждение.",
  fields=money("amount","Средна брутна заплата (€ на месец)","1500", "Средно за последните 18 месеца.") + '<div><label for="days">Работни дни в болничен</label><input id="days" inputmode="numeric" value="7"></div>' +
   year_select() + '<div><label for="dpm">Работни дни в месеца</label><input id="dpm" inputmode="numeric" value="21"></div>',
  how="<p>Работодателят плаща първите 2 работни дни по 70% от средното дневно брутно възнаграждение. От третия ден НОИ плаща 80% от средния дневен осигурителен доход за последните 18 месеца, но не повече от средното дневно нетно възнаграждение. Нужни са поне 6 месеца осигуровки за общо заболяване и майчинство.</p><p>Изчислението е ориентировъчно: НОИ ползва точните доходи и работни дни за всеки от 18-те месеца.</p>",
  faq=[("Колко са болничните при заплата 1 500 € и 7 дни?","Около 377 €: 100 € от работодателя за 2 дни и около 277 € от НОИ за 5 дни (ограничени до нетното)."),
       ("Кога НОИ не плаща болнични?","Когато нямате 6 месеца осигурителен стаж за общо заболяване и майчинство (освен при трудова злополука или ако сте под 18 г.).")],
  src=["bolnichni","noi"]),
 dict(slug="maichinstvo", calc="maichinstvo", group="Работа и заплата", nav="Майчинство", short="Майчинство",
  tile="Обезщетението през първата и втората година.", tag="Нов",
  title="Калкулатор майчинство 2027: първа и втора година", h1="Калкулатор майчинство",
  lead="Обезщетение за бременност и раждане (410 дни) и за отглеждане на дете до 2-годишна възраст.",
  desc="Изчислете майчинството: 90% от средното бруто за 24 месеца, ограничено до нетното, и сумата за втората година през 2027 г.",
  fields=money("amount","Средна брутна заплата (€ на месец)","1500", "Средно за последните 24 месеца.") + year_select() + '<div><label for="dpm">Работни дни в месеца</label><input id="dpm" inputmode="numeric" value="21"></div>',
  how="<p>През първите 410 дни НОИ плаща 90% от средното дневно брутно възнаграждение за последните 24 месеца. Сумата не може да надвиши средното дневно нетно възнаграждение и не може да е под минималната дневна заплата. Нужни са поне 12 месеца осигуровки за общо заболяване и майчинство.</p><p>През втората година сумата е фиксирана: 398,81 € на месец през 2026 г. и 450 € през 2027 г. по проекта на бюджета на ДОО.</p>",
  faq=[("Колко е майчинството при заплата 1 500 €?","Около 55,43 € на ден, или около 1 164 € за месец с 21 работни дни, колкото нетната заплата."),
       ("Колко е майчинството през втората година през 2027 г.?","450 € на месец по проекта на бюджета на ДОО, или 337,50 €, ако майката се върне на работа.")],
  src=["maichinstvo","noi","promeni"]),
 dict(slug="kredit", calc="kredit", group="Пари и кредити", nav="Кредит", short="Вноска по кредит",
  tile="Месечна вноска, обща лихва и погасителен план.",
  title="Кредитен калкулатор в евро: вноска и погасителен план", h1="Кредитен калкулатор",
  lead="Месечна вноска, обща лихва и погасителен план на потребителски или ипотечен кредит.",
  desc="Месечна вноска, обща лихва и погасителен план за кредит в евро. Безплатен калкулатор с равни вноски.",
  fields=money("amount","Размер на кредита (€)","10000") + money("rate","Годишна лихва (%)","6") + '<div><label for="months">Срок в месеци</label><input id="months" inputmode="numeric" value="60"><div class="hint">20 години = 240 месеца.</div></div>',
  how="<p>Калкулаторът ползва равни (анюитетни) вноски: всяка месечна вноска е еднаква, а в началото по-голямата ѝ част е лихва. Таксите и застраховките не са включени, затова сравнявайте и годишния процент на разходите (ГПР) на банката.</p>",
  faq=[("Как да намаля общата лихва?","По-кратък срок и предсрочни погасявания намаляват лихвата най-много."),
       ("Каква е разликата между лихва и ГПР?","ГПР включва и таксите, затова показва реалната цена на кредита.")], src=[]),
 dict(slug="spestyavania", calc="spestyavania", group="Пари и кредити", nav="Спестявания", short="Спестявания и сложна лихва",
  tile="Колко ще натрупате с месечни вноски.", tag="Нов",
  title="Калкулатор спестявания и сложна лихва", h1="Калкулатор спестявания и сложна лихва",
  lead="Вижте колко ще натрупате с начална сума, месечни вноски и годишна доходност.",
  desc="Калкулатор за сложна лихва: начална сума, месечни вноски, годишна доходност и срок. Таблица по години.",
  fields=money("initial","Начална сума (€)","1000") + money("monthly","Месечна вноска (€)","100") + money("rate","Годишна доходност (%)","4") + money("years","Срок в години","10"),
  how="<p>Лихвата се начислява всеки месец върху натрупаната сума, затова расте все по-бързо. Резултатът е преди данъци и такси и не е гаранция: реалната доходност на инвестициите се мени и може да е отрицателна.</p>",
  faq=[("Какво е сложна лихва?","Лихва, която се начислява и върху вече спечелената лихва, а не само върху вложените пари.")], src=[]),
 dict(slug="leva-evro", calc="evro", group="Пари и кредити", nav="Лева ↔ евро", short="Лева ↔ евро",
  tile="Превалутиране по фиксирания курс 1,95583.",
  title="Лева в евро калкулатор по курс 1,95583", h1="Превалутиране лева ↔ евро",
  lead="Превърнете стари суми в лева към евро и обратно по фиксирания курс 1 € = 1,95583 лв.",
  desc="Превалутирайте лева в евро и евро в лева по официалния фиксиран курс 1,95583. Удобно за стари договори и цени.",
  fields=f'<div><span class="lbl">Посока</span>{seg("mode", [("bgn2eur","Лева → евро"),("eur2bgn","Евро → лева")], "bgn2eur")}</div>' + money("amount","Сума","1000"),
  how="<p>От 1 януари 2026 г. България използва еврото. Курсът е фиксиран: 1 € = 1,95583 лв. Сумата в лева се дели на 1,95583, а резултатът се закръгля до цент.</p>",
  faq=[("Колко евро са 1 000 лева?","511,29 €."),("Колко лева е 1 евро?","1,95583 лв.")], src=[]),
 dict(slug="procent", calc="procent", group="Пари и кредити", nav="Проценти", short="Процентен калкулатор",
  tile="Процент от сума, дял и промяна в проценти.",
  title="Процентен калкулатор: процент от число и промяна", h1="Процентен калкулатор",
  lead="Изчислете процент от число, какъв процент е едно число от друго и процентна промяна.",
  desc="Бърз процентен калкулатор: x% от число, какъв процент е число от друго и процентна промяна между две стойности.",
  fields=f'<div><span class="lbl">Какво смятате</span>{seg("mode", [("of","% от число"),("share","Дял в %"),("change","Промяна")], "of")}</div>' + money("a","Първо число","20") + money("b","Второ число","150"),
  how="<p>% от число: a ÷ 100 × b. Дял: a ÷ b × 100. Промяна: (b − a) ÷ a × 100.</p>", faq=[], src=[]),
]
CAL = dict(slug="danachen-kalendar", group="Данъци", nav="Срокове", short="Данъчен календар 2027", tile="Вашите срокове към НАП с напомняне в телефона.", tag="Безплатно")
TEMPLATE = dict(slug="shabloni", nav="Шаблони")
NAV = [("/zaplata/", "Заплата"), ("/samoosiguryavane/", "Осигуровки"), ("/svobodna-profesia/", "Данъци"), ("/danachen-kalendar/", "Срокове"),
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
    h = "<h2>Често задавани въпроси</h2>" + "".join(f"<details><summary>{e(q)}</summary><p>{e(a)}</p></details>" for q, a in items)
    return h, {"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":q,"acceptedAnswer":{"@type":"Answer","text":a}} for q, a in items]}

def sources_html(keys):
    if not keys: return ""
    return "<h2>Източници</h2><ul>" + "".join(f'<li><a href="{SOURCES[k][1]}" rel="nofollow noopener">{e(SOURCES[k][0])}</a></li>' for k in keys) + "</ul>"

def crumbs_schema(trail):
    items = [("Начало", "/")] + trail
    return {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":i+1,"name":n,"item":SITE_URL+u} for i,(n,u) in enumerate(items)]}

def side(exclude):
    links = [(f"/{c['slug']}/", c["short"]) for c in CALCS if c["slug"] != exclude][:8] + [(f"/{CAL['slug']}/", CAL["short"])]
    return '<aside class="side"><h3>Още калкулатори</h3>' + "".join(f'<a href="{h}">{e(t)}</a>' for h, t in links) + '<a href="/kalkulatori/">Всички калкулатори →</a></aside>'

def footer():
    groups = {}
    for c in CALCS + [CAL]: groups.setdefault(c["group"], []).append((f"/{c['slug']}/", c["short"]))
    cols = "".join(f"<div><h4>{e(g)}</h4>" + "".join(f'<a href="{h}">{e(t)}</a>' for h, t in links) + "</div>" for g, links in groups.items())
    cols += '<div><h4>Сметко</h4><a href="/naruchnici/">Наръчници</a><a href="/shabloni/">Excel шаблон</a><a href="/za-nas/">За нас</a><a href="/poveritelnost/">Поверителност</a></div>'
    return f"""<footer class="site"><div class="wrap"><div class="fcols">{cols}</div>
<p style="margin-top:28px">{BRAND} е безплатен справочен инструмент. Резултатите са ориентировъчни и не са данъчна или правна консултация. Ставките са проверени на {UPDATED}.</p></div></footer>"""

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
<meta name="theme-color" content="#0a2540">
<meta property="og:site_name" content="{BRAND}"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:type" content="website"><meta property="og:url" content="{url}"><meta property="og:locale" content="bg_BG">
<meta property="og:image" content="{SITE_URL}/assets/og/{og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/onest-cyrillic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css">
{ADS_HEAD}{ld}
</head><body>
<div class="band"><div class="wrap"><header class="top"><a class="logo" href="/"><i>€</i>{BRAND}</a><nav class="main" aria-label="Главно меню">{nav}</nav></header>{hero}</div></div>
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
    cr = '<div class="crumbs"><a href="/">Начало</a>' + "".join(f' › <a href="{u}">{e(n)}</a>' if i < len(trail) - 1 else f" › {e(n)}" for i, (n, u) in enumerate(trail)) + "</div>"
    return f'<div class="hero">{cr}<h1>{e(h1)}</h1><p class="lead">{e(lead)}</p></div>'

def calc_card(name, fields, extra_actions=""):
    return f"""<form class="card calc" data-calc="{name}" novalidate><div class="fields">{fields}</div>
<div><div class="result" data-out aria-live="polite"></div><div class="actions"><button type="button" class="btn ghost" data-share>Копирай линк към резултата</button><button type="button" class="btn ghost" data-print>Принтирай</button>{extra_actions}</div></div></form>"""

# ---------- страници на калкулаторите ----------
for c in CALCS:
    path = f"/{c['slug']}/"
    fh, fs = faq_html(c["faq"])
    body = f"""<div class="wrap pull">{calc_card(c['calc'], c['fields'])}
<div class="content"><div class="prose"><h2>Как се изчислява</h2>{c['how']}{fh}{sources_html(c['src'])}<p class="updated">Последна проверка: {UPDATED}</p></div>{side(c['slug'])}</div></div>"""
    app = {"@context":"https://schema.org","@type":"WebApplication","name":c["h1"],"url":SITE_URL+path,"applicationCategory":"FinanceApplication",
           "operatingSystem":"Any","inLanguage":"bg","description":c["desc"],"offers":{"@type":"Offer","price":"0","priceCurrency":"EUR"}}
    page(path, c["title"], c["desc"], hero(c["h1"], c["lead"], [(c["short"], path)]), body, [app, fs, crumbs_schema([(c["short"], path)])], og=f"{c['slug']}.png", nav_active=path if any(path == n[0] for n in NAV) else None)

# ---------- данъчен календар ----------
fh, fs = faq_html([("Какво става, ако срокът е в събота или празник?","Изтича в първия работен ден след него. Календарът отчита съботите, неделите и официалните празници за 2027 г.; допълнително обявени почивни дни не са включени."),
                   ("Как да добавя сроковете в телефона си?","Натиснете „Изтегли в календара“ и отворете файла. Google Calendar, Apple Calendar и Outlook го приемат и напомнят 3 дни преди всеки срок."),
                   ("До кога се внасят осигуровките на самоосигуряващите се?","До 25-о число на месеца, следващ месеца, за който се отнасят.")])
profs = [("self","Самоосигуряващ се",True),("freelance","Свободна професия или граждански договори",True),("et","Едноличен търговец",False),("company","Фирма (ЕООД, ООД)",False),("vat","Регистриран по ДДС",False)]
fields = '<div><span class="lbl">Отнася се за мен</span><div class="fields" style="gap:10px">' + "".join(f'<label class="check"><input type="checkbox" name="prof" value="{v}"{" checked" if ch else ""}> {e(t)}</label>' for v, t, ch in profs) + '</div></div><div><label for="year">Година</label><select id="year"><option value="2027" selected>2027</option></select></div>'
body = f"""<div class="wrap pull">{calc_card('kalendar', fields, '<button type="button" class="btn pink" id="ics">Изтегли в календара</button>')}
<div class="content"><div class="prose"><div class="note" style="margin-top:0">Календарът е справочен. Някои срокове зависят от вида на дейността (например ЕТ плащат авансов данък по реда на ЗКПО). При съмнение проверете в НАП.</div>{fh}{sources_html(['decl','avans','nra'])}</div>{side(CAL['slug'])}</div></div>"""
page("/danachen-kalendar/", "Данъчен календар 2027: срокове към НАП с напомняне", "Всички данъчни и осигурителни срокове за 2027 г. според вашата дейност, с изтегляне в Google и Apple календар.",
     hero("Данъчен календар 2027", "Изберете какво се отнася за вас, вижте всички крайни срокове и ги добавете в телефона с напомняне 3 дни по-рано.", [("Данъчен календар", "/danachen-kalendar/")]),
     body, [fs, crumbs_schema([("Данъчен календар", "/danachen-kalendar/")])], og="danachen-kalendar.png", nav_active="/danachen-kalendar/")

# ---------- всички калкулатори ----------
def tiles(items):
    return '<div class="tiles">' + "".join(f'<a class="tile" href="/{c["slug"]}/">' + (f'<em>{e(c["tag"])}</em>' if c.get("tag") else "") + f'<b>{e(c["short"])}</b><span>{e(c["tile"])}</span></a>' for c in items) + "</div>"
groups = {}
for c in CALCS + [CAL]: groups.setdefault(c["group"], []).append(c)
body = '<div class="wrap pull">' + "".join(f'<section class="card"><h2 style="margin-top:0">{e(g)}</h2>{tiles(items)}</section>' for g, items in groups.items()) + "</div>"
page("/kalkulatori/", "Всички финансови калкулатори", "Всички безплатни калкулатори на Сметко: заплата, осигуровки, данъци, болнични, майчинство, кредит, спестявания и други.",
     hero("Всички калкулатори", f"{len(CALCS) + 1} безплатни инструмента по актуалните ставки за 2027 г.", [("Всички калкулатори", "/kalkulatori/")]), body,
     [crumbs_schema([("Всички калкулатори", "/kalkulatori/")])], nav_active="/kalkulatori/")

# ---------- шаблон ----------
buy = (f'<a class="btn pink" href="{PRODUCT_URL}">Купи за 9,90 €</a>' if PRODUCT_URL else '<span class="btn" style="cursor:default">Продажбите започват скоро</span>')
body = f"""<div class="wrap pull"><div class="card"><div class="split"><div><h2 style="margin-top:0">Какво получавате</h2><ul>
<li>Месечен отчет на приходи, разходи, осигуровки и авансов данък с графика.</li>
<li>Годишна данъчна декларация по чл. 50 ЗДДФЛ: облагаем доход, данък, доплащане или възстановяване.</li>
<li>Червено предупреждение, когато оборотът мине прага по ДДС от 60 000 €.</li>
<li>Ставките за 2027 г. са в отделен лист и се сменят с едно число.</li><li>Работи в Excel, Google Sheets и LibreOffice.</li></ul></div>
<div class="feature"><div class="stat">9,90 €</div><p>Еднократно плащане, моментално изтегляне. Формулите са същите като в калкулаторите на сайта.</p>{buy}</div></div></div>
<div class="prose"><h2>Безплатна алтернатива</h2><p>За бързо изчисление ползвайте <a href="/svobodna-profesia/">калкулатора за свободна професия</a> и <a href="/samoosiguryavane/">калкулатора за осигуровки</a>.</p></div></div>"""
page("/shabloni/", "Excel шаблон за фрийлансъри 2027: осигуровки и данъци", "Excel шаблон за бюджет, осигуровки и годишен данък на свободна професия в България за 2027 г.",
     hero("Excel шаблон за фрийлансъри 2027", "Въвеждате приходите си всеки месец, а шаблонът смята осигуровките, данъка и колко реално ви остава.", [("Шаблони", "/shabloni/")]), body,
     [{"@context":"https://schema.org","@type":"Product","name":"Бюджет, осигуровки и данъци на фрийлансър 2027","description":"Excel шаблон за фрийлансъри в България","brand":{"@type":"Brand","name":BRAND},
       "offers":{"@type":"Offer","price":"9.90","priceCurrency":"EUR","availability":"https://schema.org/PreOrder"}}, crumbs_schema([("Шаблони","/shabloni/")])])

# ---------- наръчници ----------
for slug, title, desc, content, src in GUIDES:
    path = f"/naruchnici/{slug}/"
    trail = [("Наръчници", "/naruchnici/"), (title, path)]
    body = f'<div class="wrap pull"><div class="card"><div class="content" style="margin:0"><article class="prose"><p class="updated" style="margin-top:0">Проверено на {UPDATED}</p>{content}{sources_html(src)}</article>{side("")}</div></div></div>'
    art = {"@context":"https://schema.org","@type":"Article","headline":title,"description":desc,"inLanguage":"bg","dateModified":UPDATED_ISO,"datePublished":UPDATED_ISO,
           "author":{"@type":"Organization","name":BRAND},"publisher":{"@type":"Organization","name":BRAND},"mainEntityOfPage":SITE_URL+path}
    page(path, title, desc, hero(title, desc, trail), body, [art, crumbs_schema(trail)])
body = '<div class="wrap pull"><div class="tiles">' + "".join(f'<a class="tile" href="/naruchnici/{s}/"><b>{e(t)}</b><span>{e(d)}</span></a>' for s, t, d, _, _ in GUIDES) + "</div></div>"
page("/naruchnici/", "Наръчници за данъци и осигуровки", "Кратки и проверени наръчници за данъци, осигуровки, болнични, майчинство и ДДС в България.",
     hero("Наръчници", "Кратки обяснения, проверени по официални източници и с примерни изчисления.", [("Наръчници", "/naruchnici/")]), body,
     [crumbs_schema([("Наръчници", "/naruchnici/")])], nav_active="/naruchnici/")

# ---------- начало ----------
popular = [c for c in CALCS if c["slug"] in ("zaplata","samoosiguryavane","svobodna-profesia","bolnichni","maichinstvo","naem","dds")]
hero_home = f"""<div class="home-hero"><div><h1>Колко ви остава от заплатата <span>през 2027 г.?</span></h1>
<p>Безплатни калкулатори в евро за заплата, осигуровки, данъци, болнични и майчинство. По новите ставки, без регистрация, всичко се смята във вашия браузър.</p>
<div class="chips">{''.join(f'<a href="/{c["slug"]}/">{e(c["short"])}</a>' for c in popular[1:6])}</div></div>
<form class="mini" data-calc="zaplata" data-nostore novalidate><div class="fields" style="gap:12px">
<div><span class="lbl">Изчисли от</span>{seg("mode", [("gross","Бруто"),("net","Нето")], "gross")}</div>
<div><label for="amount">Заплата в евро на месец</label><input id="amount" inputmode="decimal" value="1500"></div>
<input type="hidden" id="year" value="2027"><input type="hidden" id="tzpb" value="0.4"></div>
<div class="result" data-out aria-live="polite" style="margin-top:14px"></div>
<p style="margin:12px 0 0;font-size:15px"><a href="/zaplata/" style="color:inherit">Подробно изчисление и разход за работодателя →</a></p></form></div>"""
body = f"""<section class="section"><div class="wrap"><h2>Калкулатори</h2><p>Най-използваните инструменти. Всички са безплатни и се обновяват при всяка законова промяна.</p>{tiles(popular + [CAL])}
<p style="margin-top:18px"><a class="btn ghost" href="/kalkulatori/">Всички {len(CALCS) + 1} калкулатора</a></p></div></section>
<section class="section"><div class="wrap"><div class="split">
<div class="card"><h2 style="margin-top:0;font-size:26px">Какво се променя от 1 януари 2027 г.</h2>
<table><tbody><tr><td>Минимална работна заплата</td><td class="n"><b>660 €</b></td></tr><tr><td>Праг за регистрация по ДДС</td><td class="n"><b>60 000 €</b></td></tr>
<tr><td>Максимален осигурителен доход*</td><td class="n"><b>2 400 €</b></td></tr><tr><td>Майчинство, втора година*</td><td class="n"><b>450 €</b></td></tr><tr><td>Данък върху доходите</td><td class="n"><b>10%</b></td></tr></tbody></table>
<p class="hint">* По проекта на бюджета на ДОО.</p><a href="/naruchnici/promeni-2027/">Всички промени за 2027 г. →</a></div>
<div class="feature"><h2 style="margin-top:0;font-size:26px">Не пропускайте срок към НАП</h2><p>Изберете дейността си и добавете всички срокове за 2027 г. в календара на телефона, с напомняне 3 дни по-рано.</p><a class="btn" href="/danachen-kalendar/">Отвори данъчния календар</a></div>
</div></div></section>
<section class="section"><div class="wrap"><h2>Наръчници</h2><p>Кратко, ясно и с примерни изчисления.</p><div class="tiles">{''.join(f'<a class="tile" href="/naruchnici/{s}/"><b>{e(t)}</b><span>{e(d)}</span></a>' for s, t, d, _, _ in GUIDES[:4])}</div></div></section>"""
page("/", "Сметко: калкулатори за заплата, осигуровки и данъци 2027", "Безплатни калкулатори в евро: нетна заплата, осигуровки, данък при свободна професия, болнични, майчинство, наем, ДДС и кредит по ставките за 2027 г.",
     hero_home, body, [{"@context":"https://schema.org","@type":"WebSite","name":BRAND,"url":SITE_URL + "/","inLanguage":"bg"},
                       {"@context":"https://schema.org","@type":"Organization","name":BRAND,"url":SITE_URL + "/","logo":SITE_URL + "/assets/og/og.png"}], home=True)

# ---------- служебни ----------
page("/za-nas/", "За нас", "Какво е Сметко и как проверяваме ставките.", hero("За нас", "Безплатни и точни финансови калкулатори за България.", [("За нас", "/za-nas/")]),
     f'<div class="wrap pull"><div class="card prose"><p>{BRAND} е безплатен сайт с финансови калкулатори за България. Всяка ставка се проверява по официални източници (НАП, НОИ, Държавен вестник) и се обновява при законова промяна. Формулите се проверяват с автоматични тестове.</p><p>Резултатите са ориентировъчни. За конкретно решение се консултирайте със счетоводител.</p></div></div>')
page("/poveritelnost/", "Политика за поверителност", "Как Сметко обработва данни и бисквитки.", hero("Политика за поверителност", f"В сила от {UPDATED}.", [("Поверителност", "/poveritelnost/")]),
     """<div class="wrap pull"><div class="card prose"><p>Всички изчисления се извършват във вашия браузър. Въведените числа не се изпращат до наш сървър. За удобство последните въведени стойности се пазят локално във вашия браузър (localStorage) и можете да ги изтриете, като изчистите данните на сайта.</p>
<h2>Реклама и бисквитки</h2><p>Сайтът може да показва реклами чрез Google AdSense. Google и партньорите му използват бисквитки, за да показват реклами според посещенията ви на този и други сайтове. Можете да изключите персонализираните реклами в <a href="https://adssettings.google.com/" rel="nofollow noopener">настройките за реклами на Google</a>. Повече: <a href="https://policies.google.com/technologies/ads" rel="nofollow noopener">как Google използва бисквитки</a>.</p>
<h2>Партньорски връзки</h2><p>Някои връзки може да са партньорски. При покупка чрез тях може да получим комисиона без допълнителна цена за вас.</p>
<h2>Вашите права</h2><p>Съгласно GDPR имате право на достъп, корекция и изтриване на лични данни. Ние не събираме лични данни директно.</p></div></div>""")
page("/404.html", "Страницата не е намерена", "Страницата не е намерена.", '<div class="hero"><h1>Страницата не е намерена</h1><p class="lead">Може би търсите някой от калкулаторите.</p></div>',
     f'<div class="wrap pull">{tiles(popular)}</div>')

# ---------- sitemap, robots, favicon ----------
with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "".join(f"  <url><loc>{SITE_URL}{p}</loc><lastmod>{UPDATED_ISO}</lastmod></url>\n" for p in PAGES) + "</urlset>\n")
with open(os.path.join(ROOT, "robots.txt"), "w") as f: f.write(f"User-agent: *\nAllow: /\nSitemap: {SITE_URL}/sitemap.xml\n")
with open(os.path.join(ROOT, "assets", "favicon.svg"), "w") as f:
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#ff5c8a"/><text x="32" y="45" font-size="38" text-anchor="middle" fill="#0a2540" font-family="Arial" font-weight="700">€</text></svg>')
# данни за картинките за споделяне (рисуват се с tests/og.js)
with open(os.path.join(ROOT, "assets", "og", "pages.json") if os.path.isdir(os.path.join(ROOT, "assets", "og")) else os.devnull, "w", encoding="utf-8") as f:
    json.dump([{"file": "og.png", "title": "Калкулатори за заплата, осигуровки и данъци 2027"}] + [{"file": c["slug"] + ".png", "title": c["h1"]} for c in CALCS] +
              [{"file": "danachen-kalendar.png", "title": "Данъчен календар 2027"}], f, ensure_ascii=False)
print(f"Готово: {len(PAGES)} страници")
