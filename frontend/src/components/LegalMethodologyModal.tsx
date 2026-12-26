import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  ChevronDown,
  Download,
  ExternalLink,
  Heart,
  Info,
  Map as MapIcon,
  Scale,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AUTHOR_PROFILE } from '../constants/author';
import { ALL_CATEGORIES, getCategoryLabel } from '../constants/categories';
import { useI18n } from '../i18n/I18nContext';
import { GRADE_LABELS } from '../i18n/translations';
import type { ApiMeta, CategorySlug } from '../types';
import {
  formatCzk,
  formatDateShort,
  getChainBadgeStyle,
} from '../utils/formatters';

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
  hiddenCategories: CategorySlug[];
  onToggleHiddenCategory: (category: CategorySlug) => void;
  onClearHiddenCategories: () => void;
  notificationsSupported: boolean;
  notificationsEnabled: boolean;
  notificationsPermission: NotificationPermission;
  onEnableNotifications: () => Promise<{ ok: boolean; denied?: boolean }>;
  onDisableNotifications: () => void;
  onOpenRoadmap: () => void;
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
  hiddenCategories,
  onToggleHiddenCategory,
  onClearHiddenCategories,
  notificationsSupported,
  notificationsEnabled,
  notificationsPermission,
  onEnableNotifications,
  onDisableNotifications,
  onOpenRoadmap,
  onExportBackup,
  onImportBackup,
  onWipeAllData,
}: LegalMethodologyModalProps) {
  const { lang, setLang, t } = useI18n();
  const [tab, setTab] = useState<LegalModalTab>(initialTab);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [activeInfoDrawer, setActiveInfoDrawer] = useState<
    'none' | 'about_me' | 'about_app'
  >('none');
  const [detailedStatsOpen, setDetailedStatsOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
    setConfirmWipe(false);
    setImportMessage(null);
    setActiveInfoDrawer('none');
    setDetailedStatsOpen(false);
  }, [initialTab, isOpen]);

  if (!isOpen) return null;

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `cenovy-kompas-backup-${today}.json`;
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
      setImportMessage(err instanceof Error ? err.message : t.backupReadError);
    } finally {
      e.target.value = '';
    }
  };

  const grades = GRADE_LABELS[lang];
  const authorBio =
    lang === 'en' && AUTHOR_PROFILE.bioEn ? AUTHOR_PROFILE.bioEn : AUTHOR_PROFILE.bio;
  const authorLiberapayLabel =
    lang === 'en' && AUTHOR_PROFILE.liberapayLabelEn
      ? AUTHOR_PROFILE.liberapayLabelEn
      : AUTHOR_PROFILE.liberapayLabel;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/65 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        {/* Záhlaví */}
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
          <h2
            id="legal-modal-title"
            className="text-base font-bold text-neutral-900 dark:text-white"
          >
            {t.legalModalTitle}
          </h2>
          <button
            id="btn-close-legal-modal"
            type="button"
            onClick={onClose}
            aria-label={t.legalCloseAria}
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Záložky */}
        <div className="flex border-b border-neutral-200 bg-neutral-50/70 px-5 dark:border-neutral-800 dark:bg-neutral-900/60">
          <button
            type="button"
            onClick={() => setTab('methodology')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
              tab === 'methodology'
                ? 'border-neutral-950 text-neutral-950 dark:border-neutral-100 dark:text-neutral-50'
                : 'border-transparent text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{t.tabMethodology}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('legal')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
              tab === 'legal'
                ? 'border-neutral-950 text-neutral-950 dark:border-neutral-100 dark:text-neutral-50'
                : 'border-transparent text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>{t.tabLegal}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
              tab === 'privacy'
                ? 'border-neutral-950 text-neutral-950 dark:border-neutral-100 dark:text-neutral-50'
                : 'border-transparent text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t.tabPrivacy}</span>
          </button>
        </div>

        {/* Obsah */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
          {tab === 'methodology' && (
            <div className="space-y-4">
              <p>
                <strong>Cenový Kompas</strong> {t.methIntroPre}
                <code>{lang === 'en' ? 'CZK/kg' : 'Kč/kg'}</code>,{' '}
                <code>{lang === 'en' ? 'CZK/l' : 'Kč/l'}</code>,{' '}
                <code>{lang === 'en' ? 'CZK/pcs' : 'Kč/ks'}</code>
                {t.methIntroPost}
              </p>

              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-neutral-800/50">
                <h3 className="mb-2 font-bold text-neutral-900 dark:text-white">
                  {t.meth4ComponentsTitle}
                </h3>
                <ul className="list-disc space-y-1.5 pl-4">
                  <li>
                    <strong>{t.methComp1Title}</strong> {t.methComp1Body}
                  </li>
                  <li>
                    <strong>{t.methComp2Title}</strong> {t.methComp2Body}
                  </li>
                  <li>
                    <strong>{t.methComp3Title}</strong> {t.methComp3Body}
                  </li>
                  <li>
                    <strong>{t.methComp4Title}</strong> {t.methComp4Body}
                  </li>
                </ul>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                  <h4 className="font-bold text-neutral-900 dark:text-white">
                    {t.methCapTitle}
                  </h4>
                  <p className="mt-1">
                    {t.methCapBodyPre} <strong>35 {t.pointsFull}</strong>.{' '}
                    {t.methCapBodyPost}
                  </p>
                </div>
                <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                  <h4 className="font-bold text-neutral-900 dark:text-white">
                    {t.methShrinkTitle}
                  </h4>
                  <p className="mt-1">
                    {t.methShrinkBodyPre} <strong>3 %</strong> {t.methShrinkBodyPost}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-800">
                <h4 className="mb-1.5 font-bold text-neutral-900 dark:text-white">
                  {t.methGradesTitle}
                </h4>
                <ul className="space-y-1">
                  <li>
                    <strong>A (80–100 {t.pointsShort}):</strong> {grades.A}
                  </li>
                  <li>
                    <strong>B (60–79 {t.pointsShort}):</strong> {grades.B}
                  </li>
                  <li>
                    <strong>C (35–59 {t.pointsShort}):</strong> {grades.C}
                  </li>
                  <li>
                    <strong>D (0–34 {t.pointsShort}):</strong> {grades.D}
                  </li>
                </ul>
              </div>
            </div>
          )}

          {tab === 'legal' && (
            <div className="space-y-3.5">
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="font-bold">{t.legalInfoBoxTitle}</p>
                <p className="mt-1">
                  {t.legalInfoBoxPre} <strong>{t.legalInfoBoxBold}</strong>.
                </p>
              </div>

              <p>
                <strong>{t.legalIndependenceTitle}</strong> {t.legalIndependenceBody}
              </p>

              <p>
                <strong>{t.legalZeroRetentionTitle}</strong> {t.legalZeroRetentionBody}
              </p>

              <p>
                <strong>{t.legalNoticeTitle}</strong> {t.legalNoticePre}{' '}
                <em>Issues &rarr; Oprava dat / Notice &amp; Takedown</em>.{' '}
                {t.legalNoticePost}
              </p>

              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {t.legalDisclaimerNote}
              </p>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4">
              {/* Stav kontroly letáků a rozpočtové brzdy */}
              {meta && (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-neutral-800/50">
                  <h3 className="font-bold text-neutral-900 dark:text-white">
                    {t.statusTitle}
                  </h3>
                  <p className="mt-1">
                    {t.statusDateLabel}{' '}
                    <strong>{formatDateShort(meta.as_of_date, lang)}</strong> ·{' '}
                    {t.statusModeLabel}{' '}
                    <strong>
                      {meta.data_mode === 'demo' ? t.statusModeDemo : t.statusModeLive}
                    </strong>{' '}
                    · {t.statusActiveOffersLabel}{' '}
                    <strong>{meta.active_offers_count}</strong>
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                    {t.statusBudgetLine} ({meta.budget_month_key}):{' '}
                    {formatCzk(meta.budget_spent_czk, lang)} {t.statusBudgetOf}{' '}
                    {formatCzk(meta.budget_limit_czk, lang)}.
                  </p>
                </div>
              )}

              {/* Přepínače jazyka, vzhledu a Open Food Facts */}
              <div className="space-y-2.5 rounded-xl border border-neutral-200 p-3.5 dark:border-neutral-800">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-neutral-900 dark:text-white">
                      {t.languageSettingTitle}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {t.languageSettingDesc}
                    </p>
                  </div>
                  <div className="inline-flex shrink-0 rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 dark:border-neutral-700 dark:bg-neutral-800">
                    <button
                      id="btn-lang-cs"
                      type="button"
                      onClick={() => setLang('cs')}
                      className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                        lang === 'cs'
                          ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950 shadow-sm'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300'
                      }`}
                    >
                      Čeština (CZ)
                    </button>
                    <button
                      id="btn-lang-en"
                      type="button"
                      onClick={() => setLang('en')}
                      className={`rounded-md px-2.5 py-1 text-xs font-bold transition ${
                        lang === 'en'
                          ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950 shadow-sm'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300'
                      }`}
                    >
                      English (EN)
                    </button>
                  </div>
                </div>

                <hr className="border-neutral-100 dark:border-neutral-800" />

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-neutral-900 dark:text-white">
                      {t.darkModeTitle}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {t.darkModeDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={darkMode}
                    onClick={onToggleDarkMode}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      darkMode
                        ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950'
                        : 'border border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                    }`}
                  >
                    {darkMode ? t.stateOn : t.stateOff}
                  </button>
                </div>

                <hr className="border-neutral-100 dark:border-neutral-800" />

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-neutral-900 dark:text-white">
                      {t.offTitle}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {t.offDescPre} <code>world.openfoodfacts.org</code> {t.offDescMid}{' '}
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
                        ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950'
                        : 'border border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                    }`}
                  >
                    {openFoodFactsEnabled ? t.stateOn : t.stateOff}
                  </button>
                </div>

                <hr className="border-neutral-100 dark:border-neutral-800" />

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-bold text-neutral-900 dark:text-white">
                      {t.notifSettingTitle}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {t.notifSettingDesc}
                    </p>
                    {!notificationsSupported && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        {t.notifUnsupportedNote}
                      </p>
                    )}
                    {notificationsSupported && notificationsPermission === 'denied' && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        {t.notifDeniedNote}
                      </p>
                    )}
                  </div>
                  <button
                    id="btn-toggle-watchlist-notifications"
                    type="button"
                    role="switch"
                    aria-checked={notificationsEnabled}
                    disabled={
                      !notificationsSupported ||
                      (notificationsPermission === 'denied' && !notificationsEnabled)
                    }
                    onClick={() => {
                      if (notificationsEnabled) {
                        onDisableNotifications();
                      } else {
                        void onEnableNotifications();
                      }
                    }}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                      notificationsEnabled
                        ? 'bg-neutral-950 text-white dark:bg-neutral-100 dark:text-neutral-950'
                        : 'border border-neutral-300 bg-neutral-100 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
                    }`}
                  >
                    {notificationsEnabled ? t.stateOn : t.stateOff}
                  </button>
                </div>

                {/* Skryté kategorie (v1.7 – klidnější hlavní stránka bez věcí, které uživatel nenakupuje) */}
                <div className="space-y-2 border-t border-neutral-100 pt-3 dark:border-neutral-800">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-neutral-900 dark:text-white">
                        {t.hiddenCatsTitle}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {t.hiddenCatsDesc}
                      </p>
                    </div>
                    {hiddenCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={onClearHiddenCategories}
                        className="shrink-0 text-[11px] font-medium text-neutral-600 underline hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
                      >
                        {t.hiddenCatsResetBtn}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_CATEGORIES.map((cat) => {
                      const isHidden = hiddenCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          aria-pressed={isHidden}
                          onClick={() => onToggleHiddenCategory(cat)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                            isHidden
                              ? 'border-neutral-900 bg-neutral-900 text-white line-through dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300'
                          }`}
                        >
                          {getCategoryLabel(cat, lang)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* GDPR & Soukromí */}
              <div className="rounded-xl border border-neutral-200 p-3.5 dark:border-neutral-800">
                <h3 className="font-bold text-neutral-900 dark:text-white">
                  {t.gdprTitle}
                </h3>
                <p className="mt-1">
                  {t.gdprBodyPre} <strong>{t.gdprBodyBold}</strong> (
                  <code>localStorage</code>). {t.gdprBodyPost}
                </p>

                {/* Záloha, obnovení a smazání */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t.exportBackupBtn}</span>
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t.importBackupBtn}</span>
                  </button>

                  {!confirmWipe ? (
                    <button
                      type="button"
                      onClick={() => setConfirmWipe(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t.wipeDataBtn}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onWipeAllData}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>{t.confirmWipeBtn}</span>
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
                        ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-300 dark:bg-neutral-800 dark:text-white'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-500 hover:text-neutral-950 dark:border-neutral-800 dark:bg-neutral-800/70 dark:text-neutral-300 dark:hover:border-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                    <span>{t.aboutMeBtn}</span>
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
                        ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-300 dark:bg-neutral-800 dark:text-white'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-600 hover:border-neutral-500 hover:text-neutral-950 dark:border-neutral-800 dark:bg-neutral-800/70 dark:text-neutral-300 dark:hover:border-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    <Info className="h-3.5 w-3.5" />
                    <span>{t.aboutAppBtn}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-200 ${
                        activeInfoDrawer === 'about_app' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>

                {activeInfoDrawer === 'about_me' && (
                  <div className="mt-2.5 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 dark:border-neutral-800 dark:bg-neutral-800/40">
                    <div>
                      <p className="font-bold text-neutral-900 dark:text-white">
                        {AUTHOR_PROFILE.name}
                      </p>
                      <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                        {authorBio}
                      </p>
                      {AUTHOR_PROFILE.funFact.trim() !== '' && (
                        <p className="mt-1.5 text-xs text-neutral-700 dark:text-neutral-200">
                          <span className="font-semibold text-neutral-900 dark:text-neutral-100">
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
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-neutral-950 shadow-sm transition hover:bg-amber-400"
                        >
                          <Heart className="h-3.5 w-3.5 fill-current" />
                          <span>{authorLiberapayLabel}</span>
                          <ExternalLink className="h-3 w-3 opacity-80" />
                        </a>
                      )}

                      {AUTHOR_PROFILE.links.map((item) => (
                        <a
                          key={item.url + item.label}
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition hover:border-neutral-500 hover:text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-neutral-400"
                        >
                          <span>
                            {lang === 'en' && item.labelEn ? item.labelEn : item.label}
                          </span>
                          <ExternalLink className="h-3 w-3 text-neutral-400" />
                        </a>
                      ))}
                    </div>

                    <div className="space-y-1">
                      {AUTHOR_PROFILE.liberapayUrl.trim() !== '' && (
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {t.voluntarySupportNote}
                        </p>
                      )}
                      {AUTHOR_PROFILE.smallNote.trim() !== '' && (
                        <p className="text-[10px] tracking-wide text-neutral-400 dark:text-neutral-500">
                          {AUTHOR_PROFILE.smallNote}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {activeInfoDrawer === 'about_app' && (
                  <div className="mt-2.5 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 dark:border-neutral-800 dark:bg-neutral-800/40">
                    <div>
                      <p className="font-bold text-neutral-900 dark:text-white">
                        {t.aboutAppTitle}
                      </p>
                      <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
                        {t.aboutAppDesc}
                      </p>
                    </div>

                    <div className="grid gap-2 sm:grid-cols-2">
                      <div className="rounded-lg border border-neutral-200 bg-white p-2.5 dark:border-neutral-700 dark:bg-neutral-900">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                          {t.aboutAppServersLabel}
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          {t.aboutAppServersValue}
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          GitHub Pages + GitHub Actions
                        </p>
                      </div>

                      <div className="rounded-lg border border-neutral-200 bg-white p-2.5 dark:border-neutral-700 dark:bg-neutral-900">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                          {t.aboutAppAiLabel} ({meta?.budget_month_key ?? t.aboutAppThisMonth})
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-neutral-900 dark:text-white">
                          {meta ? formatCzk(meta.budget_spent_czk, lang) : '—'}
                          <span className="ml-1 text-xs font-normal text-neutral-500">
                            {t.aboutAppCapPrefix}{' '}
                            {meta
                              ? formatCzk(meta.budget_limit_czk, lang)
                              : lang === 'en'
                                ? '80 CZK'
                                : '80 Kč'}
                          </span>
                        </p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {t.aboutAppAiSub}
                        </p>
                      </div>
                    </div>

                    {meta && (
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {t.aboutAppStatsPrefix}{' '}
                        <strong className="text-neutral-700 dark:text-neutral-200">
                          {meta.active_offers_count}
                        </strong>{' '}
                        {t.aboutAppStatsOffers} ·{' '}
                        <strong className="text-neutral-700 dark:text-neutral-200">
                          {meta.products_count}
                        </strong>{' '}
                        {t.aboutAppStatsProducts} ·{' '}
                        <strong className="text-neutral-700 dark:text-neutral-200">
                          {meta.chains_count}
                        </strong>{' '}
                        {t.aboutAppStatsChains} ({meta.branches_count}{' '}
                        {t.aboutAppStatsBranches}).
                      </p>
                    )}

                    {/* Rozbalovací detailní statistiky transparentnosti (0 Kč, čistě z meta.json) */}
                    {meta &&
                      (meta.chain_freshness?.length ||
                        meta.monthly_budget_history?.length ||
                        meta.flyers_processed_count !== undefined) && (
                        <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900/70">
                          <button
                            id="btn-toggle-detailed-stats"
                            type="button"
                            aria-expanded={detailedStatsOpen}
                            onClick={() => setDetailedStatsOpen((prev) => !prev)}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-semibold text-neutral-700 transition hover:bg-neutral-50 dark:text-neutral-200 dark:hover:bg-neutral-800/60"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <BarChart3 className="h-3.5 w-3.5 text-neutral-900 dark:text-neutral-100" />
                              <span>{t.aboutAppDetailedStatsBtn}</span>
                            </span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 text-neutral-400 transition-transform duration-200 ${
                                detailedStatsOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {detailedStatsOpen && (
                            <div className="space-y-3 border-t border-neutral-200 p-3 text-xs dark:border-neutral-800">
                              {/* 3 klíčové provozní ukazatele */}
                              <div className="grid grid-cols-3 gap-2">
                                <div className="rounded-lg bg-neutral-50 p-2 text-center dark:bg-neutral-800/60">
                                  <p className="text-sm font-extrabold tabular-nums text-neutral-900 dark:text-white">
                                    {meta.flyers_processed_count ?? 0}
                                  </p>
                                  <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                                    {t.statsFlyersProcessed}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-neutral-50 p-2 text-center dark:bg-neutral-800/60">
                                  <p className="text-sm font-extrabold tabular-nums text-neutral-900 dark:text-neutral-100">
                                    {meta.quarantine_caught_count ?? 0}
                                  </p>
                                  <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                                    {t.statsQualityGateCaught}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-neutral-50 p-2 text-center dark:bg-neutral-800/60">
                                  <p className="text-sm font-extrabold tabular-nums text-neutral-900 dark:text-white">
                                    {meta.receipt_prices_count ?? 0}
                                  </p>
                                  <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                                    {t.statsReceiptPrices}
                                  </p>
                                </div>
                              </div>

                              {/* Čerstvost letáků pro všech 5 řetězců */}
                              {meta.chain_freshness && meta.chain_freshness.length > 0 && (
                                <div className="space-y-1.5">
                                  <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                                    {t.statsChainFreshnessTitle}
                                  </p>
                                  <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
                                    {meta.chain_freshness.map((ch) => (
                                      <div
                                        key={ch.chain_id}
                                        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                                      >
                                        <div className="flex items-center gap-2">
                                          <span
                                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold tracking-tight ring-1 ring-black/10"
                                            style={getChainBadgeStyle(
                                              ch.chain_id,
                                              ch.accent_color
                                            )}
                                          >
                                            {ch.short_code}
                                          </span>
                                          <span className="font-semibold text-neutral-800 dark:text-neutral-100">
                                            {ch.name}
                                          </span>
                                          <span className="text-neutral-400">
                                            ({ch.flyers_count} {t.statsChainFlyersUnit})
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
                                          <span className="tabular-nums font-medium text-neutral-700 dark:text-neutral-300">
                                            {ch.active_offers_count} {t.statsChainOffersUnit}
                                          </span>
                                          {ch.last_flyer_valid_to && (
                                            <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[10px] dark:bg-neutral-800">
                                              {t.statsChainValidToPrefix}{' '}
                                              {formatDateShort(ch.last_flyer_valid_to, lang)}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Měsíční historie AI útrat */}
                              {meta.monthly_budget_history &&
                                meta.monthly_budget_history.length > 0 && (
                                  <div className="space-y-1.5">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-400">
                                      {t.statsMonthlyHistoryTitle}
                                    </p>
                                    <div className="space-y-1.5">
                                      {meta.monthly_budget_history.map((entry) => {
                                        const pct = Math.min(
                                          100,
                                          meta.budget_limit_czk > 0
                                            ? (entry.spent_czk / meta.budget_limit_czk) * 100
                                            : 0
                                        );
                                        return (
                                          <div
                                            key={entry.month_key}
                                            className="space-y-1 text-[11px]"
                                          >
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="font-mono font-semibold text-neutral-700 dark:text-neutral-200">
                                                {entry.month_key}
                                              </span>
                                              <span className="tabular-nums text-neutral-600 dark:text-neutral-300">
                                                <strong>
                                                  {formatCzk(entry.spent_czk, lang)}
                                                </strong>{' '}
                                                / {formatCzk(meta.budget_limit_czk, lang)} ·{' '}
                                                {entry.api_calls} {t.statsMonthlyCallsSuffix}
                                              </span>
                                            </div>
                                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
                                              <div
                                                className="h-full rounded-full bg-neutral-900 dark:bg-neutral-200"
                                                style={{ width: `${Math.max(2, pct)}%` }}
                                              />
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                              <div className="pt-0.5">
                                <a
                                  href="https://github.com/jhej106/cenovy-kompas/issues/new?template=regular_price_submission.yml"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-900 hover:underline dark:text-neutral-100"
                                >
                                  <span>{t.statsAddReceiptLink}</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                    <div className="flex flex-wrap items-end justify-between gap-3 border-t border-neutral-200 pt-3 dark:border-neutral-700/70">
                      <div className="flex flex-col items-start gap-2">
                        {AUTHOR_PROFILE.liberapayUrl.trim() !== '' && (
                          <a
                            href={AUTHOR_PROFILE.liberapayUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-neutral-950 shadow-sm transition hover:bg-amber-400"
                          >
                            <Heart className="h-3.5 w-3.5 fill-current" />
                            <span>{t.aboutAppSupportBtn}</span>
                            <ExternalLink className="h-3 w-3 opacity-80" />
                          </a>
                        )}
                        <button
                          id="btn-open-roadmap"
                          type="button"
                          onClick={onOpenRoadmap}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition hover:border-neutral-500 hover:text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-neutral-400"
                        >
                          <MapIcon className="h-3.5 w-3.5 text-neutral-900 dark:text-neutral-100" />
                          <span>{t.aboutAppRoadmapBtn}</span>
                        </button>
                      </div>
                      <span className="font-mono text-[10px] tracking-wide text-neutral-400 dark:text-neutral-500">
                        Cenový Kompas v1.7.3 · by jhej106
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
