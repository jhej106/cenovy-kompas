# Kompletní příručka pro úplného začátečníka (Krok za krokem)

Vítejte! Tento návod je napsaný pro člověka, který **nikdy předtím neprogramoval**. Provede vás od čistého počítače až po vlastní automatickou aplikaci **Cenový Kompas** v mobilu s provozem za **0 Kč za servery** a s tvrdou pojistkou nákladů na AI hluboko pod **100 Kč měsíčně** (v Demo režimu i na bezplatném tarifu Gemini **0 Kč**).

Pokud narazíte na cizí slovo, nahlédněte kdykoliv do našeho [Lidského slovníčku pojmů](GLOSSARY_CZ.md).

---

## 1. Instalace potřebných nástrojů (Windows 11 i macOS)

Před prvním spuštěním na vlastním počítači si zdarma nainstalujte čtyři základní programy:

1. **Python 3.12 nebo novější** (motor pro čtení letáků a výpočty):
   - Stáhněte z oficiálního webu: https://www.python.org/downloads/
   - **KRITICKÉ UPOZORNĚNÍ PRO WINDOWS:** Hned na první obrazovce instalátoru dole **zaškrtněte políčko `Add python.exe to PATH`** a teprve potom klikněte na *Install Now*. Pokud políčko vynecháte, Windows nebudou příkaz `python` v terminálu znát.
2. **Node.js LTS (verze 20 nebo 22)** (motor pro stavbu webové aplikace):
   - Stáhněte tlačítkem **LTS** z: https://nodejs.org/
   - Projděte instalátor s výchozím nastavením (*Next -> Next -> Finish*).
3. **Git** (verzovací nástroj pro nahrání na GitHub):
   - Windows: https://git-scm.com/download/win (nechte všechny výchozí volby).
   - macOS: Otevřete aplikaci *Terminál*, napište `git --version` a pokud Git chybí, systém sám nabídne jeho instalaci jedním kliknutím.
4. **Visual Studio Code (VS Code)** (přehledný editor kódu s vestavěným terminálem):
   - Stáhněte z: https://code.visualstudio.com/

### Rychlé ověření instalace
Zavřete a znovu otevřete terminál (ve Windows *PowerShell* nebo *Terminál ve VS Code*, na Macu *Terminál*) a postupně zadejte tyto tři řádky (po každém stiskněte `Enter`):

```bash
python --version
node --version
git --version
```

*(Poznámka pro macOS/Linux: Pokud `python --version` napíše chybu, používejte příkaz `python3 --version`.)*
Vidíte-li u všech tří příkazů číslo verze (např. `Python 3.12.x`, `v20.x.x`, `git version 2.x`), máte vyhráno!

---

## 2. Spuštění na vlastním počítači za 5 minut (Demo režim za 0 Kč)

Aplikaci si nejprve rozběhneme **úplně bez API klíče** na realistických 210denních datech všech 5 řetězců (Albert, Lidl, Kaufland, Penny, Billa).

### Krok 2.1 – Otevření správné složky projektu
Otevřete terminál a přesuňte se **přímo do hlavní (kořenové) složky projektu** `cenovy-kompas` (tam, kde vidíte vedle sebe složky `backend` a `frontend`):

```bash
cd cesta/k/vasemu/cenovy-kompas
```

### Krok 2.2 – Vytvoření izolovaného Python prostředí (`.venv`)
Virtuální prostředí `.venv` je čistá „pískoviště-složka“, aby se knihovny projektu nemíchaly se zbytkem vašeho počítače.

**Ve Windows (PowerShell):**
```powershell
python -m venv .venv
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
.\.venv\Scripts\Activate.ps1
```
*(Druhý řádek `Set-ExecutionPolicy...` povolí Windows PowerShellu spouštět lokální aktivační skript – pokud se zeptá `[Y] Yes`, napište `Y` a stiskněte `Enter`. Na začátku řádku se vám objeví zelené `(.venv)`.)*

**Na macOS / Linuxu:**
```bash
python3 -m venv .venv
source .venv/bin/activate
```

### Krok 2.3 – Instalace backendu, testy a vygenerování Demo dat
Stále v hlavní složce `cenovy-kompas` spusťte:

