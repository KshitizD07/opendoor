import { useEffect, useState } from 'react';
import { Bell, Lock, Pencil, Home } from 'lucide-react';
import RoleShell from '@/components/layout/RoleShell';
import PageHeader from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/Card';
import Input, { Select } from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import StatusBadge from '@/components/shared/StatusBadge';
import { useToast } from '@/context/ToastContext';
import useAuth from '@/hooks/useAuth';
import useProfile from '@/hooks/useProfile';
import { api } from '@/lib/api';
import { API } from '@/lib/constants';
import { DEMO_PROFILE } from '@/lib/demoData';

const DEFAULT_PREFS = {
  channel: 'both',
  emailNotifications: true,
  pushNotifications: true,
  gatepassUpdates: true,
  dueAlerts: true,
  emergencyAlerts: true,
  announcements: true,
};

const PREF_TOGGLES = [
  { key: 'emailNotifications', label: 'Email Notifications', desc: 'Receive receipts and pass verdicts via university email.' },
  { key: 'pushNotifications', label: 'Push / Live Alerts', desc: 'Real-time Socket.io & browser alerts for lock timers and scans.' },
  { key: 'gatepassUpdates', label: 'GatePass Status Updates', desc: 'Notify on warden approval, rejection, or extension decisions.' },
  { key: 'dueAlerts', label: 'Dues & Fee Reminders', desc: 'Remind before invoice due dates or newly levied fines.' },
  { key: 'emergencyAlerts', label: 'Emergency & Curfew Alerts', desc: 'Critical campus safety and overdue curfew notifications.' },
  { key: 'announcements', label: 'Hostel Announcements', desc: 'Maintenance schedules and booking round notices.' },
];

