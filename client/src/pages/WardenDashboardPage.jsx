import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  X,
  AlertTriangle,
  ShieldCheck,
  UserCheck,
  Clock,
  RefreshCw,
  Receipt,
  SlidersHorizontal,
  LogOut,
} from 'lucide-react';
import RoleShell from '@/components/layout/RoleShell';
import PageHeader from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Input, { Select } from '@/components/ui/Input';
import StatusBadge from '@/components/shared/StatusBadge';
import EmptyState from '@/components/ui/EmptyState';
import AlertBanner from '@/components/ui/AlertBanner';
import MessagingPanel from '@/components/shared/MessagingPanel';
import { DoorStagger, DoorStaggerItem, ShutterLoader } from '@/components/motion';
import useAuth from '@/hooks/useAuth';
import useSocket from '@/hooks/useSocket';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { API, SOCKET_EVENTS } from '@/lib/constants';
import { WARDEN_PASS_QUEUE, WARDEN_LATE_ALERTS, WARDEN_CHECKIN_QUEUE } from '@/lib/demoData';

function toLocalDateTimeInput(isoOrDate) {
  const d = isoOrDate ? new Date(isoOrDate) : new Date(Date.now() + 3600_000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function WardenDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { addToast } = useToast();
  const isLive = Boolean(user && !user.isDemo);
  const awaitingLiveRestore =
    authLoading && typeof window !== 'undefined' && localStorage.getItem('od_session_hint') === '1';

  const [queue, setQueue] = useState(() => (isLive || awaitingLiveRestore ? [] : WARDEN_PASS_QUEUE));
  const [selectedId, setSelectedId] = useState(() =>
    isLive || awaitingLiveRestore ? null : WARDEN_PASS_QUEUE[0]?.id ?? null
  );
  const [overrideCurfew, setOverrideCurfew] = useState('');
  const [decisionNote, setDecisionNote] = useState('');
  const [lateAlerts, setLateAlerts] = useState(() =>
    isLive || awaitingLiveRestore ? [] : WARDEN_LATE_ALERTS
  );
  const [checkins, setCheckins] = useState(() =>
    isLive || awaitingLiveRestore ? [] : WARDEN_CHECKIN_QUEUE
  );
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(isLive || awaitingLiveRestore);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);

  // Fine Levy form
  const [fineForm, setFineForm] = useState({
    studentId: '',
    type: 'fine',
    description: '',
    amountInr: '500',
  });

  // Dispute Response form
  const [disputeForm, setDisputeForm] = useState({
    dueId: '',
    resolution: 'adjust',
    response: '',
    adjustedAmountInr: '250',
  });

  // Alert Preferences form
  const [graceMinutes, setGraceMinutes] = useState('30');

  const loadWardenData = useCallback(async () => {
    if (!isLive) {
      if (!authLoading) {
        setQueue(WARDEN_PASS_QUEUE);
        setSelectedId((prev) => prev ?? WARDEN_PASS_QUEUE[0]?.id ?? null);
        setLateAlerts(WARDEN_LATE_ALERTS);
        setCheckins(WARDEN_CHECKIN_QUEUE);
        setLoading(false);
        setLoadError('');
      }
      return;
    }

    setLoading(true);
    setLoadError('');
    try {
      const [qRes, pRes, sRes] = await Promise.all([
        api.get(API.GATEPASSES.QUEUE).catch(() => null),
        api.get(API.WARDEN.BOOKINGS_PENDING).catch(() => null),
        api.get(API.WARDEN.STUDENTS).catch(() => null),
      ]);

      if (!qRes && !pRes && !sRes) {
        setLoadError('Unable to reach Warden API. Queue and check-in data may be incomplete.');
      }

      const gpRows = qRes?.data?.gatepasses;
      if (Array.isArray(gpRows)) {
        const mapped = gpRows.map((g) => ({
          id: g.id,
          studentName: g.studentName || 'Student',
          rollNumber: g.rollNumber || '-',
          room: g.bedCode || g.hostelName || '-',
          destination: g.destination || g.reason || 'Campus Exit',
          reason: g.reason,
          departureAt: g.expectedExitAt ? new Date(g.expectedExitAt).toLocaleString() : '-',
          expectedReturnAt: g.requestedReturnAt || g.approvedReturnAt || g.expectedReturnAt || '',
          expectedReturnDisplay: (g.requestedReturnAt || g.approvedReturnAt || g.expectedReturnAt)
            ? new Date(g.requestedReturnAt || g.approvedReturnAt || g.expectedReturnAt).toLocaleString()
            : '-',
          submittedAt: g.createdAt ? new Date(g.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
          status: g.status,
          lateFlags: 0,
        }));
        setQueue(mapped);
        setSelectedId((prev) => {
          const next = mapped.find((m) => m.id === prev) ?? mapped[0];
          if (next) setOverrideCurfew(toLocalDateTimeInput(next.expectedReturnAt));
          return next?.id ?? null;
        });
      }

      const bkRows = pRes?.data?.bookings;
      if (Array.isArray(bkRows)) {
        setCheckins(
          bkRows.map((b) => ({
            id: b.id,
            studentName: b.studentName || 'Student',
            rollNumber: b.rollNumber || '-',
            bedCode: b.bedCode || b.roomNumber || '-',
            paymentRef: b.paymentRef || 'Captured',
            paidAmount: Math.round((b.paidAmountPaise ?? 0) / 100),
            status: b.status,
            vacateRequested: Boolean(b.vacateRequested),
          }))
        );
      }

      const stRows = sRes?.data?.students;
      if (Array.isArray(stRows)) {
        setStudents(stRows);
        setFineForm((prev) => ({
          ...prev,
          studentId: prev.studentId && stRows.some((s) => s.id === prev.studentId) ? prev.studentId : stRows[0]?.id ?? '',
        }));
      }

      // Clear demo-only static alerts when hydrated live; real alerts arrive via socket
      setLateAlerts((prev) => prev.filter((a) => !String(a.id).startsWith('GP-2026-')));
    } finally {
      setLoading(false);
    }
  }, [isLive, authLoading]);

  useEffect(() => {
    if (isLive) {
      setQueue([]);
      setSelectedId(null);
      setLateAlerts([]);
      setCheckins([]);
    }
    loadWardenData();
  }, [isLive, loadWardenData]);

  const handleLateAlertSocket = useCallback((evt) => {
    if (!evt?.gatepassId) return;
    setLateAlerts((prev) => {
      if (prev.some((a) => a.id === evt.gatepassId)) return prev;
      return [
        {
          id: evt.gatepassId,
          studentName: evt.student?.fullName || 'Student',
          rollNumber: evt.student?.rollNumber || '-',
          room: evt.student?.roomCode || 'Hostel',
          expectedReturnAt: 'Overdue',
          overdueBy: `${evt.minutesLate ?? 15}m`,
          contact: 'Live Socket Alert',
        },
        ...prev,
      ];
    });
    addToast(`Late-return alert: ${evt.student?.fullName || evt.gatepassId}`, 'warning');
  }, [addToast]);

  useSocket(SOCKET_EVENTS.GATEPASS_NEW, loadWardenData);
  useSocket(SOCKET_EVENTS.EXTENSION_REQUESTED, loadWardenData);
  useSocket(SOCKET_EVENTS.SCAN_RESULT, loadWardenData);
  useSocket(SOCKET_EVENTS.NOTIFICATION_NEW, loadWardenData);
  useSocket(SOCKET_EVENTS.ALERT_LATE, handleLateAlertSocket);

  const selectedPass = queue.find((item) => item.id === selectedId) ?? queue[0] ?? null;
  const pendingCount = queue.filter((q) => q.status === 'pending' || q.status === 'extension_requested').length;

  const handleSelectPass = (item) => {
    setSelectedId(item.id);
    setOverrideCurfew(isLive ? toLocalDateTimeInput(item.expectedReturnAt) : item.expectedReturnAt);
    setDecisionNote('');
  };

  const handleDecision = async (pass, decision) => {
    if (!isLive) {
      const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
      setQueue((prev) =>
        prev.map((p) =>
          p.id === pass.id
            ? { ...p, status: nextStatus, expectedReturnAt: overrideCurfew || p.expectedReturnAt }
            : p
        )
      );
      addToast(
        nextStatus === 'approved'
          ? `GatePass ${pass.id} approved and signed QR minted.`
          : `GatePass ${pass.id} rejected.`,
        nextStatus === 'approved' ? 'success' : 'warning'
      );
      return;
    }

    setBusy(true);
    try {
      const isExt = pass.status === 'extension_requested';
      const isoReturn = overrideCurfew ? new Date(overrideCurfew).toISOString() : undefined;

      if (isExt) {
        await api.post(API.GATEPASSES.EXTENSION_DECISION(pass.id), {
          decision,
          ...(decision === 'approve' && isoReturn ? { newReturnAt: isoReturn } : {}),
          ...(decisionNote.trim() ? { note: decisionNote.trim() } : {}),
        });
      } else {
        await api.post(API.GATEPASSES.DECISION(pass.id), {
          decision,
          ...(decision === 'approve' && isoReturn ? { approvedReturnAt: isoReturn } : {}),
          ...(decisionNote.trim() ? { note: decisionNote.trim() } : {}),
        });
      }

      setDecisionNote('');
      addToast(`GatePass ${decision}d successfully.`, decision === 'approve' ? 'success' : 'warning');
      await loadWardenData();
    } catch (err) {
      addToast(err.message || 'Decision failed (check hostel assignment scope).', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveAlert = (alertId) => {
    setLateAlerts((prev) => prev.filter((a) => a.id !== alertId));
    addToast(`Late-return alert ${alertId} acknowledged.`, 'info');
  };

  const handleVerifyCheckin = async (booking) => {
    if (!isLive) {
      setCheckins((prev) =>
        prev.map((c) => (c.id === booking.id ? { ...c, status: 'assigned' } : c))
      );
      addToast(`Physical occupancy verified for booking ${booking.id}.`, 'success');
      return;
    }
    setBusy(true);
    try {
      if (booking.vacateRequested) {
        await api.post(API.BOOKINGS.VACATE_APPROVE(booking.id), { reason: 'Desk checkout cleared' });
        addToast(`Vacate approved and bed ${booking.bedCode} released.`, 'info');
      } else {
        await api.post(API.BOOKINGS.VERIFY(booking.id), { note: 'Physical desk check-in verified' });
        addToast(`Check-in verified! Bed ${booking.bedCode} assigned.`, 'success');
      }
      await loadWardenData();
    } catch (err) {
      addToast(err.message || 'Verification action failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleLevyFine = async (e) => {
    e.preventDefault();
    const amountPaise = Math.round(Number(fineForm.amountInr) * 100);
    if (!fineForm.description.trim() || !Number.isFinite(amountPaise) || amountPaise <= 0) {
      addToast('Enter a valid description and positive INR amount.', 'warning');
      return;
    }
    if (!isLive) {
      setFineForm((p) => ({ ...p, description: '' }));
      addToast(`Levied ₹${fineForm.amountInr} ${fineForm.type} (preview).`, 'success');
      return;
    }
    if (!fineForm.studentId) {
      addToast('Select a student from your hostel roster.', 'warning');
      return;
    }
    setBusy(true);
    try {
      await api.post(API.DUES.BASE, {
        studentId: fineForm.studentId,
        type: fineForm.type,
        description: fineForm.description.trim(),
        amountPaise,
      });
      setFineForm((p) => ({ ...p, description: '' }));
      addToast(`Levied ₹${fineForm.amountInr} due on student ledger.`, 'success');
    } catch (err) {
      addToast(err.message || 'Could not levy due.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRespondDispute = async (e) => {
    e.preventDefault();
    if (!disputeForm.dueId.trim() || disputeForm.response.trim().length < 3) {
      addToast('Enter a Due UUID and a response note (min 3 chars).', 'warning');
      return;
    }
    if (!isLive) {
      setDisputeForm((p) => ({ ...p, dueId: '', response: '' }));
      addToast('Dispute resolution recorded (preview).', 'success');
      return;
    }
    setBusy(true);
    try {
      await api.post(API.DUES.DISPUTE_RESPOND(disputeForm.dueId.trim()), {
        resolution: disputeForm.resolution,
        response: disputeForm.response.trim(),
        ...(disputeForm.resolution === 'adjust'
          ? { adjustedAmountPaise: Math.round(Number(disputeForm.adjustedAmountInr) * 100) }
          : {}),
      });
      setDisputeForm((p) => ({ ...p, dueId: '', response: '' }));
      addToast('Dispute resolved on student ledger.', 'success');
    } catch (err) {
      addToast(err.message || 'Could not resolve dispute.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAlertPrefs = async (e) => {
    e.preventDefault();
    const mins = Number(graceMinutes);
    if (!Number.isInteger(mins) || mins < 0 || mins > 240) {
      addToast('Grace minutes must be an integer between 0 and 240.', 'warning');
      return;
    }
    if (!isLive) {
      addToast(`Alert grace window updated to ${mins} minutes (preview).`, 'success');
      return;
    }
    setBusy(true);
    try {
      await api.put(API.WARDEN.ALERT_PREFS, { graceMinutes: mins });
      addToast(`Late-return grace window saved (${mins} min).`, 'success');
    } catch (err) {
      addToast(err.message || 'Could not update alert preferences.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <RoleShell allowedRole="warden">
      <PageHeader
        kicker="Warden Operations Desk"
        title={user?.hostelName || 'Nilgiri & Vindhya Oversight'}
        subtitle="Approve student exit requests, triage curfew alerts, levy fines, and confirm physical room check-ins."
        action={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Badge variant={lateAlerts.length ? 'danger' : 'success'} dot size="md">
              {lateAlerts.length ? `${lateAlerts.length} Late Alerts Active` : 'Zero Curfew Overdues'}
            </Badge>
            {isLive && (
              <Button size="xs" variant="secondary" onClick={loadWardenData} loading={loading}>
                <RefreshCw size={12} aria-hidden="true" />
                Refresh
              </Button>
            )}
          </div>
        }
      />

      <div className="od-workspace-pad">
        {loadError && (
          <AlertBanner
            variant="warning"
            action={
              <Button size="xs" variant="secondary" onClick={loadWardenData} loading={loading}>
                Retry
              </Button>
            }
          >
            {loadError}
          </AlertBanner>
        )}

        {/* ── 1. KPI Strip ─────────────────────────────────────────────────── */}
        <DoorStagger className="od-kpi-grid">
          <DoorStaggerItem>
            <Card>
              <CardBody>
                <span className="od-label-caps">Pass Queue</span>
                <p className="od-mono" style={{ fontSize: 'var(--text-heading-xl)', fontWeight: 700, marginTop: '6px' }}>
                  {pendingCount}
                </p>
                <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                  Awaiting warden review
                </p>
              </CardBody>
            </Card>
          </DoorStaggerItem>

          <DoorStaggerItem>
            <Card>
              <CardBody>
                <span className="od-label-caps" style={{ color: 'var(--state-danger-fg)' }}>Late-Return Alerts</span>
                <p
                  className="od-mono"
                  style={{ fontSize: 'var(--text-heading-xl)', fontWeight: 700, marginTop: '6px', color: 'var(--state-danger-fg)' }}
                >
                  {lateAlerts.length}
                </p>
                <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                  Past scheduled return curfew
                </p>
              </CardBody>
            </Card>
          </DoorStaggerItem>

          <DoorStaggerItem>
            <Card>
              <CardBody>
                <span className="od-label-caps">Pending Check-Ins / Vacates</span>
                <p className="od-mono" style={{ fontSize: 'var(--text-heading-xl)', fontWeight: 700, marginTop: '6px' }}>
                  {checkins.filter((c) => c.status === 'pending_assignment' || c.vacateRequested).length}
                </p>
                <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                  Awaiting desk confirmation
                </p>
              </CardBody>
            </Card>
          </DoorStaggerItem>

          <DoorStaggerItem>
            <Card>
              <CardBody>
                <span className="od-label-caps">Assigned Residents</span>
                <p className="od-mono" style={{ fontSize: 'var(--text-heading-xl)', fontWeight: 700, marginTop: '6px' }}>
                  {isLive ? students.length : 158}
                </p>
                <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                  Active in your assigned wings
                </p>
              </CardBody>
            </Card>
          </DoorStaggerItem>
        </DoorStagger>

        {loading && passQueue.length === 0 && checkins.length === 0 && (
          <ShutterLoader label="Syncing warden queues & late-return alerts…" rows={3} />
        )}

        {/* ── 2. GatePass Approval Queue & Inspector ───────────────────────── */}
        <div className="od-dashboard-split">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>GatePass Approval Queue</CardTitle>
                <CardDescription>Select a request or extension to adjust curfew return or decide.</CardDescription>
              </div>
              <Badge variant="warning" dot>{pendingCount} Pending</Badge>
            </CardHeader>

            <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {queue.length === 0 ? (
                <EmptyState title="Queue cleared" description="No pending GatePass or extension requests." />
              ) : (
                queue.map((item) => {
                  const active = selectedPass?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPass(item)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${active ? 'var(--brand-primary)' : 'var(--border-hairline)'}`,
                        backgroundColor: active ? 'var(--brand-primary-tint)' : 'var(--bg-surface)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 'var(--space-3)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span className="od-mono" style={{ fontWeight: 700, fontSize: 'var(--text-body-sm)' }}>
                            {String(item.id).slice(0, 12)}
                          </span>
                          <span style={{ fontWeight: 600 }}>{item.studentName}</span>
                          <span className="od-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                            {item.room}
                          </span>
                        </div>
                        <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)', marginTop: '2px' }}>
                          {item.destination} {item.submittedAt ? `· ${item.submittedAt}` : ''}
                        </p>
                      </div>
                      <StatusBadge status={item.status} />
                    </button>
                  );
                })
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <p className="od-label-caps" style={{ color: 'var(--brand-primary)', marginBottom: '4px' }}>
                  Request Decision Panel
                </p>
                <CardTitle>{selectedPass ? selectedPass.studentName : 'No Selection'}</CardTitle>
                {selectedPass && (
                  <CardDescription>
                    Roll <span className="od-mono">{selectedPass.rollNumber}</span> · Bed{' '}
                    <span className="od-mono">{selectedPass.room}</span>
                  </CardDescription>
                )}
              </div>
              {selectedPass && <StatusBadge status={selectedPass.status} size="md" />}
            </CardHeader>

            {selectedPass ? (
              <>
                <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <div>
                    <span className="od-label-caps">Destination</span>
                    <p style={{ fontWeight: 600, marginTop: '2px' }}>{selectedPass.destination}</p>
                  </div>
                  <div>
                    <span className="od-label-caps">Reason</span>
                    <p style={{ color: 'var(--text-secondary)', marginTop: '2px' }}>{selectedPass.reason}</p>
                  </div>

                  <div className="od-two-col">
                    <div>
                      <span className="od-label-caps">Departure</span>
                      <p className="od-mono" style={{ marginTop: '2px' }}>{selectedPass.departureAt}</p>
                    </div>
                    <div>
                      <span className="od-label-caps">Requested Return</span>
                      <p className="od-mono" style={{ marginTop: '2px' }}>
                        {selectedPass.expectedReturnDisplay || selectedPass.expectedReturnAt}
                      </p>
                    </div>
                  </div>

                  <Input
                    label="Approved Return Curfew (Override)"
                    name="overrideCurfew"
                    type={isLive ? 'datetime-local' : 'text'}
                    mono
                    value={overrideCurfew}
                    onChange={(e) => setOverrideCurfew(e.target.value)}
                  />
                  <Input
                    label="Warden Note (optional)"
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Approved with standard 22:00 curfew"
                  />
                </CardBody>

                <CardFooter style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busy}
                    onClick={() => handleDecision(selectedPass, 'reject')}
                    disabled={selectedPass.status === 'rejected'}
                  >
                    <X size={14} aria-hidden="true" />
                    Reject
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    loading={busy}
                    onClick={() => handleDecision(selectedPass, 'approve')}
                    disabled={selectedPass.status === 'approved'}
                  >
                    <Check size={14} aria-hidden="true" />
                    {selectedPass.status === 'extension_requested' ? 'Approve Extension' : 'Approve & Mint QR'}
                  </Button>
                </CardFooter>
              </>
            ) : (
              <CardBody>
                <EmptyState title="Select a GatePass request" />
              </CardBody>
            )}
          </Card>
        </div>

        {/* ── 3. Late-Return Alerts & Pending Physical Check-Ins ───────────── */}
        <div className="od-dashboard-split">
          <Card>
            <CardHeader>
              <div>
                <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={17} color="var(--state-danger-fg)" aria-hidden="true" />
                  Late-Return Alerts
                </CardTitle>
                <CardDescription>Students who have not scanned back in past curfew.</CardDescription>
              </div>
            </CardHeader>

            <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {lateAlerts.length === 0 ? (
                <EmptyState
                  icon={<ShieldCheck size={24} />}
                  title="All residents accounted for"
                  description="No overdue GatePass alerts are active."
                />
              ) : (
                lateAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 'var(--space-3)',
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--state-danger-bg)',
                      border: '1px solid rgba(185, 28, 28, 0.2)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{alert.studentName}</span>
                        <span className="od-mono" style={{ fontSize: '12px', color: 'var(--state-danger-fg)', fontWeight: 600 }}>
                          +{alert.overdueBy} overdue
                        </span>
                      </div>
                      <p className="od-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {alert.rollNumber} · {alert.room} · {alert.contact}
                      </p>
                    </div>

                    <Button size="xs" variant="secondary" onClick={() => handleResolveAlert(alert.id)}>
                      <Clock size={12} aria-hidden="true" />
                      Acknowledge
                    </Button>
                  </div>
                ))
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Physical Check-In &amp; Vacate Queue</CardTitle>
                <CardDescription>Confirm fee-paid bookings or approve room vacate requests.</CardDescription>
              </div>
            </CardHeader>

            <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {checkins.length === 0 ? (
                <EmptyState title="No pending check-ins" description="All paid bookings have been verified." />
              ) : (
                checkins.map((bk) => (
                  <div
                    key={bk.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 'var(--space-3)',
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span className="od-mono" style={{ fontWeight: 700 }}>{bk.bedCode}</span>
                        <span style={{ fontWeight: 600 }}>{bk.studentName}</span>
                        <StatusBadge status={bk.status} />
                      </div>
                      <p className="od-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {bk.rollNumber} · {bk.paymentRef} · ₹{bk.paidAmount.toLocaleString('en-IN')}
                      </p>
                    </div>

                    {(bk.status === 'pending_assignment' || bk.vacateRequested) && (
                      <Button size="xs" variant="primary" loading={busy} onClick={() => handleVerifyCheckin(bk)}>
                        {bk.vacateRequested ? <LogOut size={13} aria-hidden="true" /> : <UserCheck size={13} aria-hidden="true" />}
                        {bk.vacateRequested ? 'Approve Vacate' : 'Verify Check-In'}
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>

        {/* ── 4. Fines, Disputes & Alert Preferences ───────────────────────── */}
        <div className="od-dashboard-split">
          <Card>
            <CardHeader>
              <div>
                <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Receipt size={16} color="var(--brand-primary)" aria-hidden="true" />
                  Levy Fine / Misc Due
                </CardTitle>
                <CardDescription>Hostel-scoped due creation via POST /api/v1/dues</CardDescription>
              </div>
            </CardHeader>
            <CardBody>
              <form onSubmit={handleLevyFine} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {students.length > 0 && (
                  <Select
                    label="Resident Student"
                    value={fineForm.studentId}
                    onChange={(e) => setFineForm((p) => ({ ...p, studentId: e.target.value }))}
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.rollNumber}) · {s.bedCode || s.hostelName}
                      </option>
                    ))}
                  </Select>
                )}
                <div className="od-two-col">
                  <Select
                    label="Due Type"
                    value={fineForm.type}
                    onChange={(e) => setFineForm((p) => ({ ...p, type: e.target.value }))}
                  >
                    <option value="fine">Fine</option>
                    <option value="other">Other Assessment</option>
                    <option value="deposit">Caution Deposit</option>
                  </Select>
                  <Input
                    label="Amount (INR)"
                    type="number"
                    min="1"
                    mono
                    value={fineForm.amountInr}
                    onChange={(e) => setFineForm((p) => ({ ...p, amountInr: e.target.value }))}
                    required
                  />
                </div>
                <Input
                  label="Description"
                  value={fineForm.description}
                  onChange={(e) => setFineForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Late return curfew fine / room damage charge"
                  required
                />
                <Button type="submit" size="sm" loading={busy}>Levy Due</Button>
              </form>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <SlidersHorizontal size={16} color="var(--brand-primary)" aria-hidden="true" />
                  Dispute Resolution &amp; Grace Window
                </CardTitle>
                <CardDescription>Resolve open due disputes and configure late-return grace minutes</CardDescription>
              </div>
            </CardHeader>
            <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              <form onSubmit={handleRespondDispute} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <div className="od-two-col">
                  <Input
                    label="Disputed Due ID (UUID)"
                    value={disputeForm.dueId}
                    onChange={(e) => setDisputeForm((p) => ({ ...p, dueId: e.target.value }))}
                    placeholder="Due UUID"
                    mono
                  />
                  <Select
                    label="Resolution"
                    value={disputeForm.resolution}
                    onChange={(e) => setDisputeForm((p) => ({ ...p, resolution: e.target.value }))}
                  >
                    <option value="uphold">Uphold Original Amount</option>
                    <option value="adjust">Adjust Amount</option>
                    <option value="waive">Waive Due</option>
                  </Select>
                </div>
                {disputeForm.resolution === 'adjust' && (
                  <Input
                    label="Adjusted Amount (INR)"
                    type="number"
                    min="1"
                    mono
                    value={disputeForm.adjustedAmountInr}
                    onChange={(e) => setDisputeForm((p) => ({ ...p, adjustedAmountInr: e.target.value }))}
                  />
                )}
                <Input
                  label="Resolution Note"
                  value={disputeForm.response}
                  onChange={(e) => setDisputeForm((p) => ({ ...p, response: e.target.value }))}
                  placeholder="Partial waiver approved after review"
                />
                <Button type="submit" size="sm" variant="secondary" loading={busy}>
                  Resolve Dispute
                </Button>
              </form>

              <form
                onSubmit={handleSaveAlertPrefs}
                style={{
                  paddingTop: 'var(--space-3)',
                  borderTop: '1px solid var(--border-hairline)',
                  display: 'flex',
                  alignItems: 'flex-end',
                  gap: 'var(--space-3)',
                  flexWrap: 'wrap',
                }}
              >
                <Input
                  label="Late-Return Alert Grace (minutes)"
                  type="number"
                  min="0"
                  max="240"
                  mono
                  value={graceMinutes}
                  onChange={(e) => setGraceMinutes(e.target.value)}
                  style={{ flex: '1 1 180px' }}
                />
                <Button type="submit" size="sm" loading={busy}>Save Grace Window</Button>
              </form>
            </CardBody>
          </Card>
        </div>

        {/* ── 5. Warden Messaging Threads ─────────────────────────────────── */}
        <MessagingPanel
          user={user}
          studentsList={students}
          title="Resident Messaging Desk"
          description="Reply to student GatePass extension queries and fine disputes."
        />
      </div>
    </RoleShell>
  );
}
