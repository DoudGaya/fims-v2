import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/dashboard', '/analytics', '/reports', '/farmers', '/farms', '/agents', '/clusters', '/households', '/certificates', '/communications', '/corrections', '/surveys', '/users', '/settings', '/profile', '/api-keys', '/requests/', '/account-deletions', '/gis-map-google', '/farmers-gis', '/portal/'] },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
