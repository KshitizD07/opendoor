import { forwardRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/cn';

/**
 * Architectural door motion curves — decisive opening, quiet magnetic latch.
 */
export const DOOR_EASE = [0.16, 1, 0.3, 1];

export const DOOR_SPRING = {
  type: 'spring',
  stiffness: 340,
  damping: 34,
  mass: 0.85,
};

/**
 * ThresholdReveal
 * Parting double-door reveal from the center vertical seam (clip-path + subtle slide).
 * Use `mode="mount"` above the fold and `mode="scroll"` for lower landing bands.
 */
export function ThresholdReveal({
  children,
  mode = 'mount',
  delay = 0,
  duration = 0.48,
  direction = 'center', // 'center' | 'left' | 'right'
  className,
  style,
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  const initialClip =
    direction === 'left'
      ? 'inset(0 100% 0 0)'
      : direction === 'right'
        ? 'inset(0 0 0 100%)'
        : 'inset(0 18% 0 18%)';

  const initialX = direction === 'left' ? -14 : direction === 'right' ? 14 : 0;

  const animProps =
    mode === 'scroll'
      ? {
          initial: { opacity: 0, clipPath: initialClip, x: initialX },
          whileInView: { opacity: 1, clipPath: 'inset(0 0% 0 0%)', x: 0 },
          viewport: { once: true, amount: 0.15 },
        }
      : {
          initial: { opacity: 0, clipPath: initialClip, x: initialX },
          animate: { opacity: 1, clipPath: 'inset(0 0% 0 0%)', x: 0 },
        };

  return (
    <motion.div
      {...animProps}
      transition={{ duration, delay, ease: DOOR_EASE }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

/**
 * DoorSwingPanel
 * Hinged 3D-perspective door swing for drawers, modals, and auth entry panels.
 */
export const DoorSwingPanel = forwardRef(function DoorSwingPanel(
  {
    children,
    hinge = 'left', // 'left' | 'right'
    className,
    style,
    ...rest
  },
  ref
) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return (
      <div ref={ref} className={className} style={style} {...rest}>
        {children}
      </div>
    );
  }

  const origin = hinge === 'right' ? 'right center' : 'left center';
  const startAngle = hinge === 'right' ? 8 : -8;
  const startX = hinge === 'right' ? 18 : -18;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: startX, rotateY: startAngle }}
      animate={{ opacity: 1, x: 0, rotateY: 0 }}
      exit={{ opacity: 0, x: startX * 0.75, rotateY: startAngle * 0.6 }}
      transition={DOOR_SPRING}
      className={className}
      style={{
        transformPerspective: 1100,
        transformOrigin: origin,
        ...style,
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
});

/**
 * DoorRoute
 * Crisp threshold transition across routes inside AnimatePresence.
 */
export function DoorRoute({ children, routeKey }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div key={routeKey}>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, x: 10, clipPath: 'inset(0 3% 0 0)' }}
      animate={{ opacity: 1, x: 0, clipPath: 'inset(0 0% 0 0)' }}
      exit={{ opacity: 0, x: -8 }}
      transition={{ duration: 0.22, ease: DOOR_EASE }}
      style={{ minHeight: '100vh' }}
    >
      {children}
    </motion.div>
  );
}

/**
 * DoorStagger & DoorStaggerItem
 * Sequential architectural doorway cadence for lists, KPI grids, and workflow cards.
 */
export function DoorStagger({ children, className, style, delay = 0.04 }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      initial="hidden"
      animate="open"
      variants={{
        hidden: {},
        open: {
          transition: {
            staggerChildren: 0.055,
            delayChildren: delay,
          },
        },
      }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

export function DoorStaggerItem({ children, className, style }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 10, clipPath: 'inset(0 0 12% 0)' },
        open: {
          opacity: 1,
          y: 0,
          clipPath: 'inset(0 0 0% 0)',
          transition: { duration: 0.34, ease: DOOR_EASE },
        },
      }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

/**
 * ShutterLoader
 * Architectural slatted shutter + electric-purple latch beam loader for async surfaces.
 */
export function ShutterLoader({
  label = 'Synchronizing live ledger…',
  rows = 3,
  dark = false,
  className,
}) {
  const prefersReduced = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn('od-shutter-loader', dark && 'od-shutter-loader--dark', className)}
    >
      <div className="od-shutter-header">
        <span className="od-shutter-dot" aria-hidden="true" />
        <span className="od-mono od-shutter-label">{label}</span>
      </div>
      <div className="od-shutter-slats">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="od-shutter-slat">
            {!prefersReduced && (
              <motion.div
                className="od-shutter-beam"
                initial={{ x: '-100%' }}
                animate={{ x: '220%' }}
                transition={{
                  repeat: Infinity,
                  duration: 1.45,
                  delay: idx * 0.14,
                  ease: [0.4, 0, 0.2, 1],
                }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
