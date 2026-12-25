# Příručka k projektu Cenový Kompas (Uživatelský a správcovský manuál)

Tato příručka je váš **hlavní rozcestník a tahák** k celému projektu **Cenový Kompas**. Vysvětluje na jednom místě, jak aplikace funguje pod kapotou, jak ji naplno využívat při nakupování, jak ji spravovat z terminálu i na GitHubu a kde v kódu co najdete, když budete chtít cokoliv upravit.

> [!TIP]
> Chystáte se projekt teprve poprvé nainstalovat na svůj počítač nebo propojit s GitHubem? Jděte nejprve krok za krokem podle instalačního návodu [SETUP_FOR_BEGINNERS.md](./SETUP_FOR_BEGINNERS.md). Narazíte-li na neznámou zkratku, vysvětlení s příkladem ze života najdete ve [Slovníčku pojmů (GLOSSARY_CZ.md)](./GLOSSARY_CZ.md).

---

## 1. Jak Cenový Kompas funguje (V kostce za 2 minuty)

Cenový Kompas sleduje akční ceny potravin v **5 největších českých řetězcích** (**Albert, Lidl, Kaufland, Penny, Billa**) a porovnává je čistě matematicky s dlouhodobou historií.

### Proč je navržený právě takto?
1. **Čte letáky jako člověk (Flyer-First + Vision AI):** Místo křehkého stahování e-shopů, které každý měsíc mění kód, zkontroluje automat 2× denně, zda nevyšel nový PDF leták (přes web nebo vaši letákovou e-mailovou schránku). Nový leták převede v dočasné složce na zmenšené obrázky, nechá levný model (`gemini-3.1-flash-lite`) vypsat jen čistá fakta (název, gramáž, cena, platnost) a **původní PDF i obrázky okamžitě smaže**.
2. **Dvojitá ochrana vaší peněženky (< 100 Kč/měsíc):** Stejný leták se díky digitálnímu otisku (`SHA-256`) nikdy nečte podruhé (u regionálních letáků Kauflandu zaplatíte shodné PDF jen jednou pro celá data) a vnitřní účetní kniha `ai_budget_ledger` tvrdě zastaví AI dotazy při dosažení `80 Kč` za měsíc. Bez API klíče běží projekt zdarma v 210denním Demo režimu (`0 Kč`).
3. **Pětifázová kontrolní brána (Quality Gate):** Než se cena ukáže na webu, projde pěti kontrolami: *1. Objemový jistič* -> *2. Kontrola datových typů a nesmyslných cen za kg/l* -> *3. Matematické hledání odchylek proti 180denní historii* -> *4. Dávkový AI Rozhodčí jen pro podezřelé položky (se zamčenou cenou)* -> *5. Zkušební sestavení a právní skener `legal_guard.py`*. Podezřelé údaje končí bezpečně v karanténě.
4. **Nulové náklady na servery a 100% soukromí:** Výsledkem jsou malé statické `.json` soubory rozdělené po cenových zónách, které leží zdarma na **GitHub Pages**. Webová aplikace (PWA) nepotřebuje žádné přihlašování ani cookies – vaše pobočky i hlídací seznam žijí pouze ve vašem prohlížeči (`localStorage`).

---

## 2. Jak aplikaci používat při nakupování (Průvodce PWA)

### 2.1 Výběr vašich prodejen a cenové zóny
- Vpravo nahoře klikněte na tlačítko **`Prodejny (...)`**.
- Můžete jedním kliknutím zapnout celý řetězec (např. *Lidl*), nebo ho rozkliknout a vybrat konkrétní pobočku ve svém městě či ulici.
- **Chytrá úspora dat:** Každá pobočka patří do určité **cenové zóny** (např. *Albert Hypermarket* vs. *Albert Supermarket*, nebo *Kaufland Morava*). Váš telefon stahuje pouze ceníky těch zón, které skutečně potřebujete.

### 2.2 Dva hlavní přepínače na liště filtrů
- **`Mám věrnostní aplikace` (*Můj Albert, Lidl Plus, Kaufland Card, PENNY karta, BILLA Klub*):**
  - **VYPNUTO:** Vidíte ceny i známky `A–D` platné pro každého zákazníka bez jakékoliv kartičky.
  - **ZAPNUTO:** Celá aplikace okamžitě přepočítá ceny, pořadí nabídek, jednotkové ceny i známky na klubové ceny s aplikací.
