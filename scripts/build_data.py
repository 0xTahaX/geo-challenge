# Builds data/geo.json from the curated table below (Persian country names: CLDR via babel).
import json
from pathlib import Path
from babel import Locale

fa = Locale("fa").territories
iso = {c["alpha_2"]: c["numeric"] for c in json.load(open("/usr/share/iso-codes/json/iso_3166-1.json"))["3166-1"]}
CONT = {"asia": "آسیا", "europe": "اروپا", "africa": "آفریقا", "namerica": "آمریکای شمالی",
        "samerica": "آمریکای جنوبی", "oceania": "اقیانوسیه"}
# code | capital | difficulty 1-3 | land neighbours ('-' = no border question)
TABLE = {
"asia": """IR تهران 1 IQ,TR,AM,AZ,TM,AF,PK
IQ بغداد 1 IR,TR,SY,JO,SA,KW
TR آنکارا 1 GR,BG,GE,AM,AZ,IR,IQ,SY
AF کابل 1 IR,TM,UZ,TJ,CN,PK
PK اسلام‌آباد 1 IR,AF,CN,IN
IN دهلی نو 1 PK,CN,NP,BT,BD,MM
CN پکن 1 RU,MN,KP,VN,LA,MM,IN,BT,NP,PK,AF,TJ,KG,KZ
JP توکیو 1 -
SA ریاض 1 JO,IQ,KW,QA,AE,OM,YE
KR سئول 2 KP
TH بانکوک 2 MM,LA,KH,MY
ID جاکارتا 2 MY,PG,TL
KZ آستانه 3 RU,CN,KG,UZ,TM
UZ تاشکند 3 KZ,KG,TJ,AF,TM
MN اولان‌باتور 3 RU,CN
NP کاتماندو 2 CN,IN
VN هانوی 2 CN,LA,KH
OM مسقط 2 AE,SA,YE""",
"europe": """FR پاریس 1 BE,LU,DE,CH,IT,ES,AD,MC,BR,SR
DE برلین 1 DK,PL,CZ,AT,CH,FR,LU,BE,NL
IT رم 1 FR,CH,AT,SI,SM,VA
ES مادرید 1 PT,FR,AD,MA,GI
GB لندن 1 IE
RU مسکو 1 NO,FI,EE,LV,LT,PL,BY,UA,GE,AZ,KZ,CN,MN,KP
GR آتن 2 AL,MK,BG,TR
PT لیسبون 2 ES
SE استکهلم 2 NO,FI
NO اسلو 2 SE,FI,RU
PL ورشو 2 DE,CZ,SK,UA,BY,LT,RU
CH برن 2 DE,FR,IT,AT,LI
AT وین 2 DE,CZ,SK,HU,SI,IT,CH,LI
UA کی‌یف 2 RU,BY,PL,SK,HU,RO,MD
RO بخارست 3 UA,MD,BG,RS,HU
HU بوداپست 3 AT,SK,UA,RO,RS,HR,SI""",
"africa": """EG قاهره 1 LY,SD,IL,PS
DZ الجزیره 2 MA,TN,LY,NE,ML,MR,EH
MA رباط 2 -
LY طرابلس 2 EG,SD,TD,NE,DZ,TN
SD خارطوم 2 EG,LY,TD,CF,SS,ET,ER
ET آدیس‌آبابا 2 ER,DJ,SO,KE,SS,SD
KE نایروبی 2 ET,SO,TZ,UG,SS
NG ابوجا 2 BJ,NE,TD,CM
TN تونس 2 DZ,LY
TZ دودوما 3 KE,UG,RW,BI,CD,ZM,MW,MZ
GH آکرا 3 CI,BF,TG
AO لواندا 3 CD,CG,ZM,NA
MG آنتاناناریوو 3 -
SN داکار 3 MR,ML,GN,GW,GM""",
"namerica": """US واشینگتن دی‌سی 1 CA,MX
CA اتاوا 1 US
MX مکزیکوسیتی 1 US,GT,BZ
CU هاوانا 2 -
GT گواتمالاسیتی 3 MX,BZ,HN,SV
PA پاناماسیتی 3 CR,CO
CR سن خوسه 3 NI,PA
JM کینگستون 3 -""",
"samerica": """BR برازیلیا 1 UY,AR,PY,BO,PE,CO,VE,GY,SR,FR
AR بوئنوس آیرس 1 CL,BO,PY,BR,UY
CL سانتیاگو 2 PE,BO,AR
PE لیما 2 EC,CO,BR,BO,CL
CO بوگوتا 2 PA,VE,BR,PE,EC
VE کاراکاس 2 CO,BR,GY
EC کیتو 3 CO,PE
UY مونته‌ویدئو 3 AR,BR
PY آسونسیون 3 AR,BR,BO""",
"oceania": """AU کانبرا 1 -
NZ ولینگتن 2 -
PG پورت مورسبی 3 ID
FJ سووا 3 -""",
}
countries = []
for cont, block in TABLE.items():
    for line in block.splitlines():
        code, rest = line.split(" ", 1)
        cap, level, nb = rest.rsplit(" ", 2)
        nbs = [] if nb == "-" else nb.split(",")
        countries.append({"code": code, "num": iso[code], "name": fa[code], "capital": cap, "continent": cont,
                          "level": int(level), "neighbors": nbs, "neighborNames": [fa[n] for n in nbs]})

