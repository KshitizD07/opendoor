import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  Compass,
  Eye,
  Layers,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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

const CAMERA_PRESETS = [
  { id: 'overview', label: 'Wing', icon: Compass },
  { id: 'atrium', label: 'Atrium', icon: Eye },
  { id: 'room', label: 'Room', icon: ZoomIn },
  { id: 'gatepass', label: 'GatePass', icon: QrCode },
];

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
 * Unified Architectural Campus & GatePass Explorer.
 * Consolidates wing selection, floor isolation, camera presets, and 2D/3D mode
 * into a single HUD rail while lazy-loading WebGL and preserving 2D parity.
 */
export default function HostelWingExplorer({
  wings,
  wing,
  onSelectWing,
  selectedRoom,
  onSelectRoom,
  darkStage = true,
}) {
  const containerRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [mode, setMode] = useState('auto'); // 'auto' | '2d' | '3d'
  const [activeFloor, setActiveFloor] = useState('all');
  const [focusPreset, setFocusPreset] = useState('overview');
  const [autoRotate, setAutoRotate] = useState(true);
  const [viewCommand, setViewCommand] = useState({ type: null, delta: 0, nonce: 0 });
  const [webglReady, setWebglReady] = useState(() => detectWebGLSupport());
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const floors = wing?.floors?.length ? wing.floors : [1, 2, 3];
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

  const handleResetView = () => {
    setActiveFloor('all');
    setFocusPreset('overview');
    setViewCommand((prev) => ({ type: 'reset', delta: 0, nonce: prev.nonce + 1 }));
  };

  const handleZoom = (delta) => {
    setViewCommand((prev) => ({ type: 'zoom', delta, nonce: prev.nonce + 1 }));
  };

  const fallback2D = (
    <HostelWingSchematic2D
      wing={wing}
      selectedRoom={activeRoom.id}
      activeFloor={activeFloor}
      onSelectFloor={setActiveFloor}
      onSelectRoom={onSelectRoom}
      darkStage={darkStage}
      showFloorControls={false}
    />
  );

  const inspectUrl = `/student/beds?hostel=${encodeURIComponent(wing.id)}&room=${encodeURIComponent(activeRoom.id)}`;

  return (
    <div ref={containerRef} style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
      {/* Single Consolidated Architectural HUD Rail */}
      <div className="od-hud-rail">
        <div className="od-hud-group">
          {Array.isArray(wings) && wings.length > 0 && onSelectWing && (
            <>
              <div className="od-hud-group" role="tablist" aria-label="Select hostel wing">
                {wings.map((item) => {
                  const active = item.id === wing.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => onSelectWing(item.id)}
                      className={`od-btn od-btn--xs ${active ? 'od-btn--gold' : 'od-btn--secondary'}`}
                    >
                      <span className="od-mono">{item.code}</span>
                    </button>
                  );
                })}
              </div>
              <span className="od-hud-divider" aria-hidden="true" />
            </>
          )}

          <div className="od-hud-group" role="group" aria-label="Isolate floor level">
            <button
              type="button"
              onClick={() => setActiveFloor('all')}
              className={`od-btn od-btn--xs ${activeFloor === 'all' ? 'od-btn--gold' : 'od-btn--ghost'}`}
            >
              All
            </button>
            {floors.map((fl) => {
              const active = Number(activeFloor) === Number(fl);
              return (
                <button
                  key={fl}
                  type="button"
                  onClick={() => setActiveFloor(fl)}
                  className={`od-btn od-btn--xs ${active ? 'od-btn--gold' : 'od-btn--ghost'}`}
                >
                  <span className="od-mono">F{fl}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="od-hud-group">
          {show3D && (
            <>
              <div className="od-hud-group" role="group" aria-label="3D camera focus presets">
                {CAMERA_PRESETS.map((preset) => {
                  const Icon = preset.icon;
                  const active = focusPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setFocusPreset(preset.id)}
                      className={`od-btn od-btn--xs ${active ? 'od-btn--gold' : 'od-btn--ghost'}`}
                    >
                      <Icon size={12} aria-hidden="true" />
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <span className="od-hud-divider" aria-hidden="true" />

              <div className="od-hud-group">
                <button
                  type="button"
                  className="od-btn od-btn--xs od-btn--ghost"
                  aria-label="Zoom in 3D view"
                  onClick={() => handleZoom(-0.55)}
                >
                  <ZoomIn size={12} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="od-btn od-btn--xs od-btn--ghost"
                  aria-label="Zoom out 3D view"
                  onClick={() => handleZoom(0.55)}
                >
                  <ZoomOut size={12} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="od-btn od-btn--xs od-btn--ghost"
                  aria-label={autoRotate ? 'Pause 3D rotation' : 'Resume 3D rotation'}
                  title={autoRotate ? 'Pause slow orbit' : 'Resume slow orbit'}
                  onClick={() => setAutoRotate((r) => !r)}
                >
                  {autoRotate ? <Pause size={12} aria-hidden="true" /> : <Play size={12} aria-hidden="true" />}
                </button>
                <button
                  type="button"
                  className="od-btn od-btn--xs od-btn--ghost"
                  aria-label="Reset 3D camera"
                  onClick={handleResetView}
                >
                  <RotateCcw size={12} aria-hidden="true" />
                </button>
              </div>
            </>
          )}

          {webglReady && (
            <button
              type="button"
              className="od-btn od-btn--secondary od-btn--xs"
              onClick={() => setMode(show3D ? '2d' : '3d')}
              aria-label={show3D ? 'Switch to 2D schematic' : 'Switch to 3D stage'}
            >
              {show3D ? <Layers size={12} aria-hidden="true" /> : <Box size={12} aria-hidden="true" />}
              {show3D ? '2D' : '3D'}
            </button>
          )}
        </div>
      </div>

      {show3D ? (
        <WebGLErrorBoundary fallback={fallback2D}>
          <Suspense fallback={fallback2D}>
            <LazyHostelWing3D
              wing={wing}
              selectedRoom={activeRoom.id}
              activeFloor={activeFloor}
              focusPreset={focusPreset}
              onFocusPresetChange={setFocusPreset}
              viewCommand={viewCommand}
              onSelectRoom={onSelectRoom}
              autoRotate={autoRotate && !reducedMotion}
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
          backgroundColor: darkStage ? 'rgba(20, 25, 32, 0.72)' : 'var(--bg-surface)',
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
            Fl {activeRoom.floor} · {reducedMotion ? 'Reduced Motion 2D' : show3D ? '3D Stage' : '2D Schematic'}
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
