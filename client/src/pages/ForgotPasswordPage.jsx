import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, KeyRound } from 'lucide-react';
import { api } from '@/lib/api';
import { API } from '@/lib/constants';
import { useToast } from '@/context/ToastContext';
import Logo from '@/components/ui/Logo';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import AlertBanner from '@/components/ui/AlertBanner';
import { ThresholdReveal, DoorSwingPanel } from '@/components/motion';

export default function ForgotPasswordPage() {
  const { addToast } = useToast();
  const [step, setStep] = useState('request'); // 'request' | 'reset' | 'done'
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorTone, setErrorTone] = useState('danger');

  const handleRequest = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setErrorTone('danger');
      setError('University email is required.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.post(API.AUTH.FORGOT_PASSWORD, { email: email.trim() }, { skipRefresh: true });
      addToast('If an account exists for that email, a reset token has been issued.', 'success');
      setStep('reset');
    } catch (err) {
      const offline = !err.status || err.status >= 500;
      const msg = offline
        ? 'Campus API is unreachable right now. Password recovery requires a live backend connection—please retry once online.'
        : err.message || 'Unable to issue reset token.';
      setErrorTone(offline ? 'warning' : 'danger');
      setError(msg);
      addToast(msg, offline ? 'warning' : 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    if (!token.trim() || newPassword.length < 8) {
      setErrorTone('danger');
      setError('Provide the reset token and a new password (min 8 characters).');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await api.post(
        API.AUTH.RESET_PASSWORD,
        { token: token.trim(), newPassword },
        { skipRefresh: true }
      );
      addToast('Password updated. You may now sign in.', 'success');
      setStep('done');
    } catch (err) {
      const offline = !err.status || err.status >= 500;
      setErrorTone(offline ? 'warning' : 'danger');
      setError(
        offline
          ? 'Campus API is unreachable right now. Reconnect before submitting your reset token.'
          : err.message || 'Unable to reset password.'
      );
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
              Credential Recovery
            </p>
            <h2 className="od-display-lg" style={{ color: 'var(--text-inverse)' }}>
              Zero-trust password rotation with session invalidation.
            </h2>
            <p style={{ marginTop: 'var(--space-4)', color: 'var(--text-inverse-muted)', fontSize: 'var(--text-body-md)' }}>
              Resetting your password revokes all active refresh tokens and increments your token version immediately.
            </p>
          </div>
        </ThresholdReveal>
        <div style={{ borderTop: '1px solid var(--border-dark-hairline)', paddingTop: 'var(--space-5)' }}>
          <Link to="/login" style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
            ← Back to Sign In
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
            <h1 className="od-heading-xl">Reset password</h1>
            <p style={{ marginTop: '4px', color: 'var(--text-secondary)' }}>
              {step === 'request'
                ? 'Request a time-limited reset token for your university account.'
                : step === 'reset'
                ? 'Enter the reset token and choose a strong new password.'
                : 'Your password has been rotated successfully.'}
            </p>
          </div>

          {error && (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <AlertBanner
                variant={errorTone}
                action={
                  errorTone === 'warning' && (
                    <Link to="/login" className="od-btn od-btn--secondary od-btn--xs">
                      Go to Sign In &amp; Demo Workspaces
                    </Link>
                  )
                }
              >
                {error}
              </AlertBanner>
            </div>
          )}

          {step === 'request' && (
            <form onSubmit={handleRequest} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <Input
                label="University Email"
                name="email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder="aarav.mehta@univ.edu"
                required
              />
              <Button type="submit" fullWidth loading={loading}>
                Send Reset Link
                <ArrowRight size={15} aria-hidden="true" />
              </Button>
            </form>
          )}

          {step === 'reset' && (
            <form onSubmit={handleReset} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <Input
                label="Reset Token"
                name="token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
                required
              />
              <Input
                label="New Password"
                name="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                required
              />
              <Button type="submit" fullWidth loading={loading}>
                <KeyRound size={15} aria-hidden="true" />
                Rotate Password
              </Button>
            </form>
          )}

          {step === 'done' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--state-success-fg)', fontWeight: 600 }}>
                <CheckCircle2 size={18} aria-hidden="true" />
                Password updated and old sessions invalidated.
              </div>
              <Link to="/login" className="od-btn od-btn--primary od-btn--md" style={{ justifyContent: 'center' }}>
                Proceed to Sign In
              </Link>
            </div>
          )}
        </DoorSwingPanel>
      </main>
    </div>
  );
}
