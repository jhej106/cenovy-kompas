# Cenový Kompas

> **Jazyk / Language:** **Čeština** | [English](./README_EN.md)

**Otevřená, nekomerční webová a mobilní aplikace (PWA) pro objektivní sledování vývoje cen potravin v 6 významných českých řetězcích (Albert, Lidl, Kaufland, Penny, Billa, Globus).**

**Živá aplikace (mobil i PC, instalovatelná PWA):** https://jhej106.github.io/cenovy-kompas/

> **Upozornění:** Cenový Kompas je nezávislý komunitní a vzdělávací open-source projekt. Není spojen se žádným obchodním řetězcem ani jím není sponzorován. Veškeré uváděné ceny mají výhradně informativní charakter – závazná je vždy cenovka přímo na prodejně. Podrobnosti najdete v dokumentu [LEGAL_AND_DISCLAIMER.md](./LEGAL_AND_DISCLAIMER.md).

---

## Proč Cenový Kompas vznikl?

Při běžném prohlížení akčních letáků vidí zákazník aktuální cenovku, ale chybí mu dlouhodobý kontext: jak často se stejná cena opakuje, kolik stojí přepočtený kilogram nebo litr napříč obchody v okolí a zda se v mezičase nezměnila velikost balení.

**Cenový Kompas** přináší čistý matematický pohled bez reklamního šumu a bez hodnotících nálepek:

1. **Odolné čtení letáků s nulovým ukládáním autorských děl (Flyer-First + Vision AI + Zero-Retention):**
   Automatizovaná pipeline kontroluje 2× denně dostupnost nových letáků (přes šetrnou kontrolu hlaviček `ETag`, e-mailový Newsletter Bridge nebo lokální složku). Pokud vyšel nový leták, převede jeho stránky v dočasné paměti na komprimované náhledy, vytáhne čistá fakta (název, gramáž, cenu, platnost) přes nízkonákladové Vision AI s rozpočtovou pojistkou pod **100 Kč měsíčně** a původní PDF i obrázky **okamžitě nenávratně smaže**.
2. **Pětifázový Quality Gate (vícefázová kontrola kvality):**
   Žádná automaticky přečtená cena nejde rovnou na web. Každý import prochází 5 kontrolními stupni:
   - *Fáze 1:* Objemová pojistka (Circuit Breaker) proti výpadku zdroje.
   - *Fáze 2:* Přísná validace datových typů, platnosti a rozumných jednotkových cen.
   - *Fáze 3:* Matematický detektor anomálií oproti 180denní historii produktu.
   - *Fáze 4:* Dávkový AI Rozhodčí pro podezřelé odchylky (schválí, opraví jednotku balení bez zásahu do ceny, nebo přesune do karantény).
   - *Fáze 5:* Zkušební sestavení (Staging), automatický právní filtr (`legal_guard.py`) a atomická výměna dat.
3. **Chytré seskupování zboží, věrnostní režim a schůdkové grafy:**
   - Podpora 6 českých řetězců: **Albert, Lidl, Kaufland, Penny, Billa, Globus** (včetně mapování konkrétních poboček do cenových zón).
   - Přepínač **Seskupit stejné produkty** spojí totožné zboží napříč vybranými obchody do jedné přehledné karty.
   - Přepínač **Mám věrnostní aplikace** (*Můj Albert, Lidl Plus, Kaufland Card, PENNY karta, BILLA Klub, Můj Globus*) okamžitě přepočítá ceny i hodnocení.
   - Schůdkový graf historie cen (Apache ECharts), 4složkový matematický rating (`A` až `D`) a upozornění na zaznamenanou změnu velikosti balení.
4. **Provoz za 0 Kč za servery a 100% soukromí (GDPR-clean):**
   Statické JSON soubory a PWA běží zdarma na **GitHub Pages**. Aplikace nemá žádné uživatelské účty, žádné sledovací skripty ani cookies – váš výběr poboček a hlídací seznam (Watchlist) zůstávají pouze ve vašem zařízení (`localStorage`).

