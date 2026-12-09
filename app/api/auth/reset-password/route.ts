import { withMutationAudit } from '@/lib/request-audit';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/prisma';
import { auth as adminAuth } from '@/lib/firebase-admin';

const resetPasswordSchema = z.object({
  token: z.string().min(10, 'Reset token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
});

async function POSTHandler(req: Request) {
  try {
    const body = await req.json();
    const parsed = resetPasswordSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid input' },
        { status: 400 }
      );
    }

    const { token, password } = parsed.data;

    const user = await prisma.user.findFirst({
      where: {
        passwordResetToken: token,
        passwordResetExpiry: { gt: new Date() },
      },
      select: {
        id: true,
        email: true,
        isActive: true,
        firebaseUid: true,
      },
    });

    if (!user || user.isActive === false) {
      return NextResponse.json(
        { error: 'This password reset link is invalid or has expired. Please request a new one.' },
        { status: 400 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        passwordResetToken: null,
        passwordResetExpiry: null,
        passwordChangeRequired: false,
      },
    });

    // Keep Firebase Auth password in sync for mobile agents if linked
    if (user.firebaseUid && typeof adminAuth?.updateUser === 'function') {
      try {
        await adminAuth.updateUser(user.firebaseUid, { password });
      } catch (fbErr) {
        console.warn('Could not sync reset password to Firebase Auth:', fbErr);
      }
    }

    return NextResponse.json({
      message: 'Your password has been reset successfully. You can now sign in.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export const POST = withMutationAudit(POSTHandler, '/api/auth/reset-password');