```bash
python -m pip install -e "./backend[dev]"
python -m pytest backend/tests -v
python -m kompas run-pipeline --demo
```

- Druhý příkaz spustí **44 automatických kontrol** (uvidíte zelené `44 passed`).
- Třetí příkaz naplní databázi `data/kompas.sqlite3` a vygeneruje ceníky všech 10 cenových zón do `frontend/public/api/v1/` (útrata `0.00 Kč`).

### Krok 2.4 – Spuštění webové aplikace (Frontend PWA)
Přesuňte se do složky `frontend`, nainstalujte webové balíčky a zapněte vývojový server:

```bash
cd frontend
npm install
npm run dev
```

Terminál vypíše lokální adresu (obvykle `http://localhost:5173/`). Podržte klávesu `Ctrl` (`Cmd` na Macu), klikněte na odkaz a v prohlížeči se otevře živý **Cenový Kompas**! Server kdykoliv zastavíte zkratkou `Ctrl + C`.

---

## 3. Získání levného API klíče a dvojitá brzda pod 100 Kč/měsíc

Pro čtení skutečných PDF letáků potřebuje aplikace přístup k multimodálnímu modelu **Google Gemini** (doporučený model `gemini-3.1-flash-lite`). Jeden klíč funguje automaticky jak pro čtení obrázků letáku, tak pro textového AI Rozhodčího ve 4. fázi kontroly.

### Krok 3.1 – Vygenerování klíče v Google AI Studiu
1. Přihlaste se Google účtem na https://aistudio.google.com/apikey
2. Klikněte na **Create API key** a vygenerovaný řetězec začínající `AIza...` si zkopírujte do schránky.
   - **Bezpečnostní pravidlo č. 1:** Klíč nikdy neposílejte nikomu do chatu a nikdy ho nevkládejte přímo do souborů `.py` nebo do veřejného Gitu.

### Krok 3.2 – Jak zajistit, aby útrata nikdy nepřekročila 100 Kč měsíčně
Máte k dispozici hned **dvě nezávislé pojistky**:
1. **Bezplatný tarif (Free Tier) / strop u poskytovatele:**
   - Dokud v Google AI Studiu nepřipojíte platební kartu (tzv. *Free of charge tier*), Google vám **nemůže strhnout ani korunu** – po vyčerpání denního bezplatného limitu pouze dočasně odmítne další dotaz.
   - Pokud přejdete na placený tarif (*Pay-as-you-go*, kde všech 5 řetězců stojí odhadem **15–45 Kč za celý měsíc**), otevřete v Google Cloud Console sekci **Billing -> Budgets & alerts** a nastavte si měsíční rozpočet na **3 USD (~70 Kč)** s upozorněním na 50 %, 90 % a 100 %.
2. **Naše vestavěná finanční brzda přímo v kódu (`ai_budget_ledger`):**
   - Po každé přečtené stránce letáku si program zapíše spotřebované tokeny a přepočet na Kč do tabulky `ai_budget_ledger`.
   - Jakmile součet za aktuální kalendářní měsíc dosáhne `MAX_MONTHLY_ESTIMATED_CZK` (ve výchozím nastavení **`80.0 Kč`**), modul `budget_guard.py` **tvrdě zablokuje jakýkoliv další placený dotaz do AI** až do 1. dne dalšího měsíce.

### Krok 3.3 – Bezpečné uložení klíče u vás na počítači (`backend/.env`)
V hlavní složce `cenovy-kompas` zkopírujte připravenou šablonu `.env.example` do soukromého souboru `backend/.env` (tento soubor je na černé listině v `.gitignore`, takže ho Git nikdy nenahraje na internet):

```bash
cp backend/.env.example backend/.env
```
*(Ve Windows PowerShellu funguje `copy backend\.env.example backend\.env`.)*

Otevřete `backend/.env` ve VS Code a vyplňte první čtyři řádky:

```env
AI_PROVIDER=gemini
AI_API_KEY=zde_vlozte_svuj_skutecny_klic_bez_uvozovek
AI_MODEL_VISION=gemini-3.1-flash-lite
AI_MODEL_REFEREE=gemini-3.1-flash-lite
MAX_MONTHLY_ESTIMATED_CZK=80.0
```

