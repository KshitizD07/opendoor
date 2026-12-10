import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  DoorOpen,
  BedDouble,
  Flag,
  Receipt,
} from 'lucide-react';
import RoleShell from '@/components/layout/RoleShell';
import PageHeader from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Input from '@/components/ui/Input';
import AlertBanner from '@/components/ui/AlertBanner';
import Spinner from '@/components/ui/Spinner';
import StatusBadge from '@/components/shared/StatusBadge';
import QRDisplay from '@/components/shared/QRDisplay';
import CountdownTimer from '@/components/shared/CountdownTimer';
import MessagingPanel from '@/components/shared/MessagingPanel';
import Table from '@/components/ui/Table/Table';
import TableRow from '@/components/ui/Table/TableRow';
import TableCell from '@/components/ui/Table/TableCell';
import useAuth from '@/hooks/useAuth';
import useSocket from '@/hooks/useSocket';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { executeRazorpayCheckout } from '@/lib/razorpay';
import { API, SOCKET_EVENTS } from '@/lib/constants';
import { INITIAL_GATEPASSES, STUDENT_DUES } from '@/lib/demoData';

const DEMO_AUDIT_LOGS = [
  {
    id: 'evt-1',
    event: 'GatePass Approved',
    reference: 'GP-2026-8812 · National City Library',
    timestamp: 'Today, 14:15 IST',
    actor: 'Dr. Sunita Sharma',
    status: 'approved',
  },
  {
    id: 'evt-2',
    event: 'Bed Allocation Confirmed',
    reference: 'Nilgiri Wing B · Bed B-204-A',
    timestamp: '09 Oct 2026, 11:30 IST',
    actor: 'Warden Check-In Desk',
    status: 'assigned',
  },
  {
    id: 'evt-3',
    event: 'Semester Fee Settled',
    reference: 'rzp_order_981a72c · ₹60,000',
    timestamp: '09 Oct 2026, 11:34 IST',
    actor: 'Razorpay Gateway',
    status: 'paid',
  },
];

