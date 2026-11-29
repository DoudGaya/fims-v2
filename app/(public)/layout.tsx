import { PublicHeader } from '@/components/portal/public-header';
import { PortalBrandFooter } from '@/components/portal/portal-brand-footer';
import { publicStructuredData, serializeJsonLd } from '@/lib/seo';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <div className="public-site flex min-h-screen flex-col bg-background text-foreground">
    <PublicHeader />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(publicStructuredData()) }} />
    <main id="main-content" className="min-w-0 flex-1">{children}</main>
    <PortalBrandFooter />
  </div>;
}
