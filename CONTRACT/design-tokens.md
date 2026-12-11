# Opendoor Design Tokens & Visual System

> **Living Contract:** Single source of truth for typography, color, spacing, elevation, motion, and 3D usage across `client/`.
> **Aesthetic Direction:** *Architectural Luxury & Civic Precision* — deep obsidian (`#0B0E11`) and rich slate (`#13181E`) dark architectural stages paired with warm sand beige (`#F3ECE0`) editorial surfaces, deep forest green (`#114B38`), electric purple (`#A855F7` / accessible `#6D28D9` on sand), and crisp 1px structural hairlines.

---

## 1. Visual References & Anti-Generic Principles

- **References Researched:** Contemporary architectural monograph & luxury PropTech portals (Aman/Kengo Kuma material restraint paired with civic-ledger precision), editorial typography (`Instrument Serif` + `Plus Jakarta Sans` + `JetBrains Mono`), 1px ruled broadsheet grids, and interactive WebGL architectural visualization.
- **Explicitly Avoided (Anti-Generic Rules):**
  - No purple-blue gradient blobs, neon cyberpunk glow, or floating 3D claymorphic shapes.
  - No uniform 3-column icon-card bento grids or buzzword-stuffed centered hero templates.
  - No animating every DOM element on scroll; motion is reserved for interactive 3D focus transitions, live countdowns, and state verdicts.
  - No heavy unsplit 3D payloads on the main JS chunk (`React.lazy()` code-splitting is mandatory).

---

## 2. Typography

### 2.1 Font Families
Load via Google Fonts in `client/index.html` with `display=swap`:
- `--font-display`: `'Instrument Serif', Georgia, serif` — Editorial hero statements, architectural section headers.
- `--font-sans`: `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` — Primary UI, navigation, forms, tables, and prose.
- `--font-mono`: `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` — Bed/Room codes (`B-204-A`), QR pass JTIs, countdown timers, Razorpay/dues amounts, and timestamps (`font-variant-numeric: tabular-nums`).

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

## 5. Motion & 3D Governance

- **Durations & Easings:**
  - `--duration-fast`: `140ms` (`cubic-bezier(0.2, 0, 0, 1)`) — hover, focus, button press
  - `--duration-base`: `240ms` (`cubic-bezier(0.16, 1, 0.3, 1)`) — drawer/modal, tab switch
  - `--duration-slow`: `420ms` (`cubic-bezier(0.16, 1, 0.3, 1)`) — subtle hero/panel reveal
- **Reduced Motion:** Wrap all CSS transitions/animations in `@media (prefers-reduced-motion: reduce)` fallbacks (`duration: 0.01ms`).
- **3D Policy (WebGL Default & Architectural Craft):**
  - **Enabled by Default:** Whenever WebGL (`webgl2` or `webgl`) is supported, interactive 3D MUST render by default on desktop, tablet, and mobile viewports (no artificial viewport-width or core-count disablement).
  - **2D Fallback Conditions (ONLY when):**
    1. `prefers-reduced-motion: reduce` is enabled, OR
    2. WebGL context creation fails / throws an error (`WebGLErrorBoundary`), OR
    3. The user explicitly selects the `2D Schematic` view toggle.
  - **Scoped Surfaces:** 3D is dedicated to:
    1. The **Interactive Architectural Campus / Hostel Wing Showcase** on `/` (and optional floor-preview integration), and
    2. The **Interactive 3D Digital GatePass Card** inspection showcase integrated in the hero/pass preview.
  - **Rich Procedural Architectural Detail:**
    - Basic primitive box-stacks are prohibited. Build multi-layered procedural architecture: fluted/chamfered colonnade columns, recessed window bays with mullions and subtle warm interior glazing, translucent glass atrium core, cantilevered slab overhangs with electric purple (`#A855F7`) & forest green (`#114B38`) fascia trim, rooftop pergola/pavilion, ground plaza plinth, and a 3D metallic-trimmed Digital GatePass specimen.
    - Lighting: balanced warm sand key light, cool slate fill light, electric purple rim highlight, and soft ambient light calibrated against the `#0B0E11` / `#13181E` dark stage.
    - Camera: continuous slow turntable rotation (pausing on hover, drag, or close-up inspection), damped interactive orbit controls (`pointer` drag + smooth lerp damping + floor/wing/GatePass camera focus presets) with interactive room/floor click selection.
  - **Performance & Bundle Guardrails:**
    - Code-split all `@react-three/fiber` / `three` code with `React.lazy()` and exclude the 3D chunk from Vite `modulePreload` so the initial main JS bundle stays lean.
    - Dispose procedural Three.js geometries and materials cleanly on unmount.
    - Cap device pixel ratio `dpr={[1, 2]}` and render on-demand / damped (`frameloop="demand"` calling `invalidate()` during damping, hover/selection, and camera transitions).
