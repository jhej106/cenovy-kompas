# Lidský slovníček IT a datových pojmů (GLOSSARY)

Tento slovníček průběžně rozšiřujeme v každé fázi stavby **Cenového Kompasu**, abyste rozuměli každému slovu v kódu i dokumentaci bez předchozí znalosti programování.

---

## Fáze 1 – Základy projektu, Git, právo a struktura dat

### Git
- **Co to je jednou větou:** Chytrý „stroj času“ pro soubory na vašem počítači, který si pamatuje každou uloženou změnu a umožňuje se kdykoliv vrátit o krok zpět.
- **Kde to používáme v naší apce:** Hlídá historii celého zdrojového kódu i automaticky aktualizovaných cenových souborů.
- **Jednoduchý příklad:** Jako když píšete diplomku a místo souborů `verze1.docx`, `verze2_final.docx` máte jeden soubor, u kterého si můžete přetočit čas na libovolné pondělí.

### Repozitář (Repository / Repo)
- **Co to je jednou větou:** Hlavní složka celého projektu včetně všech podsložek, dokumentace a skryté historie změn v Gitu.
- **Kde to používáme v naší apce:** Celá kořenová složka `cenovy-kompas/` u vás na disku i její online kopie na GitHubu.
- **Jednoduchý příklad:** Šanon se všemi plány, smlouvami a účetnictvím k jednomu domu.

### Monorepo
- **Co to je jednou větou:** Uspořádání projektu, kdy v jednom společném repozitáři žije pohromadě datová část (`backend/`) i webová aplikace (`frontend/`).
- **Kde to používáme v naší apce:** Ve složce `cenovy-kompas/` máme vedle sebe Python skripty na čtení letáků i React aplikaci pro mobil a prohlížeč.
- **Jednoduchý příklad:** Dům, kde je v přízemí pekárna (`backend`) a hned v prvním patře prodejna pečiva (`frontend`) pod jednou střechou.

### Commit
- **Co to je jednou větou:** Jeden pojmenovaný záchytný bod (uložená kapitola změn) v historii Gitu.
- **Kde to používáme v naší apce:** Kdykoliv dokončíme novou funkci nebo automatický robot uloží čerstvě zkontrolované ceny z letáků, vytvoří nový commit.
- **Jednoduchý příklad:** Uložení pozice (*Save Game*) ve videohře s krátkou poznámkou „Přidáno 38 českých poboček“.

### `.gitignore`
- **Co to je jednou větou:** Seznam zakázaných souborů a složek, kterých si Git nesmí všímat a nikdy je nenahraje na internet.
- **Kde to používáme v naší apce:** V kořenovém souboru `.gitignore` jím tvrdě blokujeme nahrání vašeho tajného souboru `.env` s API klíčem i jakéhokoliv `.pdf` letáku.
- **Jednoduchý příklad:** Cedulka „Soukromé – nevynášet z bytu“ na šuplíku s klíči a doklady při stěhování.

### MIT licence
- **Co to je jednou větou:** Jedna z nejjednodušších a nejsvobodnějších open-source licencí na světě, která komukoliv dovoluje kód zdarma používat a upravovat, ale bez záruky autora.
- **Kde to používáme v naší apce:** V souboru `LICENSE`, aby byl Cenový Kompas 100% otevřený a právně srozumitelný.
- **Jednoduchý příklad:** Recept na bábovku vyvěšený na nástěnce se vzkazem: „Pečte si ji podle libosti, jen mi nechoďte reklamovat připálenou troubu.“

### API klíč (API Key)
- **Co to je jednou větou:** Dlouhé tajné heslo z písmen a číslic, kterým se náš program prokazuje službě umělé inteligence při čtení letáku.
- **Kde to používáme v naší apce:** V proměnné `AI_API_KEY` (uložené bezpečně v lokálním `.env` nebo v trezoru GitHub Secrets).
- **Jednoduchý příklad:** Předplacená čipová karta do kopírky – komu ji půjčíte, ten kopíruje na váš účet, proto ji nikdy nefotíte na internet.

### Cenová zóna (`price_zone`)
- **Co to je jednou větou:** Skupina poboček jednoho obchodního řetězce, pro které platí úplně stejný akční leták a stejné ceny.
- **Kde to používáme v naší apce:** V `chains_registry.py` mapujeme 38 konkrétních prodejen do 10 cenových zón (např. `albert_hypermarket` nebo `kaufland_morava`), abychom stejná data neukládali stokrát.
- **Jednoduchý příklad:** Tarifní pásmo MHD – 50 různých zastávek v centru Prahy spadá pod jedno společné pásmo `P`.

