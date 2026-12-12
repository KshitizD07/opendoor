'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import useAuth from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { ROLE_REDIRECTS, ROLES } from '@/lib/constants';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Logo from '@/components/ui/Logo';

/**
 * Login form - split-screen layout.
 * Left: deep brand panel with tagline.
 * Right: clean inline form (not wrapped in a card).
 */
export function LoginForm() {
  const router = useRouter();
  const { login } = useAuth();
  const { addToast } = useToast();

  const [form, setForm]       = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);

  const handleChange = ({ target: { name, value } }) =>
    setForm((prev) => ({ ...prev, [name]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!form.email.trim()) {
      addToast('Please enter your university email address.', 'warning');
      return;
    }
    if (!form.password) {
      addToast('Please enter your password.', 'warning');
      return;
    }

    setLoading(true);
    try {
      const data = await login({
        email: form.email.trim(),
        password: form.password,
      });

      // Super Admin requires a TOTP MFA step before full access
      if (data.user?.role === ROLES.SUPER_ADMIN && data.requiresMfa) {
        router.replace('/mfa-verify');
        return;
      }

      router.replace(ROLE_REDIRECTS[data.user?.role] ?? '/dashboard');
    } catch (err) {
      if (err.status === 401) {
        addToast(err.message || 'Invalid email or password.', 'error');
      } else if (err.status === 403) {
        addToast(err.message || 'Account has been suspended. Please contact administrator.', 'error');
      } else if (err.status === 400) {
        addToast(err.message || 'Validation error. Please verify your credentials format.', 'error');
      } else {
        addToast(err.message ?? 'Something went wrong. Please try again.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* ── Brand panel ─────────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-[42%] bg-[#1A1630] flex-col justify-between px-12 py-14 relative overflow-hidden shrink-0">
        {/* Subtle dot grid */}
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(139,111,212,0.12) 1px, transparent 1px)',
            backgroundSize:  '28px 28px',
          }}
        />

        {/* Logo */}
        <div className="relative">
          <Logo size="lg" theme="dark" />
        </div>

        {/* Tagline block */}
        <div className="relative space-y-4">
          {/* Decorative accent line */}
          <div className="w-12 h-1 bg-gradient-to-r from-brand-purple-light via-brand-green-light to-brand-green rounded-full" />

          <h2 className="text-[2.1rem] font-bold text-white leading-[1.2]">
            Your hostel,<br />in your hands.
          </h2>
          <p className="text-white/50 text-[15px] leading-relaxed max-w-[22ch]">
            Bookings, gate passes, dues - managed from one place.
          </p>
        </div>

        {/* Footer */}
        <p className="relative text-white/35 text-xs flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-green-light inline-block" />
          Encrypted · Secure · University-grade
        </p>
      </div>

      {/* ── Form panel ──────────────────────────────────────── */}
      <div className="flex-1 flex items-center justify-center bg-surface-bg px-6 py-12">
        <div className="w-full max-w-[22rem]">
          {/* Mobile-only logo */}
          <div className="lg:hidden mb-10">
            <Logo size="md" theme="light" />
          </div>

          <h1 className="text-[1.45rem] font-bold text-ink-primary leading-tight">
            Sign in
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted mb-8">
            Enter your credentials to continue.
          </p>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              label="University Email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="you@university.edu"
              autoComplete="email"
              required
            />
            <Input
              label="Password"
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />

            <div className="flex justify-end">
              <Link
                href="/forgot-password"
                className="text-xs text-brand-purple hover:text-brand-purple-light transition-colors"
              >
                Forgot password?
              </Link>
            </div>

            <Button type="submit" fullWidth loading={loading} size="md">
              Sign In
            </Button>
          </form>

          <p className="mt-7 text-center text-sm text-ink-muted">
            New student?{' '}
            <Link
              href="/register"
              className="text-brand-purple font-medium hover:text-brand-purple-light transition-colors"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
