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

## 4. Zjištění č. 4 – Hloubková diagnostika po 1. a 2. živém běhu (Lidl, Kaufland, Penny)

Po prvních dvou živých bězích (`run #51849244393` a `run #51853480548`) už běžely 100% živě **Albert** a **Billa** (1 616 nabídek, 14,90 Kč/měsíc), ale zbylé 3 řetězce odhalily další 3 zajímavé detaily z praxe:

1. **Lidl (`endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/cs-CZ`):**
   - Hlavní HTML stránka `lidl.cz/c/akcni-letak/s10008644` načítá karty letáků až klientským JavaScriptem, ale její oficiální veřejné CORS-open JSON API `endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/cs-CZ` (`robots.txt` povoleno) přímo vrací všechny aktuální i budoucí letáky včetně `pdfUrl` a přesných dat `offerStartDate` / `offerEndDate`.
   - Do `BaseFlyerAdapter.extract_schwarz_overview_entries` jsme přidali filtrování *Spotřebního zboží* i dlouhodobých brožur delších než 21 dní (např. sezónní katalogy), aby se zbytečně nepálily AI tokeny.
2. **Kaufland (`prodejny.kaufland.cz/letak.html`) a chování S3 bucketů u `/robots.txt` (RFC 9309):**
   - Stránka `prodejny.kaufland.cz/letak.html` vrací přímé odkazy `data-download-url="https://assets.leaflets.schwarz/.../Kaufland-....pdf"` přímo v HTML dlaždicích `m-flyer-tile` (potravinové letáky mají `data-subcategory="KDZ"` / `data-parameter="vikend"`, spotřební mají `aktualni-nf` / `Hyper1`).
   - Proč je původní běh přeskočil? Objektová úložiště typu S3/STACKIT (`assets.leaflets.schwarz`, `object.storage.eu01.onstackit.cloud`) při neexistujícím souboru `/robots.txt` vrací S3 XML chybu `<Code>AccessDenied</Code>` se statusem `403` místo `404`. Podle standardu **RFC 9309 §2.3.1.3** znamená nedostupný `/robots.txt` (4xx) povolený přístup – upravili jsme proto `RobotsGuard`, aby rozlišil S3 XML chybějící soubor od skutečného webového `401/403` bloku (který dál 100% respektuje).
3. **Penny (`files.rewe.co.at/PennyIntLeaflet/CZ/.../` – FlippingBook HTML5):**
   - Na `penny.cz/nabidky/letaky` byl jediný přímý `.pdf` odkaz v patičce URL-kódovaná *`Zpra%CC%81va%20o%20udrz%CC%8Citelnosti%202023.pdf`* (kterou náš Circuit Breaker správně zablokoval, protože měla jen 3 položky). Samotné akční letáky odkazují na oficiální HTML5 FlippingBook prohlížeč skupiny REWE `https://files.rewe.co.at/PennyIntLeaflet/CZ/<slug>/` (`robots.txt` povoleno).
   - Každý takový prohlížeč má v tagu `<title>` přesný název (např. `27_12_2026`) a oficiální stažitelné PDF leží na `files/assets/common/downloads/<title>.pdf`. Přidali jsme `resolve_flippingbook_pdf_urls` a URL-dekódování (`unquote`) do filtru `should_skip_catalog_url`.

---

## 5. Aktuální matice získávání letáků pro všech 6 českých řetězců

| Řetězec | Primární automatická cesta | Záložní cesta | Specifika v roce 2026 |
| :--- | :--- | :--- | :--- |
| **Albert** | Web Discovery (`albert.cz/aktualni-letaky`) + Newsletter Bridge | Ruční PDF přes `inbox_flyers/` | Hypermarket i Supermarket na jedné stránce; newsletter je dostupný. |
| **Lidl** | Veřejné Schwarz v4/overview JSON (`endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/cs-CZ`) | Newsletter Bridge + `inbox_flyers/` | Přímé `pdfUrl` i data platnosti; filtruje *Spotřební zboží* a brožury > 21 dní. |
| **Kaufland** | Web Discovery (`prodejny.kaufland.cz/letak.html`, potravinové `m-flyer-tile` + SHA-256 deduplikace) | Newsletter Alert Trigger („Nový leták!“ -> 1-hop web) + `inbox_flyers/` | Přeskakuje spotřební `aktualni-nf` / `Hyper1`; S3 CDN PDF řešeno dle RFC 9309. |
| **Penny** | Web Discovery (`penny.cz/nabidky/letaky` -> REWE FlippingBook `files.rewe.co.at/.../downloads/<title>.pdf`) | Ruční PDF přes `inbox_flyers/` | **Nemá e-mailový newsletter**; akční týden začíná ve středu; odfiltrována *Zpráva o udržitelnosti*. |
| **Billa** | Web Discovery (`billa.cz/letaky-billa/velky-letak-aktualni` + Kontent.ai CDN) | Newsletter Bridge + `inbox_flyers/` | Přímo na webu nabízí PDF leták v Kontent.ai SSR JSONu. |
| **Globus** | Nuxt SSR `jpgAssetsProcessed` přes Cloudflare CDN (`action-offers.globus.cz/<hash>-1218` + `offer_etag` deduplikace) | Záložní `pdfAsset` (`gapi.globus.cz`) + `inbox_flyers/` | `gapi.globus.cz` z US Azure runneru vyprší na timeout; CDN má nižší objem dat (~7,5 MB místo 30 MB PDF). |

