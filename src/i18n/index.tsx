import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { TRANSLATIONS, type Lang } from './translations';
import { getSetting, setSetting } from '../lib/settings';

interface I18nCtx {
  lang: Lang;
  t: (key: string) => string;
  setLang: (l: Lang) => void;
}

const Ctx = createContext<I18nCtx>({ lang: 'uz', t: (k) => k, setLang: () => {} });

export function useT(): I18nCtx {
  return useContext(Ctx);
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => getSetting<Lang>('lang', 'uz'));

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    setSetting('lang', l);
  }, []);

  const t = useCallback(
    (key: string): string => {
      const dict = TRANSLATIONS[lang] ?? TRANSLATIONS.uz;
      return dict[key] ?? TRANSLATIONS.uz[key] ?? key;
    },
    [lang]
  );

  const value = useMemo(() => ({ lang, t, setLang }), [lang, t, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