export default function ProfileSettingsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const { profile: apiProfile, saving, fetchProfile, updateProfile } = useProfile();

  const [offlineMode, setOfflineMode] = useState(false);
  const [profile, setProfile] = useState(DEMO_PROFILE);
  const [form, setForm] = useState({
    fullName: DEMO_PROFILE.fullName,
    phone: DEMO_PROFILE.phone,
    gender: DEMO_PROFILE.gender,
  });
  const [isDirty, setIsDirty] = useState(false);

  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [prefsDirty, setPrefsDirty] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const isLive = Boolean(user && !user.isDemo);

  useEffect(() => {
    if (isLive || localStorage.getItem('od_session_hint') === '1') {
      fetchProfile().catch(() => setOfflineMode(true));
      api
        .get(API.NOTIFICATIONS.PREFERENCES, { skipRefresh: true })
        .then((res) => {
          const loaded = res?.data?.preferences;
          if (loaded) {
            setPrefs((prev) => ({ ...prev, ...loaded }));
            setPrefsDirty(false);
          }
        })
        .catch(() => {});
    } else {
      setOfflineMode(true);
    }
  }, [fetchProfile, isLive]);

  useEffect(() => {
    if (apiProfile) {
      setOfflineMode(false);
      setProfile(apiProfile);
      setForm({
        fullName: apiProfile.fullName ?? '',
        phone: apiProfile.phone ?? '',
        gender: apiProfile.gender ?? '',
      });
      setIsDirty(false);
    }
  }, [apiProfile]);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    setIsDirty(true);
  };

  const handleReset = () => {
    setForm({
      fullName: profile.fullName ?? '',
      phone: profile.phone ?? '',
      gender: profile.gender ?? '',
    });
    setIsDirty(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {};
    if (form.fullName.trim()) payload.fullName = form.fullName.trim();
    if (form.phone.trim()) payload.phone = form.phone.trim();
    if (form.gender) payload.gender = form.gender;

    if (offlineMode) {
      setProfile((prev) => ({ ...prev, ...payload, updatedAt: new Date().toISOString() }));
      setIsDirty(false);
      addToast('Profile updated in local session preview.', 'success');
      return;
    }

    try {
      await updateProfile(payload);
      setIsDirty(false);
      addToast('Profile updated successfully.', 'success');
    } catch (err) {
      addToast(err.message || 'Could not update profile.', 'error');
    }
  };

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    if (offlineMode || !isLive) {
      setPrefsDirty(false);
      addToast('Notification preferences updated in preview mode.', 'success');
      return;
    }
    setSavingPrefs(true);
    try {
      const payload = {
        channel: prefs.channel,
        emailNotifications: Boolean(prefs.emailNotifications),
        pushNotifications: Boolean(prefs.pushNotifications),
        gatepassUpdates: Boolean(prefs.gatepassUpdates),
        dueAlerts: Boolean(prefs.dueAlerts),
        emergencyAlerts: Boolean(prefs.emergencyAlerts),
        announcements: Boolean(prefs.announcements),
      };
      const res = await api.put(API.NOTIFICATIONS.PREFERENCES, payload);
      if (res?.data?.preferences) {
        setPrefs((prev) => ({ ...prev, ...res.data.preferences }));
      }
      setPrefsDirty(false);
      addToast('Notification preferences saved.', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to save notification preferences.', 'error');
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <RoleShell allowedRole={profile.role ?? 'student'}>
      <PageHeader
        kicker="Account & Identity Ledger"
        title="Profile Settings"
        subtitle="Manage editable personal contact information and notification delivery channels."
        action={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Badge variant="primary" size="md">
              {profile.role?.replace('_', ' ') ?? 'student'}
            </Badge>
            <StatusBadge status={profile.status} domain="user" size="md" />
          </div>
        }
      />

      <div className="od-workspace-pad" style={{ maxWidth: '920px' }}>
        {/* Immutable Identity Card */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Lock size={16} color="var(--text-secondary)" aria-hidden="true" />
                University Identity (Read-Only)
              </CardTitle>
              <CardDescription>
                Controlled by university registrar &amp; warden ingestion.
              </CardDescription>
            </div>
          </CardHeader>
          <CardBody>
            <div className="od-two-col">
              <Input label="User ID" name="userId" value={profile.id} mono readOnly />
              <Input label="Roll Number" name="rollNumber" value={profile.rollNumber} mono readOnly />
              <Input label="Email Address" name="email" value={profile.email} readOnly />
              <Input label="University ID" name="universityId" value={profile.universityId} mono readOnly />
            </div>
          </CardBody>
        </Card>

        {/* Editable Personal Details */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Pencil size={16} color="var(--brand-primary)" aria-hidden="true" />
                Personal Contact Details
              </CardTitle>
              <CardDescription>
                Updates map directly to PUT /api/v1/users/profile.
              </CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleSubmit} noValidate>
            <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div className="od-two-col">
                <Input
                  label="Full Name"
                  name="fullName"
                  value={form.fullName}
                  onChange={handleChange('fullName')}
                  hint="1 - 100 characters"
                />
                <Input
                  label="Phone Number"
                  name="phone"
                  type="tel"
                  mono
                  value={form.phone}
                  onChange={handleChange('phone')}
                  hint="E.164 format, e.g. +919876543210"
                />
              </div>

              <div style={{ maxWidth: '320px' }}>
                <Select
                  label="Gender"
                  name="gender"
                  value={form.gender}
                  onChange={handleChange('gender')}
                  disabled={saving}
                >
                  <option value="">Not specified</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </Select>
              </div>
            </CardBody>

            <CardFooter style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
              <Button variant="secondary" size="sm" onClick={handleReset} disabled={!isDirty || saving}>
                Discard Changes
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={saving} disabled={!isDirty || saving}>
                Save Changes
              </Button>
            </CardFooter>
          </form>
        </Card>

        {/* Notification Preferences */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Bell size={16} color="var(--brand-primary)" aria-hidden="true" />
                Notification Preferences
              </CardTitle>
              <CardDescription>
                Configure delivery channel and domain alert subscriptions via /api/v1/notifications/preferences.
              </CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleSavePrefs}>
            <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <div style={{ maxWidth: '320px' }}>
                <Select
                  label="Delivery Channel"
                  name="channel"
                  value={prefs.channel ?? 'both'}
                  onChange={(e) => {
                    setPrefs((p) => ({ ...p, channel: e.target.value }));
                    setPrefsDirty(true);
                  }}
                >
                  <option value="both">Both (Push + Email)</option>
                  <option value="push">Push / In-App Only</option>
                  <option value="email">Email Only</option>
                </Select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'var(--space-3)' }}>
                {PREF_TOGGLES.map((item) => (
                  <label
                    key={item.key}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      gap: 'var(--space-3)',
                      padding: 'var(--space-3)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-subtle)',
                      cursor: 'pointer',
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600, fontSize: 'var(--text-body-sm)', display: 'block' }}>
                        {item.label}
                      </span>
                      <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {item.desc}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[item.key])}
                      onChange={(e) => {
                        setPrefs((p) => ({ ...p, [item.key]: e.target.checked }));
                        setPrefsDirty(true);
                      }}
                      style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: 'var(--brand-primary)' }}
                    />
                  </label>
                ))}
              </div>
            </CardBody>

            <CardFooter style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={savingPrefs}
                disabled={!prefsDirty || savingPrefs}
              >
                Save Preferences
              </Button>
            </CardFooter>
          </form>
        </Card>

        {/* Hostel Assignment Context */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Home size={16} color="var(--brand-primary)" aria-hidden="true" />
                Hostel Assignment
              </CardTitle>
              <CardDescription>Confirmed during warden check-in.</CardDescription>
            </div>
          </CardHeader>
          <CardBody>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--space-4)' }}>
              <div>
                <span className="od-label-caps">Hostel Wing</span>
                <p style={{ fontWeight: 600, marginTop: '4px' }}>{profile.hostelId ?? 'Not assigned'}</p>
              </div>
              <div>
                <span className="od-label-caps">Room Code</span>
                <p className="od-mono" style={{ fontWeight: 600, marginTop: '4px' }}>{profile.roomId ?? 'Not assigned'}</p>
              </div>
              <div>
                <span className="od-label-caps">Bed Slot</span>
                <p className="od-mono" style={{ fontWeight: 600, marginTop: '4px' }}>{profile.bedId ?? 'Not assigned'}</p>
              </div>
            </div>
          </CardBody>
        </Card>

        <div className="od-mono" style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-6)', fontSize: '12px', color: 'var(--text-secondary)' }}>
          <span>Created: {profile.createdAt ? new Date(profile.createdAt).toLocaleString() : '—'}</span>
          <span>Updated: {profile.updatedAt ? new Date(profile.updatedAt).toLocaleString() : '—'}</span>
        </div>
      </div>
    </RoleShell>
  );
}