### Zero-Retention (Nulové uchovávání cizích souborů)
- **Co to je jednou větou:** Právní a technická zásada, při které program zpracuje vstupní soubor v dočasné paměti, vytáhne z něj jen holá fakta a původní soubor okamžitě smaže.
- **Kde to používáme v naší apce:** Při čtení PDF letáků – jakmile AI přečte název, gramáž a cenu v Kč, PDF i obrázky stránek se ihned nenávratně vymažou z disku.
- **Jednoduchý příklad:** Přečtete si na zastávce jízdní řád, zapíšete si do notýsku jen čas odjezdu `14:35` a samotnou vitrínu necháte na místě.

### Medián
- **Co to je jednou větou:** Prostřední hodnota v seřazené řadě čísel, kterou na rozdíl od běžného průměru nezkreslí jeden extrémní výkyv.
- **Kde to používáme v naší apce:** V metodice hodnocení (`METHODOLOGY.md`) porovnáváme dnešní cenu s půlročním mediánem cen (`median_180d`).
- **Jednoduchý příklad:** Když pět lidí v místnosti vydělává 30, 32, 35, 36 a 500 tisíc Kč, průměr je zavádějících 126 tisíc, ale medián (prostřední člověk) je realistických **35 tisíc Kč**.

### Percentil
- **Co to je jednou větou:** Číslo od 0 do 100 udávající, kolik procent historických záznamů překonala (v našem případě kolik procent historických cen bylo dražších než ta dnešní).
- **Kde to používáme v naší apce:** Třetí složka našeho ratingu (`percentile_score` s váhou 20 %) měří, jak si dnešní cena stojí vůči celému poslednímu roku.
- **Jednoduchý příklad:** Hodnota 95 bodů znamená, že v 95 % případů za poslední rok bylo toto zboží dražší než dnes.

### Shrinkflace
- **Co to je jednou větou:** Situace, kdy se zmenší hmotnost nebo objem balení výrobku, zatímco cena za balení zůstane podobná (takže cena za 1 kilogram či litr stoupne).
- **Kde to používáme v naší apce:** Automatický detektor sleduje, zda v posledních 365 dnech neklesla gramáž alespoň o 3 % bez odpovídajícího zlevnění jednotkové ceny.
- **Jednoduchý příklad:** Čokoláda stála 30 Kč za 100 g (300 Kč/kg) a nově stojí 30 Kč za 85 g (352,90 Kč/kg).

### PWA (Progressive Web App)
- **Co to je jednou větou:** Moderní webová stránka, kterou si můžete jedním klepnutím přidat na plochu telefonu jako běžnou aplikaci s ikonkou a offline podporou, bez stahování z App Storu či Google Play.
- **Kde to používáme v naší apce:** Celé uživatelské rozhraní ve složce `frontend/` stavíme jako mobilní PWA.
- **Jednoduchý příklad:** Webový jízdní řád, který si uložíte na plochu mobilu a otevře se vám přes celou obrazovku jako klasická apka.

### LocalStorage
- **Co to je jednou větou:** Malá soukromá paměť přímo uvnitř vašeho internetového prohlížeče, kam si web může uložit vaše předvolby, aniž by je posílal na cizí server.
- **Kde to používáme v naší apce:** Ukládáme do ní vaše vybrané pobočky, přepínač věrnostních karet a hlídací seznam (Watchlist), takže nepotřebujeme žádné přihlašování ani cookies.
- **Jednoduchý příklad:** Záložka vložená přímo do vaší papírové knihy doma na nočním stolku – víte o ní jen vy, ne knihkupectví.

### Pull Request (PR) a GitHub Issue
- **Co to je jednou větou:** *Issue* je veřejný lístek s nahlášením chyby či nápadem, zatímco *Pull Request* je konkrétní návrh úpravy kódu připravený ke kontrole a začlenění do projektu.
- **Kde to používáme v naší apce:** Ve složce `.github/` pro ně máme připravené české šablony s automatickým kontrolním seznamem.
- **Jednoduchý příklad:** *Issue* je lístek v knize přání „Chybí pobočka v Liberci“, *Pull Request* je hotový dopsaný řádek s adresou pobočky čekající na podpis vedoucího.

