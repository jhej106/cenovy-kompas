# Zjištění z reálného nasazení a řešení problémů (Provozní deník)

Tento dokument otevřeně popisuje reálné technické překážky, na které jsme narazili při prvním ostrém nasazení aplikace **Cenový Kompas** na GitHub Actions a Seznam.cz (prosinec 2026), a jak jsme každou z nich vyřešili při 100% dodržení právních pravidel (`robots.txt`, Zero-Retention, bez obcházení přihlášení či cizích databází).

---

## 1. Zjištění č. 1 – Ne každý řetězec posílá v newsletteru PDF (a Penny newsletter vůbec nemá)

### Co jsme zjistili v praxi
Při nastavování e-mailového mostu (**Newsletter Bridge** na `kompas.letaky@seznam.cz`) se ukázalo, že český trh není jednotný:
- **Kaufland** neposílá v e-mailu samotný PDF soubor ani přímý odkaz `.pdf` – posílá pouze **upozorňovací e-mail** (*„Nový leták je tu!“*) s webovým odkazem na stránku prohlížeče (`prodejny.kaufland.cz/letak.html`).
- **Penny** v ČR **vůbec nenabízí e-mailový newsletter s letáky** (a navíc v únoru 2026 posunulo začátek hlavního akčního týdne ze čtvrtka na **středu**).
- **Seznam.cz** automaticky přesouvá letákové e-maily obchodů ze složky `Doručené` (`INBOX`) do složky **`Hromadné`** (IMAP název `newsletters`).

### Jak jsme to vyřešili v kódu
1. **Rozšíření `newsletter_bridge.py` na 3 formáty e-mailů („Alert-to-Web“):**
   - Automaticky prohledává obě složky (**`INBOX`** i **`newsletters`** / *Hromadné*).
   - Pokud v e-mailu není PDF příloha ani přímý `.pdf` odkaz (případ **Kauflandu**), robot bezpečně následuje oficiální odkaz na stránku letáku (1 hop přes `RobotsGuard` a `PoliteRateLimiter`) a vytáhne z ní PDF nebo veřejný manifest prohlížeče Schwarz.
   - Zároveň každý e-mail od známého řetězce uloží do sady `last_triggered_chains`, čímž dá hlavní pipeline signál k čerstvé kontrole webu bez `ETag` mezipaměti (`bypass_etag=True`).
2. **Pro Penny (bez newsletteru) posílený Web Discovery + filtrování šumu:**
   - Aktualizován týdenní cyklus v `chains_sources.yaml` na středu (`cycle_start_weekday: 2`).
   - Přidána klíčová slova v `skip_keywords` (`pravidla`, `podminky`, `ochrana`, `pristupnost`, `kartick`, `soutez`), aby 1stránkové informační PDF soubory na webu nezastínily hlavní týdenní leták potravin.

---

## 2. Zjištění č. 2 – Zastaralé URL adresy (`HTTP 404`) a PDF schované v SSR JSONu / prohlížeči Schwarz

### Co jsme zjistili v prvním ostrém běhu na GitHub Actions
Log prvního živého běhu (`run #51840417175`) ukázal tři konkrétní rozdíly mezi původním návrhem a realitou českých webů v roce 2026:
1. **Albert** přesunul přehled hypermarket i supermarket letáků na jednotnou adresu `https://www.albert.cz/aktualni-letaky` (starší cesty `/letaky/hypermarket` a `/letaky/supermarket` vracely `HTTP 404`).
2. **Billa** používá adresy `https://www.billa.cz/letaky-billa` a `https://www.billa.cz/letaky-billa/velky-letak-aktualni` (cesta `/akce-a-letaky` vracela `HTTP 404`).
3. **Billa i Penny (skupina REWE)** hostují PDF letáky na headless CMS CDN **`assets-eu-01.kc-usercontent.com`** a vkládají jejich adresy do SSR JSON dat se zpětnými lomítky (`https:\/\/assets-eu-01.kc-usercontent.com\/...\.pdf`).
4. **Lidl i Kaufland (skupina Schwarz)** zobrazují letáky v interaktivním webovém prohlížeči nad veřejným JSON rozhraním **`endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=<slug>`**, které přímo obsahuje pole `pdfUrl` a `hiResPdfUrl`.

