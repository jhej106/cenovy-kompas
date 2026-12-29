# Právní ujednání, vyloučení odpovědnosti a pravidla provozu (LEGAL & DISCLAIMER)

> **Důležité upozornění:** Tento dokument popisuje technická a organizační opatření (princip *Legal & Compliance by Design*) implementovaná v open-source softwaru **Cenový Kompas**. Text nepředstavuje formální právní poradenství ani právní stanovisko advokáta. Software i veškeré výstupy jsou poskytovány zdarma, „tak jak stojí a leží“ (*AS IS*), bez záruky jakéhokoliv druhu.

---

## 1. Nezávislost a nekomerční povaha projektu

1. **Cenový Kompas** je nezávislý, komunitní a vzdělávací open-source software šířený pod licencí [MIT](./LICENSE).
2. Projekt není provozován, sponzorován, schválen ani jinak propojen se společnostmi provozujícími obchodní řetězce **Albert**, **Lidl**, **Kaufland**, **Penny**, **Billa**, **Globus** ani s žádným výrobcem potravin či spotřebního zboží.
3. Projekt je striktně **nekomerční**: neobsahuje žádnou placenou reklamu, žádné affiliate (provizní) odkazy, žádné placené předplatné ani neprodává žádná data třetím stranám.

---

## 2. Ochranné známky a označení obchodníků

1. Veškeré názvy obchodních řetězců (*Albert*, *Lidl*, *Kaufland*, *Penny*, *Billa*, *Globus*), názvy jejich věrnostních programů (*Můj Albert*, *Lidl Plus*, *Kaufland Card*, *PENNY karta*, *BILLA Klub*, *Můj Globus*) a názvy značek jednotlivých výrobců jsou ochrannými známkami nebo obchodními firmami příslušných vlastníků.
2. V aplikaci jsou tyto názvy užity výhradně v prosté textové podobě pro **nominativní (popisné) účely informování spotřebitele** o tom, ve které prodejně byla daná cena zaznamenána.
3. Projekt **neobsahuje a nepoužívá žádná grafická loga, firemní ikony ani registrované fonty** obchodních řetězců. V uživatelském rozhraní slouží k rychlé orientaci výhradně vlastní neutrální kruhové štítky s iniciálami (`AL`, `LI`, `KA`, `PE`, `BI`, `GL`) v barvách vlastního design systému aplikace.

---

## 3. Autorské právo a pravidlo „Zero-Retention“

1. **Fakta vs. autorské dílo:** Samotný název výrobku, hmotnost/objem balení, peněžní částka v Kč, doba trvání nabídky a čárový kód (EAN) představují objektivní tržní fakta, která jako taková nepodléhají autorskoprávní ochraně. Naopak grafické zpracování akčních letáků, PDF dokumenty, produktové fotografie a reklamní slogany jsou chráněnými autorskými díly.
2. **Technické pravidlo Zero-Retention:**
   - Zpracování PDF letáků a vyrenderovaných náhledů stránek probíhá výhradně v dočasném systémovém adresáři (`tempfile.TemporaryDirectory`).
   - Ihned po automatizované extrakci prostých textových a číselných faktů jsou zdrojový PDF soubor i veškeré dočasné rastrové náhledy stránek **okamžitě a nenávratně odstraněny z disku** (garantováno blokem `try ... finally`).
   - Konfigurace `.gitignore` i automatizované testy v CI (`test_legal_compliance.py`) striktně blokují uložení jakéhokoliv `.pdf` letáku nebo stažených obrázků obchodníků do repozitáře.
3. **Vizuální prvky v aplikaci:**
   - Ve výchozím stavu zobrazuje aplikace výhradně vlastní nebo MIT-licencované vektorové ikony kategorií zboží.
   - Uživatel si může ve svém prohlížeči dobrovolně (opt-in, výchozí stav: **VYPNUTO**) zapnout zobrazování fotografií produktů z otevřené komunitní databáze **Open Food Facts** s viditelnou licenční atribucí (`ODbL 1.0 / CC-BY-SA 3.0`).

---

