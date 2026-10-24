/**
 * Configuration centralisee SEO et metadonnees pour MediTime (Web only)
 */

import { enabledLanguageCodes } from '@meditime/config';
import type { PwaShortcut, SchemaOrgDocument, SeoConfig, TranslationMap, TranslatorInput } from '@meditime/types';

// Constantes de l'application
const APP_VERSION = '0.1.0';
const CURRENT_DATE = new Date().toISOString().split('T')[0];
const AUTHOR = {
  name: 'Mtx_26',
  email: 'contact@meditime-app.com',
  github: 'https://github.com/mtx26'
};

// Fonction pour obtenir l'URL de base
// import.meta.env est remplacé statiquement par Vite au build : la valeur est
// disponible avec ou sans `window`. La branche process.env précédente était
// inatteignable dans un bundle navigateur, où `process` n'existe pas.
const getBaseUrl = (): string =>
  import.meta.env?.VITE_VITE_URL || 'https://meditime-app.com';

export const SEO_CONFIG: SeoConfig = {
  BASE_URL: getBaseUrl(),
  APP_VERSION,
  AUTHOR,

  // Metadonnees par defaut
  META: {
    siteName: 'MediTime',
    twitterSite: '@MediTime',
    ogType: 'website',
    ogImage: '/icons/og-image.png',
    twitterCard: 'summary_large_image'
  },

  // Configuration PWA de base
  PWA: {
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    backgroundColor: '#FFFFFF',
    themeColor: '#5FC3B4',
    categories: ['health', 'medical', 'productivity', 'lifestyle'],
    icons: [
      { src: '/icons/icon-16.png', type: 'image/png', sizes: '16x16', purpose: 'any maskable' },
      { src: '/icons/icon-32.png', type: 'image/png', sizes: '32x32', purpose: 'any maskable' },
      { src: '/icons/icon-48.png', type: 'image/png', sizes: '48x48', purpose: 'any maskable' },
      { src: '/icons/icon-192.png', type: 'image/png', sizes: '192x192', purpose: 'any maskable' },
      { src: '/icons/icon-512.png', type: 'image/png', sizes: '512x512', purpose: 'any maskable' },
      { src: '/icons/apple-touch-icon.png', type: 'image/png', sizes: '180x180', purpose: 'any' }
    ],
    screenshots: [
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', form_factor: 'wide' }
    ],
    related_applications: [],
    prefer_related_applications: false,
    dir: 'ltr'
  }
};

/**
 * Genere les shortcuts PWA selon la langue
 * @param {string} langCode - Code de langue
 * @param {Function|Object} t - Fonction de traduction i18next ou objet de traductions brutes
 */
function resolveTranslation(t: TranslatorInput, key: string): string {
  if (typeof t === 'function') {
    return t(key);
  }

  const keys = key.split('.');
  let value: unknown = t;
  for (const k of keys) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return key;
    }

    const translationMap = value as TranslationMap;
    if (!Object.prototype.hasOwnProperty.call(translationMap, k)) {
      return key;
    }

    value = translationMap[k];
  }
  return typeof value === 'string' ? value : key;
}

export const getShortcuts = (langCode: string, t: TranslatorInput): PwaShortcut[] => {
  const translate = (key: string) => resolveTranslation(t, key);

  return [
    {
      name: translate('shortcuts.addMedication'),
      short_name: translate('shortcuts.addMedicationShort'),
      description: translate('shortcuts.addMedicationDesc'),
      url: `/${langCode}/add-calendar`,
      icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }]
    },
    {
      name: translate('shortcuts.calendar'),
      short_name: translate('shortcuts.calendarShort'),
      description: translate('shortcuts.calendarDesc'),
      url: `/${langCode}/calendars`,
      icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }]
    }
  ];
};

/**
 * Genere le Schema.org complet optimise
 */
export const getSchemaOrg = (lng: string, t: (key: string) => string): SchemaOrgDocument => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': `${SEO_CONFIG.BASE_URL}/#webapp`,
      name: t('app.name'),
      alternateName: `${t('app.name')} - ${t('app.subtitle')}`,
      url: SEO_CONFIG.BASE_URL,
      applicationCategory: 'HealthApplication',
      applicationSubCategory: 'Medical',
      operatingSystem: 'All',
      description: t('app.description'),
      screenshot: `${SEO_CONFIG.BASE_URL}/icons/icon-512.png`,
      inLanguage: enabledLanguageCodes,
      browserRequirements: 'Requires JavaScript. Requires HTML5.',
      softwareVersion: SEO_CONFIG.APP_VERSION,
      datePublished: CURRENT_DATE,
      dateModified: CURRENT_DATE,
      installUrl: `${SEO_CONFIG.BASE_URL}/${lng}/register`,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
        availability: 'https://schema.org/InStock'
      },
      creator: {
        '@type': 'Person',
        '@id': `${SEO_CONFIG.BASE_URL}/#creator`,
        name: SEO_CONFIG.AUTHOR.name,
        url: SEO_CONFIG.AUTHOR.github
      },
      publisher: {
        '@id': `${SEO_CONFIG.BASE_URL}/#organization`
      }
    },
    {
      '@type': 'Organization',
      '@id': `${SEO_CONFIG.BASE_URL}/#organization`,
      name: t('app.name'),
      url: SEO_CONFIG.BASE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SEO_CONFIG.BASE_URL}/icons/icon-192.png`,
        width: 192,
        height: 192
      },
      founder: {
        '@type': 'Person',
        name: SEO_CONFIG.AUTHOR.name
      },
      contactPoint: {
        '@type': 'ContactPoint',
        email: SEO_CONFIG.AUTHOR.email,
        contactType: 'technical support',
        availableLanguage: enabledLanguageCodes
      }
    },
    {
      '@type': 'WebSite',
      '@id': `${SEO_CONFIG.BASE_URL}/#website`,
      url: SEO_CONFIG.BASE_URL,
      name: t('app.name'),
      description: t('app.description'),
      publisher: {
        '@id': `${SEO_CONFIG.BASE_URL}/#organization`
      },
      inLanguage: enabledLanguageCodes
    },
    {
      '@type': 'MobileApplication',
      '@id': `${SEO_CONFIG.BASE_URL}/#mobileapp`,
      name: t('app.name'),
      operatingSystem: 'Android, iOS, Windows, macOS, Linux',
      applicationCategory: 'HealthApplication',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD'
      }
    }
  ]
});

/**
 * Utilitaire pour creer ou mettre a jour des balises meta/link
 */
export const upsertMetaTag = (
  tagName: 'meta' | 'link',
  keyAttr: string,
  key: string,
  attrs: Record<string, string>
): HTMLElement => {
  const selector = `${tagName}[${keyAttr}="${key}"]`;
  let tag = document.head.querySelector(selector) as HTMLElement | null;
  if (!tag) {
    tag = document.createElement(tagName);
    tag.setAttribute(keyAttr, key);
    document.head.appendChild(tag);
  }
  Object.entries(attrs).forEach(([attr, value]) => {
    tag.setAttribute(attr, value);
  });
  return tag;
};
