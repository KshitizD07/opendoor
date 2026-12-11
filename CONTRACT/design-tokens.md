# Opendoor Design Tokens & Visual System

> **Living Contract:** Single source of truth for typography, color, spacing, elevation, motion, and 3D usage across `client/`.
> **Aesthetic Direction:** *Architectural Luxury & Civic Precision* — deep obsidian (`#0B0E11`) and rich slate (`#13181E`) dark architectural stages paired with warm sand beige (`#F3ECE0`) editorial surfaces, deep forest green (`#114B38`), electric purple (`#A855F7` / accessible `#6D28D9` on sand), and crisp 1px structural hairlines.

---

## 1. Visual References & Anti-Generic Principles

- **References Researched:** Contemporary architectural monograph & luxury PropTech portals paired with civic-ledger precision, editorial typography (`Bricolage Grotesque` + `Geist` + `Geist Mono`), 1px ruled broadsheet grids, and interactive WebGL architectural visualization.
- **Explicitly Avoided (Anti-Generic Rules):**
  - No purple-blue gradient blobs, neon cyberpunk glow, or floating 3D claymorphic shapes.
  - No uniform 3-column icon-card bento grids or buzzword-stuffed centered hero templates.
  - No animating every DOM element on scroll; motion is reserved for interactive 3D focus transitions, live countdowns, and state verdicts.
  - No heavy unsplit 3D payloads on the main JS chunk (`React.lazy()` code-splitting is mandatory).

---

## 2. Typography

### 2.1 Font Families
Load via Google Fonts in `client/index.html` with `display=swap`:
- `--font-display`: `'Bricolage Grotesque', 'Geist', -apple-system, sans-serif` — Editorial hero statements, architectural section headers, portal titles.
- `--font-sans`: `'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` — Primary UI, navigation, forms, tables, and prose.
- `--font-mono`: `'Geist Mono', ui-monospace, SFMono-Regular, monospace` — Bed/Room codes (`B-204-A`), QR pass JTIs, countdown timers, Razorpay/dues amounts, and timestamps (`font-variant-numeric: tabular-nums`).

### 2.2 Type Scale
| Token | Size / Line-Height | Weight | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `--text-display-xl` | `clamp(2.75rem, 5vw, 4.5rem)` / `1.04` | `400` | `-0.025em` | Landing hero editorial statement |
| `--text-display-lg` | `clamp(2rem, 3.5vw, 3rem)` / `1.10` | `400` | `-0.015em` | Landing section headers |
| `--text-heading-xl` | `1.75rem` (28px) / `1.25` | `700` | `-0.02em` | App page titles |
| `--text-heading-lg` | `1.375rem` (22px) / `1.3` | `600` | `-0.015em` | Panel & modal headers |
| `--text-heading-md` | `1.0625rem` (17px) / `1.4` | `600` | `-0.01em` | Card titles, sub-sections |
| `--text-body-lg` | `1rem` (16px) / `1.6` | `400` | `0` | Editorial prose, lead copy |
| `--text-body-md` | `0.875rem` (14px) / `1.5` | `400` | `0` | Default UI text, table cells, inputs |
| `--text-body-sm` | `0.75rem` (12px) / `1.45` | `500` | `0.01em` | Helper text, metadata, timestamps |
| `--text-label-caps` | `0.6875rem` (11px) / `1.2` | `600` | `0.09em` | Uppercase section kickers & badges |
| `--text-mono-md` | `0.875rem` (14px) / `1.4` | `500` | `0` | Room numbers, dues, scan logs |

---

## 3. Color System — Architectural Luxury Palette

### 3.1 Light Editorial Surfaces & Dark Architectural Stages
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F3ECE0` | Warm sand beige page background |
| `--bg-surface` | `#FBF8F2` | Cards, forms, modals, data tables |
| `--bg-subtle` | `#E7DEC9` | Table headers, secondary pills, hover rows, ledger cells |
| `--bg-stage` | `#0B0E11` | Deep obsidian dark stage (3D hero canvas, Guard scanner HUD, dark contrast bands) |
| `--bg-stage-elevated` | `#13181E` | Rich slate-obsidian elevated panels, dark cards, 3D control overlays |
| `--bg-stage-subtle` | `#1B222A` | Dark stage hover states, secondary dark chips |
| `--bg-ink` | `#0B0E11` | Alias for obsidian dark buttons & high-contrast ink surfaces |
| `--text-primary` | `#0D1612` | Primary headings & body text on sand beige (16.5:1 contrast) |
| `--text-secondary` | `#3D4A43` | Subheadings, descriptions, table labels (8.4:1 contrast) |
| `--text-muted` | `#5C6760` | Placeholders, disabled text, secondary metadata (5.2:1 WCAG AA) |
| `--text-inverse` | `#F5F0E6` | Primary text on `--bg-stage` / `--bg-ink` (17.2:1 contrast) |
| `--text-inverse-muted` | `#9BA5B2` | Secondary text/labels on dark stages (6.9:1 contrast) |
| `--border-hairline` | `#D8CCB5` | Primary 1px structural dividers & sand card borders |
| `--border-strong` | `#BFB094` | Hover borders, active input borders |
| `--border-dark-hairline` | `#232B35` | Crisp 1px hairlines inside dark obsidian/slate stages |
| `--border-focus` | `#7C3AED` | Focus rings (`2px solid` with `2px` offset) |

