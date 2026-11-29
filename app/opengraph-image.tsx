import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const alt = 'CCSA FIMS - Farmer information for climate-smart agriculture';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function OpenGraphImage() {
  const logo = await readFile(path.join(process.cwd(), 'public', 'ccsa-logo.png'));
  return new ImageResponse(<div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', padding: '64px', color: '#ffffff', background: 'linear-gradient(125deg, #013358, #014a7a 60%, #016a8a)' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
      <div style={{ display: 'flex', background: '#ffffff', borderRadius: 16, padding: '10px 18px' }}>
        {/* next/og renders an image directly through Satori. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/png;base64,${logo.toString('base64')}`} width={150} height={58} alt="CCSA" />
      </div>
      <div style={{ display: 'flex', fontSize: 23, color: '#dceaf3' }}>Cosmopolitan University Abuja</div>
    </div>
    <div style={{ display: 'flex', fontSize: 22, letterSpacing: 4, marginTop: 64, color: '#8cddd0' }}>CCSA FIMS</div>
    <div style={{ display: 'flex', fontSize: 62, fontWeight: 700, lineHeight: 1.1, marginTop: 18, maxWidth: 1020 }}>Farmer information for climate-smart agriculture.</div>
    <div style={{ display: 'flex', fontSize: 25, marginTop: 30, color: '#dceaf3' }}>Field records · Farm mapping · Household interventions · Analytics</div>
  </div>, size);
}
