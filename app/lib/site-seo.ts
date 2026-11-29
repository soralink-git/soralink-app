import type { Metadata } from 'next';
import { STUDIO_WHATSAPP } from './studio-content';

export const SITE_URL = 'https://soralink.link';
export const HOME_FR = SITE_URL + '/';
export const HOME_AR = SITE_URL + '/?lang=ar';
export const HOME_LANGUAGES = { fr: HOME_FR, ar: HOME_AR, 'x-default': HOME_FR };
export const HOME_TITLE = 'SoraLink Oujda — Carte digitale NFC, impression et personnalisation';
export const HOME_DESCRIPTION =
  'SoraLink, studio créatif à Oujda : cartes digitales et NFC, impression, tirages photo et objets personnalisés. Créez votre carte ou demandez un devis sur WhatsApp.';

export function homeMetadata(params: Record<string, string | string[] | undefined>): Metadata {
  const ar = params.lang === 'ar';
  if (params.app !== undefined || params.tab !== undefined)
    return {
      title: ar ? 'الحساب ديالي — SoraLink' : 'Mon espace — SoraLink',
      robots: { index: false, follow: false },
    };
  const title = ar ? 'SoraLink فوجدة — كارطات رقمية NFC، الطباعة والتخصيص' : HOME_TITLE;
  const description = ar
    ? 'SoraLink ستوديو إبداعي فوجدة فالمغرب: كارطات رقمية وNFC، الطباعة والتصاور والهدايا المخصّصة. صايب كارطك ولا سولنا على الثمن فواتساب.'
    : HOME_DESCRIPTION;
  const url = ar ? HOME_AR : HOME_FR;
  return {
    title,
    description,
    alternates: { canonical: url, languages: HOME_LANGUAGES },
    robots: { index: true, follow: true },
    openGraph: {
      type: 'website',
      siteName: 'SoraLink',
      title,
      description,
      url,
      locale: ar ? 'ar_MA' : 'fr_MA',
      alternateLocale: [ar ? 'fr_MA' : 'ar_MA'],
      images: [
        {
          url: SITE_URL + '/landing/studio/social.jpg',
          width: 1200,
          height: 630,
          alt: ar
            ? 'SoraLink — كارط رقمية، طباعة وهدايا مخصّصة'
            : 'SoraLink — cartes digitales, imprimés et objets personnalisés',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [SITE_URL + '/landing/studio/social.jpg'],
    },
  };
}

export const websiteStructuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': HOME_FR + '#website',
      url: HOME_FR,
      name: 'SoraLink',
      inLanguage: ['fr', 'ar'],
      publisher: { '@id': HOME_FR + '#organization' },
    },
    {
      '@type': 'LocalBusiness',
      '@id': HOME_FR + '#organization',
      name: 'SoraLink',
      url: HOME_FR,
      image: SITE_URL + '/landing/studio/social.jpg',
      telephone: '+' + STUDIO_WHATSAPP,
      address: { '@type': 'PostalAddress', addressLocality: 'Oujda', addressCountry: 'MA' },
    },
  ],
};
