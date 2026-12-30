# Roadmapa budoucího rozvoje – Cenový Kompas

**Cenový Kompas** má jasnou minimalistickou filozofii: dělat **jednu věc maximálně přehledně, rychle a čistě na oko** – ukazovat čistá matematická fakta o vývoji cen potravin bez vizuálního smogu, bez účtů, bez sledování a s provozem infrastruktury za **0 Kč**.

---

## Přehled verzí

```mermaid
flowchart TD
    v10["v1.0 – Česká PWA pro 5 řetězců (Hotovo)"] --> v11["v1.1 – Pokročilé filtry (0 Kč) a O aplikaci (Hotovo)"]
    v11 --> v12["v1.2 – Anglická dokumentace repozitáře (Hotovo)"]
    v12 --> v121["v1.2.1 – Oprava multipacků a jednotkových cen (Hotovo)"]
    v121 --> v13["v1.3 – Přepínač jazyka CZ / EN přímo v aplikaci (Hotovo)"]
    v13 --> v14["v1.4 – Deep-link sdílení, Watchlist notifikace a nejbližší pobočky (Hotovo)"]
    v14 --> v141["v1.4.1 – Podstránka Roadmapa projektu přímo v aplikaci (Hotovo)"]
    v141 --> v15["v1.5 – Výběr poboček podle měst, Matcher v2 a offline režim (Hotovo)"]
    v15 --> v16["v1.6 – Statistiky v O aplikaci, běžné ceny a hlášení chyb (Hotovo)"]
    v16 --> v161["v1.6.1 – Sleek redesign roadmapy a plán UI reworku v1.7 (Hotovo)"]
    v161 --> v17["v1.7 – Nordic Graphite rework UI (v1.7.0–v1.7.3 Hotovo)"]
    v17 --> v18["v1.8 – Přidání řetězce Globus (Hotovo)"]
    v18 --> v19["v1.9 – Matcher v3 (Hotovo)"]
    v19 --> v2["V2 – Kompletní rework UI (Tactile Nordic Graphite) (Hotovo)"]
```

---

## Hotovo (`v1.0` až `V2`)

- [x] **`V2` – Kompletní rework UI (Tactile Nordic Graphite) + oprava více variant balení · `0 Kč`:**
  - *Fyzikální mikrointerakce (GPU 60 FPS, 0 kB animačních knihoven):* `toggle squish` přepínače, `micro-jelly` tlačítka, `liquid/ink fill` efekty na hlavních akcích, `slingshot slider` (filtr minimálního skóre a rychlé nastavení cílové ceny ve Watchlistu i detailu produktu), `Gesture Spring Bottom Sheet` (zavírání švihem palce na mobilu), jemná Android haptika a plné respektování `prefers-reduced-motion`.
  - *Ovládání jednou rukou & Pure Black AMOLED:* Auto-hide horní lišta na mobilu při scrollování dolů, posuvné černobílé pilulky (*sliding pills*), *View Transitions* při přepínání pohledů, monochromatické skeleton načítání, volitelný *Pure Black AMOLED* tmavý režim (`#000000`) a pružinové plovoucí toasty.
  - *Oprava více velikostí balení v grafu & nejvýhodnější varianta:* Konec planého hlášení změny gramáže u souběžně prodávaných velikostí (např. *Coca-Cola* 2 l / 1,32 l / 0,5 l), oddělené barevně rozlišené křivky pro každou velikost s filtrovacími pilulkami, oprava překrývajícího se svislého popisku u osy Y a nový faktický štítek **Nejvýhodnější balení / varianta** s přesnou úsporou za jednotku.
  - *6M Price Range Bar & úklid odkazů:* Kompaktní ukazatel polohy dnešní ceny mezi 6M minimem, mediánem a maximem na kartách i v detailu produktu; přesun **GitHub projektu** (`jhej106/cenovy-kompas`) do *O aplikaci* a nahrazení v *O mně* za **Můj GitHub** (`github.com/jhej106`).
