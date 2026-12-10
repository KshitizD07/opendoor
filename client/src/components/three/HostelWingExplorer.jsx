import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Box, Layers } from 'lucide-react';
import HostelWingSchematic2D from './HostelWingSchematic2D';
import Badge from '@/components/ui/Badge';
import { resolveWingRooms } from '@/lib/demoData';

const LazyHostelWing3D = lazy(() => import('./HostelWing3D'));

const ROOM_STATE_BADGE = {
  available: { label: 'Available', variant: 'success' },
  soft_locked: { label: '10m Hold', variant: 'warning' },
  assigned: { label: 'Occupied', variant: 'neutral' },
  yours: { label: 'Assigned to You', variant: 'gold' },
  blocked: { label: 'Maintenance', variant: 'danger' },
};

class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function detectWebGLSupport() {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

/**
 * Lazy-loads the 3D Architectural Campus & GatePass Explorer whenever WebGL is
 * supported (desktop, tablet, and mobile). Falls back cleanly to the 2D schematic
 * ONLY when prefers-reduced-motion: reduce is active, WebGL fails, or the user
 * explicitly toggles 2D mode.
 */
export default function HostelWingExplorer({
  wing,
  selectedRoom,
  onSelectRoom,
  darkStage = true,
}) {
  const containerRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [mode, setMode] = useState('auto'); // 'auto' | '2d' | '3d'
  const [activeFloor, setActiveFloor] = useState('all');
  const [webglReady, setWebglReady] = useState(() => detectWebGLSupport());
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const wingRooms = resolveWingRooms(wing);
  const activeRoom = wingRooms.find((r) => r.id === selectedRoom) ?? wingRooms[0];
  const roomBadge = ROOM_STATE_BADGE[activeRoom.state] ?? ROOM_STATE_BADGE.available;

  // Reset floor isolation when switching wings
  useEffect(() => {
    setActiveFloor('all');
  }, [wing?.id]);

  useEffect(() => {
    setWebglReady(detectWebGLSupport());
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();

    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    mq.addListener?.(sync);
    return () => mq.removeListener?.(sync);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 160) {
      setInView(true);
      return undefined;
    }

    setInView(false);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '160px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const canUse3D = webglReady && !reducedMotion;
  const show3D =
    inView &&
    ((mode === 'auto' && canUse3D) || (mode === '3d' && webglReady));

  const fallback2D = (
    <HostelWingSchematic2D
      wing={wing}
      selectedRoom={activeRoom.id}
      activeFloor={activeFloor}
      onSelectFloor={setActiveFloor}
      onSelectRoom={onSelectRoom}
      darkStage={darkStage}
    />
  );

  const inspectUrl = `/student/beds?hostel=${encodeURIComponent(wing.id)}&room=${encodeURIComponent(activeRoom.id)}`;

  return (
    <div ref={containerRef} style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <span
          className="od-mono"
          style={{
            fontSize: '11px',
            color: darkStage ? 'var(--brand-gold)' : 'var(--text-secondary)',
          }}
        >
          {show3D
            ? `3D ARCHITECTURAL STAGE · ${wing.floors.length} FLOORS`
            : reducedMotion
              ? `2D SCHEMATIC (REDUCED MOTION) · ${wing.floors.length} FLOORS`
              : `2D ARCHITECTURAL SCHEMATIC · ${wing.floors.length} FLOORS`}
        </span>
        {webglReady && (
          <button
            type="button"
            className="od-btn od-btn--ghost od-btn--xs"
            onClick={() => setMode(show3D ? '2d' : '3d')}
          >
            {show3D ? <Layers size={13} aria-hidden="true" /> : <Box size={13} aria-hidden="true" />}
            {show3D ? '2D Schematic' : 'Enable 3D'}
          </button>
        )}
      </div>

      {show3D ? (
        <WebGLErrorBoundary fallback={fallback2D}>
          <Suspense fallback={fallback2D}>
            <LazyHostelWing3D
              wing={wing}
              selectedRoom={activeRoom.id}
              activeFloor={activeFloor}
              onSelectFloor={setActiveFloor}
              onSelectRoom={onSelectRoom}
            />
          </Suspense>
        </WebGLErrorBoundary>
      ) : (
        fallback2D
      )}

      {/* Selected Room Readout & Action Bridge */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '10px 12px',
          backgroundColor: darkStage ? 'var(--bg-stage)' : 'var(--bg-surface)',
          border: `1px solid ${darkStage ? 'var(--border-dark-hairline)' : 'var(--border-hairline)'}`,
          borderRadius: 'var(--radius-sm)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            className="od-mono"
            style={{
              fontWeight: 700,
              fontSize: 'var(--text-body-sm)',
              color: darkStage ? 'var(--text-inverse)' : 'var(--text-primary)',
            }}
          >
            {activeRoom.id}
          </span>
          <span style={{ fontSize: '12px', color: darkStage ? 'var(--text-inverse-muted)' : 'var(--text-secondary)' }}>
            Fl {activeRoom.floor}
          </span>
          <Badge variant={roomBadge.variant} dot size="sm">
            {roomBadge.label}
          </Badge>
          <span
            className="od-mono"
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: darkStage ? 'var(--brand-gold)' : 'var(--text-primary)',
            }}
          >
            ₹{activeRoom.tariff.toLocaleString('en-IN')}
          </span>
        </div>

        <Link
          to={inspectUrl}
          className="od-btn od-btn--xs od-btn--gold"
          style={{ gap: '4px' }}
        >
          Inspect / Hold Room <ArrowRight size={12} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
