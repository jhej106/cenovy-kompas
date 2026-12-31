import { ArrowLeft, ArrowUpRight, Check, ChevronDown } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { triggerHaptic } from '../utils/tactile';
import { SmoothAccordion } from './MotionPrimitives';

interface RoadmapPageProps {
  onBack: () => void;
}

interface RoadmapMilestone {
  version: string;
  title: string;
  cost: string;
  highlight?: boolean;
  summary?: string;
  items: string[];
}

const ROADMAP_CONTENT = {
  cs: {
    backBtn: 'Zpět na nabídky',
    eyebrow: 'Stav projektu · V2',
    heading: 'Stav a historie projektu',
    subtitle:
      'Minimalistický, nekomerční nástroj pro čistá matematická fakta o cenách potravin. Bez účtů, bez vizuálního smogu a s provozem serverů za 0 Kč.',
    githubLink: 'docs/ROADMAP.md',
    sectionNext: 'Aktuální stav',
    statusBadge: 'Funkčně dokončeno (V2) · Automatický provoz 2× denně',
    allShippedNote:
      'Cenový Kompas splnil svůj cíl. Rozhraní i funkce považujeme za hotové a nebudeme je uměle nafukovat. Projekt běží v aktivním denním provozu: 2× denně čte nové letáky 6 řetězců, zpřesňuje cenovou historii a dostává servisní údržbu adaptérů i opravy nahlášených chyb.',
    nextTag: 'Příští verze',
    plannedTag: 'V plánu',
    sectionShipped: 'Vydané verze',
    shippedCountSuffix: 'milníků',
    showOlderBtn: 'Zobrazit starší verze ({count})',
    hideOlderBtn: 'Skrýt starší verze',
    sectionSomeday: 'Možná časem',
    sectionNever: 'Co sem záměrně nedáme',
    planned: [] as RoadmapMilestone[],
    done: [
      {
        version: 'V2',
        title: 'Kompletní rework UI – Tactile Nordic Graphite',
        cost: '0 Kč',
        items: [
          'Content-first mobilní rozvržení a fyzikální mikrointerakce (60 FPS na GPU, 0 kB animačních knihoven): squish přepínače, živý dvouvrstvý SVG Liquid Fill, Mexická vlna u řetězců a kategorií, 3D Card Flip + Parallax Tilt, vlastní CustomSelect (bez nativních dropdownů), slingshot slider, gesture bottom sheet, haptika a prefers-reduced-motion; dále Pure Black AMOLED režim, 6M Price Range Bar, oddělené křivky více velikostí balení s označením nejvýhodnější varianty a přesun GitHub projektu do O aplikaci.',
        ],
      },
      {
        version: 'v1.9',
        title: 'Matcher v3 – přesnější párování produktů',
        cost: '0 Kč',
        items: [
          'Tvrdá zeď značek a izolace privátních řad, rozlišení variant (druhy masa, klobás, příchutě, stupně piva, káva, 5l sudy, kombo nabídky, vrstvy papíru), oprava metráže rolí (16x18 m → 16 ks), sjednocení Fáze 3 Quality Gate a zpětné vyčištění databáze bez volání AI.',
        ],
      },
      {
        version: 'v1.8',
        title: 'Rozšíření o další český řetězec: Globus',
        cost: '~ +5 až +8 Kč/měs.',
        items: [
          'Šestý český řetězec (GL, #ea580c) se 16 hypermarkety, věrnostním programem Můj Globus, čtením hlavního potravinového letáku přes Cloudflare CDN (offer_etag deduplikace), respektováním robots.txt a pravidlem Zero-Retention.',
        ],
      },
      {
        version: 'v1.7.3',
        title: 'Věrnostní štítek u ceny & oprava legendy grafu',
        cost: '0 Kč',
        items: [
          'Přesun štítku věrnostního programu vedle jednotkové ceny (bez roztahování karet na mobilu) a responzivní HTML legenda nad plátnem grafu včetně čitelného popisku 180d mediánu.',
        ],
      },
      {
        version: 'v1.7.2',
        title: 'Minimalistické černobílé logo, favicon & PWA ikony',
        cost: '0 Kč',
        items: [
          'Vlastní geometrický znak kompasu tvořící „C“, vektorové SVG i ostré PNG ikony včetně Android maskable a iOS apple-touch-icon.',
        ],
      },
      {
        version: 'v1.7.1',
        title: 'Mobilní doladění (360 px)',
        cost: '0 Kč',
        items: [
          'Oprava oříznutí názvu a zalamování hlavičky, řazení bez přetékání a automatické doscrollování aktivní kategorie na úzkých displejích.',
        ],
      },
      {
        version: 'v1.7.0',
        title: 'Nordic Graphite rework UI & každodenní komfort',
        cost: '0 Kč',
        items: [
          'Kompletní monochromatický design Nordic Graphite s autentickými barvami řetězců, přepínač Karty ↔ Řádky, tiché skrytí kategorií, mobilní bottom sheet a klávesové zkratky (/ a Esc).',
        ],
      },
      {
        version: 'v1.6.1',
        title: 'Sleek redesign roadmapy & plán UI reworku',
        cost: '0 Kč',
        items: [
          'Čistší redakční časová osa bez zbytečných krabiček a doplnění kompletního reworku UI do verze v1.7.',
        ],
      },
      {
        version: 'v1.6',
        title: 'Transparentní statistiky, běžné ceny & hlášení chyb',
        cost: '0 Kč',
        items: [
          'Rozbalovací statistiky v O aplikaci (měsíční AI náklady, letáky, Quality Gate a čerstvost všech 5 řetězců), předvyplněné hlášení chyb a šablona běžných cen.',
        ],
      },
      {
        version: 'v1.5',
        title: 'Výběr poboček podle měst, Matcher v2 & offline režim',
        cost: '0 Kč',
        items: [
          'Výběr prodejen po městech bez scrollování (čipy měst + Moje vybrané), přesnější párování produktů napříč řetězci a tichý offline režim pro supermarkety.',
        ],
      },
      {
        version: 'v1.4.1',
        title: 'Podstránka Roadmapa přímo v aplikaci',
        cost: '0 Kč',
        items: [
          'Veřejný plán rozvoje v CZ i EN přímo v aplikaci (?view=roadmap).',
        ],
      },
      {
        version: 'v1.4',
        title: 'Deep-link sdílení, Watchlist notifikace & 21 měst',
        cost: '0 Kč',
        items: [
          'Sdílení produktu jedním klikem, horní banner + lokální PWA notifikace a 101 poboček s lokálním GPS hledáním.',
        ],
      },
      {
        version: 'v1.3',
        title: 'Dvojjazyčné rozhraní CZ / EN',
        cost: '0 Kč',
        items: [
          'Kompletní přepínač češtiny a angličtiny bez externích knihoven.',
        ],
      },
      {
        version: 'v1.2.1',
        title: 'Oprava multipacků a rozsahových balení',
        cost: '0 Kč',
        items: [
          'Přesné jednotkové ceny u uzavřených balení nanuků, kapsiček a nápojů.',
        ],
      },
      {
        version: 'v1.0 – v1.2',
        title: '5 českých řetězců, pokročilé filtry & EN dokumentace',
        cost: '0 Kč servery',
        items: [
          'Albert, Lidl, Kaufland, Penny a Billa 2× denně přes Vision AI + 5fázový Quality Gate, podkategorie, schůdkové grafy a Rating A–D.',
        ],
      },
    ] as RoadmapMilestone[],
    someday: [
      'Nenápadné štítky „Končí zítra“ a náhled nadcházejících letáků – jen bez zahlcení karet.',
      'Export historie cen produktu do CSV schovaný uvnitř matematického rozboru.',
    ],
    never: [
      'Žádná AI, chatboti ani „chytré“ našeptávače uvnitř aplikace.',
      'Žádné nákupní seznamy ani plánovače košíků.',
      'Žádné účty, reklamy, sledovací cookies ani placené servery.',
      'Bez řetězce Tesco.',
    ],
  },

  en: {
    backBtn: 'Back to deals',
    eyebrow: 'Project status · V2',
    heading: 'Project status & history',
    subtitle:
      'A minimalist, non-commercial tool for pure mathematical grocery price facts. Zero accounts, zero visual clutter, and 0 CZK server costs.',
    githubLink: 'docs/ROADMAP.md',
    sectionNext: 'Current status',
    statusBadge: 'Feature-complete (V2) · Automated twice-daily operation',
    allShippedNote:
      'Cenový Kompas has reached its goal. The interface and feature set are considered complete and will not be bloated with unnecessary extras. The project runs in active daily operation: reading flyers across 6 chains twice a day, refining price history, and receiving adapter maintenance and bug fixes.',
    nextTag: 'Next release',
    plannedTag: 'Planned',
    sectionShipped: 'Shipped',
    shippedCountSuffix: 'releases',
    showOlderBtn: 'Show earlier releases ({count})',
    hideOlderBtn: 'Hide earlier releases',
    sectionSomeday: 'Someday, maybe',
    sectionNever: 'Firmly out of scope',
    planned: [] as RoadmapMilestone[],
    done: [
      {
        version: 'V2',
        title: 'Complete UI rework – Tactile Nordic Graphite',
        cost: '0 CZK',
        items: [
          'Content-first mobile layout and GPU microinteractions (60 FPS, 0 kB motion dependencies): squish toggles, dual-wave SVG Liquid Fill, Mexican Wave across store & category pills, 3D Card Flip + Parallax Tilt, CustomSelect (replacing native dropdowns), slingshot slider, gesture bottom sheet, haptics, and prefers-reduced-motion; plus Pure Black AMOLED mode, 6M Price Range Bar, separate multi-size chart lines with best-value variant callout, and Project GitHub moved to About app.',
        ],
      },
      {
        version: 'v1.9',
        title: 'Matcher v3 – higher-precision product matching',
        cost: '0 CZK',
        items: [
          'Strict brand wall and private-label isolation, variant awareness (meat cuts, sausages, flavors, beer degrees, coffee forms, 5L kegs, multi-brand combos, paper ply), roll-meter pack fix (16x18 m → 16 pcs), unified Stage 3 Quality Gate, and zero-cost database cleanup.',
        ],
      },
      {
        version: 'v1.8',
        title: 'Adding a 6th Czech chain: Globus',
        cost: '~ +5 to +8 CZK/mo',
        items: [
          'Sixth Czech chain (GL, #ea580c) with 16 hypermarkets, Můj Globus loyalty prices, Cloudflare CDN main food flyer parsing (offer_etag deduplication), robots.txt compliance, and Zero-Retention processing.',
        ],
      },
      {
        version: 'v1.7.3',
        title: 'Loyalty chip next to price & chart legend fix',
        cost: '0 CZK',
        items: [
          'Moved loyalty program label into a compact chip beside unit price (preventing mobile card overflow) and moved the chart legend into responsive HTML above the canvas with a readable 180d median label.',
        ],
      },
      {
        version: 'v1.7.2',
        title: 'Minimalist monochrome logo, favicon & PWA icons',
        cost: '0 CZK',
        items: [
          'Custom geometric compass-C mark, crisp SVG and PNG icons including Android maskable and iOS apple-touch-icon.',
        ],
      },
      {
        version: 'v1.7.1',
        title: 'Mobile layout polish (360 px)',
        cost: '0 CZK',
        items: [
          'Fixed header title truncation and button wrapping, sort dropdown overflow, and auto-scrolling active category chips on narrow phones.',
        ],
      },
      {
        version: 'v1.7.0',
        title: 'Nordic Graphite UI rework & everyday comfort',
        cost: '0 CZK',
        items: [
          'Complete monochrome Nordic Graphite design with authentic store-color initials badges, Cards ↔ Rows switch, quiet hidden categories, mobile bottom sheet, and keyboard shortcuts (/ and Esc).',
        ],
      },
      {
        version: 'v1.6.1',
        title: 'Sleek roadmap redesign & v1.7 UI rework plan',
        cost: '0 CZK',
        items: [
          'Cleaner editorial timeline without heavy card boxes, plus the full v1.7 UI rework direction.',
        ],
      },
      {
        version: 'v1.6',
        title: 'Transparency stats, regular shelf prices & error reports',
        cost: '0 CZK',
        items: [
          'Collapsible stats in About app (monthly AI spend, flyers, Quality Gate, freshness of all 5 chains), pre-filled error reports, and community shelf-price template.',
        ],
      },
      {
        version: 'v1.5',
        title: 'City-first branch picker, Matcher v2 & offline store mode',
        cost: '0 CZK',
        items: [
          'No-scroll city-first branch selector (city chips + My selected), smarter cross-chain matching, and quiet offline supermarket mode.',
        ],
      },
      {
        version: 'v1.4.1',
        title: 'In-app Project Roadmap subpage',
        cost: '0 CZK',
        items: [
          'Bilingual public roadmap built directly into the app (?view=roadmap).',
        ],
      },
      {
        version: 'v1.4',
        title: 'Deep-link sharing, Watchlist alerts & 21 Czech cities',
        cost: '0 CZK',
        items: [
          'One-tap product sharing, price-drop banner + local PWA notifications, and 101 branches with local GPS lookup.',
        ],
      },
      {
        version: 'v1.3',
        title: 'Built-in CZ / EN language switcher',
        cost: '0 CZK',
        items: [
          'Zero-dependency bilingual UI keeping Czech product names intact.',
        ],
      },
      {
        version: 'v1.2.1',
        title: 'Multipack & range-pack unit price fix',
        cost: '0 CZK',
        items: [
          'Accurate unit pricing for closed popsicle, pet-food, and beverage multipacks.',
        ],
      },
      {
        version: 'v1.0 – v1.2',
        title: '5 Czech chains, advanced filters & EN docs',
        cost: '0 CZK servers',
        items: [
          'Albert, Lidl, Kaufland, Penny, and Billa checked twice daily via Vision AI + 5-stage Quality Gate, subcategories, step-line charts, and A–D ratings.',
        ],
      },
    ] as RoadmapMilestone[],
    someday: [
      'Subtle "Ends tomorrow" hints and upcoming flyer preview — only if cards stay clean.',
      'CSV price-history export tucked inside the expanded rating breakdown.',
    ],
    never: [
      'No AI assistants, chatbots, or gimmicks inside the user-facing app.',
      'No shopping lists or basket planners.',
      'No user accounts, ads, tracking cookies, or paid servers.',
      'No Tesco integration.',
    ],
  },
} as const;