- **`Seskupit stejné produkty`:**
  - Spojí totožný výrobek (např. *Jihočeské máslo 250 g*) napříč všemi vašimi obchody do **jedné karty**. Na kartě vidíte rovnou nejnižší cenu (`od ... Kč`) a nejlevnější řetězec; kliknutím na **`Všechny obchody (X) ▾`** si přímo na kartě rozbalíte ceny v ostatních řetězcích.

### 2.3 Jak číst známky `A` až `D`
Přeškrtnuté ceny ani procenta z papírových letáků do výpočtu **nikdy nevstupují**. Skóre `0–100 bodů` se počítá z historie přepočtených jednotkových cen (`Kč/kg`, `Kč/l`, `Kč/ks`):
- **`A` (80–100 b.) – Historicky mimořádně výhodná cena:** Hluboko pod půlročním mediánem, vzácná nabídka, často poblíž 12měsíčního minima (vhodné pro nákup trvanlivého zboží do zásoby).
- **`B` (60–79 b.) – Nadprůměrně výhodná cena oproti historii:** Dobrá akční cena pod obvyklou hladinou.
- **`C` (35–59 b.) – Často se opakující letáková cena:** Běžná akční cena, která se v letácích vrací každých pár týdnů.
- **`D` (0–34 b.) – Běžná nebo vyšší cena oproti 6měsíčnímu mediánu:** Nabídka nepřekonává půlroční medián (platí zde ochranný strop *Sanity Cap* max. 35 bodů).
- **`Sbíráme historii`:** Nový produkt s méně než 3 výskyty a historií kratší než 21 dní – aplikace zatím jen sbírá data a nehádá.

### 2.4 Detail produktu, schůdkový graf a výbalné rozkliky
Po kliknutí na kartu produktu se otevře detail zaměřený na rychlou orientaci:
1. **Schůdkový graf (`Apache ECharts`):**
   - Tyrkysová čára tvoří **vodorovné schody**, protože letáková cena platí na stejné úrovni po celou dobu akce.
   - **Vodorovná přerušovaná čára** ukazuje 180denní medián jednotkové ceny (cokoliv pod ní je levnější než půlroční střed).
   - **Oranžové kosočtverce** (pokud jsou k dispozici) ukazují běžné neakční regálové ceny z účtenek.
   - **Svislá tečkovaná čára** upozorňuje na datum, kdy došlo ke změně velikosti balení (např. z `250 g` na `200 g`).
   - Nad grafem můžete přepínat období (`1M`, `3M`, `6M`, `1R`, `Vše`) i osu Y (`Jednotková Kč/kg` vs. `Za balení Kč`).
2. **Výbalný rozklik „Matematický rozbor hodnocení“:** Po rozkliknutí ukáže přesné body všech 4 složek (pokles pod medián 45 %, vzácnost za 26 týdnů 25 %, roční percentil 20 %, srovnání s konkurencí 10 %) a slovní vysvětlení s čísly.
3. **Výbalný rozklik „Porovnání cen ve všech obchodech“:** Kompletní tabulka cen bez karty i s kartou ve všech aktivních cenových zónách (kliknutím na řádek přepnete zónu v grafu).

### 2.5 Hlídací seznam (Watchlist) a záloha soukromých dat
- Ikona **záložky** na kartě nebo v detailu přidá produkt do záložky **Hlídací seznam**, kde si můžete zadat vlastní **cílovou cenu v Kč**. Jakmile v některém z vašich obchodů cena klesne na tento limit nebo níže, karta zezelená a v horní liště uvidíte odznak `X pod cílem`.
- Přes ikonu **ozubeného kola** vpravo nahoře (*Nastavení & Soukromí*) si můžete přepnout tmavý režim, volitelně zapnout otevřené fotky z *Open Food Facts*, stáhnout si zálohu svého nastavení do souboru `.json`, nebo jedním tlačítkem všechna lokální data z prohlížeče vymazat.

---

## 3. Tahák správce: Všechny příkazy na jednom místě

Všechny Python příkazy spouštějte **z hlavní kořenové složky projektu `cenovy-kompas`** (se zapnutým virtuálním prostředím `.venv`):

