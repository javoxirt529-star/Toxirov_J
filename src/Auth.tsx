import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Shield, AlertTriangle, CheckCircle2, Swords } from 'lucide-react';
import { supabase, configured } from './lib/supabase';
import { AUTH_KEY_ART_URL } from './levels';
import { useT } from './i18n';
import { BrandCrest } from './components/BrandCrest';
import { Privacy } from './pages/Privacy';
import { Terms } from './pages/Terms';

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
  onDemoStart?: (email: string, fullName?: string) => void;
}

export function Auth({ onDemoStart }: Props) {
  const { t } = useT();
  const [mode, setMode] = useState<Mode>('login');
  const [loginType, setLoginType] = useState<'email' | 'username'>('email');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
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
      setError('Iltimos, to‘g‘ri email manzil kiriting (masalan: ism@gmail.com).');
      return;
    }
    onDemoStart?.(clean, fullName.trim() || undefined);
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
        options: { data: { full_name: fn, username: un }, emailRedirectTo: window.location.origin }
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

  async function handleGoogle() {
    setError('');
    try {
      await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
    } catch {
      setError(t('auth.err.googleFailed'));
    }
  }

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] text-[#F5F2EB] placeholder:text-[#6E7382] text-sm focus:border-[#FF5C1A] transition-colors';

  return (
    <div className="min-h-screen bg-[#09090B] grid lg:grid-cols-12 items-stretch">
      {/* Left Dramatic Key Art Stage */}
      <div className="relative lg:col-span-7 min-h-[340px] lg:min-h-screen overflow-hidden flex flex-col justify-between p-7 sm:p-12">
        <img
          src={AUTH_KEY_ART_URL}
          alt="Pushup Legends Arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/45 to-[#09090B]/70" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/70 via-transparent to-[#09090B]" />

        <div className="relative z-10 flex items-center gap-3">
          <BrandCrest size={38} />
          <span className="font-display text-2xl font-extrabold uppercase tracking-wider text-[#F5F2EB]">
            Pushup Legends
          </span>
        </div>

        <div className="relative z-10 max-w-xl mt-12 lg:mt-0">
          <h1 className="font-display text-5xl sm:text-7xl font-extrabold uppercase text-[#F5F2EB] leading-[0.94] [text-wrap:balance]">
            O‘zingni yeng.
            <br />
            <span className="text-[#FF5C1A]">Afsonaga aylan.</span>
          </h1>
          <p className="text-sm sm:text-base text-[#C4C8D4] mt-4 max-w-md leading-relaxed">
            AI kamera orqali har bir push-up ni aniq hisoblang. 5 ta ulkan xarita, 50 ta noyob boss, 100 daraja va 500 darajali Battle Pass.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono text-[#9398A6]">
            <span>5 Xarita</span>
            <span className="text-white/20">·</span>
            <span>50 Boss</span>
            <span className="text-white/20">·</span>
            <span>100 Daraja</span>
            <span className="text-white/20">·</span>
            <span className="text-[#FDE047] font-bold">+100 YADRO Bonus</span>
          </div>
        </div>
      </div>

      {/* Right Entry Panel */}
      <div className="lg:col-span-5 flex flex-col justify-center p-7 sm:p-12 bg-[#09090B] lg:border-l border-white/[0.06]">
        <div className="w-full max-w-md mx-auto">
          {!configured ? (
            <form onSubmit={handleDemoEmailSubmit} noValidate>
              <h2 className="font-display text-4xl font-bold uppercase text-[#F5F2EB] mb-2">Email bilan kirish</h2>
              <p className="text-sm text-[#9398A6] leading-relaxed mb-5">
                Emailingizni kiriting — har bir akkauntning o‘z progressi, skinlari va xarita bosqichlari saqlanadi.
              </p>

              {/* +100 YADRO First-Time Welcome Bonus Banner */}
              <div className="mb-5 flex items-center gap-3 p-3.5 rounded-xl bg-[#1A160D] border border-[#EAB308]/40">
                <div className="w-10 h-10 shrink-0 rounded-lg bg-[#EAB308]/15 flex items-center justify-center text-[#FDE047] font-display text-lg font-extrabold">
                  +100
                </div>
                <div className="text-xs leading-snug">
                  <div className="font-bold text-[#FDE047]">Birinchi kirish bonusi</div>
                  <div className="text-[#C4C8D4]">Yangi email bilan kirganda darhol <b className="text-[#F5F2EB]">100 YADRO</b> olasiz!</div>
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
                  <span className="text-xs font-mono text-[#9398A6]">Email manzil *</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ism@gmail.com"
                    autoComplete="email"
                    className={inputClass}
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-mono text-[#9398A6]">Ismingiz (ixtiyoriy)</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Masalan: Jasur"
                    maxLength={40}
                    className={inputClass}
                  />
                </label>
              </div>

              <button
                type="submit"
                data-start="true"
                className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-display text-2xl font-extrabold uppercase tracking-wide transition-all cursor-pointer"
              >
                <Swords className="w-5 h-5" />
                Kirish va +100 YADRO olish
                <ArrowRight className="w-5 h-5" />
              </button>

              <div className="mt-6 p-3.5 rounded-xl bg-[#111318] border border-white/[0.07] text-[11px] text-[#9398A6] flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-[#FF5C1A] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Har bir email uchun alohida hisob yaratiladi va <b className="text-[#F5F2EB]">100 YADRO</b> bonus bir marta beriladi.
                </p>
              </div>

              <div className="mt-5 text-xs text-[#6E7382] flex items-center justify-center gap-3">
                <button type="button" onClick={() => setLegal('privacy')} className="hover:text-[#F5F2EB] transition-colors">Maxfiylik siyosati</button>
                <span>·</span>
                <button type="button" onClick={() => setLegal('terms')} className="hover:text-[#F5F2EB] transition-colors">Foydalanish shartlari</button>
              </div>
            </form>
          ) : (
            <div>
              {mode !== 'reset' && (
                <div className="grid grid-cols-2 p-1 rounded-lg bg-[#111318] border border-white/[0.07] mb-6">
                  <button
                    type="button"
                    onClick={() => { setMode('login'); setError(''); setInfo(''); }}
                    className={`py-2 text-sm font-semibold rounded-md transition-colors ${
                      mode === 'login' ? 'bg-[#1E222C] text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                    }`}
                  >
                    {t('auth.login')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMode('register'); setError(''); setInfo(''); }}
                    className={`py-2 text-sm font-semibold rounded-md transition-colors ${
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
                      className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                        loginType === 'email' ? 'bg-[#FF5C1A]/15 text-[#FF8047]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                      }`}
                    >
                      Email
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoginType('username')}
                      className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                        loginType === 'username' ? 'bg-[#FF5C1A]/15 text-[#FF8047]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                      }`}
                    >
                      Username
                    </button>
                  </div>

                  {loginType === 'email' ? (
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1.5">{t('auth.email')}</label>
                      <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1.5">{t('auth.username')}</label>
                      <input className={inputClass} type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="jangchi_01" autoComplete="username" />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-[#9398A6] mb-1.5">{t('auth.password')}</label>
                    <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider transition-colors disabled:opacity-60"
                  >
                    {busy ? t('auth.waiting') : t('auth.login')}
                  </button>

                  <div className="flex items-center justify-between text-xs text-[#9398A6] pt-1">
                    <button type="button" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }} className="hover:text-[#F5F2EB]">
                      {t('auth.forgot')}
                    </button>
                    <button type="button" onClick={handleGoogle} className="font-semibold text-[#F5F2EB] hover:text-[#FF8047]">
                      {t('auth.google')}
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
                    <input className={inputClass} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={16} />
                    <p className="text-[11px] text-[#6E7382] mt-1">{t('auth.usernameHint')}</p>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('auth.email')}</label>
                    <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('auth.password')}</label>
                      <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#9398A6] mb-1">{t('auth.confirmPassword')}</label>
                      <input className={inputClass} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                    </div>
                  </div>
                  <button type="submit" disabled={busy} className="w-full py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider transition-colors disabled:opacity-60">
                    {busy ? t('auth.waiting') : t('auth.registerBtn')}
                  </button>
                </form>
              )}

              {mode === 'forgot' && (
                <form onSubmit={handleForgot} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#9398A6] mb-1.5">{t('auth.email')}</label>
                    <input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <button type="submit" disabled={busy} className="w-full py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider transition-colors">
                    {busy ? t('auth.waiting') : t('auth.forgotBtn')}
                  </button>
                  <button type="button" onClick={() => setMode('login')} className="w-full text-xs text-[#9398A6] hover:text-[#F5F2EB]">
                    {t('auth.backToLogin')}
                  </button>
                </form>
              )}

              {mode === 'reset' && (
                <form onSubmit={handleReset} className="space-y-4">
                  <p className="text-xs text-[#9398A6]">{t('auth.resetInfo')}</p>
                  <input className={inputClass} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={t('auth.newPassword')} />
                  <input className={inputClass} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={t('auth.confirmPassword')} />
                  <button type="submit" disabled={busy} className="w-full py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-sm uppercase tracking-wider transition-colors">
                    {busy ? t('auth.waiting') : t('auth.resetBtn')}
                  </button>
                </form>
              )}

              <div className="mt-7 pt-5 border-t border-white/[0.06] text-xs text-[#6E7382] flex items-center justify-center gap-3">
                <button type="button" onClick={() => setLegal('privacy')} className="hover:text-[#F5F2EB] transition-colors">Maxfiylik siyosati</button>
                <span>·</span>
                <button type="button" onClick={() => setLegal('terms')} className="hover:text-[#F5F2EB] transition-colors">Foydalanish shartlari</button>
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
