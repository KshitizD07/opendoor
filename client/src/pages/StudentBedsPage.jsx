import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BedDouble,
  Lock,
  CheckCircle2,
  Ban,
  Clock,
  ShieldCheck,
  RefreshCw,
  ArrowLeftRight,
  LogOut,
  PlusCircle,
} from 'lucide-react';
import RoleShell from '@/components/layout/RoleShell';
import PageHeader from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Input from '@/components/ui/Input';
import StatusBadge from '@/components/shared/StatusBadge';
import CountdownTimer from '@/components/shared/CountdownTimer';
import ConfirmDialog from '@/components/shared/ConfirmDialog';
import AlertBanner from '@/components/ui/AlertBanner';
import EmptyState from '@/components/ui/EmptyState';
import { ShutterLoader } from '@/components/motion';
import useAuth from '@/hooks/useAuth';
import useSocket, { useGridRoomSubscription } from '@/hooks/useSocket';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { executeRazorpayCheckout } from '@/lib/razorpay';
import { API, SOCKET_EVENTS } from '@/lib/constants';
import { HOSTEL_BLOCKS, INITIAL_ROOMS } from '@/lib/demoData';
import { cn } from '@/lib/cn';

function mapLiveHostel(h, idx) {
  const nameLower = String(h.name || '').toLowerCase();
  const blueprint =
    HOSTEL_BLOCKS.find((b) => nameLower.includes(b.id.split('-')[0])) ??
    HOSTEL_BLOCKS[idx % HOSTEL_BLOCKS.length];
  return {
    id: h.id,
    name: h.address ? `${h.name} · ${h.address.split(',')[0]}` : h.name,
    code: h.name?.toUpperCase().slice(0, 6) || blueprint.code,
    floors: Array.isArray(h.floors) && h.floors.length ? h.floors : blueprint.floors,
    warden: h.wardenName || blueprint.warden,
    curfew: blueprint.curfew,
    feePerSem: blueprint.feePerSem,
    capacity: h.capacity ?? blueprint.capacity,
    occupied: h.occupied ?? blueprint.occupied,
  };
}

