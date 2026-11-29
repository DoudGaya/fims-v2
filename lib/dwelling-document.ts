import type { Household } from '@prisma/client';
import { formatFullName } from './textUtils';
import { escapeHtml as e, registryAddress, registryDate, recordLabel } from './registry-display';

export function dwellingDocument(household: Household, options: {
  verificationUrl: string; qrCodeDataUrl: string; logoDataUrl: string; agentName: string;
}) {
  const address = registryAddress(household);
  const field = (label: string, value: unknown) => `<div class="field"><dt>${e(label)}</dt><dd>${e(value == null || value === '' ? 'Not recorded' : value)}</dd></div>`;
  const coordinates = household.latitude != null && household.longitude != null
    ? `${household.latitude.toFixed(6)}, ${household.longitude.toFixed(6)}` : 'Not recorded';
  const fullName = formatFullName(household.headFirstName, household.headMiddleName, household.headLastName);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dwelling registration slip - ${e(household.houseNumber)}</title>
<style>
@page{size:A4 portrait;margin:12mm}
*{box-sizing:border-box}body{margin:0;background:#edf3f6;color:#142e3d;font:14px/1.5 Arial,Helvetica,sans-serif}
.toolbar{max-width:850px;margin:20px auto;display:flex;justify-content:space-between;align-items:center;gap:16px;padding:0 16px;color:#516774;font-size:13px}
.toolbar button{background:#052f4a;color:white;border:0;padding:12px 18px;border-radius:7px;font:600 14px Arial;cursor:pointer}
.document{max-width:850px;margin:0 auto 32px;background:white;padding:40px 44px;border:1px solid #d8e3e9;border-top:4px solid #0f766e}
.brand{display:flex;gap:18px;align-items:center;padding-bottom:22px;border-bottom:1px solid #d8e3e9}.brand img{width:110px;height:44px;object-fit:contain}
.brand p{margin:0;font-size:12px;color:#516774}.brand strong{display:block;font-size:14px;color:#142e3d;margin-bottom:3px}
.eyebrow{text-transform:uppercase;letter-spacing:1.4px;font-size:10px;color:#516774;margin:26px 0 6px}
h1{font-size:29px;letter-spacing:-.7px;line-height:1.2;margin:0 0 10px;font-weight:600}h2{font-size:14px;margin:0 0 15px}
.intro{color:#516774;font-size:12px;max-width:600px;margin:0}
.reference{background:#edf3f6;border:1px solid #d8e3e9;border-radius:6px;padding:18px 20px;margin:22px 0;display:flex;justify-content:space-between;gap:18px;align-items:center}
.reference small{display:block;color:#516774;font-size:10px;margin-bottom:5px}.reference strong{font:600 19px/1.4 monospace;overflow-wrap:anywhere}
.status{font-size:11px;border:1px solid #b4cbc6;background:#eaf7f0;color:#16654c;border-radius:4px;padding:5px 9px;white-space:nowrap}
.columns{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin:24px 0}.columns>section{min-width:0}
dl{display:grid;grid-template-columns:1fr 1fr;gap:14px 18px;margin:0}
dt{font-size:10px;color:#516774;margin-bottom:3px}dd{font-size:12px;margin:0;font-weight:500;overflow-wrap:anywhere}
address{font-style:normal;font-size:13px;line-height:1.6;margin-bottom:14px;overflow-wrap:anywhere}.name{font-size:17px;font-weight:600;margin:0 0 16px}
.divider{border-top:1px solid #d8e3e9;padding-top:20px;margin-top:22px}.summary{grid-template-columns:repeat(4,minmax(0,1fr))}
.verification{display:flex;align-items:center;gap:22px;background:#f5f8fa;border:1px solid #d8e3e9;padding:18px;margin-top:24px;border-radius:6px;break-inside:avoid}
.verification img{width:112px;height:112px;flex-shrink:0}.verification h2{margin:0 0 7px}.verification p{font-size:11px;color:#516774;margin:0 0 9px}
.verification a{font:10px/1.5 monospace;color:#052f4a;overflow-wrap:anywhere}
.note{font-size:10px;line-height:1.6;color:#516774;margin-top:20px}
footer{display:flex;justify-content:space-between;gap:15px;border-top:1px solid #d8e3e9;padding-top:13px;margin-top:20px;font-size:9px;color:#516774}
@media(max-width:600px){.document{padding:24px 20px;margin:0 12px 20px}.columns{grid-template-columns:1fr}.summary{grid-template-columns:1fr 1fr}.reference{display:block}.status{display:inline-block;margin-top:10px}.brand{align-items:flex-start}.brand img{width:90px}.verification{gap:12px;padding:12px}.verification img{width:90px;height:90px}h1{font-size:25px}footer{flex-wrap:wrap}}
@media print{body{background:white;font-size:12px}.toolbar{display:none}.document{max-width:none;margin:0;padding:7mm 6mm;border:0;border-top:1mm solid #0f766e}.columns{grid-template-columns:1fr 1fr;gap:7mm}.summary{grid-template-columns:repeat(4,minmax(0,1fr))}.reference{display:flex}.status{margin:0}.verification img{width:30mm;height:30mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}section,footer,.reference{break-inside:avoid}}
</style></head><body>
<div class="toolbar"><span>CCSA dwelling registration slip · A4</span><button type="button" onclick="window.print()">Print / Save PDF</button></div>
<article class="document">
<header class="brand">${options.logoDataUrl ? `<img src="${e(options.logoDataUrl)}" alt="CCSA">` : '<strong>CCSA</strong>'}<div><strong>Centre for Climate-Smart Agriculture</strong><p>Cosmopolitan University Abuja, Nigeria</p><p>Field Information Management System</p></div></header>
<p class="eyebrow">Household interventions</p><h1>Dwelling registration slip</h1>
<p class="intro">A reference for the household and dwelling captured in the CCSA registry. Keep this slip for future record checks.</p>
<div class="reference"><div><small>Dwelling reference</small><strong>${e(household.houseNumber)}</strong></div><span class="status">Registry record</span></div>
<div class="columns">
<section><h2>Registered household</h2><p class="name">${e(fullName)}</p><dl>${field('Phone', household.headPhone)}${field('Household members', household.totalHouseholdMembers)}${field('Children', household.childrenCount)}${field('Intervention status', recordLabel(household.interventionStatus))}</dl></section>
<section><h2>Dwelling address</h2><address><strong>${e(address.street || 'Street address not recorded')}</strong><br>${e(address.locality)}</address><dl>${field('Ward', address.ward)}${field('Polling unit', address.pollingUnit)}${field('Dwelling type', recordLabel(household.houseType))}${field('GPS coordinates', coordinates)}</dl></section>
</div>
<section class="divider"><h2>Energy & connectivity</h2><dl class="summary">${field('Primary energy', household.primaryEnergySource)}${field('Water source', household.waterSource)}${field('Telco / network', [...household.telcoProviders, household.networkType].filter(Boolean).join(' · '))}${field('Productive energy use', household.hasPUE ? household.pueType || 'Recorded' : 'No PUE recorded')}</dl></section>
<section class="divider"><dl class="summary">${field('Registered on', registryDate(household.createdAt))}${field('Last updated', registryDate(household.updatedAt))}${field('Captured by', options.agentName)}${field('Printed on', registryDate(new Date()))}</dl></section>
<section class="verification"><img src="${e(options.qrCodeDataUrl)}" alt="QR code to verify this dwelling"><div><h2>Check this dwelling record</h2><p>Scan the QR code or open the link below. Match the dwelling reference, household name and address with the registry.</p><a href="${e(options.verificationUrl)}">${e(options.verificationUrl)}</a></div></section>
<p class="note">This slip confirms that a dwelling record exists in FIMS. It does not establish property ownership or confirm intervention eligibility, approval or payment. Missing details mean the information has not been recorded.</p>
<footer><span>CCSA · Cosmopolitan University Abuja</span><span>${e(household.houseNumber)}</span></footer>
</article></body></html>`;
}