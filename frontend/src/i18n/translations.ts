import type { BaseUnit, RatingGrade, RatingResult, ShrinkflationEvent } from '../types';
import { formatUnitCzk } from '../utils/formatters';

export type Language = 'cs' | 'en';

export const GRADE_LABELS: Record<Language, Record<RatingGrade, string>> = {
  cs: {
    A: 'Historicky mimořádně výhodná cena',
    B: 'Nadprůměrně výhodná cena oproti historii',
    C: 'Často se opakující letáková cena',
    D: 'Běžná nebo vyšší cena oproti 6měsíčnímu mediánu',
    INSUFFICIENT_DATA: 'Sbíráme historii',
  },
  en: {
    A: 'Historically exceptional price',
    B: 'Above-average price vs. history',
    C: 'Frequently repeated flyer price',
    D: 'Typical or higher price vs. 6-month median',
    INSUFFICIENT_DATA: 'Collecting history',
  },
};

export function getLocalizedGradeLabel(rating: RatingResult, lang: Language): string {
  if (lang === 'cs') {
    return rating.label_cz || GRADE_LABELS.cs[rating.grade];
  }
  return GRADE_LABELS.en[rating.grade];
}

/**
 * Vrátí faktické vysvětlující věty ratingu v češtině (přímo z API) nebo v angličtině
 * vypočítané z přesných matematických složek `rating.components` (0 B navíc v JSON API).
 */
export function getLocalizedRatingExplanations(
  rating: RatingResult,
  baseUnit: BaseUnit,
  lang: Language
): string[] {
  if (lang === 'cs') {
    return rating.explanations;
  }
  const comp = rating.components;
  if (rating.grade === 'INSUFFICIENT_DATA' || !comp) {
    return [
      'This product has only been tracked briefly so far. We are collecting more flyer history to compute an objective score.',
    ];
  }

  const lines: string[] = [];
  const med = comp.median_180d_unit_price_czk;
  if (med > 0) {
    lines.push(
      `180-day historical median unit price is ${formatUnitCzk(med, baseUnit, 'en')} (component score: ${Math.round(comp.median_score)}/100).`
    );
  }
  const promoWeeks = Math.round(comp.promo_weeks_ratio_26w * 26);
  lines.push(
    `Similar or lower flyer prices appeared in ${promoWeeks} of the last 26 weeks (rarity score: ${Math.round(comp.rarity_score)}/100).`
  );
  if (rating.is_yearly_low) {
    lines.push(
      `Lowest recorded unit price in the last 12 months (${formatUnitCzk(comp.min_365d_unit_price_czk, baseUnit, 'en')}).`
    );
  } else if (comp.min_365d_unit_price_czk > 0) {
    lines.push(
      `12-month lowest recorded unit price was ${formatUnitCzk(comp.min_365d_unit_price_czk, baseUnit, 'en')} (percentile score: ${Math.round(comp.percentile_score)}/100).`
    );
  }
  if (comp.other_chains_median_unit_price_czk !== null && comp.market_score !== null) {
    lines.push(
      `Current median unit price at other tracked chains is ${formatUnitCzk(comp.other_chains_median_unit_price_czk, baseUnit, 'en')}.`
    );
  }
  return lines;
}

export function getLocalizedShrinkflationSummary(
  event: ShrinkflationEvent,
  lang: Language
): string {
  if (lang === 'cs') {
    return event.factual_summary_cz;
  }
  const unitLabel = event.package_unit === 'ks' ? 'pcs' : event.package_unit;
  const changeSign = event.unit_price_change_pct >= 0 ? '+' : '';
  return `Recorded package size change from ${event.old_package_size} ${unitLabel} to ${event.new_package_size} ${unitLabel} (-${event.size_drop_pct}%), while the unit price changed by ${changeSign}${event.unit_price_change_pct}%.`;
}

export interface TranslationDict {
  // Header & navigation
  appTitle: string;
  storesBtn: string;
  switchToLight: string;
  switchToDark: string;
  openSettingsTitle: string;
  switchLangTitle: string;
  tabOffers: string;
  tabWatchlist: string;
  watchlistTabShort: string;

  // App states & footer
  loadErrorTitle: string;
  loadErrorDefault: string;
  loadZoneErrorDefault: string;
  initialLoading: string;
  updatingZones: string;
  ariaGroupedOffers: string;
  ariaSingleOffers: string;
  footerDesc: string;
  footerMethodology: string;
  footerLegal: string;
  footerPrivacy: string;

  // Branch selector modal
  branchModalTitle: string;
  branchModalSubtitlePrefix: string;
  branchModalActiveZones: string;
  branchModalCloseAria: string;
  branchSearchPlaceholder: string;
  branchSelectAll: string;
  branchCountSuffix: string;
  loyaltyProgramPrefix: string;
  chainSelectedAll: string;
  chainSelectBtn: string;
  expandBranchesAria: string;
  branchFooterSummary: string;
  branchFooterZones: string;
  branchConfirmBtn: string;

  // FilterSortBar
  filterSectionAria: string;
  searchPlaceholder: string;
  clearSearchAria: string;
  sortAria: string;
  sortPrefix: string;
  loyaltyToggleLabel: string;
  stateOn: string;
  stateOff: string;
  groupingToggleLabel: string;
  advancedFiltersBtn: string;
  productsWord: string;
  offersWord: string;
  allMyStores: string;
  allCategories: string;
  subcatQuickHeader: string;
  subcatSectionPrefix: string;
  resetAdvancedBtn: string;
  allInCategory: string;
  noSubcategories: string;
  ratingAndTermsHeader: string;
  filterOnlyAB: string;
  filterYearlyLows: string;
  filterShrinkflation: string;
  filterNoMinQty: string;

  // EmptyState
  emptyNoBranchesTitle: string;
  emptyNoBranchesDesc: string;
  emptySelectStoresBtn: string;
  emptyNoResultsTitle: string;
  emptyNoResultsDesc: string;
  emptyResetFiltersBtn: string;

  // Cards & Badges
  watchRemoveAria: string;
  watchAddAria: string;
  pricePer100g: string;
  minQuantityBadge: string;
  withLoyaltyPrefix: string;
  shrinkflationShortSuffix: string;
  fromPricePrefix: string;
  below6mMedianSuffix: string;
  cheapestPrefix: string;
  allStoresBtn: string;
  ratingWord: string;
  pointsShort: string;
  pointsFull: string;
  yearlyLowBadge: string;
  collectingHistory: string;

  // Product detail & sub-panels
  detailLoadingTitle: string;
  detailCloseAria: string;
  detailLoadingHistory: string;
  detailLoadError: string;
  watchingBtn: string;
  watchBtn: string;
  targetPriceLabel: string;
  targetPricePlaceholder: string;
  saveLimitBtn: string;
  chartHeading: string;
  breakdownTitle: string;
  allStoresCompareTitle: string;
  availableInStores: string;
  noActiveFlyerOffer: string;
  clickRowToSwitchZone: string;

  // RatingBreakdownPanel
  methodologyBtn: string;
  metric1Label: string;
  metric1SubPrefix: string;
  metric2Label: string;
  metric2SubPrefix: string;
  metric2SubMid: string;
  metric3Label: string;
  metric3SubPrefix: string;
  metric4Label: string;
  metric4SubPrefix: string;
  metric4SubFallback: string;
  metric4TitleNoWeight: string;
  metric4NoCompetitorNote: string;
  sanityCapNotice: string;

  // ShrinkflationNotice
  shrinkTitlePrefix: string;
  shrinkOldPkg: string;
  shrinkNewPkg: string;

  // CrossStoreCompare
  compareEmpty: string;
  compareColStore: string;
  compareColPackage: string;
  compareColNoCard: string;
  compareColWithCard: string;
  compareColUnitPrice: string;
  compareColRating: string;
  yourStoreBadge: string;
  buyMinQtySmall: string;
  cardOnlyText: string;
  lowestBadge: string;