---

## Fáze 2 – Databáze SQLite, Delta ukládání, gramáže a shrinkflace

### SQLite
- **Co to je jednou větou:** Lehká a blesková databáze uložená v jediném souboru na disku, která nepotřebuje žádný běžící ani placený server v cloudu.
- **Kde to používáme v naší apce:** V modulu `backend/src/kompas/db.py` do ní ukládáme katalog produktů, historii cen, otisky zpracovaných letáků i účetní knihu AI rozpočtu.
- **Jednoduchý příklad:** Jako perfektně seřazený excelovský sešit se vzájemně propojenými listy, který ale zvládne statisíce řádků za zlomek sekundy.

### WAL (`Write-Ahead Logging`)
- **Co to je jednou větou:** Bezpečný režim zápisu v SQLite, kdy si databáze nové změny nejprve poznamená do vedlejšího deníčku a teprve pak je zapíše na ostro, takže se soubor nepoškodí ani při výpadku proudu.
- **Kde to používáme v naší apce:** Zapínáme ho automaticky při každém otevření databáze příkazem `PRAGMA journal_mode = WAL;`.
- **Jednoduchý příklad:** Účetní si novou platbu nejdřív zapíše tužkou na bloček a do hlavní knihy ji přepíše až ve chvíli, kdy sedí haléře na obou stranách.

### Delta ukládání (Run-Length Encoding cen)
- **Co to je jednou větou:** Úsporný způsob ukládání historie, při kterém neukládáme každý den nový řádek se stejnou cenou, ale jeden časový interval `od – do`, dokud se cena nezmění.
- **Kde to používáme v naší apce:** Ve funkci `upsert_price_event` v `db.py` – i když robot kontroluje letáky 2× denně, totožná cena nevytváří duplicity, pouze posune čas posledního ověření.
- **Jednoduchý příklad:** Místo sedmi lístků „Pondělí: máslo 49,90 Kč“, „Úterý: máslo 49,90 Kč“… máte v šanonu jediný lístek „Pondělí až Neděle: máslo 49,90 Kč“.

### Pydantic a JSON Schema
- **Co to je jednou větou:** Hlídač tvaru dat v Pythonu, který zkontroluje, že každé číslo je opravdu číslo, datum je datum a žádné povinné políčko nechybí.
- **Kde to používáme v naší apce:** V `backend/src/kompas/models.py` jím definujeme přesnou šablonu pro odpovědi umělé inteligence i záznamy v databázi.
- **Jednoduchý příklad:** Plastová vkládačka pro děti – čtvercovou kostku prostě neprostrčíte kulatým otvorem, takže se dovnitř nedostane chybný údaj.

### EAN (European Article Number)
- **Co to je jednou větou:** Unikátní 8místné nebo 13místné číslo pod čárovým kódem na obalu výrobku, které jednoznačně označuje konkrétní produkt u všech prodejců.
- **Kde to používáme v naší apce:** V `normalizer.py` má shoda EAN kódu nejvyšší prioritu při spojování stejného zboží napříč obchody (a volitelně slouží k načtení fotky z Open Food Facts).
- **Jednoduchý příklad:** Rodné číslo výrobku – stejné 250g Jihočeské máslo má v Albertu, Lidlu i Bille totožný čárový kód.

### Jednotková cena (`unit_price_czk`)
- **Co to je jednou větou:** Cena přepočtená na 1 celý kilogram, 1 litr nebo 1 kus, díky které lze férově porovnat malé 100g balení s velkým 500g balením.
- **Kde to používáme v naší apce:** Veškeré výpočty našeho ratingu, detekce shrinkflace i srovnání obchodů počítají s jednotkovou cenou.
- **Jednoduchý příklad:** Šunka za `24,90 Kč / 100 g` vypadá na první pohled levněji než balení `200 g za 44,90 Kč`, ale jednotková cena hned ukáže pravdu: `249,00 Kč/kg` oproti `224,50 Kč/kg`.