export default function StudentBedsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialHostelParam = searchParams.get('hostel');
  const initialRoomParam = searchParams.get('room');

  const { user, loading: authLoading } = useAuth();
  const { addToast } = useToast();
  const isLive = Boolean(user && !user.isDemo);
  const awaitingLiveRestore =
    authLoading && typeof window !== 'undefined' && localStorage.getItem('od_session_hint') === '1';

  const [hostels, setHostels] = useState(HOSTEL_BLOCKS);
  const [hostelId, setHostelId] = useState(initialHostelParam || HOSTEL_BLOCKS[0].id);
  const [floorObjects, setFloorObjects] = useState([]);
  const [floorFilter, setFloorFilter] = useState('all');
  const [rooms, setRooms] = useState(() => (isLive || awaitingLiveRestore ? [] : INITIAL_ROOMS));
  const [selectedBedId, setSelectedBedId] = useState(() =>
    isLive || awaitingLiveRestore ? null : 'b-201-b'
  );

  const [currentRound, setCurrentRound] = useState(null);
  const [myBooking, setMyBooking] = useState(null);
  const [roommatePreference, setRoommatePreference] = useState('');
  const [vacateReason, setVacateReason] = useState('');
  const [lastReceiptUrl, setLastReceiptUrl] = useState(null);
  const [loading, setLoading] = useState(isLive || awaitingLiveRestore);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null);
  const [arrivalDismissed, setArrivalDismissed] = useState(false);

  // Demo mode hold state
  const [demoLockBedId, setDemoLockBedId] = useState(null);
  const [demoExtendedOnce, setDemoExtendedOnce] = useState(false);

  const activeHostel = hostels.find((h) => h.id === hostelId) ?? hostels[0];

  // Resolve floorId for socket grid subscription
  const activeFloorId = useMemo(() => {
    if (!floorObjects.length) return null;
    if (floorFilter === 'all') return floorObjects[0]?.id ?? null;
    return floorObjects.find((f) => String(f.floorNumber) === String(floorFilter))?.id ?? floorObjects[0]?.id ?? null;
  }, [floorObjects, floorFilter]);

  useGridRoomSubscription(isLive ? hostelId : null, isLive ? activeFloorId : null);

  const loadAvailability = useCallback(
    async (targetHostelId, targetFloorId) => {
      if (!isLive || !targetHostelId) return;
      try {
        const params = new URLSearchParams({ hostelId: targetHostelId });
        if (targetFloorId) params.set('floorId', targetFloorId);
        const res = await api.get(`${API.BEDS.AVAILABILITY}?${params.toString()}`);
        const payload = res?.data ?? {};
        if (Array.isArray(payload.floors)) {
          setFloorObjects(payload.floors);
        }
        const fetchedRooms = (payload.rooms ?? []).map((r) => ({
          id: r.id,
          hostelId: r.hostelId,
          floor: r.floorNumber,
          floorId: r.floorId,
          roomNumber: r.roomNumber,
          type: r.type,
          beds: (r.beds ?? []).map((b) => ({
            id: b.id,
            roomId: r.id,
            hostelId: r.hostelId,
            code: b.code || `${r.roomNumber}-${b.label}`,
            roomNumber: r.roomNumber,
            status: b.status,
            currentBookingId: b.currentBookingId,
            lockExpiresAt: b.lockExpiresAt,
            lockedBy: b.lockedByRoll || null,
            occupant: b.occupantName || null,
            price: Math.round((b.amountPaise ?? (activeHostel.feePerSem * 100)) / 100),
          })),
        }));
        setRooms(fetchedRooms);

        // Preselect bed matching ?room= or first available bed
        setSelectedBedId((prev) => {
          const all = fetchedRooms.flatMap((rm) => rm.beds);
          if (initialRoomParam) {
            const byRoom =
              all.find((b) => b.roomNumber?.toLowerCase() === initialRoomParam.toLowerCase() && b.status === 'available') ||
              all.find((b) => b.roomNumber?.toLowerCase() === initialRoomParam.toLowerCase());
            if (byRoom) return byRoom.id;
          }
          if (prev && all.some((b) => b.id === prev)) return prev;
          return (all.find((b) => b.status === 'available') ?? all[0])?.id ?? null;
        });
      } catch {
        // Keep existing state gracefully
      }
    },
    [isLive, activeHostel.feePerSem, initialRoomParam]
  );

  const loadLiveBootstrap = useCallback(async () => {
    if (!isLive) return;
    setLoading(true);
    try {
      const [hostelsRes, roundRes, mineRes] = await Promise.all([
        api.get(API.HOSTELS.BASE).catch(() => null),
        api.get(API.BOOKINGS.ROUNDS).catch(() => null),
        api.get(API.BOOKINGS.MINE).catch(() => null),
      ]);

      const rawHostels = Array.isArray(hostelsRes?.data) ? hostelsRes.data : [];
      if (rawHostels.length) {
        const mappedHostels = rawHostels.map(mapLiveHostel);
        setHostels(mappedHostels);
        let chosen = mappedHostels[0].id;
        if (initialHostelParam) {
          const match = mappedHostels.find(
            (h) =>
              h.id === initialHostelParam ||
              h.name.toLowerCase().includes(initialHostelParam.split('-')[0].toLowerCase())
          );
          if (match) chosen = match.id;
        }
        setHostelId(chosen);
        await loadAvailability(chosen);
      }

      setCurrentRound(roundRes?.data?.round ?? null);
      setMyBooking(mineRes?.data?.currentBooking ?? null);
    } finally {
      setLoading(false);
    }
  }, [isLive, initialHostelParam, loadAvailability]);

  useEffect(() => {
    if (isLive) {
      setRooms([]);
      loadLiveBootstrap();
    } else if (!authLoading) {
      setRooms((prev) => (prev.length ? prev : INITIAL_ROOMS));
      setSelectedBedId((prev) => prev ?? 'b-201-b');
    }
  }, [isLive, authLoading, loadLiveBootstrap]);

  useEffect(() => {
    if (isLive || authLoading) return;
    if (initialHostelParam && HOSTEL_BLOCKS.some((h) => h.id === initialHostelParam)) {
      setHostelId(initialHostelParam);
    }
    if (initialRoomParam) {
      const matchRoom = INITIAL_ROOMS.find(
        (r) => r.roomNumber.toLowerCase() === initialRoomParam.toLowerCase()
      );
      if (matchRoom) {
        setHostelId(matchRoom.hostelId);
        setSelectedBedId(matchRoom.beds[0]?.id ?? 'b-201-b');
      }
    }
  }, [isLive, authLoading, initialHostelParam, initialRoomParam]);

  // Real-time Socket.io bed updates
  const handleBedLockSocket = useCallback(
    (evt) => {
      if (!evt?.bedId) return;
      setRooms((prev) =>
        prev.map((r) => ({
          ...r,
          beds: r.beds.map((b) =>
            b.id === evt.bedId
              ? { ...b, status: evt.status || 'soft_locked', lockExpiresAt: evt.lockExpiresAt || b.lockExpiresAt }
              : b
          ),
        }))
      );
    },
    []
  );

  const handleBedUnlockSocket = useCallback((evt) => {
    if (!evt?.bedId) return;
    setRooms((prev) =>
      prev.map((r) => ({
        ...r,
        beds: r.beds.map((b) =>
          b.id === evt.bedId ? { ...b, status: 'available', lockExpiresAt: null, lockedBy: null } : b
        ),
      }))
    );
  }, []);

  const handleBedAssignedSocket = useCallback(
    (evt) => {
      if (!evt?.bedId) return;
      setRooms((prev) =>
        prev.map((r) => ({
          ...r,
          beds: r.beds.map((b) =>
            b.id === evt.bedId ? { ...b, status: 'assigned', lockExpiresAt: null } : b
          ),
        }))
      );
      if (isLive) loadLiveBootstrap();
    },
    [isLive, loadLiveBootstrap]
  );

  const handleGridInvalidate = useCallback(() => {
    if (isLive && hostelId) loadAvailability(hostelId);
  }, [isLive, hostelId, loadAvailability]);

  const handleLockExpire = useCallback(() => {
    if (isLive) {
      loadLiveBootstrap();
    } else if (demoLockBedId) {
      setRooms((prev) =>
        prev.map((room) => ({
          ...room,
          beds: room.beds.map((b) =>
            b.id === demoLockBedId && b.status === 'soft_locked'
              ? { ...b, status: 'available', lockExpiresAt: undefined, lockedBy: undefined }
              : b
          ),
        }))
      );
      setDemoLockBedId(null);
    }
  }, [isLive, loadLiveBootstrap, demoLockBedId]);

  useSocket(SOCKET_EVENTS.BED_LOCK, handleBedLockSocket);
  useSocket(SOCKET_EVENTS.BED_UNLOCK, handleBedUnlockSocket);
  useSocket(SOCKET_EVENTS.BED_ASSIGNED, handleBedAssignedSocket);
  useSocket(SOCKET_EVENTS.GRID_INVALIDATE, handleGridInvalidate);
  useSocket(SOCKET_EVENTS.PAYMENT_STATUS, handleGridInvalidate);

  const filteredRooms = useMemo(() => {
    return rooms.filter(
      (r) =>
        r.hostelId === hostelId &&
        (floorFilter === 'all' || String(r.floor) === String(floorFilter))
    );
  }, [rooms, hostelId, floorFilter]);

  const allBeds = useMemo(() => rooms.flatMap((r) => r.beds), [rooms]);
  const selectedBed = allBeds.find((b) => b.id === selectedBedId) ?? null;

  const myHeldBedId = isLive
    ? (myBooking && ['soft_locked', 'payment_pending'].includes(myBooking.status) ? myBooking.bedId : null)
    : demoLockBedId;

  const myLockedBed = allBeds.find((b) => b.id === myHeldBedId) ?? (isLive && myHeldBedId ? {
    id: myBooking.bedId,
    code: myBooking.bedCode || myBooking.roomNumber || 'Held Bed',
    lockExpiresAt: myBooking.lockExpiresAt,
    price: Math.round((myBooking.feeAmountPaise ?? activeHostel.feePerSem * 100) / 100),
  } : null);

  const stats = useMemo(() => {
    const hostelBeds = rooms.filter((r) => r.hostelId === hostelId).flatMap((r) => r.beds);
    return {
      available: hostelBeds.filter((b) => b.status === 'available').length,
      locked: hostelBeds.filter((b) => b.status === 'soft_locked' || b.status === 'payment_pending').length,
      assigned: hostelBeds.filter((b) => b.status === 'assigned' || b.status === 'pending_assignment').length,
    };
  }, [rooms, hostelId]);

  const handleSelectHostel = async (id) => {
    setHostelId(id);
    setFloorFilter('all');
    if (isLive) {
      await loadAvailability(id);
    } else {
      const firstAvailable = rooms
        .filter((r) => r.hostelId === id)
        .flatMap((r) => r.beds)
        .find((b) => b.status === 'available');
      if (firstAvailable) setSelectedBedId(firstAvailable.id);
    }
  };

  const handleLockBed = async (bed) => {
    if (!isLive) {
      if (demoLockBedId && demoLockBedId !== bed.id) {
        addToast('Release your current 10-minute hold before locking another bed.', 'warning');
        return;
      }
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      setRooms((prev) =>
        prev.map((room) => ({
          ...room,
          beds: room.beds.map((b) =>
            b.id === bed.id
              ? { ...b, status: 'soft_locked', lockExpiresAt: expiresAt, lockedBy: 'YOU (2026CS0412)' }
              : b
          ),
        }))
      );
      setDemoLockBedId(bed.id);
      setDemoExtendedOnce(false);
      setSelectedBedId(bed.id);
      addToast(`Bed ${bed.code} held for 10:00 via partial-index lock.`, 'success');
      return;
    }

    setActionLoading(true);
    try {
      const res = await api.post(API.BOOKINGS.BASE, {
        bedId: bed.id,
        ...(roommatePreference.trim() ? { roommatePreference: roommatePreference.trim() } : {}),
      });
      setMyBooking(res?.data?.booking ?? null);
      setLastReceiptUrl(null);
      addToast(`Bed ${bed.code} soft-locked for 10 minutes.`, 'success');
      await loadAvailability(hostelId);
    } catch (err) {
      addToast(err.message || 'Could not lock bed (may already be held).', err.status === 409 ? 'warning' : 'error');
      await loadAvailability(hostelId);
    } finally {
      setActionLoading(false);
    }
  };

  const handleExtendHold = async () => {
    if (!isLive) {
      if (demoExtendedOnce) return;
      const nextExpiry = new Date(Date.now() + 20 * 60 * 1000).toISOString();
      setRooms((prev) =>
        prev.map((r) => ({
          ...r,
          beds: r.beds.map((b) => (b.id === demoLockBedId ? { ...b, lockExpiresAt: nextExpiry } : b)),
        }))
      );
      setDemoExtendedOnce(true);
      addToast('Hold extended by +10 minutes (one-time extension used).', 'info');
      return;
    }
    if (!myBooking?.id) return;
    setActionLoading(true);
    try {
      const res = await api.post(API.BOOKINGS.EXTEND_LOCK(myBooking.id));
      setMyBooking(res?.data?.booking ?? myBooking);
      addToast('Lock extended by +10 minutes (single extension used).', 'success');
      await loadAvailability(hostelId);
    } catch (err) {
      addToast(err.message || 'Could not extend hold.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReleaseHold = async (bedId) => {
    if (!isLive) {
      setRooms((prev) =>
        prev.map((room) => ({
          ...room,
          beds: room.beds.map((b) =>
            b.id === bedId ? { ...b, status: 'available', lockExpiresAt: undefined, lockedBy: undefined } : b
          ),
        }))
      );
      if (demoLockBedId === bedId) setDemoLockBedId(null);
      addToast('Hold released. Bed is available again.', 'info');
      return;
    }
    if (!myBooking?.id) return;
    setActionLoading(true);
    try {
      await api.delete(API.BOOKINGS.RELEASE(myBooking.id));
      setMyBooking(null);
      addToast('Hold released and bed returned to pool.', 'info');
      await loadAvailability(hostelId);
    } catch (err) {
      addToast(err.message || 'Could not release hold.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmAllocation = async (bed) => {
    if (!isLive) {
      setRooms((prev) =>
        prev.map((room) => ({
          ...room,
          beds: room.beds.map((b) =>
            b.id === bed.id
              ? { ...b, status: 'pending_assignment', lockExpiresAt: undefined, occupant: 'Aarav Mehta' }
              : b
          ),
        }))
      );
      setDemoLockBedId(null);
      addToast('Fee authorized! Booking queued for Warden physical check-in.', 'success');
      return;
    }
    if (!myBooking?.id) return;
    setActionLoading(true);
    try {
      const data = await executeRazorpayCheckout({
        bookingId: myBooking.id,
        idempotencyKey: `bk-${myBooking.id}-${Date.now()}`,
        prefill: { name: user.fullName, email: user.email },
        description: `Hostel Allotment · ${bed.code}`,
      });
      setLastReceiptUrl(data?.payment?.receiptUrl ?? null);
      addToast('Payment captured! Booking queued for Warden physical check-in.', 'success');
      await loadLiveBootstrap();
    } catch (err) {
      addToast(err.message || 'Payment verification failed.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleChangeBed = async (newBed) => {
    if (!isLive || !myBooking?.id) return;
    setActionLoading(true);
    try {
      const res = await api.post(API.BOOKINGS.CHANGE_BED(myBooking.id), { newBedId: newBed.id });
      setMyBooking(res?.data?.booking ?? null);
      addToast(`Swapped bed to ${newBed.code}.`, 'success');
      await loadAvailability(hostelId);
    } catch (err) {
      addToast(err.message || 'Bed change failed.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleVacateBooking = async () => {
    if (!isLive || !myBooking?.id) return;
    setActionLoading(true);
    try {
      await api.post(API.BOOKINGS.VACATE(myBooking.id), {
        reason: vacateReason.trim() || 'Semester completion / room vacate request',
      });
      setVacateReason('');
      addToast('Vacate request submitted for Warden approval.', 'info');
      await loadLiveBootstrap();
    } catch (err) {
      addToast(err.message || 'Unable to submit vacate request.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmedAction = async () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'release') {
      await handleReleaseHold(confirmAction.bedId);
    } else if (confirmAction.type === 'vacate') {
      await handleVacateBooking();
    }
    setConfirmAction(null);
  };

  const isRoomChangeWindow = currentRound?.type === 'room_change';
  const showArrivalBanner = Boolean((initialHostelParam || initialRoomParam) && !arrivalDismissed);

  return (
    <RoleShell allowedRole={['student', 'warden']}>
      <PageHeader
        kicker="Concurrency-Safe Allocation"
        title="Bed & Room Grid"
        subtitle={
          currentRound
            ? `Active Round: ${currentRound.name} (${currentRound.type.replace('_', ' ')})`
            : 'Select an available bed cell to initiate an exclusive 10-minute soft lock.'
        }
        action={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Badge variant="success" dot>{stats.available} Available</Badge>
            <Badge variant="warning" dot>{stats.locked} Soft Locked</Badge>
            <Badge variant="neutral" dot>{stats.assigned} Occupied</Badge>
            {isLive && (
              <Button size="xs" variant="secondary" onClick={loadLiveBootstrap} loading={loading}>
                <RefreshCw size={12} aria-hidden="true" />
                Sync
              </Button>
            )}
          </div>
        }
      />

      <div className="od-workspace-pad">
        {showArrivalBanner && (
          <AlertBanner
            variant="info"
            title="Arrived from Campus Wing Explorer"
            action={
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  setArrivalDismissed(true);
                  setSearchParams({}, { replace: true });
                }}
              >
                Clear Arrival Focus
              </Button>
            }
          >
            Focused on{' '}
            <strong className="od-mono">{activeHostel.name.split('·')[0].trim()}</strong>
            {initialRoomParam ? (
              <>
                {' '}· Room <strong className="od-mono">{initialRoomParam}</strong>
              </>
            ) : null}
            . Select an available bed cell below to start your 10-minute allocation hold.
          </AlertBanner>
        )}

        {/* ── Filter Controls ──────────────────────────────────────────────── */}
        <div className="od-bed-controls">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
            <span className="od-label-caps" style={{ marginRight: '4px' }}>Hostel Wing:</span>
            {hostels.map((wing) => {
              const active = wing.id === hostelId;
              return (
                <Button
                  key={wing.id}
                  size="sm"
                  variant={active ? 'primary' : 'secondary'}
                  onClick={() => handleSelectHostel(wing.id)}
                >
                  <span className="od-mono">{wing.code}</span>
                  <span>{wing.name.split('·')[0].trim()}</span>
                </Button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <span className="od-label-caps" style={{ marginRight: '4px' }}>Floor:</span>
            <Button
              size="xs"
              variant={floorFilter === 'all' ? 'ink' : 'secondary'}
              onClick={() => setFloorFilter('all')}
            >
              All
            </Button>
            {activeHostel.floors.map((fl) => (
              <Button
                key={fl}
                size="xs"
                variant={String(floorFilter) === String(fl) ? 'ink' : 'secondary'}
                onClick={() => setFloorFilter(String(fl))}
              >
                Fl {fl}
              </Button>
            ))}
          </div>
        </div>

        {/* ── Grid + Selection / Lock Drawer ───────────────────────────────── */}
        <div className="od-dashboard-split">
          <div>
            {loading && filteredRooms.length === 0 ? (
              <ShutterLoader label="Synchronizing live bed & room availability…" rows={4} />
            ) : filteredRooms.length === 0 ? (
              <Card>
                <EmptyState
                  icon={<BedDouble size={28} />}
                  title="No rooms match this floor filter"
                  description="Switch to All Floors or choose another wing to inspect open beds."
                  action={
                    <Button size="sm" variant="secondary" onClick={() => setFloorFilter('all')}>
                      Show All Floors
                    </Button>
                  }
                />
              </Card>
            ) : (
              <div className="od-room-grid">
                {filteredRooms.map((room) => (
                  <Card key={room.id}>
                    <CardHeader style={{ padding: '14px 16px' }}>
                      <div>
                        <CardTitle className="od-mono">{room.roomNumber}</CardTitle>
                        <CardDescription>{room.type} · Floor {room.floor}</CardDescription>
                      </div>
                      <Badge variant="neutral" size="sm">
                        {room.beds.filter((b) => b.status === 'available').length}/{room.beds.length} Open
                      </Badge>
                    </CardHeader>

                    <CardBody style={{ padding: '14px 16px' }}>
                      <div className="od-bed-list">
                        {room.beds.map((bed) => {
                          const isSelected = bed.id === selectedBedId;
                          const isMine = bed.id === myHeldBedId || (myBooking?.bedId === bed.id && myBooking?.status === 'assigned');
                          const isAvailable = bed.status === 'available';
                          const isLocked = bed.status === 'soft_locked' || bed.status === 'payment_pending';
                          const isPending = bed.status === 'pending_assignment';
                          const isAssigned = bed.status === 'assigned';
                          const isBlocked = bed.status === 'blocked';

                          return (
                            <button
                              key={bed.id}
                              type="button"
                              onClick={() => setSelectedBedId(bed.id)}
                              className={cn(
                                'od-bed-btn',
                                isAvailable && 'od-bed-btn--available',
                                isSelected && 'od-bed-btn--selected',
                                (isLocked || isPending) && 'od-bed-btn--locked',
                                isAssigned && 'od-bed-btn--assigned',
                                isBlocked && 'od-bed-btn--blocked'
                              )}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                                {isSelected ? (
                                  <CheckCircle2 size={16} color="var(--brand-primary)" aria-hidden="true" />
                                ) : isLocked || isPending ? (
                                  <Lock size={15} color="var(--state-warning-fg)" aria-hidden="true" />
                                ) : isBlocked ? (
                                  <Ban size={15} color="var(--state-danger-fg)" aria-hidden="true" />
                                ) : (
                                  <BedDouble size={16} color="var(--text-secondary)" aria-hidden="true" />
                                )}

                                <div style={{ minWidth: 0 }}>
                                  <div className="od-mono" style={{ fontWeight: 700, fontSize: 'var(--text-body-sm)' }}>
                                    {bed.code}
                                  </div>
                                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                                    {isMine
                                      ? 'Your active booking'
                                      : isLocked
                                        ? `Held${bed.lockedBy ? ` by ${bed.lockedBy}` : ''}`
                                        : isPending
                                          ? 'Awaiting Warden Check-in'
                                          : isAssigned
                                            ? bed.occupant || 'Assigned'
                                            : isBlocked
                                              ? 'Maintenance Hold'
                                              : 'Available to lock'}
                                  </div>
                                </div>
                              </div>

                              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                <div className="od-mono" style={{ fontWeight: 600, fontSize: 'var(--text-body-sm)' }}>
                                  ₹{(bed.price ?? activeHostel.feePerSem).toLocaleString('en-IN')}
                                </div>
                                {isLocked && bed.lockExpiresAt && (
                                  <CountdownTimer expiresAt={bed.lockExpiresAt} onExpire={handleLockExpire} />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Lock / Allocation Inspector Drawer */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
            <Card elevated className="od-drawer-card-transition">
              <CardHeader>
                <div>
                  <p className="od-label-caps" style={{ color: 'var(--brand-primary)', marginBottom: '4px' }}>
                    Allocation Hold Drawer
                  </p>
                  <CardTitle className="od-mono">
                    {selectedBed ? `Bed ${selectedBed.code}` : 'Select a Bed'}
                  </CardTitle>
                  <CardDescription>
                    {activeHostel.name} · Warden {activeHostel.warden}
                  </CardDescription>
                </div>
                {selectedBed && <StatusBadge status={selectedBed.status} size="md" />}
              </CardHeader>

              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {myLockedBed && (
                  <div className="od-lock-banner">
                    <div>
                      <p style={{ fontSize: 'var(--text-body-sm)', fontWeight: 700, color: 'var(--state-warning-fg)' }}>
                        Active Lock: Bed {myLockedBed.code}
                      </p>
                      <p style={{ fontSize: '12px', color: 'var(--state-warning-fg)' }}>
                        Complete fee step before timer expires.
                      </p>
                    </div>
                    {myLockedBed.lockExpiresAt && (
                      <CountdownTimer expiresAt={myLockedBed.lockExpiresAt} onExpire={handleLockExpire} />
                    )}
                  </div>
                )}

                {lastReceiptUrl && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--state-success-bg)',
                      color: 'var(--state-success-fg)',
                      fontSize: 'var(--text-body-sm)',
                    }}
                  >
                    Payment captured. Receipt reference: <span className="od-mono">{lastReceiptUrl}</span>
                  </div>
                )}

                {selectedBed ? (
                  <>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 'var(--space-3)',
                        padding: 'var(--space-4)',
                        backgroundColor: 'var(--bg-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div>
                        <span className="od-label-caps">Room Code</span>
                        <p className="od-mono" style={{ fontWeight: 700, marginTop: '2px' }}>
                          {selectedBed.roomNumber}
                        </p>
                      </div>
                      <div>
                        <span className="od-label-caps">Semester Tariff</span>
                        <p className="od-mono" style={{ fontWeight: 700, marginTop: '2px' }}>
                          ₹{(selectedBed.price ?? activeHostel.feePerSem).toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div>
                        <span className="od-label-caps">Curfew Policy</span>
                        <p className="od-mono" style={{ marginTop: '2px' }}>{activeHostel.curfew}</p>
                      </div>
                      <div>
                        <span className="od-label-caps">Hold TTL</span>
                        <p className="od-mono" style={{ marginTop: '2px' }}>10m 00s</p>
                      </div>
                    </div>

                    {selectedBed.status === 'available' && !myHeldBedId && (
                      <Input
                        label="Roommate Preference (Optional Roll No.)"
                        value={roommatePreference}
                        onChange={(e) => setRoommatePreference(e.target.value)}
                        placeholder="e.g. 2026CS0188"
                        mono
                      />
                    )}

                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                      <ShieldCheck size={16} color="var(--brand-primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
                      <span>
                        Concurrency-safe PostgreSQL partial index prevents another resident from locking{' '}
                        <strong className="od-mono">{selectedBed.code}</strong> during your 10-minute checkout window.
                      </span>
                    </div>
                  </>
                ) : (
                  <p style={{ color: 'var(--text-secondary)' }}>
                    Choose any bed cell from the room grid to inspect tariff and lock actions.
                  </p>
                )}
              </CardBody>

              {selectedBed && (
                <CardFooter style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {selectedBed.status === 'available' && !myBooking && (
                    <Button fullWidth onClick={() => handleLockBed(selectedBed)} loading={actionLoading}>
                      <Clock size={15} aria-hidden="true" />
                      Hold Bed {selectedBed.code} for 10:00
                    </Button>
                  )}

                  {selectedBed.status === 'available' && myBooking?.status === 'assigned' && isRoomChangeWindow && (
                    <Button fullWidth variant="primary" onClick={() => handleChangeBed(selectedBed)} loading={actionLoading}>
                      <ArrowLeftRight size={15} aria-hidden="true" />
                      Swap to Bed {selectedBed.code}
                    </Button>
                  )}

                  {selectedBed.id === myHeldBedId && (selectedBed.status === 'soft_locked' || selectedBed.status === 'payment_pending') && (
                    <>
                      <Button fullWidth onClick={() => handleConfirmAllocation(selectedBed)} loading={actionLoading}>
                        Pay ₹{(selectedBed.price ?? activeHostel.feePerSem).toLocaleString('en-IN')} &amp; Queue Check-In
                      </Button>
                      <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                        <Button
                          fullWidth
                          variant="secondary"
                          onClick={handleExtendHold}
                          disabled={actionLoading || (isLive ? myBooking?.lockExtendedOnce : demoExtendedOnce)}
                        >
                          <PlusCircle size={14} aria-hidden="true" />
                          {(isLive ? myBooking?.lockExtendedOnce : demoExtendedOnce) ? 'Extended Once' : 'Extend +10m'}
                        </Button>
                        <Button
                          fullWidth
                          variant="secondary"
                          onClick={() =>
                            setConfirmAction({
                              type: 'release',
                              bedId: selectedBed.id,
                              bedCode: selectedBed.code,
                            })
                          }
                          disabled={actionLoading}
                        >
                          Release Hold
                        </Button>
                      </div>
                    </>
                  )}

                  {selectedBed.id !== myHeldBedId && selectedBed.status !== 'available' && (
                    <Button fullWidth variant="secondary" disabled>
                      Unavailable ({selectedBed.status.replace('_', ' ')})
                    </Button>
                  )}
                </CardFooter>
              )}
            </Card>

            {/* Current Assigned Booking & Vacate Action */}
            {myBooking && myBooking.status === 'assigned' && (
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle className="od-mono">Assigned: {myBooking.bedCode || myBooking.roomNumber}</CardTitle>
                    <CardDescription>{myBooking.hostelName}</CardDescription>
                  </div>
                  <StatusBadge status={myBooking.status} />
                </CardHeader>
                <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  <Input
                    label="Vacate Request Reason (optional)"
                    value={vacateReason}
                    onChange={(e) => setVacateReason(e.target.value)}
                    placeholder="Semester completion or transfer"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setConfirmAction({
                        type: 'vacate',
                        bedCode: myBooking.bedCode || myBooking.roomNumber,
                      })
                    }
                    loading={actionLoading}
                  >
                    <LogOut size={14} aria-hidden="true" />
                    Submit Vacate Request
                  </Button>
                </CardBody>
              </Card>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'vacate'
            ? `Request vacate for ${confirmAction.bedCode}?`
            : `Release hold on Bed ${confirmAction?.bedCode ?? ''}?`
        }
        description={
          confirmAction?.type === 'vacate'
            ? 'Submitting a vacate request routes your assigned bed to the Warden office for checkout approval.'
            : 'Releasing your 10-minute soft lock immediately returns this bed to the open campus pool for other students.'
        }
        confirmLabel={confirmAction?.type === 'vacate' ? 'Submit Vacate Request' : 'Release Hold'}
        confirmVariant="danger"
        loading={actionLoading}
        onConfirm={handleConfirmedAction}
        onCancel={() => setConfirmAction(null)}
      />
    </RoleShell>
  );
}
