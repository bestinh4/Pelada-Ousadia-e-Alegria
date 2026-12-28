
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';

const ICON_ASSET_VERSION = 'v20';
const SW_UPDATE_COOLDOWN_MS = 15 * 60 * 1000;
let lastSwUpdateCheck = 0;

function syncHeadIconVersionOnce() {
  const head = document.head;
  if (!head) return;

  const manifestLink = head.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
  if (manifestLink && !manifestLink.href.includes('v=20')) {
    manifestLink.href = `/manifest.json?v=20`;
  }

  const appleIcon = head.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
  if (appleIcon && !appleIcon.href.includes('v=20')) {
    appleIcon.href = `/apple-touch-icon.png?v=20`;
  }

  const iconLinks = head.querySelectorAll('link[rel="icon"]');
  iconLinks.forEach((link) => {
    const el = link as HTMLLinkElement;
    const expected = el.sizes?.value === '192x192' ? '/pwa-192x192.png?v=20' : '/favicon.png?v=20';
    if (!el.href.includes(expected)) {
      el.href = expected;
    }
  });
}

async function refreshIconsOnlyWhenVersionChanged() {
  try {
    syncHeadIconVersionOnce();

    const lastSyncedVersion = localStorage.getItem('oa_icon_asset_version');
    if (lastSyncedVersion === ICON_ASSET_VERSION) return;

    const urlsToRefresh = [
      '/manifest.json?v=20',
      '/pwa-192x192.png?v=20',
      '/pwa-512x512.png?v=20',
      '/apple-touch-icon.png?v=20',
      '/favicon.png?v=20',
      '/images/ousadia_alegria_crest.png?v=20',
    ];
    await Promise.allSettled(urlsToRefresh.map((u) => fetch(u, { cache: 'reload' })));
    localStorage.setItem('oa_icon_asset_version', ICON_ASSET_VERSION);
  } catch {}
}

// Registro do Service Worker sem bloquear o carregamento inicial
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      });
      lastSwUpdateCheck = Date.now();

      // Executa atualização de ícones e limpeza de caches antigos em segundo plano
      const runIdleTasks = () => {
        refreshIconsOnlyWhenVersionChanged();
        if ('caches' in window) {
          caches.keys().then((keys) => {
            const preserved = new Set(['oa-shared-receipt-cache', 'oa-notif-state', 'oa-elite-pro-v21']);
            return Promise.all(keys.filter((k) => !preserved.has(k)).map((k) => caches.delete(k)));
          }).catch(() => {});
        }
      };

      if (typeof (window as any).requestIdleCallback === 'function') {
        (window as any).requestIdleCallback(runIdleTasks, { timeout: 3000 });
      } else {
        setTimeout(runIdleTasks, 1200);
      }

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          const now = Date.now();
          if (now - lastSwUpdateCheck > SW_UPDATE_COOLDOWN_MS) {
            lastSwUpdateCheck = now;
            registration.update().catch(() => {});
          }
        }
      });
    } catch (err) {
      console.error('Falha ao registrar SW:', err);
    }
  });
} else {
  window.addEventListener('load', () => {
    refreshIconsOnlyWhenVersionChanged();
  });
}

class RootErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: any) {
    console.error('Erro capturado pelo RootErrorBoundary:', error);
    try {
      localStorage.removeItem('oa_real_players_cache');
      localStorage.removeItem('oa_real_match_cache');
      localStorage.removeItem('oa_real_session_cache');
      localStorage.removeItem('oa_real_finance_cache');
      localStorage.removeItem('oa_real_expenses_cache');
      localStorage.removeItem('oa_current_page');
    } catch {}
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-primary-container/10 text-primary-container flex items-center justify-center">
            <span className="material-symbols-outlined text-[32px]">refresh</span>
          </div>
          <h2 className="font-headline-sm text-lg font-bold text-navy-deep">
            Sincronizando dados atualizados...
          </h2>
          <p className="text-xs text-outline max-w-xs">
            O cache local foi atualizado. Toque abaixo para recarregar o aplicativo.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-3 bg-primary-container text-white rounded-xl font-bold text-xs shadow-md active:scale-95 transition-all"
          >
            RECARREGAR APLICATIVO
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </React.StrictMode>
);

