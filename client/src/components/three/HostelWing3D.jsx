import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { resolveWingRooms } from '@/lib/demoData';

const ROOM_STATE_PALETTE = {
  available: { fill: '#114B38', emissive: '#34D399', emissiveIntensity: 0.45, label: 'Available' },
  soft_locked: { fill: '#8A5612', emissive: '#F3B753', emissiveIntensity: 0.48, label: '10m Hold' },
  assigned: { fill: '#3A424D', emissive: '#E7DEC9', emissiveIntensity: 0.24, label: 'Occupied' },
  yours: { fill: '#5B21B6', emissive: '#A855F7', emissiveIntensity: 0.72, label: 'Yours' },
  blocked: { fill: '#7B2D18', emissive: '#E0643E', emissiveIntensity: 0.45, label: 'Maint' },
};

/**
 * Generates a crisp procedural QR + Digital GatePass CanvasTexture synced to the active wing/room.
 */
function createGatePassTexture({ wingCode = 'NIL-B', curfew = '22:00 IST', roomId = 'B-204' }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Obsidian card background
  ctx.fillStyle = '#0E1217';
  ctx.fillRect(0, 0, 512, 320);

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(168, 85, 247, 0.16)';
  ctx.lineWidth = 1;
  for (let x = 24; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 320);
    ctx.stroke();
  }

  // Electric purple outer hairline border
  ctx.strokeStyle = '#A855F7';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 484, 292);

  // Header kicker
  ctx.fillStyle = '#C084FC';
  ctx.font = '600 14px monospace';
  ctx.fillText('OPENDOOR · DIGITAL GATEPASS', 34, 48);

  // Status badge pill
  ctx.fillStyle = '#102B20';
  ctx.fillRect(34, 64, 156, 26);
  ctx.strokeStyle = '#34D399';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(34, 64, 156, 26);
  ctx.fillStyle = '#5CD6A0';
  ctx.font = '700 12px monospace';
  ctx.fillText('JWT VERIFIED · OK', 46, 81);

  // Main Pass ID & Room
  ctx.fillStyle = '#F5F0E6';
  ctx.font = '700 26px monospace';
  ctx.fillText('GP-2026-8812', 34, 134);

  ctx.fillStyle = '#9BA5B2';
  ctx.font = '500 16px sans-serif';
  ctx.fillText('Aarav Mehta · 2026CS0412', 34, 166);
  ctx.fillStyle = '#F5F0E6';
  ctx.font = '600 15px monospace';
  ctx.fillText(`${wingCode} · Room ${roomId}`, 34, 194);

  // Divider
  ctx.strokeStyle = '#232B35';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(34, 224);
  ctx.lineTo(310, 224);
  ctx.stroke();

  // Footer curfew metadata
  ctx.fillStyle = '#C084FC';
  ctx.font = '600 13px monospace';
  ctx.fillText(`CURFEW ${curfew}`, 34, 254);
  ctx.fillStyle = '#9BA5B2';
  ctx.font = '500 12px monospace';
  ctx.fillText('JTI: jti_9a2f7c01e4', 34, 278);

  // Crisp QR Matrix on right side
  const qrX = 338;
  const qrY = 82;
  const qrSize = 140;
  ctx.fillStyle = '#F5F0E6';
  ctx.fillRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16);

  const cells = 11;
  const cellPx = qrSize / cells;
  const seed = (wingCode + roomId).split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  ctx.fillStyle = '#0B0E11';
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const inFinder =
        (r < 3 && c < 3) ||
        (r < 3 && c >= cells - 3) ||
        (r >= cells - 3 && c < 3);
      const isCenterFinder =
        (r === 1 && c === 1) ||
        (r === 1 && c === cells - 2) ||
        (r === cells - 2 && c === 1);
      const pseudoBit = ((r * 7 + c * 13 + r * c + seed) % 5) < 2;
      if (inFinder || pseudoBit) {
        if (inFinder && !isCenterFinder && (r === 1 || c === 1 || r === cells - 2 || c === cells - 2)) {
          if (r === 0 || r === 2 || r === cells - 1 || r === cells - 3 || c === 0 || c === 2 || c === cells - 1 || c === cells - 3) {
            ctx.fillRect(qrX + c * cellPx, qrY + r * cellPx, cellPx - 0.5, cellPx - 0.5);
          }
        } else {
          ctx.fillRect(qrX + c * cellPx, qrY + r * cellPx, cellPx - 0.5, cellPx - 0.5);
        }
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Generates a soft radial ground contact shadow texture for the obsidian plinth.
 */
function createContactShadowTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Creates crisp architectural drafting grid lines on the ground plinth.
 */
function createPlinthGridGeometry() {
  const points = [];
  const halfW = 3.0;
  const halfD = 1.88;
  const step = 0.6;
  for (let x = -halfW; x <= halfW + 0.001; x += step) {
    points.push(x, 0, -halfD, x, 0, halfD);
  }
  for (let z = -halfD; z <= halfD + 0.001; z += step) {
    points.push(-halfW, 0, z, halfW, 0, z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return geometry;
}

function getCameraGoal({ focusPreset, floorCount, activeRoom, activeFloor, orbitOffset, autoYaw = 0 }) {
  const floorStep = 0.68;
  const baseY = -((floorCount - 1) * floorStep) / 2 - 0.25;

  if (focusPreset === 'gatepass') {
    const target = new THREE.Vector3(2.85, 0.3, 0.72);
    const yaw = -0.22 + orbitOffset.yaw * 0.45;
    const pitch = 0.12 + orbitOffset.pitch * 0.35;
    const dist = Math.max(2.05, Math.min(4.2, 2.65 + orbitOffset.zoom * 0.5));
    return {
      target,
      position: new THREE.Vector3(
        target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        target.y + Math.sin(pitch) * dist,
        target.z + Math.cos(yaw) * Math.cos(pitch) * dist
      ),
    };
  }

  if (focusPreset === 'room' && activeRoom) {
    const roomY = baseY + (activeRoom.floor - 1) * floorStep + 0.28;
    const target = new THREE.Vector3(activeRoom.x * 1.15, roomY, activeRoom.z * 1.08);
    const sideSign = activeRoom.z >= 0 ? 1 : -1;
    const yaw = activeRoom.x * 0.25 + orbitOffset.yaw * 0.65;
    const pitch = 0.24 + orbitOffset.pitch * 0.45;
    const dist = Math.max(2.6, Math.min(5.5, 3.6 + orbitOffset.zoom * 0.7));
    return {
      target,
      position: new THREE.Vector3(
        target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
        target.y + Math.sin(pitch) * dist,
        target.z + sideSign * Math.cos(yaw) * Math.cos(pitch) * dist
      ),
    };
  }

  if (focusPreset === 'atrium') {
    const target = new THREE.Vector3(0, 0.15, 0);
    const yaw = 0.16 + orbitOffset.yaw + autoYaw;
    const pitch = 0.18 + orbitOffset.pitch;
    const dist = Math.max(3.6, Math.min(8.2, 5.1 + floorCount * 0.28 + orbitOffset.zoom));
    return {
      target,
      position: new THREE.Vector3(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        target.y + Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      ),
    };
  }

  // Default: Campus Wing Overview (nudges vertically toward isolated floor when filtered)
  const floorFocusY =
    activeFloor !== 'all' ? baseY + (Number(activeFloor) - 1) * floorStep + 0.18 : 0.05;
  const target = new THREE.Vector3(0.55, floorFocusY, 0.1);
  const yaw = -0.62 + orbitOffset.yaw + autoYaw;
  const pitch = 0.42 + orbitOffset.pitch;
  const dist = Math.max(4.5, Math.min(10.5, 6.8 + floorCount * 0.42 + orbitOffset.zoom));
  return {
    target,
    position: new THREE.Vector3(
      target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      target.y + Math.sin(pitch) * dist,
      target.z + Math.cos(yaw) * Math.cos(pitch) * dist
    ),
  };
}

function CameraRig({
  focusPreset,
  floorCount,
  activeRoom,
  activeFloor,
  orbitOffset,
  shouldAutoRotate,
  resetNonce,
}) {
  const { camera, invalidate } = useThree();
  const currentPos = useRef(new THREE.Vector3(5.8, 3.4, 5.6));
  const currentTarget = useRef(new THREE.Vector3(0.55, 0.05, 0.1));
  const initialized = useRef(false);
  const autoYawRef = useRef(0);

  useEffect(() => {
    autoYawRef.current = 0;
    invalidate();
  }, [resetNonce, invalidate]);

  useEffect(() => {
    const goal = getCameraGoal({
      focusPreset,
      floorCount,
      activeRoom,
      activeFloor,
      orbitOffset,
      autoYaw: autoYawRef.current,
    });
    if (!initialized.current) {
      currentPos.current.copy(goal.position);
      currentTarget.current.copy(goal.target);
      camera.position.copy(goal.position);
      camera.lookAt(goal.target);
      initialized.current = true;
    }
    invalidate();
  }, [camera, focusPreset, floorCount, activeRoom, activeFloor, orbitOffset, shouldAutoRotate, invalidate]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (shouldAutoRotate) {
      autoYawRef.current += dt * 0.068;
    }

    const goal = getCameraGoal({
      focusPreset,
      floorCount,
      activeRoom,
      activeFloor,
      orbitOffset,
      autoYaw: autoYawRef.current,
    });

    const alpha = 1 - Math.exp(-7.5 * dt);
    currentPos.current.lerp(goal.position, alpha);
    currentTarget.current.lerp(goal.target, alpha);

    camera.position.copy(currentPos.current);
    camera.lookAt(currentTarget.current);

    const posDist = currentPos.current.distanceTo(goal.position);
    const targetDist = currentTarget.current.distanceTo(goal.target);
    if (shouldAutoRotate || posDist > 0.004 || targetDist > 0.004) {
      invalidate();
    }
  });

  return null;
}

function GatePassSpecimen({ geo, gatePassTexture, focusPreset, onFocusGatePass, dragMovedRef }) {
  const { invalidate } = useThree();
  const groupRef = useRef(null);
  const isPresented = focusPreset === 'gatepass';

  const targetRot = useMemo(
    () => (isPresented ? new THREE.Euler(0.03, -0.18, 0) : new THREE.Euler(-0.14, -0.36, 0.04)),
    [isPresented]
  );
  const targetY = isPresented ? 0.28 : 0.15;

  useEffect(() => {
    invalidate();
  }, [isPresented, gatePassTexture, invalidate]);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const alpha = 1 - Math.exp(-8 * Math.min(delta, 0.05));
    g.rotation.x += (targetRot.x - g.rotation.x) * alpha;
    g.rotation.y += (targetRot.y - g.rotation.y) * alpha;
    g.rotation.z += (targetRot.z - g.rotation.z) * alpha;
    g.position.y += (targetY - g.position.y) * alpha;

    const remaining =
      Math.abs(targetRot.x - g.rotation.x) +
      Math.abs(targetRot.y - g.rotation.y) +
      Math.abs(targetRot.z - g.rotation.z) +
      Math.abs(targetY - g.position.y);
    if (remaining > 0.002) {
      invalidate();
    }
  });

  return (
    <group
      ref={groupRef}
      position={[2.85, 0.15, 0.72]}
      rotation={[-0.14, -0.36, 0.04]}
      onClick={(e) => {
        e.stopPropagation();
        if (dragMovedRef.current) return;
        onFocusGatePass?.();
      }}
      onPointerOver={() => {
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      {/* Architectural Display Pedestal */}
      <mesh position={[0, -0.58, -0.05]} geometry={geo.passPedestal}>
        <meshStandardMaterial color="#13181E" roughness={0.5} metalness={0.45} />
      </mesh>
      <mesh position={[0, -0.47, -0.05]} rotation={[Math.PI / 2, 0, 0]} geometry={geo.passRing}>
        <meshStandardMaterial color="#A855F7" roughness={0.22} metalness={0.85} />
      </mesh>

      {/* Electric Purple Metallic Bezel */}
      <mesh geometry={geo.passBezel}>
        <meshStandardMaterial color="#9333EA" roughness={0.22} metalness={0.86} />
      </mesh>

      {/* Obsidian Card Body */}
      <mesh geometry={geo.passCardBody}>
        <meshStandardMaterial color="#0B0E11" roughness={0.38} metalness={0.45} />
      </mesh>

      {/* Front Etched QR & Metadata Face */}
      {gatePassTexture && (
        <mesh position={[0, 0, 0.025]} geometry={geo.passFace}>
          <meshStandardMaterial
            map={gatePassTexture}
            roughness={0.32}
            metalness={0.12}
            emissive="#FFFFFF"
            emissiveMap={gatePassTexture}
            emissiveIntensity={isPresented ? 0.34 : 0.22}
          />
        </mesh>
      )}

      {/* Back Face */}
      <mesh position={[0, 0, -0.025]} rotation={[0, Math.PI, 0]} geometry={geo.passFace}>
        <meshStandardMaterial color="#141920" roughness={0.45} metalness={0.35} />
      </mesh>

      {/* Live Emerald Verification Beacon */}
      <mesh position={[0.52, 0.30, 0.03]} geometry={geo.passBeacon}>
        <meshStandardMaterial color="#34B38A" emissive="#34B38A" emissiveIntensity={1.2} />
      </mesh>
    </group>
  );
}

function ArchitecturalCampusScene({
  wing,
  selectedRoom,
  activeFloor,
  focusPreset,
  onSelectRoom,
  onFocusGatePass,
  dragMovedRef,
}) {
  const { invalidate } = useThree();
  const [hoveredRoomId, setHoveredRoomId] = useState(null);
  const floorCount = wing?.floors?.length ?? 3;
  const floorStep = 0.68;
  const wingRooms = resolveWingRooms(wing);
  const yBase = -((floorCount - 1) * floorStep) / 2 - 0.25;
  const totalHeight = floorCount * floorStep;

  const gatePassTexture = useMemo(
    () =>
      createGatePassTexture({
        wingCode: wing?.code || 'NIL-B',
        curfew: wing?.curfew || '22:00 IST',
        roomId: selectedRoom || wingRooms[0]?.id || 'B-204',
      }),
    [wing?.code, wing?.curfew, selectedRoom, wingRooms]
  );

  const shadowTexture = useMemo(() => createContactShadowTexture(), []);

  // Shared procedural geometries for crisp architectural craft & low draw-call count
  const geo = useMemo(() => {
    const shadowPlane = new THREE.PlaneGeometry(7.2, 4.8);
    const plinthGrid = createPlinthGridGeometry();
    const outerPlaza = new THREE.BoxGeometry(6.1, 0.12, 3.85);
    const innerPodium = new THREE.BoxGeometry(5.15, 0.12, 3.05);
    const plazaGoldInlay = new THREE.BoxGeometry(5.26, 0.02, 3.16);
    const courtyardWater = new THREE.BoxGeometry(1.75, 0.03, 0.56);
    const stepGeo = new THREE.BoxGeometry(1.4, 0.05, 0.28);
    const bollardGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.22, 8);

    const slabCore = new THREE.BoxGeometry(4.45, 0.075, 2.38);
    const fasciaFrontBack = new THREE.BoxGeometry(4.52, 0.082, 0.045);
    const fasciaSide = new THREE.BoxGeometry(0.045, 0.082, 2.42);
    const slabEdges = new THREE.EdgesGeometry(slabCore);

    const columnShaft = new THREE.CylinderGeometry(0.055, 0.064, totalHeight + 0.14, 12);
    const columnCap = new THREE.BoxGeometry(0.16, 0.05, 0.16);

    const atriumGlass = new THREE.BoxGeometry(1.12, totalHeight + 0.24, 2.48);
    const atriumFrame = new THREE.EdgesGeometry(atriumGlass);
    const skybridge = new THREE.BoxGeometry(1.04, 0.04, 0.72);

    const roofCanopy = new THREE.BoxGeometry(4.65, 0.08, 2.52);
    const pergolaBeam = new THREE.BoxGeometry(0.08, 0.06, 2.25);
    const skylightCurb = new THREE.BoxGeometry(1.26, 0.08, 1.38);
    const skylightGlass = new THREE.BoxGeometry(1.14, 0.14, 1.24);
    const skylightEdges = new THREE.EdgesGeometry(skylightGlass);

    // Recessed bay architecture: outer frame + glazed glass + mullions + louvers + balcony sill
    const bayFrame = new THREE.BoxGeometry(0.92, 0.44, 0.76);
    const bayEdges = new THREE.EdgesGeometry(bayFrame);
    const bayGlass = new THREE.BoxGeometry(0.84, 0.36, 0.68);
    const bayMullion = new THREE.BoxGeometry(0.04, 0.42, 0.78);
    const bayTransom = new THREE.BoxGeometry(0.88, 0.035, 0.77);
    const bayLouver = new THREE.BoxGeometry(0.03, 0.42, 0.82);
    const bayBalcony = new THREE.BoxGeometry(0.94, 0.025, 0.86);

    // 3D GatePass Specimen + pedestal
    const passPedestal = new THREE.CylinderGeometry(0.32, 0.42, 0.22, 20);
    const passRing = new THREE.TorusGeometry(0.35, 0.014, 10, 32);
    const passCardBody = new THREE.BoxGeometry(1.22, 0.76, 0.045);
    const passBezel = new THREE.BoxGeometry(1.26, 0.80, 0.03);
    const passFace = new THREE.PlaneGeometry(1.18, 0.73);
    const passBeacon = new THREE.SphereGeometry(0.032, 12, 12);

    return {
      shadowPlane,
      plinthGrid,
      outerPlaza,
      innerPodium,
      plazaGoldInlay,
      courtyardWater,
      stepGeo,
      bollardGeo,
      slabCore,
      fasciaFrontBack,
      fasciaSide,
      slabEdges,
      columnShaft,
      columnCap,
      atriumGlass,
      atriumFrame,
      skybridge,
      roofCanopy,
      pergolaBeam,
      skylightCurb,
      skylightGlass,
      skylightEdges,
      bayFrame,
      bayEdges,
      bayGlass,
      bayMullion,
      bayTransom,
      bayLouver,
      bayBalcony,
      passPedestal,
      passRing,
      passCardBody,
      passBezel,
      passFace,
      passBeacon,
    };
  }, [totalHeight]);

  useEffect(() => {
    return () => {
      Object.values(geo).forEach((item) => item.dispose?.());
    };
  }, [geo]);

  useEffect(() => {
    return () => {
      gatePassTexture?.dispose?.();
    };
  }, [gatePassTexture]);

  useEffect(() => {
    return () => {
      shadowTexture?.dispose?.();
    };
  }, [shadowTexture]);

  useEffect(() => {
    invalidate();
  }, [activeFloor, wing?.id, selectedRoom, invalidate]);

  const columnPositions = useMemo(
    () => [
      [-2.14, 1.12],
      [-0.72, 1.12],
      [0.72, 1.12],
      [2.14, 1.12],
      [-2.14, -1.12],
      [2.14, -1.12],
    ],
    []
  );

  return (
    <group>
      {/* ── Architectural Campus Wing Group ───────────────────────────────── */}
      <group position={[0, yBase, 0]}>
        {/* Ground Contact Shadow & Drafting Grid Hairlines */}
        {shadowTexture && (
          <mesh position={[0, -0.33, 0]} rotation={[-Math.PI / 2, 0, 0]} geometry={geo.shadowPlane}>
            <meshBasicMaterial map={shadowTexture} transparent depthWrite={false} opacity={0.85} />
          </mesh>
        )}
        <lineSegments position={[0, -0.195, 0]} geometry={geo.plinthGrid}>
          <lineBasicMaterial color="#2C3542" transparent opacity={0.55} />
        </lineSegments>

        {/* Stepped Obsidian/Slate Plaza Plinth */}
        <mesh position={[0, -0.26, 0]} geometry={geo.outerPlaza}>
          <meshStandardMaterial color="#13181E" roughness={0.82} metalness={0.14} />
        </mesh>
        <mesh position={[0, -0.19, 0]} geometry={geo.plazaGoldInlay}>
          <meshStandardMaterial color="#A855F7" roughness={0.28} metalness={0.78} />
        </mesh>
        <mesh position={[0, -0.14, 0]} geometry={geo.innerPodium}>
          <meshStandardMaterial color="#1B222A" roughness={0.75} metalness={0.12} />
        </mesh>

        {/* Entrance Steps & Courtyard Reflecting Strip */}
        <mesh position={[0, -0.13, 1.56]} geometry={geo.stepGeo}>
          <meshStandardMaterial color="#27303D" roughness={0.65} />
        </mesh>
        <mesh position={[0, -0.09, 1.38]} geometry={geo.stepGeo}>
          <meshStandardMaterial color="#303A49" roughness={0.6} />
        </mesh>
        <mesh position={[-1.45, -0.07, 1.35]} geometry={geo.courtyardWater}>
          <meshStandardMaterial color="#114B38" roughness={0.15} metalness={0.35} emissive="#0B3728" emissiveIntensity={0.35} />
        </mesh>

        {/* Electric Purple & Sand Courtyard Bollard Lights */}
        {[-2.1, -0.78, 0.78, 2.1].map((bx) => (
          <mesh key={bx} position={[bx, -0.01, 1.58]} geometry={geo.bollardGeo}>
            <meshStandardMaterial color="#252D38" emissive="#C084FC" emissiveIntensity={0.65} roughness={0.3} />
          </mesh>
        ))}

        {/* Colonnade Structural Columns with Electric Purple Capitals & Bases */}
        {columnPositions.map(([cx, cz], idx) => (
          <group key={idx} position={[cx, totalHeight / 2 - 0.04, cz]}>
            <mesh geometry={geo.columnShaft}>
              <meshStandardMaterial color="#2A3340" roughness={0.42} metalness={0.48} />
            </mesh>
            <mesh position={[0, -(totalHeight + 0.1) / 2, 0]} geometry={geo.columnCap}>
              <meshStandardMaterial color="#9333EA" roughness={0.28} metalness={0.82} />
            </mesh>
            <mesh position={[0, (totalHeight + 0.1) / 2, 0]} geometry={geo.columnCap}>
              <meshStandardMaterial color="#9333EA" roughness={0.28} metalness={0.82} />
            </mesh>
          </group>
        ))}

        {/* Cantilevered Sand Beige Floor Slabs with Electric Purple Fascia Trim */}
        {Array.from({ length: floorCount }).map((_, fl) => {
          const floorNum = fl + 1;
          const isFloorDimmed = activeFloor !== 'all' && Number(activeFloor) !== floorNum;
          const slabY = fl * floorStep - 0.04;
          const slabOpacity = isFloorDimmed ? 0.24 : 1;

          return (
            <group key={fl} position={[0, slabY, 0]}>
              <mesh geometry={geo.slabCore}>
                <meshStandardMaterial
                  color="#E8DEC8"
                  roughness={0.6}
                  metalness={0.08}
                  transparent={isFloorDimmed}
                  opacity={slabOpacity}
                />
              </mesh>
              <lineSegments geometry={geo.slabEdges}>
                <lineBasicMaterial
                  color={isFloorDimmed ? '#48505B' : '#BFB094'}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.35 : 1}
                />
              </lineSegments>
              {/* Electric Purple Fascia Perimeter Trim */}
              <mesh position={[0, 0, 1.19]} geometry={geo.fasciaFrontBack}>
                <meshStandardMaterial
                  color="#A855F7"
                  roughness={0.26}
                  metalness={0.82}
                  transparent={isFloorDimmed}
                  opacity={slabOpacity}
                />
              </mesh>
              <mesh position={[0, 0, -1.19]} geometry={geo.fasciaFrontBack}>
                <meshStandardMaterial
                  color="#A855F7"
                  roughness={0.26}
                  metalness={0.82}
                  transparent={isFloorDimmed}
                  opacity={slabOpacity}
                />
              </mesh>
              <mesh position={[2.24, 0, 0]} geometry={geo.fasciaSide}>
                <meshStandardMaterial
                  color="#A855F7"
                  roughness={0.26}
                  metalness={0.82}
                  transparent={isFloorDimmed}
                  opacity={slabOpacity}
                />
              </mesh>
              <mesh position={[-2.24, 0, 0]} geometry={geo.fasciaSide}>
                <meshStandardMaterial
                  color="#A855F7"
                  roughness={0.26}
                  metalness={0.82}
                  transparent={isFloorDimmed}
                  opacity={slabOpacity}
                />
              </mesh>
            </group>
          );
        })}

        {/* Central Translucent Forest-Glass Atrium Core & Interior Skybridges */}
        <group position={[0, totalHeight / 2 - 0.02, 0]}>
          <mesh geometry={geo.atriumGlass}>
            <meshStandardMaterial
              color="#34D399"
              transparent
              opacity={0.2}
              roughness={0.12}
              metalness={0.25}
              depthWrite={false}
            />
          </mesh>
          <lineSegments geometry={geo.atriumFrame}>
            <lineBasicMaterial color="#A855F7" />
          </lineSegments>
          {Array.from({ length: Math.max(1, floorCount - 1) }).map((_, idx) => (
            <mesh
              key={idx}
              position={[0, -totalHeight / 2 + (idx + 1) * floorStep - 0.04, 0]}
              geometry={geo.skybridge}
            >
              <meshStandardMaterial color="#9333EA" roughness={0.32} metalness={0.72} />
            </mesh>
          ))}
        </group>

        {/* Rooftop Canopy Pavilion, Pergola Louvers & Glass Atrium Skylight Lantern */}
        <group position={[0, totalHeight + 0.02, 0]}>
          <mesh geometry={geo.roofCanopy}>
            <meshStandardMaterial color="#114B38" roughness={0.45} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0, 1.26]} geometry={geo.fasciaFrontBack}>
            <meshStandardMaterial color="#A855F7" roughness={0.24} metalness={0.85} />
          </mesh>
          {[-1.5, -0.75, 0, 0.75, 1.5].map((lx) => (
            <mesh key={lx} position={[lx, 0.07, 0]} geometry={geo.pergolaBeam}>
              <meshStandardMaterial color="#A855F7" roughness={0.3} metalness={0.78} />
            </mesh>
          ))}
          {/* Rooftop Skylight Lantern over Central Atrium */}
          <mesh position={[0, 0.08, 0]} geometry={geo.skylightCurb}>
            <meshStandardMaterial color="#252D38" roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.16, 0]} geometry={geo.skylightGlass}>
            <meshStandardMaterial
              color="#34D399"
              emissive="#A855F7"
              emissiveIntensity={0.34}
              transparent
              opacity={0.58}
              roughness={0.14}
              metalness={0.25}
            />
          </mesh>
          <lineSegments position={[0, 0.16, 0]} geometry={geo.skylightEdges}>
            <lineBasicMaterial color="#C084FC" />
          </lineSegments>
        </group>

        {/* Recessed Room Bays with Structural Mullions, Louvers & Warm Glazing */}
        {wingRooms.map((room, roomIndex) => {
          const isSelected = selectedRoom === room.id;
          const isHovered = hoveredRoomId === room.id;
          const isFloorDimmed = activeFloor !== 'all' && Number(activeFloor) !== room.floor;
          const palette = ROOM_STATE_PALETTE[room.state] ?? ROOM_STATE_PALETTE.available;
          const yPos = (room.floor - 1) * floorStep + 0.24;
          const bayX = room.x * 1.15;
          const bayZ = room.z * 1.08;
          const warmVariation = (roomIndex % 3) * 0.04;
          const baseEmissive = palette.emissiveIntensity + warmVariation;
          const emissiveLevel = isFloorDimmed
            ? 0.05
            : isSelected
              ? baseEmissive + 0.35
              : baseEmissive;

          return (
            <group
              key={room.id}
              position={[bayX, yPos, bayZ]}
              scale={isSelected ? [1.06, 1.08, 1.06] : isHovered ? [1.03, 1.03, 1.03] : [1, 1, 1]}
            >
              {/* Recessed Architectural Surround */}
              <mesh
                geometry={geo.bayFrame}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  setHoveredRoomId(room.id);
                  document.body.style.cursor = 'pointer';
                  invalidate();
                }}
                onPointerOut={() => {
                  setHoveredRoomId(null);
                  document.body.style.cursor = 'auto';
                  invalidate();
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (dragMovedRef.current) return;
                  onSelectRoom?.(room);
                  invalidate();
                }}
              >
                <meshStandardMaterial
                  color={isSelected ? '#2B3544' : '#1E252F'}
                  roughness={0.5}
                  metalness={0.35}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.26 : 1}
                />
              </mesh>

              {/* Glowing Interior Window Glazing */}
              <mesh geometry={geo.bayGlass}>
                <meshStandardMaterial
                  color={palette.fill}
                  emissive={palette.emissive}
                  emissiveIntensity={emissiveLevel}
                  roughness={0.18 + (roomIndex % 2) * 0.04}
                  metalness={0.2}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.22 : 1}
                />
              </mesh>

              {/* Structural Mullion, Transom, Sun Louvers & Balcony Sill */}
              <mesh geometry={geo.bayMullion}>
                <meshStandardMaterial
                  color={isSelected ? '#A855F7' : '#13181E'}
                  roughness={0.35}
                  metalness={0.65}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.28 : 1}
                />
              </mesh>
              <mesh geometry={geo.bayTransom}>
                <meshStandardMaterial
                  color={isSelected ? '#A855F7' : '#13181E'}
                  roughness={0.35}
                  metalness={0.65}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.28 : 1}
                />
              </mesh>
              <mesh position={[-0.44, 0, 0]} geometry={geo.bayLouver}>
                <meshStandardMaterial
                  color={isSelected ? '#A855F7' : '#2A3340'}
                  roughness={0.38}
                  metalness={0.6}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.24 : 1}
                />
              </mesh>
              <mesh position={[0.44, 0, 0]} geometry={geo.bayLouver}>
                <meshStandardMaterial
                  color={isSelected ? '#A855F7' : '#2A3340'}
                  roughness={0.38}
                  metalness={0.6}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.24 : 1}
                />
              </mesh>
              <mesh position={[0, -0.21, 0]} geometry={geo.bayBalcony}>
                <meshStandardMaterial
                  color={isSelected ? '#A855F7' : '#646D78'}
                  roughness={0.32}
                  metalness={0.72}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.24 : 1}
                />
              </mesh>

              {/* Crisp Selection Edge Highlight */}
              <lineSegments geometry={geo.bayEdges}>
                <lineBasicMaterial
                  color={isSelected ? '#C084FC' : isHovered ? '#F5F0E6' : '#3C4654'}
                  transparent={isFloorDimmed}
                  opacity={isFloorDimmed ? 0.2 : 1}
                />
              </lineSegments>
            </group>
          );
        })}
      </group>

      {/* ── Interactive 3D Digital GatePass Specimen ─────────────────────── */}
      <GatePassSpecimen
        geo={geo}
        gatePassTexture={gatePassTexture}
        focusPreset={focusPreset}
        onFocusGatePass={onFocusGatePass}
        dragMovedRef={dragMovedRef}
      />
    </group>
  );
}

