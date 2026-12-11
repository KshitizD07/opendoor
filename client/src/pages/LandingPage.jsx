import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BedDouble,
  ShieldCheck,
  ScanLine,
  Building2,
} from 'lucide-react';
import AppShell from '@/components/layout/AppShell';
import { Card, CardBody } from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Logo from '@/components/ui/Logo';
import { ThresholdReveal, DoorStagger, DoorStaggerItem } from '@/components/motion';
import HostelWingExplorer from '@/components/three/HostelWingExplorer';
import { api } from '@/lib/api';
import { API } from '@/lib/constants';
import { HOSTEL_BLOCKS, resolveWingRooms } from '@/lib/demoData';

const WORKFLOW_STEPS = [
  {
    code: '01 / BED HOLD',
    title: 'Concurrency-safe 10m lock',
    detail:
      'Students reserve an open bed cell. Partial unique indexes enforce an exclusive 10-minute soft_locked hold during payment.',
    transition: 'available -> soft_locked (10:00)',
  },
  {
    code: '02 / CHECK-IN',
    title: 'Physical warden verification',
    detail:
      'After Razorpay confirmation, wardens verify physical occupancy at the hostel desk before marking the room assigned.',
    transition: 'pending_assignment -> assigned',
  },
  {
    code: '03 / GATEPASS',
    title: 'Signed offline-ready QR pass',
    detail:
      'Students submit curfew destinations. Approved passes mint a cryptographic JWT carrying qr_jti and curfew expiry.',
    transition: 'pending -> approved -> active',
  },
  {
    code: '04 / GATE SCAN',
    title: 'Anti-replay guard terminal',
    detail:
      'Guards scan passes in a high-contrast dark HUD with dead-phone roll lookup and queued offline batch sync.',
    transition: 'ALLOW EXIT / DENY REPLAY',
  },
];

const ROLE_PORTAL_DEFS = [
  {
    id: 'student',
    code: 'PORTAL 01 · STUDENT',
    title: 'Student Residential Dashboard',
    description:
      'Inspect room allocation, track active GatePass countdowns, and review itemized semester fee receipts.',
    href: '/student/dashboard',
    cta: 'Open Student Dashboard',
    icon: Building2,
  },
  {
    id: 'beds',
    code: 'PORTAL 02 · ALLOCATION',
    title: 'Interactive Bed & Room Grid',
    description:
      'Filter across campus wings by floor. Inspect bed status cells and trigger live 10-minute soft locks.',
    href: '/student/beds',
    cta: 'Open Bed & Room Grid',
    icon: BedDouble,
  },
  {
    id: 'warden',
    code: 'PORTAL 03 · WARDEN',
    title: 'Warden Operations Desk',
    description:
      'Review pending GatePass requests with curfew edits, resolve overdue late-return alerts, and confirm physical check-ins.',
    href: '/warden/dashboard',
    cta: 'Open Warden Operations',
    icon: ShieldCheck,
  },
  {
    id: 'guard',
    code: 'PORTAL 04 · SECURITY',
    title: 'Guard Gate Scanner HUD',
    description:
      'High-contrast obsidian terminal built for night gates: instant ALLOW / DENY verdicts, anti-replay checks, and roll lookup.',
    href: '/guard/scanner',
    cta: 'Open Guard Scanner',
    icon: ScanLine,
  },
];

function mapLiveHostelToWing(hostel, index) {
  const nameLower = String(hostel?.name || '').toLowerCase();
  const blueprint =
    HOSTEL_BLOCKS.find(
      (b) =>
        b.id === hostel.id ||
        nameLower.includes(b.id.split('-')[0]) ||
        b.code.toLowerCase() === String(hostel.code || '').toLowerCase()
    ) ?? HOSTEL_BLOCKS[index % HOSTEL_BLOCKS.length];

  const floors =
    Array.isArray(hostel.floors) && hostel.floors.length > 0
      ? [...hostel.floors].map(Number).sort((a, b) => a - b)
      : blueprint.floors;

  const capacity = Number(hostel.capacity ?? blueprint.capacity) || blueprint.capacity;
  const occupied = Number(hostel.occupied ?? blueprint.occupied) || 0;

  return {
    ...blueprint,
    id: hostel.id || blueprint.id,
    modelKey: blueprint.id,
    name: hostel.address ? `${hostel.name} · ${hostel.address.split(',')[0]}` : hostel.name || blueprint.name,
    code: hostel.code || hostel.name?.toUpperCase().slice(0, 6) || blueprint.code,
    floors,
    warden: hostel.wardenName || blueprint.warden,
    capacity,
    occupied,
    available: Number(hostel.available ?? Math.max(0, capacity - occupied)),
    isLive: true,
  };
}