Stav svého měsíčního rozpočtu kdykoliv zkontrolujete příkazem:
```bash
python -m kompas stats
```

---

## 4. Nahrání na GitHub, trezor GitHub Secrets a bezplatné GitHub Pages

Aby se letáky kontrolovaly **2× denně automaticky** i při vypnutém počítači a vy jste měli aplikaci dostupnou na mobilu zdarma:

### Krok 4.1 – Vytvoření repozitáře a nahrání kódu
1. Přihlaste se na https://github.com a vpravo nahoře klikněte na **`+` -> New repository**.
2. Pojmenujte ho např. `cenovy-kompas`, nechte zaškrtnuté *Public* (u veřejných repozitářů jsou GitHub Actions i GitHub Pages zcela zdarma) a **nezaškrtávejte** *Add a README file* (my už ho máme). Klikněte na **Create repository**.
3. V terminálu v hlavní složce `cenovy-kompas` spusťte (nahraďte `VASE_JMENO` svým účtem na GitHubu):

```bash
git add .
git commit -m "feat: prvotní spuštění aplikace Cenový Kompas"
git branch -M main
git remote add origin https://github.com/VASE_JMENO/cenovy-kompas.git
git push -u origin main
```

### Krok 4.2 – Uložení API klíče do trezoru GitHub Secrets
1. Na webu GitHubu ve svém repozitáři klikněte nahoře na záložku **Settings**.
2. V levém menu rozklikněte **Secrets and variables** -> **Actions**.
3. Klikněte na zelené tlačítko **New repository secret**:
   - Do pole **Name** napište přesně: `AI_API_KEY`
   - Do pole **Secret** vložte svůj API klíč a klikněte na **Add secret**.
4. *(Volitelné)* Stejným způsobem můžete přidat `AI_MODEL_VISION` s hodnotou `gemini-3.1-flash-lite` (pokud jej nepřidáte, automaticky se použije právě `gemini-3.1-flash-lite`).

### Krok 4.3 – Povolení zápisu pro robota a zapnutí GitHub Pages
1. V **Settings -> Actions -> General** sjeďte dolů k sekci **Workflow permissions**, vyberte **Read and write permissions** a klikněte na **Save** (aby robot mohl uložit nově přečtené ceníky zpět do repozitáře).
2. V levém menu klikněte na **Settings -> Pages**.
3. V rozbalovacím poli **Build and deployment -> Source** změňte volbu z *Deploy from a branch* na **`GitHub Actions`**.
4. Nahoře přejděte na záložku **Actions**, vlevo klikněte na **Nasazení PWA na GitHub Pages** a vpravo na **Run workflow -> Run workflow**.
5. Za cca 1 minutu se objeví zelená fajfka a přímo u ní vaše veřejná webová adresa `https://VASE_JMENO.github.io/cenovy-kompas/`!

---

## 5. Nastavení anti-křehkého Newsletter Bridge (Doporučená záloha)

Webové stránky obchodů občas mění vzhled nebo blokují automatické přístupy z cloudových serverů. Obchodníci ale sami posílají odkazy na nové letáky e-mailem všem přihlášeným odběratelům hned v den vydání.

1. **Založte si zdarma vyhrazenou e-mailovou schránku** určenou *výhradně* pro odběr letáků (např. na Seznam.cz nebo Gmailu – nikdy nepoužívejte svůj osobní soukromý e-mail!).
2. V nastavení této nové schránky **povolte protokol IMAP** a vygenerujte si tzv. **Heslo pro aplikace** (*App Password*).
3. Na oficiálních webech řetězců **Albert, Lidl, Kaufland, Penny a Billa** přihlaste tuto novou e-mailovou adresu k odběru akčního letáku / newsletteru (a potvrďte ověřovací e-maily).
4. Na GitHubu v **Settings -> Secrets and variables -> Actions** přidejte tyto 3 tajné proměnné:
   - `NEWSLETTER_IMAP_HOST` (např. `imap.seznam.cz` nebo `imap.gmail.com`)
   - `NEWSLETTER_IMAP_USER` (celá adresa vaší letákové schránky)
   - `NEWSLETTER_IMAP_PASS` (vygenerované heslo pro aplikace)