  // PriceStepChart
  chartMedianLabel: string;
  chartShrinkLabel: string;
  chartSeriesFlyerLoyalty: string;
  chartSeriesFlyer: string;
  chartSeriesReceipt: string;
  chartZoneAria: string;
  chartAxisUnit: string;
  chartAxisPackage: string;
  chartPeriod1Y: string;
  chartPeriodAll: string;
  chartContainerAria: string;

  // WatchlistView
  watchlistBelowTarget: string;
  watchlistNoActiveOffer: string;
  watchlistTargetShort: string;
  watchlistSaved: string;
  watchlistSave: string;
  watchlistEmptyTitle: string;
  watchlistEmptyDesc: string;
  watchlistBrowseOffersBtn: string;
  watchlistSectionAria: string;
  watchlistSummaryPrefix: string;
  watchlistSummaryMid: string;

  // LegalMethodologyModal
  legalModalTitle: string;
  legalCloseAria: string;
  tabMethodology: string;
  tabLegal: string;
  tabPrivacy: string;
  backupReadError: string;
  backupInvalidError: string;

  // Methodology tab
  methIntroPre: string;
  methIntroPost: string;
  meth4ComponentsTitle: string;
  methComp1Title: string;
  methComp1Body: string;
  methComp2Title: string;
  methComp2Body: string;
  methComp3Title: string;
  methComp3Body: string;
  methComp4Title: string;
  methComp4Body: string;
  methCapTitle: string;
  methCapBodyPre: string;
  methCapBodyPost: string;
  methShrinkTitle: string;
  methShrinkBodyPre: string;
  methShrinkBodyPost: string;
  methGradesTitle: string;

  // Legal tab
  legalInfoBoxTitle: string;
  legalInfoBoxPre: string;
  legalInfoBoxBold: string;
  legalIndependenceTitle: string;
  legalIndependenceBody: string;
  legalZeroRetentionTitle: string;
  legalZeroRetentionBody: string;
  legalNoticeTitle: string;
  legalNoticePre: string;
  legalNoticePost: string;
  legalDisclaimerNote: string;

  // Privacy & Settings tab
  statusTitle: string;
  statusDateLabel: string;
  statusModeLabel: string;
  statusModeDemo: string;
  statusModeLive: string;
  statusActiveOffersLabel: string;
  statusBudgetLine: string;
  statusBudgetOf: string;
  languageSettingTitle: string;
  languageSettingDesc: string;
  darkModeTitle: string;
  darkModeDesc: string;
  offTitle: string;
  offDescPre: string;
  offDescMid: string;
  gdprTitle: string;
  gdprBodyPre: string;
  gdprBodyBold: string;
  gdprBodyPost: string;
  exportBackupBtn: string;
  importBackupBtn: string;
  wipeDataBtn: string;
  confirmWipeBtn: string;
  aboutMeBtn: string;
  aboutAppBtn: string;
  voluntarySupportNote: string;
  aboutAppTitle: string;
  aboutAppDesc: string;
  aboutAppServersLabel: string;
  aboutAppServersValue: string;
  aboutAppAiLabel: string;
  aboutAppThisMonth: string;
  aboutAppCapPrefix: string;
  aboutAppAiSub: string;
  aboutAppStatsPrefix: string;
  aboutAppStatsOffers: string;
  aboutAppStatsProducts: string;
  aboutAppStatsChains: string;
  aboutAppStatsBranches: string;
  aboutAppSupportBtn: string;
  aboutAppRoadmapBtn: string;

  // v1.4.0 – Nearest branches, deep-link share, watchlist alerts & local notifications
  findNearestBtn: string;
  locatingBtn: string;
  nearestActiveBadge: string;
  nearestClearBtn: string;
  nearestSectionTitle: string;
  nearestSelectNearbyBtn: string;
  nearestPrivacyNote: string;
  nearestUnsupportedError: string;
  nearestDeniedError: string;
  shareProductBtn: string;
  shareCopiedLabel: string;
  shareTextTemplate: string;
  watchlistBannerTitleSingle: string;
  watchlistBannerTitleMulti: string;
  watchlistBannerOpenBtn: string;
  watchlistBannerDismissAria: string;
  notifSettingTitle: string;
  notifSettingDesc: string;
  notifUnsupportedNote: string;
  notifDeniedNote: string;
  notifWatchlistPromptBtn: string;
  notifWatchlistEnabledBadge: string;
  notifSystemTitle: string;
  notifSystemBodySingle: string;
  notifSystemBodyMulti: string;

  // v1.5.0 – BranchSelector v2 (city-first) & Offline Supermarket Mode
  branchTabByCity: string;
  branchTabByChain: string;
  branchTabSelected: string;
  branchSelectAllInCity: string;
  branchUnselectAllInCity: string;
  branchCityHint: string;
  branchNoSelectedYet: string;
  branchClearAllBtn: string;
  branchSearchResultsTitle: string;
  branchNoSearchMatch: string;
  offlineBannerTitle: string;
  offlineBannerWithDate: string;
  offlineBannerNoDate: string;

  // v1.6.0 – Transparency stats, price error reporting & regular shelf prices
  aboutAppDetailedStatsBtn: string;
  statsFlyersProcessed: string;
  statsQualityGateCaught: string;
  statsReceiptPrices: string;
  statsChainFreshnessTitle: string;
  statsChainFlyersUnit: string;
  statsChainOffersUnit: string;
  statsChainValidToPrefix: string;
  statsMonthlyHistoryTitle: string;
  statsMonthlyCallsSuffix: string;
  statsAddReceiptLink: string;
  reportPriceErrorLink: string;
  submitRegularPriceLink: string;

  // v1.7.0 – Nordic Graphite UI, compact rows, hidden categories & shortcuts
  viewCardsLabel: string;
  viewRowsLabel: string;
  viewModeAria: string;
  hiddenCatsTitle: string;
  hiddenCatsDesc: string;
  hiddenCatsResetBtn: string;
  storesShortWord: string;

  // V2 – Tactile Nordic Graphite, AMOLED, multi-variant chart & toasts
  amoledModeTitle: string;
  amoledModeDesc: string;
  minScoreFilterLabel: string;
  minScoreAnyLabel: string;
  bestValuePackPrefix: string;
  bestValueVariantPrefix: string;
  bestValueLessPerUnit: string;
  chartAllVariantsLabel: string;
  range6mTooltip: string;
  aboutAppGithubBtn: string;
  toastWatchAdded: string;
  toastWatchRemoved: string;
  toastTargetSaved: string;
  toastTargetCleared: string;
  toastLinkCopied: string;
  toastBackupDownloaded: string;
  targetPriceSliderLabel: string;

  // V2 Audit Remediation keys
  errorBoundaryTitle: string;
  errorBoundaryDesc: string;
  reloadAppBtn: string;
  retryBtn: string;
  loadMoreBtn: string;
  chartNoDataInPeriod: string;
  chartShowAllBtn: string;
  tabMethodologyShort: string;
  tabLegalShort: string;
  tabPrivacyShort: string;
  invalidTargetError: string;
  removeShortLabel: string;
  clearBtn: string;
  branchSearchLabel: string;
  searchFieldLabel: string;
  targetPriceShortLabel: string;
  groupingShortLabel: string;
  sortSheetTitle: string;
  quickFlipAria: string;
  quickFlipBackBtn: string;
  quickFlipDetailBtn: string;
  quickMenuAria: string;
  quickMenuTop: string;
  quickMenuLoyalty: string;
  quickMenuStores: string;
  searchShortLabel: string;
  watchAccordionTitle: string;
  watchAccordionSubtitleIdle: string;
  watchAccordionSubtitleActive: string;
  watchAccordionSubtitleNoTarget: string;
  watchAccordionBadgeOn: string;
  displayOptionsHeader: string;
  watchlistHitsSectionTitle: string;
}