| Co chci udělat | Příkaz do terminálu |
| :--- | :--- |
| **Zobrazit stav databáze, karantény a AI rozpočtu** | `python -m kompas stats` |
| **Spustit kompletní běh (kontrola letáků + export JSONů)** | `python -m kompas run-pipeline` |
| **Přegenerovat bezplatná 210denní Demo data (0 Kč)** | `python -m kompas run-pipeline --demo --force-export` |
| **Zpracovat ručně vložené PDF ze složky `inbox_flyers/`** | `python -m kompas ingest-inbox` |
| **Zapsat běžnou regálovou cenu z papírové účtenky** | `python -m kompas add-receipt --zone albert_hypermarket --name "Jihočeské máslo" --package "250 g" --price 69.90 --category dairy` |
| **Spustit všech 46 testů včetně právního skeneru** | `python -m pytest backend/tests -v` |
| **Zkontrolovat čistotu Python kódu** | `python -m ruff check backend` |
| **Spustit webovou aplikaci lokálně při vývoji** | `cd frontend && npm run dev` |
| **Zkontrolovat TypeScript a sestavit produkční PWA** | `cd frontend && npm run build` |

*(Poznámka: Na macOS/Linuxu bez aktivního `.venv` pište `python3` místo `python`.)*

---

## 4. Mapa projektu: „Když chci upravit X, kam sáhnu?“

```text
cenovy-kompas/
├── backend/
│   ├── .env.example                       # Vzor nastavení (zkopírujte na backend/.env pro lokální API klíč)
│   └── src/kompas/
│       ├── config.py                      # Měsíční strop 80 Kč, váhy ratingu, výchozí model Gemini
│       ├── db.py                          # SQLite tabulky, WAL režim a Delta ukládání intervalů
│       ├── normalizer.py                  # Přepočty českých gramáží (100 g, multipacky) a párování zboží
│       ├── shrinkflation.py               # Detekce zmenšení balení v čase
│       ├── rating.py                      # Výpočet 4 složek skóre a známek A–D
│       ├── legal_guard.py                 # Automatický právní filtr slovníku, URL obrázků a PDF
│       ├── exporter.py                    # Generování statických JSON souborů po zónách
│       ├── vision/                        # PyMuPDF převod PDF -> obrázky, počítadlo Kč, Vision AI klient
│       ├── quality_gate/                  # 5 fází kontroly kvality (stage1_circuit až stage5_staging)
│       └── adapters/
│           ├── chains_registry.py         # Definice 5 řetězců, 10 cenových zón a výchozích 37 poboček
│           ├── chains_sources.yaml        # URL adresy letáků a domény newsletterů (úprava na 1 řádku!)
│           ├── newsletter_bridge.py       # Čtení letáků z vaší IMAP e-mailové schránky
│           └── synthetic_cz.py            # Generátor realistických 210denních demo dat (0 tokenů)
├── data/
│   ├── extra_branches.json                # Sem přidejte další české pobočky bez psaní Python kódu
│   └── community_receipts/                # JSON soubory s běžnými cenami z účtenek
├── inbox_flyers/                          # Dočasná schránka pro ručně vložené PDF letáky (ignorovaná Gitem)
├── frontend/
│   └── src/
│       ├── App.tsx                        # Hlavní logika načítání zón, Fuse.js hledání a filtrů
│       ├── constants/author.ts            # Vizitka autora "O mně", Liberapay a vaše odkazy!
│       ├── components/                    # Všech 15 React komponent (karty, modály, ECharts graf, Watchlist)
│       └── hooks/                         # Ukládání poboček, věrnostního režimu a Watchlistu do localStorage
├── .github/workflows/                     # Automatizace: ci.yml, kontrola 2x denně a deploy na GitHub Pages
└── docs/                                  # Veškerá dokumentace, slovníček a roadmapa
```

- **Chcete upravit tlačítko „O mně“, svůj odkaz na Liberapay nebo přidat další odkazy?** Otevřete soubor `frontend/src/constants/author.ts` (přesný návod najdete hned níže v Kapitole 4.1).
- **Změnil obchod adresu stránky s letáky?** Upravte příslušný řádek v `backend/src/kompas/adapters/chains_sources.yaml`.
- **Chcete přidat novou pobočku ve svém městě?** Dopište blok do `data/extra_branches.json`.
- **Chcete změnit měsíční finanční strop AI?** Upravte `MAX_MONTHLY_ESTIMATED_CZK` v `backend/.env` (nebo v GitHub Secrets / `config.py`).

### 4.1 Jak upravit vizitku „O mně“, Liberapay a přidat vlastní odkazy

