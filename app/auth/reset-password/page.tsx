'use client';

import { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!token) {
      setError('Missing reset token. Please use the link from your email.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });

      const data = await response.json();
      if (response.ok) {
        setSuccess(true);
        setTimeout(() => router.push('/auth/signin'), 2500);
      } else {
        setError(data.error || 'Could not reset password. Please request a new link.');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 items-center justify-center bg-gray-50">
      <div
        style={{
          backgroundImage: `url(/home-bannner.jpg)`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
        className="hidden bg-black/50 bg-blend-overlay h-screen lg:block"
      />
      <div className="max-w-xl mx-auto w-full space-y-8 p-4">
        <div className="text-center flex flex-col items-center justify-center space-y-2">
          <div className="relative h-24 w-full mb-4">
            <Image
              src="/ccsa-logo.png"
              alt="CCSA Logo"
              fill
              className="object-contain"
              sizes="(max-width: 768px) 100vw, 50vw"
              priority
            />
          </div>
          <span className="text-blue-950 font-semibold text-3xl">
            Farmers Information Management System
          </span>
          <h2 className="text-center text-2xl">Centre for Climate Smart Agriculture</h2>
          <small className="text-lg">Cosmopolitan University Abuja</small>
        </div>

        <div className="bg-white py-8 px-6 max-w-sm mx-auto shadow sm:rounded-lg">
          {success ? (
            <div className="text-center space-y-4">
              <h3 className="text-lg font-semibold text-green-700">Password Updated</h3>
              <p className="text-sm text-gray-600">
                Your password has been reset successfully. Redirecting you to sign in…
              </p>
              <Link
                href="/auth/signin"
                className="inline-block w-full text-center py-2 px-4 rounded-md bg-blue-950 text-white text-sm font-medium hover:bg-blue-900"
              >
                Go to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Set New Password</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Enter a new password of at least 8 characters.
                </p>
              </div>

              {error && (
                <div className="rounded-md bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                  New Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-blue-900 focus:outline-none"
                  placeholder="At least 8 characters"
                />
              </div>

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700">
                  Confirm New Password
                </label>
                <input
                  id="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm focus:border-blue-900 focus:outline-none"
                  placeholder="Re-enter new password"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-md bg-blue-950 text-white text-sm font-medium hover:bg-blue-900 disabled:opacity-50"
              >
                {loading ? 'Updating Password…' : 'Reset Password'}
              </button>

              <div className="text-center">
                <Link href="/auth/signin" className="text-sm text-blue-900 hover:underline">
                  Back to Sign In
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">
          Loading…
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
