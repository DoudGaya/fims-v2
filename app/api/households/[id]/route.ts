import { canonicalProviders } from '@/lib/telco';
import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { PERMISSIONS } from '@/lib/permissions';
import { ROLE_PERMISSIONS } from '@/lib/rolePermissions';
import { capturePhone } from '@/lib/phoneValidation';
import { invalidateByPrefix } from '@/lib/cache';

function checkHouseholdPermission(session: any, permission: string): boolean {
  if (!session?.user) return false;
  const user = session.user as any;
  const role = (user.role || '').toLowerCase();

  if (['admin', 'super_admin', 'manager'].includes(role)) return true;

  const userRoles = Array.isArray(user.roles) ? user.roles : [];
  if (userRoles.some((r: any) => {
    const name = (typeof r === 'string' ? r : r?.name || '').toLowerCase();
    return ['admin', 'super_admin', 'manager'].includes(name);
  })) {
    return true;
  }

  const permissions: string[] = Array.isArray(user.permissions) ? user.permissions : [];
  if (permissions.includes(permission)) return true;

  const roleDefaults = ROLE_PERMISSIONS[role] || [];
  if (roleDefaults.includes(permission)) return true;

  if (
    permission === PERMISSIONS.HOUSEHOLDS_READ &&
    (permissions.includes(PERMISSIONS.FARMERS_READ) || permissions.includes(PERMISSIONS.DASHBOARD_ACCESS))
  ) {
    return true;
  }

  if (
    permission === PERMISSIONS.HOUSEHOLDS_UPDATE &&
    permissions.includes(PERMISSIONS.FARMERS_UPDATE)
  ) {
    return true;
  }

  if (
    permission === PERMISSIONS.HOUSEHOLDS_DELETE &&
    permissions.includes(PERMISSIONS.FARMERS_DELETE)
  ) {
    return true;
  }

  return false;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!checkHouseholdPermission(session, PERMISSIONS.HOUSEHOLDS_READ)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const { id } = await params;

    const household = await prisma.household.findUnique({
      where: { id },
      include: {
        agent: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            displayName: true,
            phoneNumber: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!household) {
      return NextResponse.json({ error: 'Household not found' }, { status: 404 });
    }

    return NextResponse.json(household);
  } catch (error: any) {
    console.error('Error fetching household:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

async function PATCHHandler(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!checkHouseholdPermission(session, PERMISSIONS.HOUSEHOLDS_UPDATE)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();
    if(body.headPhone!==undefined){
      const phone=typeof body.headPhone==='string'?capturePhone(body.headPhone):null;
      if(!phone)return NextResponse.json({error:'Use a valid 11-digit Nigerian mobile number.'},{status:400});
      body.headPhone=phone;
    }

    const existing = await prisma.household.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Household not found' }, { status: 404 });
    }

    // Restrict edits to actual capture fields; identity and capturing-agent attribution stay stable.
    if(body.telcoProviders!==undefined){if(!Array.isArray(body.telcoProviders)||body.telcoProviders.some((v:unknown)=>typeof v!=='string'))return NextResponse.json({error:'Choose valid telecom providers.'},{status:400});body.telcoProviders=canonicalProviders(body.telcoProviders);}
    const editable=['state','lga','ward','pollingUnit','address','headFirstName','headMiddleName','headLastName','headPhone','headGender','headMaritalStatus','headOccupation','headEmploymentStatus','headEducationLevel','headEmail','wivesCount','childrenCount','otherDependentsCount','totalHouseholdMembers','dependentsNotes','hasLivestock','cattleCount','horsesCount','sheepCount','goatsCount','poultryCount','donkeysCount','otherAnimalsCount','totalAnimalsCount','livestockNotes','telcoProviders','networkType','hasPUE','pueType','pueEquipment','pueDailyHours','primaryEnergySource','waterSource','interventionStatus','interventionType','interventionNotes'];
    const patch=Object.fromEntries(Object.entries(body).filter(([key])=>editable.includes(key)));
    const countFields=['wivesCount','childrenCount','otherDependentsCount','cattleCount','horsesCount','sheepCount','goatsCount','poultryCount','donkeysCount','otherAnimalsCount'];
    if(countFields.some(key=>patch[key]!==undefined&&(!Number.isSafeInteger(patch[key])||Number(patch[key])<0)))return NextResponse.json({error:'Counts must be nonnegative whole numbers.'},{status:400});
    if(body.headPhone!==undefined&&body.headPhone!==existing.headPhone)patch.headPhoneVerified=false;
    if(['wivesCount','childrenCount','otherDependentsCount','totalHouseholdMembers'].some(key=>patch[key]!==undefined))patch.totalHouseholdMembers=1+Number(patch.wivesCount??existing.wivesCount)+Number(patch.childrenCount??existing.childrenCount)+Number(patch.otherDependentsCount??existing.otherDependentsCount);
    const species=['cattleCount','horsesCount','sheepCount','goatsCount','poultryCount','donkeysCount','otherAnimalsCount'];
    if(species.some(key=>patch[key]!==undefined)||patch.totalAnimalsCount!==undefined){patch.totalAnimalsCount=species.reduce((n,key)=>n+Number(patch[key]??existing[key as keyof typeof existing]),0);patch.hasLivestock=Number(patch.totalAnimalsCount)>0;}
    const updated = await prisma.$transaction(async tx=>{
    const record = await tx.household.update({
      where: { id },
      data: {
        ...patch,
        updatedAt: new Date(),
      },
      include: {
        agent: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });

    await tx.auditLog.create({data:{action:'HOUSEHOLD_UPDATE',tableName:'households',recordId:id,userId:(session.user as {id:string}).id,oldValues:{headPhone:existing.headPhone},newValues:{fields:Object.keys(patch),phoneChanged:patch.headPhone!==undefined&&patch.headPhone!==existing.headPhone}}});
    return record;
    });
    await invalidateByPrefix('fims:v1:households');

    return NextResponse.json(updated);
  } catch (error: any) {
    console.error('Error updating household:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

async function DELETEHandler(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!checkHouseholdPermission(session, PERMISSIONS.HOUSEHOLDS_DELETE)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }

    const { id } = await params;

    await prisma.household.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: 'Household deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting household:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}

export const PATCH=withMutationAudit(PATCHHandler,'/api/households/[id]');

export const DELETE=withMutationAudit(DELETEHandler,'/api/households/[id]');
