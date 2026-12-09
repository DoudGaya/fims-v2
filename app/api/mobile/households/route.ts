import {validateReviewValues} from '@/lib/enrollment-review';
import {validateCaptureLocation} from '@/lib/location-hierarchy';
import { canonicalProviders } from '@/lib/telco';
import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getMobileUser, requireRole } from '@/lib/mobileAuth';
import { formatPollingUnit } from '@/lib/textUtils';
import TermiiService from '@/lib/termiiService';
import { getCached, cacheKey, invalidateByPrefix } from '@/lib/cache';
import { resolveCaptureCluster } from '@/lib/cluster-hierarchy';
import { capturePhone } from '@/lib/phoneValidation';

const termiiService = new TermiiService();

const HOUSEHOLD_LIST_SELECT = Object.fromEntries(
  Object.keys(Prisma.HouseholdScalarFieldEnum)
    .filter((k) => k !== 'houseFrontPhotoUrl' && k !== 'headPhotoUrl')
    .map((k) => [k, true])
) as Prisma.HouseholdSelect;

// Helper to synthesize traceable house number
function generateSyntheticHouseNumber(state: string, lga: string, ward: string, pu: string, seq: number): string {
  const clean = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'LOC';
  const stateCode = clean(state);
  const lgaCode = clean(lga);
  const wardCode = clean(ward);
  const puCode = clean(pu);
  const seqStr = String(seq).padStart(3, '0');
  return `NG-${stateCode}-${lgaCode}-${wardCode}-${puCode}-H${seqStr}`;
}

const householdSchema = z.object({
  id: z.string().optional(),
  clusterId: z.string().max(100).optional().nullable(),
  offlineId: z.string().optional().nullable(),
  houseNumber: z.string().optional().nullable(),

  // Location
  state: z.string().min(1, 'State is required'),
  lga: z.string().min(1, 'LGA is required'),
  ward: z.string().min(1, 'Ward is required'),
  pollingUnit: z.string().min(1, 'Polling Unit is required'),
  address: z.string().optional().nullable(),
  latitude: z.number({ error: 'GPS latitude is required' }),
  longitude: z.number({ error: 'GPS longitude is required' }),
  accuracy: z.number().optional().nullable(),
  houseFrontPhotoUrl: z.string().optional().nullable(),
  houseType: z.string().min(1, 'Dwelling / House type is required'),

  // Head details
  headFirstName: z.string().min(1, 'Head First Name is required'),
  headMiddleName: z.string().optional().nullable(),
  headLastName: z.string().min(1, 'Head Last Name is required'),
  headPhone: z.string().refine(value=>capturePhone(value)!==null,'Use a valid 11-digit Nigerian mobile number, for example 08012345678.').transform(value=>capturePhone(value)!),
  headPhoneVerified: z.boolean().optional().default(false),
  headGender: z.enum(['MALE', 'FEMALE', 'OTHER']),
  headDateOfBirth: z.string().min(1, 'Head Date of Birth is required'),
  headMaritalStatus: z.string().min(1, 'Marital status is required'),
  headNin: z.string().regex(/^\d{11}$/, 'Head NIN must be exactly 11 digits'),
  headPhotoUrl: z.string().optional().nullable(),
  headNinVerified: z.boolean().optional().default(false),
  headEmploymentStatus: z.string().min(1, 'Employment status is required'),
  headOccupation: z.string().min(1, 'Major occupation is required'),
  headEducationLevel: z.string().min(1, 'Education level is required'),
  headEmail: z.string().optional().nullable(),
  headStateOfOrigin: z.string().optional().nullable(),
  headLgaOfOrigin: z.string().optional().nullable(),
  headResidenceAddress: z.string().optional().nullable(),
  gpsAddress: z.string().optional().nullable(),
  locationCapturedAt: z.string().optional().nullable(),

  // Dependents
  wivesCount: z.number().int().min(0).default(0),
  childrenCount: z.number().int().min(0).default(0),
  otherDependentsCount: z.number().int().min(0).default(0),
  totalHouseholdMembers: z.number().int().min(1).default(1),
  dependentsNotes: z.string().optional().nullable(),

  // Livestock & Domestic Animals
  hasLivestock: z.boolean().optional().default(false),
  cattleCount: z.number().int().min(0).default(0),
  horsesCount: z.number().int().min(0).default(0),
  sheepCount: z.number().int().min(0).default(0),
  goatsCount: z.number().int().min(0).default(0),
  poultryCount: z.number().int().min(0).default(0),
  donkeysCount: z.number().int().min(0).default(0),
  otherAnimalsCount: z.number().int().min(0).default(0),
  livestockNotes: z.string().optional().nullable(),
  totalAnimalsCount: z.number().int().min(0).default(0),

  // Telco & Connectivity
  telcoProviders: z.array(z.string()).default([]).transform(canonicalProviders),
  networkType: z.string().optional().nullable(),

  // Economic Activity
  commercialCustomersCount: z.number().int().min(0).default(0),

  // Productive Use of Power (PUE) & Utilities
  hasPUE: z.boolean().default(false),
  pueType: z.string().optional().nullable(),
  pueEquipment: z.array(z.string()).default([]),
  pueDailyHours: z.number().optional().nullable(),
  primaryEnergySource: z.string().min(1, 'Primary energy source is required'),
  waterSource: z.string().min(1, 'Primary water source is required'),

  // Intervention
  interventionStatus: z.string().default('Captured'),
  interventionType: z.string().optional().nullable(),
  interventionNotes: z.string().optional().nullable(),
});

