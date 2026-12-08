import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { PERMISSIONS } from '@/lib/permissions';
import { ROLE_PERMISSIONS } from '@/lib/rolePermissions';
import { invalidateByPrefix } from '@/lib/cache';
import { normalizeNigerianPhone, checkTermiiNumberStatus } from '@/lib/phoneValidation';
import { hasNINConfig, lookupNINFromProvider } from '@/lib/ninProvider';
import TermiiService from '@/lib/termiiService';

export const dynamic = 'force-dynamic';

const termiiService = new TermiiService();

function canManageHouseholds(session: any): boolean {
  if (!session?.user) return false;
  const user = session.user as any;
  const role = (user.role || '').toLowerCase();
  if (['admin', 'super_admin', 'manager'].includes(role)) return true;

  const permissions: string[] = Array.isArray(user.permissions) ? user.permissions : [];
  const roleDefaults = ROLE_PERMISSIONS[role] || [];
  return (
    permissions.includes(PERMISSIONS.HOUSEHOLDS_READ) ||
    roleDefaults.includes(PERMISSIONS.HOUSEHOLDS_READ)
  );
}

/**
 * GET /api/households/verify-phones
 * Free, instant format & duplicate audit across all household phone numbers.
 */
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canManageHouseholds(session)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const rows = await prisma.household.findMany({
      select: {
        id: true,
        houseNumber: true,
        headFirstName: true,
        headLastName: true,
        headPhone: true,
        headPhoneVerified: true,
        headNin: true,
        state: true,
        lga: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    let verifiedCount = 0;
    let unverifiedCount = 0;
    let nimcMatchableCount = 0;
    const invalidFormat: Array<{
      id: string;
      houseNumber: string;
      name: string;
      phone: string;
      location: string;
    }> = [];
    const byNormalizedPhone = new Map<
      string,
      Array<{ id: string; houseNumber: string; name: string; location: string }>
    >();

    for (const r of rows) {
      if (r.headPhoneVerified) verifiedCount++;
      else {
        unverifiedCount++;
        if (r.headNin && /^\d{11}$/.test(r.headNin.trim())) {
          nimcMatchableCount++;
        }
      }

      const norm = normalizeNigerianPhone(r.headPhone);
      const name = `${r.headFirstName} ${r.headLastName}`.trim();
      const location = `${r.lga}, ${r.state}`;

      if (!norm.validFormat) {
        invalidFormat.push({
          id: r.id,
          houseNumber: r.houseNumber,
          name,
          phone: r.headPhone,
          location,
        });
      } else if (norm.local) {
        const list = byNormalizedPhone.get(norm.local) || [];
        list.push({ id: r.id, houseNumber: r.houseNumber, name, location });
        byNormalizedPhone.set(norm.local, list);
      }
    }

    const duplicates: Array<{
      phone: string;
      count: number;
      households: Array<{ id: string; houseNumber: string; name: string; location: string }>;
    }> = [];

    for (const [phone, households] of byNormalizedPhone.entries()) {
      if (households.length > 1) {
        duplicates.push({ phone, count: households.length, households });
      }
    }
    duplicates.sort((a, b) => b.count - a.count);

    return NextResponse.json({
      summary: {
        total: rows.length,
        verifiedCount,
        unverifiedCount,
        nimcMatchableCount,
        invalidFormatCount: invalidFormat.length,
        duplicateNumbersCount: duplicates.length,
      },
      invalidFormat: invalidFormat.slice(0, 50),
      duplicates: duplicates.slice(0, 50),
      capabilities: {
        hasNimc: hasNINConfig(),
        hasTermii: Boolean(process.env.TERMII_API_KEY),
      },
    });
  } catch (error: any) {
    console.error('Error auditing household phones:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

/**
 * POST /api/households/verify-phones
 * Modes:
 *  - nimc_match: batch verify unverified households by comparing headPhone vs NIMC telephoneno
 *  - termii_status: batch verify unverified households via Termii Number Insights HLR status
 *  - send_otp: send 6-digit OTP via Termii to a single household
 *  - verify_otp: verify OTP code and mark headPhoneVerified = true
 *  - manual_verify: admin marks a single household phone as verified
 */
async function POSTHandler(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (!canManageHouseholds(session)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const body = await req.json();
    const mode = String(body?.mode || '');

    if (mode === 'nimc_match') {
      if (!hasNINConfig()) {
        return NextResponse.json({ error: 'NIMC API is not configured on this server' }, { status: 503 });
      }

      const limit = Math.min(50, Math.max(1, Number(body?.limit) || 25));
      const offset = Math.max(0, Number(body?.offset) || 0);

      const candidates = await prisma.household.findMany({
        where: {
          headPhoneVerified: false,
          headNin: { not: null },
        },
        take: limit,
        skip: offset,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          houseNumber: true,
          headPhone: true,
          headNin: true,
        },
      });

      let verified = 0;
      let mismatched = 0;
      let failed = 0;
      const verifiedIds: string[] = [];

      for (const h of candidates) {
        const cleanNin = (h.headNin || '').trim();
        if (!/^\d{11}$/.test(cleanNin)) {
          failed++;
          continue;
        }
        try {
          const nimcData = await lookupNINFromProvider(cleanNin);
          const nimcPhone = normalizeNigerianPhone(nimcData?.telephoneno || nimcData?.phone);
          const capturedPhone = normalizeNigerianPhone(h.headPhone);

          if (nimcPhone.local && capturedPhone.local && nimcPhone.local === capturedPhone.local) {
            await prisma.household.update({
              where: { id: h.id },
              data: { headPhoneVerified: true, headNinVerified: true },
            });
            verified++;
            verifiedIds.push(h.id);
          } else {
            mismatched++;
          }
        } catch {
          failed++;
        }
      }

      if (verified > 0) {
        await Promise.all([
          invalidateByPrefix('fims:v1:households'),
          invalidateByPrefix('fims:v1:mobile:households'),
        ]).catch(() => {});
      }

      return NextResponse.json({
        mode,
        checked: candidates.length,
        verified,
        mismatched,
        failed,
        verifiedIds,
      });
    }

    if (mode === 'termii_status') {
      if (!process.env.TERMII_API_KEY) {
        return NextResponse.json({ error: 'TERMII_API_KEY is not configured' }, { status: 503 });
      }

      const limit = Math.min(50, Math.max(1, Number(body?.limit) || 25));
      const offset = Math.max(0, Number(body?.offset) || 0);

      const candidates = await prisma.household.findMany({
        where: { headPhoneVerified: false },
        take: limit,
        skip: offset,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          houseNumber: true,
          headPhone: true,
        },
      });

      let verified = 0;
      let unreachable = 0;
      let failed = 0;
      const verifiedIds: string[] = [];

      for (const h of candidates) {
        try {
          const status = await checkTermiiNumberStatus(h.headPhone);
          if (status.active) {
            await prisma.household.update({
              where: { id: h.id },
              data: { headPhoneVerified: true },
            });
            verified++;
            verifiedIds.push(h.id);
          } else {
            unreachable++;
          }
        } catch {
          failed++;
        }
      }

      if (verified > 0) {
        await Promise.all([
          invalidateByPrefix('fims:v1:households'),
          invalidateByPrefix('fims:v1:mobile:households'),
        ]).catch(() => {});
      }

      return NextResponse.json({
        mode,
        checked: candidates.length,
        verified,
        unreachable,
        failed,
        verifiedIds,
      });
    }

    // Single-household modes
    const householdId = String(body?.householdId || '');
    if (!householdId) {
      return NextResponse.json({ error: 'householdId is required' }, { status: 400 });
    }

    const household = await prisma.household.findUnique({
      where: { id: householdId },
      select: { id: true, headPhone: true, headPhoneVerified: true },
    });
    if (!household) {
      return NextResponse.json({ error: 'Household not found' }, { status: 404 });
    }

    if (mode === 'send_otp') {
      const norm = normalizeNigerianPhone(household.headPhone);
      if (!norm.validFormat || !norm.intl) {
        return NextResponse.json(
          { error: `Invalid Nigerian phone number format: ${household.headPhone}` },
          { status: 422 }
        );
      }
      const res = await termiiService.sendVerificationCode(`+${norm.intl}`);
      return NextResponse.json({ success: true, verificationId: res.verificationId });
    }

    if (mode === 'verify_otp') {
      const { verificationId, code } = body;
      if (!verificationId || !code) {
        return NextResponse.json({ error: 'verificationId and code are required' }, { status: 400 });
      }
      const norm = normalizeNigerianPhone(household.headPhone);
      const valid = await termiiService.verifyCode(
        String(verificationId),
        String(code).trim(),
        norm.intl ? `+${norm.intl}` : household.headPhone
      );
      if (!valid) {
        return NextResponse.json({ error: 'Invalid or expired OTP code' }, { status: 400 });
      }
      await prisma.household.update({
        where: { id: household.id },
        data: { headPhoneVerified: true },
      });
      await Promise.all([
        invalidateByPrefix('fims:v1:households'),
        invalidateByPrefix('fims:v1:mobile:households'),
      ]).catch(() => {});
      return NextResponse.json({ success: true, verified: true });
    }

    if (mode === 'manual_verify') {
      const norm = normalizeNigerianPhone(household.headPhone);
      if (!norm.validFormat) {
        return NextResponse.json(
          { error: `Cannot verify invalid Nigerian phone format: ${household.headPhone}` },
          { status: 422 }
        );
      }
      await prisma.household.update({
        where: { id: household.id },
        data: { headPhoneVerified: true },
      });
      await Promise.all([
        invalidateByPrefix('fims:v1:households'),
        invalidateByPrefix('fims:v1:mobile:households'),
      ]).catch(() => {});
      return NextResponse.json({ success: true, verified: true });
    }

    return NextResponse.json({ error: 'Unsupported verification mode' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in POST /api/households/verify-phones:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

export const POST=withMutationAudit(POSTHandler,'/api/households/verify-phones');
