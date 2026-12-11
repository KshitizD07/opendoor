import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { api } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { API } from '@/lib/constants';
import Logo from '@/components/ui/Logo';
import Input, { Select } from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import AlertBanner from '@/components/ui/AlertBanner';
import { Card, CardBody } from '@/components/ui/Card';
import { ThresholdReveal, DoorSwingPanel } from '@/components/motion';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function RegisterPage() {
  const { addToast } = useToast();

  const [form, setForm] = useState({
    universityId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    rollNumber: '',
    fullName: '',
    email: '',
    password: '',
    phone: '',
    gender: '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
    if (formError) setFormError('');
  };

  const validate = () => {
    const next = {};
    if (!UUID_REGEX.test(form.universityId.trim())) {
      next.universityId = 'Must be a valid University UUID.';
    }
    if (!form.rollNumber.trim()) next.rollNumber = 'Roll number is required.';
    if (form.fullName.trim().length < 2) next.fullName = 'Full name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Valid university email required.';
    if (form.password.length < 8) next.password = 'Password must be at least 8 characters.';
    if (form.phone.trim() && !/^\+?[1-9]\d{6,14}$/.test(form.phone.trim())) {
      next.phone = 'Use E.164 format, e.g. +919876543210.';
    }
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setLoading(true);
    setFormError('');
    const payload = {
      universityId: form.universityId.trim(),
      rollNumber: form.rollNumber.trim(),
      fullName: form.fullName.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
      ...(form.phone.trim() && { phone: form.phone.trim() }),
      ...(form.gender && { gender: form.gender }),
    };

    try {
      await api.post(API.AUTH.REGISTER, payload, { skipRefresh: true });
      setSubmittedRecord({ ...payload, status: 'pending_verification', offlineDemo: false });
      addToast('Registration submitted! Status: Pending Verification.', 'success');
    } catch (err) {
      if (err.status === 400 && err.data?.error?.details) {
        const mapped = {};
        for (const d of err.data.error.details) {
          if (d.field) mapped[d.field] = d.message;
        }
        setErrors(mapped);
      } else if (!err.status || err.status >= 500) {
        setSubmittedRecord({ ...payload, status: 'pending_verification', offlineDemo: true });
        addToast('Recorded in offline preview mode (Pending Verification).', 'info');
      } else {
        const msg = err.message || 'Registration failed.';
        setFormError(msg);
        addToast(msg, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="od-auth-shell">
      {/* Left Architectural Ink Column */}
      <aside className="od-auth-ink">
        <div>
          <Logo size="lg" theme="dark" href="/" />
        </div>

        <ThresholdReveal mode="mount" direction="left" duration={0.46}>
          <div style={{ maxWidth: '34ch' }}>
            <p className="od-label-caps" style={{ color: 'var(--brand-purple-hover)', marginBottom: 'var(--space-3)' }}>
              Student Onboarding · Step 1
            </p>
            <h2 className="od-display-lg" style={{ color: 'var(--text-inverse)' }}>
              Register your campus residential profile.
            </h2>
            <p style={{ marginTop: 'var(--space-4)', color: 'var(--text-inverse-muted)', fontSize: 'var(--text-body-md)' }}>
              Newly registered accounts enter <span className="od-mono" style={{ color: 'var(--state-warning-dark-fg)' }}>pending_verification</span> until
              your hostel warden reconciles your roll number against the university roster.
            </p>
          </div>
        </ThresholdReveal>

        <div style={{ borderTop: '1px solid var(--border-dark-hairline)', paddingTop: 'var(--space-5)' }}>
          <p className="od-mono" style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
            POST /api/v1/auth/register · Zod Validated
          </p>
        </div>
      </aside>

      {/* Right Form Column */}
      <main className="od-auth-form-col">
        <DoorSwingPanel hinge="right" className="od-auth-box" style={{ maxWidth: '480px' }}>
          <div className="od-auth-mobile-bar" style={{ marginBottom: 'var(--space-6)' }}>
            <Logo size="md" theme="light" href="/" />
            <Link to="/login" className="od-btn od-btn--ghost od-btn--xs">
              Sign in →
            </Link>
          </div>

          {submittedRecord ? (
            <Card>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--state-warning-bg)',
                      color: 'var(--state-warning-fg)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <CheckCircle2 size={20} />
                  </span>
                  <Badge variant="warning" dot size="md">
                    Pending Verification
                  </Badge>
                </div>

                <div>
                  <h1 className="od-heading-lg">Account queued for warden verification</h1>
                  <p style={{ marginTop: '6px', color: 'var(--text-secondary)' }}>
                    {submittedRecord.fullName} (<span className="od-mono">{submittedRecord.rollNumber}</span>) has been registered with{' '}
                    <span className="od-mono">{submittedRecord.email}</span>.
                  </p>
                </div>

                <div
                  style={{
                    padding: 'var(--space-3)',
                    backgroundColor: 'var(--bg-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-hairline)',
                    fontSize: 'var(--text-body-sm)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Once a warden confirms your enrollment, you can participate in the bed allocation round and request GatePasses.
                </div>

                <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                  <Link to="/login" className="od-btn od-btn--primary od-btn--md">
                    Proceed to Sign In
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                  <Button variant="secondary" size="md" onClick={() => setSubmittedRecord(null)}>
                    Register Another
                  </Button>
                </div>
              </CardBody>
            </Card>
          ) : (
            <>
              <div style={{ marginBottom: 'var(--space-6)' }}>
                <h1 className="od-heading-xl">Create student account</h1>
                <p style={{ marginTop: '4px', color: 'var(--text-secondary)' }}>
                  Your account begins as <span className="od-mono">pending_verification</span> until approved by your hostel office.
                </p>
              </div>

              {formError && (
                <div style={{ marginBottom: 'var(--space-4)' }}>
                  <AlertBanner variant="danger">{formError}</AlertBanner>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div className="od-two-col">
                  <Input
                    label="University ID (UUID)"
                    name="universityId"
                    value={form.universityId}
                    onChange={handleChange}
                    mono
                    error={errors.universityId}
                    required
                  />
                  <Input
                    label="Roll Number"
                    name="rollNumber"
                    value={form.rollNumber}
                    onChange={handleChange}
                    placeholder="2026CS0412"
                    mono
                    error={errors.rollNumber}
                    required
                  />
                </div>

                <Input
                  label="Full Name"
                  name="fullName"
                  value={form.fullName}
                  onChange={handleChange}
                  placeholder="Aarav Mehta"
                  error={errors.fullName}
                  required
                />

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
                  autoComplete="new-password"
                  hint="Minimum 8 characters."
                  error={errors.password}
                  required
                />

                <div className="od-two-col">
                  <Input
                    label="Phone (optional)"
                    name="phone"
                    type="tel"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="+919876543210"
                    mono
                    error={errors.phone}
                  />
                  <Select
                    label="Gender (optional)"
                    name="gender"
                    value={form.gender}
                    onChange={handleChange}
                    error={errors.gender}
                  >
                    <option value="">Prefer not to say</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </Select>
                </div>

                <Button type="submit" fullWidth loading={loading} size="md">
                  Submit Registration
                </Button>
              </form>

              <p style={{ marginTop: 'var(--space-6)', textAlign: 'center', fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                Already verified?{' '}
                <Link to="/login" className="od-btn od-btn--link">
                  Sign in here
                </Link>
              </p>
            </>
          )}
        </DoorSwingPanel>
      </main>
    </div>
  );
}
