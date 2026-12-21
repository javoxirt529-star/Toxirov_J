import { useEffect, useState, type FormEvent } from 'react';
import { supabase, configured } from './lib/supabase';
import { useT } from './i18n';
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

function validateUsername(u: string, t: TFn): string | null {
  if (u.length < 3) return t('auth.err.usernameShort');
  if (u.length > 16) return t('auth.err.usernameLong');
  if (!USERNAME_RE.test(u)) return t('auth.err.usernameFormat');
  return null;
}

function validatePassword(p: string, t: TFn): string | null {
  if (p.length < PASSWORD_MIN) return t('auth.err.passwordShort');
  return null;
}

export function Auth() {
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
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('reset');
        setError('');
        setInfo('');
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) {
    return <SetupScreen />;
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    const fn = fullName.trim();
    if (fn.length < 2 || fn.length > 60) { setError(t('auth.err.nameShort')); return; }
    const un = username.trim().toLowerCase();
    const unErr = validateUsername(un, t);
    if (unErr) { setError(unErr); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError(t('auth.err.emailInvalid')); return; }
    const pwErr = validatePassword(password, t);
    if (pwErr) { setError(pwErr); return; }
    if (password !== confirm) { setError(t('auth.err.passwordMismatch')); return; }

    setBusy(true);
    try {
      const { data: avail, error: rpcErr } = await supabase.rpc('username_available', { u: un });
      if (rpcErr) throw rpcErr;
      if (!avail) { setError(t('auth.err.usernameTaken')); return; }

      const { data, error: sErr } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fn, username: un }, emailRedirectTo: window.location.origin }
      });
      if (sErr) { setError(mapError(sErr, t)); return; }
      if (data.user && !data.session) {
        setInfo(t('auth.info.confirmSent'));
      } else {
        setInfo(t('auth.info.registered'));
      }
    } catch {
      setError(t('auth.err.generic'));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    if (password.length < 1) { setError(t('auth.err.passwordRequired')); return; }

    setBusy(true);
    try {
      if (loginType === 'email') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError(t('auth.err.emailInvalid')); return; }
        const { error: sErr } = await supabase.auth.signInWithPassword({ email, password });
        if (sErr) setError(mapError(sErr, t));
      } else {
        const un = username.trim().toLowerCase();
        const unErr = validateUsername(un, t);
        if (unErr) { setError(unErr); return; }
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

  async function handleForgot(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError(t('auth.err.emailInvalid')); return; }
    setBusy(true);
    try {
      const { error: sErr } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
      if (sErr) { setError(mapError(sErr, t)); return; }
      setInfo(t('auth.info.resetSent'));
    } catch {
      setError(t('auth.err.generic'));
    } finally {
      setBusy(false);
    }
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo('');
    const pwErr = validatePassword(password, t);
    if (pwErr) { setError(pwErr); return; }
    if (password !== confirm) { setError(t('auth.err.passwordMismatch')); return; }
    setBusy(true);
    try {
      const { error: sErr } = await supabase.auth.updateUser({ password });
      if (sErr) { setError(mapError(sErr, t)); return; }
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

  const waiting = t('auth.waiting');

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="badge">P</div>
          <h1>PUSHUP LEGENDS</h1>
          <div className="slogan">{t('brand.slogan')}</div>
        </div>

        {mode !== 'reset' && (
          <div className="auth-tabs">
            <button className={`auth-tab ${mode === 'login' ? 'active' : ''}`} onClick={() => { setMode('login'); setError(''); setInfo(''); }}>{t('auth.login')}</button>
            <button className={`auth-tab ${mode === 'register' ? 'active' : ''}`} onClick={() => { setMode('register'); setError(''); setInfo(''); }}>{t('auth.register')}</button>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}
        {info && <div className="alert alert-success">{info}</div>}

        {mode === 'login' && (
          <form onSubmit={handleLogin}>
            <div className="auth-tabs" style={{ marginBottom: 14 }}>
              <button type="button" className={`auth-tab ${loginType === 'email' ? 'active' : ''}`} onClick={() => setLoginType('email')}>EMAIL</button>
              <button type="button" className={`auth-tab ${loginType === 'username' ? 'active' : ''}`} onClick={() => setLoginType('username')}>USERNAME</button>
            </div>
            {loginType === 'email' ? (
              <div className="field">
                <label>{t('auth.email')}</label>
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" />
              </div>
            ) : (
              <div className="field">
                <label>{t('auth.username')}</label>
                <input className="input" type="text" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="jangchi_01" autoComplete="username" />
              </div>
            )}
            <div className="field">
              <label>{t('auth.password')}</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? waiting : t('auth.login')}</button>
            <div className="auth-switch">
              {t('auth.forgot')}{' '}
              <button type="button" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}>{t('auth.reset')}</button>
            </div>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegister}>
            <div className="field">
              <label>{t('auth.fullName')}</label>
              <input className="input" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={60} autoComplete="name" />
            </div>
            <div className="field">
              <label>{t('auth.username')}</label>
              <input className="input" type="text" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={16} autoComplete="username" />
              <div className="hint">{t('auth.usernameHint')}</div>
            </div>
            <div className="field">
              <label>{t('auth.email')}</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" />
            </div>
            <div className="field">
              <label>{t('auth.password')}</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <div className="field">
              <label>{t('auth.confirmPassword')}</label>
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? waiting : t('auth.registerBtn')}</button>
            <div className="auth-switch">
              {t('auth.haveAccount')}{' '}
              <button type="button" onClick={() => { setMode('login'); setError(''); setInfo(''); }}>{t('auth.login')}</button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot}>
            <div className="field">
              <label>{t('auth.email')}</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" autoComplete="email" />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? waiting : t('auth.forgotBtn')}</button>
            <div className="auth-switch">
              <button type="button" onClick={() => { setMode('login'); setError(''); setInfo(''); }}>{t('auth.backToLogin')}</button>
            </div>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset}>
            <div className="alert alert-info">{t('auth.resetInfo')}</div>
            <div className="field">
              <label>{t('auth.newPassword')}</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <div className="field">
              <label>{t('auth.confirmPassword')}</label>
              <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <button className="btn btn-primary btn-block btn-lg" disabled={busy}>{busy ? waiting : t('auth.resetBtn')}</button>
          </form>
        )}

        {mode === 'login' && (
          <>
            <div className="auth-divider">{t('auth.or')}</div>
            <button className="google-btn" onClick={handleGoogle}>
              <span style={{ fontWeight: 800 }}>G</span> {t('auth.google')}
            </button>
          </>
        )}

        <div className="auth-switch text-center mt-18" style={{ fontSize: 12 }}>
          <button type="button" onClick={() => setLegal('privacy')} style={{ color: 'var(--text-dim)' }}>Maxfiylik siyosati</button>
          {' · '}
          <button type="button" onClick={() => setLegal('terms')} style={{ color: 'var(--text-dim)' }}>Foydalanish shartlari</button>
        </div>
      </div>
      {legal === 'privacy' && <Privacy onClose={() => setLegal(null)} />}
      {legal === 'terms' && <Terms onClose={() => setLegal(null)} />}
    </div>
  );
}

function SetupScreen() {
  return (
    <div className="setup-wrap">
      <div className="card setup-card">
        <div className="auth-brand">
          <div className="badge">P</div>
          <h1>PUSHUP LEGENDS</h1>
          <div className="slogan">SOZLAMA KERAK</div>
        </div>
        <div className="alert alert-error">
          Supabase sozlamalari topilmadi. Iltimos, loyiha papkasida <code>.env.local</code> faylini yarating:
        </div>
        <pre style={{ background: 'rgba(255,255,255,0.05)', padding: 14, borderRadius: 10, fontSize: 13, overflow: 'auto', color: 'var(--orange-soft)' }}>
{`VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>`}
        </pre>
        <div className="hint mt-12">
          Qiymatlarni Supabase Dashboard &rarr; Project Settings &rarr; API dan oling.
        </div>
      </div>
    </div>
  );
}
