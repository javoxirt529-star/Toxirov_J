import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Shield,
  AlertTriangle,
  CheckCircle2,
  Swords,
  Camera,
  Trophy,
  Globe
} from 'lucide-react';
import { supabase, configured } from './lib/supabase';
import { AUTH_KEY_ART_URL } from './levels';
import { useT } from './i18n';
import { LANGS } from './i18n/translations';
import { BrandCrest } from './components/BrandCrest';
import { Privacy } from './pages/Privacy';
import { Terms } from './pages/Terms';
import { CENTRAL_ASIA_COUNTRIES, getCitiesForCountry } from './lib/centralAsia';

type Mode = 'login' | 'register' | 'forgot' | 'reset';
type TFn = (key: string) => string;

const USERNAME_RE = /^[a-z0-9_]{3,16}$/;
const PASSWORD_MIN = 8;

function mapError(err: { message?: string } | null, t: TFn): string {
  const m = (err?.message || '').toLowerCase();
  if (m.includes('invalid login')) return t('auth.err.invalidLogin');
  if (m.includes('user already registered')) return t('auth.err.registered');
  if (m.includes('password should be at least')) return t('auth.err.passwordShort');
  if (m.includes('unable to validate email')) return t('auth.err.emailInvalid');
  if (m.includes('rate limit')) return t('auth.err.rateLimit');
  if (m.includes('expired')) return t('auth.err.expired');
  if (m.includes('email not confirmed')) return t('auth.err.notConfirmed');
  return t('auth.err.generic');
}

interface Props {
  onDemoStart?: (email: string, fullName?: string, location?: { country?: string | null; city?: string | null }) => void;
}