### Jak jsme to vyřešili v kódu
- V `chains_sources.yaml` aktualizovány ověřené oficiální URL adresy a vzory pro všech 5 řetězců.
- V `BaseFlyerAdapter.extract_pdf_links` (`base.py`) přidáno odstraňování JSON escapování (`\/` → `/`), takže adaptér spolehlivě nachází PDF odkazy na `kc-usercontent.com` i u moderních SSR webů.
- V `BaseFlyerAdapter.resolve_schwarz_pdf_urls` přidáno čisté rozlišení veřejných identifikátorů letáků skupiny Schwarz na oficiální `pdfUrl` (včetně respektování `robots.txt` a přesných dat platnosti `offerStartDate` / `offerEndDate`).
- Přidáno bezpečné **1-hop následování podstránek letáku** (`subpage_url_regex`, max. 3 podstránky na zónu), když hlavní rozcestník obsahuje jen odkazy na detail letáku (*Velký leták*, *Malý leták*) a tlačítko *Stáhnout PDF* je až na detailu.

---

## 3. Zjištění č. 3 – Tvar JSON odpovědi modelu `gemini-3.1-flash-lite` u dvoustánkových dávek

### Co jsme zjistili v prvním volání Gemini API
Při čtení reálného PDF letáku v prvním živém běhu (`run #51839924110`) vrátil model `gemini-3.1-flash-lite` pro dávku 2 stránek kořenové JSON pole `[...]` místo jednoho kořenového objektu `{...}`.

### Jak jsme to vyřešili v kódu
- Do `vision/ai_client.py` a `vision/flyer_parser.py` přidáno nativní **`responseSchema`** (Structured Outputs přímo v Gemini API) + navýšení `maxOutputTokens: 8192`.
- Funkce `_parse_json_safely` nyní bezpečně sloučí i případné kořenové pole stránek nebo prázdné pole `[]` a `_extract_resilient_items` ošetřuje české desetinné čárky i neznámé kategorie po jednotlivých položkách.
- Ověřovací běh (`run #51840417175`) následně doběhl zeleně s nákladem **0,61 Kč** z měsíčního limitu `80,00 Kč`.

---

## 4. Aktuální matice získávání letáků pro všech 5 českých řetězců

| Řetězec | Primární automatická cesta | Záložní cesta | Specifika v roce 2026 |
| :--- | :--- | :--- | :--- |
| **Albert** | Web Discovery (`albert.cz/aktualni-letaky`) + Newsletter Bridge | Ruční PDF přes `inbox_flyers/` | Hypermarket i Supermarket na jedné stránce; newsletter je dostupný. |
| **Lidl** | Web Discovery + Schwarz Leaflet manifest (`endpoints.leaflets.schwarz`) | Newsletter Bridge + `inbox_flyers/` | Nutné filtrovat *Spotřební zboží* (Parkside, Esmara…) kvůli úspoře tokenů. |
| **Kaufland** | Web Discovery (`prodejny.kaufland.cz/letak.html`) + Schwarz manifest + SHA-256 deduplikace | Newsletter Alert Trigger („Nový leták!“ odkaz -> 1-hop web) + `inbox_flyers/` | Newsletter posílá jen upozornění bez PDF přílohy; náš most jej využívá jako trigger a následuje odkaz. |
| **Penny** | Web Discovery (`penny.cz/nabidky/letaky` + Kontent.ai CDN) | Ruční PDF přes `inbox_flyers/` | **Nemá e-mailový newsletter**; akční týden začíná nově ve středu. |
| **Billa** | Web Discovery (`billa.cz/letaky-billa/velky-letak-aktualni` + Kontent.ai CDN) | Newsletter Bridge + `inbox_flyers/` | Přímo na webu nabízí tlačítko *Stáhnout PDF* pro Velký i Malý leták. |
