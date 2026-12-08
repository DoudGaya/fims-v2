import { withMutationAudit } from '@/lib/request-audit';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { hasPermission } from '@/lib/permissions';
import { PERMISSIONS } from '@/lib/permissionConstants';
import prisma from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { sendCustomEmail } from '@/lib/emailService';
import TermiiService from '@/lib/termiiService';

const termii = new TermiiService();

async function POSTHandler(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const canSend = await hasPermission(session.user.id, PERMISSIONS.COMMUNICATIONS_SEND);
    if (!canSend) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;
    const log = await prisma.communicationLog.findUnique({ where: { id } });
    if (!log) {
      return NextResponse.json({ error: 'Log entry not found' }, { status: 404 });
    }

    // Bulk sends cannot be retried — no stored per-recipient list
    if (log.recipientType.startsWith('bulk_') || !log.recipientId) {
      return NextResponse.json(
        { error: 'Bulk sends cannot be retried. Please compose a new message.' },
        { status: 400 },
      );
    }

    // Re-fetch recipient contact info
    let recipientEmail: string | null = null;
    let recipientPhone: string | null = null;
    let recipientName = log.recipientName ?? '';

    if (log.recipientType === 'farmer') {
      const farmer = await prisma.farmer.findUnique({
        where: { id: log.recipientId },
        select: { firstName: true, lastName: true, email: true, phone: true },
      });
      if (!farmer) {
        return NextResponse.json({ error: 'Recipient no longer exists' }, { status: 404 });
      }
      recipientEmail = farmer.email;
      recipientPhone = farmer.phone;
      recipientName = `${farmer.firstName} ${farmer.lastName}`;
    } else {
      const user = await prisma.user.findUnique({
        where: { id: log.recipientId },
        select: {
          firstName: true,
          lastName: true,
          email: true,
          phoneNumber: true,
          agent: { select: { phone: true } },
        },
      });
      if (!user) {
        return NextResponse.json({ error: 'Recipient no longer exists' }, { status: 404 });
      }
      recipientEmail = user.email;
      recipientPhone = user.agent?.phone || user.phoneNumber;
      recipientName =
        `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email;
    }

    // Re-send
    const errors: string[] = [];

    if (log.channel === 'email' || log.channel === 'both') {
      if (recipientEmail) {
        const result = await sendCustomEmail(
          recipientEmail,
          recipientName,
          log.subject ?? '',
          log.body,
        );
        if (!result.success) errors.push(`Email: ${result.error}`);
      } else {
        errors.push('Email: no email address on file');
      }
    }

    if (log.channel === 'sms' || log.channel === 'both') {
      if (recipientPhone) {
        const result = await termii.sendMessage(recipientPhone, log.body);
        if (!result.success) errors.push(`SMS: ${result.error}`);
      } else {
        errors.push('SMS: no phone number on file');
      }
    }

    const sentCount = errors.length === 0 ? 1 : 0;
    const failedCount = errors.length > 0 ? 1 : 0;
    const overallStatus = errors.length === 0 ? 'sent' : 'failed';

    // Update the existing log entry with the new status and failure details (if any)
    const updatedLog = await prisma.communicationLog.update({
      where: { id: log.id },
      data: {
        status: overallStatus,
        failureDetails:
          errors.length > 0
            ? [{ id: log.recipientId, name: recipientName, error: errors.join('; ') }]
            : Prisma.DbNull,
      },
    });

    return NextResponse.json({
      success: true,
      status: overallStatus,
      logId: updatedLog.id,
      sentCount,
      failedCount,
    });
  } catch (error) {
    console.error('Retry communication error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export const POST=withMutationAudit(POSTHandler,'/api/communications/[id]/retry');
