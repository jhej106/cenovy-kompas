# Metodika výpočtu hodnocení cen a detekce změny balení (METHODOLOGY)

> **Jazyk / Language:** **Čeština** | [English](./docs/en/METHODOLOGY_EN.md)
>
> **Poznámka:** Tento dokument transparentně popisuje matematické algoritmy použité v aplikaci **Cenový Kompas**. Skóre a známky `A`–`D` vyjadřují čistě statistické postavení aktuální ceny vůči historicky zaznamenaným cenám stejného výrobku, nikoliv právní posouzení souladu s předpisy na ochranu spotřebitele.

---

## 1. Základní princip: Jednotková cena bez přeškrtnutých cen z letáků

1. **Ignorování přeškrtnutých cen z letáků:** Přeškrtnuté „původní“ ceny ani procentuální údaje vytištěné v letácích *nikdy nevstupují* do výpočtu. Algoritmus pracuje výhradně s reálnou cenou, kterou zákazník zaplatí u pokladny, a s vlastní naměřenou historií v databázi.
2. **Přepočet na základní jednotkovou cenu (`unit_price_czk`):**
   Aby šlo férově porovnávat různě velká balení v čase i mezi obchody, každá cena se nejprve přepočítá na základní jednotku:
   - hmotnost (`g`, `kg`) -> **Kč / 1 kg** (včetně pultového zboží s cenou za `100 g`, kde se cena násobí `10×`),
   - objem (`ml`, `l`) -> **Kč / 1 l**,
   - kusové zboží a prací dávky (`ks`, `dávka`) -> **Kč / 1 ks** (u multipacků typu `6 x 1,5 l` se sečte celkový objem `9,0 l`).
   - Vratné zálohy za obaly (např. `+ záloha 3 Kč`) se do ceny nápoje nezapočítávají.

---

## 2. Dva režimy historie a věrnostní karty

### 2.1 Letáková vs. kombinovaná historie
- **Režim „Letáková historie“ (výchozí):** Pokud pro daný produkt evidujeme pouze záznamy z akčních letáků (`price_type = "flyer_promo"`), porovnává algoritmus dnešní cenu s **půlročním mediánem předchozích letákových cen** (`promo_median_180d`) a s četností opakování akce v posledních 26 týdnech.
- **Režim „Kombinovaná historie“:** Jakmile pro produkt v dané zóně existují i ověřené běžné (neakční) regálové ceny z účtenek (`price_type = "receipt_regular"`), zobrazuje detail produktu jak porovnání s historií akčních letáků, tak odchylku od běžné regálové ceny. V grafu jsou oba typy cen zřetelně vizuálně odlišeny.

### 2.2 Standardní vs. věrnostní režim
Pro každou nabídku se předpočítávají dvě varianty hodnocení:
- **`standard_rating`:** Počítá s cenou dostupnou každému zákazníkovi bez nutnosti registrace či mobilní aplikace (`unit_price_czk`). Pokud je nabídka dostupná *výhradně* s věrnostní kartou (`loyalty_only = 1`), je tato podmínka na kartě výslovně uvedena.
- **`loyalty_rating`:** Počítá s nejnižší dostupnou cenou při využití věrnostního programu daného řetězce (*Můj Albert, Lidl Plus, Kaufland Card, PENNY karta, BILLA Klub*).

---

## 3. Pravidlo dostatečnosti dat

Aby aplikace neudělovala zavádějící známky u nově sledovaných výrobků, vyžaduje pro výpočet číselného skóre v dané cenové zóně splnění **alespoň jedné** z podmínek:
1. Produkt má v databázi **minimálně 3 samostatné historické cenové záznamy**, NEBO
2. Historie sledování produktu v dané zóně pokrývá **více než 21 kalendářních dní**.

Pokud není splněna ani jedna podmínka, vrátí engine stav `INSUFFICIENT_DATA` (`score = null`) s informativním popiskem o krátké době sledování.

---

## 4. Čtyři složky výsledného skóre (0 až 100 bodů)

Výsledné skóre vzniká jako vážený součet čtyř dílčích metrik v rozsahu `0` až `100` bodů:

### Složka 1: Odchylka od 180denního mediánu (`median_score`, váha 45 %)
Měří, o kolik procent je dnešní jednotková cena nižší než časově vážený medián jednotkových cen za posledních 180 dní ($\text{median\_180d}$):

$$\text{diff} = \frac{\text{median\_180d} - \text{current\_unit\_price}}{\text{median\_180d}}$$

- Pokud je $\text{diff} \le 0$ (cena je stejná nebo vyšší než půlroční medián): **`0` bodů**.
- Pokud je $\text{diff} \ge 0{,}35$ (cena je alespoň o 35 % pod půlročním mediánem): **`100` bodů**.
- Pro hodnoty $0 < \text{diff} < 0{,}35$ roste skóre lineárně: $\text{median\_score} = \frac{\text{diff}}{0{,}35} \times 100$.