---

## 6. Zjištění č. 5 – Uzavřené multipacky vs. množstevní slevy (Hotfix `v1.2.1`)

### Co se projevilo v ostrých datech
Uživatel si v živé aplikaci všiml chyby u balení nanuků (např. *Zmrzlina Minecraft multipack 4 × 75 ml* za `74,90 Kč`, *Cornetto multipack 6 × 90 ml* za `99,90 Kč` nebo *Solero multipack 6 × 50 ml* za `94,90 Kč`), které zobrazovaly štítek *„Při koupi 4/6 ks“*, objem jen jednoho nanuku (`75 ml` / `50 ml`) a 4× až 6× přemrštěnou jednotkovou cenu (`998,67` až `1 898,00 Kč/l`). Totéž postihlo i část balení kapsiček pro zvířata (`40 × 85 g`), nápojových multipacků (`4 × 2 l`) a rozsahové multipacky typu `6 × 45–55 ml` (*Míša multipack*).

### Dvě příčiny a trvalé řešení
1. **Vision AI (`flyer_parser.py`):** Model u uzavřené krabice `4 × 75 ml` nastavoval `price_is_per_single_piece = true` a `min_quantity = 4`, přestože šlo o cenu za celou krabici (1 ks balení). Přidali jsme do systémového promptu výslovné **Pravidlo 6** rozlišující uzavřený multipack od akce *„cena za 1 ks při koupi X ks“*.
2. **Matematická pojistka a rozsahový regex (`normalizer.py`):**
   - Funkce `_should_treat_price_as_single_piece()` nyní ověřuje, zda by cena za 1 kus nevyhnala jednotkovou cenu nad realistický strop kategorie a zda název neobsahuje indicie uzavřeného balení (`multipack`, `kapsičky`, `4pack` apod.) – přičemž skutečné množstevní slevy (*Mattoni 6 × 1,5 l za 14,90 Kč/ks*, *Capri-Sun 10 × 200 ml za 6,90 Kč/ks*) zůstávají plně zachovány.
   - Regulární výraz `_MULTIPACK_RE` nově správně parsuje i rozsahové zápisy `6 x 45–55 ml` (výsledek `330 ml`, nikoliv jen `55 ml`).
3. **Oprava stávajících dat za 0 Kč:** Všechny postižené historické i aktivní záznamy v SQLite databázi (přes 90 cenových událostí) byly jednorázově přepočítány bez nutnosti znovu volat Vision AI.

---

## 7. Zjištění č. 6 – Přímý endpoint `gapi.globus.cz` vs. Cloudflare CDN `action-offers.globus.cz` (`v1.8.0`)

### Co jsme zjistili při prvním ostrém běhu Globusu na GitHub Actions
V běhu `run #52599456430` se hlavní stránka `www.globus.cz/praha-cakovice/letaky` (běžící za globálním **Cloudflare**) načetla bez problému a vytáhla odkaz na PDF leták na `gapi.globus.cz`. Následný dotaz `RobotsGuard` na `https://gapi.globus.cz/robots.txt` ale z datacenterové IP adresy GitHub Actions (US Azure) vypršel na timeout (zatímco z jiných lokací vrací `HTTP 404`), protože `gapi.globus.cz` směřuje přímo na český server (`193.85.203.27`) bez Cloudflare proxy. `RobotsGuard` proto správně odmítl doménu obejít.

### Jak jsme to čistě vyřešili
- V Nuxt SSR payloadu (`__NUXT_DATA__`) na `www.globus.cz` už Globus přímo zveřejňuje předrenderované stránky hlavního letáku (`jpgAssetsProcessed`, varianta `1218 px`) na doméně **`action-offers.globus.cz`** (rovněž za globálním **Cloudflare**, `/robots.txt` vrací `HTTP 404` = povoleno dle RFC 9309).
- `GlobusFlyerAdapter` nově:
  1. Kontroluje stabilní klíč **`offer_etag`** (`globus:<actionOfferId>:<modified>`) v tabulce `ingested_flyers` ještě před stažením jediného obrázku (0 stahování a 0 AI tokenů při opakovaných bězích).
  2. Stáhne šetrně stránky přes `PoliteRateLimiter` a `RobotsGuard` z `action-offers.globus.cz` (~7,5 MB místo 30 MB PDF) a sestaví je **výhradně v RAM** do validního PDF (Zero-Retention – na disk se nic neukládá).
  3. Přímé `pdfAsset` z `gapi.globus.cz` ponechává jen jako automatickou zálohu.