V Nastavení aplikace (ikona ozubeného kola vpravo nahoře -> záložka *Nastavení & Soukromí*) je dole malé tlačítko **`O mně`**. Všechny texty a odkazy v této vizitce jsou vyčleněné do jediného přehledného souboru, abyste nemuseli zasahovat do kódu obrazovek:

1. Otevřete soubor **`frontend/src/constants/author.ts`** (ve VS Code nebo přímo na webu GitHubu přes ikonu tužky *Edit*).
2. Upravte texty mezi apostrofy `'...'`:
   ```ts
   export const AUTHOR_PROFILE: AuthorProfile = {
     name: 'Vaše jméno nebo přezdívka',
     bio: 'Váš krátký text o sobě a proč aplikaci tvoříte.',
     liberapayUrl: 'https://liberapay.com/VASE_UZIVATELSKE_JMENO',
     liberapayLabel: 'Podpořit mě na Liberapay',
     links: [
       {
         label: 'GitHub projektu',
         url: 'https://github.com/VASE_JMENO/cenovy-kompas',
       },
       {
         label: 'Můj web',
         url: 'https://vas-web.cz',
       },
     ],
   };
   ```
3. **Jak přidat další odkaz:** Do seznamu `links: [ ... ]` jednoduše zkopírujte další čtveřici řádků `{ label: 'Název tlačítka', url: 'https://...' },`. Pokud tam žádný doplňkový odkaz nechcete, nechte prázdné hranaté závorky `links: [],`.
4. **Jak změnu projevit:**
   - Pokud upravujete soubor přímo na GitHubu a kliknete na *Commit changes*, workflow `deploy-pages.yml` aplikaci během minuty samo přestaví a publikuje.
   - Pokud upravujete lokálně u sebe na počítači, uložte soubor (`Ctrl + S`) a nahrajte změnu na GitHub (`git add . && git commit -m "chore: uprava sekce o mne" && git push`).

---

## 5. Pět zlatých pravidel pro bezpečný provoz do budoucna

Kdykoliv budete projekt upravovat nebo přijímat úpravy od jiných lidí na GitHubu, držte se těchto pěti zásad (hlídá je za vás i automatický robot v `ci.yml`):

1. **Nikdy nedávejte API klíč přímo do kódu:** Klíč patří výhradně do lokálního `backend/.env` (který Git ignoruje) a na GitHubu do šifrovaného trezoru **Settings -> Secrets and variables -> Actions**.
2. **Žádné PDF letáky ani obrázky z letáků v repozitáři:** Letáky zpracovává pouze dočasná paměť nebo ignorovaná složka `inbox_flyers/`. Do Gitu patří jen čistá textová/číselná fakta v JSONu a SQLite.
3. **Žádná cizí loga řetězců:** Obchody označujeme vždy jen běžným textovým názvem a naším kruhovým štítkem s iniciálami (`AL`, `LI`, `KA`, `PE`, `BI`).
4. **Pouze ověřitelná matematika, žádné nálepkování:** V textech aplikace i dokumentace vždy popisujeme jen čísla, frekvenci opakování a procenta odchylky od mediánu – nikdy nepoužíváme hodnotící či obviňující výrazy vůči prodejcům.
5. **Před každým nahráním na GitHub spusťte testy:** Příkaz `python -m pytest backend/tests -v` během 10 sekund ověří, že všechny výpočty i právní pojistky drží na 100 %.

---

## 6. Kam pokračovat dál?

- **Instalace, API klíč, GitHub Secrets a řešení chyb:** [SETUP_FOR_BEGINNERS.md](./SETUP_FOR_BEGINNERS.md)
- **Plán budoucího rozvoje (anglická dokumentace a přepínač CZ / EN):** [ROADMAP.md](./ROADMAP.md)
- **Technická architektura a diagram pipeline:** [ARCHITECTURE.md](./ARCHITECTURE.md)
- **Úprava adaptérů a nastavení e-mailového mostu:** [ADAPTER_AND_NEWSLETTER_GUIDE.md](./ADAPTER_AND_NEWSLETTER_GUIDE.md)
- **Lidský slovníček všech pojmů:** [GLOSSARY_CZ.md](./GLOSSARY_CZ.md)
- **Matematická metodika ratingu:** [../METHODOLOGY.md](../METHODOLOGY.md)
- **Právní podmínky a Notice & Takedown:** [../LEGAL_AND_DISCLAIMER.md](../LEGAL_AND_DISCLAIMER.md)
