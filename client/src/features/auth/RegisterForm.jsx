'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { API } from '@/lib/constants';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Logo from '@/components/ui/Logo';

const GENDER_OPTIONS = [
  { value: '',       label: 'Prefer not to say' },
  { value: 'male',   label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other',  label: 'Other' },
];

/**
 * Student self-registration form.
 * Same split-screen aesthetic as LoginForm.
 * On success, redirects to /login with a confirmation notice.
 */
export function RegisterForm() {
  const router = useRouter();
  const { addToast } = useToast();

  const [form, setForm] = useState({
    universityId: '',
    rollNumber:   '',
    fullName:     '',
    email:        '',
    password:     '',
    phone:        '',
    gender:       '',
  });
  const [errors,  setErrors]  = useState({});
  const [loading, setLoading] = useState(false);

  const handleChange = ({ target: { name, value } }) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: null }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post(API.AUTH.REGISTER, {
        ...form,
        phone:  form.phone  || undefined,
        gender: form.gender || undefined,
      });
      addToast('Account created! Please wait for verification.', 'success', 6000);
      router.replace('/login');
    } catch (err) {
      if (err.status === 409) {
        addToast(err.message, 'error');
      } else if (err.status === 400 && err.data?.errors) {
        // Map Zod field errors into the form
        const fieldErrors = {};
        for (const e of err.data.errors) {
          if (e.field) fieldErrors[e.field] = e.message;
        }
        setErrors(fieldErrors);
      } else {
        addToast(err.message ?? 'Registration failed. Try again.', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* ── Brand panel ─────────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-[42%] bg-[#1A1630] flex-col justify-between px-12 py-14 relative overflow-hidden shrink-0">
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(139,111,212,0.12) 1px, transparent 1px)',
            backgroundSize:  '28px 28px',
          }}
        />
        <div className="relative">
          <Logo size="lg" theme="dark" />
        </div>
        <div className="relative space-y-4">
          <div className="w-12 h-1 bg-gradient-to-r from-brand-purple-light via-brand-green-light to-brand-green rounded-full" />
          <h2 className="text-[2.1rem] font-bold text-white leading-[1.2]">
            Join your<br />hostel community.
          </h2>
          <p className="text-white/50 text-[15px] leading-relaxed max-w-[22ch]">
            Create your account - a warden will verify you shortly.
          </p>
        </div>
        <p className="relative text-white/35 text-xs flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-green-light inline-block" />
          Encrypted · Secure · University-grade
        </p>
      </div>

      {/* ── Form panel ──────────────────────────────────────── */}
      <div className="flex-1 flex items-start justify-center bg-surface-bg px-6 py-12 overflow-y-auto">
        <div className="w-full max-w-[26rem]">
          <div className="lg:hidden mb-10">
            <Logo size="md" theme="light" />
          </div>

          <h1 className="text-[1.45rem] font-bold text-ink-primary leading-tight">
            Create an account
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted mb-8">
            Student self-registration. Your account starts as pending until a warden verifies you.
          </p>

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* University ID + Roll Number - side by side */}
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="University ID"
                name="universityId"
                value={form.universityId}
                onChange={handleChange}
                placeholder="UUID of your university"
                error={errors.universityId}
                required
              />
              <Input
                label="Roll Number"
                name="rollNumber"
                value={form.rollNumber}
                onChange={handleChange}
                placeholder="2026CS101"
                error={errors.rollNumber}
                required
              />
            </div>

            <Input
              label="Full Name"
              name="fullName"
              value={form.fullName}
              onChange={handleChange}
              placeholder="Alex Doe"
              error={errors.fullName}
              required
            />
            <Input
              label="University Email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="you@university.edu"
              autoComplete="email"
              error={errors.email}
              required
            />
            <Input
              label="Password"
              name="password"
              type="password"
              value={form.password}
              onChange={handleChange}
              placeholder="Min 8 characters"
              autoComplete="new-password"
              error={errors.password}
              hint="At least 8 characters."
              required
            />

            {/* Phone + Gender - side by side */}
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Phone (optional)"
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                placeholder="+91 98765 43210"
                error={errors.phone}
              />
              <div className="flex flex-col gap-1">
                <label htmlFor="gender" className="text-xs font-medium text-ink-secondary">
                  Gender
                </label>
                <select
                  id="gender"
                  name="gender"
                  value={form.gender}
                  onChange={handleChange}
                  className="w-full bg-surface-panel border border-surface-border rounded-lg px-3 py-2.5 text-sm text-ink-primary focus:outline-none focus:ring-2 focus:ring-brand-purple/50 focus:border-transparent hover:border-ink-muted transition-colors"
                >
                  {GENDER_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            </div>

            <Button type="submit" fullWidth loading={loading} size="md">
              Create Account
            </Button>
          </form>

          <p className="mt-7 text-center text-sm text-ink-muted">
            Already have an account?{' '}
            <Link
              href="/login"
              className="text-brand-purple font-medium hover:text-brand-purple-light transition-colors"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
