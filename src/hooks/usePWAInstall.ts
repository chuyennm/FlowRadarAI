import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallPlatform = 'native' | 'ios' | 'ios-other' | 'android-manual' | 'unsupported' | 'installed';

const DISMISS_KEY = 'fr_install_dismissed_at';
const DISMISS_DAYS = 7;

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)').matches ||
    // iOS Safari
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIOS() {
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Add-to-Home-Screen works in Safari (and since iOS 16.4 in other browsers' share menu too, but Safari is most reliable)
  const safari = iOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA/.test(ua);
  return { iOS, safari };
}

// Capture the event as early as possible (it can fire before React mounts)
let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

export function usePWAInstall() {
  const [, force] = useState(0);
  const [installed, setInstalled] = useState(() => isStandalone());
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [dismissedAt, setDismissedAt] = useState<number>(() => {
    try { return Number(localStorage.getItem(DISMISS_KEY) ?? 0); } catch { return 0; }
  });

  useEffect(() => {
    const l = () => { force((n) => n + 1); setInstalled(isStandalone()); };
    listeners.add(l);
    const mq = window.matchMedia('(display-mode: standalone)');
    mq.addEventListener?.('change', l);
    return () => { listeners.delete(l); mq.removeEventListener?.('change', l); };
  }, []);

  const { iOS, safari } = detectIOS();
  const platform: InstallPlatform = installed
    ? 'installed'
    : deferred
      ? 'native'
      : iOS
        ? safari ? 'ios' : 'ios-other'
        : /Android/i.test(navigator.userAgent)
          ? 'android-manual' // prompt not (yet) offered — show the browser-menu guide instead
          : 'unsupported';

  const canInstall = platform !== 'unsupported' && platform !== 'installed';

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'guide' | 'unavailable'> => {
    if (deferred) {
      const ev = deferred;
      await ev.prompt();
      const choice = await ev.userChoice;
      deferred = null;
      force((n) => n + 1);
      if (choice.outcome === 'accepted') setInstalled(true);
      return choice.outcome;
    }
    if (iOS || /Android/i.test(navigator.userAgent)) { setIosGuideOpen(true); return 'guide'; }
    return 'unavailable';
  }, [iOS]);

  const dismissBar = useCallback(() => {
    const now = Date.now();
    setDismissedAt(now);
    try { localStorage.setItem(DISMISS_KEY, String(now)); } catch { /* ignore */ }
  }, []);

  const showSmartBar = canInstall && Date.now() - dismissedAt > DISMISS_DAYS * 86400_000;

  return { platform, canInstall, installed, install, iosGuideOpen, setIosGuideOpen, showSmartBar, dismissBar };
}