/**
 * GET /api/mobile/households
 * List households for the authenticated agent
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await getMobileUser(req);
    if ('error' in authResult) return authResult.error;
    const { user } = authResult;

    const roleError = requireRole(user, 'household_agent', 'agent', 'field_agent', 'admin', 'manager');
    if (roleError) return roleError;

    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, parseInt(sp.get('page') || '1'));
    const limit = Math.min(2000, Math.max(1, parseInt(sp.get('limit') || '500')));
    const skip = (page - 1) * limit;
    const search = sp.get('search') || sp.get('query') || '';

    const where: Prisma.HouseholdWhereInput = {};

    // Agent only sees their captured households unless admin/manager
    if (user.role === 'household_agent' || user.role === 'agent' || user.role === 'field_agent') {
      where.agentId = user.id;
    }

    if (search) {
      where.OR = [
        { houseNumber: { contains: search, mode: 'insensitive' } },
        { headFirstName: { contains: search, mode: 'insensitive' } },
        { headLastName: { contains: search, mode: 'insensitive' } },
        { headPhone: { contains: search, mode: 'insensitive' } },
        { headNin: { contains: search, mode: 'insensitive' } },
      ];
    }

    const key = cacheKey('mobile:households', {
      userId: user.id,
      page,
      limit,
      search,
    });

    const result = await getCached(key, 60, async () => {
      const [households, total] = await Promise.all([
        prisma.household.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          // Exclude heavy base64 photos from list payloads; fetched per-record via /[id]
          select: HOUSEHOLD_LIST_SELECT,
        }),
        prisma.household.count({ where }),
      ]);

      return {
        households,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      };
    });

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Error fetching mobile households:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

/**
 * POST /api/mobile/households
 * Batch or single ingestion of household capture records from mobile
 */