export function RoadmapPage({ onBack }: RoadmapPageProps) {
  const { lang } = useI18n();
  const c = ROADMAP_CONTENT[lang];
  const [showAllShipped, setShowAllShipped] = useState(false);

  const recentDone = c.done.slice(0, 4);
  const olderDone = c.done.slice(4);

  const renderMilestoneRow = (m: RoadmapMilestone, idx: number) => (
    <div
      key={m.version}
      style={idx < 8 ? ({ '--stagger-idx': idx } as CSSProperties) : undefined}
      className={`grid gap-1.5 py-3.5 sm:grid-cols-[88px_1fr] sm:gap-4 ${
        idx < 8 ? 'v2-stagger-in' : ''
      }`}
    >
      <div className="flex items-center gap-1.5 sm:items-start sm:pt-0.5">
        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span className="font-mono text-xs font-semibold text-neutral-800 dark:text-neutral-200">
          {m.version}
        </span>
      </div>
      <div className="min-w-0 space-y-1">
        <h4 className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
          {m.title}
        </h4>
        <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          {m.items[0]}
        </p>
      </div>
    </div>
  );

  return (
    <section
      aria-label={c.heading}
      className="mx-auto max-w-3xl space-y-10 pb-8 pt-1"
    >
      {/* Otevřená redakční hlavička */}
      <header className="space-y-5 border-b border-neutral-200/90 pb-7 dark:border-neutral-800/90">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            id="btn-roadmap-back"
            type="button"
            onClick={() => {
              triggerHaptic(5);
              onBack();
            }}
            className="tactile-press group inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>{c.backBtn}</span>
          </button>

          <a
            href="https://github.com/jhej106/cenovy-kompas/blob/main/docs/ROADMAP.md"
            target="_blank"
            rel="noopener noreferrer"
            className="v2-hover-underline inline-flex min-h-[36px] items-center gap-1 font-mono text-[11px] text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            <span>{c.githubLink}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="space-y-2">
          <p className="font-mono text-[11px] font-medium uppercase tracking-widest text-neutral-900 dark:text-neutral-100">
            {c.eyebrow}
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
            {c.heading}
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
            {c.subtitle}
          </p>
        </div>
      </header>

      {/* Aktuální stav */}
      <div className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-neutral-600 dark:text-neutral-400">
          {c.sectionNext}
        </h3>

        {c.planned.length === 0 ? (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3.5 text-xs text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold tracking-tight text-emerald-950 dark:text-emerald-100">
                {c.statusBadge}
              </p>
              <p className="leading-relaxed text-emerald-900/90 dark:text-emerald-200/90">
                {c.allShippedNote}
              </p>
            </div>
          </div>
        ) : (
          <div className="relative space-y-6 before:absolute before:bottom-3 before:left-[7px] before:top-2 before:w-px before:bg-neutral-200 dark:before:bg-neutral-800">
            {c.planned.map((m, idx) => (
              <article
                key={m.version}
                style={idx < 8 ? ({ '--stagger-idx': idx } as CSSProperties) : undefined}
                className="v2-stagger-in relative pl-7"
              >
                <span
                  className={`absolute left-0 top-1.5 flex h-[15px] w-[15px] items-center justify-center rounded-full border-2 ${
                    m.highlight
                      ? 'border-neutral-900 bg-white dark:border-neutral-100 dark:bg-[#0A0A0A]'
                      : 'border-neutral-300 bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-950'
                  }`}
                >
                  {m.highlight && (
                    <span className="h-1.5 w-1.5 rounded-full bg-neutral-900 dark:bg-neutral-100" />
                  )}
                </span>

                <div
                  className={`rounded-xl border p-4 transition sm:p-5 ${
                    m.highlight
                      ? 'border-neutral-300/90 bg-white dark:border-neutral-700/90 dark:bg-[#141414]'
                      : 'border-neutral-200/80 bg-white/60 dark:border-neutral-800/80 dark:bg-neutral-900/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-neutral-950 dark:text-white">
                        {m.version}
                      </span>
                      <span className="text-neutral-300 dark:text-neutral-700">/</span>
                      <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
                        {m.cost}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-semibold uppercase tracking-wider ${
                        m.highlight
                          ? 'text-neutral-900 dark:text-neutral-100'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {m.highlight ? c.nextTag : c.plannedTag}
                    </span>
                  </div>

                  <h4 className="mt-2 text-base font-semibold tracking-tight text-neutral-950 dark:text-white">
                    {m.title}
                  </h4>

                  {m.summary && (
                    <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                      {m.summary}
                    </p>
                  )}

                  <ul className="mt-3.5 space-y-2 border-t border-neutral-100 pt-3.5 text-xs leading-relaxed text-neutral-700 dark:border-neutral-800/80 dark:text-neutral-300">
                    {m.items.map((item, itemIdx) => (
                      <li key={itemIdx} className="flex items-start gap-2.5">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-neutral-400 dark:bg-neutral-500" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Kompaktní changelog hotových verzí (#14 Accordion Smooth pro starší verze) */}
      <div className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-neutral-200/90 pb-2.5 dark:border-neutral-800/90">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-neutral-600 dark:text-neutral-400">
            {c.sectionShipped}
          </h3>
          <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
            {c.done.length} {c.shippedCountSuffix}
          </span>
        </div>

        <div className="divide-y divide-neutral-200/70 dark:divide-neutral-800/70">
          {recentDone.map((m, idx) => renderMilestoneRow(m, idx))}

          {olderDone.length > 0 && (
            <SmoothAccordion open={showAllShipped} id="panel-older-releases">
              <div className="divide-y divide-neutral-200/70 border-t border-neutral-200/70 dark:divide-neutral-800/70 dark:border-neutral-800/70">
                {olderDone.map((m, idx) => renderMilestoneRow(m, idx + 4))}
              </div>
            </SmoothAccordion>
          )}
        </div>

        {olderDone.length > 0 && (
          <button
            id="btn-toggle-older-releases"
            type="button"
            aria-expanded={showAllShipped}
            aria-controls="panel-older-releases"
            onClick={() => {
              triggerHaptic(5);
              setShowAllShipped((v) => !v);
            }}
            className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
          >
            <span>
              {showAllShipped
                ? c.hideOlderBtn
                : c.showOlderBtn.replace('{count}', String(olderDone.length))}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                showAllShipped ? 'rotate-180' : ''
              }`}
            />
          </button>
        )}
      </div>

      {/* Patička zásad a budoucích úvah */}
      <div className="grid gap-8 border-t border-neutral-200/90 pt-7 sm:grid-cols-2 dark:border-neutral-800/90">
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-neutral-600 dark:text-neutral-400">
            {c.sectionSomeday}
          </h3>
          <ul className="space-y-2 text-xs leading-relaxed text-neutral-700 dark:text-neutral-400">
            {c.someday.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-neutral-400 dark:bg-neutral-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-neutral-600 dark:text-neutral-400">
            {c.sectionNever}
          </h3>
          <ul className="space-y-2 text-xs leading-relaxed text-neutral-700 dark:text-neutral-400">
            {c.never.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-neutral-500 dark:bg-neutral-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
