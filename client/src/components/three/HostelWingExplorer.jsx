import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import HostelWingSchematic2D from './HostelWingSchematic2D';
import { resolveWingRooms } from '@/lib/demoData';

const LazyHostelWing3D = lazy(() => import('./HostelWing3D'));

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
  wing,
  selectedRoom,
  onSelectRoom,
  darkStage = true,
  minimal = false,
}) {
  const containerRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [isVisibleOnScreen, setIsVisibleOnScreen] = useState(true);
  const [mode, setMode] = useState('auto'); // 'auto' | '2d' | '3d'
  const [activeFloor, setActiveFloor] = useState('all');
  const [focusPreset, setFocusPreset] = useState('overview');
  const [autoRotate] = useState(true);
  const [viewCommand] = useState({ type: null, delta: 0, nonce: 0 });
  const [webglReady, setWebglReady] = useState(() => detectWebGLSupport());
  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const wingRooms = resolveWingRooms(wing);
  const activeRoom = wingRooms.find((r) => r.id === selectedRoom) ?? wingRooms[0];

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
      setIsVisibleOnScreen(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible) setInView(true);
        setIsVisibleOnScreen(visible);
      },
      { rootMargin: '80px' }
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
      showFloorControls={false}
    />
  );

  return (
    <div ref={containerRef} style={{ minWidth: 0 }}>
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
              autoRotate={autoRotate && isVisibleOnScreen && !reducedMotion}
            />
          </Suspense>
        </WebGLErrorBoundary>
      ) : (
        fallback2D
      )}
    </div>
  );
}
