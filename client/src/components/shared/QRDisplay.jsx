import { useMemo } from 'react';
import { cn } from '@/lib/cn';

/**
 * Deterministic crisp vector QR code matrix derived from payload string.
 * Provides authentic finder patterns and tabular JTI caption.
 */
function buildMatrix(seedStr = 'opendoor-qr', size = 21) {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const grid = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (r0, c0) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || inner;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  const inReserved = (r, c) =>
    (r < 8 && c < 8) ||
    (r < 8 && c >= size - 8) ||
    (r >= size - 8 && c < 8) ||
    r === 6 ||
    c === 6;

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic payload modules
  let state = hash >>> 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (inReserved(r, c)) continue;
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      grid[r][c] = ((state >>> 24) & 1) === 1;
    }
  }

  return grid;
}

export default function QRDisplay({
  value = 'GP-2026-8812',
  label,
  size = 'md',
  className,
}) {
  const SIZE_CLASS = {
    sm: 'od-qr-box--sm',
    md: 'od-qr-box--md',
    lg: 'od-qr-box--lg',
  }[size] ?? 'od-qr-box--md';

  const matrix = useMemo(() => buildMatrix(value || 'opendoor', 21), [value]);

  return (
    <div className={cn('od-qr-frame', className)}>
      <div className={cn('od-qr-box', SIZE_CLASS)} title={value} aria-label={`QR code for ${value}`}>
        <svg viewBox="0 0 21 21" width="100%" height="100%" shapeRendering="crispEdges">
          <rect width="21" height="21" fill="#FFFFFF" />
          {matrix.map((row, r) =>
            row.map((filled, c) =>
              filled ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#111315" /> : null
            )
          )}
        </svg>
      </div>
      {label && (
        <p
          className="od-mono"
          style={{
            fontSize: 'var(--text-body-sm)',
            color: 'var(--text-secondary)',
            textAlign: 'center',
          }}
        >
          {label}
        </p>
      )}
    </div>
  );
}
