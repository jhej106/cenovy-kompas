# Zásady ochrany soukromí (PRIVACY)

> **Shrnutí jednou větou:** Webová a mobilní aplikace **Cenový Kompas** nevyžaduje registraci, nepoužívá žádné analytické ani reklamní skripty, neukládá žádné sledovací cookies a veškeré vaše předvolby zůstávají výhradně ve vašem vlastním zařízení.

---

## 1. Nulový sběr osobních údajů (Privacy by Design)

Aplikace **Cenový Kompas** je statická progresivní webová aplikace (PWA) bez vlastního aplikačního backendu pro uživatele:
- **Žádné uživatelské účty:** Aplikace po vás nikdy nechce jméno, e-mail, telefonní číslo ani přihlášení.
- **Žádná analytika a telemetrie:** V kódu nejsou vloženy žádné měřicí skripty třetích stran (žádné Google Analytics, Meta Pixel, Hotjar, Sentry apod.).
- **Žádné sledovací cookies:** Aplikace nevytváří žádné sledovací ani marketingové soubory cookie, a proto vás neobtěžuje cookie lištou.

---

## 2. Data uložená výhradně ve vašem zařízení (`localStorage`)

Aby si aplikace pamatovala vaše nastavení i po zavření prohlížeče nebo v offline režimu, ukládá přímo do lokální paměti vašeho prohlížeče (`window.localStorage`) pouze tyto technické předvolby:
- seznam vámi vybraných poboček a obchodních řetězců,
- stav přepínače věrnostních aplikací a přepínače seskupování produktů,
- váš osobní hlídací seznam (**Watchlist**) a nastavené cílové ceny v Kč,
- volbu světlého nebo tmavého vzhledu,
- stav volitelného přepínače fotografií z Open Food Facts (ve výchozím stavu **VYPNUTO**).

**Plná kontrola nad lokálními daty:**
- Data z `localStorage` se nikam na server neodesílají.
- V nastavení aplikace si můžete svá lokální nastavení kdykoliv **vyexportovat do souboru JSON** (např. pro přenos do telefonu), **naimportovat zpět**, nebo kliknout na tlačítko **„Smazat všechna moje data“**, které okamžitě vyčistí lokální úložiště i mezipaměť v prohlížeči.

---

## 3. Statický hosting GitHub Pages

Pokud aplikaci otevíráte z veřejné adresy hostované na službě **GitHub Pages**:
- Váš prohlížeč stahuje statické soubory aplikace (`.html`, `.js`, `.css`) a statické ceníkové soubory (`.json`) přímo ze serverů společnosti **GitHub, Inc.**
- Jako každý webový hosting zpracovává GitHub při doručení stránky technické údaje spojení (zejména IP adresu a hlavičku prohlížeče `User-Agent`) v souladu s [GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) pro účely zabezpečení sítě a ochrany proti útokům DDoS. Správce repozitáře Cenový Kompas k těmto IP adresám nemá přístup.

---

## 4. Volitelné načítání fotografií z Open Food Facts (Opt-in)

- Ve výchozím stavu aplikace zobrazuje pouze vlastní lokální SVG ikony kategorií a neprovádí **žádné dotazy na externí servery třetích stran**.
- Pouze pokud v nastavení aplikace sami výslovně zapnete volbu **„Načítat produktové fotografie z Open Food Facts“**, odešle váš prohlížeč při zobrazení produktu s čárovým kódem (EAN) přímý dotaz na veřejné API neziskového projektu `https://world.openfoodfacts.org`. V takovém případě vidí server Open Food Facts vaši IP adresu podle svých [podmínek ochrany soukromí](https://world.openfoodfacts.org/legal). Tuto volbu můžete kdykoliv jedním kliknutím opět vypnout.