---

## Podporované řetězce a cenové zóny

| Řetězec | Neutrální štítek | Cenové zóny v systému | Věrnostní program |
| :--- | :---: | :--- | :--- |
| **Albert** | `AL` | Hypermarket, Supermarket | Můj Albert |
| **Lidl** | `LI` | Celostátní zóna (Po–St / Čt–Ne) | Lidl Plus |
| **Kaufland** | `KA` | Praha, Střední Čechy, Morava, Západ (s SHA-256 deduplikací) | Kaufland Card |
| **Penny** | `PE` | Celostátní zóna + víkendové akce | PENNY karta |
| **Billa** | `BI` | Standardní prodejny, Městský formát Express/City | BILLA Klub |
| **Globus** | `GL` | Hypermarket (16 poboček v ČR, hlavní týdenní leták) | Můj Globus |

---

## Rychlá orientace v dokumentaci

- **Kompletní příručka k projektu (jak apku používat, upravit „O mně“ i spravovat):** [docs/PROJECT_HANDBOOK_CZ.md](./docs/PROJECT_HANDBOOK_CZ.md)
- **Úplný začátečník (instalace, API klíč, GitHub krok za krokem):** [docs/SETUP_FOR_BEGINNERS.md](./docs/SETUP_FOR_BEGINNERS.md)
- **Roadmapa budoucího rozvoje (přidání anglické dokumentace a CZ/EN verze apky):** [docs/ROADMAP.md](./docs/ROADMAP.md)
- **Technická architektura a diagram pipeline:** [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- **Úprava adaptérů, poboček a Newsletter Bridge:** [docs/ADAPTER_AND_NEWSLETTER_GUIDE.md](./docs/ADAPTER_AND_NEWSLETTER_GUIDE.md)
- **Zjištění z reálného nasazení (proč Penny nemá newsletter, Kaufland upozornění a jak jsme to vyřešili):** [docs/REAL_WORLD_FINDINGS_CZ.md](./docs/REAL_WORLD_FINDINGS_CZ.md)
- **Nerozumíte nějakému IT pojmu? Lidský slovníček:** [docs/GLOSSARY_CZ.md](./docs/GLOSSARY_CZ.md)
- **Jak přesně se počítá skóre A–D (otevřená metodika):** [METHODOLOGY.md](./METHODOLOGY.md)
- **Právní zásady a Notice & Takedown:** [LEGAL_AND_DISCLAIMER.md](./LEGAL_AND_DISCLAIMER.md)
- **Soukromí a nulový sběr dat:** [PRIVACY.md](./PRIVACY.md)
- **Přehled open-source licencí:** [ATTRIBUTION.md](./ATTRIBUTION.md)
- **English documentation:** [README_EN.md](./README_EN.md) · [METHODOLOGY_EN.md](./docs/en/METHODOLOGY_EN.md) · [SETUP_EN.md](./docs/en/SETUP_EN.md)

---

## Licence a autor

Zdrojový kód projektu je šířen pod otevřenou licencí [MIT](./LICENSE).
Projekt tvořím ve volném čase jako student Smíchovské střední [(**jhej106**)](https://jhej106.github.io/). Aplikace je a zůstane kompletně zdarma a bez reklam – pokud vám pomáhá a chcete přispět na provoz AI tokenů nebo další vývoj, budu moc vděčný za jakoukoliv dobrovolnou podporu přes [Liberapay](https://liberapay.com/jhej106).

---

Poznámka autora: Tohle je můj první větší studentský projekt, na kterém se za pochodu učím fungování GitHubu, scrapování a vývoj s pomocí AI (vibecoding). Naprostou většinu samotného kódu napsala AI pod mým vedením – já řeším nápad, směřování, testování a to, aby to celé v praxi fungovalo.

---
