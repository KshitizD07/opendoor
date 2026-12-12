import { useCallback, useEffect, useState } from 'react';
import { Clock, Copy, Plus, Send, CalendarClock, XCircle, Info } from 'lucide-react';
import RoleShell from '@/components/layout/RoleShell';
import PageHeader from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Badge from '@/components/ui/Badge';
import AlertBanner from '@/components/ui/AlertBanner';
import Spinner from '@/components/ui/Spinner';
import StatusBadge from '@/components/shared/StatusBadge';
import QRDisplay from '@/components/shared/QRDisplay';
import CountdownTimer from '@/components/shared/CountdownTimer';
import Table from '@/components/ui/Table/Table';
import TableRow from '@/components/ui/Table/TableRow';
import TableCell from '@/components/ui/Table/TableCell';
import useAuth from '@/hooks/useAuth';
import useSocket from '@/hooks/useSocket';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { API, SOCKET_EVENTS } from '@/lib/constants';
import { INITIAL_GATEPASSES } from '@/lib/demoData';

function toLocalDateTimeInput(offsetMinutes = 0) {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function StudentGatepassPage() {
  const { user, loading: authLoading } = useAuth();
  const { addToast } = useToast();
  const isLive = Boolean(user && !user.isDemo);
  const awaitingLiveRestore =
    authLoading && typeof window !== 'undefined' && localStorage.getItem('od_session_hint') === '1';

  const [passes, setPasses] = useState(() => (isLive || awaitingLiveRestore ? [] : INITIAL_GATEPASSES));
  const [selectedPassId, setSelectedPassId] = useState(() =>
    isLive || awaitingLiveRestore ? null : INITIAL_GATEPASSES[0]?.id ?? null
  );
  const [loadingPasses, setLoadingPasses] = useState(isLive || awaitingLiveRestore);
  const [loadError, setLoadError] = useState('');
  const [qrData, setQrData] = useState(null);
  const [rulesInfo, setRulesInfo] = useState({ rules: [], holidays: [] });

  const [showExtensionBox, setShowExtensionBox] = useState(false);
  const [extensionReason, setExtensionReason] = useState('');
  const [extensionReturnAt, setExtensionReturnAt] = useState(() => toLocalDateTimeInput(360));
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    destination: '',
    reason: '',
    expectedExitAt: toLocalDateTimeInput(30),
    expectedReturnAt: toLocalDateTimeInput(240),
    force: false,
  });
  const [errors, setErrors] = useState({});

  const loadPasses = useCallback(async () => {
    if (!isLive) {
      if (!authLoading) {
        setPasses(INITIAL_GATEPASSES);
        setSelectedPassId((prev) =>
          INITIAL_GATEPASSES.some((p) => p.id === prev) ? prev : INITIAL_GATEPASSES[0]?.id ?? null
        );
        setLoadingPasses(false);
        setLoadError('');
      }
      return;
    }

    setLoadingPasses(true);
    setLoadError('');
    try {
      const [mineRes, rulesRes] = await Promise.all([
        api.get(API.GATEPASSES.MINE).catch(() => null),
        api.get(API.GATEPASSES.RULES).catch(() => null),
      ]);

      if (!mineRes) {
        setLoadError('Unable to fetch your live GatePasses. Please retry once connected.');
      }

      const rawList = mineRes?.data?.gatepasses;
      if (Array.isArray(rawList)) {
        const mapped = rawList.map((g) => ({
          id: g.id,
          qrJti: g.qrJti ?? g.id,
          studentName: user.fullName,
          rollNumber: user.rollNumber,
          hostel: g.hostelName ?? user.hostelName ?? 'Hostel Wing',
          bedCode: user.bedCode ?? 'Assigned Bed',
          destination: g.destination || g.reason,
          reason: g.reason,
          departureAt: g.expectedExitAt ? new Date(g.expectedExitAt).toLocaleString() : '—',
          expectedReturnAt:
            g.approvedReturnAt || g.expectedReturnAt
              ? new Date(g.approvedReturnAt || g.expectedReturnAt).toLocaleString()
              : '—',
          expiresAt: g.validUntil || g.expectedReturnAt || null,
          status: g.status,
          version: g.version ?? 1,
          approvedBy: g.decidedBy ? 'Warden Verified' : 'Awaiting Warden Review',
        }));
        setPasses(mapped);
        setSelectedPassId((prev) => (mapped.some((m) => m.id === prev) ? prev : mapped[0]?.id ?? null));
      }

      if (rulesRes?.data) {
        setRulesInfo({
          rules: rulesRes.data.rules ?? [],
          holidays: rulesRes.data.holidays ?? [],
        });
      }
    } catch {
      setLoadError('Unable to fetch your live GatePasses.');
    } finally {
      setLoadingPasses(false);
    }
  }, [isLive, authLoading, user]);

  useEffect(() => {
    if (isLive) {
      setPasses([]);
      setSelectedPassId(null);
    }
    loadPasses();
  }, [isLive, loadPasses]);

  useSocket(SOCKET_EVENTS.GATEPASS_DECIDED, loadPasses);
  useSocket(SOCKET_EVENTS.EXTENSION_DECIDED, loadPasses);

  const activePass = passes.find((p) => p.id === selectedPassId) ?? passes[0] ?? null;

  // Fetch signed QR JWT whenever selected live pass is QR-eligible
  useEffect(() => {
    let cancelled = false;
    if (!isLive || !activePass?.id || !['approved', 'active', 'extension_requested'].includes(activePass.status)) {
      setQrData(null);
      return undefined;
    }

    api
      .get(API.GATEPASSES.QR(activePass.id))
      .then((res) => {
        if (!cancelled) setQrData(res?.data ?? null);
      })
      .catch(() => {
        if (!cancelled) setQrData(null);
      });

    return () => {
      cancelled = true;
    };
  }, [isLive, activePass?.id, activePass?.status, activePass?.version]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.destination.trim()) next.destination = 'Destination is required.';
    if (form.reason.trim().length < 3) next.reason = 'Reason must be at least 3 characters.';
    if (!form.expectedExitAt) next.expectedExitAt = 'Planned departure is required.';
    if (!form.expectedReturnAt) next.expectedReturnAt = 'Expected return is required.';
    if (
      form.expectedExitAt &&
      form.expectedReturnAt &&
      new Date(form.expectedReturnAt) <= new Date(form.expectedExitAt)
    ) {
      next.expectedReturnAt = 'Expected return must be after departure.';
    }
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }

    if (isLive) {
      setSubmitting(true);
      try {
        const { data } = await api.post(API.GATEPASSES.BASE, {
          destination: form.destination.trim(),
          reason: `${form.destination.trim()} — ${form.reason.trim()}`,
          expectedExitAt: new Date(form.expectedExitAt).toISOString(),
          expectedReturnAt: new Date(form.expectedReturnAt).toISOString(),
          force: form.force,
        });
        setForm({
          destination: '',
          reason: '',
          expectedExitAt: toLocalDateTimeInput(30),
          expectedReturnAt: toLocalDateTimeInput(240),
          force: false,
        });
        setErrors({});
        const createdId = data?.gatepass?.id ?? data?.id ?? 'new';
        addToast(`GatePass ${String(createdId).slice(0, 8)} submitted to Warden queue.`, 'success');
        await loadPasses();
      } catch (err) {
        addToast(err.message || 'Unable to submit GatePass.', 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const newId = `GP-2026-${Math.floor(8850 + Math.random() * 140)}`;
    const newPass = {
      id: newId,
      qrJti: `jti_${Math.random().toString(16).slice(2, 12)}`,
      studentName: 'Aarav Mehta',
      rollNumber: '2026CS0412',
      hostel: 'Nilgiri Wing B',
      bedCode: 'B-204-A',
      destination: form.destination.trim(),
      reason: form.reason.trim(),
      departureAt: new Date(form.expectedExitAt).toLocaleString(),
      expectedReturnAt: new Date(form.expectedReturnAt).toLocaleString(),
      status: 'pending',
      approvedBy: 'Awaiting Warden Review',
    };

    setPasses((prev) => [newPass, ...prev]);
    setSelectedPassId(newId);
    setForm({
      destination: '',
      reason: '',
      expectedExitAt: toLocalDateTimeInput(30),
      expectedReturnAt: toLocalDateTimeInput(240),
      force: false,
    });
    setErrors({});
    addToast(`GatePass ${newId} submitted to Warden queue.`, 'success');
  };

  const handleRequestExtension = async (e) => {
    e.preventDefault();
    if (!activePass) return;
    if (!extensionReason.trim()) {
      addToast('Enter a brief reason and proposed new return time.', 'warning');
      return;
    }

    if (isLive) {
      setSubmitting(true);
      try {
        await api.post(API.GATEPASSES.EXTENSION(activePass.id), {
          newReturnAt: new Date(extensionReturnAt).toISOString(),
          reason: extensionReason.trim(),
        });
        setExtensionReason('');
        setShowExtensionBox(false);
        addToast('Extension requested. Warden notified.', 'info');
        await loadPasses();
      } catch (err) {
        addToast(err.message || 'Unable to request extension.', 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setPasses((prev) =>
      prev.map((p) =>
        p.id === activePass.id
          ? { ...p, status: 'extension_requested', expectedReturnAt: new Date(extensionReturnAt).toLocaleString() }
          : p
      )
    );
    setExtensionReason('');
    setShowExtensionBox(false);
    addToast(`Extension requested for ${activePass.id}.`, 'info');
  };

  const handleCancelPass = async (passId) => {
    if (!isLive) {
      setPasses((prev) => prev.map((p) => (p.id === passId ? { ...p, status: 'cancelled' } : p)));
      addToast(`Pass ${passId} cancelled (preview).`, 'info');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(API.GATEPASSES.CANCEL(passId));
      addToast('GatePass cancelled and guard cache updated.', 'info');
      await loadPasses();
    } catch (err) {
      addToast(err.message || 'Could not cancel GatePass.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyToken = async (val) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      addToast('QR JWT copied to clipboard for Guard scanner.', 'success');
    } catch {
      addToast('Copy unavailable; select and copy the token manually.', 'warning');
    }
  };

  const qrValue = qrData?.qrToken || activePass?.qrJti || activePass?.id || '';
  const globalWeekdayRule = rulesInfo.rules.find((r) => !r.hostelId && r.dayClass === 'weekday') ?? rulesInfo.rules[0];

  return (
    <RoleShell allowedRole="student">
      <PageHeader
        kicker="Digital GatePass Portal"
        title="Exit Passes &amp; Curfew Requests"
        subtitle="Present your signed QR JWT at Main Gate or submit a new departure request."
      />

      <div className="od-workspace-pad">
        {loadError && (
          <AlertBanner
            variant="warning"
            action={
              <Button size="xs" variant="secondary" onClick={loadPasses} loading={loadingPasses}>
                Retry
              </Button>
            }
          >
            {loadError}
          </AlertBanner>
        )}

        {/* Pass-Free Window & Holiday Rules Banner */}
        {rulesInfo.rules.length > 0 && (
          <Card>
            <CardBody style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <Info size={16} color="var(--brand-primary)" aria-hidden="true" />
                <span style={{ fontSize: 'var(--text-body-sm)', fontWeight: 600 }}>
                  Pass-Free Window:
                </span>
                <span className="od-mono" style={{ fontSize: 'var(--text-body-sm)' }}>
                  {globalWeekdayRule?.passFreeFrom && globalWeekdayRule?.passFreeTo
                    ? `Weekdays ${globalWeekdayRule.passFreeFrom.slice(0, 5)} – ${globalWeekdayRule.passFreeTo.slice(0, 5)}`
                    : 'GatePass required at all hours'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {rulesInfo.holidays.slice(0, 3).map((h) => (
                  <Badge key={h.id} variant="purple" size="sm">
                    {h.date}: {h.name}
                  </Badge>
                ))}
              </div>
            </CardBody>
          </Card>
        )}

        <div className="od-dashboard-split">
          {/* Active Pass Display & Extension */}
          <Card>
            <CardHeader>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <CardTitle className="od-mono">
                    {loadingPasses && !activePass
                      ? 'Loading Passes…'
                      : activePass
                        ? activePass.id
                        : 'No Pass Selected'}
                  </CardTitle>
                  {activePass && <StatusBadge status={activePass.status} size="md" />}
                </div>
                {activePass && (
                  <CardDescription>
                    {activePass.hostel} · <span className="od-mono" style={{ whiteSpace: 'nowrap' }}>Bed {activePass.bedCode}</span>
                  </CardDescription>
                )}
              </div>
              {activePass && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {['approved', 'active'].includes(activePass.status) && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowExtensionBox((s) => !s)}
                      style={{ minHeight: '44px' }}
                    >
                      <CalendarClock size={14} aria-hidden="true" />
                      Request Extension
                    </Button>
                  )}
                  {['pending', 'approved'].includes(activePass.status) && (
                    <Button
                      size="sm"
                      variant="danger"
                      loading={submitting}
                      onClick={() => handleCancelPass(activePass.id)}
                      style={{ minHeight: '44px' }}
                    >
                      <XCircle size={14} aria-hidden="true" />
                      Cancel Pass
                    </Button>
                  )}
                </div>
              )}
            </CardHeader>

            <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
              {activePass ? (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-6)', alignItems: 'center' }}>
                    <QRDisplay value={qrValue} label={activePass.qrJti} size="md" />

                    <div style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                      <div>
                        <span className="od-label-caps">Destination</span>
                        <p style={{ fontWeight: 600, fontSize: 'var(--text-heading-md)', marginTop: '2px' }}>
                          {activePass.destination}
                        </p>
                      </div>

                      <div>
                        <span className="od-label-caps">Reason</span>
                        <p style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>{activePass.reason}</p>
                      </div>

                      <div className="od-two-col">
                        <div>
                          <span className="od-label-caps">Departure</span>
                          <p className="od-mono" style={{ fontSize: 'var(--text-body-sm)', marginTop: '2px' }}>
                            {activePass.departureAt}
                          </p>
                        </div>
                        <div>
                          <span className="od-label-caps">Return Curfew</span>
                          <p
                            className="od-mono"
                            style={{ fontSize: 'var(--text-body-sm)', fontWeight: 700, color: 'var(--brand-brass-deep)', marginTop: '2px' }}
                          >
                            {activePass.expectedReturnAt}
                          </p>
                        </div>
                      </div>

                      {activePass.expiresAt && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            borderRadius: 'var(--radius-sm)',
                            backgroundColor: 'var(--bg-subtle)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Clock size={14} aria-hidden="true" />
                            Token TTL
                          </span>
                          <CountdownTimer expiresAt={activePass.expiresAt} />
                        </div>
                      )}

                      {qrData?.qrToken && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <Button size="sm" variant="secondary" onClick={() => handleCopyToken(qrData.qrToken)} style={{ minHeight: '44px' }}>
                            <Copy size={12} aria-hidden="true" />
                            Copy Signed QR JWT (v{qrData.version})
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {showExtensionBox && (
                    <form
                      onSubmit={handleRequestExtension}
                      style={{
                        padding: 'var(--space-4)',
                        backgroundColor: 'var(--bg-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 'var(--space-3)',
                      }}
                    >
                      <Input
                        label="Requested New Return Time"
                        type="datetime-local"
                        value={extensionReturnAt}
                        onChange={(e) => setExtensionReturnAt(e.target.value)}
                        mono
                        required
                      />
                      <Input
                        label="Extension Justification"
                        name="extensionReason"
                        value={extensionReason}
                        onChange={(e) => setExtensionReason(e.target.value)}
                        placeholder="Train delayed or evening lab running late"
                        required
                      />
                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <Button type="button" size="sm" variant="secondary" onClick={() => setShowExtensionBox(false)}>
                          Cancel
                        </Button>
                        <Button size="sm" type="submit" loading={submitting}>
                          <Send size={13} aria-hidden="true" />
                          Send Extension Request
                        </Button>
                      </div>
                    </form>
                  )}
                </>
              ) : (
                <div
                  style={{
                    padding: 'var(--space-5)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px dashed var(--border-strong)',
                    backgroundColor: 'var(--bg-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 'var(--space-2)',
                  }}
                >
                  <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>No active GatePass yet</p>
                  <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                    Submit your destination and return curfew in the form. Once approved by your Hostel Warden, your signed QR pass will appear here for instant gate scanning.
                  </p>
                </div>
              )}
            </CardBody>
          </Card>

          {/* New Request Form */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>New GatePass Request</CardTitle>
                <CardDescription>Routes directly to your Hostel Warden queue</CardDescription>
              </div>
            </CardHeader>
            <CardBody>
              <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <Input
                  label="Destination"
                  name="destination"
                  value={form.destination}
                  onChange={(e) => {
                    setForm((p) => ({ ...p, destination: e.target.value }));
                    setErrors((p) => ({ ...p, destination: '' }));
                  }}
                  placeholder="Central Library / Railway Station"
                  error={errors.destination}
                  required
                />

                <div className="od-field">
                  <label htmlFor="gp-reason" className="od-label">
                    Purpose / Reason <span className="od-label-req" aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="gp-reason"
                    className={`od-textarea ${errors.reason ? 'od-textarea--error' : ''}`}
                    value={form.reason}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, reason: e.target.value }));
                      setErrors((p) => ({ ...p, reason: '' }));
                    }}
                    placeholder="Academic workshop, medical visit, or weekend leave details"
                  />
                  {errors.reason && <p className="od-field-error" role="alert">{errors.reason}</p>}
                </div>

                <div className="od-two-col">
                  <Input
                    label="Planned Departure"
                    name="expectedExitAt"
                    type="datetime-local"
                    mono
                    value={form.expectedExitAt}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, expectedExitAt: e.target.value }));
                      setErrors((p) => ({ ...p, expectedExitAt: '' }));
                    }}
                    error={errors.expectedExitAt}
                    required
                  />
                  <Input
                    label="Expected Return"
                    name="expectedReturnAt"
                    type="datetime-local"
                    mono
                    value={form.expectedReturnAt}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, expectedReturnAt: e.target.value }));
                      setErrors((p) => ({ ...p, expectedReturnAt: '' }));
                    }}
                    error={errors.expectedReturnAt}
                    required
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.force}
                    onChange={(e) => setForm((p) => ({ ...p, force: e.target.checked }))}
                    style={{ accentColor: 'var(--brand-primary)' }}
                  />
                  Issue pass even during weekday pass-free hours
                </label>

                <Button type="submit" fullWidth loading={submitting}>
                  <Plus size={15} aria-hidden="true" />
                  Submit GatePass Request
                </Button>
              </form>
            </CardBody>
          </Card>
        </div>

        {/* Pass Ledger Table */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Pass History</CardTitle>
              <CardDescription>Click any row to inspect its QR payload and curfew timestamps.</CardDescription>
            </div>
          </CardHeader>
          <Table headers={['Pass ID', 'Destination', 'Departure', 'Return Curfew', 'Status']} caption="Student GatePass history">
            {passes.map((pass) => (
              <TableRow
                key={pass.id}
                selected={pass.id === activePass?.id}
                onClick={() => setSelectedPassId(pass.id)}
              >
                <TableCell mono style={{ fontWeight: 600 }}>{String(pass.id).slice(0, 14)}</TableCell>
                <TableCell>{pass.destination}</TableCell>
                <TableCell mono nowrap muted>{pass.departureAt}</TableCell>
                <TableCell mono nowrap muted>{pass.expectedReturnAt}</TableCell>
                <TableCell>
                  <StatusBadge status={pass.status} />
                </TableCell>
              </TableRow>
            ))}
          </Table>
        </Card>
      </div>
    </RoleShell>
  );
}
