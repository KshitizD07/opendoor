'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import useAuth from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { ROLE_REDIRECTS } from '@/lib/constants';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Logo from '@/components/ui/Logo';

/**
 * Super Admin TOTP MFA verification step.
 * Rendered after a successful password login when requiresMfa=true.
 */
export function MfaVerifyForm() {
  const router = useRouter();
  const { verifyMfa } = useAuth();
  const { addToast } = useToast();

  const [code, setCode]       = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (code.length !== 6) {
      addToast('Enter the 6-digit code from your authenticator app.', 'warning');
      return;
    }
    setLoading(true);
    try {
      const data = await verifyMfa(code);
      router.replace(ROLE_REDIRECTS[data.user.role] ?? '/admin/dashboard');
    } catch (err) {
      addToast(err.message ?? 'Invalid or expired code.', 'error');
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

        <h1 className="text-[1.45rem] font-bold text-ink-primary leading-tight">
          Two-factor verification
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted mb-8">
          Open your authenticator app and enter the 6-digit code to continue.
        </p>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Authenticator Code"
            name="code"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            autoComplete="one-time-code"
            required
          />
          <Button type="submit" fullWidth loading={loading}>
            Verify & Continue
          </Button>
        </form>
      </div>
    </div>
  );
}
