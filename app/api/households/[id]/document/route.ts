import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { formatFullName } from '@/lib/textUtils';
import { documentBaseUrl, verificationUrl } from '@/lib/registry-display';
import { dwellingDocument } from '@/lib/dwelling-document';
import * as QRCode from 'qrcode';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const household = await prisma.household.findFirst({
      where: { OR: [{ id }, { houseNumber: id }, { offlineId: id }] },
      include: { agent: { select: { displayName: true, firstName: true, lastName: true } } },
    });
    if (!household) return new NextResponse('Household record not found', { status: 404 });
    const url = verificationUrl(documentBaseUrl(req), 'dwelling', household.houseNumber);
    const qrCodeDataUrl = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 4, width: 360, color: { dark: '#052f4a', light: '#ffffff' } });
    const logo = await readFile(path.join(process.cwd(), 'public', 'ccsa-logo.png')).catch(() => null);
    const html = dwellingDocument(household, {
      verificationUrl: url, qrCodeDataUrl,
      logoDataUrl: logo ? `data:image/png;base64,${logo.toString('base64')}` : '',
      agentName: household.agent?.displayName || formatFullName(household.agent?.firstName, null, household.agent?.lastName),
    });
    return new NextResponse(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Dwelling document generation error:', error);
    return new NextResponse('Unable to load the dwelling slip. Please try again.', { status: 500 });
  }
}
