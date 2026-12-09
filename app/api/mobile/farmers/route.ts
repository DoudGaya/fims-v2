import {validateReviewValues} from '@/lib/enrollment-review';
import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getMobileUser, requireRole } from '@/lib/mobileAuth';
import { farmerSchema } from '@/lib/validation';
import TermiiService from '@/lib/termiiService';
import { invalidateByPrefix } from '@/lib/cache';

const termiiService = new TermiiService();

/**
 * GET /api/mobile/farmers
 * List / search farmers for mobile agents.
 * Allowed roles: agent, data_correction_agent, survey_agent, admin
 *
 * Query params:
 *   search, query, state, lga, ward, pollingUnit, nin, bvn, status, page, limit
 */
export async function GET(req: NextRequest) {
  const authResult = await getMobileUser(req);
  if ('error' in authResult) return authResult.error;
  const { user } = authResult;

  const roleError = requireRole(user, 'agent', 'household_agent', 'field_agent', 'data_correction_agent', 'survey_agent', 'admin', 'manager');
  if (roleError) return roleError;

  const sp = req.nextUrl.searchParams;
  const page  = Math.max(1, parseInt(sp.get('page')  || '1'));
  const limit = Math.min(100, Math.max(1, parseInt(sp.get('limit') || '50')));
  const skip  = (page - 1) * limit;

  const search      = sp.get('search')      || sp.get('query') || '';
  const state       = sp.get('state')       || '';
  const lga         = sp.get('lga')         || '';
  const ward        = sp.get('ward')        || '';
  const pollingUnit = sp.get('pollingUnit') || '';
  const nin         = sp.get('nin')         || '';
  const bvn         = sp.get('bvn')         || '';
  const status      = sp.get('status')      || '';

  const where: Prisma.FarmerWhereInput = {};

  if (user.role === 'agent') {
    where.agentId = user.id;
  }

  if (search) {
    where.OR = [
      { firstName:  { contains: search, mode: 'insensitive' } },
      { lastName:   { contains: search, mode: 'insensitive' } },
      { middleName: { contains: search, mode: 'insensitive' } },
      { phone:      { contains: search, mode: 'insensitive' } },
      { nin:        { contains: search, mode: 'insensitive' } },
    ];
  }

  // Exact NIN lookup (direct param, no search term)
  if (nin && !search) where.nin = { equals: nin, mode: 'insensitive' };
  if (bvn && !search) where.bvn = { equals: bvn, mode: 'insensitive' };

  if (state)       where.state       = { contains: state,       mode: 'insensitive' };
  if (lga)         where.lga         = { contains: lga,         mode: 'insensitive' };
  if (ward)        where.ward        = { contains: ward,        mode: 'insensitive' };
  if (pollingUnit) where.pollingUnit = { contains: pollingUnit, mode: 'insensitive' };
  if (status && status !== 'all') where.status = status;

  const [farmers, total] = await Promise.all([
    prisma.farmer.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        cluster:  true,
        farms:    true,
        referees: true,
      },
    }),
    prisma.farmer.count({ where }),
  ]);

  return NextResponse.json({
    farmers,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}

/**
 * POST /api/mobile/farmers
 * Create a new farmer record from the mobile enrollment app.
 * Allowed roles: agent, admin
 */
async function POSTHandler(req: NextRequest) {
  const authResult = await getMobileUser(req);
  if ('error' in authResult) return authResult.error;
  const { user } = authResult;

  const roleError = requireRole(user, 'agent', 'field_agent', 'admin');
  if (roleError) return roleError;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = farmerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const data = parsed.data;
    try{await validateReviewValues('farmer',data as unknown as Record<string,unknown>);}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Check required capture fields.'},{status:400});}

  // Duplicate check
  const orConditions: Prisma.FarmerWhereInput[] = [
    ...(data.nin ? [{ nin: data.nin }] : []),
    { phone: data.phone },
    ...(data.bvn ? [{ bvn: data.bvn }] : []),
    ...(data.email ? [{ email: data.email }] : []),
  ];

  const existing = await prisma.farmer.findFirst({
    where: {
      OR: orConditions,
    },
    select: { id: true, nin: true, phone: true, bvn: true, email: true },
  });

  if (existing) {
    if (data.nin && existing.nin === data.nin) {
      return NextResponse.json({ error: 'A farmer with this NIN already exists' }, { status: 409 });
    }
    if (existing.phone === data.phone) {
      return NextResponse.json({ error: 'A farmer with this phone number already exists' }, { status: 409 });
    }
    if (data.bvn && existing.bvn === data.bvn) {
      return NextResponse.json({ error: 'A farmer with this BVN already exists' }, { status: 409 });
    }
    if (data.email && existing.email === data.email) {
      return NextResponse.json({ error: 'A farmer with this email already exists' }, { status: 409 });
    }
  }

  const nin = data.nin || `GEN-${Date.now()}-${Math.random().toString(36).substring(7).toUpperCase()}`;

  const {
    farmOwnership,
    farmingSeason,
    farmSize,
    primaryCrop,
    secondaryCrop,
    farmingExperience,
    farmLatitude,
    farmLongitude,
    farmPolygon,
    referees,
    ...farmerData
  } = data;

    if(farmSize!==undefined||primaryCrop||secondaryCrop||farmingExperience!==undefined||farmLatitude!==undefined||farmLongitude!==undefined||farmPolygon){try{await validateReviewValues('farm',{farmSize,primaryCrop,farmOwnership,farmingSeason,farmState:farmerData.state,farmLocalGovernment:farmerData.lga,farmWard:farmerData.ward,farmPollingUnit:farmerData.pollingUnit,farmLatitude,farmLongitude,farmPolygon});}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Complete the farm details or register the farmer first, then add the farm.'},{status:400});}}
  const newFarmer = await prisma.farmer.create({
    data: {
      ...farmerData,
      nin,
      status: 'Pending',
      registrationDate: new Date(),
      agentId: user.id,
      ...(referees && referees.length > 0 ? {
        referees: {
          create: referees
        }
      } : {}),
      ...((farmSize !== undefined || primaryCrop || secondaryCrop || farmingExperience !== undefined || farmLatitude !== undefined || farmLongitude !== undefined || farmPolygon) ? {
        farms: {
          create: {
            capturedById:user.id,
            farmOwnership,
            farmingSeason,
            farmSize,
            primaryCrop,
            secondaryCrop: secondaryCrop
              ? (Array.isArray(secondaryCrop)
                  ? secondaryCrop
                  : secondaryCrop.split(',').map((s: string) => s.trim()).filter(Boolean))
              : [],
            farmingExperience,
            farmLatitude,
            farmLongitude,
            farmPolygon: farmPolygon || undefined,
            farmState: farmerData.state,
            farmLocalGovernment: farmerData.lga,
            farmWard: farmerData.ward,
            farmPollingUnit: farmerData.pollingUnit,
          }
        }
      } : {})
    },
  });

  if (newFarmer.phone) {
    const smsText = `Dear ${newFarmer.firstName}, your farmer enrollment with CCSA has been successfully recorded. NIN: ${nin}. Status: Registered.`;
    termiiService.sendMessage(newFarmer.phone, smsText).catch((err) => {
      console.error('Failed to send farmer enrollment SMS notification:', err);
    });
  }

  Promise.all([
    invalidateByPrefix('fims:v1:farmers'),
    invalidateByPrefix('fims:v1:dashboard'),
  ]).catch(() => {});

  return NextResponse.json(newFarmer, { status: 201 });
}

export const POST=withMutationAudit(POSTHandler,'/api/mobile/farmers');