### Fuzzy párování (`Token-Sort Similarity`)
- **Co to je jednou větou:** Chytré porovnávání textů, které pozná stejný výrobek i tehdy, když má v různých letácích přeházený slovosled nebo jiný zápis mezer u gramáže.
- **Kde to používáme v naší apce:** Ve funkci `resolve_or_create_product` v `normalizer.py` (s prahem shody 88 % ve stejné kategorii), aby se *„Madeta Jihočeské máslo 250g“* a *„Jihočeské máslo 250 g“* spojily do jedné karty.
- **Jednoduchý příklad:** Člověk i náš algoritmus hned poznají, že „Máslo Jihočeské“ a „Jihočeské máslo“ je jedna a tatáž kostka v lednici.

### Karanténa (`quarantine_queue`)
- **Co to je jednou větou:** Bezpečná odkládací přihrádka v databázi, kam putují nejasné nebo podezřelé položky z letáků, aby se nikdy neukázaly uživatelům na webu.
- **Kde to používáme v naší apce:** V tabulce `quarantine_queue` v `db.py`, kam Quality Gate ukládá chybně přečtené cenovky (např. rozmazaný obrázek nebo nesmyslný skok ceny).
- **Jednoduchý příklad:** Košík „K ruční kontrole“ na třídicí lince v pekárně, kam automat odkloní nakřáplý rohlík, aby nešel do sáčku zákazníkovi.

---

## Fáze 3 – Vision AI čtení letáků, finanční brzda a adaptéry 5 řetězců

### Vision AI (Multimodální umělá inteligence)
- **Co to je jednou větou:** Moderní model umělé inteligence, který neumí číst jen obyčejný text, ale rozumí přímo obrázkům (fotkám stránek letáku) a přepíše z nich cenovky do čisté tabulky.
- **Kde to používáme v naší apce:** V `vision/flyer_parser.py` posíláme zmenšené obrázky stránek letáku do levného modelu (např. *Gemini Flash*), který vrátí strukturovaný JSON se zbožím a cenami.
- **Jednoduchý příklad:** Velmi pozorný brigádník, který si prohlédne stránku letáku, vynechá reklamní výkřiky i přeškrtnuté ceny a vypíše vám na čistý papír jen název, gramáž a skutečnou cenu u pokladny.

### Token
- **Co to je jednou větou:** Základní „stavební dílek“ (kousek slova nebo malý čtvereček obrázku), podle kterého poskytovatelé umělé inteligence počítají spotřebu a cenu dotazu.
- **Kde to používáme v naší apce:** V `vision/budget_guard.py` a tabulce `ai_budget_ledger` počítáme vstupní a výstupní tokeny každého dotazu a přepočítáváme je na haléře.
- **Jednoduchý příklad:** Impulzy na vodoměru nebo elektroměru – zmenšením obrázku stránky letáku na `1150 px` ušetříme tři čtvrtiny „vody“ při zachování ostrých cenovek.

### SHA-256 (Digitální otisk souboru)
- **Co to je jednou větou:** Matematický výpočet, který z libovolně velkého PDF souboru vyrobí unikátní 64znakový kód (otisk prstu) – pokud jsou dva soubory na bajt stejné, mají vždy úplně stejný otisk.
- **Kde to používáme v naší apce:** V tabulce `ingested_flyers` a v `adapters/kaufland.py`: díky němu nikdy nečteme stejný leták podruhé a shodný regionální leták pro Prahu i Moravu zaplatíme v AI jen jednou.
- **Jednoduchý příklad:** Otisk prstu u vstupních dveří – systém hned pozná „Tohohle člověka už jsem dneska zapsal, nemusím s ním znovu vyplňovat dotazník.“

### `ETag` a `If-Modified-Since` (`HTTP 304`)
- **Co to je jednou větou:** Chytrá vizitka souboru na webovém serveru, díky které se náš program nejprve zeptá *„Změnilo se něco od včerejška?“*, a pokud ne, server odpoví jen krátkým kódem `304 Not Modified` bez stahování dat.
- **Kde to používáme v naší apce:** V `adapters/base.py` při kontrolách letáků 2× denně – pokud nový leták nevyšel, kontrola skončí za desetinu sekundy s nulovou zátěží.
- **Jednoduchý příklad:** Zavoláte do trafiky: *„Už máte nové středeční noviny, nebo tam pořád leží ty pondělní?“* – a když řeknou „pořád pondělní“, nemusíte tam vůbec chodit.

