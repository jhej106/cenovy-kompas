import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { STORAGE_KEYS } from '../constants/categories';
import { prefersReducedMotion } from '../utils/tactile';
import { TRANSLATIONS, type Language, type TranslationDict } from './translations';

export type LangTransitionPhase = 'idle' | 'leaving' | 'entering';

interface I18nContextValue {
  lang: Language;
  targetLang: Language;
  langPhase: LangTransitionPhase;
  setLang: (next: Language) => void;
  toggleLang: () => void;
  t: TranslationDict;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (stored === 'en' || stored === 'cs') {
      return stored;
    }
  } catch {
    // Fallback na výchozí češtinu
  }
  return 'cs';
}

const LANG_LEAVE_MS = 125;
const LANG_SETTLE_MS = 390;

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readInitialLanguage);
  const [targetLang, setTargetLang] = useState<Language>(lang);
  const [langPhase, setLangPhase] = useState<LangTransitionPhase>('idle');

  const targetLangRef = useRef<Language>(lang);
  const leaveTimerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const waveSeqRef = useRef(0);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    document.documentElement.dataset.langPhase = 'idle';
    return () => {
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
    };
  }, []);

  const setLang = useCallback((next: Language) => {
    if (next === targetLangRef.current) return;

    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    targetLangRef.current = next;
    setTargetLang(next);
    try {
      window.localStorage.setItem(STORAGE_KEYS.LANGUAGE, next);
    } catch {
      // Ignorováno při nedostupném localStorage
    }

    if (prefersReducedMotion()) {
      setLangState(next);
      setLangPhase('idle');
      document.documentElement.dataset.langPhase = 'idle';
      return;
    }

    waveSeqRef.current += 1;
    const waveId = waveSeqRef.current % 2 === 1 ? 'a' : 'b';
    document.documentElement.dataset.langWave = waveId;
    document.documentElement.dataset.langPhase = 'leaving';
    setLangPhase('leaving');

    leaveTimerRef.current = window.setTimeout(() => {
      leaveTimerRef.current = null;
      setLangState(next);
      document.documentElement.dataset.langPhase = 'entering';
      setLangPhase('entering');

      settleTimerRef.current = window.setTimeout(() => {
        settleTimerRef.current = null;
        document.documentElement.dataset.langPhase = 'idle';
        setLangPhase('idle');
      }, LANG_SETTLE_MS);
    }, LANG_LEAVE_MS);
  }, []);

  const toggleLang = useCallback(() => {
    setLang(targetLangRef.current === 'cs' ? 'en' : 'cs');
  }, [setLang]);

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      targetLang,
      langPhase,
      setLang,
      toggleLang,
      t: TRANSLATIONS[lang],
    }),
    [lang, targetLang, langPhase, setLang, toggleLang]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n musí být použit uvnitř <I18nProvider>.');
  }
  return ctx;
}
