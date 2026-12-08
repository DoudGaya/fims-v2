import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import prisma from '@/lib/prisma';
import { CertificateGenerator } from '@/lib/certificate-generator';
import { documentBaseUrl } from '@/lib/registry-display';

async function POSTHandler(req: NextRequest) {
  console.log('API: Certificate generation request started');
  try {
    const session = await getServerSession(authOptions);

    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Optional: Check permissions
    // const hasPerms = await checkPermission(session.user.id, 'FARMERS_READ');
    // if (!hasPerms) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json();
    const { farmerId } = body;

    if (!farmerId) {
      return NextResponse.json({ error: 'Farmer ID is required' }, { status: 400 });
    }

    // Fetch farmer, farms, and cluster
    const farmer = await prisma.farmer.findUnique({
      where: { id: farmerId },
      include: {
        farms: true,
        cluster: true
      }
    });

    if (!farmer) {
      return NextResponse.json({ error: 'Farmer not found' }, { status: 404 });
    }

    // Generate Certificate
    const issuedDate = new Date();
    const certificateId = `CCSA-${issuedDate.getFullYear()}-${farmerId.slice(-6).toUpperCase()}`;
    const generator = new CertificateGenerator();
    const pdfArrayBuffer = await generator.generateFarmerCertificate(farmer, farmer.cluster, {
      certificateId, issuedDate, baseUrl: documentBaseUrl(req),
    });

    // Save certificate record

    await prisma.certificate.upsert({
      where: { certificateId },
      update: {
        issuedDate,
        status: 'active',
        qrCode: certificateId
      },
      create: {
        certificateId,
        farmerId,
        issuedDate,
        status: 'active',
        qrCode: certificateId
      }
    });

    // Return PDF
    const headers = new Headers();
    headers.set('Content-Type', 'application/pdf');
    headers.set('Content-Disposition', `attachment; filename="CCSA-Certificate-${farmer.firstName}-${farmer.lastName}.pdf"`);

    return new NextResponse(pdfArrayBuffer, {
      status: 200,
      headers
    });

  } catch (error) {
    console.error('Certificate generation error:', error);
    return NextResponse.json(
      { error: 'Internal Server Error', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}

export const POST=withMutationAudit(POSTHandler,'/api/certificates/generate');