export const TRANSLATIONS: Record<Language, TranslationDict> = {
  cs: {
    appTitle: 'Cenový Kompas',
    storesBtn: 'Prodejny',
    switchToLight: 'Přepnout na světlý režim',
    switchToDark: 'Přepnout na tmavý režim',
    openSettingsTitle: 'Nastavení soukromí, záloha a metodika',
    switchLangTitle: 'Switch language to English',
    tabOffers: 'Akční nabídky',
    tabWatchlist: 'Hlídací seznam',
    watchlistTabShort: 'Hlídané',

    loadErrorTitle: 'Chyba při načítání dat',
    loadErrorDefault: 'Nepodařilo se načíst základní datové soubory aplikace.',
    loadZoneErrorDefault: 'Nepodařilo se načíst nabídky vybrané cenové zóny.',
    initialLoading: 'Načítám ceníky a pobočky 6 českých řetězců…',
    updatingZones: 'Aktualizuji nabídky pro zvolené cenové zóny…',
    ariaGroupedOffers: 'Seskupené akční nabídky',
    ariaSingleOffers: 'Jednotlivé akční nabídky',
    footerDesc:
      'Nezávislý nekomerční open-source projekt (MIT). Údaje jsou informativní – rozhodující je vždy platná cenovka přímo na prodejně.',
    footerMethodology: 'Metodika ratingu',
    footerLegal: 'Právní výhrada & Notice-Takedown',
    footerPrivacy: 'Soukromí & Nastavení',

    branchModalTitle: 'Výběr obchodních řetězců a poboček',
    branchModalSubtitlePrefix:
      'Aplikace stahuje pouze ceníky cenových zón vašich vybraných prodejen',
    branchModalActiveZones: 'aktivních zón',
    branchModalCloseAria: 'Zavřít výběr poboček',
    branchSearchPlaceholder:
      'Hledat město nebo ulici (např. Praha, Brno, Ostrava, Plzeň…)',
    branchSelectAll: 'Vybrat všech 6 řetězců',
    branchCountSuffix: 'poboček',
    loyaltyProgramPrefix: 'Věrnostní program:',
    chainSelectedAll: 'Vybrán celý',
    chainSelectBtn: 'Vybrat řetězec',
    expandBranchesAria: 'Rozbalit pobočky',
    branchFooterSummary: 'Vybráno {branches} poboček',
    branchFooterZones: '{zones} cenových zón',
    branchConfirmBtn: 'Hotovo – zobrazit nabídky',

    filterSectionAria: 'Vyhledávání, věrnostní režim a filtry nabídek',
    searchPlaceholder:
      'Hledat zboží či značku bez diakritiky (např. maslo, kava, zmrzlina, pilsner)…',
    clearSearchAria: 'Vymazat hledání',
    sortAria: 'Řazení nabídek',
    sortPrefix: 'Řadit:',
    loyaltyToggleLabel: 'Mám věrnostní aplikace',
    stateOn: 'ZAPNUTO',
    stateOff: 'VYPNUTO',
    groupingToggleLabel: 'Seskupit stejné produkty',
    advancedFiltersBtn: 'Pokročilé filtry',
    productsWord: 'produktů',
    offersWord: 'nabídek',
    allMyStores: 'Všechny mé obchody',
    allCategories: 'Všechny kategorie',
    subcatQuickHeader: 'Rychlý výběr podkategorií (nebo zvolte kategorii výše)',
    subcatSectionPrefix: 'Podkategorie v sekci',
    resetAdvancedBtn: 'Vymazat pokročilé',
    allInCategory: 'Vše v kategorii',
    noSubcategories:
      'Pro tuto kategorii nejsou v aktuálně vybraných obchodech žádné podkategorie.',
    ratingAndTermsHeader: 'Hodnocení a podmínky akce',
    filterOnlyAB: 'Jen A a B',
    filterYearlyLows: '12M minima',
    filterShrinkflation: 'Změna gramáže',
    filterNoMinQty: 'Bez podmínky min. kusů',

    emptyNoBranchesTitle: 'Nemáte vybranou žádnou prodejnu',
    emptyNoBranchesDesc:
      'Vyberte si alespoň jeden z 6 českých řetězců (Albert, Lidl, Kaufland, Penny, Billa, Globus) nebo konkrétní pobočku ve vašem okolí.',
    emptySelectStoresBtn: 'Vybrat moje prodejny',
    emptyNoResultsTitle: 'Žádná nabídka neodpovídá zvoleným filtrům',
    emptyNoResultsDesc:
      'Zkuste upravit hledaný výraz nebo vypnout některý z rychlých filtrů (např. 12M minima nebo Změna gramáže).',
    emptyResetFiltersBtn: 'Zrušit všechny filtry',

    watchRemoveAria: 'Odebrat z hlídacího seznamu',
    watchAddAria: 'Přidat do hlídacího seznamu',
    pricePer100g: 'Cena za 100 g',
    minQuantityBadge: 'Při koupi {qty} ks',
    withLoyaltyPrefix: 'S',
    shrinkflationShortSuffix: '% balení',
    fromPricePrefix: 'od ',
    below6mMedianSuffix: '% pod 6M medián',
    cheapestPrefix: 'Nejlevněji:',
    allStoresBtn: 'Všechny obchody',
    ratingWord: 'Rating',
    pointsShort: 'b.',
    pointsFull: 'bodů',
    yearlyLowBadge: '12M minimum',
    collectingHistory: 'Sbíráme historii',

    detailLoadingTitle: 'Načítám detail produktu…',
    detailCloseAria: 'Zavřít detail produktu',
    detailLoadingHistory: 'Načítám 210denní historii cen a graf…',
    detailLoadError: 'Nelze načíst detail produktu.',
    watchingBtn: 'Sledováno ve Watchlistu',
    watchBtn: 'Hlídat tento produkt',
    targetPriceLabel: 'Cílová cena (Kč):',
    targetPricePlaceholder: 'např. 39,90',
    saveLimitBtn: 'Uložit limit',
    chartHeading: 'Vývoj ceny v čase (schůdkový graf letáků a účtenek)',
    breakdownTitle: 'Matematický rozbor hodnocení',
    allStoresCompareTitle: 'Porovnání cen ve všech obchodech',
    availableInStores: 'Dostupné v {chains} řetězcích ({zones} cenových zónách)',
    noActiveFlyerOffer: 'Žádná aktivní letáková nabídka',
    clickRowToSwitchZone:
      'Kliknutím na libovolný řádek přepnete zobrazenou cenovou zónu v grafu výše.',

    methodologyBtn: 'Metodika výpočtu',
    metric1Label: '1. Pokles pod 180d medián (váha 45 %)',
    metric1SubPrefix: '180d medián:',
    metric2Label: '2. Vzácnost ceny za 26 týdnů (váha 25 %)',
    metric2SubPrefix: 'Výskyt v letácích:',
    metric2SubMid: 'z 26 týdnů',
    metric3Label: '3. Roční historický percentil (váha 20 %)',
    metric3SubPrefix: '12M minimum:',
    metric4Label: '4. Srovnání s ostatními řetězci (váha 10 %)',
    metric4SubPrefix: 'Medián jinde:',
    metric4SubFallback: 'Srovnání aktivních nabídek',
    metric4TitleNoWeight: '4. Srovnání s ostatními řetězci',
    metric4NoCompetitorNote:
      'Produkt není tento týden v letáku jiného řetězce – zbylé 3 váhy byly proporcionálně přeškálovány na 100 %.',
    sanityCapNotice:
      'Aktivní ochranný strop (Sanity Cap): cena není nižší než 180denní medián, skóre je proto omezeno na max. 35 bodů.',

    shrinkTitlePrefix: 'Zaznamenaná změna velikosti balení',
    shrinkOldPkg: 'Původní balení:',
    shrinkNewPkg: 'Nové balení:',

    compareEmpty: 'Tento týden není pro produkt evidována žádná aktivní letáková nabídka.',
    compareColStore: 'Obchod / Cenová zóna',
    compareColPackage: 'Balení',
    compareColNoCard: 'Bez karty',
    compareColWithCard: 'S věrnostní apk.',
    compareColUnitPrice: 'Jednotková cena',
    compareColRating: 'Rating',
    yourStoreBadge: 'váš obchod',
    buyMinQtySmall: 'při koupi {qty} ks',
    cardOnlyText: 'jen s kartou',
    lowestBadge: 'nejnižší',

    chartMedianLabel: '180d medián',
    chartShrinkLabel: 'Změna balení',
    chartSeriesFlyerLoyalty: 'Letáková cena (s kartou)',
    chartSeriesFlyer: 'Letáková cena',
    chartSeriesReceipt: 'Běžná regálová cena (účtenky)',
    chartZoneAria: 'Cenová zóna v grafu',
    chartAxisUnit: 'Jednotková',
    chartAxisPackage: 'Za balení (Kč)',
    chartPeriod1Y: '1R',
    chartPeriodAll: 'Vše',
    chartContainerAria: 'Schůdkový graf historie cen produktu',

    watchlistBelowTarget: 'Pod vaší cílovou cenou!',
    watchlistNoActiveOffer:
      'Momentálně není v akčních letácích vašich vybraných prodejen. Kliknutím zobrazíte historický graf.',
    watchlistTargetShort: 'Cíl (Kč):',
    watchlistSaved: 'Uloženo',
    watchlistSave: 'Uložit',
    watchlistEmptyTitle: 'Váš hlídací seznam je zatím prázdný',
    watchlistEmptyDesc:
      'Klikněte na ikonu záložky u libovolné potraviny a nastavte si vlastní cílovou cenu. Data zůstávají uložena pouze ve vašem prohlížeči.',
    watchlistBrowseOffersBtn: 'Procházet akční nabídky',
    watchlistSectionAria: 'Hlídací seznam produktů',
    watchlistSummaryPrefix: 'Sledujete',
    watchlistSummaryMid:
      'položek. Ceny se porovnávají s aktivními letáky vašich vybraných prodejen (režim věrnostních karet:',

    legalModalTitle: 'Metodika výpočtu, právní informace a soukromí',
    legalCloseAria: 'Zavřít informační okno',
    tabMethodology: 'Metodika ratingu',
    tabLegal: 'Právní výhrada',
    tabPrivacy: 'Nastavení & Soukromí',
    backupReadError: 'Soubor se nepodařilo načíst.',
    backupInvalidError: 'Soubor nemá platnou strukturu zálohy Cenového Kompasu.',

    methIntroPre: 'hodnotí nabídky výhradně na základě historické matematiky přepočtených jednotkových cen (',
    methIntroPost:
      '). Přeškrtnuté orientační ceny ani procenta uváděná v letácích do výpočtu nikdy nevstupují.',
    meth4ComponentsTitle: 'Čtyři složky skóre (0–100 bodů)',
    methComp1Title: 'Odchylka od 180denního mediánu (váha 45 %):',
    methComp1Body:
      'Porovnává aktuální jednotkovou cenu s časově váženým mediánem za posledních 180 dní v dané cenové zóně (35 % pod mediánem = 100 bodů).',
    methComp2Title: 'Frekvence opakování za 26 týdnů (váha 25 %):',
    methComp2Body:
      'Měří, kolik týdnů z posledního půlroku byla v letáku stejná nebo nižší cena (tolerance +3 %). Vzácná nabídka získává více bodů než cena opakovaná každý druhý týden.',
    methComp3Title: 'Roční historický percentil – 365 dní (váha 20 %):',
    methComp3Body:
      'Podíl historických záznamů za 12 měsíců, které měly vyšší jednotkovou cenu. Při dosažení ročního minima se zobrazí štítek 12M minimum.',
    methComp4Title: 'Srovnání napříč řetězci (váha 10 %):',
    methComp4Body:
      'Porovnání s mediánem aktuálních cen téhož produktu v ostatních sledovaných řetězcích. Pokud produkt jinde aktuálně v nabídce není, zbylé 3 váhy se proporcionálně přepočítají na součet 100 %.',
    methCapTitle: 'Ochranná brzda a minimum dat',
    methCapBodyPre:
      'Pokud je dnešní cena rovna nebo vyšší než 180denní medián, celkové skóre je zastropováno na max.',
    methCapBodyPost:
      'Známka se počítá až při alespoň 3 historických výskytech nebo 21 sledovaných dnech.',
    methShrinkTitle: 'Detekce změny velikosti balení',
    methShrinkBodyPre:
      'Systém automaticky upozorní, pokud se za posledních 365 dní zmenší velikost balení alespoň o',
    methShrinkBodyPost:
      'a jednotková cena přitom neklesne (zůstane na ≥ 99 % původní úrovně).',
    methGradesTitle: 'Stupnice neutrálních známek',

    legalInfoBoxTitle: 'Informativní charakter údajů',
    legalInfoBoxPre:
      'Veškeré ceny, přepočty a hodnocení v aplikaci Cenový Kompas slouží výhradně pro osobní spotřebitelskou orientaci. Automatizované čtení letáků může obsahovat nepřesnosti –',
    legalInfoBoxBold: 'rozhodující je vždy platná cenovka přímo na prodejně',
    legalIndependenceTitle: 'Nezávislost a ochranné známky:',
    legalIndependenceBody:
      'Cenový Kompas je nezávislý, nekomerční open-source projekt (licence MIT) bez reklam, prodeje dat a affiliate odkazů. Projekt není spojen s žádným obchodním řetězcem. Textové názvy obchodů (Albert, Lidl, Kaufland, Penny, Billa, Globus) a jejich věrnostních programů (včetně Můj Globus) jsou použity výhradně v informačním (nominativním) významu pro orientaci spotřebitele; aplikace nepoužívá žádná loga třetích stran.',
    legalZeroRetentionTitle: 'Autorské právo a pravidlo Zero-Retention:',
    legalZeroRetentionBody:
      'Aplikace neukládá ani nezobrazuje soubory PDF letáků, reklamní grafiku ani fotografie z letáků. Zpracovávány jsou pouze prosté faktické údaje (název zboží, velikost balení, cena a doba platnosti).',
    legalNoticeTitle: 'Oprava dat / Notice & Takedown:',
    legalNoticePre:
      'Narazíte-li na chybně načtený údaj nebo máte-li právní podnět, využijte v GitHub repozitáři projektu formulář',
    legalNoticePost: 'Správce podnět bezodkladně prověří.',
    legalDisclaimerNote:
      'Upozornění: Tyto informace nepředstavují formální právní poradenství. Software je poskytován „tak, jak stojí a leží“, bez záruk jakéhokoliv druhu.',

    statusTitle: 'Stav dat a automatické kontroly letáků',
    statusDateLabel: 'Datum přehledu:',
    statusModeLabel: 'Režim:',
    statusModeDemo: 'Syntetická demo data (0 Kč)',
    statusModeLive: 'Produkční letáky',
    statusActiveOffersLabel: 'Aktivních nabídek:',
    statusBudgetLine: 'Rozpočtová pojistka AI',
    statusBudgetOf: 'z měsíčního stropu',
    languageSettingTitle: 'Jazyk rozhraní (Language)',
    languageSettingDesc:
      'Přepne texty aplikace mezi češtinou a angličtinou. Názvy výrobků zůstanou česky.',
    darkModeTitle: 'Tmavý režim zobrazení',
    darkModeDesc: 'Šetří zrak při večerním prohlížení na telefonu.',
    offTitle: 'Ilustrační fotografie z Open Food Facts (Opt-in)',
    offDescPre:
      'Výchozí: VYPNUTO (používají se vlastní vektorové ikony). Po zapnutí prohlížeč načítá otevřené fotografie podle EAN z',
    offDescMid: 'pod licencí',
    gdprTitle: 'Nulový sběr osobních údajů (GDPR)',
    gdprBodyPre:
      'Aplikace nevyžaduje registraci, nepoužívá analytické skripty ani sledovací cookies. Vaše vybrané prodejny, hlídací seznam i nastavení jsou uloženy',
    gdprBodyBold: 'výhradně v paměti vašeho zařízení',
    gdprBodyPost:
      'Statický hosting (GitHub Pages) zpracovává pouze běžné technické síťové požadavky nutné k doručení stránky.',
    exportBackupBtn: 'Exportovat nastavení (JSON)',
    importBackupBtn: 'Importovat zálohu',
    wipeDataBtn: 'Smazat všechna moje data',
    confirmWipeBtn: 'Potvrdit trvalé smazání z prohlížeče',
    aboutMeBtn: 'O mně',
    aboutAppBtn: 'O aplikaci',
    voluntarySupportNote:
      'Dobrovolná podpora přes Liberapay je zcela nepovinná – aplikace je a vždy zůstane zdarma, open-source a bez reklam. Za jakoukoli podporu ale moc děkuju!',
    aboutAppTitle: 'Cenový Kompas · Transparentní provoz',
    aboutAppDesc:
      'Nekomerční open-source PWA bez reklam a bez sledování. 2× denně automaticky kontroluje letáky 6 českých řetězců, čte je přes Vision AI (bez ukládání PDF) a před zveřejněním vše ověřuje 5fázovou kontrolou kvality.',
    aboutAppServersLabel: 'Servery a hosting',
    aboutAppServersValue: '0 Kč / měsíc',
    aboutAppAiLabel: 'AI čtení letáků',
    aboutAppThisMonth: 'tento měsíc',
    aboutAppCapPrefix: '/ strop',
    aboutAppAiSub: 'Ceníkový odhad Gemini Flash-Lite (0 Kč při beze změn)',
    aboutAppStatsPrefix: 'Aktuálně v aplikaci:',
    aboutAppStatsOffers: 'aktivních nabídek',
    aboutAppStatsProducts: 'unikátních produktů',
    aboutAppStatsChains: 'řetězců',
    aboutAppStatsBranches: 'poboček',
    aboutAppSupportBtn: 'Přispět na provoz (Liberapay)',
    aboutAppRoadmapBtn: 'Roadmapa projektu',

    findNearestBtn: 'Nejbližší podle polohy',
    locatingBtn: 'Hledám polohu…',
    nearestActiveBadge: 'Seřazeno od nejbližší',
    nearestClearBtn: 'Zrušit',
    nearestSectionTitle: 'Nejbližší prodejny ve vašem okolí (do 15 km)',
    nearestSelectNearbyBtn: 'Vybrat všechny v okolí',
    nearestPrivacyNote: 'Vzdálenost se počítá 100% lokálně v prohlížeči – GPS poloha nikam neodchází.',
    nearestUnsupportedError: 'Váš prohlížeč nepodporuje zjištění polohy.',
    nearestDeniedError: 'Přístup k poloze nebyl povolen nebo selhal – vyhledejte své město ručně.',
    shareProductBtn: 'Sdílet',
    shareCopiedLabel: 'Odkaz zkopírován',
    shareTextTemplate: '{name} – od {price} na Cenovém Kompasu',
    watchlistBannerTitleSingle: '1 hlídaný produkt klesl pod vaši cílovou cenu!',
    watchlistBannerTitleMulti: '{count} {productsWord} pod cílovou cenou!',
    watchlistBannerOpenBtn: 'Otevřít hlídací seznam',
    watchlistBannerDismissAria: 'Skrýt upozornění',
    notifSettingTitle: 'Lokální notifikace hlídacího seznamu',
    notifSettingDesc:
      'Zobrazí oznámení v prohlížeči (0 serverů, 0 osobních dat), když se načtou nové letáky a hlídaný produkt klesne pod váš limit. Na iOS slouží horní banner v aplikaci.',
    notifUnsupportedNote: 'Tento prohlížeč nepodporuje systémové Web Notifications (stále funguje horní banner v aplikaci).',
    notifDeniedNote: 'Notifikace jsou pro tento web v prohlížeči blokované – můžete je kdykoli povolit v nastavení prohlížeče.',
    notifWatchlistPromptBtn: 'Zapnout notifikace při poklesu ceny',
    notifWatchlistEnabledBadge: 'Lokální notifikace aktivní',
    notifSystemTitle: 'Cenový Kompas – pokles pod cílovou cenu',
    notifSystemBodySingle: '{name} je nyní za {price} ({chain}).',
    notifSystemBodyMulti: '{count} hlídaných produktů kleslo pod limit (např. {first} za {price}).',

    branchTabByCity: 'Podle města',
    branchTabByChain: 'Podle řetězce',
    branchTabSelected: 'Moje vybrané',
    branchSelectAllInCity: 'Vybrat vše v městě {city}',
    branchUnselectAllInCity: 'Zrušit vše v městě {city}',
    branchCityHint: 'Vyberte své město – zobrazí se jen místní prodejny bez dlouhého scrollování.',
    branchNoSelectedYet: 'Zatím nemáte vybranou žádnou pobočku. Zvolte své město nebo řetězec.',
    branchClearAllBtn: 'Zrušit výběr',
    branchSearchResultsTitle: 'Nalezené prodejny ({count})',
    branchNoSearchMatch: 'Žádná prodejna neodpovídá hledanému textu.',
    offlineBannerTitle: 'Offline režim (bez signálu)',
    offlineBannerWithDate: 'prohlížíte naposledy stažená data z {date}.',
    offlineBannerNoDate: 'prohlížíte naposledy stažená data z mezipaměti.',

    aboutAppDetailedStatsBtn: 'Podrobné statistiky provozu & čerstvost řetězců',
    statsFlyersProcessed: 'Zpracovaných letáků',
    statsQualityGateCaught: 'Zachyceno Quality Gatem',
    statsReceiptPrices: 'Běžných cen z účtenek',
    statsChainFreshnessTitle: 'Čerstvost letáků podle řetězce',
    statsChainFlyersUnit: 'letáků',
    statsChainOffersUnit: 'nabídek',
    statsChainValidToPrefix: 'do',
    statsMonthlyHistoryTitle: 'Měsíční historie AI nákladů',
    statsMonthlyCallsSuffix: 'AI volání',
    statsAddReceiptLink: 'Přidat běžnou regálovou cenu z účtenky',
    reportPriceErrorLink: 'Nahlásit chybu ceny',
    submitRegularPriceLink: 'Přidat běžnou cenu z regálu',

    viewCardsLabel: 'Karty',
    viewRowsLabel: 'Řádky',
    viewModeAria: 'Režim zobrazení produktů',
    hiddenCatsTitle: 'Skryté kategorie (klidnější hlavní stránka)',
    hiddenCatsDesc:
      'Kategorie, které nenakupujete, můžete tiše skrýt z nabídek i z horní lišty filtrů.',
    hiddenCatsResetBtn: 'Zobrazit vše',
    storesShortWord: 'obchodů',

    amoledModeTitle: 'Čistě černý AMOLED režim',
    amoledModeDesc:
      'Vypne tmavě šedé podbarvení na čistou černou (#000000) – šetří OLED displej v noci.',
    minScoreFilterLabel: 'Minimální skóre',
    minScoreAnyLabel: 'Vše (0+)',
    bestValuePackPrefix: 'Nejvýhodnější balení:',
    bestValueVariantPrefix: 'Nejvýhodnější varianta:',
    bestValueLessPerUnit: 'o {pct} % méně za 1 {unit} než {other}',
    chartAllVariantsLabel: 'Vše',
    range6mTooltip:
      '6M rozpětí jednotkové ceny: min {min} · medián {median} · max {max}',
    aboutAppGithubBtn: 'GitHub projektu',
    toastWatchAdded: 'Uloženo do hlídacího seznamu',
    toastWatchRemoved: 'Odebráno z hlídacího seznamu',
    toastTargetSaved: 'Cílová cena uložena',
    toastTargetCleared: 'Cílová cena zrušena',
    toastLinkCopied: 'Odkaz zkopírován',
    toastBackupDownloaded: 'Záloha stažena',
    targetPriceSliderLabel: 'Rychlé nastavení cíle',

    errorBoundaryTitle: 'Něco se pokazilo při vykreslování aplikace',
    errorBoundaryDesc:
      'Aplikace zachytila neočekávanou chybu zobrazení. Vaše uložené pobočky a hlídací seznam v zařízení zůstávají v bezpečí.',
    reloadAppBtn: 'Znovu načíst aplikaci',
    retryBtn: 'Zkusit znovu',
    loadMoreBtn: 'Zobrazit další ({remaining})',
    chartNoDataInPeriod: 'V tomto období nejsou žádné záznamy cen.',
    chartShowAllBtn: 'Zobrazit vše',
    tabMethodologyShort: 'Metodika',
    tabLegalShort: 'Právo',
    tabPrivacyShort: 'Nastavení',
    invalidTargetError: 'Zadejte kladnou částku (např. 39,90).',
    removeShortLabel: 'Odebrat',
    clearBtn: 'Vymazat',
    branchSearchLabel: 'Hledat město nebo ulici',
    searchFieldLabel: 'Hledat produkt nebo značku',
    targetPriceShortLabel: 'Cíl (Kč)',
    groupingShortLabel: 'Seskupit',
    sortSheetTitle: 'Řazení nabídek',
    quickFlipAria: 'Otočit kartu na rychlý rozbor',
    quickFlipBackBtn: 'Zpět',
    quickFlipDetailBtn: 'Graf a detail',
    quickMenuAria: 'Rychlé akce',
    quickMenuTop: 'Nahoru a hledat',
    quickMenuLoyalty: 'Věrnostní ceny',
    quickMenuStores: 'Moje prodejny',
    searchShortLabel: 'Hledat produkt…',
    watchAccordionTitle: 'Hlídat cenu a nastavit limit',
    watchAccordionSubtitleIdle: 'Nastavte si cílovou cenu pro upozornění v záložce Hlídané',
    watchAccordionSubtitleActive: 'Sledováno · limit {price}',
    watchAccordionSubtitleNoTarget: 'Sledováno ve Watchlistu · bez nastaveného limitu',
    watchAccordionBadgeOn: 'Hlídané',
    displayOptionsHeader: 'Režim cen a seskupení',
    watchlistHitsSectionTitle: 'Aktuálně pod vaší cílovou cenou',
  },

  en: {
    appTitle: 'Cenový Kompas',
    storesBtn: 'Stores',
    switchToLight: 'Switch to light mode',
    switchToDark: 'Switch to dark mode',
    openSettingsTitle: 'Privacy settings, backup & methodology',
    switchLangTitle: 'Přepnout jazyk do češtiny',
    tabOffers: 'Deals',
    tabWatchlist: 'Watchlist',
    watchlistTabShort: 'Watched',

    loadErrorTitle: 'Data loading error',
    loadErrorDefault: 'Could not load core application data files.',
    loadZoneErrorDefault: 'Could not load offers for the selected price zone.',
    initialLoading: 'Loading price lists and branches of 6 Czech chains…',
    updatingZones: 'Updating offers for selected price zones…',
    ariaGroupedOffers: 'Grouped grocery deals',
    ariaSingleOffers: 'Individual grocery deals',
    footerDesc:
      'Independent non-commercial open-source project (MIT). Figures are informational only — the valid price tag in store is always decisive.',
    footerMethodology: 'Rating methodology',
    footerLegal: 'Legal notice & Takedown',
    footerPrivacy: 'Privacy & Settings',

    branchModalTitle: 'Select grocery chains & branches',
    branchModalSubtitlePrefix:
      'The app only downloads price lists for the price zones of your chosen stores',
    branchModalActiveZones: 'active zones',
    branchModalCloseAria: 'Close branch selector',
    branchSearchPlaceholder:
      'Search city or street (e.g. Praha, Brno, Ostrava, Plzeň…)',
    branchSelectAll: 'Select all 6 chains',
    branchCountSuffix: 'branches',
    loyaltyProgramPrefix: 'Loyalty app:',
    chainSelectedAll: 'All selected',
    chainSelectBtn: 'Select chain',
    expandBranchesAria: 'Expand branches for',
    branchFooterSummary: 'Selected {branches} branches',
    branchFooterZones: '{zones} price zones',
    branchConfirmBtn: 'Done – show offers',

    filterSectionAria: 'Search, loyalty mode, and offer filters',
    searchPlaceholder:
      'Search Czech product or brand without accents (e.g. maslo, kava, zmrzlina, pilsner)…',
    clearSearchAria: 'Clear search',
    sortAria: 'Sort offers',
    sortPrefix: 'Sort:',
    loyaltyToggleLabel: 'I use loyalty apps',
    stateOn: 'ON',
    stateOff: 'OFF',
    groupingToggleLabel: 'Group identical products',
    advancedFiltersBtn: 'Advanced filters',
    productsWord: 'products',
    offersWord: 'offers',
    allMyStores: 'All my stores',
    allCategories: 'All categories',
    subcatQuickHeader: 'Quick subcategory picks (or choose a category above)',
    subcatSectionPrefix: 'Subcategories in',
    resetAdvancedBtn: 'Clear advanced',
    allInCategory: 'All in category',
    noSubcategories:
      'No subcategories available for this category in your currently selected stores.',
    ratingAndTermsHeader: 'Rating & promotion terms',
    filterOnlyAB: 'Only A & B',
    filterYearlyLows: '12M lows',
    filterShrinkflation: 'Package size change',
    filterNoMinQty: 'No min. quantity',

    emptyNoBranchesTitle: 'No store selected',
    emptyNoBranchesDesc:
      'Pick at least one of the 6 Czech chains (Albert, Lidl, Kaufland, Penny, Billa, Globus) or a specific branch near you.',
    emptySelectStoresBtn: 'Choose my stores',
    emptyNoResultsTitle: 'No offers match the current filters',
    emptyNoResultsDesc:
      'Try adjusting your search query or turning off one of the quick filters (e.g. 12M lows or Package size change).',
    emptyResetFiltersBtn: 'Reset all filters',

    watchRemoveAria: 'Remove from watchlist',
    watchAddAria: 'Add to watchlist',
    pricePer100g: 'Price per 100 g',
    minQuantityBadge: 'When buying {qty} pcs',
    withLoyaltyPrefix: 'With',
    shrinkflationShortSuffix: '% pack size',
    fromPricePrefix: 'from ',
    below6mMedianSuffix: '% below 6M median',
    cheapestPrefix: 'Lowest:',
    allStoresBtn: 'All stores',
    ratingWord: 'Rating',
    pointsShort: 'pts',
    pointsFull: 'points',
    yearlyLowBadge: '12M low',
    collectingHistory: 'Collecting history',

    detailLoadingTitle: 'Loading product details…',
    detailCloseAria: 'Close product details',
    detailLoadingHistory: 'Loading 210-day price history & chart…',
    detailLoadError: 'Could not load product details.',
    watchingBtn: 'In your Watchlist',
    watchBtn: 'Watch this product',
    targetPriceLabel: 'Target price (CZK):',
    targetPricePlaceholder: 'e.g. 39.90',
    saveLimitBtn: 'Save target',
    chartHeading: 'Price history over time (step-line chart of flyers & receipts)',
    breakdownTitle: 'Mathematical rating breakdown',
    allStoresCompareTitle: 'Price comparison across all stores',
    availableInStores: 'Available at {chains} chains ({zones} price zones)',
    noActiveFlyerOffer: 'No active flyer promotion',
    clickRowToSwitchZone:
      'Click any row to switch the displayed price zone in the chart above.',

    methodologyBtn: 'Methodology',
    metric1Label: '1. Drop below 180d median (45% weight)',
    metric1SubPrefix: '180d median:',
    metric2Label: '2. 26-week price rarity (25% weight)',
    metric2SubPrefix: 'Flyer appearances:',
    metric2SubMid: 'of 26 weeks',
    metric3Label: '3. 12-month historical percentile (20% weight)',
    metric3SubPrefix: '12M low:',
    metric4Label: '4. Cross-chain comparison (10% weight)',
    metric4SubPrefix: 'Other chains median:',
    metric4SubFallback: 'Active offers comparison',
    metric4TitleNoWeight: '4. Cross-chain comparison',
    metric4NoCompetitorNote:
      'This product is not in another chain’s flyer this week — the remaining 3 weights were rescaled proportionally to 100%.',
    sanityCapNotice:
      'Sanity Cap active: current unit price is not below the 180-day median, so the total score is capped at 35 points.',

    shrinkTitlePrefix: 'Recorded package size change',
    shrinkOldPkg: 'Previous package:',
    shrinkNewPkg: 'New package:',

    compareEmpty: 'No active flyer promotion is currently recorded for this product.',
    compareColStore: 'Store / Price zone',
    compareColPackage: 'Package',
    compareColNoCard: 'Standard',
    compareColWithCard: 'Loyalty app',
    compareColUnitPrice: 'Unit price',
    compareColRating: 'Rating',
    yourStoreBadge: 'your store',
    buyMinQtySmall: 'buy {qty} pcs',
    cardOnlyText: 'loyalty only',
    lowestBadge: 'lowest',

    chartMedianLabel: '180d median',
    chartShrinkLabel: 'Pack change',
    chartSeriesFlyerLoyalty: 'Flyer price (loyalty)',
    chartSeriesFlyer: 'Flyer price',
    chartSeriesReceipt: 'Regular shelf price (receipts)',
    chartZoneAria: 'Price zone in chart',
    chartAxisUnit: 'Unit price',
    chartAxisPackage: 'Per pack (CZK)',
    chartPeriod1Y: '1Y',
    chartPeriodAll: 'All',
    chartContainerAria: 'Step-line product price history chart',

    watchlistBelowTarget: 'Below your target price!',
    watchlistNoActiveOffer:
      'Not currently in active flyers for your selected stores. Click to view historical chart.',
    watchlistTargetShort: 'Target (CZK):',
    watchlistSaved: 'Saved',
    watchlistSave: 'Save',
    watchlistEmptyTitle: 'Your watchlist is empty',
    watchlistEmptyDesc:
      'Tap the bookmark icon on any product and set your target price. All data stays stored locally in your browser.',
    watchlistBrowseOffersBtn: 'Browse active deals',
    watchlistSectionAria: 'Product watchlist',
    watchlistSummaryPrefix: 'Watching',
    watchlistSummaryMid:
      'items. Prices are compared against active flyers of your selected stores (loyalty apps:',

    legalModalTitle: 'Methodology, legal notice & privacy',
    legalCloseAria: 'Close info modal',
    tabMethodology: 'Methodology',
    tabLegal: 'Legal notice',
    tabPrivacy: 'Settings & Privacy',
    backupReadError: 'Could not read the selected file.',
    backupInvalidError: 'File does not have a valid Cenový Kompas backup format.',

    methIntroPre: 'evaluates offers strictly using historical unit-price math (',
    methIntroPost:
      '). Strikethrough reference prices and percentage labels from flyers are never used in the calculation.',
    meth4ComponentsTitle: 'Four score components (0–100 points)',
    methComp1Title: 'Drop below 180-day median (45% weight):',
    methComp1Body:
      'Compares the current unit price against the time-weighted 180-day median in the given price zone (35% below median = 100 points).',
    methComp2Title: '26-week repetition frequency (25% weight):',
    methComp2Body:
      'Measures how many weeks in the last 6 months the same or lower price appeared (+3% tolerance). Rare prices score higher than biweekly promos.',
    methComp3Title: 'Annual historical percentile – 365 days (20% weight):',
    methComp3Body:
      'Share of historical entries over 12 months that had a higher unit price. Reaching the yearly low displays the 12M low badge.',
    methComp4Title: 'Cross-chain comparison (10% weight):',
    methComp4Body:
      'Compares against the current median unit price of the same product at other tracked chains. If unavailable elsewhere, the other 3 weights rescale to 100%.',
    methCapTitle: 'Sanity Cap & minimum history',
    methCapBodyPre:
      'If today’s price is equal to or higher than the 180-day median, the total score is capped at',
    methCapBodyPost:
      'Grades are calculated once a product has at least 3 historical observations or 21 tracked days.',
    methShrinkTitle: 'Package size change detection',
    methShrinkBodyPre:
      'The app automatically flags products whose package size shrank by at least',
    methShrinkBodyPost:
      'within 365 days while the unit price did not drop (remained at ≥ 99% of the previous level).',
    methGradesTitle: 'Neutral grade scale',

    legalInfoBoxTitle: 'Informational nature of data',
    legalInfoBoxPre:
      'All prices, unit conversions, and scores in Cenový Kompas are for personal consumer orientation only. Automated flyer extraction may contain inaccuracies —',
    legalInfoBoxBold: 'the valid price tag directly in store is always decisive',
    legalIndependenceTitle: 'Independence & trademarks:',
    legalIndependenceBody:
      'Cenový Kompas is an independent, non-commercial open-source project (MIT license) with zero ads, no data sales, and no affiliate links. It is not affiliated with any retailer. Plain text chain names (Albert, Lidl, Kaufland, Penny, Billa, Globus) and their loyalty programs (incl. Můj Globus) are used strictly for nominative consumer identification; no third-party logos are used.',
    legalZeroRetentionTitle: 'Copyright & Zero-Retention rule:',
    legalZeroRetentionBody:
      'The application neither stores nor displays PDF flyers, promotional graphics, or retailer photos. Only plain objective market facts (product name, package size, price, and validity dates) are kept.',
    legalNoticeTitle: 'Data correction / Notice & Takedown:',
    legalNoticePre:
      'If you spot an extracted data error or have a legal inquiry, please use the repository’s',
    legalNoticePost: 'The maintainer will review it promptly.',
    legalDisclaimerNote:
      'Disclaimer: This text does not constitute formal legal advice. The software is provided "as is", without warranty of any kind.',

    statusTitle: 'Data status & automated flyer checks',
    statusDateLabel: 'Snapshot date:',
    statusModeLabel: 'Mode:',
    statusModeDemo: 'Synthetic demo data (0 CZK)',
    statusModeLive: 'Live flyers',
    statusActiveOffersLabel: 'Active offers:',
    statusBudgetLine: 'AI budget guard',
    statusBudgetOf: 'of monthly cap',
    languageSettingTitle: 'Interface language (Jazyk)',
    languageSettingDesc:
      'Switches the app UI between Czech and English. Czech product names remain unchanged for easy shelf lookup.',
    darkModeTitle: 'Dark mode',
    darkModeDesc: 'Easier on the eyes during evening browsing on mobile.',
    offTitle: 'Product photos from Open Food Facts (Opt-in)',
    offDescPre:
      'Default: OFF (uses built-in vector icons). When enabled, your browser fetches open photos by EAN from',
    offDescMid: 'under the',
    gdprTitle: 'Zero personal data collection (GDPR)',
    gdprBodyPre:
      'No accounts, no analytics scripts, and no tracking cookies. Your selected stores, watchlist, and settings are stored',
    gdprBodyBold: 'strictly in your own device’s storage',
    gdprBodyPost:
      'Static hosting (GitHub Pages) processes only standard technical network requests required to serve the page.',
    exportBackupBtn: 'Export settings (JSON)',
    importBackupBtn: 'Import backup',
    wipeDataBtn: 'Delete all my data',
    confirmWipeBtn: 'Confirm permanent local wipe',
    aboutMeBtn: 'About me',
    aboutAppBtn: 'About app',
    voluntarySupportNote:
      'Voluntary support via Liberapay is completely optional — the app is and will always remain free, open-source, and ad-free. Thank you so much for any support!',
    aboutAppTitle: 'Cenový Kompas · Transparent operation',
    aboutAppDesc:
      'Non-commercial open-source PWA with zero ads and zero tracking. Automatically checks flyers of 6 Czech chains twice a day, extracts prices via Vision AI (Zero-Retention, no PDFs stored), and validates everything through a 5-stage Quality Gate.',
    aboutAppServersLabel: 'Servers & hosting',
    aboutAppServersValue: '0 CZK / month',
    aboutAppAiLabel: 'AI flyer parsing',
    aboutAppThisMonth: 'this month',
    aboutAppCapPrefix: '/ cap',
    aboutAppAiSub: 'Gemini Flash-Lite list estimate (0 CZK when unchanged)',
    aboutAppStatsPrefix: 'Currently in app:',
    aboutAppStatsOffers: 'active offers',
    aboutAppStatsProducts: 'unique products',
    aboutAppStatsChains: 'chains',
    aboutAppStatsBranches: 'branches',
    aboutAppSupportBtn: 'Support operating costs (Liberapay)',
    aboutAppRoadmapBtn: 'Project roadmap',

    findNearestBtn: 'Find nearest',
    locatingBtn: 'Locating…',
    nearestActiveBadge: 'Sorted by distance',
    nearestClearBtn: 'Clear',
    nearestSectionTitle: 'Nearest stores around you (within 15 km)',
    nearestSelectNearbyBtn: 'Select all nearby',
    nearestPrivacyNote: 'Distances are computed 100% locally in your browser — your GPS location never leaves your device.',
    nearestUnsupportedError: 'Your browser does not support geolocation.',
    nearestDeniedError: 'Location access was denied or unavailable — search your city manually.',
    shareProductBtn: 'Share',
    shareCopiedLabel: 'Link copied',
    shareTextTemplate: '{name} – from {price} on Cenový Kompas',
    watchlistBannerTitleSingle: '1 watched product dropped below your target price!',
    watchlistBannerTitleMulti: '{count} watched products dropped below your target price!',
    watchlistBannerOpenBtn: 'Open watchlist',
    watchlistBannerDismissAria: 'Dismiss alert',
    notifSettingTitle: 'Local watchlist notifications',
    notifSettingDesc:
      'Shows a local browser notification (0 servers, 0 personal data) when fresh flyers load and a watched product hits your target price. On iOS, the top in-app banner is used.',
    notifUnsupportedNote: 'This browser does not support system Web Notifications (the in-app banner still works).',
    notifDeniedNote: 'Notifications are blocked for this site in your browser — you can re-enable them in browser settings.',
    notifWatchlistPromptBtn: 'Enable price-drop notifications',
    notifWatchlistEnabledBadge: 'Local notifications active',
    notifSystemTitle: 'Cenový Kompas – target price reached',
    notifSystemBodySingle: '{name} is now {price} ({chain}).',
    notifSystemBodyMulti: '{count} watched products hit your target (e.g. {first} at {price}).',

    branchTabByCity: 'By city',
    branchTabByChain: 'By chain',
    branchTabSelected: 'My selected',
    branchSelectAllInCity: 'Select all in {city}',
    branchUnselectAllInCity: 'Clear all in {city}',
    branchCityHint: 'Pick your city to see only local stores without endless scrolling.',
    branchNoSelectedYet: 'No branch selected yet. Choose your city or a chain.',
    branchClearAllBtn: 'Clear selection',
    branchSearchResultsTitle: 'Matching stores ({count})',
    branchNoSearchMatch: 'No stores match your search query.',
    offlineBannerTitle: 'Offline mode (no signal)',
    offlineBannerWithDate: 'browsing last cached prices from {date}.',
    offlineBannerNoDate: 'browsing last cached prices from local memory.',

    aboutAppDetailedStatsBtn: 'Detailed operation stats & chain freshness',
    statsFlyersProcessed: 'Flyers processed',
    statsQualityGateCaught: 'Caught by Quality Gate',
    statsReceiptPrices: 'Regular shelf prices',
    statsChainFreshnessTitle: 'Flyer freshness by chain',
    statsChainFlyersUnit: 'flyers',
    statsChainOffersUnit: 'offers',
    statsChainValidToPrefix: 'until',
    statsMonthlyHistoryTitle: 'Monthly AI cost history',
    statsMonthlyCallsSuffix: 'AI calls',
    statsAddReceiptLink: 'Submit a regular shelf price from a receipt',
    reportPriceErrorLink: 'Report price error',
    submitRegularPriceLink: 'Submit regular shelf price',

    viewCardsLabel: 'Cards',
    viewRowsLabel: 'Rows',
    viewModeAria: 'Product display layout',
    hiddenCatsTitle: 'Hidden categories (calmer feed)',
    hiddenCatsDesc:
      'Quietly hide categories you never shop for from both offers and the top filter strip.',
    hiddenCatsResetBtn: 'Show all',
    storesShortWord: 'stores',

    amoledModeTitle: 'Pure Black AMOLED mode',
    amoledModeDesc:
      'Turns dark gray surfaces into pure black (#000000) to save OLED battery at night.',
    minScoreFilterLabel: 'Minimum score',
    minScoreAnyLabel: 'Any (0+)',
    bestValuePackPrefix: 'Best-value pack:',
    bestValueVariantPrefix: 'Best-value variant:',
    bestValueLessPerUnit: '{pct}% less per 1 {unit} than {other}',
    chartAllVariantsLabel: 'All',
    range6mTooltip:
      '6M unit price range: min {min} · median {median} · max {max}',
    aboutAppGithubBtn: 'Project GitHub',
    toastWatchAdded: 'Saved to watchlist',
    toastWatchRemoved: 'Removed from watchlist',
    toastTargetSaved: 'Target price saved',
    toastTargetCleared: 'Target price cleared',
    toastLinkCopied: 'Link copied',
    toastBackupDownloaded: 'Backup downloaded',
    targetPriceSliderLabel: 'Quick target slider',

    errorBoundaryTitle: 'Something went wrong while rendering',
    errorBoundaryDesc:
      'The app caught an unexpected display error. Your locally saved stores and watchlist remain safe on your device.',
    reloadAppBtn: 'Reload app',
    retryBtn: 'Try again',
    loadMoreBtn: 'Show more ({remaining})',
    chartNoDataInPeriod: 'No price records in this period.',
    chartShowAllBtn: 'Show all',
    tabMethodologyShort: 'Method',
    tabLegalShort: 'Legal',
    tabPrivacyShort: 'Settings',
    invalidTargetError: 'Enter a positive amount (e.g. 39.90).',
    removeShortLabel: 'Remove',
    clearBtn: 'Clear',
    branchSearchLabel: 'Search city or street',
    searchFieldLabel: 'Search product or brand',
    targetPriceShortLabel: 'Target (CZK)',
    groupingShortLabel: 'Group',
    sortSheetTitle: 'Sort offers',
    quickFlipAria: 'Flip card for quick breakdown',
    quickFlipBackBtn: 'Back',
    quickFlipDetailBtn: 'Chart & detail',
    quickMenuAria: 'Quick actions',
    quickMenuTop: 'Top & search',
    quickMenuLoyalty: 'Loyalty prices',
    quickMenuStores: 'My stores',
    searchShortLabel: 'Search product…',
    watchAccordionTitle: 'Watch price & set target',
    watchAccordionSubtitleIdle: 'Set a target price for alerts in the Watchlist tab',
    watchAccordionSubtitleActive: 'Watching · target {price}',
    watchAccordionSubtitleNoTarget: 'In your Watchlist · no target set',
    watchAccordionBadgeOn: 'Watching',
    displayOptionsHeader: 'Pricing & grouping',
    watchlistHitsSectionTitle: 'Currently below your target price',
  },
};
