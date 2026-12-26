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
    v141 --> v15["v1.5 – Přehlednější výběr poboček podle měst, Matcher v2 a offline režim"]
    v15 --> v16["v1.6 – Statistiky v O aplikaci, komunitní běžné ceny a hlášení chyb"]
    v16 --> v17["v1.7 – Čistý komfort (kompaktní řádky, skrytí kategorií, zkratky)"]
    v17 --> v18["v1.8 – Přidání řetězce Globus"]
```

---

## Hotovo (`v1.0` až `v1.4.1`)

- [x] **`v1.0` – Jádro aplikace pro 5 českých řetězců:** Automatické 2× denní hlídání letáků (Albert, Lidl, Kaufland, Penny, Billa), Vision AI s finanční brzdou pod 80 Kč/měsíc, 5fázový Quality Gate, schůdkové grafy a Rating `A` až `D`.
- [x] **`v1.1` – Pokročilé filtry (0 Kč) a sekce „O aplikaci“:** Deterministické podkategorie v rozbalovacím šuplíku (*Zmrzlina, Maso a uzeniny, Káva a čaj* atd.) bez nákladů na AI + přehled živých provozních nákladů a odkaz na dobrovolnou podporu přes Liberapay.
- [x] **`v1.2` – Anglická dokumentace repozitáře:** `README_EN.md`, `docs/en/METHODOLOGY_EN.md` a `docs/en/SETUP_EN.md`.
- [x] **`v1.2.1` – Oprava multipacků a jednotkových cen:** Přesné rozlišení uzavřených multipacků (nanuky, kapsičky, nápojové balíky) od skutečných množstevních slev + podpora rozsahových balení (`6 × 45–55 ml`).
- [x] **`v1.3` – Dvojjazyčné rozhraní aplikace (`CZ / EN` přepínač v PWA):** Lehký jazykový slovník (`frontend/src/i18n/`) bez externích knihoven, přepínač v hlavičce i v Nastavení, anglické kategorie, podkategorie, grafy, metodika i vysvětlení ratingu při zachování originálních českých názvů produktů.
- [x] **`v1.4` – Deep-link sdílení, Watchlist upozornění + lokální notifikace a nejbližší pobočky:** Přímé sdílení produktů (`?product=...`), horní banner při poklesu pod cílovou cenu + volitelné lokální PWA notifikace (0 serverů), rozšíření na **21 českých měst (101 poboček)** a 100% lokální GPS vyhledání nejbližších prodejen.
- [x] **`v1.4.1` – Podstránka „Roadmapa projektu“ přímo v aplikaci:** Přehled hotových i chystaných verzí přístupný přímo z okna *O aplikaci* i sdílitelnou adresou `?view=roadmap` (v češtině i angličtině).

---

## Plánované verze

### `v1.5` – Přehlednější výběr poboček, Matcher v2 a offline režim v obchodě · `0 Kč`
- [ ] **Nový systém výběru poboček bez zbytečného scrollování (`BranchSelector v2`):**
  - Místo procházení dlouhého seznamu všech poboček přímý výběr **podle města** (rychlý výběr města z čipů nebo našeptávače → zobrazí jen prodejny v daném městě + tlačítko *„Vybrat vše v městě“* a záložka *„Jen moje vybrané“*).
- [ ] **Chytřejší párování stejného zboží napříč řetězci (Matcher v2):**
  - Lepší deterministická normalizace slovosledu, značek a variant balení, aby se totožné výrobky z Albertu, Lidlu, Kauflandu, Penny i Billy ještě přesněji slučovaly do jedné karty a zpřesňovaly srovnání konkurence (`market_score`).
- [ ] **Spolehlivý offline režim pro prodejny bez signálu:**
  - V halách supermarketů často vypadává mobilní síť – aplikace rozpozná výpadek, zobrazí nenápadnou tichou informaci (*„Offline – naposledy stažená data“*) a plynule ukáže nabídky z lokální mezipaměti.

### `v1.6` – Transparentní statistiky, komunitní běžné ceny a hlášení chyb · `0 Kč`
- [ ] **Rozšířený přehled transparentnosti v „O aplikaci“:**
  - Historie měsíčních nákladů na Vision AI, počet zpracovaných letáků, počet položek zachycených Quality Gatem do karantény a datum posledního letáku pro každý z 5 řetězců (vše z již existujících tabulek SQLite přes `meta.json`).
- [ ] **Nenápadné tlačítko „Nahlásit chybu ceny“ v detailu produktu:**
  - Textový odkaz na spodu detailu produktu otevře předvyplněný GitHub Issue formulář (`data_correction.yml`) s ID produktu, cenou a obchodem, aby šlo rychle opravit případný překlep z letáku.
- [ ] **Snadnější přidávání běžných regálových cen komunitou:**
  - Jednoduchá šablona pro vkládání běžných (neakčních) cen do `data/community_receipts/`, aby grafy a rating ukazovaly i porovnání oproti standardní ceně mimo leták.

### `v1.7` – Čistší každodenní komfort (méně smogu, rychlejší prohlížení) · `0 Kč`
- [ ] **Kompaktní řádkový režim (přepínač Karty ↔ Řádky):**
  - Volitelné ultra-čisté řádkové zobrazení pro rychlé projetí desítek slev na jedné obrazovce mobilu (název, cena, jednotková cena a známka na jednom řádku).
- [ ] **Skrytí kategorií, které nenakupuji (v Nastavení):**
  - Možnost tiše skrýt vybrané kategorie či podkategorie (např. *Pro mazlíčky* nebo *Alkohol*), aby byla hlavní stránka ještě klidnější na oko.
- [ ] **Klávesové zkratky na počítači:**
  - Nulový vizuální prvek navíc – `/` ihned zaměří vyhledávání, `Esc` zavře otevřené okno detailu nebo nastavení.

### `v1.8` – Rozšíření o další český řetězec: Globus · `~ +5 až +8 Kč/měsíc`
- [ ] **Přidání adaptéru pro Globus (`GL`):**
  - Plná integrace letáků Globusu včetně respektování `robots.txt`, Zero-Retention PDF zpracování a věrnostního programu *Můj Globus* (stále hluboko pod měsíčním limitem 80 Kč).

---

## Možná do neurčita (jen pokud nepřehltí rozhraní)

- [ ] **Štítky „Končí dnes/zítra“ a náhled budoucích letáků („Od středy“):** Zatím odloženo na neurčito – zvážíme teprve tehdy, pokud půjde zobrazit úplně nenápadně bez vizuálního zahlcení karet produktů.
- [ ] **Export historie cen produktu (CSV):** Nenápadný odkaz schovaný až uvnitř rozbaleného matematického rozboru pro otevřenou analýzu dat.

---

## Co do aplikace záměrně přidávat NEBUDEME (Ochrana jednoduchosti)

Aby Cenový Kompas zůstal rychlý, přehledný a čistý na oko, držíme tyto pevné hranice:
- **Žádná umělá inteligence přímo v uživatelské aplikaci:** Žádní chatboti, AI asistenti ani našeptávače na webu. Uživatel vidí výhradně čistá čísla, matematiku a grafy.
- **Žádné nákupní seznamy ani plánovače košíků:** Aplikace slouží k rychlému ověření výhodnosti cen, ne jako úkolníček.
- **Žádné účty, reklamy, sledovací cookies ani placené servery.**
- **Bez řetězce Tesco:** Vzhledem k dlouhodobé nejistotě jeho dalšího působení na trhu neplánujeme přidávat Tesco.