### `robots.txt` (`RobotsGuard`)
- **Co to je jednou větou:** Veřejný textový soubor na začátku každého webu, kterým provozovatel stránky říká automatickým programům, do kterých složek smějí vstoupit a kam ne.
- **Kde to používáme v naší apce:** Třída `RobotsGuard` v `adapters/base.py` před každým dotazem zkontroluje `robots.txt` obchodníka a zakázané cesty slušně a bez obcházení přeskočí.
- **Jednoduchý příklad:** Cedulka „Zákaz vstupu mimo vyznačené stezky“ u vchodu do lesoparku.

### Rate-limiting (`PoliteRateLimiter`)
- **Co to je jednou větou:** Dobrovolné zpomalení automatických dotazů (vložení pauzy několika sekund), aby program nikdy nezatěžoval cizí webový server rychlým klikáním.
- **Kde to používáme v naší apce:** Třída `PoliteRateLimiter` v `adapters/base.py` vkládá mezi dotazy na stejný web pauzu minimálně 3 sekundy s malým náhodným rozptylem.
- **Jednoduchý příklad:** Slušné klepání na dveře s rozestupem místo zběsilého bušení desetkrát za vteřinu.

### IMAP (`Newsletter Bridge`)
- **Co to je jednou větou:** Standardní protokol pro bezpečné čtení e-mailové schránky z programu (stejný, jaký používá e-mailová aplikace ve vašem mobilu).
- **Kde to používáme v naší apce:** V `adapters/newsletter_bridge.py`, který umí vyzvednout oficiální letáky přímo z vaší vyhrazené e-mailové schránky přihlášené k odběru novinek obchodníků.
- **Jednoduchý příklad:** Poštovní schránka u domu, do které vám všech 5 obchodů samo hodí čerstvý leták hned v den vydání, takže nemusíte obcházet jejich výlohy.

---

## Fáze 4 – Pětifázový Quality Gate, Rating Engine, Exportér a CLI

### Circuit Breaker (Objemový jistič)
- **Co to je jednou větou:** Automatická pojistka, která zastaví import celého letáku, pokud se z něj podařilo přečíst podezřele málo položek (méně než 5 nebo o víc než polovinu méně než obvykle).
- **Kde to používáme v naší apce:** V 1. fázi kontroly kvality (`quality_gate/stage1_circuit.py`), aby poškozený leták nikdy nepřepsal uživatelům fungující nabídky prázdnou stránkou.
- **Jednoduchý příklad:** Elektrický jistič v bytě – když do zásuvky zapojíte vadný spotřebič, jistič okamžitě vyhodí jen ten jeden okruh, místo aby vyhořely rozvody v celém domě.

### AI Rozhodčí (`Batch AI Referee`)
- **Co to je jednou větou:** Druhá, kontrolní umělá inteligence, která dostane v jednom balíčku jen matematicky podezřelé položky a rozhodne, zda jde o skutečný výprodej, chybu čtení do karantény, nebo přehlédnuté balení (`100 g`).
- **Kde to používáme v naší apce:** Ve 4. fázi kontroly kvality (`quality_gate/stage4_ai_referee.py`), kde přitom má v kódu tvrdě zamčenou samotnou cenu, takže si ji nikdy nemůže vymyslet.
- **Jednoduchý příklad:** Videorozhodčí (VAR) ve fotbale – nezkoumá každou běžnou přihrávku, ale zasáhne jen u sporného momentu, na který ho upozornil pomezní rozhodčí.

### Staging a Atomický Swap
- **Co to je jednou větou:** Bezpečný postup publikování, kdy program nejprve připraví a zkontroluje všechny nové soubory ve vedlejší zkušební složce (`.staging/`) a teprve po 100% kontrole ji v jediné milisekundě vymění za ostrou složku (`v1/`).
- **Kde to používáme v naší apce:** V 5. fázi kontroly kvality (`quality_gate/stage5_staging.py`) při generování ceníkových JSON souborů pro webovou aplikaci.
- **Jednoduchý příklad:** V divadle kulisáci přestaví celou novou scénu za zataženou oponou a teprve když každá rekvizita stojí na svém místě, oponu zvednou.

### Rollback (Návrat do bezpečného stavu)
- **Co to je jednou větou:** Okamžité zrušení rozpracované aktualizace při zjištění chyby, díky kterému uživatelům beze změny dál běží poslední ověřená verze dat.
- **Kde to používáme v naší apce:** Jakmile ve Fázi 5 selže kontrola JSONu nebo právní filtr, zkušební složka `.staging/` se smaže a ostrá složka `api/v1/` zůstane netknutá.
- **Jednoduchý příklad:** Tlačítko „Zpět“ (*Ctrl+Z*), když se vám při psaní nepovede odstavec.

