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
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { AUTHOR_PROFILE } from '../constants/author';
import { ALL_CATEGORIES, getCategoryLabel } from '../constants/categories';
import { useI18n } from '../i18n/I18nContext';
import { GRADE_LABELS, TRANSLATIONS } from '../i18n/translations';
import type { ApiMeta, CategorySlug } from '../types';
import {
  formatCounted,
  formatCzk,
  formatDateShort,
  getChainBadgeStyle,
} from '../utils/formatters';
import {
  MOTION_MS,
  triggerHaptic,
  useDoubleTapGuard,
  useModalBehavior,
  usePresence,
} from '../utils/tactile';
import { LiquidFillAnchor, LiquidFillButton } from './LiquidFill';
import { LiquidProgressBar, SlotRollText, SmoothAccordion } from './MotionPrimitives';
import { SlidingSegmentedControl, SquishToggle } from './TactileControls';

export type LegalModalTab = 'methodology' | 'legal' | 'privacy';

interface LegalMethodologyModalProps {
  isOpen: boolean;
  initialTab: LegalModalTab;
  onClose: () => void;
  meta: ApiMeta | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  amoledMode: boolean;
  onToggleAmoledMode: () => void;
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
  onNotify?: (message: string) => void;
}

export function LegalMethodologyModal({
  isOpen,
  initialTab,
  onClose,
  meta,
  darkMode,
  onToggleDarkMode,
  amoledMode,
  onToggleAmoledMode,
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
  onNotify,
}: LegalMethodologyModalProps) {
  const { lang, targetLang, setLang, t } = useI18n();
  const tTarget = TRANSLATIONS[targetLang];
  const { mounted, isExiting } = usePresence(isOpen, MOTION_MS.modalExit);
  const modalCardRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const guardTap = useDoubleTapGuard(350);

  const [tab, setTab] = useState<LegalModalTab>(initialTab);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importShakeKey, setImportShakeKey] = useState(0);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [activeInfoDrawer, setActiveInfoDrawer] = useState<
    'none' | 'about_me' | 'about_app'
  >('none');
  const [detailedStatsOpen, setDetailedStatsOpen] = useState(false);

  useModalBehavior(isOpen, onClose, modalCardRef);

  useEffect(() => {
    setTab(initialTab);
    setConfirmWipe(false);
    setImportMessage(null);
    setActiveInfoDrawer('none');
    setDetailedStatsOpen(false);
  }, [initialTab, isOpen]);

  if (!mounted) return null;

  const handleDownloadBackup = () => {
    guardTap(() => {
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
      triggerHaptic(8);
      onNotify?.(t.toastBackupDownloaded);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      onImportBackup(text);
      setImportMessage(null);
      triggerHaptic(8);
    } catch (err: unknown) {
      const isFormatErr =
        err instanceof Error && err.message === 'INVALID_BACKUP_FORMAT';
      setImportMessage(isFormatErr ? t.backupInvalidError : t.backupReadError);
      setImportShakeKey((k) => k + 1);
      triggerHaptic(14);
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
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4 ${
        isExiting ? 'v2-backdrop-exit pointer-events-none' : 'v2-backdrop-enter'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div
        ref={modalCardRef}
        className={`flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-h-[88dvh] sm:rounded-2xl dark:border-neutral-800 dark:bg-[#141414] ${
          isExiting ? 'v2-sheet-exit' : 'v2-sheet-enter'
        }`}
      >
        <div className="mx-auto mb-0.5 mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-neutral-300 sm:hidden dark:bg-neutral-700" />

        {/* Záhlaví */}
        <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 sm:px-5 sm:py-4 [@media(max-height:500px)]:py-2 dark:border-neutral-800">
          <h2
            id="legal-modal-title"
            className="v2-lang-wave truncate text-base font-bold text-neutral-950 dark:text-white"
            style={{ '--lang-wave-idx': 0 } as CSSProperties}
          >
            {t.legalModalTitle}
          </h2>
          <button
            id="btn-close-legal-modal"
            type="button"
            onClick={onClose}
            aria-label={t.legalCloseAria}
            className="tactile-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Záložky (SlidingSegmentedControl s želatinovým nárazem do stěny – Varianta 1) */}
        <div className="border-b border-neutral-200 bg-neutral-50/70 px-4 py-2.5 sm:px-5 dark:border-neutral-800 dark:bg-neutral-900/60">
          <SlidingSegmentedControl<LegalModalTab>
            ariaLabel={t.legalModalTitle}
            value={tab}
            onChange={setTab}
            size="sm"
            wallImpact
            className="w-full"
            options={[
              {
                id: 'tab-legal-methodology',
                value: 'methodology',
                label: (
                  <>
                    <BookOpen className="hidden h-3.5 w-3.5 sm:block" />
                    <span className="sm:hidden">
                      <SlotRollText
                        text={tTarget.tabMethodologyShort}
                        splitBy="word"
                        charStepMs={28}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <SlotRollText
                        text={tTarget.tabMethodology}
                        splitBy="word"
                        charStepMs={28}
                      />
                    </span>
                  </>
                ),
              },
              {
                id: 'tab-legal-compliance',
                value: 'legal',
                label: (
                  <>
                    <Scale className="hidden h-3.5 w-3.5 sm:block" />
                    <span className="sm:hidden">
                      <SlotRollText
                        text={tTarget.tabLegalShort}
                        splitBy="word"
                        charStepMs={28}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <SlotRollText
                        text={tTarget.tabLegal}
                        splitBy="word"
                        charStepMs={28}
                      />
                    </span>
                  </>
                ),
              },
              {
                id: 'tab-legal-privacy',
                value: 'privacy',
                label: (
                  <>
                    <ShieldCheck className="hidden h-3.5 w-3.5 sm:block" />
                    <span className="sm:hidden">
                      <SlotRollText
                        text={tTarget.tabPrivacyShort}
                        splitBy="word"
                        charStepMs={28}
                      />
                    </span>
                    <span className="hidden sm:inline">
                      <SlotRollText
                        text={tTarget.tabPrivacy}
                        splitBy="word"
                        charStepMs={28}
                      />
                    </span>
                  </>
                ),
              },
            ]}
          />
        </div>

        {/* Obsah */}
        <div
          className="safe-bottom-sheet v2-lang-wave flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pt-4 text-xs leading-relaxed text-neutral-700 sm:px-5 sm:pt-5 dark:text-neutral-300"
          style={{ '--lang-wave-idx': 1 } as CSSProperties}
        >
          {tab === 'methodology' && (
            <div className="space-y-4">
              <p>
                <strong>Cenový Kompas</strong> {t.methIntroPre}
                <code>{lang === 'en' ? 'CZK/kg' : 'Kč/kg'}</code>,{' '}
                <code>{lang === 'en' ? 'CZK/l' : 'Kč/l'}</code>,{' '}
                <code>{lang === 'en' ? 'CZK/pcs' : 'Kč/ks'}</code>
                {t.methIntroPost}
              </p>

              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-800/40">
                <h3 className="mb-2 font-bold text-neutral-950 dark:text-white">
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
                <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                  <h4 className="font-bold text-neutral-950 dark:text-white">
                    {t.methCapTitle}
                  </h4>
                  <p className="mt-1">
                    {t.methCapBodyPre} <strong>35 {t.pointsFull}</strong>.{' '}
                    {t.methCapBodyPost}
                  </p>
                </div>
                <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                  <h4 className="font-bold text-neutral-950 dark:text-white">
                    {t.methShrinkTitle}
                  </h4>
                  <p className="mt-1">
                    {t.methShrinkBodyPre} <strong>3 %</strong> {t.methShrinkBodyPost}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                <h4 className="mb-1.5 font-bold text-neutral-950 dark:text-white">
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
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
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

              <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                {t.legalDisclaimerNote}
              </p>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4">
              {meta && (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-800/40">
                  <h3 className="font-bold text-neutral-950 dark:text-white">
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
                  <p className="mt-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                    {t.statusBudgetLine} ({meta.budget_month_key}):{' '}
                    {formatCzk(meta.budget_spent_czk, lang)} {t.statusBudgetOf}{' '}
                    {formatCzk(meta.budget_limit_czk, lang)}.
                  </p>
                </div>
              )}

              {/* Přepínače jazyka, vzhledu a Open Food Facts */}
              <div className="space-y-2 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-bold text-neutral-950 dark:text-white">
                      {t.languageSettingTitle}
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {t.languageSettingDesc}
                    </p>
                  </div>
                  <SlidingSegmentedControl<'cs' | 'en'>
                    ariaLabel={t.languageSettingTitle}
                    value={targetLang}
                    onChange={setLang}
                    tone="contrast"
                    options={[
                      { id: 'btn-lang-cs', value: 'cs', label: 'CZ' },
                      { id: 'btn-lang-en', value: 'en', label: 'EN' },
                    ]}
                  />
                </div>

                <hr className="border-neutral-100 dark:border-neutral-800" />

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-bold text-neutral-950 dark:text-white">
                      {t.darkModeTitle}
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {t.darkModeDesc}
                    </p>
                  </div>
                  <SquishToggle
                    checked={darkMode}
                    onChange={() => onToggleDarkMode()}
                    ariaLabel={t.darkModeTitle}
                  />
                </div>

                <hr className="border-neutral-100 dark:border-neutral-800" />

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-bold text-neutral-950 dark:text-white">
                      {t.amoledModeTitle}
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {t.amoledModeDesc}
                    </p>
                  </div>
                  <SquishToggle
                    id="btn-toggle-amoled-mode"
                    checked={amoledMode}
                    onChange={() => onToggleAmoledMode()}
                    ariaLabel={t.amoledModeTitle}
                  />
                </div>

                <hr className="border-neutral-100 dark:border-neutral-800" />

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-bold text-neutral-950 dark:text-white">
                      {t.offTitle}
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {t.offDescPre} <code>world.openfoodfacts.org</code> {t.offDescMid}{' '}
                      <strong>ODbL / CC-BY-SA 3.0</strong>.
                    </p>
                  </div>
                  <SquishToggle
                    id="btn-toggle-openfoodfacts"
                    checked={openFoodFactsEnabled}
                    onChange={(next) => onSetOpenFoodFactsEnabled(next)}
                    ariaLabel={t.offTitle}
                  />
                </div>

                <hr className="border-neutral-100 dark:border-neutral-800" />

                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-bold text-neutral-950 dark:text-white">
                      {t.notifSettingTitle}
                    </p>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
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
                  <SquishToggle
                    id="btn-toggle-watchlist-notifications"
                    checked={notificationsEnabled}
                    disabled={
                      !notificationsSupported ||
                      (notificationsPermission === 'denied' && !notificationsEnabled)
                    }
                    ariaLabel={t.notifSettingTitle}
                    onChange={() => {
                      if (notificationsEnabled) {
                        onDisableNotifications();
                      } else {
                        void onEnableNotifications();
                      }
                    }}
                  />
                </div>

                {/* Skryté kategorie */}
                <div className="space-y-2 border-t border-neutral-100 pt-3 dark:border-neutral-800">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-neutral-950 dark:text-white">
                        {t.hiddenCatsTitle}
                      </p>
                      <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                        {t.hiddenCatsDesc}
                      </p>
                    </div>
                    {hiddenCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(5);
                          onClearHiddenCategories();
                        }}
                        className="v2-hover-underline min-h-[36px] shrink-0 text-[11px] font-medium text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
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
                          onClick={() => {
                            triggerHaptic(5);
                            onToggleHiddenCategory(cat);
                          }}
                          className={`tactile-press min-h-[36px] rounded-md border px-2.5 text-[11px] font-medium ${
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
              <div className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
                <h3 className="font-bold text-neutral-950 dark:text-white">
                  {t.gdprTitle}
                </h3>
                <p className="mt-1">
                  {t.gdprBodyPre} <strong>{t.gdprBodyBold}</strong> (
                  <code>localStorage</code>). {t.gdprBodyPost}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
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
                    className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-700 hover:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t.importBackupBtn}</span>
                  </button>

                  {!confirmWipe ? (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(8);
                        setConfirmWipe(true);
                      }}
                      className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t.wipeDataBtn}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(12);
                        onWipeAllData();
                      }}
                      className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-rose-700 px-3 text-xs font-bold text-white hover:bg-rose-800"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>{t.confirmWipeBtn}</span>
                    </button>
                  )}
                </div>

                {importMessage && (
                  <p
                    key={importShakeKey}
                    role="alert"
                    className="v2-shake-error mt-2 text-xs font-semibold text-rose-700 dark:text-rose-400"
                  >
                    {importMessage}
                  </p>
                )}
              </div>

              {/* Malá tlačítka "O mně" a "O aplikaci" (#14 Accordion Smooth) */}
              <div className="pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    id="btn-toggle-about-me"
                    type="button"
                    aria-expanded={activeInfoDrawer === 'about_me'}
                    onClick={() => {
                      triggerHaptic(5);
                      setActiveInfoDrawer((prev) =>
                        prev === 'about_me' ? 'none' : 'about_me'
                      );
                    }}
                    className={`tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold ${
                      activeInfoDrawer === 'about_me'
                        ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-300 dark:bg-neutral-800 dark:text-white'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-500 hover:text-neutral-950 dark:border-neutral-800 dark:bg-neutral-800/70 dark:text-neutral-300 dark:hover:border-neutral-400 dark:hover:text-white'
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
                    onClick={() => {
                      triggerHaptic(5);
                      setActiveInfoDrawer((prev) =>
                        prev === 'about_app' ? 'none' : 'about_app'
                      );
                    }}
                    className={`tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold ${
                      activeInfoDrawer === 'about_app'
                        ? 'border-neutral-900 bg-neutral-100 text-neutral-950 dark:border-neutral-300 dark:bg-neutral-800 dark:text-white'
                        : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-500 hover:text-neutral-950 dark:border-neutral-800 dark:bg-neutral-800/70 dark:text-neutral-300 dark:hover:border-neutral-400 dark:hover:text-white'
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

                <SmoothAccordion open={activeInfoDrawer === 'about_me'} id="drawer-about-me">
                  <div className="pt-2.5">
                    <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 dark:border-neutral-800 dark:bg-neutral-800/40">
                      <div>
                        <p className="font-bold text-neutral-950 dark:text-white">
                          {AUTHOR_PROFILE.name}
                        </p>
                        <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-300">
                          {authorBio}
                        </p>
                        {AUTHOR_PROFILE.funFact.trim() !== '' && (
                          <p className="mt-1.5 text-xs text-neutral-700 dark:text-neutral-200">
                            <span className="font-semibold text-neutral-950 dark:text-neutral-100">
                              Fun fact:
                            </span>{' '}
                            {AUTHOR_PROFILE.funFact}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {AUTHOR_PROFILE.liberapayUrl.trim() !== '' && (
                          <LiquidFillAnchor
                            href={AUTHOR_PROFILE.liberapayUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            tone="amber"
                            invertTextOnFill
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-500 bg-amber-50 px-3 text-xs font-bold text-amber-950 shadow-sm dark:border-amber-500/80 dark:bg-amber-950/50 dark:text-amber-200"
                          >
                            <Heart className="h-3.5 w-3.5 fill-current" />
                            <span>{authorLiberapayLabel}</span>
                            <ExternalLink className="h-3 w-3 opacity-80" />
                          </LiquidFillAnchor>
                        )}

                        {AUTHOR_PROFILE.links.map((item) => (
                          <a
                            key={item.url + item.label}
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-700 hover:border-neutral-500 hover:text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-neutral-400"
                          >
                            <span>
                              {lang === 'en' && item.labelEn ? item.labelEn : item.label}
                            </span>
                            <ExternalLink className="h-3 w-3 text-neutral-500 dark:text-neutral-400" />
                          </a>
                        ))}
                      </div>

                      <div className="space-y-1">
                        {AUTHOR_PROFILE.liberapayUrl.trim() !== '' && (
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                            {t.voluntarySupportNote}
                          </p>
                        )}
                        {AUTHOR_PROFILE.smallNote.trim() !== '' && (
                          <p className="text-[10px] tracking-wide text-neutral-500 dark:text-neutral-400">
                            {AUTHOR_PROFILE.smallNote}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </SmoothAccordion>

                <SmoothAccordion open={activeInfoDrawer === 'about_app'} id="drawer-about-app">
                  <div className="pt-2.5">
                    <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 dark:border-neutral-800 dark:bg-neutral-800/40">
                      <div>
                        <p className="font-bold text-neutral-950 dark:text-white">
                          {t.aboutAppTitle}
                        </p>
                        <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-300">
                          {t.aboutAppDesc}
                        </p>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
                            {t.aboutAppServersLabel}
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            {t.aboutAppServersValue}
                          </p>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                            GitHub Pages + GitHub Actions
                          </p>
                        </div>

                        <div className="rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-700 dark:bg-neutral-900">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
                            {t.aboutAppAiLabel} ({meta?.budget_month_key ?? t.aboutAppThisMonth})
                          </p>
                          <p className="mt-0.5 text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                            {meta ? formatCzk(meta.budget_spent_czk, lang) : '—'}
                            <span className="ml-1 text-xs font-normal text-neutral-600 dark:text-neutral-400">
                              {t.aboutAppCapPrefix}{' '}
                              {meta
                                ? formatCzk(meta.budget_limit_czk, lang)
                                : lang === 'en'
                                  ? '80 CZK'
                                  : '80 Kč'}
                            </span>
                          </p>
                          <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                            {t.aboutAppAiSub}
                          </p>
                        </div>
                      </div>

                      {meta && (
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                          {t.aboutAppStatsPrefix}{' '}
                          <strong className="text-neutral-800 dark:text-neutral-200">
                            {meta.active_offers_count}
                          </strong>{' '}
                          {t.aboutAppStatsOffers} ·{' '}
                          <strong className="text-neutral-800 dark:text-neutral-200">
                            {meta.products_count}
                          </strong>{' '}
                          {t.aboutAppStatsProducts} ·{' '}
                          <strong className="text-neutral-800 dark:text-neutral-200">
                            {meta.chains_count}
                          </strong>{' '}
                          {t.aboutAppStatsChains} ({meta.branches_count}{' '}
                          {t.aboutAppStatsBranches}).
                        </p>
                      )}

                      {meta &&
                        (meta.chain_freshness?.length ||
                          meta.monthly_budget_history?.length ||
                          meta.flyers_processed_count !== undefined) && (
                          <div className="overflow-hidden rounded-lg border border-neutral-200 bg-white dark:border-neutral-700 dark:bg-neutral-900/70">
                            <button
                              id="btn-toggle-detailed-stats"
                              type="button"
                              aria-expanded={detailedStatsOpen}
                              onClick={() => {
                                triggerHaptic(5);
                                setDetailedStatsOpen((prev) => !prev);
                              }}
                              className={`v2-accordion-trigger flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50 dark:text-neutral-200 dark:hover:bg-neutral-800/60 ${
                                detailedStatsOpen ? 'rounded-t-lg' : 'rounded-lg'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <BarChart3 className="h-3.5 w-3.5 text-neutral-900 dark:text-neutral-100" />
                                <span>{t.aboutAppDetailedStatsBtn}</span>
                              </span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 text-neutral-500 transition-transform duration-200 dark:text-neutral-400 ${
                                  detailedStatsOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>

                            <SmoothAccordion open={detailedStatsOpen}>
                              <div className="space-y-3 border-t border-neutral-200 p-3 text-xs dark:border-neutral-800">
                                <div className="grid grid-cols-3 gap-2">
                                  <div className="rounded-lg bg-neutral-50 p-2 text-center dark:bg-neutral-800/60">
                                    <p className="text-sm font-extrabold tabular-nums text-neutral-950 dark:text-white">
                                      {meta.flyers_processed_count ?? 0}
                                    </p>
                                    <p className="text-[10px] text-neutral-600 dark:text-neutral-400">
                                      {t.statsFlyersProcessed}
                                    </p>
                                  </div>
                                  <div className="rounded-lg bg-neutral-50 p-2 text-center dark:bg-neutral-800/60">
                                    <p className="text-sm font-extrabold tabular-nums text-neutral-950 dark:text-neutral-100">
                                      {meta.quarantine_caught_count ?? 0}
                                    </p>
                                    <p className="text-[10px] text-neutral-600 dark:text-neutral-400">
                                      {t.statsQualityGateCaught}
                                    </p>
                                  </div>
                                  <div className="rounded-lg bg-neutral-50 p-2 text-center dark:bg-neutral-800/60">
                                    <p className="text-sm font-extrabold tabular-nums text-neutral-950 dark:text-white">
                                      {meta.receipt_prices_count ?? 0}
                                    </p>
                                    <p className="text-[10px] text-neutral-600 dark:text-neutral-400">
                                      {t.statsReceiptPrices}
                                    </p>
                                  </div>
                                </div>

                                {meta.chain_freshness && meta.chain_freshness.length > 0 && (
                                  <div className="space-y-1.5">
                                    <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
                                      {t.statsChainFreshnessTitle}
                                    </p>
                                    <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
                                      {meta.chain_freshness.map((ch) => (
                                        <div
                                          key={ch.chain_id}
                                          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 text-[11px]"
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
                                            <span className="text-neutral-600 dark:text-neutral-400">
                                              (
                                              {formatCounted(
                                                ch.flyers_count,
                                                lang,
                                                ['leták', 'letáky', 'letáků'],
                                                ['flyer', 'flyers']
                                              )}
                                              )
                                            </span>
                                          </div>
                                          <div className="flex items-center gap-2 text-neutral-600 dark:text-neutral-400">
                                            <span className="font-medium tabular-nums text-neutral-800 dark:text-neutral-200">
                                              {formatCounted(
                                                ch.active_offers_count,
                                                lang,
                                                ['nabídka', 'nabídky', 'nabídek'],
                                                ['offer', 'offers']
                                              )}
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

                                {meta.monthly_budget_history &&
                                  meta.monthly_budget_history.length > 0 && (
                                    <div className="space-y-1.5">
                                      <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-600 dark:text-neutral-400">
                                        {t.statsMonthlyHistoryTitle}
                                      </p>
                                      <div className="space-y-2">
                                        {meta.monthly_budget_history.map((entry) => {
                                          const ratio =
                                            meta.budget_limit_czk > 0
                                              ? Math.min(
                                                  1,
                                                  Math.max(
                                                    0.02,
                                                    entry.spent_czk / meta.budget_limit_czk
                                                  )
                                                )
                                              : 0;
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
                                              <LiquidProgressBar ratio={ratio} />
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
                                    className="v2-hover-underline inline-flex min-h-[32px] items-center gap-1 text-[11px] font-semibold text-neutral-900 dark:text-neutral-100"
                                  >
                                    <span>{t.statsAddReceiptLink}</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                </div>
                              </div>
                            </SmoothAccordion>
                          </div>
                        )}

                      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-neutral-200 pt-3 dark:border-neutral-700/70">
                        <div className="flex flex-col items-start gap-2">
                          {AUTHOR_PROFILE.liberapayUrl.trim() !== '' && (
                            <LiquidFillAnchor
                              href={AUTHOR_PROFILE.liberapayUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              tone="amber"
                              invertTextOnFill
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-500 bg-amber-50 px-3 text-xs font-bold text-amber-950 shadow-sm dark:border-amber-500/80 dark:bg-amber-950/50 dark:text-amber-200"
                            >
                              <Heart className="h-3.5 w-3.5 fill-current" />
                              <span>{t.aboutAppSupportBtn}</span>
                              <ExternalLink className="h-3 w-3 opacity-80" />
                            </LiquidFillAnchor>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            <LiquidFillButton
                              id="btn-open-roadmap"
                              type="button"
                              tone="emerald"
                              onClick={onOpenRoadmap}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                            >
                              <MapIcon className="h-3.5 w-3.5" />
                              <span>{t.aboutAppRoadmapBtn}</span>
                            </LiquidFillButton>
                            <a
                              id="link-about-app-github"
                              href="https://github.com/jhej106/cenovy-kompas"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn-ink-fill btn-ink-fill-neutral tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-700 hover:border-neutral-500 hover:text-neutral-950 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-neutral-400"
                            >
                              <span>{t.aboutAppGithubBtn}</span>
                              <ExternalLink className="h-3 w-3 text-neutral-500 dark:text-neutral-400" />
                            </a>
                          </div>
                        </div>
                        <span className="font-mono text-[10px] tracking-wide text-neutral-500 dark:text-neutral-400">
                          Cenový Kompas V2 · by jhej106
                        </span>
                      </div>
                    </div>
                  </div>
                </SmoothAccordion>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