- [x] **`v1.9.0` – Matcher v3 (přesnější párování produktů napříč 6 řetězci) · `0 Kč`:** Tvrdá zeď značek a izolace privátních řad (*Královské, Excellent, Dobré maso, Řezníkův talíř, Pikok, K-Classic, Jarmark, Globus* aj.), rozlišení variant (druhy masa, klobás, příchutě, stupně piva, káva, 5l sudy, kombo nabídky, vrstvy papíru), oprava metráže rolí (`16x18 m` -> `16 ks`), sjednocení Fáze 3 Quality Gate a zpětné vyčištění SQLite databáze bez volání Vision AI.
- [x] **`v1.8.0` – Rozšíření o další český řetězec: Globus (`GL`):** Plná integrace 16 českých hypermarketů Globus (zóna `globus_hypermarket`, `#ea580c`) včetně věrnostního programu *Můj Globus*, čtení hlavního kompletního letáku přes Cloudflare CDN (`action-offers.globus.cz` + `offer_etag` deduplikace), respektování `robots.txt` a pravidla Zero-Retention.
- [x] **`v1.7.3` – Přesun věrnostního štítku na kartách & oprava legendy grafu:** Oddělení štítku věrnostního programu vedle jednotkové ceny (konec roztahování karet na mobilu), responzivní HTML legenda nad plátnem schůdkového grafu (bez překrývání bodů účtenek) a čitelný popisek 180d mediánu.
- [x] **`v1.7.2` – Nové minimalistické černobílé logo, favicon a PWA ikony:** Vlastní geometrický znak kompasu tvořící „C“ (`BrandMark.tsx`), SVG i ostré PNG ikony včetně Android `maskable` a iOS `apple-touch-icon` + barevná lišta `#111111`.
- [x] **`v1.7.1` – Mobilní doladění (360 px):** Oprava oříznutí názvu a zalamování tlačítka poboček v hlavičce, oprava přetékajícího `<select>` řazení, kompaktnější filtry a automatické doscrollování aktivní kategorie na úzkých telefonech.
- [x] **`v1.7.0` – Kompletní rework UI (Nordic Graphite) & každodenní komfort:** Monochromatický design *Nordic Graphite* (čistý bílý/uhlový základ, tenké linky, ostrá typografie, barevně rozlišené bubliny řetězců a čtvercové známky `A–D`), přepínač **Karty ↔ Kompaktní řádky**, tiché skrytí kategorií v Nastavení, mobilní Bottom Sheet detail produktu a klávesové zkratky (`/` a `Esc`).
- [x] **`v1.6.1` – Sleek redesign podstránky Roadmapa & plán kompletního reworku UI:** Čistší redakční časová osa bez zbytečných krabiček a příprava konceptu vyváženého, lidsky působícího designu pro `v1.7`.
- [x] **`v1.6` – Transparentní statistiky, komunitní běžné ceny a hlášení chyb:** Rozbalovací podrobné statistiky v *O aplikaci* (měsíční historie AI nákladů, počet zpracovaných letáků, zachycené položky Quality Gatem a čerstvost každého z 5 řetězců), nenápadné odkazy *„Nahlásit chybu ceny“* a *„Přidat běžnou cenu z regálu“* v detailu produktu a šablona + GitHub formulář pro komunitní běžné ceny.
- [x] **`v1.5` – Přehlednější výběr poboček podle měst, Matcher v2 a offline režim v obchodě:** Nový výběr poboček bez dlouhého scrollování (*Podle města / Podle řetězce / Moje vybrané*, čipy měst a *„Vybrat vše v městě“*), vylepšené párování stejných produktů napříč řetězci (Matcher v2) a tichý offline režim s rozšířenou PWA mezipamětí pro supermarkety bez mobilního signálu.
- [x] **`v1.4.1` – Podstránka „Roadmapa projektu“ přímo v aplikaci:** Přehled hotových i chystaných verzí přístupný přímo z okna *O aplikaci* i sdílitelnou adresou `?view=roadmap` (v češtině i angličtině).
- [x] **`v1.4` – Deep-link sdílení, Watchlist upozornění + lokální notifikace a nejbližší pobočky:** Přímé sdílení produktů (`?product=...`), horní banner při poklesu pod cílovou cenu + volitelné lokální PWA notifikace (0 serverů), rozšíření na **21 českých měst (101 poboček)** a 100% lokální GPS vyhledání nejbližších prodejen.
- [x] **`v1.3` – Dvojjazyčné rozhraní aplikace (`CZ / EN` přepínač v PWA):** Lehký jazykový slovník (`frontend/src/i18n/`) bez externích knihoven, přepínač v hlavičce i v Nastavení, anglické kategorie, podkategorie, grafy, metodika i vysvětlení ratingu při zachování originálních českých názvů produktů.
- [x] **`v1.2.1` – Oprava multipacků a jednotkových cen:** Přesné rozlišení uzavřených multipacků (nanuky, kapsičky, nápojové balíky) od skutečných množstevních slev + podpora rozsahových balení (`6 × 45–55 ml`).
- [x] **`v1.2` – Anglická dokumentace repozitáře:** `README_EN.md`, `docs/en/METHODOLOGY_EN.md` a `docs/en/SETUP_EN.md`.
- [x] **`v1.1` – Pokročilé filtry (0 Kč) a sekce „O aplikaci“:** Deterministické podkategorie v rozbalovacím šuplíku (*Zmrzlina, Maso a uzeniny, Káva a čaj* atd.) bez nákladů na AI + přehled živých provozních nákladů a odkaz na dobrovolnou podporu přes Liberapay.
- [x] **`v1.0` – Jádro aplikace pro 5 českých řetězců:** Automatické 2× denní hlídání letáků (Albert, Lidl, Kaufland, Penny, Billa), Vision AI s finanční brzdou pod 80 Kč/měsíc, 5fázový Quality Gate, schůdkové grafy a Rating `A` až `D`.

---

## Plánované verze

Všechny hlavní milníky včetně **V2** jsou vydané. Případné další nápady evidujeme v sekci níže, aby aplikace zůstala maximálně přehledná a klidná.

---

## Možná do neurčita (jen pokud nepřehltí rozhraní)

- [ ] **Štítky „Končí dnes/zítra“ a náhled budoucích letáků („Od středy“):** Zatím odloženo na neurčito – zvážíme teprve tehdy, pokud půjde zobrazit úplně nenápadně bez vizuálního zahlcení karet produktů.
- [ ] **Export historie cen produktu (CSV):** Nenápadný odkaz schovaný až uvnitř rozbaleného matematického rozboru pro otevřenou analýzu dat.

---

## Co do aplikace záměrně přidávat NEBUDEME (Ochrana jednoduchosti)

Aby Cenový Kompas zůstal rychlý, přehledný a čistý na oko, držíme tyto pevné hranice:
- **Žádná umělá inteligence přímo v uživatelské aplikaci:** Žádní chatboti, AI asistenti ani našeptávače na webu. Uživatel vidí výhradně čistá čísla, matematiku a grafy.
- **Žádné nákupní seznamy ani plánovače košíků:** Aplikace slouží k rychlému ověření výhodnosti cen, ne jako úkolníček.
- **Žádná registrace, reklamy, sledovací cookies ani placené servery.**
- **Bez řetězce Tesco:** Vzhledem k dlouhodobé nejistotě jeho dalšího působení na trhu neplánujeme přidávat Tesco.