### Složka 2: Vzácnost ceny / frekvence opakování v letácích (`rarity_score`, váha 25 %)
Sleduje podíl týdnů v posledních 26 týdnech ($\text{freq\_ratio}$), ve kterých se produkt objevil v letáku za dnešní jednotkovou cenu (s tolerancí $+3\ \%$) nebo ještě levněji:

- Pokud $\text{freq\_ratio} \le 0{,}12$ (výskyt max. ~3 týdny za půl roku – mimořádně zřídkavá cena): **`100` bodů**.
- Pokud $\text{freq\_ratio} \ge 0{,}50$ (cena se v letácích opakuje každý druhý týden nebo častěji): **`0` bodů**.
- Mezi hodnotami $0{,}12$ a $0{,}50$ klesá skóre lineárně:
  $$\text{rarity\_score} = \frac{0{,}50 - \text{freq\_ratio}}{0{,}50 - 0{,}12} \times 100$$

### Složka 3: Roční historický percentil (`percentile_score`, váha 20 %)
Vyjadřuje procentuální podíl historických pozorování za posledních 365 dní, ve kterých byla jednotková cena přísně vyšší než dnešní cena (`0` až `100` bodů).
- **Příznak ročního minima (`is_yearly_low`):** Pokud platí $\text{current\_unit\_price} \le \text{min\_365d} \times 1{,}005$, získá nabídka faktický štítek *„Nejnižší zaznamenaná cena za 12 měsíců“*.

### Složka 4: Srovnání napříč ostatními řetězci (`market_score`, váha 10 %)
Porovnává dnešní jednotkovou cenu stejného produktu (`product_id`) s mediánem aktuálně platných jednotkových cen v ostatních sledovaných řetězcích ($\text{other\_chains\_median}$):

$$\text{market\_diff} = \frac{\text{other\_chains\_median} - \text{current\_unit\_price}}{\text{other\_chains\_median}}$$

- Mapuje interval $[-0{,}20;\ +0{,}25]$ lineárně na `0` až `100` bodů (o 25 % levnější než konkurence = `100` bodů; o 20 % dražší než konkurence = `0` bodů).
- **Chybějící srovnání:** Pokud produkt není v daný okamžik aktivní v žádném jiném z 5 řetězců, nastaví se `market_score = null` a zbývající tři váhy se proporcionálně přeškálují na součet 100 % (`45/90 = 50,0 %`, `25/90 = 27,78 %`, `20/90 = 22,22 %`).

---

## 5. Ochranný strop (Sanity Cap) a stupnice známek A–D

### Ochranný strop (Sanity Cap)
Pokud je aktuální jednotková cena rovna nebo vyšší než 180denní medián ($\text{current\_unit\_price} \ge \text{median\_180d}$), výsledné celkové skóre je **zastropováno na maximálně `35` bodů** (nemůže tedy nikdy získat známku `A` ani `B`, i kdyby bylo zrovna levnější než v jiném obchodě).

### Převod skóre na neutrální známky
| Rozsah bodů | Známka | Neutrální faktická interpretace v rozhraní aplikace |
| :---: | :---: | :--- |
| **80 – 100** | **`A`** | Historicky mimořádně výhodná cena |
| **60 – 79** | **`B`** | Nadprůměrně výhodná cena oproti historii |
| **35 – 59** | **`C`** | Často se opakující letáková cena |
| **0 – 34** | **`D`** | Běžná nebo vyšší cena oproti 6měsíčnímu mediánu |

Každé hodnocení je v aplikaci doprovázeno 2–3 konkrétními větami s přesnými čísly (např. *„Jednotková cena 159,60 Kč/kg je o 22 % nižší než 180denní medián (204,60 Kč/kg).“*).

---

## 6. Metodika detekce změny velikosti balení (Shrinkflace)

Modul `shrinkflation.py` porovnává časovou řadu velikostí balení (`package_size`) téhož produktu ve stejné základní jednotce za posledních **365 dní**.

Faktické upozornění na změnu velikosti balení se zobrazí tehdy, jsou-li současně splněny obě podmínky:
1. **Zmenšení balení alespoň o 3 %:**
   $$\frac{\text{old\_package\_size} - \text{new\_package\_size}}{\text{old\_package\_size}} \ge 0{,}03$$
2. **Zachování nebo růst jednotkové ceny:**
   $$\text{new\_unit\_price\_czk} \ge \text{old\_unit\_price\_czk} \times 0{,}99$$

V uživatelském rozhraní i v grafu se zobrazí čistě faktický záznam (např. *„Zaznamenaná změna velikosti balení z 250 g na 200 g (-20,0 %), jednotková cena vzrostla o +18,5 %.“*).
