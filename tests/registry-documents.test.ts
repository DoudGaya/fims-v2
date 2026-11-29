import assert from 'node:assert/strict';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Farmer, Farm, Household } from '@prisma/client';
import * as QRCode from 'qrcode';
import { registryAddress, maskIdentifier, escapeHtml, recordLabel, verificationUrl, documentBaseUrl } from '../lib/registry-display';
import { CertificateGenerator } from '../lib/certificate-generator';
import { dwellingDocument } from '../lib/dwelling-document';

async function main() {
  assert.deepEqual(registryAddress({}), { street: null, locality: 'Location not recorded', ward: 'Not recorded', pollingUnit: 'Not recorded', lines: [] });
  const address = registryAddress({ address: '  14 Community Road,  14 Community Road ', state: 'JIGAWA', lga: 'garki', pollingUnit: 'gangara-pri-sch' });
  assert.equal(address.street, '14 Community Road');
  assert.equal(address.locality, 'Garki, Jigawa');
  assert.equal(address.pollingUnit, 'Gangara pri sch');
  assert.equal(maskIdentifier('12345678901'), '•••• 8901');
  assert.equal(maskIdentifier(null), 'Not recorded');
  assert.equal(recordLabel('InterventionApproved'), 'Intervention approved');
  assert.equal(escapeHtml('<script>"&'), '&lt;script&gt;&quot;&amp;');
  assert.equal(verificationUrl('http://127.0.0.1:3010/', 'dwelling', 'CODE / A'), 'http://127.0.0.1:3010/verify-dwelling/CODE%20%2F%20A');
  assert.equal(documentBaseUrl({ url: 'http://localhost:3010/a', headers: new Headers({ host: '127.0.0.1:3010' }) }), 'http://127.0.0.1:3010');
  assert.equal(documentBaseUrl({ url: 'http://localhost:8080/a', headers: new Headers({ 'x-forwarded-host': 'fims.example.org', 'x-forwarded-proto': 'https' }) }), 'https://fims.example.org');

  // Deliberately sparse records must not acquire invented verification, address or farm details.
  const farmer = {
    id: 'fixture-farmer-123456', firstName: 'Amina', middleName: null, lastName: 'Bello',
    nin: '', status: 'Pending', address: null, state: 'Jigawa', lga: 'Garki', ward: null,
    pollingUnit: 'community-primary-school', registrationDate: new Date('2026-11-20T10:00:00Z'), farms: [],
  } as unknown as Farmer & { farms: Farm[] };
  const options = { certificateId: 'CCSA-2026-SAMPLE', issuedDate: new Date('2026-11-28T10:00:00Z'), baseUrl: 'http://127.0.0.1:3010', preview: true };
  const generator = new CertificateGenerator();
  const pdf = await generator.generateFarmerCertificate(farmer, null, options);
  assert.ok(pdf.byteLength > 1000);

  const household = {
    houseNumber: 'NG-JIG-GAR-SAMPLE-H001', headFirstName: 'Amina', headLastName: 'Bello',
    headPhone: '08000000000', totalHouseholdMembers: 7, childrenCount: 3,
    address: '<script>alert("x")</script>', state: 'Jigawa', lga: 'Garki',
    ward: 'Community', pollingUnit: 'community-primary-school', houseType: null,
    latitude: 0, longitude: 0, interventionStatus: 'Captured', primaryEnergySource: null,
    waterSource: null, telcoProviders: [], networkType: null, hasPUE: false,
    createdAt: new Date('2026-11-20T10:00:00Z'), updatedAt: new Date('2026-11-28T10:00:00Z'),
  } as unknown as Household;
  const url = verificationUrl(options.baseUrl, 'dwelling', household.houseNumber);
  const qrCodeDataUrl = await QRCode.toDataURL(url, { margin: 4 });
  const logo = await readFile(path.join(process.cwd(), 'public', 'ccsa-logo.png'));
  const documentOptions = { verificationUrl: url, qrCodeDataUrl, logoDataUrl: `data:image/png;base64,${logo.toString('base64')}`, agentName: 'Sample field agent' };
  const html = dwellingDocument(household, documentOptions);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('0.000000, 0.000000'));
  assert.ok(!html.includes('National Grid / Solar'));
  assert.ok(!html.includes('Cryptographic'));

  // Keep printable visual fixtures outside the application source tree.
  const output = path.resolve('..', 'ui-proposals', 'fims-v2', 'implemented', 'documents');
  await mkdir(output, { recursive: true });
  await writeFile(path.join(output, 'farmer-certificate-preview.pdf'), Buffer.from(pdf));
  await writeFile(path.join(output, 'dwelling-slip.html'), dwellingDocument({ ...household, address: '14 Community Road' }, documentOptions));
  const longFarmer = { ...farmer, firstName: 'Amina Hauwa', middleName: 'Maryam', lastName: 'Bello Abdullahi', address: 'A long registered settlement address with community and landmark details. '.repeat(20) };
  await writeFile(path.join(output, 'certificate-long-address.pdf'), Buffer.from(await generator.generateFarmerCertificate(longFarmer, null, options)));
  const farm = { id: 'SAMPLE-PARCEL-001', primaryCrop: 'rice', farmSize: 2.4, secondaryCrop: [], farmState: 'Jigawa', farmLocalGovernment: 'Garki', farmWard: 'Community', farmPollingUnit: 'community-primary-school', farmCoordinates: [{lat:12,lng:8},{lat:12.001,lng:8},{lat:12.001,lng:8.002}], soilType: null } as unknown as Farm;
  await writeFile(path.join(output, 'certificate-with-farm.pdf'), Buffer.from(await generator.generateFarmerCertificate({ ...farmer, farms: [farm] }, null, options)));
  console.log('Registry document checks passed: missing data, status, addresses, identifiers, escaping, URLs and printable fixtures.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
