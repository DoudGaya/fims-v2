import {createCapturedFarm} from '@/lib/farm-capture';
import {ReportInputError} from '@/lib/reporting/periods';
import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getMobileUser, requireRole } from '@/lib/mobileAuth';
import { z } from 'zod';
import TermiiService from '@/lib/termiiService';

const termiiService = new TermiiService();

const parseFloatOrUndefined = (val: any) => {
  if (val === '' || val === null || val === undefined) return undefined;
  const parsed = parseFloat(val);
  return isNaN(parsed) ? undefined : parsed;
};

const parseIntOrUndefined = (val: any) => {
  if (val === '' || val === null || val === undefined) return undefined;
  const parsed = parseInt(val, 10);
  return isNaN(parsed) ? undefined : parsed;
};

const farmCreateSchema = z.object({
  farmerId: z.string().min(1).optional(),
  householdId:z.string().min(1).optional(),
  offlineId:z.string().min(1).max(150).optional(),
  farmSize: z.any().transform(parseFloatOrUndefined),
  primaryCrop: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  secondaryCrop: z.union([z.string(), z.array(z.string())])
    .optional()
    .nullable()
    .transform((val) => {
      if (typeof val === 'string') return val.split(',').map((s) => s.trim()).filter(Boolean);
      return val ?? [];
    }),
  cropVariety:z.string().optional(),
  produceCategory: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  farmOwnership: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  farmState: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  farmCity:z.string().optional().nullable(),
  farmLocalGovernment: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  farmingSeason: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  farmWard: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  farmPollingUnit: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  farmingExperience: z.any().transform(parseIntOrUndefined),
  farmLatitude: z.any().transform(parseFloatOrUndefined),
  farmLongitude: z.any().transform(parseFloatOrUndefined),
  farmPolygon: z.any().optional().nullable(),
  farmCoordinates: z.any().optional().nullable(),
  soilType: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  soilPH: z.any().transform(parseFloatOrUndefined),
  soilFertility: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  farmArea: z.any().transform(parseFloatOrUndefined),
  farmElevation: z.any().transform(parseFloatOrUndefined),
  year: z.any().transform(parseFloatOrUndefined),
  yieldSeason: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  crop: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  quantity: z.any().transform(parseFloatOrUndefined),
  coordinateSystem: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
  landforms: z.string().optional().or(z.literal('')).transform(v => v === '' ? undefined : v),
});

/**
 * POST /api/mobile/farms
 * Create a new farm record. Allowed roles: agent, admin
 */
async function POSTHandler(req: NextRequest) {
  const authResult = await getMobileUser(req);
  if ('error' in authResult) return authResult.error;
  const { user } = authResult;

  const roleError = requireRole(user, 'agent', 'field_agent', 'household_agent', 'data_correction_agent', 'admin', 'super_admin');
  if (roleError) return roleError;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = farmCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.format() },
      { status: 400 }
    );
  }

  const {farmerId,householdId,...farmData}=parsed.data;
  let farm;
  try{farm=await createCapturedFarm({...farmData,farmerId,householdId},user.id,!['admin','super_admin'].includes(user.role));}
  catch(e){return NextResponse.json({error:e instanceof ReportInputError?e.message:'Farm could not be saved. Keep your draft and retry.'},{status:e instanceof ReportInputError?400:503});}
  const farmer=farmerId?await prisma.farmer.findUnique({where:{id:farmerId},select:{phone:true,firstName:true}}):null;
  // Send SMS notification to farmer
  if (farmer?.phone) {
    const cropText = farmData.primaryCrop ? ` for ${farmData.primaryCrop}` : '';
    const sizeText = farmData.farmSize ? ` (${farmData.farmSize} ha)` : '';
    const smsText = `Dear ${farmer.firstName}, your farm plot${cropText}${sizeText} has been successfully recorded in CCSA FIMS. Thank you.`;
    termiiService.sendMessage(farmer.phone, smsText).catch((err) => {
      console.error('Failed to send farm capture SMS notification:', err);
    });
  }

  return NextResponse.json(farm, { status: 201 });
}

export const POST=withMutationAudit(POSTHandler,'/api/mobile/farms');

export async function GET(req:NextRequest){
 const auth=await getMobileUser(req);if('error'in auth)return auth.error;
 const householdId=req.nextUrl.searchParams.get('householdId');if(!householdId)return NextResponse.json({error:'Household ID is required.'},{status:400});
 const owner=await prisma.household.findUnique({where:{id:householdId},select:{agentId:true}});
 if(!owner||(!['admin','super_admin'].includes(auth.user.role)&&owner.agentId!==auth.user.id))return NextResponse.json({error:'Household not found or not assigned to you.'},{status:403});
 return NextResponse.json({farms:await prisma.farm.findMany({where:{householdId},orderBy:{createdAt:'desc'},take:100})},{headers:{'Cache-Control':'private, no-store'}});
}
