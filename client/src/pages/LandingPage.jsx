import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import AppShell from '@/components/layout/AppShell';
import Logo from '@/components/ui/Logo';
import {
  DoubleDoorEntrance,
  MaskedLineReveal,
  ScrubReveal,
  ThresholdReveal,
  ScrollDoorBand,
  ShutterLoader,
} from '@/components/motion';
import HostelWingExplorer from '@/components/three/HostelWingExplorer';
import { api } from '@/lib/api';
import { API } from '@/lib/constants';
import { HOSTEL_BLOCKS } from '@/lib/demoData';

const DOOR_DIRECTORY = [
  {
    title: 'Resident Dashboard',
    description: 'Check your room assignment, active QR gate passes, and semester fee receipts.',
    href: '/student/dashboard',
  },
  {
    title: 'Bed & Room Grid',
    description: 'Inspect live floor-by-floor availability and lock your bed for 10 minutes.',
    href: '/student/beds',
  },
  {
    title: 'Warden Desk',
    description: 'Approve leave requests, enforce curfew windows, and verify physical check-ins.',
    href: '/warden/dashboard',
  },
  {
    title: 'Gate Scanner',
    description: 'Verify signed QR passes in under 2 seconds-with roll lookup and offline sync.',
    href: '/guard/scanner',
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
  const [telemetryLoading, setTelemetryLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setTelemetryLoading(true);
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
        setSelectedWingId((prev) => {
          const match = mapped.find((w) => w.id === prev || w.modelKey === prev);
          return match ? match.id : mapped[0].id;
        });
      })
      .catch(() => {
        // Offline / backend not running: gracefully retain HOSTEL_BLOCKS fallback
      })
      .finally(() => {
        if (!cancelled) setTelemetryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeWing = wings.find((w) => w.id === selectedWingId) ?? wings[0];

  return (
    <AppShell
      variant="topbar"
      darkTopbar
      headerActions={
        <>
          <Link to="/login" className="od-btn od-btn--ghost od-btn--sm">
            Sign In
          </Link>
          <Link to="/student/beds" className="od-btn od-btn--primary od-btn--sm">
            Explore Beds
          </Link>
        </>
      }
    >
      {/* ── 1. Forest-to-Brass Atmospheric 3D Hero Stage ─────────────────── */}
      <DoubleDoorEntrance>
        <section className="od-landing-hero od-landing-hero--stage">
          <div className="od-container">
            {telemetryLoading && (
              <div style={{ marginBottom: 'var(--space-5)' }}>
                <ShutterLoader dark label="Synchronizing live hostel wings…" rows={1} />
              </div>
            )}

            <div className="od-hero-grid">
              {/* Left Editorial Column on Shaded Stage */}
              <div>
                <h1 className="od-display-xl" style={{ color: 'var(--text-inverse)' }}>
                  <MaskedLineReveal mode="mount" delay={0.56} duration={0.76}>
                    <span>Hostel allocation and</span>
                  </MaskedLineReveal>
                  <MaskedLineReveal mode="mount" delay={0.66} duration={0.76}>
                    <span>
                      gate verification, built with{' '}
                      <span style={{ color: 'var(--brand-brass-hover)', fontStyle: 'italic' }}>
                        order.
                      </span>
                    </span>
                  </MaskedLineReveal>
                </h1>

                <MaskedLineReveal mode="mount" delay={0.78} duration={0.72}>
                  <p className="od-hero-lead">
                    Zero paper registers. Lock a hostel bed in 10 minutes, clear warden check-ins, and scan offline-ready QR gate passes in one auditable campus ledger.
                  </p>
                </MaskedLineReveal>

                <ThresholdReveal mode="mount" direction="center" delay={0.88} duration={0.58}>
                  <div className="od-hero-cta-row">
                    <Link to="/student/beds" className="od-btn od-btn--primary od-btn--lg">
                      Explore Bed &amp; Room Grid
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                    <Link to="/guard/scanner" className="od-btn od-btn--secondary od-btn--lg">
                      Guard Scanner
                    </Link>
                  </div>
                </ThresholdReveal>

                {/* 1px Ruled Telemetry Ledger Strip */}
                <ThresholdReveal mode="mount" direction="center" delay={0.96} duration={0.58}>
                  <div className="od-ledger-strip">
                    <div className="od-ledger-cell">
                      <span className="od-label-caps">Room Hold</span>
                      <span className="od-ledger-value od-mono" style={{ color: 'var(--brand-primary-on-dark)' }}>
                        10 Minutes
                      </span>
                      <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
                        Exclusive checkout lock
                      </span>
                    </div>

                    <div className="od-ledger-cell">
                      <span className="od-label-caps">Gate Pass</span>
                      <span className="od-ledger-value od-mono" style={{ color: 'var(--brand-brass-hover)' }}>
                        Signed QR
                      </span>
                      <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
                        Works even offline
                      </span>
                    </div>

                    <div className="od-ledger-cell">
                      <span className="od-label-caps">Semester Fee</span>
                      <span className="od-ledger-value od-mono" style={{ color: 'var(--text-inverse)' }}>
                        ₹{activeWing.feePerSem.toLocaleString('en-IN')}
                      </span>
                      <span style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-inverse-muted)' }}>
                        {activeWing.code} standard room
                      </span>
                    </div>
                  </div>
                </ThresholdReveal>
              </div>

              {/* Right Floating Boundary-Free 3D Campus & GatePass */}
              <ThresholdReveal mode="mount" direction="right" delay={0.72} duration={0.64}>
                <div id="wing-preview-slot" className="od-stage-shell">
                  {wings.length > 1 && (
                    <div
                      role="tablist"
                      aria-label="Select hostel wing"
                      style={{
                        display: 'flex',
                        gap: 'var(--space-2)',
                        marginBottom: 'var(--space-3)',
                        flexWrap: 'wrap',
                      }}
                    >
                      {wings.map((w) => {
                        const active = w.id === activeWing.id;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setSelectedWingId(w.id)}
                            className={`od-btn od-btn--xs ${active ? 'od-btn--primary' : 'od-btn--ghost'}`}
                            style={{
                              color: active ? undefined : 'var(--text-inverse-muted)',
                              borderColor: active ? undefined : 'var(--border-dark-hairline)',
                            }}
                          >
                            <span className="od-mono">{w.code}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <HostelWingExplorer
                    wing={activeWing}
                    selectedRoom={selectedRoomId}
                    onSelectRoom={(room) => setSelectedRoomId(room.id)}
                    darkStage
                  />
                </div>
              </ThresholdReveal>
            </div>
          </div>
        </section>
      </DoubleDoorEntrance>

      {/* ── Sand Beige Typographic Doorway Directory ──────────────────────── */}
      <div className="od-landing-editorial">
        <section className="od-landing-section" style={{ paddingBlock: 'clamp(56px, 8vw, 112px)' }}>
          <div className="od-container">
            <ScrollDoorBand>
              <div className="od-section-head" style={{ marginBottom: 'var(--space-6)' }}>
                <h2 className="od-display-lg">Choose your door.</h2>
                <Link to="/profile/settings" className="od-btn od-btn--secondary od-btn--sm">
                  Profile Settings
                </Link>
              </div>
            </ScrollDoorBand>

            <div className="od-door-directory">
              {DOOR_DIRECTORY.map((door, idx) => (
                <ScrubReveal key={door.href} index={idx} direction="left">
                  <Link to={door.href} className="od-door-entry">
                    <div className="od-door-entry-main">
                      <span className="od-door-entry-title">{door.title}</span>
                      <span className="od-door-entry-desc">{door.description}</span>
                    </div>
                    <span className="od-door-entry-arrow">ENTER →</span>
                  </Link>
                </ScrubReveal>
              ))}
            </div>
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
