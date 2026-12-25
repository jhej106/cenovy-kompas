# Architektura systému Cenový Kompas

Tento dokument popisuje technický návrh aplikace **Cenový Kompas** – od bezplatného sběru letákových dat přes pětifázovou kontrolu kvality až po offline-schopnou mobilní PWA na GitHub Pages.

---

## 1. Celkový tok dat (Data & AI Pipeline)

```mermaid
flowchart TD
    subgraph Inputs["1. Tříúrovňový vstup letáků (2x denně)"]
        W["Web Discovery (5 řetězců: ETag + RobotsGuard)"]
        N["IMAP Newsletter Bridge (odolná e-mailová záloha)"]
        I["Lokální složka inbox_flyers/ + Účtenky"]
    end

    subgraph Vision["2. Zero-Retention Vision AI (< 100 Kč/měsíc)"]
        H["SHA-256 Deduplikace (stejné PDF = 0 tokenů)"]
        B["BudgetGuard (strop 80 Kč/měsíc + max 180 stran)"]
        P["PyMuPDF v TemporaryDirectory -> JPEG max 1150 px"]
        V["Vision AI (Structured JSON) + okamžité smazání PDF/obrázků"]
    end

    subgraph QG["3. Pětifázový Quality Gate"]
        S1["Fáze 1: Circuit Breaker (objemová pojistka zóny)"]
        S2["Fáze 2: Validace schématu, rozsahů Kč a 100g cen"]
        S3["Fáze 3: Matematický detektor anomálií proti 180d historii"]
        S4["Fáze 4: Dávkový AI Rozhodčí (APPROVE / QUARANTINE / FIX_PARSE)"]
        S5["Fáze 5: Staging JSON build + Legal Lint + Atomický Swap"]
    end

    subgraph Storage["4. Úložiště a distribuce (0 Kč)"]
        DB[("SQLite WAL (Delta intervaly + ai_budget_ledger)")]
        Q[("quarantine_queue (zamítnuté položky)")]
        API["Statické JSON API po zónách (frontend/public/api/v1/)"]
        PWA["React + TypeScript + ECharts PWA (GitHub Pages)"]
    end

    W --> H
    N --> H
    I --> H
    H --> B --> P --> V
    V --> S1 --> S2 --> S3
    S2 -- "neplatné" --> Q
    S3 -- "běžných ~95 % (0 tokenů)" --> DB
    S3 -- "podezřelé odchylky" --> S4
    S4 -- "APPROVE / FIX_PARSE" --> DB
    S4 -- "QUARANTINE" --> Q
    DB --> S5 --> API --> PWA
```

---

## 2. Klíčová architektonická rozhodnutí

### 2.1 Flyer-First + Zero-Retention místo křehkého HTML scrapingu
- **Problém:** E-shopy a HTML katalogy řetězců mění třídy CSS každých pár týdnů, schovávají ceny do dynamického JavaScriptu a u řady z nich se online sortiment liší od kamenných prodejen.
- **Řešení:** Akční PDF leták vychází v pevném týdenním rytmu a platí plošně pro celou cenovou zónu. Stránky PDF převedeme přes knihovnu `PyMuPDF` (`fitz`) v izolovaném `tempfile.TemporaryDirectory` na komprimované obrázky (max. `1150 px` po delší straně, JPEG kvalita `80`), vytáhneme strukturovaný JSON přes levný model třídy *Gemini Flash-Lite* a v bloku `finally` okamžitě smažeme jak PDF, tak obrázky stránek.

### 2.2 Delta ukládání (Run-Length Encoding cenových intervalů)
- Tabulka `price_events` v `backend/src/kompas/db.py` neukládá duplicitní denní snímky.
- Pokud kontrolní běh narazí na totožnou cenu a velikost balení v překrývajícím se nebo plynule navazujícím období, funkce `upsert_price_event` pouze posune `last_verified_at` (případně prodlouží `valid_to`). Databáze díky tomu zůstává po letech provozu malá a blesková.

### 2.3 Pětifázový Quality Gate s ochranou ceny
1. **`stage1_circuit.py`**: Zastaví aktualizaci zóny, pokud leták vrátil méně než 5 položek nebo objem propadl o více než 50 % oproti 30dennímu průměru.
2. **`stage2_schema.py`**: Kontroluje datové typy, jistotu čtení (`confidence >= 0.65`), platnost akce (max. 31 dní), vztah věrnostní a běžné ceny i fyzikálně smysluplné meze jednotkových cen podle kategorie potravin.
3. **`stage3_anomaly.py`**: Porovnává položku s její 180denní historií (pokles > 70 %, nárůst > 120 %, skok jednotkové ceny > 2,8× nebo změna základní jednotky). Normální položky procházejí bez volání AI.
4. **`stage4_ai_referee.py`**: Posílá jen podezřelé položky (max. 60 za běh) v jedné JSON dávce. Verdikt `FIX_PARSE` smí opravit pouze text velikosti balení či příznak `is_per_100g` – samotná cena `price_czk` zůstává v kódu uzamčena na původní hodnotě. Bez `AI_API_KEY` jdou anomálie automaticky do `quarantine_queue`.
5. **`stage5_staging.py`**: Generuje kompletní JSON API do dočasné složky `.staging/`, spouští kontrolu integrity a `legal_guard.py` a teprve při nulovém počtu chyb atomicky prohodí složku za `frontend/public/api/v1/`.

### 2.4 Dělení statického API po cenových zónách
- Mobilní aplikace na úvod stahuje pouze lehká metadata (`meta.json`, `stores.json`, `products_catalog.json`) a následně výhradně soubory `zones/{zone_id}/offers.json` pro cenové zóny uživatelových vybraných prodejen.
- Historie konkrétního produktu (`products/{product_id}.json`) se dotahuje líně (*on-demand*) až po rozkliknutí detailu se schůdkovým grafem a ukládá se do offline mezipaměti Service Workeru (`StaleWhileRevalidate`).

### 2.5 Právní a soukromá čistota v návrhu (Compliance by Design)
- **Žádná cizí loga ani obrázky letáků:** Řetězce jsou označeny pouze textovým názvem a neutrálním kruhovým štítkem s iniciálami (`AL`, `LI`, `KA`, `PE`, `BI`). Fotografie z otevřené databáze Open Food Facts jsou ve výchozím stavu vypnuté (*Opt-in*) a při zapnutí zobrazují povinnou licenci `ODbL / CC-BY-SA 3.0`.
- **Neutrální matematický jazyk:** Modul `legal_guard.py` a CI test `test_legal_compliance.py` při každém commitu i exportu ověřují nepřítomnost hodnotících či obviňujících výrazů i zapomenutých PDF souborů.
- **Nulový sběr dat uživatelů:** Veškerý uživatelský stav (prodejny, věrnostní režim, seskupování, Watchlist, tmavý režim) je uložen výhradně v `localStorage` prohlížeče s možností JSON exportu/importu a trvalého smazání jedním tlačítkem.
