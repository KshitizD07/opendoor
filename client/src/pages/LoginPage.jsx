import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck, ScanLine, GraduationCap } from 'lucide-react';
import useAuth from '@/hooks/useAuth';
import { useToast } from '@/context/ToastContext';
import { ROLE_REDIRECTS, ROLES } from '@/lib/constants';
import Logo from '@/components/ui/Logo';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Divider from '@/components/ui/Divider';
import Badge from '@/components/ui/Badge';
import AlertBanner from '@/components/ui/AlertBanner';
import { ThresholdReveal, DoorSwingPanel } from '@/components/motion';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, enterDemoRole } = useAuth();
  const { addToast } = useToast();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [errorTone, setErrorTone] = useState('danger');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: '' }));
    setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!form.email.trim()) nextErrors.email = 'University email is required.';
    if (!form.password) nextErrors.password = 'Password is required.';
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setLoading(true);
    setFormError('');
    try {
      const data = await login({
        email: form.email.trim(),
        password: form.password,
      });
      if (data.user?.role === ROLES.SUPER_ADMIN && data.requiresMfa) {
        addToast('TOTP two-factor verification required.', 'info');
        navigate('/mfa-verify', {
          replace: true,
          state: { mfaToken: data.mfaToken, email: data.user.email },
        });
        return;
      }
      navigate(ROLE_REDIRECTS[data.user?.role] ?? '/student/dashboard', { replace: true });
    } catch (err) {
      const offline = !err.status || err.status >= 500;
      const msg = offline
        ? 'Backend API is offline right now. Use a Demo Workspace button below to inspect any portal.'
        : err.message || 'Invalid credentials.';
      setErrorTone(offline ? 'warning' : 'danger');
      setFormError(msg);
      addToast(msg, offline ? 'warning' : 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLaunch = (role) => {
    const demoUser = enterDemoRole(role);
    addToast(`Entered ${demoUser.fullName} (${role}) demo workspace.`, 'success');
    navigate(ROLE_REDIRECTS[role] ?? '/student/dashboard');
  };

  return (
    <div className="od-auth-shell">
      {/* Left Architectural Ink Panel */}
      <aside className="od-auth-ink">
        <div>
          <Logo size="lg" theme="dark" href="/" />
        </div>

        <ThresholdReveal mode="mount" direction="left" duration={0.46}>
          <div style={{ maxWidth: '34ch' }}>
            <p className="od-label-caps" style={{ color: 'var(--brand-purple-hover)', marginBottom: 'var(--space-3)' }}>
              Unified Residential Authentication
            </p>
            <h2 className="od-display-lg" style={{ color: 'var(--text-inverse)' }}>
              One ledger for beds, curfews, and campus gates.
            </h2>
            <p style={{ marginTop: 'var(--space-4)', color: 'var(--text-inverse-muted)', fontSize: 'var(--text-body-md)' }}>
              Sign in with your university email to access role-scoped bed reservations, GatePass
              approvals, or security gate verification.
            </p>
          </div>
        </ThresholdReveal>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid var(--border-dark-hairline)', paddingTop: 'var(--space-5)' }}>
          <p className="od-mono" style={{ fontSize: 'var(--text-body-sm)', color: 'var(--brand-primary-on-dark)' }}>
            ● Argon2id · 15m Access Token · Rotating httpOnly Refresh
          </p>
          <Link to="/" style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
            ← Return to Campus Overview
          </Link>
        </div>
      </aside>

      {/* Right Form Column */}
      <main className="od-auth-form-col">
        <DoorSwingPanel hinge="right" className="od-auth-box">
          <div className="od-auth-mobile-bar">
            <Logo size="md" theme="light" href="/" />
            <Link to="/" className="od-btn od-btn--ghost od-btn--xs">
              ← Overview
            </Link>
          </div>

          <div style={{ marginBottom: 'var(--space-6)' }}>
            <h1 className="od-heading-xl">Sign in to Opendoor</h1>
            <p style={{ marginTop: '4px', color: 'var(--text-secondary)' }}>
              Enter your university credentials or open an offline demo portal.
            </p>
          </div>

          {formError && (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <AlertBanner variant={errorTone}>
                {formError}
              </AlertBanner>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Input
              label="University Email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="aarav.mehta@univ.edu"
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
              placeholder="Minimum 8 characters"
              autoComplete="current-password"
              error={errors.password}
              required
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Link to="/forgot-password" className="od-btn od-btn--link" style={{ fontSize: 'var(--text-body-sm)' }}>
                Forgot password?
              </Link>
            </div>

            <Button type="submit" fullWidth loading={loading} size="md">
              Sign In
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </form>

          <div style={{ marginBlock: 'var(--space-6)' }}>
            <Divider label="Quick Offline / Demo Workspace" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 'var(--space-2)' }}>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDemoLaunch('student')}
            >
              <GraduationCap size={14} aria-hidden="true" />
              Student
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDemoLaunch('warden')}
            >
              <ShieldCheck size={14} aria-hidden="true" />
              Warden
            </Button>
            <Button
              variant="ink"
              size="sm"
              onClick={() => handleDemoLaunch('guard')}
            >
              <ScanLine size={14} aria-hidden="true" />
              Guard
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDemoLaunch('super_admin')}
            >
              <ShieldCheck size={14} aria-hidden="true" />
              Super Admin
            </Button>
          </div>

          <div
            style={{
              marginTop: 'var(--space-6)',
              paddingTop: 'var(--space-4)',
              borderTop: '1px solid var(--border-hairline)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 'var(--space-2)',
              fontSize: 'var(--text-body-sm)',
              color: 'var(--text-secondary)',
            }}
          >
            <span>New resident student?</span>
            <Link to="/register" className="od-btn od-btn--link">
              Create student account →
            </Link>
          </div>
        </DoorSwingPanel>
      </main>
    </div>
  );
}
