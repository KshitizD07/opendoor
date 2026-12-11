import { forwardRef, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import { cn } from '@/lib/cn';

/**
 * Architectural door motion curves — decisive opening, silky GPU deceleration.
 */
export const DOOR_EASE = [0.16, 1, 0.3, 1];

export const DOOR_SPRING = {
  type: 'spring',
  stiffness: 260,
  damping: 26,
  mass: 0.9,
};

/**
 * MaskedLineReveal
 * Mount or scroll-triggered masked line reveal (`y: 112% -> 0%`).
 */
export function MaskedLineReveal({
  children,
  mode = 'mount',
  delay = 0,
  duration = 0.78,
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

  const animProps =
    mode === 'scroll'
      ? {
          initial: { y: '112%', opacity: 0, rotate: 1.2 },
          whileInView: { y: '0%', opacity: 1, rotate: 0 },
          viewport: { once: false, amount: 0.25 },
        }
      : {
          initial: { y: '112%', opacity: 0, rotate: 1.2 },
          animate: { y: '0%', opacity: 1, rotate: 0 },
        };

  return (
    <div style={{ overflow: 'hidden', paddingBottom: '0.08em' }}>
      <motion.div
        {...animProps}
        transition={{ duration, delay, ease: DOOR_EASE }}
        className={className}
        style={{ willChange: 'transform, opacity', ...style }}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * ScrubMaskedLine
 * Luxury continuous scroll-scrubbed line reveal (Rolex / Rolls-Royce style).
 * Every pixel of scroll up or down smoothly drives y, opacity, and subtle drift via useSpring.
 */
export function ScrubMaskedLine({
  children,
  index = 0,
  className,
  style,
}) {
  const prefersReduced = useReducedMotion();
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const enterStart = Math.min(0.18, 0.04 + index * 0.035);
  const enterEnd = Math.min(0.46, 0.28 + index * 0.045);

  const y = useTransform(scrollYProgress, [enterStart, enterEnd, 0.8, 0.98], ['105%', '0%', '-6%', '-28%']);
  const opacity = useTransform(scrollYProgress, [enterStart, enterEnd, 0.8, 0.98], [0, 1, 1, 0.15]);

  if (prefersReduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <div ref={ref} style={{ overflow: 'hidden', paddingBottom: '0.08em' }}>
      <motion.div
        className={className}
        style={{ y, opacity, willChange: 'transform, opacity', ...style }}
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * ScrubReveal
 * Continuous scroll-scrubbed container for workflow columns, portal rows, and copy.
 * Smoothly glides in as you scroll down and reverses smoothly when scrolling back up.
 */
export function ScrubReveal({
  children,
  index = 0,
  direction = 'up', // 'up' | 'left' | 'right'
  className,
  style,
}) {
  const prefersReduced = useReducedMotion();
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const start = Math.min(0.2, 0.04 + index * 0.03);
  const settled = Math.min(0.46, 0.26 + index * 0.035);

  const xOffset = direction === 'left' ? -36 : direction === 'right' ? 36 : 0;
  const x = useTransform(scrollYProgress, [start, settled, 0.82, 0.98], [xOffset, 0, 0, -xOffset * 0.4]);
  const y = useTransform(scrollYProgress, [start, settled, 0.82, 0.98], [46, 0, -10, -34]);
  const scale = useTransform(scrollYProgress, [start, settled, 0.82, 0.98], [0.97, 1, 1, 0.985]);
  const opacity = useTransform(scrollYProgress, [start, settled, 0.82, 0.98], [0, 1, 1, 0.18]);

  if (prefersReduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      ref={ref}
      className={className}
      style={{ x, y, scale, opacity, willChange: 'transform, opacity', ...style }}
    >
      {children}
    </motion.div>
  );
}

/**
 * ThresholdReveal
 * Pure GPU-composited (transform + opacity) door-jamb reveal for mount entrances.
 */
export function ThresholdReveal({
  children,
  mode = 'mount',
  delay = 0,
  duration = 0.56,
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

  const initialX = direction === 'left' ? -36 : direction === 'right' ? 36 : 0;
  const initialY = direction === 'center' ? 32 : 12;

  const animProps =
    mode === 'scroll'
      ? {
          initial: { opacity: 0, x: initialX, y: initialY },
          whileInView: { opacity: 1, x: 0, y: 0 },
          viewport: { once: false, amount: 0.2 },
        }
      : {
          initial: { opacity: 0, x: initialX, y: initialY },
          animate: { opacity: 1, x: 0, y: 0 },
        };

  return (
    <motion.div
      {...animProps}
      transition={{ duration, delay, ease: DOOR_EASE }}
      className={className}
      style={{ willChange: 'transform, opacity', ...style }}
    >
      {children}
    </motion.div>
  );
}

/**
 * ScrollDoorBand
 * Continuous scroll-scrubbed horizontal threshold seam + parallax header wrapper.
 */
export function ScrollDoorBand({ children, className, style }) {
  const prefersReduced = useReducedMotion();
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const y = useTransform(scrollYProgress, [0.04, 0.34, 0.8, 0.98], [40, 0, -10, -28]);
  const opacity = useTransform(scrollYProgress, [0.04, 0.28, 0.8, 0.98], [0, 1, 1, 0.2]);
  const seamScaleX = useTransform(scrollYProgress, [0.04, 0.38, 0.8, 0.98], [0.08, 1, 1, 0.25]);

  if (prefersReduced) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <div ref={ref} className={className} style={style}>
      <motion.div
        aria-hidden="true"
        style={{
          height: '2px',
          width: '100%',
          marginBottom: 'var(--space-5)',
          transformOrigin: 'center',
          scaleX: seamScaleX,
          background: 'linear-gradient(90deg, var(--brand-primary) 0%, var(--brand-purple-deep) 50%, var(--brand-primary) 100%)',
          willChange: 'transform',
        }}
      />
      <motion.div style={{ y, opacity, willChange: 'transform, opacity' }}>
        {children}
      </motion.div>
    </div>
  );
}

/**
 * DoubleDoorEntrance
 * Smooth 60fps GPU-composited double-door gate that waits briefly for WebGL's first frame,
 * parts cleanly outward, and unmounts completely so landing content stays permanent.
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
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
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
              transition={{ duration: 0.65, delay: 0.24, ease: DOOR_EASE }}
              style={{
                backgroundColor: '#0B0E11',
                borderRight: '1px solid #A855F7',
                willChange: 'transform',
              }}
            />
            <motion.div
              initial={{ x: '0%' }}
              animate={{ x: '102%' }}
              transition={{ duration: 0.65, delay: 0.24, ease: DOOR_EASE }}
              onAnimationComplete={() => setDoorsOpen(false)}
              style={{
                backgroundColor: '#0B0E11',
                borderLeft: '1px solid #A855F7',
                willChange: 'transform',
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
  const startAngle = hinge === 'right' ? 16 : -16;
  const startX = hinge === 'right' ? 28 : -28;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, x: startX, rotateY: startAngle, scale: 0.97 }}
      animate={{ opacity: 1, x: 0, rotateY: 0, scale: 1 }}
      exit={{ opacity: 0, x: startX * 0.7, rotateY: startAngle * 0.5, scale: 0.98 }}
      transition={DOOR_SPRING}
      className={className}
      style={{
        transformPerspective: 1100,
        transformOrigin: origin,
        willChange: 'transform, opacity',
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
 * Smooth GPU threshold slide across routes inside AnimatePresence.
 */
export function DoorRoute({ children, routeKey }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div key={routeKey}>{children}</div>;
  }

  return (
    <motion.div
      key={routeKey}
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -18 }}
      transition={{ duration: 0.28, ease: DOOR_EASE }}
      style={{ minHeight: '100vh', willChange: 'transform, opacity' }}
    >
      {children}
    </motion.div>
  );
}

/**
 * DoorStagger & DoorStaggerItem
 * Sequential doorway cadence using GPU transform + opacity.
 */
export function DoorStagger({ children, className, style, delay = 0.05, mode = 'mount' }) {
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
          viewport: { once: false, amount: 0.18 },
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
            staggerChildren: 0.1,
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
        hidden: { opacity: 0, x: -20, y: 18 },
        open: {
          opacity: 1,
          x: 0,
          y: 0,
          transition: { duration: 0.5, ease: DOOR_EASE },
        },
      }}
      className={className}
      style={{ willChange: 'transform, opacity', ...style }}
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
                  style={{ width: '50%', right: '50%', left: 'auto', willChange: 'transform, opacity' }}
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
                  style={{ width: '50%', left: '50%', willChange: 'transform, opacity' }}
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
