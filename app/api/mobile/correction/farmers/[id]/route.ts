import {enrollmentReviewLocked} from '@/lib/enrollment-review';
import { normalizePhoneFields } from '@/lib/phone-input';
import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getMobileUser, requireRole } from '@/lib/mobileAuth';

/**
 * Fields a Data Correction Agent is permitted to update.
 * NIN is intentionally excluded — it is a permanent identity key.
 */
const EDITABLE_FIELDS = new Set([
  'firstName', 'middleName', 'lastName',
  'dateOfBirth', 'gender', 'maritalStatus', 'employmentStatus',
  'phone', 'email', 'whatsAppNumber',
  'address', 'state', 'lga', 'ward', 'pollingUnit',
  'bankName', 'accountNumber', 'accountName', 'bvn',
]);

// ─── GET /api/mobile/correction/farmers/[id] ──────────────────────────────────

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await getMobileUser(req);
  if ('error' in authResult) return authResult.error;
  const { user } = authResult;

  const roleError = requireRole(user, 'data_correction_agent', 'admin');
  if (roleError) return roleError;

  const { id } = await params;

  const farmer = await prisma.farmer.findUnique({
    where: { id },
    include: { referees: true },
  });

  if (!farmer) {
    return NextResponse.json({ error: 'Farmer not found' }, { status: 404 });
  }

  return NextResponse.json(farmer);
}

// ─── PATCH /api/mobile/correction/farmers/[id] ────────────────────────────────

async function PATCHHandler(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResult = await getMobileUser(req);
  if ('error' in authResult) return authResult.error;
  const { user } = authResult;

  const roleError = requireRole(user, 'data_correction_agent', 'admin');
  if (roleError) return roleError;

  const { id } = await params;
  if(await enrollmentReviewLocked('farmer',id))return NextResponse.json({error:'This record was returned for correction. Open My corrections to resubmit it for management review.'},{status:409});

  const existing = await prisma.farmer.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: 'Farmer not found' }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const phoneError=normalizePhoneFields(body,['phone','whatsAppNumber'],existing,['phone']);
    if(phoneError)return NextResponse.json({error:phoneError},{status:400});
    // Strip any non-editable fields (NIN, id, timestamps, etc.)
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (EDITABLE_FIELDS.has(key)) {
      sanitized[key] = value === '' ? null : value;
    }
  }

  if (Object.keys(sanitized).length === 0) {
    return NextResponse.json({ error: 'No editable fields provided' }, { status: 400 });
  }

  // Uniqueness check: phone
  if (sanitized.phone && sanitized.phone !== existing.phone) {
    const dup = await prisma.farmer.findUnique({
      where: { phone: sanitized.phone as string },
    });
    if (dup) {
      return NextResponse.json(
        { error: 'Phone number is already registered to another farmer' },
        { status: 409 }
      );
    }
  }

  // Uniqueness check: bvn (only if changed and not null)
  if (sanitized.bvn && sanitized.bvn !== existing.bvn) {
    const dup = await prisma.farmer.findFirst({
      where: { bvn: sanitized.bvn as string, NOT: { id } },
    });
    if (dup) {
      return NextResponse.json(
        { error: 'BVN is already registered to another farmer' },
        { status: 409 }
      );
    }
  }

  // Build diff — record only fields that actually changed
  const changes: Record<string, { from: unknown; to: unknown }> = {};

  for (const [key, newVal] of Object.entries(sanitized)) {
    const oldVal = (existing as Record<string, unknown>)[key];
    if (String(oldVal ?? '') !== String(newVal ?? '')) {
      changes[key] = { from: oldVal ?? null, to: newVal ?? null };
    }
  }

  if (Object.keys(changes).length === 0) {
    return NextResponse.json({ error: 'No fields changed' }, { status: 400 });
  }

  // Create a pending DataCorrection — admin must approve before changes are applied
  const correction = await prisma.dataCorrection.create({
    data: {
      farmerId:       id,
      correctionType: 'FARMER',
      submittedBy:    user.id,
      changes: changes as any,
    },
  });

  return NextResponse.json(
    { pending: true, correctionId: correction.id, message: 'Correction submitted for admin review' },
    { status: 202 },
  );
}

export const PATCH=withMutationAudit(PATCHHandler,'/api/mobile/correction/farmers/[id]');
