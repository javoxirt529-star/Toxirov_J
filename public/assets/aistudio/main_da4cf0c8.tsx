import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { I18nProvider } from './i18n';
import { initTelegram } from './lib/telegram';
import './index.css';

// Telegram WebApp: init if running inside Telegram (no-op in browser)
initTelegram();

// Sentry: only init if DSN is configured (free OSS SDK, optional)
const SENTRY_DSN = import.meta.env.VITE_SENTRY_DSN;
if (SENTRY_DSN && typeof SENTRY_DSN === 'string' && SENTRY_DSN.startsWith('http')) {
  import('@sentry/react').then((Sentry) => {
    Sentry.init({
      dsn: SENTRY_DSN,
      tracesSampleRate: 0.2,
      environment: import.meta.env.MODE
    });
  }).catch(() => {
    // Sentry failed to load — app continues normally
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <I18nProvider>
        <App />
      </I18nProvider>
    </ErrorBoundary>
  </StrictMode>
);
