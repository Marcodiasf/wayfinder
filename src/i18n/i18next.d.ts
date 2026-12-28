import 'i18next';
import type ptPT from './locales/pt-PT';

// Chaves de tradução tipadas: `t('trips.title')` é verificado pelo TypeScript.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof ptPT };
  }
}