### Sanity Cap (Strop zdravého rozumu v ratingu)
- **Co to je jednou větou:** Matematická brzda, která nedovolí udělit vysokou známku (`A` ani `B`) žádnému zboží, jehož dnešní cena je stejná nebo vyšší než jeho vlastní půlroční medián.
- **Kde to používáme v naší apce:** V modulu `rating.py` zastropuje skóre na maximálně `35` bodů, i kdyby stejné zboží bylo ve vedlejším obchodě ještě dražší.
- **Jednoduchý příklad:** I když všichni spolužáci napsali písemku na pětku, za polovinu chyb nemůžete dostat jedničku s hvězdičkou.

### Legal Lint (`legal_guard.py`)
- **Co to je jednou větou:** Automatický právní skener, který před každým zveřejněním projde kód i data a shodí sestavení, pokud by objevil hodnotící či pomlouvačný výraz, cizí adresu obrázku mimo Open Food Facts nebo zapomenuté PDF.
- **Kde to používáme v naší apce:** V modulu `legal_guard.py`, ve Fázi 5 Quality Gate a v automatickém testu `test_legal_compliance.py`.
- **Jednoduchý příklad:** Detektor kovů na letišti, přes který musí projít každé zavazadlo ještě před nástupem do letadla.

### CLI (Command-Line Interface / Příkazová řádka)
- **Co to je jednou větou:** Ovládání programu pomocí jednoduchých textových povelů v terminálu (např. `run-pipeline` nebo `stats`) místo klikání myší.
- **Kde to používáme v naší apce:** V modulu `cli.py`, přes který program spouštíme jak my ručně na počítači, tak automatický robot 2× denně na GitHubu.
- **Jednoduchý příklad:** Rychlá hlasová nebo textová zkratka pro chytrého asistenta: řeknete jedno slovo `stats` a okamžitě dostanete přehled celé databáze.

---

## Fáze 5 – Frontend PWA, React komponenty, vyhledávání a schůdkové grafy

### React a Komponenta (`Component`)
- **Co to je jednou větou:** Knihovna pro stavbu webových rozhraní, ve které se stránka skládá ze samostatných znovupoužitelných stavebních kostek zvaných *komponenty* (např. hlavička, karta zboží nebo graf).
- **Kde to používáme v naší apce:** Ve složce `frontend/src/components/`, kde má každá obrazovka a prvek svůj přehledný soubor `.tsx`.
- **Jednoduchý příklad:** Stavebnice LEGO – jednou navrhnete kostičku „Karta produktu“ (`GroupedOfferCard.tsx`) a prohlížeč z ní pak vyskládá celý katalog nabídek.

### TypeScript (`tsc`)
- **Co to je jednou větou:** Nadstavba jazyka JavaScript, která před spuštěním aplikace přísně zkontroluje datové typy všech proměnných, aby se na obrazovce nikdy neobjevila neočekávaná chyba typu „sčítám text s číslem“.
- **Kde to používáme v naší apce:** Ve všech souborech `frontend/src/` se zapnutým nejpřísnějším režimem (`"strict": true` v `tsconfig.json`).
- **Jednoduchý příklad:** Elektrikářská zkoušečka a barevné značení zástrček ještě před zapnutím spotřebiče do sítě – hned upozorní, že kabel nesedí do zdířky.

### Vite
- **Co to je jednou větou:** Moderní a bleskurychlý sestavovací nástroj pro webové aplikace, který při vývoji okamžitě ukazuje změny v prohlížeči a před nasazením zabalí kód do malých optimalizovaných souborů.
- **Kde to používáme v naší apce:** Konfigurujeme ho v `frontend/vite.config.ts` a spouštíme příkazy `npm run dev` (vývoj) a `npm run build` (ostré sestavení).
- **Jednoduchý příklad:** Automatická balicí linka, která rozložený nábytek naskládá do plochých krabic, aby se rychle převážel po internetu.