## 4. Objektivní matematická prezentace a ochrana dobré pověsti

1. Aplikace hodnotí nabídky výhradně na základě transparentních matematických vzorců popsaných v dokumentu [METHODOLOGY.md](./METHODOLOGY.md) (porovnání jednotkové ceny s historickým mediánem, četností opakování a ročním percentilem).
2. Projekt nevynáší hodnotící soudy o obchodních praktikách ani o zákonnosti slevových akcí jednotlivých prodejců.
3. Automatizovaný modul `legal_guard.py` před každým zveřejněním kontroluje, že uživatelské rozhraní ani generované datové výstupy neobsahují žádné pejorativní, obviňující či znevažující výrazy a používají výhradně ověřitelná číselná tvrzení.

---

## 5. Databázová práva EU (*sui generis*) a šetrný přístup k serverům

1. Výchozí zdrojový repozitář projektu obsahuje samotný softwarový engine, otevřenou metodiku a syntetická (uměle generovaná) demonstrační data – nikoliv hromadně zkopírované databáze třetích stran.
2. Síťové adaptéry v projektu:
   - striktně respektují pravidla v souboru `robots.txt` cílového serveru (`RobotsGuard`),
   - uplatňují šetrné časové rozestupy mezi požadavky (`PoliteRateLimiter`) a podmíněné HTTP dotazy (`ETag` / `If-Modified-Since`), takže při nezměněném souboru nepřenášejí žádná zbytečná data,
   - nikdy neobcházejí přihlašovací brány, platební brány ani ochranné prvky proti automatizovanému přístupu.

---

## 6. Informativní charakter dat a vyloučení odpovědnosti

1. Data v aplikaci vznikají automatizovaným strojovým čtením (Vision AI / OCR) nebo komunitním zadáním. Přestože data procházejí pětifázovou kontrolou kvality (*Quality Gate*), může při rozpoznávání obrazu dojít k chybě v názvu, gramáži, ceně nebo podmínce akce (např. omezení na počet kusů či věrnostní kartu).
2. **Údaje v aplikaci nejsou návrhem na uzavření kupní smlouvy.** Rozhodující a právně závazná je vždy aktuální cenovka a obchodní podmínky přímo v konkrétní kamenné prodejně.
3. Autoři a přispěvatelé projektu nenesou žádnou odpovědnost za případnou majetkovou či nemajetkovou újmu vzniklou spolehnutím se na informace zobrazené v této aplikaci.

---

## 7. Postup pro hlášení chyb a ochrana práv (Notice & Takedown)

Pokud jste zástupcem obchodního řetězce, výrobcem nebo spotřebitelem a:
- narazili jste na chybně rozpoznanou cenu, gramáž či platnost akce, nebo
- se domníváte, že konkrétní záznam či způsob získávání dat ve spuštěné instanci projektu zasahuje do vašich práv,

využijte prosím následující rychlý postup **Notice & Takedown**:

1. **Otevřete hlášení na GitHubu** pomocí připravené šablony **[Oprava dat / Notice & Takedown](./.github/ISSUE_TEMPLATE/data_correction.yml)** (případně kontaktujte správce dané instance na kontaktní adrese uvedené v profilu jeho repozitáře).
2. Uveďte prosím:
   - identifikaci dotčeného produktu nebo adaptéru,
   - popis nepřesnosti nebo namítaného zásahu do práv,
   - požadovaný způsob nápravy (oprava údaje, přesun položky do karantény, vypnutí konkrétního zdroje).
3. Správce projektu po ověření podnětu sporný záznam bez zbytečného odkladu opraví, přesune do interní karantény (`quarantine_queue`) nebo upraví konfiguraci adaptéru v `chains_sources.yaml`.

---

## 8. Pravidla pro přispěvatele (Contributors)

Každý přispěvatel zasláním Pull Requestu potvrzuje, že jeho příspěvek neobsahuje žádná cizí autorská díla (PDF letáky, fotografie, loga), neporušuje pravidla v [CONTRIBUTING.md](./CONTRIBUTING.md) a může být šířen pod licencí [MIT](./LICENSE).