export default function LandingPage() {
  const [wings, setWings] = useState(HOSTEL_BLOCKS);
  const [selectedWingId, setSelectedWingId] = useState(HOSTEL_BLOCKS[0].id);
  const [selectedRoomId, setSelectedRoomId] = useState('B-204');
  const [telemetrySource, setTelemetrySource] = useState('showcase');

  useEffect(() => {
    let cancelled = false;
    api
      .get(API.HOSTELS.BASE, { skipRefresh: true })
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        if (!rows.length) return;
        const mapped = rows.map(mapLiveHostelToWing);
        // Prefer Nilgiri first so initial showcase aligns with seeded B-204 room
        mapped.sort((a, b) => {
          const order = ['nilgiri-b', 'vindhya-a', 'aravalli-c'];
          const ia = order.indexOf(a.modelKey);
          const ib = order.indexOf(b.modelKey);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });
        setWings(mapped);
        setTelemetrySource('live');
        setSelectedWingId((prev) => {
          const match = mapped.find((w) => w.id === prev || w.modelKey === prev);
          return match ? match.id : mapped[0].id;
        });
      })
      .catch(() => {
        // Offline / backend not running: gracefully retain HOSTEL_BLOCKS fallback
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeWing = wings.find((w) => w.id === selectedWingId) ?? wings[0];
  const occupancyPct = activeWing.capacity > 0
    ? Math.round((activeWing.occupied / activeWing.capacity) * 100)
    : 0;

  const totalAvailable = wings.reduce(
    (sum, w) => sum + Number(w.available ?? Math.max(0, (w.capacity ?? 0) - (w.occupied ?? 0))),
    0
  );
  const totalOccupied = wings.reduce((sum, w) => sum + Number(w.occupied ?? 0), 0);
  const isLiveTelemetry = telemetrySource === 'live';

  const portalMetrics = {
    student: isLiveTelemetry ? 'Live Portal · Auth Required' : 'Showcase · Sample Student Ledger',
    beds: isLiveTelemetry
      ? `${totalAvailable} Open Beds · ${wings.length} Wings Live`
      : 'Showcase · Sample Wing Grid',
    warden: isLiveTelemetry
      ? `${totalOccupied} Active Occupants · ${wings.length} Wings`
      : 'Showcase · Sample Pass Queue',
    guard: isLiveTelemetry ? 'API Online · Anti-Replay Active' : 'Showcase · Offline Batch Demo',
  };

  const handleSelectWing = (wingId) => {
    setSelectedWingId(wingId);
    const targetWing = wings.find((w) => w.id === wingId);
    const wingRooms = resolveWingRooms(targetWing);
    const preferred = wingRooms.find((r) => r.state === 'yours' || r.state === 'available') ?? wingRooms[0];
    if (preferred) setSelectedRoomId(preferred.id);
  };

  return (
    <AppShell
      variant="topbar"
      darkTopbar
      headerActions={
        <>
          <Link to="/login" className="od-btn od-btn--ghost od-btn--sm">
            Sign In
          </Link>
          <Link to="/student/beds" className="od-btn od-btn--purple od-btn--sm">
            Explore Beds
          </Link>
        </>
      }
    >
      {/* ── 1. Obsidian Architectural 3D Hero Stage ────────────────────────── */}
      <section className="od-landing-hero od-landing-hero--stage">
        <div className="od-container">
          <ThresholdReveal mode="mount" direction="left" duration={0.42}>
            <div className="od-edition-bar">
              <Badge variant={isLiveTelemetry ? 'success' : 'purple'} dot size="md">
                {isLiveTelemetry
                  ? `Live Campus Telemetry · ${wings.length} Wings Connected`
                  : 'Showcase Preview · Offline Sample Data'}
              </Badge>
              <span className="od-label-caps" style={{ color: 'var(--text-inverse-muted)' }}>
                Forest, Sand &amp; Precision · Campus Edition
              </span>
            </div>
          </ThresholdReveal>

          <div className="od-hero-grid">
            {/* Left Editorial Column on Obsidian Stage */}
            <ThresholdReveal mode="mount" direction="center" delay={0.05} duration={0.52}>
              <div>
                <h1 className="od-display-xl" style={{ color: 'var(--text-inverse)' }}>
                  Hostel allocation and gate verification, built with{' '}
                  <span style={{ color: 'var(--brand-purple-hover)', fontStyle: 'italic' }}>
                    architectural order.
                  </span>
                </h1>

                <p className="od-hero-lead">
                  Opendoor unifies bed booking, warden check-in verification, Razorpay dues
                  reconciliation, and cryptographic QR gate passes into one auditable campus
                  ledger—engineered for students, wardens, and main-gate security teams.
                </p>

                <div className="od-hero-cta-row">
                  <Link to="/student/beds" className="od-btn od-btn--purple od-btn--lg">
                    Explore Bed &amp; Room Grid
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link to="/guard/scanner" className="od-btn od-btn--primary od-btn--lg">
                    <ScanLine size={16} aria-hidden="true" />
                    Launch Guard HUD
                  </Link>
                  <Link to="/login" className="od-btn od-btn--secondary od-btn--lg">
                    Sign In
                  </Link>
                </div>

                {/* 1px Ruled Telemetry Ledger Strip */}
                <div className="od-ledger-strip">
                  <div className="od-ledger-cell">
                    <span className="od-label-caps">Allocation Engine</span>
                    <span className="od-ledger-value od-mono" style={{ color: 'var(--brand-primary-on-dark)' }}>
                      10:00 TTL
                    </span>
                    <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
                      Concurrency-safe bed soft lock
                    </span>
                  </div>

                  <div className="od-ledger-cell">
                    <span className="od-label-caps">Gate Verification</span>
                    <span className="od-ledger-value od-mono" style={{ color: 'var(--brand-purple-hover)' }}>
                      JWT · Anti-Replay
                    </span>
                    <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
                      Offline-resilient guard scan log
                    </span>
                  </div>

                  <div className="od-ledger-cell">
                    <span className="od-label-caps">Hostel Standard Tariff</span>
                    <span className="od-ledger-value od-mono" style={{ color: 'var(--text-inverse)' }}>
                      ₹{activeWing.feePerSem.toLocaleString('en-IN')}
                    </span>
                    <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
                      Per semester · {activeWing.code}
                    </span>
                  </div>
                </div>
              </div>
            </ThresholdReveal>

            {/* Right Unboxed Interactive 3D Campus & Digital GatePass Stage */}
            <ThresholdReveal mode="mount" direction="right" delay={0.12} duration={0.54}>
              <div id="wing-preview-slot" className="od-stage-shell">
                <div className="od-stage-header">
                  <div style={{ minWidth: 0 }}>
                    <p className="od-label-caps" style={{ color: 'var(--brand-purple-hover)', marginBottom: '4px' }}>
                      {isLiveTelemetry ? 'Live Campus Wing & GatePass Stage' : 'Showcase Wing & GatePass Stage'}
                    </p>
                    <h2 className="od-heading-lg" style={{ color: 'var(--text-inverse)' }}>
                      {activeWing.name}
                    </h2>
                    <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)', marginTop: '2px' }}>
                      Warden: {activeWing.warden} · Curfew <span className="od-mono">{activeWing.curfew}</span>
                    </p>
                  </div>
                  <Badge variant={isLiveTelemetry ? 'success' : 'purple'} dot>
                    {occupancyPct}% Full ({activeWing.occupied}/{activeWing.capacity})
                  </Badge>
                </div>

                <HostelWingExplorer
                  wings={wings}
                  wing={activeWing}
                  onSelectWing={handleSelectWing}
                  selectedRoom={selectedRoomId}
                  onSelectRoom={(room) => setSelectedRoomId(room.id)}
                  darkStage
                />
              </div>
            </ThresholdReveal>
          </div>
        </div>
      </section>

      {/* ── Sand Beige Editorial Sections ─────────────────────────────────── */}
      <div className="od-landing-editorial">
        {/* ── 2. State Machine & Operational Ledger ─────────────────────────── */}
        <section className="od-landing-section">
          <div className="od-container">
            <ThresholdReveal mode="scroll" direction="left">
              <div className="od-section-head">
                <div>
                  <p className="od-label-caps" style={{ color: 'var(--brand-purple-deep)', marginBottom: '6px' }}>
                    Deterministic Campus Lifecycle
                  </p>
                  <h2 className="od-display-lg">Four verified checkpoints from lock to gate exit.</h2>
                </div>
                <p style={{ fontSize: 'var(--text-body-md)', color: 'var(--text-secondary)', maxWidth: '40ch' }}>
                  Every state transition leaves an auditable record across PostgreSQL and real-time campus terminals.
                </p>
              </div>
            </ThresholdReveal>

            <DoorStagger className="od-flow-table">
              {WORKFLOW_STEPS.map((step) => (
                <DoorStaggerItem key={step.code} className="od-flow-step">
                  <span className="od-mono od-label-caps" style={{ color: 'var(--brand-primary)' }}>
                    {step.code}
                  </span>
                  <h3 className="od-heading-md">{step.title}</h3>
                  <p style={{ fontSize: 'var(--text-body-md)', color: 'var(--text-secondary)', flex: 1 }}>
                    {step.detail}
                  </p>
                  <div
                    className="od-mono"
                    style={{
                      fontSize: 'var(--text-body-sm)',
                      padding: '6px 10px',
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 'var(--radius-xs)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {step.transition}
                  </div>
                </DoorStaggerItem>
              ))}
            </DoorStagger>
          </div>
        </section>

        {/* ── 3. Role Portal Entry Matrix ───────────────────────────────────── */}
        <section className="od-landing-section">
          <div className="od-container">
            <ThresholdReveal mode="scroll" direction="left">
              <div className="od-section-head">
                <div>
                  <p className="od-label-caps" style={{ color: 'var(--brand-purple-deep)', marginBottom: '6px' }}>
                    Role-Scoped Workspaces
                  </p>
                  <h2 className="od-display-lg">Inspect every operational view live.</h2>
                </div>
                <Link to="/profile/settings" className="od-btn od-btn--secondary od-btn--sm">
                  Account &amp; Profile Settings
                </Link>
              </div>
            </ThresholdReveal>

            <DoorStagger className="od-role-matrix">
              {ROLE_PORTAL_DEFS.map((portal) => {
                const Icon = portal.icon;
                return (
                  <DoorStaggerItem key={portal.href} style={{ display: 'flex' }}>
                    <Card interactive style={{ width: '100%' }}>
                      <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', height: '100%' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
                          <span className="od-mono od-label-caps" style={{ color: 'var(--brand-primary)' }}>
                            {portal.code}
                          </span>
                          <span
                            style={{
                              width: '34px',
                              height: '34px',
                              borderRadius: 'var(--radius-sm)',
                              backgroundColor: 'var(--brand-purple-tint)',
                              border: '1px solid rgba(109, 40, 217, 0.22)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Icon size={17} color="var(--brand-purple-deep)" aria-hidden="true" />
                          </span>
                        </div>

                        <div>
                          <h3 className="od-heading-lg">{portal.title}</h3>
                          <p style={{ marginTop: '6px', color: 'var(--text-secondary)', fontSize: 'var(--text-body-md)' }}>
                            {portal.description}
                          </p>
                        </div>

                        <div
                          style={{
                            marginTop: 'auto',
                            paddingTop: 'var(--space-4)',
                            borderTop: '1px solid var(--border-hairline)',
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 'var(--space-3)',
                          }}
                        >
                          <span className="od-mono" style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                            {portalMetrics[portal.id]}
                          </span>
                          <Link to={portal.href} className="od-btn od-btn--secondary od-btn--sm">
                            {portal.cta}
                            <ArrowRight size={14} aria-hidden="true" />
                          </Link>
                        </div>
                      </CardBody>
                    </Card>
                  </DoorStaggerItem>
                );
              })}
            </DoorStagger>
          </div>
        </section>

        {/* ── 4. Editorial Footer ───────────────────────────────────────────── */}
        <footer className="od-footer">
          <div className="od-container od-footer-inner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
              <Logo size="sm" theme="light" href="/" />
              <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                Campus Hostel Allocation, Fee Ledger &amp; GatePass Infrastructure
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-4)', fontSize: 'var(--text-body-sm)' }}>
              <Link to="/login" className="od-btn od-btn--link">Sign In</Link>
              <Link to="/register" className="od-btn od-btn--link">Student Registration</Link>
              <Link to="/student/gatepass" className="od-btn od-btn--link">GatePass Portal</Link>
              <Link to="/profile/settings" className="od-btn od-btn--link">Profile Settings</Link>
            </div>
          </div>
        </footer>
      </div>
    </AppShell>
  );
}
