import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import useAuth from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { ROLE_REDIRECTS } from '@/lib/constants';
import Logo from '@/components/ui/Logo';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import AlertBanner from '@/components/ui/AlertBanner';
import { ThresholdReveal, DoorSwingPanel } from '@/components/motion';

export default function MfaVerifyPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { verifyMfa } = useAuth();
  const { addToast } = useToast();

  const mfaToken = location.state?.mfaToken ?? '';
  const email = location.state?.email ?? 'Super Admin';
  const sessionMissing = !mfaToken;

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = code.trim();
    if (!/^\d{6}$/.test(cleaned)) {
      setError('Enter the 6-digit authenticator TOTP code.');
      return;
    }
    if (!mfaToken) {
      setError('MFA session token missing. Please sign in again.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await verifyMfa({ mfaToken, code: cleaned });
      addToast('MFA verified. Welcome to the Super Admin Console.', 'success');
      navigate(ROLE_REDIRECTS[data.user?.role] ?? '/admin/dashboard', { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid authenticator code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="od-auth-shell">
      <aside className="od-auth-ink">
        <div>
          <Logo size="lg" theme="dark" href="/" />
        </div>
        <ThresholdReveal mode="mount" direction="left" duration={0.46}>
          <div style={{ maxWidth: '34ch' }}>
            <p className="od-label-caps" style={{ color: 'var(--brand-purple-hover)', marginBottom: 'var(--space-3)' }}>
              Super Admin Two-Factor Gate
            </p>
            <h2 className="od-display-lg" style={{ color: 'var(--text-inverse)' }}>
              TOTP verification required before token issuance.
            </h2>
            <p style={{ marginTop: 'var(--space-4)', color: 'var(--text-inverse-muted)', fontSize: 'var(--text-body-md)' }}>
              Super Admin access tokens are withheld until a valid 6-digit RFC 6238 authenticator code is verified.
            </p>
          </div>
        </ThresholdReveal>
        <div style={{ borderTop: '1px solid var(--border-dark-hairline)', paddingTop: 'var(--space-5)' }}>
          <Link to="/login" style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
            ← Return to Sign In
          </Link>
        </div>
      </aside>

      <main className="od-auth-form-col">
        <DoorSwingPanel hinge="right" className="od-auth-box">
          <div className="od-auth-mobile-bar">
            <Logo size="md" theme="light" href="/" />
            <Link to="/login" className="od-btn od-btn--ghost od-btn--xs">
              ← Sign In
            </Link>
          </div>

          <div style={{ marginBottom: 'var(--space-6)' }}>
            <span className="od-label-caps" style={{ color: 'var(--brand-purple-deep)' }}>
              {email}
            </span>
            <h1 className="od-heading-xl" style={{ marginTop: '4px' }}>
              Authenticator Verification
            </h1>
            <p style={{ marginTop: '4px', color: 'var(--text-secondary)' }}>
              Enter the 6-digit code from your authenticator app.
            </p>
          </div>

          {sessionMissing ? (
            <AlertBanner
              variant="warning"
              title="MFA session expired or missing"
              action={
                <Link to="/login" className="od-btn od-btn--primary od-btn--sm">
                  Return to Sign In
                </Link>
              }
            >
              Your temporary two-factor challenge token is unavailable after a page reload. Sign in again to issue a fresh TOTP prompt.
            </AlertBanner>
          ) : (
            <>
              {error && (
                <div style={{ marginBottom: 'var(--space-4)' }}>
                  <AlertBanner variant="danger">{error}</AlertBanner>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <Input
                  label="6-Digit TOTP Code"
                  name="code"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (error) setError('');
                  }}
                  placeholder="123456"
                  required
                />
                <Button type="submit" fullWidth loading={loading}>
                  <ShieldCheck size={15} aria-hidden="true" />
                  Verify &amp; Enter Console
                  <ArrowRight size={15} aria-hidden="true" />
                </Button>
              </form>
            </>
          )}
        </DoorSwingPanel>
      </main>
    </div>
  );
}
