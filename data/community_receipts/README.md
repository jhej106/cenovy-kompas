# Komunitní běžné ceny z účtenek / Community Regular Shelf Prices

Letáky obchodních řetězců zachycují hlavně akční nabídky. Jakmile má produkt alespoň jednu **běžnou (neakční) regálovou cenu** z této složky (`price_type = "receipt_regular"`), Cenový Kompas ji zobrazí jako samostatný bod v grafu a přepne rating do režimu **Kombinovaná historie**.

---

## 3 snadné způsoby, jak přidat běžnou cenu (0 Kč)

### 1. Nejjednodušší cesta (bez programování – přes formulář na GitHubu)
Klikněte přímo v detailu libovolného produktu v aplikaci na odkaz **„Přidat běžnou cenu z regálu“** (nebo otevřete formulář [Přidání běžné regálové ceny](https://github.com/jhej106/cenovy-kompas/issues/new?template=regular_price_submission.yml)) a vyplňte název, gramáž a běžnou cenu v Kč.

### 2. Přes Pull Request (1 JSON soubor)
1. Zkopírujte šablonu `TEMPLATE.json.example` jako nový soubor, např. `receipts_2026_12_jmeno.json`.
2. Vyplňte jednotlivé položky (používejte jen **neakční** regálové ceny bez věrnostní karty).
3. Otevřete Pull Request – CI automaticky ověří formát i právní čistotu.

### 3. Lokálně přes příkazovou řádku (CLI)
```bash
python -m kompas add-receipt \
  --zone albert_hypermarket \
  --name "Madeta Jihočeské máslo" \
  --brand "Madeta" \
  --category dairy \
  --package "250 g" \
  --price 69.90 \
  --date 2026-12-26
```

---

## Platné hodnoty `price_zone_id` a `category_slug`

| Řetězec | Platné `price_zone_id` |
|---|---|
| **Albert** | `albert_hypermarket`, `albert_supermarket` |
| **Lidl** | `lidl_national` |
| **Kaufland** | `kaufland_praha`, `kaufland_stredni_cechy`, `kaufland_morava`, `kaufland_zapad` |
| **Penny** | `penny_national` |
| **Billa** | `billa_standard`, `billa_express_city` |

**Kategorie (`category_slug`):** `dairy`, `bakery`, `beverages`, `meat`, `produce`, `pantry`, `drugstore`, `frozen`, `other`.

> **Soukromí a autorská práva:** Do repozitáře ani do formulářů **nikdy nenahrávejte fotografie účtenek, cenovek ani PDF letáky** – ukládají se výhradně čistá textová fakta (název, gramáž, cena, datum).