### 3.2 Brand & Accent Tokens (Forest Green + Electric Purple)
| Token | Hex | Usage |
| :--- | :--- | :--- |
| `--brand-primary` | `#114B38` | Deep Forest Green — primary CTAs, active nav, brand mark |
| `--brand-primary-hover` | `#0B3728` | Hover/pressed state for primary actions |
| `--brand-primary-tint` | `#DFEBE5` | Subtle forest green active highlights, selected bed tint |
| `--brand-primary-on-dark` | `#34D399` | Readable forest-emerald accent text/dots on `#0B0E11` / `#13181E` |
| `--brand-purple` | `#A855F7` | Electric Purple — architectural trim, 3D rim highlights, dark-stage badges, hairline accents |
| `--brand-purple-hover` | `#C084FC` | Hover state for electric purple accents on dark stages |
| `--brand-purple-deep` | `#6D28D9` | Accessible electric violet (`6.2:1`) for purple labels/text on `#F3ECE0` / `#FBF8F2` |
| `--brand-purple-tint` | `#EDE4FF` | Soft lavender-sand surface tint for featured/active highlights |

### 3.3 Semantic & Domain State Tokens
| State | Light Surface Tint | Light Foreground | Dark Stage Tint | Dark Stage Foreground | Domain Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `success` | `#E3F5EB` | `#0F5C36` | `#102B20` | `#5CD6A0` | Verified student, `assigned` bed, `approved`/`returned` pass, paid due |
| `warning` | `#FEF3DC` | `#9A5B06` | `#2D2210` | `#F3B753` | `soft_locked` bed (10-min timer), `pending_assignment`, `extension_requested` |
| `danger` | `#FDE8E8` | `#B42318` | `#31161A` | `#F97A7A` | `late_alert`, overdue fine, `rejected` pass, `conflict` scan |
| `info` | `#E4F1FA` | `#0E5A8A` | `#132638` | `#6BB9F0` | `active` (out of campus) pass, informational notices |
| `neutral` | `#F2EEE5` | `#48505B` | `#1C232D` | `#9AA4B2` | `available` bed, `cancelled` / `expired` pass |

---

## 4. Spacing, Layout & Radii

- **Spacing Scale (4px base):**
  - `--space-1`: `4px` | `--space-2`: `8px` | `--space-3`: `12px` | `--space-4`: `16px`
  - `--space-5`: `20px` | `--space-6`: `24px` | `--space-8`: `32px` | `--space-10`: `40px`
  - `--space-12`: `48px` | `--space-16`: `64px` | `--space-24`: `96px`
- **Container & Grid:**
  - `--container-max`: `1280px`
  - `--gutter-mobile`: `16px` | `--gutter-desktop`: `32px`
  - Breakpoints: `sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`
- **Radii (Restrained Architectural):**
  - `--radius-xs`: `4px` (badges, kbd, bed cells)
  - `--radius-sm`: `6px` (inputs, small buttons)
  - `--radius-md`: `10px` (cards, panels)
  - `--radius-lg`: `14px` (modals, QR pass card, 3D stage frame)
  - `--radius-pill`: `9999px` (status pills)
- **Elevation:**
  - Default cards use `border: 1px solid var(--border-hairline)` with `box-shadow: none`.
  - Dark-stage panels use `border: 1px solid var(--border-dark-hairline)`.
  - Floating popovers/modals use `--shadow-md`: `0 12px 32px -6px rgba(11, 14, 17, 0.14)`.

---

## 5. Motion, Smooth Scroll & 3D Governance

