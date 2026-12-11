import { forwardRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/cn';

/**
 * Architectural door motion curves — unmistakable opening, crisp magnetic latch.
 */
export const DOOR_EASE = [0.16, 1, 0.3, 1];

export const DOOR_SPRING = {
  type: 'spring',
  stiffness: 260,
  damping: 26,
  mass: 0.9,
};

/**
 * ThresholdReveal
 * Unmistakable double-door parting reveal from the center vertical seam (or jamb side).
 * Once revealed, content remains permanently visible.
 */
export function ThresholdReveal({
  children,
  mode = 'mount',
  delay = 0,
  duration = 0.62,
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
        : 'inset(0 50% 0 50%)';

  const initialX = direction === 'left' ? -24 : direction === 'right' ? 24 : 0;

  const animProps =
    mode === 'scroll'
      ? {
          initial: { opacity: 0.12, clipPath: initialClip, x: initialX },
          whileInView: { opacity: 1, clipPath: 'inset(0 0% 0 0%)', x: 0 },
          viewport: { once: true, amount: 0.08 },
        }
      : {
          initial: { opacity: 0.12, clipPath: initialClip, x: initialX },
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
 * DoubleDoorEntrance
 * Physical double-door leaves that part from a center electric-purple seam on initial load,
 * then unmount completely so the underlying landing page content remains permanent.
 */
export function DoubleDoorEntrance({ children, className, style }) {
  const prefersReduced = useReducedMotion();
  const [doorsOpen, setDoorsOpen] = useState(!prefersReduced);

  return (
    <div className={className} style={{ position: 'relative', overflow: 'hidden', ...style }}>
      {children}

      <AnimatePresence>
        {doorsOpen && (
          <motion.div
            key="od-double-doors"
            aria-hidden="true"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 20,
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              pointerEvents: 'none',
            }}
          >
            <motion.div
              initial={{ x: '0%' }}
              animate={{ x: '-102%' }}
              transition={{ duration: 0.78, delay: 0.12, ease: DOOR_EASE }}
              style={{
                background: 'linear-gradient(90deg, #0D2920 0%, #0C1414 96%, #A855F7 100%)',
                borderRight: '1px solid rgba(192, 132, 252, 0.7)',
              }}
            />
            <motion.div
              initial={{ x: '0%' }}
              animate={{ x: '102%' }}
              transition={{ duration: 0.78, delay: 0.12, ease: DOOR_EASE }}
              onAnimationComplete={() => setDoorsOpen(false)}
              style={{
                background: 'linear-gradient(270deg, #161329 0%, #0C1414 96%, #A855F7 100%)',
                borderLeft: '1px solid rgba(192, 132, 252, 0.7)',
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * DoorSwingPanel
 * Hinged 3D-perspective door swing for drawers, modals, auth panels, and gate verdicts.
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
  const startAngle = hinge === 'right' ? 18 : -18;
  const startX = hinge === 'right' ? 28 : -28;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: startX, rotateY: startAngle, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, rotateY: 0, scale: 1 }}
      exit={{ opacity: 0, x: startX * 0.7, rotateY: startAngle * 0.6, scale: 0.97 }}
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
 * Clear threshold-parting transition across routes inside AnimatePresence.
 */
export function DoorRoute({ children, routeKey }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div key={routeKey}>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, x: 28, clipPath: 'inset(0 28% 0 0)' }}
      animate={{ opacity: 1, x: 0, clipPath: 'inset(0 0% 0 0)' }}
      exit={{ opacity: 0, x: -22, clipPath: 'inset(0 0 0 18%)' }}
      transition={{ duration: 0.34, ease: DOOR_EASE }}
      style={{ minHeight: '100vh' }}
    >
      {children}
    </motion.div>
  );
}

/**
 * DoorStagger & DoorStaggerItem
 * Sequential doorway cadence for workflow columns, KPIs, and portal rows.
 * Content remains permanently visible once revealed.
 */
export function DoorStagger({ children, className, style, delay = 0.06, mode = 'mount' }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  const triggerProps =
    mode === 'scroll'
      ? {
          initial: 'hidden',
          whileInView: 'open',
          viewport: { once: true, amount: 0.08 },
        }
      : {
          initial: 'hidden',
          animate: 'open',
        };

  return (
    <motion.div
      {...triggerProps}
      variants={{
        hidden: {},
        open: {
          transition: {
            staggerChildren: 0.09,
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
        hidden: { opacity: 0, y: 18, clipPath: 'inset(0 0 42% 0)' },
        open: {
          opacity: 1,
          y: 0,
          clipPath: 'inset(0 0 0% 0)',
          transition: { duration: 0.46, ease: DOOR_EASE },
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
 * Center-parting double-shutter loader matching the Opendoor threshold philosophy.
 * Mounts only while data is loading and unmounts cleanly once resolved.
 */
export function ShutterLoader({
  label = 'Opening live ledger…',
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
          <div key={idx} className="od-shutter-slat" style={{ display: 'flex' }}>
            {!prefersReduced && (
              <>
                <motion.div
                  className="od-shutter-beam"
                  style={{ width: '50%', right: '50%', left: 'auto' }}
                  animate={{ scaleX: [0.15, 1, 0.15], opacity: [0.35, 0.9, 0.35] }}
                  transition={{
                    repeat: Infinity,
                    duration: 1.35,
                    delay: idx * 0.14,
                    ease: 'easeInOut',
                  }}
                />
                <motion.div
                  className="od-shutter-beam"
                  style={{ width: '50%', left: '50%' }}
                  animate={{ scaleX: [0.15, 1, 0.15], opacity: [0.35, 0.9, 0.35] }}
                  transition={{
                    repeat: Infinity,
                    duration: 1.35,
                    delay: idx * 0.14,
                    ease: 'easeInOut',
                  }}
                />
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