export function Auth({ onDemoStart }: Props) {
  const { t, lang, setLang } = useT();
  const [mode, setMode] = useState<Mode>('login');
  const [loginType, setLoginType] = useState<'email' | 'username'>('email');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState('UZ');
  const [city, setCity] = useState('Toshkent');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [legal, setLegal] = useState<'privacy' | 'terms' | null>(null);

  useEffect(() => {
    if (!configured) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('reset');
        setError('');
        setInfo('');
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  function handleDemoEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError(t('auth.demoEmailErr'));
      return;
    }
    if (!country || !city) {
      setError(t('location.missing'));
      return;
    }
    onDemoStart?.(clean, fullName.trim() || undefined, { country, city });
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!password) {
      setError(t('auth.err.passwordRequired'));
      return;
    }
    setBusy(true);
    try {
      if (loginType === 'email') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setError(t('auth.err.emailInvalid'));
          return;
        }
        const { error: sErr } = await supabase.auth.signInWithPassword({ email, password });
        if (sErr) setError(mapError(sErr, t));
      } else {
        const un = username.trim().toLowerCase();
        if (!USERNAME_RE.test(un)) {
          setError(t('auth.err.usernameFormat'));
          return;
        }
        const url = import.meta.env.VITE_SUPABASE_URL;
        const res = await fetch(`${url}/functions/v1/username-login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: un, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error || !data.access_token) {
          setError(data.error || t('auth.err.loginGeneric'));
          return;
        }
        const { error: sErr } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token
        });
        if (sErr) setError(mapError(sErr, t));
      }
    } catch {
      setError(t('auth.err.generic'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    const fn = fullName.trim();
    const un = username.trim().toLowerCase();
    if (fn.length < 2 || fn.length > 60) {
      setError(t('auth.err.nameShort'));
      return;
    }
    if (!USERNAME_RE.test(un)) {
      setError(t('auth.err.usernameFormat'));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(t('auth.err.emailInvalid'));
      return;
    }
    if (password.length < PASSWORD_MIN) {
      setError(t('auth.err.passwordShort'));
      return;
    }
    if (password !== confirm) {
      setError(t('auth.err.passwordMismatch'));
      return;
    }
    if (!country || !city) {
      setError(t('location.missing'));
      return;
    }
    setBusy(true);
    try {
      const { data: avail, error: rpcErr } = await supabase.rpc('username_available', { u: un });
      if (rpcErr) throw rpcErr;
      if (!avail) {
        setError(t('auth.err.usernameTaken'));
        return;
      }
      const { data, error: sErr } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fn, username: un, country, city }, emailRedirectTo: window.location.origin }
      });
      if (sErr) {
        setError(mapError(sErr, t));
        return;
      }
      setInfo(data.user && !data.session ? t('auth.info.confirmSent') : t('auth.info.registered'));
    } catch {
      setError(t('auth.err.generic'));
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(t('auth.err.emailInvalid'));
      return;
    }
    setBusy(true);
    try {
      const { error: sErr } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (sErr) {
        setError(mapError(sErr, t));
        return;
      }
      setInfo(t('auth.info.resetSent'));
    } catch {
      setError(t('auth.err.generic'));
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (password.length < PASSWORD_MIN) {
      setError(t('auth.err.passwordShort'));
      return;
    }
    if (password !== confirm) {
      setError(t('auth.err.passwordMismatch'));
      return;
    }
    setBusy(true);
    try {
      const { error: sErr } = await supabase.auth.updateUser({ password });
      if (sErr) {
        setError(mapError(sErr, t));
        return;
      }
      await supabase.auth.signOut();
      setInfo(t('auth.info.passwordUpdated'));
      setMode('login');
      setPassword('');
      setConfirm('');
    } catch {
      setError(t('auth.err.generic'));
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    'w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.12] text-[#F5F2EB] placeholder:text-[#6E7382] text-sm focus:border-[#FF5C1A] focus:outline-none transition-colors';

  const benefits = [
    { Icon: Camera, title: t('auth.benefit1Title'), desc: t('auth.benefit1Desc'), accent: '#FF5C1A' },
    { Icon: Trophy, title: t('auth.benefit2Title'), desc: t('auth.benefit2Desc'), accent: '#EAB308' },
    { Icon: Globe, title: t('auth.benefit3Title'), desc: t('auth.benefit3Desc'), accent: '#38BDF8' }
  ];

  return (
    <div className="min-h-dvh bg-[#09090B] grid lg:grid-cols-12 items-stretch overflow-x-clip">
      {/* Left Dramatic Boss Arena Stage */}
      <div className="relative lg:col-span-7 min-h-[300px] sm:min-h-[380px] lg:min-h-dvh overflow-hidden flex flex-col justify-between p-5 pt-[max(1.25rem,var(--safe-top))] pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] sm:p-10 xl:p-14">
        <img
          src={AUTH_KEY_ART_URL}
          alt="Pushup Legends Arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/58 to-[#09090B]/75" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/80 via-[#09090B]/25 to-[#09090B]" />
        <div className="absolute -bottom-24 -left-24 w-80 h-80 rounded-full bg-[#FF5C1A]/15 blur-3xl pointer-events-none" />

        {/* Top Bar: Brand + Persisted Language Selector */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <BrandCrest size={36} />
            <span className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wider text-[#F5F2EB] whitespace-nowrap">
              Pushup Legends
            </span>
          </div>

          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center p-1 rounded-lg bg-[#09090B]/75 border border-white/[0.12] backdrop-blur-sm shrink-0"
          >
            {LANGS.map((l) => {
              const active = lang === l.code;
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setLang(l.code)}
                  className={`min-h-[34px] px-2.5 sm:px-3 rounded-md text-[11px] font-mono font-bold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#FF5C1A] text-[#09090B]'
                      : 'text-[#C4C8D4] hover:text-[#F5F2EB]'
                  }`}
                >
                  {l.code}
                </button>
              );
            })}
          </div>
        </div>

        {/* Hero Copy + 3 Core Player Benefits */}
        <div className="relative z-10 max-w-2xl mt-8 lg:mt-0 space-y-5 sm:space-y-6">
          <div>
            <h1 className="font-display text-4xl sm:text-6xl xl:text-7xl font-extrabold uppercase text-[#F5F2EB] leading-[0.94] [text-wrap:balance]">
              {t('auth.heroTitle1')}
              <br />
              <span className="text-[#FF5C1A]">{t('auth.heroTitle2')}</span>
            </h1>
            <p className="text-xs sm:text-base text-[#D1D5DB] mt-3 sm:mt-4 max-w-lg leading-relaxed">
              {t('auth.heroSubtitle')}
            </p>
          </div>

          {/* 3 Core Benefits */}
          <div className="grid sm:grid-cols-3 gap-2.5 sm:gap-3 pt-1">
            {benefits.map(({ Icon, title, desc, accent }) => (
              <div
                key={title}
                className="rounded-xl bg-[#111318]/85 border border-white/[0.1] backdrop-blur-sm p-3.5 sm:p-4 space-y-1.5"
              >
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center border"
                  style={{
                    backgroundColor: `${accent}18`,
                    borderColor: `${accent}45`,
                    color: accent
                  }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#F5F2EB] leading-snug">
                  {title}
                </div>
                <p className="text-[11px] text-[#9CA3AF] leading-relaxed">
                  {desc}
                </p>
              </div>
            ))}
          </div>

          {/* Clean Inline Meta Strip */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] sm:text-xs font-mono text-[#9CA3AF] tabular-nums">
            <span className="whitespace-nowrap">{t('auth.statMaps')}</span>
            <span className="text-white/20">·</span>
            <span className="whitespace-nowrap">{t('auth.statBosses')}</span>
            <span className="text-white/20">·</span>
            <span className="whitespace-nowrap">{t('auth.statLevels')}</span>
            <span className="text-white/20">·</span>
            <span className="text-[#EAB308] font-bold whitespace-nowrap">{t('auth.statBonus')}</span>
          </div>
        </div>
      </div>

      {/* Right Entry Panel */}
      <div className="lg:col-span-5 flex flex-col justify-center p-5 pb-[max(1.75rem,var(--safe-bottom))] pl-[max(1.25rem,var(--safe-left))] pr-[max(1.25rem,var(--safe-right))] sm:p-10 xl:p-12 bg-[#09090B] lg:border-l border-white/[0.06]">
        <div className="w-full max-w-md mx-auto">
          {!configured ? (
            <form onSubmit={handleDemoEmailSubmit} noValidate>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] mb-2 leading-none">
                {t('auth.demoTitle')}
              </h2>
              <p className="text-xs sm:text-sm text-[#9398A6] leading-relaxed mb-5">
                {t('auth.demoSubtitle')}
              </p>

              {/* +25 YADRO Welcome Bonus */}
              <div className="mb-5 flex items-center gap-3 p-3.5 rounded-xl bg-[#1A160D] border border-[#EAB308]/40">
                <div className="w-10 h-10 shrink-0 rounded-lg bg-[#EAB308]/15 flex items-center justify-center text-[#EAB308] font-display text-lg font-extrabold tabular-nums">
                  +25
                </div>
                <div className="text-xs leading-snug min-w-0">
                  <div className="font-bold text-[#EAB308]">{t('auth.demoBonusTitle')}</div>
                  <div className="text-[#C4C8D4]">{t('auth.demoBonusDesc')}</div>
                </div>
              </div>

              {error && (
                <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-[#1D1214] border border-[#EF4444]/40 text-[#FECACA] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#EF4444]" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-3.5 mb-5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-mono text-[#9398A6]">{t('auth.demoEmailLabel')}</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    autoComplete="email"
                    className={inputClass}
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-mono text-[#9398A6]">{t('auth.demoNameLabel')}</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={t('auth.demoNamePlaceholder')}
                    maxLength={40}
                    className={inputClass}
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-mono text-[#9398A6]">{t('location.country')}</span>
                    <select
                      value={country}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCountry(next);
                        setCity(getCitiesForCountry(next)[0] ?? '');
                      }}
                      className={inputClass}
                    >
                      <option value="">{t('location.selectCountry')}</option>
                      {CENTRAL_ASIA_COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.names[lang]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs font-mono text-[#9398A6]">{t('location.city')}</span>
                    <select
                      value={city}
                      disabled={!country}
                      onChange={(e) => setCity(e.target.value)}
                      className={`${inputClass} disabled:opacity-50`}
                    >
                      <option value="">{t('location.selectCity')}</option>
                      {getCitiesForCountry(country).map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                data-start="true"
                className="w-full min-h-[54px] inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide transition-transform active:scale-[0.99] cursor-pointer shadow-lg shadow-[#FF5C1A]/20"
              >
                <Swords className="w-5 h-5 shrink-0" />
                <span className="truncate">{t('auth.demoCta')}</span>
                <ArrowRight className="w-5 h-5 shrink-0" />
              </button>

              <div className="mt-5 p-3.5 rounded-xl bg-[#111318] border border-white/[0.07] text-[11px] text-[#9398A6] flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-[#FF5C1A] shrink-0 mt-0.5" />
                <p className="leading-relaxed">{t('auth.demoFootnote')}</p>
              </div>

              <div className="mt-5 text-xs text-[#6E7382] flex flex-wrap items-center justify-center gap-3">
                <button type="button" onClick={() => setLegal('privacy')} className="hover:text-[#F5F2EB] transition-colors cursor-pointer">
                  {t('auth.privacy')}
                </button>
                <span>·</span>
                <button type="button" onClick={() => setLegal('terms')} className="hover:text-[#F5F2EB] transition-colors cursor-pointer">
                  {t('auth.terms')}
                </button>
              </div>
            </form>
          ) : (
            <div>
              {mode !== 'reset' && (
                <div className="grid grid-cols-2 p-1 rounded-lg bg-[#111318] border border-white/[0.08] mb-6">
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setError(''); setInfo(''); }}
                    className={`min-h-[42px] py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                      mode === 'login' ? 'bg-[#1E222C] text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                    }`}
                  >
                    {t('auth.login')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMode('register'); setError(''); setInfo(''); }}
                    className={`min-h-[42px] py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                      mode === 'register' ? 'bg-[#1E222C] text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                    }`}
                  >
                    {t('auth.register')}
                  </button>
                </div>
              )}

              {error && (
                <div className="mb-4 px-4 py-3 rounded-lg bg-[#1D1214] border border-[#EF4444]/40 text-[#FECACA] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#EF4444]" />
                  <span>{error}</span>
                </div>
              )}
              {info && (
                <div className="mb-4 px-4 py-3 rounded-lg bg-[#121914] border border-[#22C55E]/40 text-[#BBF7D0] text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#22C55E]" />
                  <span>{info}</span>
                </div>
              )}

              {mode === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setLoginType('email')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                        loginType === 'email' ? 'bg-[#FF5C1A]/15 text-[#FF8047]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                      }`}
                    >
                      {t('auth.loginEmail')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoginType('username')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                        loginType === 'username' ? 'bg-[#FF5C1A]/15 text-[#FF8047]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                      }`}
                    >
                      {t('auth.loginUsername')}
                    </button>
                  </div>

                  {loginType === 'email' ? (
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1.5">{t('auth.email')}</label>
                      <input
                        className={inputClass}
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t('auth.emailPlaceholder')}
                        autoComplete="email"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1.5">{t('auth.username')}</label>
                      <input
                        className={inputClass}
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={t('auth.usernamePlaceholder')}
                        autoComplete="username"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#9398A6] mb-1.5">{t('auth.password')}</label>
                    <input
                      className={inputClass}
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete="current-password"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[48px] py-3 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider transition-colors disabled:opacity-60 cursor-pointer shadow-lg shadow-[#FF5C1A]/15"
                  >
                    {busy ? t('auth.waiting') : t('auth.login')}
                  </button>

                  <div className="flex items-center justify-center text-xs text-[#9398A6] pt-1">
                    <button
                      type="button"
                      onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}
                      className="min-h-[36px] px-2 hover:text-[#F5F2EB] transition-colors cursor-pointer"
                    >
                      {t('auth.forgot')}
                    </button>
                  </div>
                </form>
              )}

              {mode === 'register' && (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('auth.fullName')}</label>
                    <input className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={60} />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('auth.username')}</label>
                    <input
                      className={inputClass}
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                      maxLength={16}
                      placeholder={t('auth.usernamePlaceholder')}
                    />
                    <p className="text-[11px] text-[#6E7382] mt-1">{t('auth.usernameHint')}</p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('auth.email')}</label>
                    <input
                      className={inputClass}
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('auth.emailPlaceholder')}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('location.country')}</label>
                      <select
                        value={country}
                        onChange={(e) => {
                          const next = e.target.value;
                          setCountry(next);
                          setCity(getCitiesForCountry(next)[0] ?? '');
                        }}
                        className={inputClass}
                      >
                        <option value="">{t('location.selectCountry')}</option>
                        {CENTRAL_ASIA_COUNTRIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.flag} {c.names[lang]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('location.city')}</label>
                      <select
                        value={city}
                        disabled={!country}
                        onChange={(e) => setCity(e.target.value)}
                        className={`${inputClass} disabled:opacity-50`}
                      >
                        <option value="">{t('location.selectCity')}</option>
                        {getCitiesForCountry(country).map((ct) => (
                          <option key={ct} value={ct}>
                            {ct}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('auth.password')}</label>
                      <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('auth.confirmPassword')}</label>
                      <input className={inputClass} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[48px] py-3 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider transition-colors disabled:opacity-60 cursor-pointer shadow-lg shadow-[#FF5C1A]/15"
                  >
                    {busy ? t('auth.waiting') : t('auth.registerBtn')}
                  </button>
                </form>
              )}

              {mode === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#9398A6] mb-1.5">{t('auth.email')}</label>
                    <input
                      className={inputClass}
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('auth.emailPlaceholder')}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[48px] py-3 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    {busy ? t('auth.waiting') : t('auth.forgotBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="w-full min-h-[40px] text-xs text-[#9398A6] hover:text-[#F5F2EB] cursor-pointer"
                  >
                    {t('auth.backToLogin')}
                  </button>
                </form>
              )}

              {mode === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4">
                  <p className="text-xs text-[#9398A6]">{t('auth.resetInfo')}</p>
                  <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('auth.newPassword')} />
                  <input className={inputClass} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t('auth.confirmPassword')} />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[48px] py-3 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    {busy ? t('auth.waiting') : t('auth.resetBtn')}
                  </button>
                </form>
              )}

              <div className="mt-7 pt-5 border-t border-white/[0.06] text-xs text-[#6E7382] flex flex-wrap items-center justify-center gap-3">
                <button type="button" onClick={() => setLegal('privacy')} className="hover:text-[#F5F2EB] transition-colors cursor-pointer">
                  {t('auth.privacy')}
                </button>
                <span>·</span>
                <button type="button" onClick={() => setLegal('terms')} className="hover:text-[#F5F2EB] transition-colors cursor-pointer">
                  {t('auth.terms')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {legal === 'privacy' && <Privacy onClose={() => setLegal(null)} />}
      {legal === 'terms' && <Terms onClose={() => setLegal(null)} />}
    </div>
  );
}