Při každé kontrole 2× denně robot nejprve nahlédne do nepřečtených e-mailů od těchto 5 domén, zpracuje nové PDF letáky přes Vision AI, po čtení je ihned smaže z disku a e-mail označí jako přečtený.

---

## 6. Instalace vlastní aplikace na plochu telefonu (PWA)

Otevřete v telefonu svou adresu `https://VASE_JMENO.github.io/cenovy-kompas/`:

- **Android (prohlížeč Google Chrome):**
  1. Klepněte vpravo nahoře na ikonu tří teček **`⋮`**.
  2. Zvolte **Přidat na plochu** (nebo **Nainstalovat aplikaci**) a potvrďte.
- **iPhone / iPad (prohlížeč Safari):**
  1. Otevřete adresu přímo v **Safari** (na iOS umí instalovat na plochu plnohodnotně Safari).
  2. Dole na liště klepněte na ikonu **Sdílet** (čtvereček se šipkou nahoru).
  3. Posuňte nabídku níže, klepněte na **Přidat na plochu** a vpravo nahoře na **Přidat**.

Na ploše telefonu přibude tyrkysová ikona kompasu, aplikace se bude otevírat přes celou obrazovku bez adresního řádku a poslední stažené ceníky budou fungovat i v prodejně bez mobilního signálu!

---

## 7. Ruční vložení PDF letáku a přidávání cen z vlastních účtenek

### Ruční zpracování staženého PDF letáku (`inbox_flyers/`)
Stáhli jste si z webu obchodu PDF leták ručně do počítače?
1. Pojmenujte ho tak, aby začátek názvu odpovídal cenové zóně – např. `albert_hypermarket_letak.pdf`, `lidl_national_ctvrtek.pdf` nebo `kaufland_morava.pdf`.
2. Vložte soubor do složky `inbox_flyers/` a v hlavní složce projektu spusťte:
   ```bash
   python -m kompas ingest-inbox
   ```
3. Program leták přečte přes Vision AI, zkontroluje přes všech 5 fází Quality Gate, aktualizuje JSONy pro web a **PDF soubor ze složky `inbox_flyers/` automaticky vymaže** (pravidlo Zero-Retention).

### Přidání běžné (neakční regálové) ceny z účtenky (`add-receipt`)
Když koupíte zboží mimo slevovou akci a zapíšete jeho běžnou regálovou cenu, schůdkový graf v aplikaci začne zobrazovat i oranžové kosočtverce běžných cen:

```bash
python -m kompas add-receipt \
  --zone albert_hypermarket \
  --name "Madeta Jihočeské máslo 250 g" \
  --package "250 g" \
  --price 69.90 \
  --category dairy \
  --brand Madeta \
  --ean 8593807234101
```

---

## 8. První pomoc při chybách (Troubleshooting FAQ – 11 nejčastějších situací)

### 1. Chyba: `ERROR: ./backend[dev] is not a valid editable requirement`
- **Příčina:** Příkaz spouštíte ze špatné složky (např. jste o úroveň výš v domovské složce, nebo už stojíte přímo uvnitř složky `backend/`).
- **Řešení:** Vždy se nejprve přesuňte do hlavní složky projektu `cd cesta/k/cenovy-kompas`, ověřte příkazem `ls` (nebo `dir`), že vidíte složku `backend`, a teprve pak spusťte `python -m pip install -e "./backend[dev]"`.

### 2. Chyba ve Windows: `'python' nebyl rozpoznán jako vnitřní ani vnější příkaz`
- **Příčina:** Při instalaci Pythonu nebylo zaškrtnuté políčko *Add python.exe to PATH*.
- **Řešení:** Spusťte instalátor Pythonu znovu, zvolte **Modify -> Next**, zaškrtněte **Add Python to environment variables**, potvrďte **Install** a otevřete nové okno terminálu.

