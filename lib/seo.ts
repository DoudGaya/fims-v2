import type { Metadata } from 'next';

export function publicSiteUrl(configured = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL) {
  try {
    const url = new URL(configured || 'https://fims.cosmopolitan.edu.ng');
    if (!['http:', 'https:'].includes(url.protocol) || /^(localhost|127\.|\[::1\])/.test(url.hostname) || url.username || url.password) throw new Error('Not a public origin');
    return url.origin;
  } catch { return 'https://fims.cosmopolitan.edu.ng'; }
}

export const siteUrl = publicSiteUrl();
export const noIndex: Metadata['robots'] = { index: false, follow: false, googleBot: { index: false, follow: false } };

export const publicPages = {
  '/fims': { title: 'Farmer Information Management System in Nigeria', description: 'Explore CCSA FIMS: farmer registration, GPS farm mapping, household records, field verification, agricultural reporting and partner API access.' },
  '/agribusiness': { title: 'Agri-business Partnerships', description: 'Connect with CCSA through agricultural partnerships, farmer programmes, input supply, finance, off-take and value-chain development in Nigeria.' },
  '/agribusiness/apply': { title: 'Apply for an Agri-business Partnership', description: 'Submit your organisation’s interests, business details and partnership application to the Centre for Climate-Smart Agriculture at Cosmopolitan University Abuja.' },
  '/access': { title: 'Request FIMS API Access', description: 'Request scoped access to CCSA FIMS farmer, farm, cluster and agricultural analytics APIs for your organisation, research or development programme.' },
  '/docs': { title: 'FIMS API Documentation', description: 'Read the CCSA FIMS REST API documentation: authentication, access scopes, pagination, farmer and farm endpoints, analytics and data redaction.' },
  '/apply/agent': { title: 'Apply to Become a CCSA Field Agent', description: 'Apply to support CCSA field operations, farmer registration and household data collection through the FIMS agent application.' },
  '/privacy': { title: 'Privacy Policy', description: 'Learn how CCSA FIMS handles personal information, location data, account access and privacy requests for its agricultural and household programmes.' },
  '/delete-account': { title: 'Request Account Deletion', description: 'Find the CCSA FIMS account deletion process and submit a request for review by the administration team.' },
} as const;
export type PublicPath = keyof typeof publicPages;

export function publicMetadata(pathname: PublicPath): Metadata {
  const { title, description } = publicPages[pathname];
  const url = `${siteUrl}${pathname}`;
  const socialTitle = `${title} | CCSA FIMS`;
  return {
    title, description,
    alternates: { canonical: url },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
    openGraph: { type: 'website', siteName: 'CCSA FIMS', locale: 'en_NG', url, title: socialTitle, description, images: [{ url: `${siteUrl}/opengraph-image`, width: 1200, height: 630, alt: 'CCSA FIMS - Farmer information for climate-smart agriculture' }] },
    twitter: { card: 'summary_large_image', title: socialTitle, description, images: [`${siteUrl}/opengraph-image`] },
  };
}

export function publicStructuredData() {
  return {
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'Organization', '@id': `${siteUrl}/#ccsa`, name: 'Centre for Climate-Smart Agriculture', alternateName: 'CCSA', url: `${siteUrl}/fims`, logo: `${siteUrl}/ccsa-logo.png`, parentOrganization: { '@type': 'CollegeOrUniversity', name: 'Cosmopolitan University Abuja' }, address: { '@type': 'PostalAddress', addressLocality: 'Abuja', addressCountry: 'NG' } },
      { '@type': 'WebSite', '@id': `${siteUrl}/#website`, name: 'CCSA FIMS', alternateName: 'Farmer Information Management System', url: `${siteUrl}/fims`, inLanguage: 'en-NG', publisher: { '@id': `${siteUrl}/#ccsa` } },
    ],
  };
}

export function serializeJsonLd(value: unknown) { return JSON.stringify(value).replace(/</g, '\\u003c'); }
