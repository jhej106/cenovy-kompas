# Price Rating & Package-Size Change Methodology (EN)

> **Language / Jazyk:** [Čeština](../../METHODOLOGY.md) | **English**
>
> **Note:** This document transparently describes the mathematical algorithms used by **Cenový Kompas**. Scores and grades (`A`–`D`) express purely statistical positioning of a current price relative to historically recorded prices of the same product, not a legal assessment of retailer compliance.

---

## 1. Core Principle: Unit Price Without Crossed-Out Reference Prices

1. **Ignoring Crossed-Out Flyer Prices:** Crossed-out "original" prices and printed discount percentages in retailer flyers *never enter* the calculation. The engine works exclusively with the real checkout price and its own recorded price history in SQLite.
2. **Normalization to Base Unit Price (`unit_price_czk`):**
   To compare different package sizes fairly over time and across chains, every offer is normalized to a base unit:
   - Weight (`g`, `kg`) -> **CZK / 1 kg** (including deli counter items priced per `100 g`, multiplied by `10×`),
   - Volume (`ml`, `l`) -> **CZK / 1 l**,
   - Pieces and laundry loads (`ks`, `dávka`) -> **CZK / 1 pc** (for multipacks like `6 x 1.5 l`, total volume `9.0 l` is used).
   - Refundable bottle deposits (e.g., `+ 3 CZK deposit`) are excluded from the beverage price.

---

## 2. Two History Modes & Loyalty Programs

### 2.1 Flyer-Only vs. Combined History
- **Flyer History Mode (default):** When only promotional flyer entries (`price_type = "flyer_promo"`) exist for a product, the engine compares today's price against the **180-day median of historical flyer prices** (`promo_median_180d`) and the promotion repeat frequency over the last 26 weeks.
- **Combined History Mode:** Once verified regular (non-promotional) shelf prices from user receipts (`price_type = "receipt_regular"`) exist in that price zone, the product detail view displays both the deviation from the regular shelf price and the comparison against historical flyer promotions — clearly distinguished on the step-line chart.

### 2.2 Standard vs. Loyalty Rating
Two ratings are precomputed for every offer:
- **`standard_rating`:** Uses the price available to any shopper without a loyalty card or app (`unit_price_czk`). If an offer is exclusively for loyalty members (`loyalty_only = 1`), the card labels this condition explicitly.
- **`loyalty_rating`:** Uses the lowest available unit price when participating in the retailer's loyalty program (*Můj Albert, Lidl Plus, Kaufland Card, PENNY karta, BILLA Klub*).

---

## 3. Data Sufficiency Rule

To avoid misleading grades on newly tracked items, a product in a given price zone must satisfy **at least one** of the following conditions:
1. At least **3 separate historical price records** in the database, OR
2. Tracking history covering **more than 21 calendar days**.

Otherwise, the engine returns `INSUFFICIENT_DATA` (`score = null`) with a factual note explaining that more history is being collected.

---

## 4. Four Scoring Components (0 to 100 Points)

The final score is a weighted sum of four normalized components (`0`–`100` points):

### Component 1: Deviation from 180-Day Median (`median_score`, weight 45%)
Measures how much lower today's unit price is compared to the time-weighted 180-day median ($\text{median\_180d}$):

$$\text{diff} = \frac{\text{median\_180d} - \text{current\_unit\_price}}{\text{median\_180d}}$$

- If $\text{diff} \le 0$ (price is at or above the 6-month median): **`0` points**.
- If $\text{diff} \ge 0.35$ (at least 35% below the 6-month median): **`100` points**.
- Between `0` and `0.35`, the score scales linearly: $\text{median\_score} = \frac{\text{diff}}{0.35} \times 100$.

### Component 2: Price Rarity / Repeat Frequency (`rarity_score`, weight 25%)
Measures the share of weeks over the last 26 weeks ($\text{freq\_ratio}$) in which the product appeared in flyers at or below today's unit price (within a `+3%` tolerance):

- If $\text{freq\_ratio} \le 0.12$ (at most ~3 weeks in 6 months — rare price): **`100` points**.
- If $\text{freq\_ratio} \ge 0.50$ (repeated every other week or more often): **`0` points**.
- Between `0.12` and `0.50`, the score decreases linearly:
  $$\text{rarity\_score} = \frac{0.50 - \text{freq\_ratio}}{0.50 - 0.12} \times 100$$

### Component 3: 12-Month Historical Percentile (`percentile_score`, weight 20%)
The percentage of historical observations over the last 365 days that had a strictly higher unit price than today (`0`–`100` points).
- **12-Month Low Flag (`is_yearly_low`):** Set to `true` when $\text{current\_unit\_price} \le \text{min\_365d} \times 1.005$ (*"Lowest recorded price in 12 months"*).

### Component 4: Cross-Chain Market Comparison (`market_score`, weight 10%)
Compares today's unit price for the same `product_id` against the median active unit price across the other tracked chains ($\text{other\_chains\_median}$):

$$\text{market\_diff} = \frac{\text{other\_chains\_median} - \text{current\_unit\_price}}{\text{other\_chains\_median}}$$

- Maps $[-0.20,\ +0.25]$ linearly to `0`–`100` points (`25%` cheaper than peer chains = `100`; `20%` more expensive = `0`).
- **Missing Cross-Chain Match:** If the product is not currently active in another chain, `market_score = null` and the remaining three weights rescale proportionally to sum to 100% (`50.0%`, `27.78%`, `22.22%`).

---

## 5. Sanity Cap & Neutral Grades (`A`–`D`)

### Sanity Cap
If today's unit price is greater than or equal to the 180-day median ($\text{current\_unit\_price} \ge \text{median\_180d}$), the total score is **capped at `35` points maximum** (preventing a grade `A` or `B` purely due to peer-store comparison).

### Neutral Grade Mapping
| Score Range | Grade | Factual Interpretation |
| :---: | :---: | :--- |
| **80 – 100** | **`A`** | Historically exceptional price |
| **60 – 79** | **`B`** | Above-average price compared to history |
| **35 – 59** | **`C`** | Frequently recurring promotional price |
| **0 – 34** | **`D`** | Typical or higher price compared to 6-month median |

Every rating is accompanied by 2–3 automatically generated factual explanations citing exact historical numbers.

---

## 6. Package-Size Change Detection (Shrinkflation)

The module `shrinkflation.py` inspects the 365-day time series of `package_size` for the same product in the same base unit. A factual notice is emitted only when **both** conditions hold simultaneously:
1. **Package size decreased by at least 3%:**
   $$\frac{\text{old\_package\_size} - \text{new\_package\_size}}{\text{old\_package\_size}} \ge 0.03$$
2. **Unit price stayed flat or increased:**
   $$\text{new\_unit\_price\_czk} \ge \text{old\_unit\_price\_czk} \times 0.99$$

The UI and step-line chart display a purely factual note (e.g., *"Recorded package-size change from 250 g to 200 g (-20.0%), unit price increased by +18.5%."*).
