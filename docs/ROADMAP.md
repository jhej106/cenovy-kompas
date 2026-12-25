# Roadmapa budoucího rozvoje – Cenový Kompas

**Cenový Kompas** má jasnou minimalistickou filozofii: dělat **jednu věc maximálně přehledně, rychle a spolehlivě** – ukazovat čistá matematická fakta o vývoji cen potravin bez vizuálního smogu, bez účtů, bez sledování a s provozem infrastruktury za **0 Kč**.

---

## Přehled verzí

```mermaid
flowchart TD
    v10["v1.0 – Česká PWA pro 5 řetězců (Hotovo)"] --> v11["v1.1 – Pokročilé filtry (0 Kč) a O aplikaci (Hotovo)"]
    v11 --> v12["v1.2 – Anglická dokumentace repozitáře (Hotovo)"]
    v12 --> v121["v1.2.1 – Oprava multipacků a jednotkových cen (Hotovo)"]
    v121 --> v13["v1.3 – Přepínač jazyka CZ / EN přímo v aplikaci"]
    v13 --> v14["v1.4 – Deep-link sdílení, Watchlist notifikace a nejbližší pobočky"]
    v14 --> v15["v1.5 – Matcher v2, statistiky v O aplikaci a komunitní běžné ceny"]
    v15 --> v16["v1.6 – Přidání řetězce Globus"]
```

---

## Hotovo (`v1.0` až `v1.2.1`)

- [x] **`v1.0` – Jádro aplikace pro 5 českých řetězců:** Automatické 2× denní hlídání letáků (Albert, Lidl, Kaufland, Penny, Billa), Vision AI s finanční brzdou pod 80 Kč/měsíc, 5fázový Quality Gate, schůdkové grafy a Rating `A` až `D`.
- [x] **`v1.1` – Pokročilé filtry (0 Kč) a sekce „O aplikaci“:** Deterministické podkategorie v rozbalovacím šuplíku (*Zmrzlina, Maso a uzeniny, Káva a čaj* atd.) bez nákladů na AI + přehled živých provozních nákladů a odkaz na dobrovolnou podporu přes Liberapay.
- [x] **`v1.2` – Anglická dokumentace repozitáře:** `README_EN.md`, `docs/en/METHODOLOGY_EN.md` a `docs/en/SETUP_EN.md`.
- [x] **`v1.2.1` – Oprava multipacků a jednotkových cen:** Přesné rozlišení uzavřených multipacků (nanuky, kapsičky, nápojové balíky) od skutečných množstevních slev + podpora rozsahových balení (`6 × 45–55 ml`).

---

## Plánované verze

### `v1.3` – Dvojjazyčné rozhraní aplikace (`CZ / EN` přepínač v PWA) · `0 Kč`
- [ ] **Lehký jazykový slovník (`frontend/src/i18n/`):** Čistý překlad pro češtinu a angličtinu bez těžkých externích knihoven, který nezpomalí načítání na mobilu.
- [ ] **Přepínač `CZ / EN` v Nastavení (a hlavičce):**
  - Přeloží všechny ovládací prvky, kategorie, podkategorie, filtry, popisky schůdkových grafů, věty matematického rozboru i právní texty (ideální pro cizince a studenty v ČR).
  - Názvy samotných výrobků zůstanou v originálním českém znění, aby je uživatel v regálu okamžitě poznal.
  - Zvolený jazyk se ukládá výhradně lokálně v `localStorage`.

### `v1.4` – Sdílení produktů, chytrý Watchlist s notifikacemi a nejbližší pobočky · `0 Kč`
- [ ] **Sdílení konkrétního produktu jedním kliknutím (Deep-link):**
  - Tlačítko *Sdílet* v detailu produktu vytvoří přímý odkaz (`?product=prod_...`), který příjemci otevře rovnou kartu produktu s cenovým grafem (s využitím nativního `navigator.share` na mobilu nebo zkopírováním do schránky).
- [ ] **Watchlist upozornění a lokální PWA notifikace:**
  - Nenápadný horní proužek v aplikaci, pokud některý hlídaný produkt klesl pod nastavenou cílovou cenu.
  - Volitelné **lokální systémové notifikace** (Web Notifications API + kontrola při aktualizaci dat v Service Workeru) – 100 % zdarma, bez push serveru a bez ukládání uživatelských tokenů.
- [ ] **Více českých měst + „Najít nejbližší pobočky“:**
  - Rozšíření [`data/extra_branches.json`](../data/extra_branches.json) o další česká města (Hradec Králové, Pardubice, Zlín, Ústí nad Labem, Karlovy Vary, Jihlava, Kladno, Most aj.).
  - Volitelné tlačítko pro seřazení poboček podle vzdálenosti – výpočet probíhá výhradně v prohlížeči uživatele (`navigator.geolocation`), poloha nikdy neopouští zařízení (100 % soulad s GDPR).

### `v1.5` – Lepší párování produktů, transparentní statistiky a komunitní běžné ceny · `0 Kč`
- [ ] **Chytřejší párování stejného zboží napříč řetězci (Matcher v2):**
  - Lepší deterministická normalizace slovosledu, značek a variant balení, aby se totožné výrobky z Albertu, Lidlu, Kauflandu, Penny i Billy ještě přesněji slučovaly do jedné karty a zpřesňovaly srovnání konkurence (`market_score`).
- [ ] **Rozšířený přehled transparentnosti v „O aplikaci“:**
  - Kromě aktuální měsíční útraty za Vision AI přidat počet zpracovaných letáků, počet položek zachycených Quality Gatem a historii měsíčních nákladů z `meta.json`.
- [ ] **Snadnější přidávání běžných regálových cen komunitou:**
  - Jednoduchý formulář v GitHub Issues pro vkládání běžných (neakčních) cen do `data/community_receipts/`, aby grafy a rating postupně zobrazovaly i srovnání oproti standardní ceně mimo leták.

### `v1.6` – Rozšíření o další český řetězec: Globus · `~ +5 až +8 Kč/měsíc`
- [ ] **Přidání adaptéru pro Globus (`GL`):**
  - Plná integrace letáků Globusu včetně respektování `robots.txt`, Zero-Retention PDF zpracování a věrnostního programu *Můj Globus* (stále hluboko pod měsíčním limitem 80 Kč).

---

## Možná do neurčita (jen pokud nepřehltí rozhraní)

- [ ] **Štítky „Končí dnes/zítra“ a náhled budoucích letáků („Od středy“):** Zatím odloženo na neurčito – zvážíme teprve tehdy, pokud půjde zobrazit úplně nenápadně bez vizuálního zahlcení karet produktů.

---

## Co do aplikace záměrně přidávat NEBUDEME (Ochrana jednoduchosti)

Aby Cenový Kompas zůstal rychlý, přehledný a nenáročný na údržbu, držíme tyto pevné hranice:
- **Žádná umělá inteligence přímo v uživatelské aplikaci:** Žádní chatboti, AI asistenti ani našeptávače na webu. Uživatel vidí výhradně čistá čísla, matematiku a grafy.
- **Žádné nákupní seznamy ani plánovače košíků:** Aplikace slouží k rychlému ověření výhodnosti cen, ne jako úkolníček.
- **Žádné účty, reklamy, sledovací cookies ani placené servery.**
- **Bez řetězce Tesco:** Vzhledem k dlouhodobé nejistotě jeho dalšího působení na trhu neplánujeme přidávat Tesco.