# Hand-written knowledge / landform / climate questions: continent, level, prompt, correct, 3 wrong, explanation
K = [
("asia",1,"بلندترین قلهٔ جهان کدام است؟","اورست",["کی۲","دماوند","کلیمانجارو"],"اورست در رشته‌کوه هیمالیا بلندترین قله از سطح دریاست."),
("asia",1,"بلندترین قلهٔ ایران کدام است؟","دماوند",["سبلان","دنا","علم‌کوه"],"دماوند در رشته‌کوه البرز است."),
("asia",2,"طولانی‌ترین رود آسیا کدام است؟","یانگ‌تسه",["گنگ","مکونگ","دجله"],"یانگ‌تسه در چین جریان دارد."),
("asia",3,"عمیق‌ترین دریاچهٔ جهان کدام است؟","بایکال",["خزر","تانگانیکا","ویکتوریا"],"دریاچهٔ بایکال در سیبری است."),
("europe",1,"کدام رشته‌کوه در فرانسه، سوئیس و ایتالیا کشیده شده است؟","آلپ",["آند","زاگرس","اطلس"],"آلپ بزرگ‌ترین رشته‌کوه مرکز اروپاست."),
("europe",2,"طولانی‌ترین رود اروپا کدام است؟","ولگا",["دانوب","راین","سن"],"ولگا در روسیه جریان دارد و به دریای خزر می‌ریزد."),
("europe",3,"اقلیم غالب سواحل جنوبی اروپا چیست؟","مدیترانه‌ای",["قطبی","استوایی","بیابانی"],"تابستان گرم و خشک و زمستان ملایم و بارانی دارد."),
("africa",1,"بزرگ‌ترین بیابان گرم جهان کدام است؟","صحرا",["گبی","کالاهاری","لوت"],"صحرا بخش بزرگی از شمال آفریقا را پوشانده است."),
("africa",1,"کدام رود از مصر می‌گذرد و به دریای مدیترانه می‌ریزد؟","نیل",["کنگو","نیجر","زامبزی"],"رود نیل به سوی شمال جریان دارد."),
("africa",2,"بلندترین قلهٔ آفریقا کدام است؟","کلیمانجارو",["کنیا","توبقال","البروس"],"کلیمانجارو در تانزانیا است."),
("africa",2,"اقلیم غالب حوضهٔ رود کنگو چیست؟","استوایی مرطوب",["بیابانی","مدیترانه‌ای","قطبی"],"بارش فراوان سبب رشد جنگل‌های بارانی شده است."),
("namerica",2,"کدام رشته‌کوه در غرب آمریکای شمالی قرار دارد؟","راکی",["آپالاش","اورال","آند"],"کوه‌های راکی از کانادا تا ایالات متحده کشیده شده‌اند."),
("namerica",2,"رود می‌سی‌سی‌پی به کجا می‌ریزد؟","خلیج مکزیک",["اقیانوس آرام","خلیج هادسون","دریای کارائیب"],"این رود از شمال به جنوب ایالات متحده جریان دارد."),
("samerica",1,"طولانی‌ترین رشته‌کوه خشکی‌های جهان کدام است؟","آند",["هیمالیا","راکی","آلپ"],"آند در امتداد غرب آمریکای جنوبی است."),
("samerica",1,"پرآب‌ترین رود جهان کدام است؟","آمازون",["نیل","یانگ‌تسه","کنگو"],"حجم آب آمازون از هر رود دیگری بیشتر است."),
("samerica",3,"بیابان آتاکاما بیشتر در کدام کشور است؟","شیلی",["برزیل","ونزوئلا","اروگوئه"],"آتاکاما از خشک‌ترین مناطق جهان است."),
("oceania",2,"دیوارهٔ بزرگ مرجانی در نزدیکی کدام کشور است؟","استرالیا",["نیوزیلند","فیجی","اندونزی"],"این دیواره در شمال‌شرقی استرالیا قرار دارد."),
("oceania",2,"اقلیم غالب بخش مرکزی استرالیا چیست؟","خشک و بیابانی",["قطبی","استوایی مرطوب","مدیترانه‌ای"],"بخش‌های داخلی استرالیا بارش کمی دارند."),
]
knowledge = [dict(zip(["continent","level","prompt","answer","wrong","explain"], r)) for r in K]
Path("data/geo.json").write_text(json.dumps({"continents": CONT, "countries": countries, "knowledge": knowledge}, ensure_ascii=False, indent=1))

# Flags: render the TeX 'worldflags' drawings to SVG
import subprocess, tempfile, shutil
for c in countries:
    out = Path(f"public/flags/{c['code'].lower()}.svg")
    if out.exists(): continue
    with tempfile.TemporaryDirectory() as d:
        Path(d, "f.tex").write_text("\\documentclass[border=0pt]{standalone}\\usepackage{worldflags}\\begin{document}\\worldflag[width=60mm,framewidth=0mm]{%s}\\end{document}" % c["code"])
        r = subprocess.run(["pdflatex", "-interaction=nonstopmode", "-halt-on-error", "f.tex"], cwd=d, capture_output=True)
        if r.returncode: print("flag failed", c["code"]); continue
        subprocess.run(["pdftocairo", "-svg", f"{d}/f.pdf", str(out)], check=True)
print(len(countries), "countries")