### 5.1 Inertial Smooth Scroll (`lenis`)
- **Configuration (`App.jsx`):** `Lenis({ lerp: 0.13, smoothWheel: true })` driven by `requestAnimationFrame`, automatically disabled when `prefers-reduced-motion: reduce` is active.
- **No Double-Damping:** Scroll-scrubbed primitives consume `useScroll` + `useTransform` directly on top of Lenis without a second `useSpring` layer, keeping scroll response immediate and 60fps.

### 5.2 Door-Inspired Motion Primitives (`client/src/components/motion/DoorPrimitives.jsx`)
- **Easing & Springs:**
  - `DOOR_EASE`: `[0.16, 1, 0.3, 1]` (decisive opening, smooth magnetic deceleration).
  - `DOOR_SPRING`: `{ type: 'spring', stiffness: 260, damping: 26, mass: 0.9 }`.
  - **GPU-Only Guardrail:** All motion primitives animate exclusively `transform` (`x`, `y`, `scale`, `rotateY`) and `opacity` with `willChange: 'transform, opacity'`. CPU `clipPath` animations and sticky `backdrop-filter: blur` over WebGL are prohibited.
- **Primitive Catalog:**
  - `DoubleDoorEntrance`: Two solid `#0B0E11` door leaves with `1px` `#A855F7` center seams that wait `0.24s` for WebGL's first frame, part outward (`±102%` over `0.65s`), and unmount completely on completion so hero content remains permanent.
  - `MaskedLineReveal`: `overflow: hidden` threshold frame where inner text rises from `y: 112%` (`rotate: 1.2deg -> 0deg`) over `0.76s`.
  - `ScrubMaskedLine` & `ScrubReveal`: Continuous scroll-scrubbed reveals (`useScroll({ offset: ['start end', 'end start'] })` + `useTransform`) so lower landing sections glide in on scroll down and reverse cleanly on scroll up.
  - `ScrollDoorBand`: Scroll-scrubbed `2px` Forest-to-Purple threshold divider (`scaleX: 0.08 -> 1`) paired with section header parallax.
  - `DoorSwingPanel`: Hinged 3D-perspective swing (`transformPerspective: 1100`, `rotateY: ±16deg -> 0deg`) for `ConfirmDialog`, mobile drawers, auth panels, and Guard `ALLOW`/`DENY` verdict cards.
  - `DoorRoute`: Route-level threshold slide (`x: 24px -> 0`, `0.28s`) inside `<AnimatePresence mode="wait">`.
  - `ShutterLoader`: Center-parting double-shutter loader (`scaleX` + `opacity` beams) that mounts only while async data is loading and unmounts immediately once resolved.

### 5.3 Unified 3-Zone Topbar & Open Layout Architecture
- **No Persistent Sidebar:** All portals (`Student`, `Warden`, `Guard`, `Super Admin`) share the same 3-zone topbar (`Brand + Role/Demo Switcher | Icon-free Pill Nav with layoutId="od-nav-pill" | User + Sign out/in`) as `/`, freeing `256px` of horizontal space.
- **Landing Directory (`/`):** Full-width typographic doorway index (`.od-door-directory` / `.od-door-entry`) with `1px` hairlines and hover-reveal descriptions + `ENTER →` indicator—no card grids or `01/02/03/04` step boxes.
- **Guard Scanner (`/guard/scanner`):** Monochrome restraint on controls and lookup lists; vivid green/crimson color is reserved strictly for the `ALLOW` / `DENY` verdict banner.
- **Bed & Room Grid (`/student/beds`):** Open horizontal StarRez-style wing/floor sub-bar directly on the sand canvas, 3-column room grid at `>=1360px`, and a streamlined 1-line summary drawer.

### 5.4 3D Policy (Transparent Floating Stage & Smart Pause)
- **Boundary-Free Floating Stage:** `HostelWing3D.jsx` renders with `gl={{ alpha: true }}`, `style={{ background: 'transparent' }}`, no `<color attach="background">`, no `<fog>`, and no border/HUD bars at `clamp(420px, 56vh, 560px)` directly over the hero shade.
- **Continuous Turntable + Smart Pause:** Slow camera azimuth rotation (`~0.068 rad/s`) pauses automatically on pointer hover, drag, `room`/`gatepass` focus, `prefers-reduced-motion: reduce`, or when scrolled off-screen (`IntersectionObserver`), and resumes ~850ms after pointer leave.
- **Performance Guardrails:**
  - Code-split `@react-three/fiber` / `three` via `React.lazy()`.
  - Dispose procedural Three.js geometries and materials cleanly on unmount.
  - Cap `dpr={[1, 1.5]}` with `powerPreference: 'high-performance'` and `frameloop="demand"`.
