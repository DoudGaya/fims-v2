import type { Metadata } from 'next';
import './globals.css';
import './workspace.css';
import './public.css';
import './gis.css';
import { Providers } from '@/components/Providers';
import { noIndex, siteUrl } from '@/lib/seo';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: 'CCSA FIMS | Farmer Information Management System', template: '%s | CCSA FIMS' },
  description: 'The Centre for Climate-Smart Agriculture field information platform at Cosmopolitan University Abuja, Nigeria.',
  applicationName: 'CCSA FIMS',
  robots: noIndex,
  referrer: 'strict-origin-when-cross-origin',
  icons: { icon: '/certificate-logo.png', apple: '/certificate-logo.png' },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: `(function(){function r(n){if(n.nodeType===1){n.removeAttribute('bis_skin_checked');if(n.children)for(var i=0;i<n.children.length;i++)r(n.children[i]);}}if(typeof MutationObserver!=='undefined'){new MutationObserver(function(ms){ms.forEach(function(m){if(m.type==='attributes')m.target.removeAttribute('bis_skin_checked');m.addedNodes.forEach(function(n){r(n);});});}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['bis_skin_checked']});}})();` }} />
        <Providers>
          {children}
        </Providers>
      </body>
    </html>
  );
}
