import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const UPDATE_EVENT = 'nocturne:update-ready';
let waitingWorker: ServiceWorker | null = null;
let activeGame = false;
let lastUpdateCheck = 0;

/** Marks whether a chess match is currently active so updates never interrupt gameplay. */
export function setGameInProgress(active: boolean) {
  activeGame = active;
}

function notifyUpdate(worker: ServiceWorker | null = null) {
  if (worker) waitingWorker = worker;
  if (activeGame) return;
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
}

async function checkProdBundleChanged() {
  if (!import.meta.env.PROD || activeGame) return;
  const currentSrc = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src');
  if (!currentSrc) return;
  try {
    const res = await fetch(`/?pwa_v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const html = await res.text();
    const match = html.match(/src=["'](\/assets\/[^"']+\.js)["']/);
    if (match?.[1] && match[1] !== currentSrc) {
      notifyUpdate();
    }
  } catch {}
}

/** Registers the PWA service worker and checks for updates on initial open and idle resume (no timer polling). */
export function registerServiceWorker() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  const register = () => {
    void navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          notifyUpdate(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdate(worker);
            }
          });
        });

        const checkNow = () => {
          if (activeGame) return;
          const now = Date.now();
          if (now - lastUpdateCheck < 60_000) return;
          lastUpdateCheck = now;
          void reg.update().catch(() => {});
          void checkProdBundleChanged();
        };

        checkNow();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') checkNow();
        });
        window.addEventListener('pageshow', checkNow);
        window.addEventListener('online', checkNow);
      })
      .catch(() => {});
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

/** Manages PWA install prompt availability across Android Chrome and iOS Safari. */
export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(isStandaloneMode);
  const [iosHintOpen, setIosHintOpen] = useState(false);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setIosHintOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const canInstall = !installed && (!!deferredPrompt || isIosSafari());

  async function triggerInstall() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      setDeferredPrompt(null);
      return;
    }
    if (isIosSafari()) {
      setIosHintOpen(true);
    }
  }

  return { canInstall, iosHintOpen, setIosHintOpen, triggerInstall };
}

/** Tracks whether a newly deployed PWA version is waiting outside an active game. */
export function usePwaUpdate() {
  const [updateAvailable, setUpdateAvailable] = useState(() => !activeGame && !!waitingWorker);

  useEffect(() => {
    const onReady = () => {
      if (!activeGame) setUpdateAvailable(true);
    };
    window.addEventListener(UPDATE_EVENT, onReady);
    return () => window.removeEventListener(UPDATE_EVENT, onReady);
  }, []);

  function applyUpdate() {
    setUpdateAvailable(false);
    if (waitingWorker && 'serviceWorker' in navigator) {
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return;
        reloaded = true;
        window.location.reload();
      });
      waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      return;
    }
    window.location.reload();
  }

  function dismissUpdate() {
    setUpdateAvailable(false);
  }

  return { updateAvailable, applyUpdate, dismissUpdate };
}
