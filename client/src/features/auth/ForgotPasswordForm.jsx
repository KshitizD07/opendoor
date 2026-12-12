'use client';

import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { API } from '@/lib/constants';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Logo from '@/components/ui/Logo';

/**
 * Forgot password - email submission step.
 * Sends a reset link to the provided email.
 */
export function ForgotPasswordForm() {
  const { addToast } = useToast();
  const [email,   setEmail]   = useState('');
  const [sent,    setSent]    = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post(API.AUTH.FORGOT_PASSWORD, { email });
      setSent(true);
    } catch {
      addToast('Could not send reset link. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface-bg px-6">
      <div className="w-full max-w-[22rem]">
        <div className="mb-8">
          <Logo size="md" theme="light" />
        </div>

        {sent ? (
          <div>
            <h1 className="text-[1.45rem] font-bold text-ink-primary mb-2">Check your email</h1>
            <p className="text-sm text-ink-muted mb-6">
              If <strong>{email}</strong> is linked to an account, you'll receive a password reset link shortly.
            </p>
            <Link href="/login" className="text-sm text-brand-purple hover:text-brand-purple-light transition-colors">
              ← Back to sign in
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-[1.45rem] font-bold text-ink-primary leading-tight">Reset password</h1>
            <p className="mt-1.5 text-sm text-ink-muted mb-8">
              Enter your email and we'll send you a reset link.
            </p>
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                label="University Email"
                name="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                autoComplete="email"
                required
              />
              <Button type="submit" fullWidth loading={loading}>
                Send Reset Link
              </Button>
            </form>
            <p className="mt-6 text-center text-sm text-ink-muted">
              <Link href="/login" className="text-brand-purple hover:text-brand-purple-light transition-colors">
                ← Back to sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