### Tailwind CSS
- **Co to je jednou větou:** Systém drobných pojmenovaných stylovacích tříd (např. `rounded-2xl`, `bg-teal-700`, `dark:bg-slate-900`), kterými přímo u prvků nastavujeme vzhled pro mobil, počítač i tmavý režim.
- **Kde to používáme v naší apce:** Ve všech komponentách ve `frontend/src/components/` pro čistý vzhled bez reklamního vizuálního smogu.
- **Jednoduchý příklad:** Hotové samolepicí štítky s jasnými pokyny „zaoblené rohy“, „tučné písmo“, „tmavě modré pozadí v noci“.

### React Hook (`useSelectedBranches`, `useWatchlist`)
- **Co to je jednou větou:** Speciální funkce začínající slovem `use`, která propojuje vizuální komponentu s pamětí a stavem aplikace (např. se zvolenými pobočkami nebo zapnutým věrnostním režimem).
- **Kde to používáme v naší apce:** Ve složce `frontend/src/hooks/`, kde pět vlastních hooků hlídá a automaticky ukládá předvolby uživatele do `localStorage`.
- **Jednoduchý příklad:** Chytrý termostat na zdi – když na něm otočíte kolečkem „Mám věrnostní aplikace“, okamžitě přepočítá teplotu (ceny a známky) ve všech místnostech najednou.

### Service Worker (Offline mezipaměť PWA)
- **Co to je jednou větou:** Malý pomocník běžící na pozadí prohlížeče, který si ukládá staženou aplikaci a poslední otevřené ceníky do mezipaměti, takže apka funguje i v obchodě bez mobilního signálu.
- **Kde to používáme v naší apce:** Automaticky jej generuje plugin `vite-plugin-pwa` při sestavení a registruje `frontend/src/main.tsx`.
- **Jednoduchý příklad:** Kapesní poznámkový blok – než vejdete do podzemní prodejny bez signálu, máte už aktuální seznam slev uložený přímo v kapse.

### Fuse.js (Fuzzy vyhledávání v prohlížeči)
- **Co to je jednou větou:** Lehká vyhledávací knihovna běžící přímo v zařízení uživatele, která v kombinaci s odstraněním háčků a čárek najde hledané zboží i s drobným překlepem.
- **Kde to používáme v naší apce:** V `App.tsx` společně s funkcí `normalizeCzechSearch`, takže dotaz `jihoceske maslo` i `jihoceske mslo` okamžitě najde *Jihočeské máslo*.
- **Jednoduchý příklad:** Prodavač v lahůdkách, který vám rozumí, i když spěcháte a vyslovíte název sýra bez háčků.

### Apache ECharts a Schůdkový graf (`Step-Line Chart`)
- **Co to je jednou větou:** Grafická knihovna vykreslující cenovou historii jako vodorovné schody (`step: 'end'`), protože cena v letáku se nemění plynule každou hodinu, ale platí přesně na stejné hladině po celý týden a pak skokově přeskočí na novou cenu.
- **Kde to používáme v naší apce:** V komponentě `PriceStepChart.tsx` včetně přerušované čáry 180denního mediánu, bodů z účtenek a svislých značek změny velikosti balení.
- **Jednoduchý příklad:** Graf ceny jízdenky MHD – celý rok drží rovnou vodorovnou čáru a v den změny ceníku udělá kolmý schod, nikoliv šikmou rampu.

### Statické JSON API (`Static JSON API`)
- **Co to je jednou větou:** Způsob distribuce dat, kdy předpřipravené soubory `.json` leží na bezplatném statickém webu (GitHub Pages) a prohlížeč si stáhne pouze ceníky těch cenových zón, které si uživatel vybral.
- **Kde to používáme v naší apce:** Ve složce `frontend/public/api/v1/zones/{zone_id}/offers.json` načítané přes `fetchApiJson`.
- **Jednoduchý příklad:** Stojan s jízdními řády rozdělenými po jednotlivých linkách – vezmete si do ruky jen letáček své linky č. 9 místo tisícistránkové knihy celé republiky.

### Watchlist (Hlídací seznam s cílovou cenou)
- **Co to je jednou větou:** Váš soukromý seznam oblíbených potravin uložený v prohlížeči, u kterých si můžete nastavit vlastní limit v Kč a aplikace vás zvýrazněním upozorní, jakmile cena v některém z vašich obchodů klesne na tento limit nebo níže.
- **Kde to používáme v naší apce:** V komponentě `WatchlistView.tsx` a v detailu produktu (`ProductDetailModal.tsx`).
- **Jednoduchý příklad:** Poznámka na lednici „Koupit zrnkovou kávu do zásoby, až bude pod 250 Kč“.