/**
 * Interactive 3D Architectural Campus & Digital GatePass Showcase.
 * Mounted on an obsidian (#0B0E11) stage with damped orbit + wheel/pinch zoom,
 * floor isolation, studio/rim lighting, camera focus presets, and DPR [1, 2].
 */
export default function HostelWing3D({
  wing,
  selectedRoom,
  activeFloor = 'all',
  focusPreset: controlledPreset,
  onFocusPresetChange,
  viewCommand,
  onSelectRoom,
  autoRotate = true,
}) {
  const floors = wing?.floors?.length ? wing.floors : [1, 2, 3];
  const floorCount = floors.length;
  const wingRooms = resolveWingRooms(wing);
  const activeRoom = wingRooms.find((r) => r.id === selectedRoom) ?? wingRooms[0];

  const [internalPreset, setInternalPreset] = useState('overview');
  const focusPreset = controlledPreset ?? internalPreset;
  const [orbitOffset, setOrbitOffset] = useState({ yaw: 0, pitch: 0, zoom: 0 });
  const [isHovering, setIsHovering] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [resetNonce, setResetNonce] = useState(0);
  const stageRef = useRef(null);
  const pointersRef = useRef(new Map());
  const pinchDistanceRef = useRef(null);
  const dragMovedRef = useRef(false);
  const startPointerRef = useRef({ x: 0, y: 0 });
  const hoverResumeTimerRef = useRef(null);

  const isPresetOrbitable = focusPreset === 'overview' || focusPreset === 'atrium';
  const shouldAutoRotate = autoRotate && isPresetOrbitable && !isHovering && !isDragging;

  useEffect(() => () => {
    if (hoverResumeTimerRef.current) clearTimeout(hoverResumeTimerRef.current);
  }, []);

  // Reset orbit offset when parent HUD changes preset or issues zoom/reset command
  useEffect(() => {
    setOrbitOffset({ yaw: 0, pitch: 0, zoom: 0 });
  }, [focusPreset]);

  useEffect(() => {
    if (!viewCommand?.nonce) return;
    if (viewCommand.type === 'reset') {
      if (!controlledPreset) setInternalPreset('overview');
      setOrbitOffset({ yaw: 0, pitch: 0, zoom: 0 });
      setResetNonce((n) => n + 1);
    } else if (viewCommand.type === 'zoom') {
      setOrbitOffset((prev) => ({
        ...prev,
        zoom: Math.max(-2.0, Math.min(2.6, prev.zoom + (viewCommand.delta ?? 0))),
      }));
    }
  }, [viewCommand, controlledPreset]);

  // Non-passive wheel zoom listener so scrolling zooms the 3D scene smoothly without page jump
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const handleWheel = (e) => {
      e.preventDefault();
      const step = Math.sign(e.deltaY) * Math.min(0.45, Math.abs(e.deltaY) * 0.0025);
      setOrbitOffset((prev) => ({
        ...prev,
        zoom: Math.max(-2.0, Math.min(2.6, prev.zoom + step)),
      }));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const handleSelectPreset = (presetId) => {
    if (onFocusPresetChange) {
      onFocusPresetChange(presetId);
    } else {
      setInternalPreset(presetId);
    }
    setOrbitOffset({ yaw: 0, pitch: 0, zoom: 0 });
  };

  const handlePointerEnter = () => {
    if (hoverResumeTimerRef.current) {
      clearTimeout(hoverResumeTimerRef.current);
      hoverResumeTimerRef.current = null;
    }
    setIsHovering(true);
  };

  const handlePointerDown = (e) => {
    if (hoverResumeTimerRef.current) {
      clearTimeout(hoverResumeTimerRef.current);
      hoverResumeTimerRef.current = null;
    }
    setIsDragging(true);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 1) {
      dragMovedRef.current = false;
      startPointerRef.current = { x: e.clientX, y: e.clientY };
      pinchDistanceRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      pinchDistanceRef.current = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  };

  const handlePointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    const prevPt = pointersRef.current.get(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchDistanceRef.current !== null) {
        const delta = (pinchDistanceRef.current - dist) * 0.014;
        setOrbitOffset((prev) => ({
          ...prev,
          zoom: Math.max(-2.0, Math.min(2.6, prev.zoom + delta)),
        }));
      }
      pinchDistanceRef.current = dist;
      dragMovedRef.current = true;
      return;
    }

    const dx = e.clientX - prevPt.x;
    const dy = e.clientY - prevPt.y;
    const totalMove = Math.hypot(
      e.clientX - startPointerRef.current.x,
      e.clientY - startPointerRef.current.y
    );
    if (totalMove > 5) {
      dragMovedRef.current = true;
    }

    setOrbitOffset((prev) => ({
      ...prev,
      yaw: prev.yaw - dx * 0.0085,
      pitch: Math.max(-0.28, Math.min(0.45, prev.pitch + dy * 0.005)),
    }));
  };

  const handlePointerEnd = (e) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchDistanceRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setIsDragging(false);
    }
  };

  const handlePointerLeaveStage = (e) => {
    handlePointerEnd(e);
    hoverResumeTimerRef.current = setTimeout(() => {
      setIsHovering(false);
    }, 850);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {/* Interactive Obsidian 3D Canvas Stage */}
      <div
        ref={stageRef}
        onPointerEnter={handlePointerEnter}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerLeaveStage}
        style={{
          height: 'clamp(340px, 44vh, 460px)',
          width: '100%',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-dark-hairline)',
          background: 'radial-gradient(circle at 50% 35%, #161E24 0%, #0B0E11 78%)',
          overflow: 'hidden',
          position: 'relative',
          cursor: isDragging ? 'grabbing' : 'grab',
          touchAction: 'none',
        }}
        aria-label={`Interactive 3D architectural model for ${wing?.name ?? 'hostel wing'} and Digital GatePass`}
      >
        <Canvas
          frameloop="demand"
          dpr={[1, 2]}
          gl={{ antialias: true, powerPreference: 'default', alpha: true }}
          camera={{ position: [5.8, 3.4, 5.6], fov: 33 }}
        >
          <color attach="background" args={['#0B0E11']} />
          <fog attach="fog" args={['#0B0E11', 12, 24]} />

          {/* Studio & Forest / Electric-Purple Rim Lighting */}
          <ambientLight intensity={0.55} color="#E6E1D6" />
          <hemisphereLight args={['#F5F0E6', '#13181E', 0.54]} />
          <directionalLight position={[7, 10, 6]} intensity={1.75} color="#FAF3E6" />
          <directionalLight position={[-7, 5, -5]} intensity={0.75} color="#34D399" />
          <directionalLight position={[0, 4, -8]} intensity={1.05} color="#A855F7" />
          <pointLight position={[0, 1.1, 0.8]} intensity={1.35} distance={6} color="#C084FC" />

          <CameraRig
            focusPreset={focusPreset}
            floorCount={floorCount}
            activeRoom={activeRoom}
            activeFloor={activeFloor}
            orbitOffset={orbitOffset}
            shouldAutoRotate={shouldAutoRotate}
            resetNonce={resetNonce}
          />

          <ArchitecturalCampusScene
            wing={wing}
            selectedRoom={activeRoom?.id}
            activeFloor={activeFloor}
            focusPreset={focusPreset}
            onSelectRoom={(room) => {
              onSelectRoom?.(room);
              handleSelectPreset('room');
            }}
            onFocusGatePass={() => handleSelectPreset('gatepass')}
            dragMovedRef={dragMovedRef}
          />
        </Canvas>

        {/* Bottom HUD Telemetry Overlay */}
        <div
          className="od-mono"
          style={{
            position: 'absolute',
            bottom: '10px',
            left: '12px',
            right: '12px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '4px 10px',
            pointerEvents: 'none',
            fontSize: '10px',
            color: 'var(--text-inverse-muted)',
            backgroundColor: 'rgba(11, 14, 17, 0.74)',
            border: '1px solid var(--border-dark-hairline)',
            borderRadius: 'var(--radius-xs)',
            padding: '5px 10px',
            backdropFilter: 'blur(6px)',
          }}
        >
          <span>
            DRAG ORBIT · SCROLL/PINCH ZOOM · CLICK BAY ·{' '}
            {isDragging ? 'PAUSED (DRAG)' : isHovering ? 'PAUSED (HOVER)' : shouldAutoRotate ? 'AUTO-ORBIT' : 'PAUSED'}
          </span>
          <span style={{ color: 'var(--brand-purple-hover)' }}>
            {wing?.code} · {activeFloor === 'all' ? `${floorCount} FLOORS` : `FLOOR ${activeFloor}`} · {focusPreset.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Architectural Glazing Status Key */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          fontSize: '11px',
          color: 'var(--text-inverse-muted)',
        }}
      >
        {[
          { label: 'Available', color: '#34D399' },
          { label: '10m Hold', color: '#F3B753' },
          { label: 'Your Room', color: '#A855F7' },
          { label: 'Occupied', color: '#E7DEC9' },
          { label: 'Maintenance', color: '#E0643E' },
        ].map((item) => (
          <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '2px',
                backgroundColor: item.color,
                display: 'inline-block',
              }}
            />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}
