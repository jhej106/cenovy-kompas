# Bezpečnostní zásady projektu (SECURITY)

## Ochrana tajných klíčů a rozpočtu

1. **Nikdy neukládejte API klíče ani hesla do Gitu:**
   - Proměnné `AI_API_KEY`, `NEWSLETTER_IMAP_PASS` a `ALERT_WEBHOOK_URL` patří při lokálním vývoji výhradně do souboru `backend/.env` (který je blokován v `.gitignore`).
   - Při provozu na GitHubu patří výhradně do šifrovaného úložiště **GitHub Secrets** (`Settings -> Secrets and variables -> Actions`).
2. **Co dělat při nechtěném zveřejnění API klíče:**
   - Pokud omylem nahrajete svůj `AI_API_KEY` do veřejného commitu nebo Issue, **okamžitě klíč zneplatněte (Revoke / Delete)** v administraci vašeho poskytovatele AI API a vygenerujte si nový. Pouhé smazání řádku v dalším commitu nestačí, protože klíč zůstává v historii Gitu.
3. **Dvojitá rozpočtová pojistka:**
   - Cenový Kompas obsahuje vestavěnou měsíční brzdu v databázi (`MAX_MONTHLY_ESTIMATED_CZK = 80.0`), která automaticky zastaví volání AI před překročením 100 Kč měsíčně.
   - Přesto důrazně doporučujeme nastavit tvrdý měsíční finanční strop (např. 3–4 USD) přímo v účtu vašeho poskytovatele AI API.

## Bezpečnost uživatelských dat

- Webová aplikace (PWA) nesbírá ani neodesílá žádná uživatelská data na vlastní backendový server – žádný takový server neexistuje.
- Nastavení uživatele je uloženo výhradně v `localStorage` jeho prohlížeče.

## Hlášení bezpečnostních chyb

Pokud v kódu objevíte bezpečnostní zranitelnost (např. XSS ve frontendu, únik citlivých údajů do logu GitHub Actions nebo chybu při sanitizaci vstupů z AI), **nezakládejte prosím veřejné GitHub Issue s návodem ke zneužití**.

Využijte prosím funkci **GitHub Private Vulnerability Reporting** (`Security -> Report a vulnerability` v záhlaví repozitáře) nebo kontaktujte správce repozitáře soukromě. Na hlášení se snažíme reagovat do 7 dnů.
