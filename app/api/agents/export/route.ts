import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { PERMISSIONS } from '@/lib/permissions';
import { agentRegistryWhere, agentPerformanceWhere, agentRegistryOrder } from '@/lib/registry-query';
import { csvCell } from '@/lib/reporting/catalog';

export const dynamic = 'force-dynamic';

// Helper to check permissions
const checkPermission = (permissions: string[] | undefined, permission: string) => {
    return permissions?.includes(permission) || false;
};

const escapeCsv = csvCell;

function extractFromBlob(address: string | null | undefined, label: string): string {
    if (!address) return '';
    const m = address.match(new RegExp(`${label}:\\s*([^\\n]+)`, 'i'));
    return m?.[1]?.trim() ?? '';
}

export async function GET(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);

        if (!session) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const userPermissions = (session.user as any).permissions as string[];

        if (!checkPermission(userPermissions, PERMISSIONS.AGENTS_READ)) {
            return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
        }

        const searchParams = req.nextUrl.searchParams;
        const where = agentRegistryWhere(searchParams);
        const farmersWhere = agentPerformanceWhere(searchParams);

        const agents = await prisma.user.findMany({
            where,
            orderBy: agentRegistryOrder(searchParams.get('sort')),
            select: {
                id: true,
                email: true,
                displayName: true,
                firstName: true,
                lastName: true,
                phoneNumber: true,
                role: true,
                isActive: true,
                lastLogin: true,
                createdAt: true,
                _count: {
                    select: {
                        farmers: {
                          where: farmersWhere
                        }
                    }
                },
                agent: {
                    select: {
                        state: true,
                        localGovernment: true,
                        ward: true,
                        address: true,
                        assignedState: true,
                        assignedLGA: true,
                        assignedWards: true,
                        status: true,
                        nin: true,
                        bvn: true,
                        bankName: true,
                        accountNumber: true,
                        accountName: true,
                        gender: true,
                        dateOfBirth: true,
                        employmentStatus: true,
                        maritalStatus: true,
                        whatsAppNumber: true,
                        phone: true,
                        city: true,
                        pollingUnit: true,
                        employmentType: true,
                    }
                }
            }
        });

        // Generate CSV
        const headers = [
            'ID',
            'Display Name',
            'First Name',
            'Last Name',
            'Email',
            'Phone Number',
            'Status',
            'Agent Role',
            'Account Access',
            'Assigned State',
            'Assigned LGA',
            'Assigned Wards',
            'Registrations Count',
            'Date Joined',
            'Last Login',
            'State',
            'LGA',
            'Ward',
            'Address',
            'NIN',
            'BVN',
            'Bank Name',
            'Account Number',
            'Account Name',
            'Gender',
            'Date of Birth',
            'Employment Status',
            'Marital Status',
            'WhatsApp Number',
            'Agent Direct Phone',
            'City',
            'Polling Unit',
            'Course of Study',
            'Enrollment Code',
            'Cluster',
        ];

        const csvRows = [headers.join(',')];

        for (const agent of agents) {
            const row = [
                agent.id,
                agent.displayName,
                agent.firstName,
                agent.lastName,
                agent.email,
                agent.phoneNumber,
                agent.agent?.status || 'Not recorded',
                agent.role,
                agent.isActive ? 'Enabled' : 'Disabled',
                agent.agent?.assignedState,
                agent.agent?.assignedLGA,
                Array.isArray(agent.agent?.assignedWards) ? agent.agent?.assignedWards.join(';') : '',
                agent._count.farmers,
                agent.createdAt ? new Date(agent.createdAt).toISOString().split('T')[0] : '',
                agent.lastLogin ? new Date(agent.lastLogin).toISOString() : '',
                agent.agent?.state,
                agent.agent?.localGovernment,
                agent.agent?.ward,
                agent.agent?.address,
                agent.agent?.nin,
                agent.agent?.bvn,
                agent.agent?.bankName,
                agent.agent?.accountNumber,
                agent.agent?.accountName,
                agent.agent?.gender,
                agent.agent?.dateOfBirth ? new Date(agent.agent.dateOfBirth).toISOString().split('T')[0] : '',
                agent.agent?.employmentStatus,
                agent.agent?.maritalStatus,
                agent.agent?.whatsAppNumber,
                agent.agent?.phone,
                agent.agent?.city,
                agent.agent?.pollingUnit,
                agent.agent?.employmentType,
                extractFromBlob(agent.agent?.address, 'Enrollment Code'),
                extractFromBlob(agent.agent?.address, 'Cluster'),
            ].map(escapeCsv);

            csvRows.push(row.join(','));
        }

        const csvContent = csvRows.join('\n');

        return new NextResponse(csvContent, {
            status: 200,
            headers: {
                'Content-Type': 'text/csv',
                'Cache-Control': 'private, no-store',
                'Content-Disposition': `attachment; filename="agents_report_${new Date().toISOString().split('T')[0]}.csv"`,
            },
        });

    } catch (error) {
        console.error('Error exporting agents:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
