import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import RoleShell from '@/components/layout/RoleShell';
import PageHeader from '@/components/layout/PageHeader';
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import { AnimatePresence } from 'framer-motion';
import { DoorSwingPanel, ShutterLoader } from '@/components/motion';
import useAuth from '@/hooks/useAuth';
import useSocket from '@/hooks/useSocket';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { API, SOCKET_EVENTS } from '@/lib/constants';
import { GUARD_PASS_DIRECTORY, GUARD_ROLL_DIRECTORY } from '@/lib/demoData';

const TERMINAL_ID_KEY = 'opendoor_guard_device_id_v1';
const DEFAULT_DEVICE_ID = 'gate-terminal-01';

const getOfflineQueueKey = (live) =>
  live ? 'opendoor_guard_offline_queue_live_v1' : 'opendoor_guard_offline_queue_demo_v1';

const getRevokedJtisKey = (live) =>
  live ? 'opendoor_guard_revoked_jtis_live_v1' : 'opendoor_guard_revoked_jtis_demo_v1';

function readStoredDeviceId() {
  try {
    const saved = localStorage.getItem(TERMINAL_ID_KEY)?.trim();
    return saved || DEFAULT_DEVICE_ID;
  } catch {
    return DEFAULT_DEVICE_ID;
  }
}

function readStoredJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function decodeJwtPayloadUnsafe(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export default function GuardScannerPage() {
  const { user, loading: authLoading } = useAuth();
  const { addToast } = useToast();
  const isLive = Boolean(user && !user.isDemo);
  const awaitingLiveRestore =
    authLoading && typeof window !== 'undefined' && localStorage.getItem('od_session_hint') === '1';

  const [deviceId, setDeviceId] = useState(readStoredDeviceId);
  const [scanInput, setScanInput] = useState(() =>
    isLive || awaitingLiveRestore ? '' : 'jti_9a2f7c01e4'
  );
  const [direction, setDirection] = useState('exit');
  const [gateName, setGateName] = useState('Main North Gate');
  const [verdictResult, setVerdictResult] = useState(() =>
    isLive || awaitingLiveRestore ? null : GUARD_PASS_DIRECTORY['jti_9a2f7c01e4']
  );

  const [offlineMode, setOfflineMode] = useState(false);
  const [queuedScans, setQueuedScans] = useState(() =>
    readStoredJson(getOfflineQueueKey(isLive), [])
  );
  const [revokedJtis, setRevokedJtis] = useState(() =>
    readStoredJson(getRevokedJtisKey(isLive), [])
  );

  const [rollQuery, setRollQuery] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const [manualRoll, setManualRoll] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  const [scanHistory, setScanHistory] = useState(() =>
    isLive || awaitingLiveRestore
      ? []
      : [
          {
            id: 'sc-1',
            time: '20:14:08',
            student: 'Aarav Mehta',
            roll: '2026CS0412',
            verdict: 'ALLOW',
            detail: 'EXIT_AUTHORIZED · jti_9a2f7c01e4',
          },
          {
            id: 'sc-2',
            time: '20:09:41',
            student: 'Siddharth Verma',
            roll: '2025EE0044',
            verdict: 'DENY',
            detail: 'ANTI_REPLAY_CONFLICT · jti_replay_409',
          },
        ]
  );

  // Persist terminal ID, namespaced offline queue & revocation cache
  useEffect(() => {
    try {
      const clean = deviceId.trim() || DEFAULT_DEVICE_ID;
      localStorage.setItem(TERMINAL_ID_KEY, clean);
    } catch {
      // Ignore storage quota errors
    }
  }, [deviceId]);

  useEffect(() => {
    setQueuedScans(readStoredJson(getOfflineQueueKey(isLive), []));
    setRevokedJtis(readStoredJson(getRevokedJtisKey(isLive), []));
    if (isLive) {
      setScanInput('');
      setVerdictResult(null);
      setScanHistory([]);
    }
  }, [isLive]);

  useEffect(() => {
    try {
      localStorage.setItem(getOfflineQueueKey(isLive), JSON.stringify(queuedScans));
    } catch {
      // Ignore storage quota errors
    }
  }, [isLive, queuedScans]);

  useEffect(() => {
    try {
      localStorage.setItem(getRevokedJtisKey(isLive), JSON.stringify(revokedJtis));
    } catch {
      // Ignore storage quota errors
    }
  }, [isLive, revokedJtis]);

  const activeDeviceId = deviceId.trim() || DEFAULT_DEVICE_ID;

  const loadSyncStatus = useCallback(async () => {
    if (!isLive) return;
    try {
      const res = await api.get(`${API.GUARD.SYNC_STATUS}?deviceId=${encodeURIComponent(activeDeviceId)}`);
      const data = res?.data ?? {};
      if (Array.isArray(data.revokedPasses)) {
        const jtis = data.revokedPasses.map((r) => r.qrJti).filter(Boolean);
        setRevokedJtis(jtis);
      }
      if (Array.isArray(data.recentScans)) {
        setScanHistory(
          data.recentScans.slice(0, 8).map((s) => ({
            id: s.id,
            time: s.scannedAt ? new Date(s.scannedAt).toLocaleTimeString('en-GB', { hour12: false }) : '—',
            student: s.studentName || s.studentId?.slice(0, 8) || 'Resident',
            roll: s.rollNumber || '—',
            verdict: s.syncStatus === 'synced' && !s.replayFlagged ? 'ALLOW' : 'DENY',
            detail: `${String(s.direction || '').toUpperCase()} · ${s.mode} · ${s.syncStatus}`,
          }))
        );
      }
    } catch {
      // Offline / keep cached revocations
    }
  }, [isLive, activeDeviceId]);

  useEffect(() => {
    loadSyncStatus();
  }, [loadSyncStatus]);

  const handleRevokedSocket = useCallback(
    (evt) => {
      if (evt?.qrJti) {
        setRevokedJtis((prev) => (prev.includes(evt.qrJti) ? prev : [...prev, evt.qrJti]));
        addToast(`Revoked QR cached locally: ${evt.qrJti.slice(0, 10)}`, 'warning');
      }
    },
    [addToast]
  );

  const handleScanResultSocket = useCallback(() => {
    if (isLive && !offlineMode) {
      loadSyncStatus();
    }
  }, [isLive, offlineMode, loadSyncStatus]);

  useSocket(SOCKET_EVENTS.GATEPASS_REVOKED, handleRevokedSocket);
  useSocket(SOCKET_EVENTS.SCAN_RESULT, handleScanResultSocket);

  const filteredDirectory = useMemo(() => {
    const q = rollQuery.trim().toLowerCase();
    if (!q) return GUARD_ROLL_DIRECTORY;
    return GUARD_ROLL_DIRECTORY.filter(
      (s) =>
        s.rollNumber.toLowerCase().includes(q) ||
        s.studentName.toLowerCase().includes(q) ||
        s.hostelRoom.toLowerCase().includes(q)
    );
  }, [rollQuery]);

  const prevalidateOfflineToken = (rawToken) => {
    const isJwt = rawToken.includes('.');
    const claims = isJwt ? decodeJwtPayloadUnsafe(rawToken) : null;
    const jti = claims?.jti || rawToken;

    if (revokedJtis.includes(jti)) {
      return {
        verdict: 'DENY',
        action: 'OFFLINE_REVOKED_CACHE',
        passId: claims?.sub || 'REVOKED',
        qrJti: jti,
        studentName: 'Offline Pre-Check',
        rollNumber: '—',
        hostelRoom: '—',
        validUntil: claims?.validUntil ? new Date(claims.validUntil).toLocaleString() : 'Revoked',
        reason: 'Pass JTI matches local revokedJtis cache.',
      };
    }

    if (claims?.exp && Date.now() / 1000 > claims.exp) {
      return {
        verdict: 'DENY',
        action: 'OFFLINE_JWT_EXPIRED',
        passId: claims?.sub || 'EXPIRED',
        qrJti: jti,
        studentName: 'Offline Pre-Check',
        rollNumber: '—',
        hostelRoom: '—',
        validUntil: new Date(claims.exp * 1000).toLocaleString(),
        reason: 'Signed QR JWT expiry timestamp has passed.',
      };
    }

    return {
      verdict: 'ALLOW',
      action: 'OFFLINE_QUEUED_ALLOW',
      passId: claims?.sub || 'OFFLINE-PASS',
      qrJti: jti,
      studentName: 'Offline Verification Queued',
      rollNumber: '—',
      hostelRoom: 'Will reconcile on sync',
      validUntil: claims?.validUntil ? new Date(claims.validUntil).toLocaleString() : 'Queued',
      reason: 'Queued in localStorage for central anti-replay batch sync.',
    };
  };

  const runVerification = async (tokenOverride) => {
    setVerdictResult(null);
    const raw = (tokenOverride ?? scanInput).trim();
    if (!raw) {
      addToast('Paste a signed QR JWT or JTI payload first.', 'warning');
      return;
    }
    setScanInput(raw);

    if (!isLive) {
      const matched = GUARD_PASS_DIRECTORY[raw] ?? {
        verdict: 'DENY',
        action: 'SIGNATURE_UNRECOGNIZED',
        passId: 'UNKNOWN',
        qrJti: raw,
        studentName: 'Unverified Payload',
        rollNumber: '—',
        hostelRoom: '—',
        validUntil: '—',
        reason: 'JWT signature mismatch or unknown qr_jti. Hold at gate and verify roll ID.',
      };
      setVerdictResult(matched);
      const entry = {
        id: `sc-${Date.now()}`,
        time: new Date().toLocaleTimeString('en-GB', { hour12: false }),
        student: matched.studentName,
        roll: matched.rollNumber,
        verdict: matched.verdict,
        detail: `${matched.action} · ${matched.qrJti}`,
      };
      setScanHistory((prev) => [entry, ...prev.slice(0, 7)]);
      if (offlineMode) {
        setQueuedScans((prev) => [entry, ...prev]);
        addToast('Offline mode: scan saved to local batch queue.', 'warning');
      }
      return;
    }

    const clientScanId = `scan-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const isJwt = raw.includes('.');
    const scanItem = {
      clientScanId,
      ...(isJwt ? { gatepassJwt: raw } : { qrJti: raw }),
      direction,
      scannedAt: new Date().toISOString(),
      gateName,
    };

    if (offlineMode) {
      const precheck = prevalidateOfflineToken(raw);
      setVerdictResult(precheck);
      setQueuedScans((prev) => [scanItem, ...prev]);
      addToast('Offline mode: scan pre-checked and queued in localStorage.', 'warning');
      return;
    }

    try {
      const res = await api.post(API.GUARD.SCAN, {
        deviceId: activeDeviceId,
        scans: [scanItem],
      });
      const result = res?.data?.results?.[0];
      if (result) {
        setVerdictResult({
          verdict: result.verdict,
          action: result.reason || result.syncStatus,
          passId: result.scan?.gatepassId || result.gatepassId || '—',
          qrJti: decodeJwtPayloadUnsafe(raw)?.jti || raw.slice(0, 18),
          studentName: result.student?.fullName || result.scan?.studentName || 'Student Verified',
          rollNumber: result.student?.rollNumber || result.scan?.rollNumber || '—',
          hostelRoom: result.student?.roomCode || 'Campus Resident',
          validUntil: result.nextGatepassStatus ? `Next status: ${result.nextGatepassStatus}` : result.syncStatus,
          reason: result.replayFlagged
            ? 'Anti-replay conflict detected by central server.'
            : `${result.reason} (${direction.toUpperCase()} @ ${gateName})`,
        });
      }
      await loadSyncStatus();
    } catch (err) {
      // Network unreachable: auto-queue in offline storage
      if (!err.status) {
        const precheck = prevalidateOfflineToken(raw);
        setVerdictResult(precheck);
        setOfflineMode(true);
        setQueuedScans((prev) => [scanItem, ...prev]);
        addToast('Network unreachable; scan queued for batch sync.', 'warning');
      } else {
        addToast(err.message || 'Scan verification failed.', 'error');
      }
    }
  };

  const handleSyncQueue = async () => {
    if (!isLive) {
      const count = queuedScans.length;
      setQueuedScans([]);
      setOfflineMode(false);
      addToast(`Synced ${count} queued gate scans (demo).`, 'success');
      return;
    }
    if (queuedScans.length === 0) {
      setOfflineMode(false);
      return;
    }
    try {
      const res = await api.post(API.GUARD.SCAN, {
        deviceId: activeDeviceId,
        scans: queuedScans,
      });
      const results = res?.data?.results ?? [];
      const conflicts = results.filter((r) => r.syncStatus === 'conflict' || r.verdict === 'DENY').length;
      setQueuedScans([]);
      setOfflineMode(false);
      addToast(
        `Batch synced ${results.length} scans (${conflicts} conflicts flagged).`,
        conflicts > 0 ? 'warning' : 'success'
      );
      await loadSyncStatus();
    } catch (err) {
      addToast(err.message || 'Batch sync failed. Queue retained.', 'error');
    }
  };

  const handleLiveLookup = async (e) => {
    e.preventDefault();
    setVerdictResult(null);
    setLookupResult(null);
    const q = rollQuery.trim();
    if (!q || !isLive) return;
    setLookupLoading(true);
    try {
      const res = await api.get(API.GUARD.LOOKUP(q));
      setLookupResult(res?.data ?? null);
    } catch (err) {
      setLookupResult(null);
      addToast(err.message || `No student found for '${q}'.`, 'warning');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleManualOverride = async (e) => {
    e.preventDefault();
    if (!manualRoll.trim() || manualReason.trim().length < 3) {
      addToast('Roll number and a mandatory manual reason (min 3 chars) are required.', 'warning');
      return;
    }
    if (!isLive) {
      setManualReason('');
      addToast(`Manual ${direction} logged for ${manualRoll.trim()} (preview).`, 'info');
      return;
    }
    setManualBusy(true);
    try {
      await api.post(API.GUARD.MANUAL_ENTRY, {
        rollNumber: manualRoll.trim(),
        direction,
        gateName,
        manualReason: manualReason.trim(),
        deviceId: activeDeviceId,
      });
      setManualReason('');
      addToast('Manual gate override recorded with permanent audit & warden alert.', 'success');
      await loadSyncStatus();
    } catch (err) {
      addToast(err.message || 'Manual entry failed.', 'error');
    } finally {
      setManualBusy(false);
    }
  };

  return (
    <RoleShell allowedRole="guard">
      <PageHeader
        monochrome
        kicker={`Main Gate Security Terminal · ${activeDeviceId}`}
        title="Guard QR Scanner & Roll Lookup"
        subtitle="Verify GatePass QR tokens, handle dead-phone roll lookups, and sync offline scans."
        action={
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
            <label htmlFor="guard-device-id" className="od-sr-only">
              Terminal Device ID
            </label>
            <input
              id="guard-device-id"
              className="od-input od-input--mono"
              style={{ width: '160px', minHeight: '34px', paddingBlock: '4px', fontSize: '12px' }}
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              onBlur={() => {
                if (!deviceId.trim()) setDeviceId(DEFAULT_DEVICE_ID);
              }}
              placeholder="gate-terminal-01"
              title="Terminal Device ID"
            />
            <span
              className="od-mono"
              style={{
                fontSize: '12px',
                color: 'var(--text-secondary)',
                padding: '6px 10px',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'var(--bg-subtle)',
              }}
            >
              {offlineMode ? `Offline (${queuedScans.length} Queued)` : `Online · ${revokedJtis.length} Revoked`}
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setOfflineMode((m) => !m)}
            >
              {offlineMode ? 'Go Online' : 'Offline Mode'}
            </Button>
            {queuedScans.length > 0 && (
              <Button size="sm" variant="ink" onClick={handleSyncQueue}>
                Sync ({queuedScans.length})
              </Button>
            )}
          </div>
        }
      />

      <div className="od-workspace-pad">
        {/* ── Main Scanner + Dead-Phone Lookup Grid ────────────────────────── */}
        <div className="od-dashboard-split">
          {/* Left: QR Verification & Verdict */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>QR Gate Verification</CardTitle>
                  <CardDescription>Select EXIT or ENTRY direction and scan a signed JWT or qr_jti.</CardDescription>
                </div>
                {!isLive && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="od-btn od-btn--xs od-btn--secondary"
                      onClick={() => runVerification('jti_9a2f7c01e4')}
                    >
                      Valid Pass
                    </button>
                    <button
                      type="button"
                      className="od-btn od-btn--xs od-btn--secondary"
                      onClick={() => runVerification('jti_expired_401')}
                    >
                      Expired Pass
                    </button>
                    <button
                      type="button"
                      className="od-btn od-btn--xs od-btn--secondary"
                      onClick={() => runVerification('jti_replay_409')}
                    >
                      Replay Conflict
                    </button>
                  </div>
                )}
              </CardHeader>

              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
                  <Button
                    type="button"
                    size="md"
                    aria-pressed={direction === 'exit'}
                    variant={direction === 'exit' ? 'ink' : 'secondary'}
                    onClick={() => setDirection('exit')}
                    style={{ minHeight: '44px', minWidth: '84px' }}
                  >
                    EXIT
                  </Button>
                  <Button
                    type="button"
                    size="md"
                    aria-pressed={direction === 'entry'}
                    variant={direction === 'entry' ? 'ink' : 'secondary'}
                    onClick={() => setDirection('entry')}
                    style={{ minHeight: '44px', minWidth: '84px' }}
                  >
                    ENTRY
                  </Button>
                  <select
                    aria-label="Gate checkpoint"
                    value={gateName}
                    onChange={(e) => setGateName(e.target.value)}
                    className="od-select"
                    style={{ width: 'auto', minHeight: '44px', paddingBlock: '8px', fontSize: 'var(--text-body-sm)' }}
                  >
                    <option value="Main North Gate">Main North Gate</option>
                    <option value="South Pedestrian Gate">South Pedestrian Gate</option>
                    <option value="Hostel Block Gate">Hostel Block Gate</option>
                  </select>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runVerification(scanInput);
                  }}
                  style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}
                >
                  <label htmlFor="guard-qr-input" className="od-sr-only">
                    QR payload or JTI
                  </label>
                  <input
                    id="guard-qr-input"
                    className="od-input od-input--mono"
                    style={{ flex: '1 1 220px' }}
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="Paste signed QR JWT or qr_jti..."
                  />
                  <Button type="submit" variant="ink" size="md">
                    Verify {direction.toUpperCase()}
                  </Button>
                </form>
              </CardBody>
            </Card>

            {/* Huge High-Contrast Verdict Banner */}
            <AnimatePresence mode="wait">
              {verdictResult && (
                <DoorSwingPanel
                  key={`${verdictResult.passId}-${verdictResult.action}`}
                  hinge="left"
                >
                  <section
                    aria-live="polite"
                    className={`od-verdict-card ${
                      verdictResult.verdict === 'ALLOW' ? 'od-verdict--allow' : 'od-verdict--deny'
                    }`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        {verdictResult.verdict === 'ALLOW' ? (
                          <CheckCircle2 size={32} color="var(--state-success-dark-fg)" aria-hidden="true" />
                        ) : (
                          <XCircle size={32} color="var(--state-danger-dark-fg)" aria-hidden="true" />
                        )}
                        <div>
                          <p className="od-mono" style={{ fontSize: '12px', opacity: 0.9 }}>
                            {verdictResult.action}
                          </p>
                          <h2 style={{ fontSize: 'var(--text-heading-xl)', fontWeight: 700, letterSpacing: '-0.02em' }}>
                            {verdictResult.verdict === 'ALLOW' ? `ALLOW GATE ${direction.toUpperCase()}` : 'DENY GATE PASSAGE'}
                          </h2>
                        </div>
                      </div>
                      <span className="od-mono" style={{ fontWeight: 700, fontSize: 'var(--text-body-md)' }}>
                        {String(verdictResult.passId).slice(0, 14)}
                      </span>
                    </div>

                    <div
                      style={{
                        marginTop: 'var(--space-4)',
                        paddingTop: 'var(--space-4)',
                        borderTop: '1px solid rgba(255,255,255,0.16)',
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                        gap: 'var(--space-3)',
                      }}
                    >
                      <div>
                        <span className="od-label-caps" style={{ color: 'rgba(255,255,255,0.72)' }}>Student</span>
                        <p style={{ fontWeight: 700 }}>{verdictResult.studentName}</p>
                        <p className="od-mono" style={{ fontSize: '12px', opacity: 0.85 }}>{verdictResult.rollNumber}</p>
                      </div>
                      <div>
                        <span className="od-label-caps" style={{ color: 'rgba(255,255,255,0.72)' }}>Hostel &amp; Bed</span>
                        <p className="od-mono" style={{ fontWeight: 600 }}>{verdictResult.hostelRoom}</p>
                      </div>
                      <div>
                        <span className="od-label-caps" style={{ color: 'rgba(255,255,255,0.72)' }}>Status / Window</span>
                        <p className="od-mono" style={{ fontWeight: 600 }}>{verdictResult.validUntil}</p>
                      </div>
                    </div>

                    <p style={{ marginTop: 'var(--space-3)', fontSize: 'var(--text-body-sm)', opacity: 0.92 }}>
                      {verdictResult.reason}
                    </p>
                  </section>
                </DoorSwingPanel>
              )}
            </AnimatePresence>

            {/* Recent Scan Log */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Live Terminal Scan Ledger</CardTitle>
                  <CardDescription>Recent verifications and offline queue flushes on {activeDeviceId}.</CardDescription>
                </div>
              </CardHeader>
              <CardBody style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {scanHistory.length === 0 ? (
                  <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                    No scans recorded on this terminal yet.
                  </p>
                ) : (
                  scanHistory.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'var(--bg-subtle)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <span className="od-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {item.time}
                        </span>
                        <span style={{ fontWeight: 600 }}>{item.student}</span>
                        <span className="od-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {item.detail}
                        </span>
                      </div>
                      <span
                        className="od-mono"
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          color: 'var(--text-primary)',
                          letterSpacing: '0.04em',
                        }}
                      >
                        {item.verdict}
                      </span>
                    </div>
                  ))
                )}
              </CardBody>
            </Card>
          </div>

          {/* Right: Dead-Phone Roll Lookup & Audited Manual Override */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <Card>
              <CardHeader>
                <div>
                  <p className="od-label-caps" style={{ color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    Dead-Phone Fallback
                  </p>
                  <CardTitle>Roll Number &amp; Room Lookup</CardTitle>
                  <CardDescription>Verify active GatePass status when a student device is out of battery.</CardDescription>
                </div>
              </CardHeader>

              <CardBody>
                <form onSubmit={handleLiveLookup} style={{ display: 'flex', gap: '8px', marginBottom: 'var(--space-4)' }}>
                  <label htmlFor="roll-lookup-input" className="od-sr-only">
                    Search roll number
                  </label>
                  <input
                    id="roll-lookup-input"
                    className="od-input od-input--mono"
                    value={rollQuery}
                    onChange={(e) => setRollQuery(e.target.value)}
                    placeholder="Enter Roll (e.g. 2026CS0412)"
                  />
                  {isLive && (
                    <Button type="submit" size="sm" variant="ink" loading={lookupLoading}>
                      Lookup
                    </Button>
                  )}
                </form>

                {lookupLoading ? (
                  <ShutterLoader label="Looking up student roll record…" rows={2} />
                ) : isLive ? (
                  lookupResult ? (
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-sm)',
                        backgroundColor: 'var(--bg-subtle)',
                        border: '1px solid var(--border-hairline)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700 }}>{lookupResult.student.fullName}</span>
                        <span className="od-mono" style={{ fontSize: '11px', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                          {lookupResult.student.status}
                        </span>
                      </div>
                      <p className="od-mono" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                        {lookupResult.student.rollNumber} · {lookupResult.student.hostelName || 'Hostel'} · {lookupResult.student.bedCode || 'No Bed'}
                      </p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {(lookupResult.gatepasses ?? []).slice(0, 3).map((g) => (
                          <div key={g.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                            <span className="od-mono" style={{ color: 'var(--text-secondary)' }}>{g.reason}</span>
                            <span className="od-mono" style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                              {g.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                      Enter a roll number and click Lookup to query live student records.
                    </p>
                  )
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                    {filteredDirectory.map((student) => (
                      <div
                        key={student.rollNumber}
                        style={{
                          padding: '12px 14px',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: 'var(--bg-subtle)',
                          border: '1px solid var(--border-hairline)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700 }}>{student.studentName}</span>
                          <span className="od-mono" style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                            {student.passStatus}
                          </span>
                        </div>
                        <div className="od-mono" style={{ fontSize: '12px', color: 'var(--text-primary)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                          <span>{student.rollNumber} · {student.hostelRoom}</span>
                          <span>{student.activePassId}</span>
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                          <span>State: <strong style={{ color: 'var(--text-primary)' }}>{student.campusState}</strong></span>
                          <span className="od-mono">Curfew: {student.curfew}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>

            {/* Manual Override Form */}
            <Card>
              <CardHeader>
                <div>
                  <p className="od-label-caps" style={{ color: 'var(--text-secondary)', marginBottom: '4px' }}>
                    Audited Manual Override
                  </p>
                  <CardTitle>Manual Gate Entry / Exit</CardTitle>
                  <CardDescription>Writes an immutable audit row and alerts the hostel warden.</CardDescription>
                </div>
              </CardHeader>

              <CardBody>
                <form onSubmit={handleManualOverride} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                  <input
                    className="od-input od-input--mono"
                    value={manualRoll}
                    onChange={(e) => setManualRoll(e.target.value)}
                    placeholder="Student Roll Number (e.g. 2026CS0412)"
                    aria-label="Student Roll Number for manual entry"
                  />
                  <input
                    className="od-input"
                    value={manualReason}
                    onChange={(e) => setManualReason(e.target.value)}
                    placeholder="Mandatory reason (e.g. Phone dead; verified physical ID)"
                    aria-label="Manual override reason"
                  />
                  <Button type="submit" variant="secondary" size="sm" loading={manualBusy}>
                    Record Manual {direction.toUpperCase()}
                  </Button>
                </form>
              </CardBody>
            </Card>
          </div>
        </div>
      </div>
    </RoleShell>
  );
}