### 3. Chyba ve Windows PowerShellu: `Activate.ps1 cannot be loaded because running scripts is disabled`
- **Příčina:** Výchozí ochrana Windows PowerShellu blokuje spouštění nepodepsaných lokálních skriptů.
- **Řešení:** V PowerShellu spusťte `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, potvrďte `Y` a znovu spusťte `.\.venv\Scripts\Activate.ps1`.

### 4. Program běží stále v režimu `DEMO`, i když jsem zadal `AI_API_KEY`
- **Příčina:** Soubor s klíčem je pojmenovaný `.env.example` místo `.env`, nebo leží ve špatné složce, případně jste spustili příkaz s přepínačem `--demo`.
- **Řešení:** Zkontrolujte, že soubor existuje přesně na cestě `backend/.env` (nebo `.env` v kořeni projektu), řádek `AI_API_KEY=...` nemá kolem klíče uvozovky ani mezery a spouštíte `python -m kompas run-pipeline` (bez `--demo`).

### 5. Varování: `Zásah rozpočtové brzdy AI (BudgetExceededError)`
- **Příčina:** Odhadovaná útrata za tokeny v aktuálním měsíci dosáhla ochranného stropu `80.00 Kč`.
- **Řešení:** Spusťte `python -m kompas stats` pro kontrolu stavu. Jde o záměrnou ochranu vaší peněženky – existující ceníky dál fungují a 1. den dalšího měsíce se počítadlo automaticky vynuluje (případně lze strop upravit v `MAX_MONTHLY_ESTIMATED_CZK`).

### 6. Bílá prázdná obrazovka po otevření na GitHub Pages
- **Příčina:** Frontend byl sestaven s cestou `/` místo `/nazev-repozitare/` (typicky pokud jste v *Settings -> Pages* nechali *Deploy from a branch* místo *GitHub Actions*).
- **Řešení:** Otevřete na GitHubu **Settings -> Pages** a přepněte **Source** na **`GitHub Actions`**. Náš soubor `.github/workflows/deploy-pages.yml` si správnou cestu `VITE_BASE_PATH` spočítá automaticky.

### 7. Web některého řetězce při kontrole na GitHubu vrací `HTTP 403` nebo nenajde leták
- **Příčina:** Některé firewally (Cloudflare) blokují datová centra, ze kterých běží servery GitHub Actions.
- **Řešení:** Zapněte **Newsletter Email Bridge** podle **Kapitoly 5** výše. E-mailový odběr letáků funguje přes IMAP schránku a blokování webových IP adres se ho vůbec netýká.

### 8. Červený křížek v GitHub Actions u kroku `git push` (`Permission to ... denied to github-actions[bot]`)
- **Příčina:** Robot nemá povolený zápis nových ceníků do repozitáře.
- **Řešení:** Na GitHubu otevřete **Settings -> Actions -> General -> Workflow permissions**, přepněte na **Read and write permissions** a uložte tlačítkem **Save**.

### 9. Červený křížek v CI testech u `test_legal_compliance.py`
- **Příčina:** Do kódu, dokumentace nebo dat byl omylem vložen zakázaný hodnotící výraz, cizí adresa obrázku mimo `openfoodfacts.org` nebo soubor `.pdf`.
- **Řešení:** Přečtěte si výpis testu – přesně vypíše název souboru a důvod. Odstraňte soubor `.pdf` nebo nahraďte emotivní slovo neutrálním matematickým popisem.

### 10. Ruční leták ve složce `inbox_flyers/` se nepřiřadil ke správné cenové zóně
- **Příčina:** Název PDF souboru neobsahoval klíčové slovo řetězce nebo zóny.
- **Řešení:** Pojmenujte PDF soubor přesným prefixem zóny, např. `albert_supermarket_2026.pdf`, `billa_standard.pdf` nebo `kaufland_praha.pdf` (přehled zón najdete v `inbox_flyers/README.md`).

### 11. Na iPhonu nevidím volbu „Přidat na plochu“
- **Příčina:** Stránku máte otevřenou v vestavěném prohlížeči uvnitř jiné aplikace (např. po kliknutí na odkaz v Messengeru či e-mailu).
- **Řešení:** Zkopírujte adresu webu přímo do systémového prohlížeče **Safari**, klepněte dole na tlačítko **Sdílet** a zvolte **Přidat na plochu**.
