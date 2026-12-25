import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  Download,
  ExternalLink,
  Heart,
  Info,
  Scale,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AUTHOR_PROFILE } from '../constants/author';
import type { ApiMeta } from '../types';
import { formatCzk, formatDateShortCz } from '../utils/formatters';

export type LegalModalTab = 'methodology' | 'legal' | 'privacy';

interface LegalMethodologyModalProps {
  isOpen: boolean;
  initialTab: LegalModalTab;
  onClose: () => void;
  meta: ApiMeta | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  openFoodFactsEnabled: boolean;
  onSetOpenFoodFactsEnabled: (enabled: boolean) => void;
  onExportBackup: () => string;
  onImportBackup: (jsonText: string) => void;
  onWipeAllData: () => void;
}

export function LegalMethodologyModal({
  isOpen,
  initialTab,
  onClose,
  meta,
  darkMode,
  onToggleDarkMode,
  openFoodFactsEnabled,
  onSetOpenFoodFactsEnabled,
  onExportBackup,
  onImportBackup,
  onWipeAllData,
}: LegalMethodologyModalProps) {
  const [tab, setTab] = useState<LegalModalTab>(initialTab);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [activeInfoDrawer, setActiveInfoDrawer] = useState<
    'none' | 'about_me' | 'about_app'
  >('none');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setConfirmWipe(false);
    setImportMessage(null);
    setActiveInfoDrawer('none');
  }, [initialTab, isOpen]);

  if (!isOpen) return null;

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `cenovy-kompas-zaloha-${today}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportBackup(text);
    } catch (err: unknown) {
      setImportMessage(
        err instanceof Error ? err.message : 'Soubor se nepodařilo načíst.'
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Záhlaví */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2
            id="legal-modal-title"
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            Metodika výpočtu, právní informace a soukromí
          </h2>
          <button
            id="btn-close-legal-modal"
            type="button"
            onClick={onClose}
            aria-label="Zavřít informační okno"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Záložky */}
        <div className="flex border-b border-slate-200 bg-slate-50/70 px-5 dark:border-slate-800 dark:bg-slate-900/60">
          <button
            type="button"
            onClick={() => setTab('methodology')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
              tab === 'methodology'
                ? 'border-teal-700 text-teal-700 dark:border-teal-400 dark:text-teal-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Metodika ratingu</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('legal')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
              tab === 'legal'
                ? 'border-teal-700 text-teal-700 dark:border-teal-400 dark:text-teal-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>Právní výhrada</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
              tab === 'privacy'
                ? 'border-teal-700 text-teal-700 dark:border-teal-400 dark:text-teal-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Nastavení & Soukromí</span>
          </button>
        </div>

        {/* Obsah */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {tab === 'methodology' && (
            <div className="space-y-4">
              <p>
                <strong>Cenový Kompas</strong> hodnotí nabídky výhradně na základě
                historické matematiky přepočtených jednotkových cen (
                <code>Kč/kg</code>, <code>Kč/l</code>, <code>Kč/ks</code>). Přeškrtnuté
                orientační ceny ani procenta uváděná v letácích do výpočtu nikdy
                nevstupují.
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                <h3 className="mb-2 font-bold text-slate-900 dark:text-white">
                  Čtyři složky skóre (0–100 bodů)
                </h3>
                <ul className="list-disc space-y-1.5 pl-4">
                  <li>
                    <strong>Odchylka od 180denního mediánu (váha 45 %):</strong> Porovnává
                    aktuální jednotkovou cenu s časově váženým mediánem za posledních
                    180 dní v dané cenové zóně (35 % pod mediánem = 100 bodů).
                  </li>
                  <li>
                    <strong>Frekvence opakování za 26 týdnů (váha 25 %):</strong> Měří,
                    kolik týdnů z posledního půlroku byla v letáku stejná nebo nižší cena
                    (tolerance +3 %). Vzácná nabídka získává více bodů než cena opakovaná
                    každý druhý týden.
                  </li>
                  <li>
                    <strong>Roční historický percentil – 365 dní (váha 20 %):</strong>{' '}
                    Podíl historických záznamů za 12 měsíců, které měly vyšší jednotkovou
                    cenu. Při dosažení ročního minima se zobrazí štítek{' '}
                    <em>12M minimum</em>.
                  </li>
                  <li>
                    <strong>Srovnání napříč řetězci (váha 10 %):</strong> Porovnání s
                    mediánem aktuálních cen téhož produktu v ostatních sledovaných
                    řetězcích. Pokud produkt jinde aktuálně v nabídce není, zbylé 3 váhy
                    se proporcionálně přepočítají na součet 100 %.
                  </li>
                </ul>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <h4 className="font-bold text-slate-900 dark:text-white">
                    Ochranná brzda a minimum dat
                  </h4>
                  <p className="mt-1">
                    Pokud je dnešní cena rovna nebo vyšší než 180denní medián, celkové
                    skóre je zastropováno na max. <strong>35 bodů</strong>. Známka se
                    počítá až při alespoň 3 historických výskytech nebo 21 sledovaných
                    dnech.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <h4 className="font-bold text-slate-900 dark:text-white">
                    Detekce změny velikosti balení
                  </h4>
                  <p className="mt-1">
                    Systém automaticky upozorní, pokud se za posledních 365 dní zmenší
                    velikost balení alespoň o <strong>3 %</strong> a jednotková cena přitom
                    neklesne (zůstane na &ge; 99 % původní úrovně).
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <h4 className="mb-1.5 font-bold text-slate-900 dark:text-white">
                  Stupnice neutrálních známek
                </h4>
                <ul className="space-y-1">
                  <li>
                    <strong>A (80–100 b.):</strong> Historicky mimořádně výhodná cena
                  </li>
                  <li>
                    <strong>B (60–79 b.):</strong> Nadprůměrně výhodná cena oproti historii
                  </li>
                  <li>
                    <strong>C (35–59 b.):</strong> Často se opakující letáková cena
                  </li>
                  <li>
                    <strong>D (0–34 b.):</strong> Běžná nebo vyšší cena oproti 6měsíčnímu
                    mediánu
                  </li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'legal' && (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="font-bold">Informativní charakter údajů</p>
                <p className="mt-1">
                  Veškeré ceny, přepočty a hodnocení v aplikaci Cenový Kompas slouží
                  výhradně pro osobní spotřebitelskou orientaci. Automatizované čtení
                  letáků může obsahovat nepřesnosti –{' '}
                  <strong>rozhodující je vždy platná cenovka přímo na prodejně</strong>.
                </p>
              </div>

              <p>
                <strong>Nezávislost a ochranné známky:</strong> Cenový Kompas je
                nezávislý, nekomerční open-source projekt (licence MIT) bez reklam,
                prodeje dat a affiliate odkazů. Projekt není spojen s žádným obchodním
                řetězcem. Textové názvy obchodů (Albert, Lidl, Kaufland, Penny, Billa) a
                jejich věrnostních programů jsou použity výhradně v informačním
                (nominativním) významu pro orientaci spotřebitele; aplikace nepoužívá
                žádná loga třetích stran.
              </p>

              <p>
                <strong>Autorské právo a pravidlo Zero-Retention:</strong> Aplikace
                neukládá ani nezobrazuje soubory PDF letáků, reklamní grafiku ani
                fotografie z letáků. Zpracovávány jsou pouze prosté faktické údaje (název
                zboží, velikost balení, cena a doba platnosti).
              </p>

              <p>
                <strong>Oprava dat / Notice &amp; Takedown:</strong> Narazíte-li na
                chybně načtený údaj nebo máte-li právní podnět, využijte v GitHub
                repozitáři projektu formulář{' '}
                <em>Issues &rarr; Oprava dat / Notice &amp; Takedown</em>. Správce podnět
                bezodkladně prověří.
              </p>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Upozornění: Tyto informace nepředstavují formální právní poradenství.
                Software je poskytován „tak, jak stojí a leží“, bez záruk jakéhokoliv
                druhu.
              </p>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4">
              {/* Stav kontroly letáků a rozpočtové brzdy */}
              {meta && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
                  <h3 className="font-bold text-slate-900 dark:text-white">
                    Stav dat a automatické kontroly letáků
                  </h3>
                  <p className="mt-1">
                    Datum přehledu: <strong>{formatDateShortCz(meta.as_of_date)}</strong> ·
                    Režim:{' '}
                    <strong>
                      {meta.data_mode === 'demo'
                        ? 'Syntetická demo data (0 Kč)'
                        : 'Produkční letáky'}
                    </strong>{' '}
                    · Aktivních nabídek: <strong>{meta.active_offers_count}</strong>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Rozpočtová pojistka AI ({meta.budget_month_key}): vyčerpáno{' '}
                    {formatCzk(meta.budget_spent_czk)} z měsíčního stropu{' '}
                    {formatCzk(meta.budget_limit_czk)}.
                  </p>
                </div>
              )}

              {/* Přepínače vzhledu a Open Food Facts */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      Tmavý režim zobrazení
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Šetří zrak při večerním prohlížení na telefonu.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={darkMode}
                    onClick={onToggleDarkMode}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      darkMode
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {darkMode ? 'Zapnuto' : 'Vypnuto'}
                  </button>
                </div>

                <hr className="border-slate-100 dark:border-slate-800" />

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      Ilustrační fotografie z Open Food Facts (Opt-in)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Výchozí: VYPNUTO (používají se vlastní vektorové ikony). Po zapnutí
                      prohlížeč načítá otevřené fotografie podle EAN z{' '}
                      <code>world.openfoodfacts.org</code> pod licencí{' '}
                      <strong>ODbL / CC-BY-SA 3.0</strong>.
                    </p>
                  </div>
                  <button
                    id="btn-toggle-openfoodfacts"
                    type="button"
                    role="switch"
                    aria-checked={openFoodFactsEnabled}
                    onClick={() => onSetOpenFoodFactsEnabled(!openFoodFactsEnabled)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      openFoodFactsEnabled
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {openFoodFactsEnabled ? 'Zapnuto' : 'Vypnuto'}
                  </button>
                </div>
              </div>

              {/* GDPR & Soukromí */}
              <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                <h3 className="font-bold text-slate-900 dark:text-white">
                  Nulový sběr osobních údajů (GDPR)
                </h3>
                <p className="mt-1">
                  Aplikace nevyžaduje registraci, nepoužívá analytické skripty ani
                  sledovací cookies. Vaše vybrané prodejny, hlídací seznam i nastavení jsou
                  uloženy <strong>výhradně v paměti vašeho zařízení</strong> (
                  <code>localStorage</code>). Statický hosting (GitHub Pages) zpracovává
                  pouze běžné technické síťové požadavky nutné k doručení stránky.
                </p>

                {/* Záloha, obnovení a smazání */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Exportovat nastavení (JSON)</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Importovat zálohu</span>
                  </button>

                  {!confirmWipe ? (
                    <button
                      type="button"
                      onClick={() => setConfirmWipe(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Smazat všechna moje data</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onWipeAllData}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Potvrdit trvalé smazání z prohlížeče</span>
                    </button>
                  )}
                </div>

                {importMessage && (
                  <p className="mt-2 text-xs font-semibold text-rose-700 dark:text-rose-400">
                    {importMessage}
                  </p>
                )}
              </div>

              {/* Malá tlačítka "O mně" a "O aplikaci" (včetně transparentních nákladů na provoz) */}
              <div className="pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    id="btn-toggle-about-me"
                    type="button"
                    aria-expanded={activeInfoDrawer === 'about_me'}
                    onClick={() =>
                      setActiveInfoDrawer((prev) =>
                        prev === 'about_me' ? 'none' : 'about_me'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      activeInfoDrawer === 'about_me'
                        ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-600 hover:text-teal-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-teal-500 dark:hover:text-teal-400'
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>O mně</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-200 ${
                        activeInfoDrawer === 'about_me' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <button
                    id="btn-toggle-about-app"
                    type="button"
                    aria-expanded={activeInfoDrawer === 'about_app'}
                    onClick={() =>
                      setActiveInfoDrawer((prev) =>
                        prev === 'about_app' ? 'none' : 'about_app'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      activeInfoDrawer === 'about_app'
                        ? 'border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-300'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-600 hover:text-teal-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300 dark:hover:border-teal-500 dark:hover:text-teal-400'
                    }`}
                  >
                    <Info className="h-3.5 w-3.5" />
                    <span>O aplikaci</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-200 ${
                        activeInfoDrawer === 'about_app' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {activeInfoDrawer === 'about_me' && (
                  <div className="mt-2.5 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        {AUTHOR_PROFILE.name}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {AUTHOR_PROFILE.bio}
                      </p>
                      {AUTHOR_PROFILE.funFact.trim() !== '' && (
                        <p className="mt-1.5 text-xs text-slate-700 dark:text-slate-200">
                          <span className="font-semibold text-teal-700 dark:text-teal-400">
                            Fun fact:
                          </span>{' '}
                          {AUTHOR_PROFILE.funFact}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {AUTHOR_PROFILE.liberapayUrl.trim() !== '' && (
                        <a
                          href={AUTHOR_PROFILE.liberapayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
                        >
                          <Heart className="h-3.5 w-3.5 fill-current" />
                          <span>{AUTHOR_PROFILE.liberapayLabel}</span>
                          <ExternalLink className="h-3 w-3 opacity-80" />
                        </a>
                      )}

                      {AUTHOR_PROFILE.links.map((item) => (
                        <a
                          key={item.url + item.label}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-600 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500"
                        >
                          <span>{item.label}</span>
                          <ExternalLink className="h-3 w-3 text-slate-400" />
                        </a>
                      ))}
                    </div>

                    <div className="space-y-1">
                      {AUTHOR_PROFILE.liberapayUrl.trim() !== '' && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Dobrovolná podpora přes Liberapay je zcela nepovinná – aplikace je
                          a vždy zůstane zdarma, open-source a bez reklam. Za jakoukoli
                          podporu ale moc děkuju!
                        </p>
                      )}
                      {AUTHOR_PROFILE.smallNote.trim() !== '' && (
                        <p className="text-[10px] tracking-wide text-slate-400 dark:text-slate-500">
                          {AUTHOR_PROFILE.smallNote}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {activeInfoDrawer === 'about_app' && (
                  <div className="mt-2.5 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        Cenový Kompas · Transparentní provoz
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        Nekomerční open-source PWA bez reklam a bez sledování. 2× denně
                        automaticky kontroluje letáky 5 českých řetězců, čte je přes
                        Vision AI (bez ukládání PDF) a před zveřejněním vše ověřuje
                        5fázovou kontrolou kvality.
                      </p>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          Servery a hosting
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          0 Kč / měsíc
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          GitHub Pages + GitHub Actions
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          AI čtení letáků ({meta?.budget_month_key ?? 'tento měsíc'})
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                          {meta ? formatCzk(meta.budget_spent_czk) : '—'}
                          <span className="ml-1 text-xs font-normal text-slate-500">
                            / strop {meta ? formatCzk(meta.budget_limit_czk) : '80 Kč'}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Ceníkový odhad Gemini Flash-Lite (0 Kč při beze změn)
                        </p>
                      </div>
                    </div>

                    {meta && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Aktuálně v aplikaci:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {meta.active_offers_count}
                        </strong>{' '}
                        aktivních nabídek ·{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {meta.products_count}
                        </strong>{' '}
                        unikátních produktů ·{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {meta.chains_count}
                        </strong>{' '}
                        řetězců ({meta.branches_count} poboček).
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-700/70">
                      {AUTHOR_PROFILE.liberapayUrl.trim() !== '' && (
                        <a
                          href={AUTHOR_PROFILE.liberapayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
                        >
                          <Heart className="h-3.5 w-3.5 fill-current" />
                          <span>Přispět na provoz (Liberapay)</span>
                          <ExternalLink className="h-3 w-3 opacity-80" />
                        </a>
                      )}
                      <span className="text-[10px] tracking-wide text-slate-400 dark:text-slate-500">
                        Cenový Kompas v1.2.1 · by jhej106
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
