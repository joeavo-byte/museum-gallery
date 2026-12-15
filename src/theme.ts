export interface MuseumTheme {
  primary: string;
  accent: string;
  background: string;
  surface: string;
  surfaceMuted: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
}

export const THEME: MuseumTheme = {
  primary: '#0F172A',
  accent: '#C9A86A',
  background: '#FFFFFF',
  surface: '#F8FAFC',
  surfaceMuted: '#E2E8F0',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  border: '#CBD5E1',
};

export type SupportedLocale = 'en';

const TRANSLATIONS: Record<SupportedLocale, Record<string, string>> = {
  en: {
    appTitle: 'Spatial Museum Gallery',
    clientLogoPlaceholder: 'CLIENT_LOGO',
    startGuidedTour: 'Start Guided Tour',
    freeExplore: 'Free Explore',
    footerNote: 'Works best on Quest 3 / Galaxy XR - No app needed',
    languageLabel: 'Language',
    step1Banner: 'Step 1 · AR Cube Preview',
    placeCube: 'Place Cube',
    resetCube: 'Reset Cube',
  },
};

let currentLocale: SupportedLocale = 'en';

export function setLocale(locale: SupportedLocale): void {
  currentLocale = locale;
}

export function getLocale(): SupportedLocale {
  return currentLocale;
}

export function t(key: string): string {
  return TRANSLATIONS[currentLocale][key] ?? key;
}

export type AnalyticsEventName =
  | 'model_viewed'
  | 'tour_started'
  | 'tour_completed'
  | 'cube_spawned';

export function trackEvent(
  eventName: AnalyticsEventName,
  params: Record<string, string | number | boolean> = {}
): void {
  console.info(`[Analytics] ${eventName}`, params);
  const gtag = (
    globalThis as { gtag?: (...args: unknown[]) => void }
  ).gtag;
  if (typeof gtag === 'function') {
    gtag('event', eventName, params);
  }
}
