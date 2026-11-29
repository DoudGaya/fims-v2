import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { publicPages, publicMetadata, publicSiteUrl, publicStructuredData, serializeJsonLd, siteUrl, type PublicPath } from '../lib/seo';
import sitemap from '../app/sitemap';
import robots from '../app/robots';

async function main() {
  assert.equal(publicSiteUrl('http://localhost:3010'), 'https://fims.cosmopolitan.edu.ng');
  assert.equal(publicSiteUrl('javascript:alert(1)'), 'https://fims.cosmopolitan.edu.ng');
  assert.equal(publicSiteUrl('https://fims.example.org/path?ignored=true'), 'https://fims.example.org');
  const titles = new Set<string>(), descriptions = new Set<string>();
  for (const pathname of Object.keys(publicPages) as PublicPath[]) {
    const metadata = publicMetadata(pathname);
    assert.equal(metadata.alternates?.canonical, `${siteUrl}${pathname}`);
    assert.equal((metadata.robots as { index: boolean }).index, true);
    titles.add(String(metadata.title)); descriptions.add(String(metadata.description));
    assert.ok(metadata.openGraph && metadata.twitter);
  }
  assert.equal(titles.size, Object.keys(publicPages).length);
  assert.equal(descriptions.size, Object.keys(publicPages).length);
  const entries = sitemap();
  assert.equal(entries.length, titles.size);
  assert.ok(entries.every(entry => !/verify-|dashboard|auth\/|portal\//.test(entry.url)));
  assert.equal(robots().sitemap, `${siteUrl}/sitemap.xml`);
  const graph = publicStructuredData();
  assert.equal(graph['@graph'][0]['@type'], 'Organization');
  assert.ok(!serializeJsonLd({ text: '</script><script>alert(1)</script>' }).includes('</script>'));
  const landing = await readFile('app/(public)/fims/page.tsx', 'utf8');
  assert.equal((landing.match(/<h1\b/g) || []).length, 1);
  for (const section of ['Built for programme integrity', 'GPS farm boundary mapping', 'What data is available through the API', 'Common questions']) assert.ok(landing.includes(section));
  const root = await readFile('app/layout.tsx', 'utf8');
  assert.ok(root.includes('robots: noIndex'));
  const headers = await readFile('next.config.ts', 'utf8');
  assert.ok(headers.includes('X-Robots-Tag'));
  console.log(`SEO checks passed: ${entries.length} unique public canonicals, titles and descriptions, sitemap, crawler controls, structured data and landing content.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
