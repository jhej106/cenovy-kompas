# Průvodce adaptéry 5 řetězců, přidáváním poboček a Newsletter Bridge

Tento dokument vysvětluje, jak Cenový Kompas získává letáky z **5 největších českých řetězců** (**Albert, Lidl, Kaufland, Penny, Billa**), jak snadno opravit adresu při změně webu obchodu bez zásahu do Python kódu a jak rozšířit seznam poboček.

---

## 1. Přehled 5 řetězců a 10 cenových zón

| Řetězec | Kód | Věrnostní program | Cenové zóny (`price_zone_id`) | Specifikum adaptéru |
|---|---|---|---|---|
| **Albert** | `AL` | Můj Albert | `albert_hypermarket`, `albert_supermarket` | Oddělené letáky pro hypermarkety a supermarkety + čtení cen s aplikací Můj Albert. |
| **Lidl** | `LI` | Lidl Plus | `lidl_national` | Rozlišuje pondělní a čtvrteční potravinové vlny; automaticky přeskakuje čistě nepotravinové katalogy (dílna, zahrada, móda) pro úsporu AI tokenů. |
| **Kaufland** | `KA` | Kaufland Card | `kaufland_praha`, `kaufland_stredni_cechy`, `kaufland_morava`, `kaufland_zapad` | **SHA-256 deduplikace:** Pokud mají dva regiony v daném týdnu na bajt shodné PDF, Vision AI jej přečte pouze jednou a výsledek zapíše do obou zón. |
| **Penny** | `PE` | PENNY karta | `penny_national` | Čtvrteční týdenní letáky + víkendové akce a sledování podmínek „při koupi X ks“. |
| **Billa** | `BI` | BILLA Klub | `billa_standard`, `billa_express_city` | Standardní supermarkety a menší městský formát + ceny BILLA Klubu. |

---

## 2. Slušný přístup k webům (`RobotsGuard` + `PoliteRateLimiter` + `ETag`)

Každý webový adaptér dědí ze třídy `BaseFlyerAdapter` (`backend/src/kompas/adapters/base.py`) a striktně dodržuje tři pravidla:
1. **Respektování `robots.txt` (`RobotsGuard`):** Před každým HTTP požadavkem adaptér ověří veřejný soubor `robots.txt` dané domény. Pokud je cesta pro roboty zakázána, adaptér ji **nikdy neobchází** – čistě ji přeskočí a zaloguje informaci.
2. **Pomalé dotazování (`PoliteRateLimiter`):** Mezi požadavky na stejný server vkládá pauzu minimálně `3,0 s` s drobným náhodným rozptylem (*jitter*) a posílá transparentní hlavičku `User-Agent`.
3. **Podmíněné dotazy (`If-None-Match` / `ETag` a `If-Modified-Since`):** Pokud server odpoví `HTTP 304 Not Modified` nebo otisk `SHA-256` souboru již existuje v tabulce `ingested_flyers`, stahování i volání AI se okamžitě přeskočí (`0 tokenů`).

---

## 3. Úprava URL vzorů při změně webu řetězce (`chains_sources.yaml`)

Veškeré vstupní adresy a filtry pro Web Discovery jsou oddělené od Python kódu v čitelném konfiguračním souboru:
`backend/src/kompas/adapters/chains_sources.yaml`

Pokud některý obchod přesune svou sekci letáků na novou podstránku:
1. Otevřete `backend/src/kompas/adapters/chains_sources.yaml`.
2. U příslušné cenové zóny upravte řádek `listing_urls` nebo `pdf_link_pattern`.
3. Ověřte změnu příkazem `python -m pytest backend/tests -v`. Není nutné měnit jediný řádek v `.py` souborech.

---

## 4. Jak přidat novou prodejnu na jeden řádek (`data/extra_branches.json`)

Výchozí registr v `chains_registry.py` obsahuje 37 poboček napříč ČR a soubor `data/extra_branches.json` ukazuje, jak přidat libovolné další město či ulici bez programování.

Stačí přidat nový JSON objekt do pole v `data/extra_branches.json`:

```json
[
  {
    "id": "lidl_pardubice_palackeho",
    "chain_id": "lidl",
    "price_zone_id": "lidl_national",
    "name": "Lidl Pardubice Palackého",
    "street": "Palackého třída 2748",
    "city": "Pardubice",
    "postal_code": "530 02",
    "lat": 50.0343,
    "lon": 15.7692
  }
]
```

Při příštím běhu `python -m kompas run-pipeline --force-export` se nová prodejna automaticky zapíše do SQLite i do `stores.json` ve webové aplikaci.

---

## 5. Jak technicky funguje IMAP Newsletter Bridge (`newsletter_bridge.py`)

Modul `backend/src/kompas/adapters/newsletter_bridge.py` představuje nejodolnější legální cestu k letákům:

1. Připojí se přes šifrované `IMAP4_SSL` (port `993`) k vaší vyhrazené letákové e-mailové schránce.
2. Vyhledá nepřečtené zprávy (`UNSEEN`) a podle domény odesílatele (definované v `chains_sources.yaml` pod `newsletter_sender_domains`) bezpečně rozpozná řetězec.
3. V těle e-mailu vyhledá buď přiložený `.pdf` soubor, nebo přímý veřejný odkaz na aktuální PDF leták (zprávy od neznámých odesílatelů ignoruje).
4. Předá PDF bajty v paměti do stejného Vision AI parseru a 5fázového Quality Gate jako ostatní adaptéry (žádné PDF nezůstává uloženo na disku).
5. Po úspěšném zpracování označí e-mail příznakem `\Seen` (přečteno), aby se při příštím běhu nečetl znovu.
