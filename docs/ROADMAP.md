# Roadmapa budoucího rozvoje – Cenový Kompas

**Cenový Kompas** má jasnou minimalistickou filozofii: dělat **jednu věc maximálně přehledně, rychle a spolehlivě** – ukazovat čistá matematická fakta o vývoji cen potravin bez vizuálního smogu a bez zbytečných funkcí navíc.

---

## Co chystáme dál (Hlavní cíl: Anglický jazyk – `EN`)

```mermaid
flowchart LR
    v10["v1.0 – Česká PWA pro 5 řetězců (Hotovo)"] --> v11["v1.1 – Pokročilé filtry (0 Kč) a O aplikaci (Hotovo)"]
    v11 --> v12["v1.2 – Anglická dokumentace repozitáře (Hotovo)"]
    v12 --> v121["v1.2.1 – Oprava multipacků a jednotkových cen (Hotovo)"]
    v121 --> v13["v1.3 – Přepínač jazyka CZ / EN přímo v aplikaci"]
```

### 1. Anglická dokumentace projektu (`README_EN.md` a `docs/en/`) — Hotovo (`v1.2`)
- [x] **Přehled projektu v angličtině (`README_EN.md`):** Stručné vysvětlení, co Cenový Kompas dělá, jak funguje 5fázový Quality Gate a odkaz na přepnutí jazyka hned v záhlaví `README.md`.
- [x] **Anglický popis matematické metodiky (`docs/en/METHODOLOGY_EN.md`):** Otevřený popis výpočtu všech 4 složek hodnocení (`A` až `D`) a pravidla Zero-Retention pro mezinárodní open-source komunitu.
- [x] **Anglický průvodce spuštěním (`docs/en/SETUP_EN.md`):** Návod pro zahraniční vývojáře, kteří si chtějí projekt spustit nebo přizpůsobit pro jinou zemi.

### 2. Dvojjazyčné rozhraní aplikace (`CZ / EN` přepínač v PWA)
- [ ] **Lehký jazykový slovník (`frontend/src/i18n/`):** Čistý překladový soubor pro češtinu a angličtinu bez těžkých externích knihoven, který nezpomalí načítání na mobilu.
- [ ] **Jednoduchý přepínač `CZ / EN` v Nastavení (a hlavičce):**
  - Přeloží veškeré ovládací prvky, kategorie potravin, filtry, popisky schůdkových grafů, věty matematického rozboru i právní a soukromé informace do angličtiny (ideální pro cizince a studenty žijící v ČR).
  - Samotné názvy českých výrobků zůstanou v originálním znění, aby je uživatel v prodejně na regálu okamžitě poznal.
  - Zvolený jazyk se uloží pouze lokálně do `localStorage` v prohlížeči.

### 3. Průběžná údržba dat (bez bobtnání kódu)
- [ ] **Doplňování dalších českých měst a poboček** do konfiguračního souboru `data/extra_branches.json`.

---

## Co do aplikace záměrně přidávat NEBUDEME (Ochrana jednoduchosti)

Aby Cenový Kompas zůstal rychlý, čitelný a nenáročný na údržbu, držíme tyto pevné hranice:
- **Žádná umělá inteligence přímo v uživatelské aplikaci:** Žádní chatboti, AI asistenti ani chytré našeptávače na webu. Návštěvník aplikace pracuje výhradně s hotovými čísly, čistou matematikou a grafy.
- **Žádné nákupní seznamy ani plánovače košíků:** Aplikace slouží k okamžitému ověření reálné výhodnosti ceny, nikoliv jako úkolníček.
- **Žádné účty, reklamy, cookies ani sledování uživatelů.**
