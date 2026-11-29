import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { publicPages, publicMetadata, siteUrl, type PublicPath } from '../lib/seo';

const base = process.env.FIMS_TEST_URL || 'http://127.0.0.1:3010';
async function get(pathname: string) {
  const response = await fetch(`${base}${pathname}`, { headers: { 'User-Agent': 'Googlebot' }, signal: AbortSignal.timeout(45000) });
  assert.equal(response.status, 200, pathname);
  return response;
}
async function main() {
  for (const pathname of Object.keys(publicPages) as PublicPath[]) {
    const html = await (await get(pathname)).text();
    const canonical = html.match(/<link[^>]*rel="canonical"[^>]*>/)?.[0];
    assert.ok(canonical?.includes(`${siteUrl}${pathname}`), `Canonical missing: ${pathname}`);
    assert.ok(html.includes('name="description"'), `Description missing: ${pathname}`);
    assert.ok(html.includes('property="og:title"'), `Social metadata missing: ${pathname}`);
    assert.ok(html.includes('name="twitter:card"'), `Twitter card missing: ${pathname}`);
    const robots = html.match(/<meta[^>]*name="robots"[^>]*>/)?.[0];
    assert.ok(robots && !robots.includes('noindex'), `Public page is not indexable: ${pathname}`);
    assert.ok(html.includes(String(publicMetadata(pathname).description).slice(0, 35)));
    if (pathname === '/fims') {
      const json = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match => JSON.parse(match[1]));
      assert.ok(json.some(value => value['@graph']?.some((item: { '@type': string }) => item['@type'] === 'Organization')));
      assert.ok(json.some(value => value['@type'] === 'FAQPage' && value.mainEntity.length === 3));
    }
    console.log(`PASS metadata ${pathname}`);
  }
  const sitemap = await (await get('/sitemap.xml')).text();
  assert.equal((sitemap.match(/<loc>/g) || []).length, Object.keys(publicPages).length);
  assert.ok(!/verify-dwelling|verify-certificate|\/dashboard|\/auth\//.test(sitemap));
  const robots = await (await get('/robots.txt')).text();
  assert.ok(robots.includes(`Sitemap: ${siteUrl}/sitemap.xml`));
  const auth = await get('/auth/signin');
  assert.ok(auth.headers.get('x-robots-tag')?.includes('noindex'));
  assert.ok((await auth.text()).match(/<meta[^>]*name="robots"[^>]*noindex/));
  const image = await get('/opengraph-image');
  assert.ok(image.headers.get('content-type')?.includes('image/png'));
  const buffer = Buffer.from(await image.arrayBuffer());
  assert.equal(buffer.readUInt32BE(16), 1200);
  assert.equal(buffer.readUInt32BE(20), 630);
  const output = '../ui-proposals/fims-v2/implemented';
  await mkdir(output, { recursive: true });
  await writeFile(`${output}/fims-social-preview.png`, buffer);
  console.log('PASS sitemap, robots.txt, private-route noindex headers and 1200x630 social preview.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
