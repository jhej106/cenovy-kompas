import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Map,
  ShieldAlert,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface RoadmapPageProps {
  onBack: () => void;
}

interface RoadmapMilestone {
  version: string;
  title: string;
  cost: string;
  status: 'done' | 'planned';
  items: string[];
}

const ROADMAP_CONTENT = {
  cs: {
    backBtn: 'Zpět na akční nabídky',
    badge: 'Veřejný plán rozvoje',
    heading: 'Roadmapa projektu',
    subtitle:
      'Cenový Kompas má jednoduchý cíl: ukazovat čistá matematická fakta o cenách potravin bez vizuálního smogu, bez účtů a s provozem serverů za 0 Kč.',
    githubLink: 'Celá roadmapa na GitHubu',
    sectionPlanned: 'Co chystáme dál',
    sectionDone: 'Hotové verze (v1.0 – v1.4.1)',
    sectionSomeday: 'Možná do neurčita (jen pokud nezahltí oči)',
    sectionNever: 'Co sem záměrně NIKDY nedáme',
    statusDone: 'Hotovo',
    statusPlanned: 'V plánu',
    planned: [
      {
        version: 'v1.5',
        title: 'Přehlednější výběr poboček, Matcher v2 & offline režim',
        cost: '0 Kč',
        status: 'planned' as const,
        items: [
          'Nový výběr poboček podle měst bez dlouhého scrollování (čipy měst, „Vybrat vše v městě“ a filtr „Jen moje vybrané“).',
          'Chytřejší párování stejného zboží napříč řetězci (Matcher v2) pro přesnější srovnání cen.',
          'Spolehlivý offline režim pro supermarkety bez mobilního signálu (tichá lišta + čtení z lokální mezipaměti).',
        ],
      },
      {
        version: 'v1.6',
        title: 'Transparentní statistiky, běžné ceny & hlášení chyb',
        cost: '0 Kč',
        status: 'planned' as const,
        items: [
          'Rozšířené statistiky v „O aplikaci“: historie měsíčních útrat za AI, počet zpracovaných letáků, zachycené položky Quality Gatem a datum posledního letáku u každého řetězce.',
          'Nenápadný odkaz „Nahlásit chybu ceny“ v detailu produktu (předvyplněný GitHub Issue formulář).',
          'Snadnější komunitní přidávání běžných regálových cen do grafů.',
        ],
      },
      {
        version: 'v1.7',
        title: 'Čistší každodenní komfort (méně smogu)',
        cost: '0 Kč',
        status: 'planned' as const,
        items: [
          'Volitelný kompaktní řádkový režim (Karty ↔ Řádky) pro rychlé projetí slev na mobilu.',
          'Možnost tiše skrýt v Nastavení kategorie, které nenakupujete (např. Alkohol nebo Pro mazlíčky).',
          'Klávesové zkratky na počítači („/“ pro hledání, „Esc“ pro zavření okna) bez jediného prvku navíc.',
        ],
      },
      {
        version: 'v1.8',
        title: 'Rozšíření o další český řetězec: Globus',
        cost: '~ +5 až +8 Kč/měs.',
        status: 'planned' as const,
        items: [
          'Plná integrace letáků Globusu včetně věrnostního programu Můj Globus, respektování robots.txt a pravidla Zero-Retention.',
        ],
      },
    ] as RoadmapMilestone[],
    done: [
      {
        version: 'v1.4.1',
        title: 'Podstránka Roadmapa projektu přímo v aplikaci',
        cost: '0 Kč',
        status: 'done' as const,
        items: [
          'Přehledný veřejný plán rozvoje v češtině i angličtině přístupný z okna O aplikaci i přes odkaz ?view=roadmap.',
        ],
      },
      {
        version: 'v1.4',
        title: 'Deep-link sdílení, Watchlist notifikace & 21 českých měst',
        cost: '0 Kč',
        status: 'done' as const,
        items: [
          'Sdílení konkrétního produktu jedním kliknutím (?product=...), horní upozornění + volitelné lokální PWA notifikace (0 serverů).',
          'Rozšíření na 101 poboček ve 21 městech ČR + lokální GPS vyhledání nejbližších prodejen.',
        ],
      },
      {
        version: 'v1.3',
        title: 'Přepínač jazyka CZ / EN přímo v PWA',
        cost: '0 Kč',
        status: 'done' as const,
        items: [
          'Kompletní dvojjazyčné rozhraní bez externích knihoven při zachování originálních českých názvů zboží.',
        ],
      },
      {
        version: 'v1.2.1',
        title: 'Oprava multipacků a rozsahových balení',
        cost: '0 Kč',
        status: 'done' as const,
        items: [
          'Přesné jednotkové ceny u uzavřených balení nanuků, kapsiček a nápojů + rozsahové zápisy typu 6 × 45–55 ml.',
        ],
      },
      {
        version: 'v1.0 – v1.2',
        title: '5 českých řetězců, pokročilé filtry & EN dokumentace',
        cost: '0 Kč servery',
        status: 'done' as const,
        items: [
          'Albert, Lidl, Kaufland, Penny a Billa 2× denně přes Vision AI + 5fázový Quality Gate, rozbalovací podkategorie, schůdkové grafy a Rating A–D.',
        ],
      },
    ] as RoadmapMilestone[],
    someday: [
      'Štítky „Končí dnes/zítra“ a náhled budoucích letáků („Od středy“) – jen pokud půjdou zobrazit naprosto nenápadně bez zahlcení karet.',
      'Export cenové historie produktu do CSV schovaný až uvnitř rozbaleného matematického rozboru.',
    ],
    never: [
      'Žádná AI, chatboti ani „chytré“ našeptávače uvnitř uživatelské aplikace.',
      'Žádné nákupní seznamy ani plánovače košíků.',
      'Žádné uživatelské účty, reklamy, sledovací cookies ani placené servery.',
      'Bez řetězce Tesco.',
    ],
  },

  en: {
    backBtn: 'Back to deals',
    badge: 'Public development plan',
    heading: 'Project Roadmap',
    subtitle:
      'Cenový Kompas follows one minimalist goal: show clean mathematical facts about Czech grocery prices with zero visual clutter, zero accounts, and 0 CZK server costs.',
    githubLink: 'Full roadmap on GitHub',
    sectionPlanned: 'What’s coming next',
    sectionDone: 'Shipped versions (v1.0 – v1.4.1)',
    sectionSomeday: 'Someday / Maybe (only if it keeps UI clean)',
    sectionNever: 'What we will NEVER add',
    statusDone: 'Shipped',
    statusPlanned: 'Planned',
    planned: [
      {
        version: 'v1.5',
        title: 'City-first branch picker, Matcher v2 & offline store mode',
        cost: '0 CZK',
        status: 'planned' as const,
        items: [
          'Faster city-first branch selector without long scrolling (city chips, "Select all in city", and "Only selected" view).',
          'Smarter cross-chain product matching (Matcher v2) for more accurate store comparisons.',
          'Reliable offline mode for supermarkets with poor reception (quiet offline notice + cached browsing).',
        ],
      },
      {
        version: 'v1.6',
        title: 'Transparency stats, regular shelf prices & error reports',
        cost: '0 CZK',
        status: 'planned' as const,
        items: [
          'Extended "About app" transparency: monthly AI cost history, flyers processed, Quality Gate quarantine counts, and last flyer date per chain.',
          'Subtle "Report price error" link inside product details (pre-filled GitHub Issue form).',
          'Easier community submissions of regular non-promo shelf prices.',
        ],
      },
      {
        version: 'v1.7',
        title: 'Cleaner everyday browsing (less visual noise)',
        cost: '0 CZK',
        status: 'planned' as const,
        items: [
          'Optional compact list mode (Cards ↔ Compact rows) to scan dozens of deals quickly on mobile.',
          'Quietly hide categories you never shop for (e.g. Alcohol or Pet supplies) in Settings.',
          'Desktop keyboard shortcuts ("/" to focus search, "Esc" to close modals) with zero visual clutter.',
        ],
      },
      {
        version: 'v1.8',
        title: 'Adding another Czech chain: Globus',
        cost: '~ +5 to +8 CZK/mo',
        status: 'planned' as const,
        items: [
          'Full Globus flyer integration including Můj Globus loyalty prices, robots.txt compliance, and Zero-Retention processing.',
        ],
      },
    ] as RoadmapMilestone[],
    done: [
      {
        version: 'v1.4.1',
        title: 'In-app Project Roadmap subpage',
        cost: '0 CZK',
        status: 'done' as const,
        items: [
          'Clean CZ/EN roadmap subpage accessible from About app and directly via ?view=roadmap.',
        ],
      },
      {
        version: 'v1.4',
        title: 'Deep-link sharing, Watchlist alerts & 21 Czech cities',
        cost: '0 CZK',
        status: 'done' as const,
        items: [
          'One-tap product sharing (?product=...), price-drop top banner + opt-in local PWA notifications (0 servers).',
          'Expanded to 101 branches across 21 Czech cities + 100% local GPS nearest-store finder.',
        ],
      },
      {
        version: 'v1.3',
        title: 'Built-in CZ / EN language switcher',
        cost: '0 CZK',
        status: 'done' as const,
        items: [
          'Zero-dependency bilingual interface keeping original Czech product names for easy shelf lookup.',
        ],
      },
      {
        version: 'v1.2.1',
        title: 'Multipack & range-pack unit price fix',
        cost: '0 CZK',
        status: 'done' as const,
        items: [
          'Accurate unit prices on closed popsicle/pet-food/drink multipacks and range sizes like 6 × 45–55 ml.',
        ],
      },
      {
        version: 'v1.0 – v1.2',
        title: '5 Czech chains, advanced filters & EN docs',
        cost: '0 CZK servers',
        status: 'done' as const,
        items: [
          'Albert, Lidl, Kaufland, Penny, and Billa checked twice daily via Vision AI + 5-stage Quality Gate, collapsible subcategories, step-line charts, and A–D ratings.',
        ],
      },
    ] as RoadmapMilestone[],
    someday: [
      '"Ends tomorrow" badges and upcoming flyer preview ("From Wednesday") — only if it never clutters product cards.',
      'CSV price-history export tucked inside the expanded mathematical breakdown.',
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

  return (
    <section
      aria-label={c.heading}
      className="mx-auto max-w-4xl space-y-6 pb-4"
    >
      {/* Horní navigace zpět + hlavička podstránky */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            id="btn-roadmap-back"
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-600 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{c.backBtn}</span>
          </button>

          <a
            href="https://github.com/jhej106/cenovy-kompas/blob/main/docs/ROADMAP.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
          >
            <span>{c.githubLink}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-4 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
            <Map className="h-5 w-5" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              {c.badge}
            </span>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {c.heading}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {c.subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Plánované verze */}
      <div className="space-y-3">
        <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {c.sectionPlanned}
        </h3>
        <div className="grid gap-3 md:grid-cols-2">
          {c.planned.map((m) => (
            <article
              key={m.version}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-teal-700 px-2 py-0.5 text-xs font-bold text-white">
                    {m.version}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {m.cost}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Circle className="h-3 w-3" />
                  <span>{c.statusPlanned}</span>
                </span>
              </div>
              <h4 className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                {m.title}
              </h4>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {m.items.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>

      {/* Hotové verze */}
      <div className="space-y-3">
        <h3 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {c.sectionDone}
        </h3>
        <div className="space-y-2.5">
          {c.done.map((m) => (
            <article
              key={m.version}
              className="rounded-2xl border border-slate-200/80 bg-white/80 p-4 dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {m.version}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {m.title}
                  </h4>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{c.statusDone}</span>
                </span>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                {m.items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>

      {/* Do neurčita + Co sem nikdy nedáme */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>{c.sectionSomeday}</span>
          </h3>
          <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {c.someday.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <ShieldAlert className="h-3.5 w-3.5 text-slate-500" />
            <span>{c.sectionNever}</span>
          </h3>
          <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            {c.never.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