async function POSTHandler(req: NextRequest) {
  try {
    const authResult = await getMobileUser(req);
    if ('error' in authResult) return authResult.error;
    const { user } = authResult;

    const roleError = requireRole(user, 'household_agent', 'agent', 'field_agent', 'admin', 'manager');
    if (roleError) return roleError;

    const body = await req.json();
    const items = Array.isArray(body) ? body : [body];

    if (items.length === 0) {
      return NextResponse.json({ error: 'No household records provided' }, { status: 400 });
    }

    const results: any[] = [];
    const errors: any[] = [];

    // Count existing households in the DB to calculate sequence baseline if needed
    const currentCount = await prisma.household.count();

    for (let i = 0; i < items.length; i++) {
      const raw = items[i];
      if(raw&&typeof raw.offlineId==='string'&&raw.offlineId.length<=150){const saved=await prisma.household.findFirst({where:{offlineId:raw.offlineId,agentId:user.id}});if(saved){results.push(saved);continue;}}

      const parsed = householdSchema.safeParse(raw);

      if (!parsed.success) {
        errors.push({
          index: i,
          offlineId: raw?.offlineId || null,
          error: 'Validation failed',
          details: parsed.error.format(),
        });
        continue;
      }

      const data = parsed.data;

      // Ensure traceable houseNumber
      let houseNumber = data.houseNumber?.trim();
      if (!houseNumber) {
        const seq = currentCount + results.length + 1;
        houseNumber = generateSyntheticHouseNumber(data.state, data.lga, data.ward, data.pollingUnit, seq);
      }

      try {
        // If an existing record with this offlineId exists for this agent, update it
        let existing = null;
        if (data.offlineId) {
          existing = await prisma.household.findFirst({
            where: { offlineId: data.offlineId, agentId: user.id },
          });
        }

        if(existing){results.push({...existing,offlineId:data.offlineId});continue;}
        await validateCaptureLocation({state:data.state,lga:data.lga,ward:data.ward,pollingUnit:data.pollingUnit});
        if (!existing) {
          // A client-generated number may collide with another household's. Never
          // overwrite that record; assign the next free sequence for this location.
          let attempt = 0;
          while (await prisma.household.findUnique({ where: { houseNumber } })) {
            attempt += 1;
            houseNumber = generateSyntheticHouseNumber(
              data.state, data.lga, data.ward, data.pollingUnit,
              currentCount + results.length + attempt + 1,
            );
            if (attempt > 50) throw new Error('Could not allocate a unique house number');
          }
        }

        const payload = {
          houseNumber,
          state: data.state,
          lga: data.lga,
          ward: data.ward,
          pollingUnit: formatPollingUnit(data.pollingUnit),
          address: data.address || null,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
          accuracy: data.accuracy ?? null,
          houseFrontPhotoUrl: data.houseFrontPhotoUrl || null,
          houseType: data.houseType || null,
          headFirstName: data.headFirstName,
          headMiddleName: data.headMiddleName || null,
          headLastName: data.headLastName,
          headPhone: data.headPhone,
          headPhoneVerified: data.headPhoneVerified ?? false,
          headGender: data.headGender,
          headDateOfBirth: data.headDateOfBirth ? new Date(data.headDateOfBirth) : null,
          headMaritalStatus: data.headMaritalStatus || null,
          headNin: data.headNin || null,
          headPhotoUrl: data.headPhotoUrl || null,
          headNinVerified: data.headNinVerified ?? false,
          headEmploymentStatus: data.headEmploymentStatus || null,
          headOccupation: data.headOccupation || null,
          headEducationLevel: data.headEducationLevel || null,
          headEmail: data.headEmail || null,
          headStateOfOrigin: data.headStateOfOrigin || null,
          headLgaOfOrigin: data.headLgaOfOrigin || null,
          headResidenceAddress: data.headResidenceAddress || null,
          gpsAddress: data.gpsAddress || null,
          locationCapturedAt: data.locationCapturedAt ? new Date(data.locationCapturedAt) : null,
          wivesCount: data.wivesCount,
          childrenCount: data.childrenCount,
          otherDependentsCount: data.otherDependentsCount,
          totalHouseholdMembers: 1 + data.wivesCount + data.childrenCount + data.otherDependentsCount,
          dependentsNotes: data.dependentsNotes || null,
          hasLivestock: [data.cattleCount,data.horsesCount,data.sheepCount,data.goatsCount,data.poultryCount,data.donkeysCount,data.otherAnimalsCount].some(count=>count>0),
          cattleCount: data.cattleCount ?? 0,
          horsesCount: data.horsesCount ?? 0,
          sheepCount: data.sheepCount ?? 0,
          goatsCount: data.goatsCount ?? 0,
          poultryCount: data.poultryCount ?? 0,
          donkeysCount: data.donkeysCount ?? 0,
          otherAnimalsCount: data.otherAnimalsCount ?? 0,
          livestockNotes: data.livestockNotes || null,
          totalAnimalsCount: (
            (data.cattleCount || 0) +
            (data.horsesCount || 0) +
            (data.sheepCount || 0) +
            (data.goatsCount || 0) +
            (data.poultryCount || 0) +
            (data.donkeysCount || 0) +
            (data.otherAnimalsCount || 0)
          ),
          telcoProviders: data.telcoProviders,
          networkType: data.networkType || null,
          commercialCustomersCount: data.commercialCustomersCount,
          hasPUE: data.hasPUE,
          pueType: data.pueType || null,
          pueEquipment: data.pueEquipment,
          pueDailyHours: data.pueDailyHours ?? null,
          primaryEnergySource: data.primaryEnergySource || null,
          waterSource: data.waterSource || null,
          interventionStatus: data.interventionStatus || 'Captured',
          interventionType: data.interventionType || null,
          interventionNotes: data.interventionNotes || null,
          agentId: user.id,
          offlineId: data.offlineId || null,
          syncedAt: new Date(),
        };

        await validateReviewValues('household',payload);
        const attribution=await resolveCaptureCluster(user.id,data,data.clusterId);
        let wasCreated=false;
        const record=await prisma.$transaction(async tx=>{
          if(data.offlineId){await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user.id+':household:'+data.offlineId}))`;const saved=await tx.household.findFirst({where:{agentId:user.id,offlineId:data.offlineId}});if(saved)return saved;}

          const saved=await tx.household.create({data:payload});wasCreated=true;
          if(attribution)await tx.householdClusterAttribution.create({data:{householdId:saved.id,...attribution,createdById:user.id}});
          return saved;
        });
        if(wasCreated&&record.headPhone){
          const smsText=`Dear ${record.headFirstName}, your household has been successfully enrolled in CCSA with House Number: ${record.houseNumber}. Thank you.`;
          termiiService.sendMessage(record.headPhone,smsText).catch(()=>console.error('Household enrollment SMS failed'));
        }

        results.push(record);
      } catch (dbErr: any) {
        console.error(`Error saving household index ${i}:`, dbErr);
        errors.push({
          index: i,
          offlineId: data.offlineId || null,
          error: dbErr.message || 'Database error',
        });
      }
    }

    if (results.length > 0) {
      Promise.all([
        invalidateByPrefix('fims:v1:mobile:households'),
        invalidateByPrefix('fims:v1:households'),
        invalidateByPrefix('fims:v1:dashboard'),
      ]).catch(() => {});
    }

    return NextResponse.json({
      success: errors.length === 0,
      savedCount: results.length,
      failedCount: errors.length,
      households: results,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error: any) {
    console.error('Error in POST /api/mobile/households:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

export const POST=withMutationAudit(POSTHandler,'/api/mobile/households');