---

## Fáze 6 – Automatizace 2× denně, GitHub Secrets a bezplatný provoz

### GitHub Actions
- **Co to je jednou větou:** Bezplatný automatický robot přímo na serverech GitHubu, který podle vašeho receptu v souboru `.yml` sám spouští testy, kontroluje letáky a sestavuje web, i když máte doma vypnutý počítač.
- **Kde to používáme v naší apce:** Ve třech souborech ve složce `.github/workflows/` (`ci.yml`, `flyer-check-twice-daily.yml` a `deploy-pages.yml`).
- **Jednoduchý příklad:** Noční automatická myčka nádobí s časovačem – večer ji naplníte instrukcemi a ona sama potichu umyje a vysuší nádobí, zatímco spíte.

### Cron (`cron: "30 4,14 * * *"`)
- **Co to je jednou větou:** Klasický pětisloupcový zápis budíku na serverech (minuta, hodina, den v měsíci, měsíc, den v týdnu), který určuje, kdy přesně se má automatický úkol spustit.
- **Kde to používáme v naší apce:** V `flyer-check-twice-daily.yml`, kde zápis `"30 4,14 * * *"` probouzí kontrolu letáků každý den v `04:30` a `14:30` světového času UTC (tedy ráno a odpoledne českého času).
- **Jednoduchý příklad:** Digitální spínací zásuvka nastavená tak, aby zalila zahradu každé ráno v půl šesté a odpoledne v půl čtvrté.

### GitHub Secrets (Šifrovaný trezor tajemství)
- **Co to je jednou větou:** Zabezpečený šifrovaný trezor v nastavení vašeho GitHub repozitáře, kam uložíte tajná hesla a API klíče, aby je mohl použít automatický robot při běhu, ale nikdo cizí na internetu je nikdy neuvidí.
- **Kde to používáme v naší apce:** Ukládáme do něj `AI_API_KEY` a volitelně přihlašovací údaje letákové schránky (`NEWSLETTER_IMAP_HOST`, `NEWSLETTER_IMAP_USER`, `NEWSLETTER_IMAP_PASS`).
- **Jednoduchý příklad:** Bankovní trezor, ze kterého automat vydá klíč jen vašemu ověřenému poslíčkovi na dobu jednoho nákupu a v účetním výpisu místo čísla karty vytiskne jen hvězdičky `***`.

### GitHub Pages
- **Co to je jednou větou:** Bezplatný a spolehlivý webový hosting od GitHubu pro statické stránky a webové aplikace, na kterém běží naše PWA na veřejné HTTPS adrese za 0 Kč měsíčně.
- **Kde to používáme v naší apce:** Workflow `deploy-pages.yml` na něj automaticky nahrává sestavenou složku `frontend/dist/` včetně ceníkových JSONů.
- **Jednoduchý příklad:** Bezplatná veřejná vývěsní skříňka na náměstí s vaší vlastní adresou, kam robot dvakrát denně vyvěsí čerstvě zkontrolovaný přehled cen.

### CI (`Continuous Integration` / Průběžná kontrola)
- **Co to je jednou větou:** Automatická brána kvality, která při každé úpravě kódu spustí všechny testy, typovou kontrolu i právní skener, aby se do hlavní větve nikdy nedostala chyba.
- **Kde to používáme v naší apce:** V souboru `.github/workflows/ci.yml`, který kontroluje Python (`ruff`, `pytest`), TypeScript (`tsc --noEmit`), sestavení PWA i pravidlo Zero-Retention (žádné PDF).
- **Jednoduchý příklad:** Technická kontrola před výjezdem vlaku z depa – dokud nesvítí všechna kontrolní světla zeleně, výhybka vlak na trať nepustí.

### Virtuální prostředí (`.venv`)
- **Co to je jednou větou:** Samostatná izolovaná složka s Pythonem a nainstalovanými knihovnami přímo uvnitř vašeho projektu, aby se verze balíčků nikdy nepohádaly s jinými programy v počítači.
- **Kde to používáme v naší apce:** Při lokálním spuštění na vašem počítači podle návodu v `docs/SETUP_FOR_BEGINNERS.md` (`python -m venv .venv`).
- **Jednoduchý příklad:** Vlastní oddělený kufřík s nářadím jen pro vaše jízdní kolo, aby se vám klíče nepomíchaly s nářadím na opravu vodovodu.