export default function StudentDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { addToast } = useToast();
  const isLive = Boolean(user && !user.isDemo);
  const awaitingLiveRestore =
    authLoading && typeof window !== 'undefined' && localStorage.getItem('od_session_hint') === '1';

  const [currentBooking, setCurrentBooking] = useState(null);
  const [bookingHistory, setBookingHistory] = useState([]);
  const [payments, setPayments] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [dues, setDues] = useState(() => (isLive || awaitingLiveRestore ? [] : STUDENT_DUES));
  const [passes, setPasses] = useState(() => (isLive || awaitingLiveRestore ? [] : INITIAL_GATEPASSES));
  const [loadingData, setLoadingData] = useState(isLive || awaitingLiveRestore);
  const [loadError, setLoadError] = useState('');

  const [disputeTargetId, setDisputeTargetId] = useState(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadLiveStudentData = useCallback(async () => {
    if (!isLive) {
      if (!authLoading) {
        setDues(STUDENT_DUES);
        setPasses(INITIAL_GATEPASSES);
        setLoadingData(false);
        setLoadError('');
      }
      return;
    }

    setLoadingData(true);
    setLoadError('');
    try {
      const [bookingsRes, gpRes, duesRes, paymentsRes, notifRes] = await Promise.all([
        api.get(API.BOOKINGS.MINE).catch(() => null),
        api.get(API.GATEPASSES.MINE).catch(() => null),
        api.get(API.DUES.MINE).catch(() => null),
        api.get(API.PAYMENTS.MINE).catch(() => null),
        api.get(API.NOTIFICATIONS.BASE).catch(() => null),
      ]);

      if (!bookingsRes && !gpRes && !duesRes) {
        setLoadError('Unable to sync live student records from the server. Check your connection and retry.');
      }

      if (bookingsRes?.data) {
        setCurrentBooking(bookingsRes.data.currentBooking ?? null);
        setBookingHistory(bookingsRes.data.history ?? []);
      }

      const gpList = gpRes?.data?.gatepasses;
      if (Array.isArray(gpList)) {
        setPasses(
          gpList.map((g) => ({
            ...g,
            destination: g.destination || g.reason || 'Campus Exit',
            departureAt: g.expectedExitAt ? new Date(g.expectedExitAt).toLocaleString() : '—',
            expectedReturnAt:
              g.approvedReturnAt || g.expectedReturnAt
                ? new Date(g.approvedReturnAt || g.expectedReturnAt).toLocaleString()
                : '—',
            expiresAt: g.validUntil || g.expectedReturnAt || null,
          }))
        );
      }

      const duesList = duesRes?.data?.dues;
      if (Array.isArray(duesList)) {
        setDues(
          duesList.map((d) => ({
            id: d.id,
            title: d.description ?? d.type,
            amount: Math.round((d.amountPaise ?? 0) / 100),
            status: d.status,
            disputeStatus: d.disputeStatus ?? 'none',
            dueDate: d.dueDate ? String(d.dueDate).slice(0, 10) : '—',
            reference: d.disputeStatus && d.disputeStatus !== 'none' ? `Dispute: ${d.disputeStatus}` : d.type,
          }))
        );
      }

      const payList = paymentsRes?.data?.payments;
      if (Array.isArray(payList)) {
        setPayments(payList);
      }

      const notifList = notifRes?.data?.notifications ?? notifRes?.data?.items;
      if (Array.isArray(notifList)) {
        setNotifications(notifList);
      }
    } catch {
      setLoadError('Unable to sync live student records from the server.');
    } finally {
      setLoadingData(false);
    }
  }, [isLive, authLoading]);

  useEffect(() => {
    if (isLive) {
      setDues([]);
      setPasses([]);
    }
    loadLiveStudentData();
  }, [isLive, loadLiveStudentData]);

  useSocket(SOCKET_EVENTS.PAYMENT_STATUS, loadLiveStudentData);
  useSocket(SOCKET_EVENTS.GATEPASS_DECIDED, loadLiveStudentData);
  useSocket(SOCKET_EVENTS.EXTENSION_DECIDED, loadLiveStudentData);
  useSocket(SOCKET_EVENTS.NOTIFICATION_NEW, loadLiveStudentData);
  useSocket(SOCKET_EVENTS.BED_ASSIGNED, loadLiveStudentData);

  const activePass = passes[0] ?? null;
  const outstandingTotal = dues
    .filter((d) => d.status === 'pending')
    .reduce((acc, d) => acc + d.amount, 0);

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const activityRows = useMemo(() => {
    if (!isLive) return DEMO_AUDIT_LOGS;
    const rows = [];
    for (const b of bookingHistory) {
      rows.push({
        id: `bk-${b.id}`,
        event: `Bed Booking (${b.status.replace('_', ' ')})`,
        reference: `${b.hostelName || 'Hostel'} · ${b.bedCode || b.roomNumber || b.id.slice(0, 8)}`,
        timestamp: new Date(b.updatedAt || b.createdAt).toLocaleString(),
        sortAt: new Date(b.updatedAt || b.createdAt).getTime(),
        actor: 'Allocation Engine',
        status: b.status,
      });
    }
    for (const p of payments) {
      rows.push({
        id: `pay-${p.id}`,
        event: `Payment (${p.purpose?.replace('_', ' ') || 'fee'})`,
        reference: `${p.razorpayOrderId || p.id.slice(0, 8)} · ₹${Math.round((p.amountPaise || 0) / 100).toLocaleString('en-IN')}`,
        timestamp: new Date(p.createdAt).toLocaleString(),
        sortAt: new Date(p.createdAt).getTime(),
        actor: p.method || 'Razorpay',
        status: p.status === 'captured' ? 'paid' : p.status,
      });
    }
    for (const g of passes) {
      rows.push({
        id: `gp-${g.id}`,
        event: 'GatePass Request',
        reference: `${String(g.id).slice(0, 8)} · ${g.destination || g.reason}`,
        timestamp: g.createdAt ? new Date(g.createdAt).toLocaleString() : g.departureAt,
        sortAt: g.createdAt ? new Date(g.createdAt).getTime() : 0,
        actor: g.decidedBy ? 'Warden Office' : 'Student',
        status: g.status,
      });
    }
    for (const n of notifications.slice(0, 6)) {
      rows.push({
        id: `nt-${n.id}`,
        event: n.title,
        reference: n.body,
        timestamp: new Date(n.sentAt || n.createdAt).toLocaleString(),
        sortAt: new Date(n.sentAt || n.createdAt).getTime(),
        actor: 'System Notification',
        status: n.readAt ? 'verified' : 'active',
      });
    }
    return rows.sort((a, b) => (b.sortAt || 0) - (a.sortAt || 0)).slice(0, 12);
  }, [isLive, bookingHistory, payments, passes, notifications]);

  const handlePayDue = async (dueId) => {
    if (!isLive) {
      setDues((prev) =>
        prev.map((d) =>
          d.id === dueId
            ? { ...d, status: 'paid', reference: `rzp_demo_${Math.floor(1000 + Math.random() * 9000)}` }
            : d
        )
      );
      addToast('Payment reconciled in demo ledger. Receipt generated.', 'success');
      return;
    }

    setBusyId(dueId);
    try {
      await executeRazorpayCheckout({
        dueId,
        idempotencyKey: `due-${dueId}-${Date.now()}`,
        prefill: { name: user.fullName, email: user.email },
        description: 'Campus Due Settlement',
      });
      addToast('Payment captured and due marked paid.', 'success');
      await loadLiveStudentData();
    } catch (err) {
      addToast(err.message || 'Payment reconciliation failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitDispute = async (e) => {
    e.preventDefault();
    if (!disputeTargetId || disputeReason.trim().length < 5) {
      addToast('Enter at least 5 characters explaining the dispute.', 'warning');
      return;
    }

    if (!isLive) {
      setDues((prev) =>
        prev.map((d) =>
          d.id === disputeTargetId
            ? { ...d, disputeStatus: 'open', reference: 'Dispute: open' }
            : d
        )
      );
      setDisputeTargetId(null);
      setDisputeReason('');
      addToast('Dispute filed with warden (preview).', 'info');
      return;
    }

    setBusyId(disputeTargetId);
    try {
      await api.post(API.DUES.DISPUTE(disputeTargetId), { reason: disputeReason.trim() });
      setDisputeTargetId(null);
      setDisputeReason('');
      addToast('Dispute submitted to Warden office.', 'success');
      await loadLiveStudentData();
    } catch (err) {
      addToast(err.message || 'Could not submit dispute.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkNotificationRead = async (id) => {
    if (!isLive) return;
    try {
      await api.post(API.NOTIFICATIONS.MARK_READ(id));
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
    } catch {
      // Ignore quietly
    }
  };

  const bedDisplayCode = isLive
    ? currentBooking?.bedCode || user?.bedCode || 'UNASSIGNED'
    : 'B-204-A';
  const hostelDisplayName = isLive
    ? currentBooking?.hostelName || user?.hostelName || 'No Active Allocation'
    : 'Nilgiri Residence · Wing B';
  const bookingStatus = isLive ? currentBooking?.status || 'available' : 'assigned';

  return (
    <RoleShell allowedRole="student">
      <PageHeader
        kicker="Student Residential Overview"
        title={`Welcome, ${user?.fullName ?? 'Aarav Mehta'}`}
        subtitle={`${hostelDisplayName} · Roll ${user?.rollNumber ?? '2026CS0412'}`}
        action={
          <>
            <Link to="/student/beds" className="od-btn od-btn--secondary od-btn--sm">
              <BedDouble size={15} aria-hidden="true" />
              Bed Grid
            </Link>
            <Link to="/student/gatepass" className="od-btn od-btn--primary od-btn--sm">
              <DoorOpen size={15} aria-hidden="true" />
              Request GatePass
            </Link>
          </>
        }
      />

      <div className="od-workspace-pad">
        {loadError && (
          <AlertBanner
            variant="warning"
            action={
              <Button size="xs" variant="secondary" onClick={loadLiveStudentData} loading={loadingData}>
                Retry Sync
              </Button>
            }
          >
            {loadError}
          </AlertBanner>
        )}

        {/* ── 1. Room & Campus Presence Strip ─────────────────────────────── */}
        <Card>
          <CardBody>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 'var(--space-5)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                <div
                  style={{
                    minWidth: '72px',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--bg-subtle)',
                    border: '1px solid var(--border-hairline)',
                    textAlign: 'center',
                  }}
                >
                  <span className="od-label-caps" style={{ display: 'block' }}>BED</span>
                  <span className="od-mono" style={{ fontSize: 'var(--text-heading-md)', fontWeight: 700 }}>
                    {bedDisplayCode}
                  </span>
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <h2 className="od-heading-md">{hostelDisplayName}</h2>
                    <StatusBadge status={bookingStatus} size="sm" />
                  </div>
                  <p
                    style={{
                      marginTop: '6px',
                      fontSize: 'var(--text-body-sm)',
                      color: bookingStatus === 'assigned' ? 'var(--state-success-fg)' : 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontWeight: 600,
                    }}
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
                    {bookingStatus === 'assigned'
                      ? 'Physical check-in verified by Warden Office'
                      : bookingStatus === 'pending_assignment'
                        ? 'Payment captured · Report to hostel desk for check-in'
                        : bookingStatus === 'soft_locked'
                          ? '10-minute bed lock active · Complete payment in Bed Grid'
                          : 'Select a bed in the Bed & Room Grid to begin allotment'}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-6)', flexWrap: 'wrap' }}>
                <div>
                  <span className="od-label-caps">Campus Presence</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                    <span
                      className="od-live-dot"
                      style={{
                        backgroundColor: activePass?.status === 'active' ? 'var(--state-info-fg)' : 'var(--state-success-fg)',
                      }}
                    />
                    <span style={{ fontWeight: 600 }}>
                      {activePass?.status === 'active' ? 'Out of Campus (Pass Active)' : 'Currently On Campus'}
                    </span>
                  </div>
                  <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                    {unreadCount} unread notifications
                  </p>
                </div>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* ── 2. Active GatePass & Dues Ledger Split ──────────────────────── */}
        <div className="od-dashboard-split">
          <Card>
            <CardHeader>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <CardTitle>
                    {loadingData && !activePass ? 'Loading GatePass…' : activePass ? 'Latest GatePass' : 'No GatePasses Yet'}
                  </CardTitle>
                  {activePass && <StatusBadge status={activePass.status} />}
                </div>
                {activePass && (
                  <CardDescription>
                    Pass <span className="od-mono">{String(activePass.id).slice(0, 14)}</span> · Signed Offline JWT
                  </CardDescription>
                )}
              </div>
              <Link to="/student/gatepass" className="od-btn od-btn--ghost od-btn--xs">
                Manage Pass <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </CardHeader>

            <CardBody>
              {loadingData && !activePass ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--text-secondary)', fontSize: 'var(--text-body-sm)' }}>
                  <Spinner size="sm" />
                  <span>Syncing active GatePasses…</span>
                </div>
              ) : activePass ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-5)', alignItems: 'flex-start' }}>
                  <QRDisplay value={activePass.qrJti || activePass.id} label={activePass.qrJti} size="sm" />

                  <div style={{ flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    <div>
                      <span className="od-label-caps">Destination &amp; Purpose</span>
                      <p style={{ fontWeight: 600, marginTop: '2px' }}>{activePass.destination}</p>
                    </div>

                    <div className="od-two-col">
                      <div>
                        <span className="od-label-caps">Departure</span>
                        <p className="od-mono" style={{ fontSize: 'var(--text-body-sm)', marginTop: '2px' }}>
                          {activePass.departureAt}
                        </p>
                      </div>
                      <div>
                        <span className="od-label-caps">Curfew Return</span>
                        <p
                          className="od-mono"
                          style={{
                            fontSize: 'var(--text-body-sm)',
                            fontWeight: 600,
                            color: 'var(--brand-accent)',
                            marginTop: '2px',
                          }}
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
                          backgroundColor: 'var(--bg-subtle)',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-hairline)',
                        }}
                      >
                        <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Clock size={14} aria-hidden="true" />
                          Validity remaining
                        </span>
                        <CountdownTimer expiresAt={activePass.expiresAt} />
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-body-sm)' }}>
                  Submit a GatePass request whenever exiting campus outside pass-free hours.
                </p>
              )}
            </CardBody>
          </Card>

          {/* Dues & Financial Ledger */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Semester Dues &amp; Disputes</CardTitle>
                <CardDescription>Tabular INR Ledger · Razorpay Checkout &amp; Fine Disputes</CardDescription>
              </div>
              <Badge variant={outstandingTotal === 0 ? 'success' : 'warning'} dot>
                {outstandingTotal === 0 ? 'All Settled' : `₹${outstandingTotal.toLocaleString('en-IN')} Due`}
              </Badge>
            </CardHeader>

            <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {loadingData && dues.length === 0 ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', color: 'var(--text-secondary)', fontSize: 'var(--text-body-sm)' }}>
                  <Spinner size="sm" />
                  <span>Loading semester dues ledger…</span>
                </div>
              ) : dues.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-body-sm)' }}>
                  No dues or fines recorded on your account.
                </p>
              ) : (
                dues.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-hairline)',
                      backgroundColor: item.status === 'paid' || item.status === 'waived' ? 'var(--bg-surface)' : 'var(--brand-accent-tint)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontSize: 'var(--text-body-sm)', fontWeight: 600 }}>{item.title}</p>
                        <p className="od-mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          {item.reference} · Due {item.dueDate}
                        </p>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <span className="od-mono" style={{ fontWeight: 700 }}>
                          ₹{item.amount.toLocaleString('en-IN')}
                        </span>
                        {item.status !== 'pending' ? (
                          <StatusBadge status={item.status} size="sm" />
                        ) : (
                          <>
                            <Button
                              size="xs"
                              variant="accent"
                              loading={busyId === item.id}
                              onClick={() => handlePayDue(item.id)}
                            >
                              <CreditCard size={12} aria-hidden="true" />
                              Pay
                            </Button>
                            {item.disputeStatus !== 'open' && (
                              <Button
                                size="xs"
                                variant="secondary"
                                onClick={() => setDisputeTargetId((cur) => (cur === item.id ? null : item.id))}
                              >
                                <Flag size={12} aria-hidden="true" />
                                Dispute
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {disputeTargetId === item.id && (
                      <form onSubmit={handleSubmitDispute} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '6px' }}>
                        <Input
                          label="Dispute Reason"
                          value={disputeReason}
                          onChange={(e) => setDisputeReason(e.target.value)}
                          placeholder="Explain why this fine or charge should be reviewed"
                          style={{ flex: '1 1 220px' }}
                        />
                        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px' }}>
                          <Button type="submit" size="xs" loading={busyId === item.id}>Submit</Button>
                          <Button type="button" size="xs" variant="secondary" onClick={() => setDisputeTargetId(null)}>Cancel</Button>
                        </div>
                      </form>
                    )}
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>

        {/* ── 3. Receipts & Notifications Split ───────────────────────────── */}
        {isLive && (
          <div className="od-dashboard-split">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Receipt size={16} color="var(--brand-primary)" aria-hidden="true" />
                    Payment Receipts
                  </CardTitle>
                  <CardDescription>Captured Razorpay transactions</CardDescription>
                </div>
              </CardHeader>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {payments.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-body-sm)' }}>No payment receipts yet.</p>
                ) : (
                  payments.map((p) => (
                    <div
                      key={p.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div>
                        <p className="od-mono" style={{ fontSize: '12px', fontWeight: 600 }}>
                          {p.razorpayOrderId} · ₹{Math.round((p.amountPaise || 0) / 100).toLocaleString('en-IN')}
                        </p>
                        <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {p.purpose?.replace('_', ' ')} · {p.receiptUrl || 'Receipt pending'}
                        </p>
                      </div>
                      <StatusBadge status={p.status === 'captured' ? 'paid' : p.status} />
                    </div>
                  ))
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Bell size={16} color="var(--brand-primary)" aria-hidden="true" />
                    Campus Notifications
                  </CardTitle>
                  <CardDescription>Click an unread item to mark it read</CardDescription>
                </div>
                <Badge variant={unreadCount > 0 ? 'warning' : 'neutral'}>{unreadCount} Unread</Badge>
              </CardHeader>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {notifications.length === 0 ? (
                  <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-body-sm)' }}>All caught up.</p>
                ) : (
                  notifications.slice(0, 5).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => !n.readAt && handleMarkNotificationRead(n.id)}
                      style={{
                        textAlign: 'left',
                        padding: '8px 12px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-hairline)',
                        backgroundColor: n.readAt ? 'var(--bg-surface)' : 'var(--brand-primary-tint)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span style={{ fontWeight: 600, fontSize: 'var(--text-body-sm)' }}>{n.title}</span>
                        <span className="od-mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                          {n.readAt ? 'Read' : 'Unread'}
                        </span>
                      </div>
                      <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{n.body}</p>
                    </button>
                  ))
                )}
              </CardBody>
            </Card>
          </div>
        )}

        {/* ── 4. In-App Warden Messaging Desk ─────────────────────────────── */}
        <MessagingPanel user={user} />

        {/* ── 5. Residential Activity Audit Table ─────────────────────────── */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Residential Audit Trail</CardTitle>
              <CardDescription>
                Chronological ledger of allocations, gate passes, notifications, and fee settlements.
              </CardDescription>
            </div>
          </CardHeader>
          <Table
            headers={['Event', 'Reference', 'Timestamp', 'Authorized By', 'Status']}
            caption="Student residential activity ledger"
          >
            {activityRows.map((row) => (
              <TableRow key={row.id}>
                <TableCell style={{ fontWeight: 600 }}>{row.event}</TableCell>
                <TableCell mono muted>{row.reference}</TableCell>
                <TableCell mono nowrap muted>{row.timestamp}</TableCell>
                <TableCell muted>{row.actor}</TableCell>
                <TableCell>
                  <StatusBadge status={row.status} />
                </TableCell>
              </TableRow>
            ))}
          </Table>
        </Card>
      </div>
    </RoleShell>
  );
}
