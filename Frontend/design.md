# AgentraTeam (ZYRA) — Master Design System

> **Single Source of Truth for Parallel UI Development**
> **Stack:** React 19 · Vite 7 · Tailwind CSS v4 (`@theme`) · Redux Toolkit · Axios · Lucide React · Plus Jakarta Sans / Roboto

This specification governs all visual tokens, typography, spacing, borders, elevation, brand identity rules, and reusable component blueprints for **AgentraTeam (ZYRA)**. Every value, utility class, and component anatomy below is canonical and copy-pasteable for parallel UI implementation.

---

## Table of Contents

1. [Section 1: Brand & Theme Tokens (`@theme`)](#section-1-brand--theme-tokens-theme)
2. [Section 2: Exact Typography Scale](#section-2-exact-typography-scale)
3. [Section 3: Exact Spacing System](#section-3-exact-spacing-system)
4. [Section 4: Exact Border Radius, Border Width & Border Color System](#section-4-exact-border-radius-border-width--border-color-system)
5. [Section 5: Reusable Component Blueprints (12 Canonical Components)](#section-5-reusable-component-blueprints-12-canonical-components)

---

## Section 1: Brand & Theme Tokens (`@theme`)

### 1.1 Canonical `globals.css` `@theme` Block

File: `Frontend/src/styles/globals.css` (imported by `Frontend/src/styles/index.css`).

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  /* Brand Color Tokens — Sky Blue Primary */
  --color-primary: #3f96fd;
  --color-primary-hover: #2b83eb;
  --color-primary-light: #eff6ff;
  --color-primary-subtle: #dbeafe;

  /* Semantic & UI Accent Tokens */
  --color-accent-cyan: #00c2ff;
  --color-accent-cyan-accessible: #0284c7;
  --color-accent-emerald: #10b981;
  --color-accent-amber: #f59e0b;
  --color-accent-rose: #f43f5e;

  /* Surface & Background Palette */
  --color-surface-page: #f8fafc;
  --color-surface-card: #ffffff;
  --color-surface-input: #f8fafc;
  --color-surface-subtle: #f1f5f9;

  /* Border Tokens */
  --color-border-default: #e2e8f0;
  --color-border-subtle: #f1f5f9;
  --color-border-highlight: #cbd5e1;

  /* Typography Stack */
  --font-sans:
    "Plus Jakarta Sans", system-ui, -apple-system, BlinkMacSystemFont,
    "Segoe UI", Roboto, sans-serif;

  /* Elevation Shadows */
  --shadow-card: 0 10px 30px -5px rgba(0, 0, 0, 0.03);
  --shadow-card-hover: 0 20px 40px -10px rgba(0, 0, 0, 0.06);
  --shadow-elevated:
    0 20px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04);
}

@layer base {
  body {
    @apply font-sans text-slate-900 bg-surface-page antialiased;
  }
}
```

### 1.2 Brand & Surface Token Reference Table

| Token / Utility            | Exact Value                                                                 | Tailwind Class / Usage                                     | Role                                                                           |
| -------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `--color-primary`          | `#3f96fd`                                                                   | `bg-primary`, `text-primary`, `border-primary`             | Primary Sky Blue brand accent, active controls, unread badge                   |
| `--color-primary-hover`    | `#2b83eb`                                                                   | `hover:bg-primary-hover`, `text-primary-hover`             | Hover state for primary buttons & text links on light surfaces                 |
| `--color-primary-light`    | `#eff6ff`                                                                   | `bg-primary-light`                                         | Soft tinted containers, subtle buttons, info alert background                  |
| Primary Active Tint        | `rgba(63, 150, 253, 0.12)`                                                  | `bg-primary/12`                                            | Active sidebar items, role badges (`Admin`/`Manager`), unread/new count pills  |
| `--color-primary-subtle`   | `#dbeafe`                                                                   | `border-primary-subtle`, `hover:bg-primary-subtle`         | Borders and hover fills on `subtle` buttons and info alerts                    |
| `--color-surface-page`     | `#f8fafc`                                                                   | `bg-surface-page`                                          | App workspace canvas & Auth viewport background                                |
| `--color-surface-card`     | `#ffffff`                                                                   | `bg-surface-card`                                          | Elevated KPI cards, widget panels, Auth cards, floating popovers               |
| `--color-surface-input`    | `#f8fafc`                                                                   | `bg-surface-input`                                         | Default recessed search/input surfaces and inline empty/skeleton rows          |
| `--color-surface-subtle`   | `#f1f5f9`                                                                   | `bg-surface-subtle`                                        | `SegmentedTabs` track, progress bar tracks, skeleton bars, neutral hover fills |
| `--color-border-default`   | `#e2e8f0`                                                                   | `border-border-default`, `border-slate-200/80`             | Default card, input, and track borders                                         |
| `--color-border-subtle`    | `#f1f5f9`                                                                   | `border-border-subtle`, `border-slate-100`                 | Internal row dividers, header bottom border, popover dividers                  |
| `--color-border-highlight` | `#cbd5e1`                                                                   | `border-border-highlight`, `hover:border-border-highlight` | Interactive card hover borders and scrollbar resting thumb                     |
| `--shadow-card`            | `0 10px 30px -5px rgba(0, 0, 0, 0.03)`                                      | `shadow-(--shadow-card)`                                   | Resting KPI cards, Auth cards, and dashboard panels                            |
| `--shadow-card-hover`      | `0 20px 40px -10px rgba(0, 0, 0, 0.06)`                                     | `hover:shadow-(--shadow-card-hover)`                       | Elevated hover shadow for interactive cards                                    |
| `--shadow-elevated`        | `0 20px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04)` | `shadow-(--shadow-elevated)`                               | Floating dropdowns, popovers, and modal overlays                               |

### 1.3 Tactile Surface Utilities (`.t-surface` System)

The `.t-surface` tactile surface system combines a subtle `180deg` top-to-bottom white sheen gradient, `background-clip: padding-box`, a `1px` border, dual top/bottom inset highlights (`inset 0 1px 0` + bottom bevel), and a crisp pressed-in active state (`inset 0 1.5px 3px`).

Copy-pasteable `@layer components` block in `Frontend/src/styles/globals.css`:

```css
@layer components {
  /* Tactile Surface System (.t-surface) — Soft 3D Button & Tab Surfaces */
  .t-surface-primary {
    background-color: var(--color-primary);
    background-image: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.1) 0%,
      rgba(255, 255, 255, 0) 100%
    );
    background-clip: padding-box;
    border: 1px solid
      color-mix(
        in srgb,
        var(--color-primary) 90%,
        var(--color-primary-hover) 10%
      );
    --tw-inset-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.22),
      inset 0 -1px 1px rgba(15, 23, 42, 0.05);
    --tw-shadow: 0 1px 2px
      color-mix(in srgb, var(--color-primary) 22%, transparent);
    box-shadow:
      var(--tw-inset-shadow), var(--tw-inset-ring-shadow),
      var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow);
  }

  .t-surface-primary:hover:not(:disabled) {
    background-color: var(--color-primary-hover);
    border-color: var(--color-primary-hover);
  }

  .t-surface-primary:active:not(:disabled) {
    --tw-inset-shadow: inset 0 1.5px 3px rgba(15, 23, 42, 0.14);
    --tw-shadow: 0 0 0 transparent;
  }

  .t-surface-danger {
    background-color: #f43f5e;
    background-image: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.1) 0%,
      rgba(255, 255, 255, 0) 100%
    );
    background-clip: padding-box;
    border: 1px solid rgba(225, 29, 72, 0.35);
    --tw-inset-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
    --tw-shadow: 0 1px 2px rgba(244, 63, 94, 0.14);
    box-shadow:
      var(--tw-inset-shadow), var(--tw-inset-ring-shadow),
      var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow);
  }

  .t-surface-danger:hover:not(:disabled) {
    background-color: #e11d48;
    border-color: rgba(190, 18, 60, 0.45);
  }

  .t-surface-danger:active:not(:disabled) {
    --tw-inset-shadow: inset 0 1.5px 3px rgba(15, 23, 42, 0.14);
    --tw-shadow: 0 0 0 transparent;
  }

  .t-surface-neutral {
    background-color: #ffffff;
    background-image: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.65) 0%,
      rgba(255, 255, 255, 0) 100%
    );
    background-clip: padding-box;
    border: 1px solid rgba(203, 213, 225, 0.85);
    --tw-inset-shadow:
      inset 0 1px 0 #ffffff, inset 0 -1px 2px rgba(15, 23, 42, 0.05);
    --tw-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    box-shadow:
      var(--tw-inset-shadow), var(--tw-inset-ring-shadow),
      var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow);
  }

  .t-surface-neutral:hover:where(:not(:disabled)) {
    background-color: var(--color-surface-subtle);
    border-color: var(--color-border-highlight);
  }

  .t-surface-neutral:active:where(:not(:disabled)) {
    --tw-inset-shadow:
      inset 0 1.5px 2px rgba(15, 23, 42, 0.07),
      inset 0 -1px 0 rgba(255, 255, 255, 0.6);
  }

  .dark .t-surface-neutral {
    background-color: #181c24;
    background-image: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.06) 0%,
      rgba(255, 255, 255, 0) 100%
    );
    border-color: rgba(255, 255, 255, 0.1);
    --tw-inset-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.08),
      inset 0 -1px 2px rgba(0, 0, 0, 0.35);
    --tw-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  }

  .dark .t-surface-neutral:hover:where(:not(:disabled)) {
    background-color: #1f242f;
    border-color: rgba(255, 255, 255, 0.16);
  }

  .dark .t-surface-neutral:active:where(:not(:disabled)) {
    --tw-inset-shadow:
      inset 0 1.5px 3px rgba(0, 0, 0, 0.45),
      inset 0 -1px 0 rgba(255, 255, 255, 0.03);
  }

  /* Tactile Icon Badges (Dashboard KPI Cards) */
  .t-icon-badge {
    background-color: var(--color-primary-light);
    background-image: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.72) 0%,
      rgba(239, 246, 255, 0.95) 100%
    );
    background-clip: padding-box;
    border: 1px solid color-mix(in srgb, var(--color-primary) 20%, transparent);
    box-shadow:
      inset 0 1px 0 #ffffff,
      inset 0 -1.5px 3px rgba(63, 150, 253, 0.12),
      0 2px 4px rgba(63, 150, 253, 0.08);
  }

  .t-icon-badge-rose {
    background-color: #fff1f2;
    background-image: linear-gradient(
      180deg,
      rgba(255, 255, 255, 0.72) 0%,
      rgba(255, 241, 242, 0.95) 100%
    );
    background-clip: padding-box;
    border: 1px solid
      color-mix(in srgb, var(--color-accent-rose) 22%, transparent);
    box-shadow:
      inset 0 1px 0 #ffffff,
      inset 0 -1.5px 3px rgba(244, 63, 94, 0.12),
      0 2px 4px rgba(244, 63, 94, 0.08);
  }
}
```

### 1.4 Semantic Status Colors (Presence & Dashboard Status)

| Semantic State                       | Hex       | Tailwind Token / Classes                                                | CSS / Component Usage                                                                                                                                                                                                            |
| ------------------------------------ | --------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Online / Success**                 | `#10b981` | `bg-emerald-500` / `text-emerald-500` / `bg-accent-emerald`             | Presence `online` dot, completed KPI bar segment, `Badge variant="success"`, `InlineAlert variant="success"` (`bg-emerald-50 text-emerald-700 border-emerald-200`)                                                               |
| **Idle / Warning**                   | `#f59e0b` | `bg-amber-500` / `text-amber-500` / `fill-amber-500`                    | Presence `idle` (`Moon` icon), `Badge variant="warning"`, `InlineAlert variant="warning"` (`bg-amber-50 text-amber-800 border-amber-200`)                                                                                        |
| **Do Not Disturb / Overdue / Error** | `#f43f5e` | `bg-rose-500` / `text-rose-500` / `bg-accent-rose` / `text-accent-rose` | Presence `dnd` (`MinusCircle` icon), overdue KPI bar segment & `.t-icon-badge-rose`, `Badge variant="danger"`, form error border (`border-rose-300`), `InlineAlert variant="error"` (`bg-rose-50 text-rose-700 border-rose-200`) |
| **Invisible / Neutral**              | `#64748b` | `bg-slate-500` / `text-slate-500` / `border-slate-400`                  | Presence `invisible` hollow indicator, neutral `all deadlines on schedule` subtext, `Badge variant="default"`, inactive metadata                                                                                                 |

### 1.5 Brand Separation Rule (`Frontend/src/shared/constants/branding.js`)

Strict separation between product workspace identity and parent company / authentication identity:

| Context                     | Constant Key                                       | Exact Value                  | Where Applied                                                                                                                                              |
| --------------------------- | -------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App Workspace (Product)** | `BRAND.PRODUCT_NAME`                               | `"ZYRA"`                     | Authenticated workspace: `Navbar` wordmark, `Sidebar` header, browser `<title>` (`ZYRA Team Workspace`), `<meta name="application-name" content="ZYRA" />` |
| **App Workspace Tagline**   | `BRAND.PRODUCT_TAGLINE`                            | `"Project & Team Workspace"` | Workspace metadata and product descriptions                                                                                                                |
| **Parent Company / Auth**   | `BRAND.COMPANY_NAME`                               | `"CloudAgentra"`             | `AuthShell` eyebrow above Auth card `<h1>` (`text-[11px] font-bold uppercase tracking-widest text-primary`)                                                |
| **Auth Footer Attribution** | `BRAND.AUTH_FOOTER`                                | `"Powered by CloudAgentra"`  | `AuthBrandFooter` below Auth cards (`Login`, `Register`, `Forgot Password`, `Reset Password`, `Accept Invitation`)                                         |
| **Logo Asset**              | `BRAND.PRODUCT_LOGO_PATH` / `BRAND.AUTH_LOGO_PATH` | `"/CloudAgentraLogo.svg"`    | Shared geometric SVG mark across Auth header and App Navbar/Sidebar                                                                                        |

---

## Section 2: Exact Typography Scale

### 2.1 Font Family & Import Rule

- **Google Fonts Import (`Frontend/index.html`):**
  ```html
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link
    href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,300..800;1,300..800&display=swap"
    rel="stylesheet"
  />
  ```
- **CSS Font Stack (`@theme` `--font-sans`):**
  ```css
  --font-sans:
    "Plus Jakarta Sans", system-ui, -apple-system, BlinkMacSystemFont,
    "Segoe UI", Roboto, sans-serif;
  ```
- **Base Body Rule:** `font-sans text-slate-900 bg-surface-page antialiased`.

### 2.2 Numeric Discipline (`tabular-nums`)

`tabular-nums` (`font-variant-numeric: tabular-nums`) is **mandatory** on all numeric telemetry so counts and columns never jitter horizontally when values update:

- KPI primary counters (`04`, `36`, `11`, `02`)
- Completion ratios (`23/36`) and percentages (`64% done`)
- Segmented bar legend counts (`23 done`, `11 active`, `2 overdue`)
- Notification unread badges (`9+`, `4 new`) and `SegmentedTabs` count pills
- Resend countdown timers (`Resend in 59s`), task due timestamps, and clock/weather figures

### 2.3 Exact 6-Tier Scale Table

| Tier  | Role                          | Size (`px` / `rem`)                | Tailwind Class                | Weight                                                                  | Line-Height              | Tracking                                       | Color & Canonical Usage                                                                                                                           |
| ----- | ----------------------------- | ---------------------------------- | ----------------------------- | ----------------------------------------------------------------------- | ------------------------ | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | **Page Title**                | `24px / 1.5rem`                    | `text-2xl`                    | `font-bold` (`700`)                                                     | `leading-tight` (`1.25`) | `tracking-tight`                               | `text-slate-900` — Main dashboard greeting & top-level `PageHeader` `<h1>`                                                                        |
| **2** | **Section / Auth Card Title** | `20px / 1.25rem`                   | `text-xl`                     | `font-bold` (`700`)                                                     | `leading-snug` (`1.375`) | `tracking-tight`                               | `text-slate-900` — Auth card `<h1>` (`Sign In`, `Create Account`, `Reset Password`) & major page section headings                                 |
| **3** | **Card / Widget Title**       | `15px–16px` (`0.9375rem–1rem`)     | `text-[15px]` / `text-base`   | `font-semibold` (`600`)                                                 | `leading-snug` (`1.375`) | `tracking-normal`                              | `text-slate-900` — Dashboard widget headers (`Completion Velocity`, `Assigned Tasks`, `My Schedule`, `Notifications`)                             |
| **4** | **Body & Input Text**         | `14px / 0.875rem`                  | `text-sm`                     | `font-normal` (`400`) / `font-medium` (`500`)                           | `leading-snug` (`1.375`) | `tracking-normal`                              | `text-slate-900` (inputs/primary copy), `text-slate-700` (menu rows), `text-slate-500` (auth subtitles)                                           |
| **5** | **Secondary / Helper Text**   | `12px / 0.75rem`                   | `text-xs`                     | `font-normal` (`400`) / `font-medium` (`500`) / `font-semibold` (`600`) | `leading-normal` (`1.5`) | `tracking-normal`                              | `text-slate-500` — KPI card titles, helper hints, timestamps, form labels (`font-semibold text-slate-700`), `InlineAlert`, `SegmentedTabs` labels |
| **6** | **Micro Badges & Pills**      | `10px–11px` (`0.625rem–0.6875rem`) | `text-[10px]` / `text-[11px]` | `font-semibold` (`600`) / `font-bold` (`700`)                           | `leading-none` (`1`)     | `tracking-wide` / `tracking-widest` (eyebrows) | Role pills (`Admin`, `Root`, `Manager`, `Member`), category tags (`Task`), unread pill (`9+`), `tab.count` badges, `CloudAgentra` auth eyebrow    |

- **KPI Display Numeral (Metric Counter Accent):** `30px / 1.875rem` — `text-3xl font-bold tabular-nums tracking-tight leading-none text-slate-900` — reserved strictly for the primary numeric count inside `StatCard`.

---

## Section 3: Exact Spacing System

### 3.1 Page Shell, Navigation & Max Container Standards

| Surface / Zone                         | Tailwind Classes                       | Exact Pixel Equivalent                               | Usage                                                         |
| -------------------------------------- | -------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------- |
| **Page Shell `<main>` Padding**        | `p-4 sm:p-6`                           | `16px` mobile (`<640px`), `24px` desktop (`>=640px`) | Main scrollable workspace content wrapper inside `MainLayout` |
| **Max Content Container**              | `max-w-400 mx-auto space-y-6`          | `1600px` max width, `24px` vertical stack            | Top-level container in `DashboardPage` and primary app views  |
| **Auth Viewport Shell**                | `min-h-screen px-4 py-8 sm:p-6`        | `16px` × `32px` mobile, `24px` desktop               | Outer centering container in `AuthShell`                      |
| **Navbar Height & Horizontal Padding** | `h-20 px-4 md:px-5`                    | `80px` height, `16px`–`20px` horizontal              | Sticky top bar (`Navbar.jsx`)                                 |
| **Sidebar Widths**                     | `w-60` (expanded) / `w-17` (collapsed) | `240px` expanded, `68px` collapsed                   | Desktop rail & mobile drawer (`Sidebar.jsx`)                  |

### 3.2 Grid & Section Gaps

| Context                       | Tailwind Classes                                       | Exact Value         | Usage                                                                                       |
| ----------------------------- | ------------------------------------------------------ | ------------------- | ------------------------------------------------------------------------------------------- |
| **KPI Card Strip**            | `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4` | `16px` gap          | 4-card `StatsOverviewCards` grid                                                            |
| **Form Field Stack**          | `space-y-4` / `gap-4`                                  | `16px` gap          | Vertical gap between `FormField` / `PasswordInput` groups in Auth & modal forms             |
| **Major Dashboard Sections**  | `space-y-6` / `gap-6`                                  | `24px` gap          | Vertical spacing between greeting banner, KPI strip, and primary 2-column grid              |
| **Dashboard 2-Column Layout** | `grid grid-cols-1 xl:grid-cols-12 gap-6 items-start`   | `24px` gap          | `xl:col-span-8` (velocity chart + assigned tasks) and `xl:col-span-4` (`ScheduleRightRail`) |
| **Form Label to Input**       | `mb-1.5`                                               | `6px` bottom margin | Vertical separation between `<label>` and `<input>` in `FormField` & `PasswordInput`        |

### 3.3 Internal Card, Dropdown, Input & Button Padding

| Component / Element                             | Tailwind Classes                                                      | Exact Dimension / Padding                                                                                              |
| ----------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Auth Card Shell (`AuthShell`)**               | `p-6 sm:p-8`                                                          | `24px` mobile, `32px` desktop                                                                                          |
| **Dashboard KPI Card (`StatCard`)**             | `p-4 sm:p-5`                                                          | `16px` mobile, `20px` desktop (`gap-4` internal stack)                                                                 |
| **Dashboard Widget Panels**                     | `p-4 sm:p-5` (compact rail cards) / `p-5 sm:p-6` (chart & task table) | `16px–20px` standard widget padding; `20px–24px` large analytical panels                                               |
| **Dropdown Outer Container**                    | `p-1.5`                                                               | `6px` uniform outer padding on floating menu lists (`ProfileDropdown`, `NotificationsDropdown` action menus, submenus) |
| **Dropdown Menu Rows**                          | `px-3 py-2`                                                           | `12px` horizontal × `8px` vertical padding per clickable row                                                           |
| **Input Fields (`FormField`, `PasswordInput`)** | `h-10 px-3.5` (`pl-10` with left icon, `pr-10` with right toggle)     | `40px` fixed height, `14px` horizontal padding (`40px` side padding when icon-adorned)                                 |
| **Primary / Default Button (`md`)**             | `h-10 px-4`                                                           | `40px` height, `16px` horizontal padding                                                                               |
| **Compact Button (`sm`)**                       | `h-8 px-3`                                                            | `32px` height, `12px` horizontal padding                                                                               |
| **Icon-Only Trigger (`icon`)**                  | `w-9 h-9` (primary) / `w-8 h-8` (compact in-panel)                    | `36px × 36px` primary square hit target; `32px × 32px` compact in-panel icon control (matching `h-8` `sm` height)      |

---

## Section 4: Exact Border Radius, Border Width & Border Color System

### 4.1 Border Width Rules

| Width | Tailwind Class                               | Exact Rule & Usage                                                                                                                                 |
| ----- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `1px` | `border`, `border-b`, `border-t`, `divide-y` | Standard hairline border for cards, form inputs, `InlineAlert`, `SegmentedTabs` tracks, floating popovers, and internal row dividers               |
| `0px` | `border-0`                                   | Resting state of borderless header icon/profile triggers (`NotificationsDropdown` bell button and `ProfileDropdown` wrapper button)                |
| `2px` | `ring-2`                                     | Clean cutout ring around avatar corner status dots and overlapping stacked avatars (`ring-2 ring-white`)                                           |
| `3px` | `focus-visible:ring-3`                       | Mandatory keyboard focus outline across all interactive controls (`focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30`) |

### 4.2 Border Color Rules

| Role                         | Hex / RGBA                             | Tailwind Class                                                   | Usage                                                                                         |
| ---------------------------- | -------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Default Subtle Border**    | `#e2e8f0` / `rgba(226, 232, 240, 0.8)` | `border-border-default` / `border-slate-200/80`                  | Cards, Auth shells, inputs at rest, `SegmentedTabs` track, `EmptyState` icon box              |
| **Internal Row Dividers**    | `#f1f5f9`                              | `border-border-subtle` / `border-slate-100` / `divide-slate-100` | Header bottom rule, popover header/footer separators, notification list dividers              |
| **Interactive Hover Border** | `rgba(63, 150, 253, 0.30)`             | `border-primary/30` / `hover:border-primary/30`                  | Interactive cards (`StatCard`, task rows, search input focus/hover)                           |
| **Keyboard Focus Ring**      | `rgba(63, 150, 253, 0.30)`             | `ring-primary/30` / `focus-visible:ring-primary/30`              | Buttons, inputs, tabs, links, borderless header triggers                                      |
| **Error Border**             | `#fda4af`                              | `border-rose-300`                                                | Invalid `FormField` / `PasswordInput` controls (paired with `focus-visible:ring-rose-500/20`) |

### 4.3 Border Radius Hierarchy

| Radius         | CSS Value          | Exact Element Mappings                                                                                                                                                                                                                                                                                                       |
| -------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rounded-2xl`  | `16px` (`1rem`)    | Auth card shells (`Login`, `Signup`, `ForgotPassword`, `ResetPassword`, `AcceptInvitation`), modals, standalone error boundary cards, and floating search/profile popovers (`Navbar` search results, `ProfileDropdown` + presence submenu)                                                                                   |
| `rounded-xl`   | `12px` (`0.75rem`) | Dashboard KPI cards (`StatCard`), widget containers, `NotificationsDropdown` panel + notification cards/tabs/action buttons, form inputs (`FormField`, `PasswordInput`), primary & large buttons (`Button` `md`/`lg`), `InlineAlert`, `SegmentedTabs` / `ViewToggle` track, inline empty/skeleton boxes, KPI `.t-icon-badge` |
| `rounded-lg`   | `8px` (`0.5rem`)   | Compact icon buttons (bell trigger, sidebar toggle, refresh button), compact/secondary buttons (`sm`, `icon`), `SegmentedTabs` / `ViewToggle` inner buttons, `NotificationsDropdown` inline context tags + `New` count badge, and dropdown menu items                                                                        |
| `rounded-md`   | `6px` (`0.375rem`) | Role & category pills (`Admin`, `Root`, `Manager`, `Member`, `Task`), numeric count badges inside `SegmentedTabs`                                                                                                                                                                                                            |
| `rounded-full` | `9999px`           | User avatars, presence status dots, notification unread counters (`9+`), segmented progress bar tracks, `Badge` pills, and `Navbar` global search bar pill                                                                                                                                                                   |

---

## Section 5: Reusable Component Blueprints (12 Canonical Components)

### Blueprint 1: `AuthShell` (plus Auth Sub-Primitives)

- **Canonical Path:** `Frontend/src/shared/components/ui/AuthShell.jsx`
  - **Compatibility Alias:** Re-exported as `AuthCardLayout` (and mirrored from `Frontend/src/features/auth/components/AuthCardLayout.jsx`) so existing auth screens remain non-breaking.
  - **Related Auth Sub-Primitives (`Frontend/src/features/auth/components/`):** `AuthDivider`, `AuthBackLink`, `AuthBrandFooter`, `AuthSuccessState`, `GoogleLoginButton`.

#### Props & Variants

| Component           | Prop                                                                                                | Type / Values       | Default                           | Notes                                                      |
| ------------------- | --------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------- | ---------------------------------------------------------- |
| `AuthShell`         | `title`                                                                                             | `string`            | Required                          | Rendered as `<h1>` (`text-xl font-bold`)                   |
| `AuthShell`         | `subtitle`                                                                                          | `string`            | `undefined`                       | Optional helper paragraph below title                      |
| `AuthShell`         | `children`                                                                                          | `ReactNode`         | Required                          | Form, alert, and divider content                           |
| `AuthShell`         | `footerExtra`                                                                                       | `ReactNode`         | `null`                            | Optional row below card / above brand footer               |
| `AuthShell`         | `showSecurityNote`                                                                                  | `boolean`           | `false`                           | Shows SSL/TLS security line inside `AuthBrandFooter`       |
| `AuthDivider`       | `label`                                                                                             | `string`            | `"Or"`                            | Uppercase micro-label centered between `1px` hairlines     |
| `AuthBackLink`      | `to`, `label`                                                                                       | `string`, `string`  | `ROUTES.LOGIN`, `"Back to Login"` | Left arrow (`ArrowLeft size={14}`) + link                  |
| `AuthBrandFooter`   | `showSecurityNote`, `className`                                                                     | `boolean`, `string` | `true`, `""`                      | Displays `BRAND.AUTH_FOOTER` (`"Powered by CloudAgentra"`) |
| `AuthSuccessState`  | `title`, `description`, `primaryLabel`, `primaryTo`, `showBackArrow`, `secondaryAction`, `children` | —                   | `"Back to Login"`, `ROUTES.LOGIN` | Emerald `CheckCircle2` badge + full-width primary CTA link |
| `GoogleLoginButton` | `onSuccess`, `onError`, `disabled`, `text`, `borderRadius`, `className`                             | —                   | `"continue_with"`, `"rounded-xl"` | `h-10` GIS wrapper matching sibling button radius          |

#### Interactive & Accessibility States

- **Logo Link:** `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 rounded-lg`; subtle `group-hover:scale-105 transition-transform duration-150`.
- **Back Link (`AuthBackLink`):** `text-xs font-semibold text-slate-600 hover:text-primary focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 rounded-md`.
- **Disabled Google Button:** `opacity-55 pointer-events-none`; unconfigured fallback renders dashed `border-slate-200 bg-slate-50 text-xs text-slate-400`.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<div className="min-h-screen bg-surface-page flex flex-col items-center justify-center px-4 py-8 sm:p-6">
  <div className="w-full max-w-md bg-surface-card p-6 sm:p-8 rounded-2xl border border-slate-200/80 shadow-(--shadow-card)">
    <div className="text-center mb-6">
      <Link
        to={ROUTES.LOGIN}
        className="inline-block group focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 rounded-lg"
      >
        <img
          src={BRAND.AUTH_LOGO_PATH}
          alt={BRAND.COMPANY_NAME}
          className="w-14 h-14 object-contain mx-auto drop-shadow-sm group-hover:scale-105 transition-transform duration-150"
        />
      </Link>
      <p className="text-[11px] font-bold uppercase tracking-widest text-primary mt-2 mb-1">
        {BRAND.COMPANY_NAME}
      </p>
      <h1 className="text-xl font-bold text-slate-900 tracking-tight leading-snug">
        {title}
      </h1>
      {subtitle && (
        <p className="text-sm text-slate-500 mt-1.5 leading-snug">{subtitle}</p>
      )}
    </div>

    <div className="space-y-4">{children}</div>
    {footerExtra && <div className="mt-5">{footerExtra}</div>}
  </div>

  <AuthBrandFooter showSecurityNote={showSecurityNote} className="mt-6" />
</div>
```

---

### Blueprint 2: `FormField` & `PasswordInput`

- **Canonical Paths:**
  - `Frontend/src/shared/components/ui/FormField.jsx`
  - `Frontend/src/shared/components/ui/PasswordInput.jsx`
  - **Compatibility Alias:** Existing `Frontend/src/shared/components/ui/Input.jsx` preserves legacy callers (such as `AcceptInvitationPage` and out-of-scope views).

#### Props & Variants

| Component       | Prop                              | Type         | Default       | Notes                                                                    |
| --------------- | --------------------------------- | ------------ | ------------- | ------------------------------------------------------------------------ |
| `FormField`     | `label`                           | `string`     | `undefined`   | Rendered with `mb-1.5` spacing and `htmlFor={inputId}`                   |
| `FormField`     | `id`, `name`, `type`              | `string`     | `type="text"` | Auto-generates stable `useId()` when `id` omitted                        |
| `FormField`     | `error`                           | `string`     | `undefined`   | Applies `border-rose-300`, `aria-invalid="true"`, and helper message     |
| `FormField`     | `hint`                            | `string`     | `undefined`   | Secondary `text-xs text-slate-500` caption when no error (`id={hintId}`) |
| `FormField`     | `icon`                            | `LucideIcon` | `undefined`   | `16px` left icon (`left-3.5`); switches padding from `px-3.5` to `pl-10` |
| `FormField`     | `rightElement`                    | `ReactNode`  | `undefined`   | Optional right adornment (`pr-10` reserved)                              |
| `FormField`     | `containerClassName`, `className` | `string`     | `""`          | Wrapper & `<input>` override hooks                                       |
| `PasswordInput` | `showPasswordToggle`              | `boolean`    | `true`        | Renders Lucide `Eye` / `EyeOff` (`size={16}`) visibility toggle button   |

#### Interactive & Accessibility States

- **Default:** `border border-slate-200/80 bg-white text-slate-900 placeholder:text-slate-400`.
- **Hover:** `hover:border-border-highlight`.
- **Focus-Visible:** `focus-visible:outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/30`.
- **Error:** `border-rose-300 focus-visible:border-rose-400 focus-visible:ring-rose-500/20`, `aria-invalid="true"`, `aria-describedby={errorId}`.
- **Disabled:** `disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed`.
- **Password Toggle Button:** `type="button"`, `aria-label={visible ? "Hide password" : "Show password"}`, `aria-pressed={visible}`, `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 rounded-md p-1`.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<div className={`w-full ${containerClassName}`}>
  {label && (
    <label
      htmlFor={inputId}
      className="block text-xs font-semibold text-slate-700 mb-1.5"
    >
      {label}
    </label>
  )}

  <div className="relative flex items-center">
    {Icon && (
      <Icon
        size={16}
        aria-hidden="true"
        className="absolute left-3.5 text-slate-400 pointer-events-none"
      />
    )}

    <input
      ref={ref}
      id={inputId}
      type={resolvedType}
      aria-invalid={Boolean(error)}
      aria-describedby={error ? errorId : hint ? hintId : undefined}
      className={[
        "w-full h-10 px-3.5 rounded-xl border text-sm text-slate-900 bg-white",
        "placeholder:text-slate-400 transition-all duration-150",
        "focus-visible:outline-none focus-visible:ring-3",
        "disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed",
        Icon && "pl-10",
        hasRightAdornment && "pr-10",
        error
          ? "border-rose-300 focus-visible:border-rose-400 focus-visible:ring-rose-500/20"
          : "border-slate-200/80 hover:border-border-highlight focus-visible:border-primary focus-visible:ring-primary/30",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />

    {showPasswordToggle && (
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute right-2.5 p-1 rounded-md text-slate-400 hover:text-slate-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    )}

    {!showPasswordToggle && rightElement && (
      <div className="absolute right-3 flex items-center text-slate-400">
        {rightElement}
      </div>
    )}
  </div>

  {error ? (
    <p id={errorId} className="mt-1.5 text-xs font-medium text-rose-600">
      {error}
    </p>
  ) : hint ? (
    <p id={hintId} className="mt-1.5 text-xs text-slate-500">
      {hint}
    </p>
  ) : null}
</div>
```

---

### Blueprint 3: `InlineAlert`

- **Canonical Path:** `Frontend/src/shared/components/ui/InlineAlert.jsx`
  - **Auth Wrapper:** `Frontend/src/features/auth/components/AuthFormAlert.jsx` maps pending verification to `warning` and auth errors to `error`.

#### Props & Variants

| Prop        | Type / Values | Default     | ARIA Role       | Tailwind Tokens                                                                          |
| ----------- | ------------- | ----------- | --------------- | ---------------------------------------------------------------------------------------- |
| `variant`   | `"error"`     | `"error"`   | `role="alert"`  | `bg-rose-50 text-rose-700 border-rose-200`, `AlertCircle` (`text-rose-500`)              |
| `variant`   | `"warning"`   | —           | `role="alert"`  | `bg-amber-50 text-amber-800 border-amber-200`, `Clock` (`text-amber-600`)                |
| `variant`   | `"success"`   | —           | `role="status"` | `bg-emerald-50 text-emerald-700 border-emerald-200`, `CheckCircle2` (`text-emerald-600`) |
| `variant`   | `"info"`      | —           | `role="status"` | `bg-primary-light text-primary-hover border-primary-subtle`, `Info` (`text-primary`)     |
| `message`   | `string`      | `undefined` | —               | Text content (falls back to `children`)                                                  |
| `action`    | `ReactNode`   | `null`      | —               | Optional right-aligned retry `<Button variant="secondary" size="sm">`                    |
| `className` | `string`      | `""`        | —               | Additional layout classes                                                                |

#### Interactive & Accessibility States

- Returns `null` when both `message` and `children` are empty.
- Uses `role="alert"` for `error`/`warning` (immediate assertive announcement) and `role="status"` for `success`/`info` (polite announcement).
- Any embedded `action` button inherits `Button`'s `focus-visible:ring-3 focus-visible:ring-primary/30`.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<div
  role={config.role}
  className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 transition-all text-left ${config.container} ${className}`}
>
  <div className="flex items-start gap-2.5 min-w-0 flex-1">
    <Icon
      size={16}
      aria-hidden="true"
      className={`shrink-0 mt-0.5 ${config.iconClass}`}
    />
    <div className="leading-snug flex-1 min-w-0">
      {typeof content === "string" ? <p>{content}</p> : content}
    </div>
  </div>
  {action && <div className="shrink-0">{action}</div>}
</div>
```

---

### Blueprint 4: `Button`

- **Canonical Path:** `Frontend/src/shared/components/ui/Button.jsx`

#### Props & Variants

| Prop                     | Values                         | Classes                                                                                                                                                                                 |
| ------------------------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `variant`                | `"primary"` (default)          | `t-surface-primary text-white`                                                                                                                                                          |
| `variant`                | `"secondary"`                  | `t-surface-neutral text-slate-700 dark:text-slate-200`                                                                                                                                  |
| `variant`                | `"subtle"`                     | `bg-primary-light text-primary-hover border border-primary-subtle bg-clip-padding shadow-[inset_0_1px_0_#ffffff,inset_0_-1px_2px_rgba(63,150,253,0.1)] enabled:hover:bg-primary-subtle` |
| `variant`                | `"danger"`                     | `t-surface-danger text-white focus-visible:ring-rose-500/30`                                                                                                                            |
| `variant`                | `"ghost"`                      | `border border-transparent bg-transparent text-slate-600 enabled:hover:bg-slate-100/80 enabled:hover:text-slate-900`                                                                    |
| `size`                   | `"md"` (default)               | `h-10 px-4 gap-2 rounded-xl text-sm`                                                                                                                                                    |
| `size`                   | `"sm"`                         | `h-8 px-3 gap-1.5 rounded-lg text-xs`                                                                                                                                                   |
| `size`                   | `"lg"`                         | `h-11 px-5 gap-2 rounded-xl text-base`                                                                                                                                                  |
| `size`                   | `"icon"`                       | `w-9 h-9 p-0 rounded-lg`                                                                                                                                                                |
| `loading`                | `boolean` (`false`)            | Swaps `leftIcon` for `<Loader2 className="h-4 w-4 animate-spin shrink-0" />` and sets `disabled`                                                                                        |
| `disabled`               | `boolean` (`false`)            | `disabled:opacity-55 disabled:cursor-not-allowed`                                                                                                                                       |
| `leftIcon` / `rightIcon` | `LucideIcon` or `ReactElement` | Rendered at `h-4 w-4 shrink-0 opacity-90` (`aria-hidden="true"`)                                                                                                                        |

#### Interactive & Accessibility States

- **Default:** `inline-flex items-center justify-center select-none font-medium tracking-[-0.01em] transition-all duration-150 ease-out cursor-pointer`.
- **Hover:** Handled per variant (`t-surface-*` hover color/border shift or `enabled:hover:bg-*`).
- **Focus-Visible:** `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30` (`focus-visible:ring-rose-500/30` on `danger`).
- **Active:** `enabled:active:scale-[0.985]` plus tactile inset compression on `.t-surface-*`.
- **Disabled / Loading:** `disabled={disabled || loading}`, `aria-busy={loading || undefined}`.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<button
  ref={ref}
  type={type}
  disabled={disabled || loading}
  aria-busy={loading || undefined}
  className={[
    "inline-flex items-center justify-center select-none font-medium tracking-[-0.01em]",
    "transition-all duration-150 ease-out cursor-pointer",
    "focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30",
    "enabled:active:scale-[0.985] disabled:opacity-55 disabled:cursor-not-allowed",
    variantClasses[variant],
    sizeClasses[size],
    className,
  ].join(" ")}
  {...props}
>
  {loading ? (
    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
  ) : (
    renderButtonIcon(leftIcon)
  )}
  {children}
  {!loading && renderButtonIcon(rightIcon)}
</button>
```

---

### Blueprint 5: `StatCard` (and 4-Card `StatsOverviewCards` Strip)

- **Canonical Paths:**
  - `Frontend/src/features/dashboard/components/StatCard.jsx`
  - `Frontend/src/features/dashboard/components/StatsOverviewCards.jsx`

#### Props & Variants

| Prop         | Type / Values         | Default     | Notes                                                                                                                 |
| ------------ | --------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------- |
| `title`      | `string`              | Required    | `text-xs font-semibold text-slate-500`                                                                                |
| `icon`       | `LucideIcon`          | Required    | Rendered at `size={18} strokeWidth={1.9}` inside `h-10 w-10 rounded-xl` tactile icon badge                            |
| `iconTone`   | `"primary" \| "rose"` | `"primary"` | Selects `.t-icon-badge text-primary` vs `.t-icon-badge-rose text-accent-rose`                                         |
| `onClick`    | `function \| null`    | `null`      | Renders `<button type="button">` when provided, else `<div>`                                                          |
| `isActive`   | `boolean`             | `false`     | Active filter ring (`border-primary/50 ring-1 ring-primary/15` or `border-accent-rose/60 ring-1 ring-accent-rose/20`) |
| `activeTone` | `"primary" \| "rose"` | `"primary"` | Semantic active border highlight                                                                                      |
| `children`   | `ReactNode`           | Required    | Metric numeral (`text-3xl tabular-nums`), ratio/badge, and footer bar or subtext                                      |

#### 4-Card `StatsOverviewCards` Specification (`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`)

1. **`Total Projects`:** Icon `FolderKanban` (`iconTone="primary"`), non-clickable (`div`). Displays zero-padded project count (`text-3xl font-bold tabular-nums`), right-aligned `completed/total` ratio (`text-xs font-semibold text-slate-500 tabular-nums`) + `<Badge variant="primary">{projectDonePercent}% done</Badge>`, and `SegmentedStatusFooter` (`h-2.5 rounded-full bg-surface-subtle` with `bg-accent-emerald`, `bg-primary`, `bg-accent-rose` proportional segments + dot legend).
2. **`Total Assigned`:** Icon `ClipboardList` (`iconTone="primary"`), clickable (`onSelectFilter("ALL")`, `isActive={activeTaskFilter === "ALL"}`). Displays `completed/total` ratio + `{taskDonePercent}% done` `<Badge variant="primary">` + `SegmentedStatusFooter` (`done`, `active`, `overdue` bars & dot legend).
3. **`In Progress / Todo`:** Icon `Clock3` (`iconTone="primary"`), clickable (`onSelectFilter("IN_PROGRESS")`, `isActive={activeTaskFilter === "IN_PROGRESS"}`). Displays count (`text-3xl tabular-nums`), `<Badge variant="primary">On track</Badge>`, and `dueTodayCount > 0 ? "${dueTodayCount} due today · View active" : "Active non-overdue tasks"`.
4. **`Overdue`:** Icon `AlertTriangle` (`iconTone="rose"`, `activeTone="rose"`), clickable (`onSelectFilter("OVERDUE")`, `isActive={activeTaskFilter === "OVERDUE"}`). Displays count (`text-3xl tabular-nums`), **conditional badge**: `<Badge variant="danger">Action needed</Badge>` when `overdueCount > 0`, otherwise neutral `<Badge variant="default">On schedule</Badge>`, and subtext `"Past due date · Filter overdue"` vs `"All deadlines on schedule"`.

#### Interactive & Accessibility States

- **Resting Card:** `bg-surface-card border border-border-default rounded-xl p-4 sm:p-5 shadow-(--shadow-card)`.
- **Hover:** `hover:border-border-highlight hover:shadow-(--shadow-card-hover)`; icon container scales smoothly (`group-hover:scale-105 group-hover:shadow-sm` + `group-hover:border-primary/35` or `group-hover:border-accent-rose/40`).
- **Focus-Visible (clickable cards):** `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30`.
- **Active Click:** `active:scale-[0.99]`, `aria-pressed={isActive}`.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<Tag
  {...(onClick ? { type: "button", onClick, "aria-pressed": isActive } : {})}
  className={[
    "group bg-surface-card border rounded-xl p-4 sm:p-5 shadow-(--shadow-card)",
    "flex flex-col justify-between gap-4 transition-all duration-150 ease-out",
    onClick &&
      "text-left cursor-pointer active:scale-[0.99] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30",
    isActive
      ? activeTone === "rose"
        ? "border-accent-rose/60 ring-1 ring-accent-rose/20"
        : "border-primary/50 ring-1 ring-primary/15"
      : "border-border-default hover:border-border-highlight hover:shadow-(--shadow-card-hover)",
  ]
    .filter(Boolean)
    .join(" ")}
>
  <div className="flex items-center justify-between gap-3 w-full">
    <span className="text-xs font-semibold text-slate-500">{title}</span>
    <span
      className={`${
        iconTone === "rose"
          ? "t-icon-badge-rose text-accent-rose group-hover:border-accent-rose/40"
          : "t-icon-badge text-primary group-hover:border-primary/35"
      } h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-all duration-150 ease-out group-hover:scale-105 group-hover:shadow-sm`}
    >
      {Icon && <Icon size={18} strokeWidth={1.9} aria-hidden="true" />}
    </span>
  </div>
  {children}
</Tag>
```

---

### Blueprint 6: `SegmentedTabs`

- **Canonical Path:** `Frontend/src/shared/components/ui/SegmentedTabs.jsx`
- **Primary Consumers:** `CompletionVelocityChart` (`Daily` / `Weekly` / `Monthly` with `fullWidthGrid`), `AssignedTasksList` (5-tab task status filter with `tab.count` pills), `NotificationDropdown` (`Updates` / `My Logs`).

#### Props & Variants

| Prop            | Type                                            | Default     | Notes                                                                                                               |
| --------------- | ----------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------- |
| `tabs`          | `Array<string \| { id, label, count?, icon? }>` | `[]`        | Normalizes strings into `{ id, label }` objects                                                                     |
| `activeTab`     | `string`                                        | Required    | Matches `tab.id`                                                                                                    |
| `onChange`      | `(tabId: string) => void`                       | Required    | Triggered on tab click                                                                                              |
| `ariaLabel`     | `string`                                        | `undefined` | Accessible `role="tablist"` label                                                                                   |
| `fullWidthGrid` | `boolean`                                       | `false`     | Uses dynamic `gridTemplateColumns: repeat(tabs.length, minmax(0, 1fr))` so 2-, 3-, 4-, or 5-tab tracks size equally |
| `className`     | `string`                                        | `""`        | Container override classes                                                                                          |

#### Interactive & Accessibility States

- **Layout-Shift Prevention:** Every tab locks identical `h-8 px-3 rounded-lg border text-xs font-semibold whitespace-nowrap` dimensions across active and inactive states (inactive uses `border-transparent` so activating `t-surface-primary`'s `1px` border never shifts width or height).
- **Keyboard & ARIA:** Container uses `role="tablist" aria-label={ariaLabel}`; each button uses `role="tab" aria-selected={isActive}` and `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30`.
- **Optional `tab.count` Pill:** When `typeof tab.count === "number"`, displays a compact `tabular-nums` counter badge inside the tab.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<div
  role="tablist"
  aria-label={ariaLabel}
  style={
    fullWidthGrid && normalizedTabs.length > 0
      ? {
          gridTemplateColumns: `repeat(${normalizedTabs.length}, minmax(0, 1fr))`,
        }
      : undefined
  }
  className={`${
    fullWidthGrid
      ? "inline-grid items-center gap-1"
      : "inline-flex flex-wrap items-center gap-1"
  } rounded-xl bg-surface-subtle p-1 border border-border-default ${className}`}
>
  {normalizedTabs.map((tab) => {
    const isActive = activeTab === tab.id;
    const TabIcon = tab.icon;
    return (
      <button
        key={tab.id}
        type="button"
        role="tab"
        aria-selected={isActive}
        onClick={() => onChange?.(tab.id)}
        className={`inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-center whitespace-nowrap border transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${
          isActive
            ? "t-surface-primary text-white"
            : "border-transparent bg-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
        }`}
      >
        {TabIcon && <TabIcon size={13} aria-hidden="true" />}
        <span>{tab.label}</span>
        {typeof tab.count === "number" && (
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none tabular-nums ${
              isActive
                ? "bg-white/20 text-white"
                : "bg-white text-slate-600 border border-slate-200/80"
            }`}
          >
            {tab.count}
          </span>
        )}
      </button>
    );
  })}
</div>
```

---

### Blueprint 7: `Navbar`

- **Canonical Path:** `Frontend/src/shared/components/layout/Navbar.jsx`

#### Props & Sub-Zones

| Prop / Zone                            | Type / Classes                                                                                                                                                                         | Notes                                                                                                                                                           |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onToggleSidebar`                      | `() => void`                                                                                                                                                                           | Opens mobile drawer on `< lg` viewports                                                                                                                         |
| **Header Shell**                       | `h-20 bg-white px-4 md:px-5 flex items-center justify-between sticky top-0 z-30 border-b border-slate-100`                                                                             | Sticky `80px` bar (uses canonical Section 4.2 `border-slate-100` internal divider)                                                                              |
| **Mobile Brand Cluster (`lg:hidden`)** | Hamburger button (`w-9 h-9 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100/80`) + `BRAND.PRODUCT_LOGO_PATH` (`w-9 h-9`) + `{BRAND.PRODUCT_NAME}` (`"ZYRA"`) wordmark | Uses `Menu` (`size={20}`)                                                                                                                                       |
| **Global Search Pill**                 | `flex-1 max-w-md mx-2 sm:mx-4` with `rounded-full` input (`bg-surface-input` / `bg-surface-subtle`)                                                                                    | 250ms debounced `dashboardService.searchWorkspace(query, "accessible", { signal })` with `AbortController` cleanup                                              |
| **Search Results Popover**             | `rounded-2xl bg-white shadow-(--shadow-elevated) border border-slate-200/80 p-1.5`                                                                                                     | Grouped `Projects`, `Tasks`, and `Team` sections separated by `divide-y divide-slate-100`                                                                       |
| **Right Trigger Cluster**              | `flex items-center gap-2.5 sm:gap-3.5`                                                                                                                                                 | Hosts `<NotificationDropdown />` (Blueprint 8 `NotificationsDropdown` spec) + `<ProfileDropdown user={user} onLogout={logout} />` (borderless resting triggers) |

#### Interactive & Accessibility States

- **Search Input:** Resting `bg-surface-input border border-transparent text-xs font-medium text-slate-800 placeholder:text-slate-400`; hover `hover:bg-surface-subtle`; focus-visible `focus-visible:bg-white focus-visible:border-primary/30 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30`.
- **Search Loading:** Displays `Loader2` (`size={16} animate-spin text-primary`) inside the search icon button during active requests; cancels stale requests via `AbortController`.
- **Mobile Hamburger & Search Popover Rows:** `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30`; popover rows use `px-3 py-2 rounded-lg hover:bg-slate-50`.
- **Dismissal:** Closes search popover on outside `pointerdown` or `Escape` key.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<header className="h-20 bg-white px-4 md:px-5 flex items-center justify-between sticky top-0 z-30 border-b border-slate-100">
  {/* Mobile Navigation Trigger & ZYRA Identity */}
  <div className="flex items-center gap-2.5 sm:gap-3 lg:hidden">
    <button
      type="button"
      onClick={onToggleSidebar}
      aria-label="Toggle navigation menu"
      className="w-9 h-9 rounded-lg border-0 bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
    >
      <Menu size={20} strokeWidth={2.2} />
    </button>
    <img
      src={BRAND.PRODUCT_LOGO_PATH}
      alt={BRAND.PRODUCT_NAME}
      className="w-9 h-9 object-contain"
    />
    <span className="font-bold text-slate-900 text-lg tracking-tight hidden sm:inline-block">
      {BRAND.PRODUCT_NAME}
    </span>
  </div>

  {/* Scoped Global Search Bar Pill */}
  <div className="flex-1 max-w-md mx-2 sm:mx-4" ref={searchContainerRef}>
    <div className="relative">
      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search projects, tasks, or team..."
        className="w-full h-10 pl-5 pr-11 bg-surface-input hover:bg-surface-subtle text-xs font-medium text-slate-800 rounded-full border border-transparent focus-visible:border-primary/30 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 transition-all placeholder:text-slate-400"
      />
      <button
        type="button"
        aria-label="Search"
        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 rounded-md"
      >
        {isSearching ? (
          <Loader2 size={16} className="animate-spin text-primary" />
        ) : (
          <Search size={18} />
        )}
      </button>

      {isSearchOpen && search.trim() && (
        <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-(--shadow-elevated) border border-slate-200/80 p-1.5 z-50">
          <ThinScrollbar className="max-h-96 divide-y divide-slate-100">
            {/* Grouped Projects / Tasks / Team rows: px-3 py-2 rounded-lg hover:bg-slate-50 */}
          </ThinScrollbar>
        </div>
      )}
    </div>
  </div>

  {/* Borderless Header Action Triggers */}
  <div className="flex items-center gap-2.5 sm:gap-3.5">
    <NotificationDropdown />
    <ProfileDropdown user={user} onLogout={logout} />
  </div>
</header>
```

---

### Blueprint 8: `NotificationsDropdown`

- **Canonical Path:** `Frontend/src/features/notifications/components/NotificationDropdown.jsx` (exported as `NotificationDropdown` / `NotificationsDropdown`).

#### Props & Structure

| Prop / Sub-Element                    | Type / Tokens                                                                                                                                                                               | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `onOpen`                              | `() => void`                                                                                                                                                                                | Optional callback invoked when popover opens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Bell Trigger**                      | `relative w-9 h-9 rounded-lg border-0 bg-transparent text-slate-600 hover:bg-slate-100/80 hover:text-primary`                                                                               | Borderless resting state; displays `Bell` (`w-4.5 h-4.5`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Unread Counter Pill**               | `absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 px-1 rounded-full bg-primary text-white text-[10px] font-bold tabular-nums ring-2 ring-white`                                                 | Caps display at `"9+"` when `unreadCount > 9`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Floating Popover**                  | `fixed inset-x-3 top-20 sm:inset-x-auto sm:top-full sm:absolute sm:right-0 sm:mt-2 sm:w-104 bg-white rounded-xl shadow-(--shadow-elevated) border border-slate-200/80 z-50 overflow-hidden` | Full-width `inset-x-3` on mobile (`< 640px`) below `h-20` navbar so it never clips off-screen; right-aligned `sm:w-104` on desktop                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Header & Action Controls**          | `{unreadCount} New` (`rounded-lg`), `Mark all read` (`h-8 px-3 rounded-xl border border-border-default bg-white`), `RefreshCw` (`w-8 h-8 rounded-xl border border-border-default bg-white`) | Clicking `Mark all read` optimistically clears `Unread` and persists `isRead: true` + `readAt` via `PATCH /api/notifications/read-all`                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Mode Switcher**                     | `All` (full history via `GET /api/notifications`) / `Unread` (`?unreadOnly=true`) / `Tasks` / `Projects` / `DM`                                                                             | Spaced `h-8 px-3 rounded-xl` tabs (`t-surface-primary text-white` active vs `border-border-default bg-white` inactive)                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Compact 2-Line Cards (`h-[66px]`)** | `<ThinScrollbar className="max-h-96 p-3 space-y-2">`                                                                                                                                        | Fixed `h-[66px]` `rounded-xl` cards (`bg-primary-light/60 border-primary/20` unread vs `bg-white border-border-default/80` read), circular avatar + corner mini badge (no left dot), Line 1 (`text-[13px] font-semibold` headline + relative time `2h` / `6d`), Line 2 (`text-xs` `Actor • Action` + `rounded-lg` badge e.g. `Zyra • Task`, `TODO → IN_REVIEW`, `Chat`, or role), right hover `rounded-lg` dismiss `X` + `ChevronRight`; empty state shows `"You're all caught up"` with `"View all activity"` (`rounded-xl`) switching to `All` |
| **Avatar + Corner Mini-Badge**        | `<Avatar size="md" className="w-9 h-9" />` + `absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full ring-2 ring-white`                                                                       | Null-safe actor fallback parses sender initials from `message`; corner badge uses semantic icons (`UserPlus`, `Check`, `Plus`, `Activity`)                                                                                                                                                                                                                                                                                                                                                                                                       |

#### Interactive & Accessibility States

- **Trigger vs. In-Panel Control Sizing:** Primary top-level header trigger (`Bell`) uses `w-9 h-9 rounded-lg` (`36px` hit target), while the secondary in-panel refresh icon button uses compact `w-8 h-8 rounded-xl` (`32px`).
- **Trigger:** `aria-label="Notifications"`, `aria-haspopup="menu"`, `aria-expanded={isOpen}`, `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30`.
- **Optimistic Removal & Soft-Delete:** Clicking a card marks it read (`PATCH /api/notifications/:id/read`) and immediately removes it from `Unread`; clicking hover `X` dismisses it (`DELETE /api/notifications/:id`, `isDeleted: true`) so it never reappears.
- **Loading / Empty States:** Uses `4` `h-[66px] rounded-xl animate-pulse` skeleton cards or `"You're all caught up"` (`rounded-xl`) prompt with `"View all activity"` button inside `ThinScrollbar`.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<div className="relative" ref={containerRef}>
  <button
    type="button"
    onClick={handleToggle}
    aria-label="Notifications"
    aria-haspopup="menu"
    aria-expanded={isOpen}
    className="relative w-9 h-9 rounded-lg border-0 bg-transparent flex items-center justify-center text-slate-600 hover:bg-slate-100/80 hover:text-primary transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
  >
    <Bell className="w-4.5 h-4.5" aria-hidden="true" />
    {unreadCount > 0 && (
      <span className="absolute -top-0.5 -right-0.5 min-w-4.5 h-4.5 px-1 rounded-full bg-primary text-white text-[10px] font-bold leading-none tabular-nums flex items-center justify-center ring-2 ring-white">
        {unreadCount > 9 ? "9+" : unreadCount}
      </span>
    )}
  </button>

  {isOpen && (
    <div
      role="menu"
      aria-label="Notifications drawer"
      className="fixed inset-x-3 top-20 sm:inset-x-auto sm:top-full sm:absolute sm:right-0 sm:mt-2 sm:w-104 bg-white rounded-xl shadow-(--shadow-elevated) border border-slate-200/80 z-50 overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-semibold text-slate-900">
            Notifications
          </h3>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-lg bg-primary/12 text-primary text-[10px] font-semibold leading-none tabular-nums">
              {unreadCount} New
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={markAllAsRead}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-primary hover:text-primary-hover hover:bg-primary/10 transition-colors cursor-pointer"
          >
            <CheckCheck size={13} />
            <span>Mark all read</span>
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Refresh notifications"
            className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 transition-colors cursor-pointer"
          >
            <RefreshCw
              size={14}
              className={isRefreshing ? "animate-spin text-primary" : ""}
            />
          </button>
        </div>
      </div>

      <ThinScrollbar className="max-h-96 p-2 space-y-1.5">
        {/* Compact h-[66px] rounded-xl 2-line notification cards + rounded-lg context badges */}
      </ThinScrollbar>
    </div>
  )}
</div>
```

---

### Blueprint 9: `ProfileDropdown`

- **Canonical Paths:**
  - `Frontend/src/shared/components/layout/ProfileDropdown.jsx`
  - `Frontend/src/shared/utils/presence.js` (`PRESENCE_STORAGE_KEY = "agentrateam_user_presence"`, `PRESENCE_CHANGE_EVENT = "agentrateam:presence-change"`, `useUserPresence()`)

#### Props & Presence Options

| Prop / Option        | Values                          | Visual Token / Behavior                                                                                     |
| -------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `user`               | `{ name, email, avatar, role }` | Displays `<Avatar size="sm">` in trigger and `<Avatar size="md">` in menu header                            |
| `onLogout`, `onOpen` | `() => void`                    | Signs out or notifies parent when opened                                                                    |
| `online`             | `"Online"`                      | `w-2.5 h-2.5 rounded-full bg-emerald-500` (`#10b981`)                                                       |
| `idle`               | `"Idle"`                        | `Moon` icon `text-amber-500 fill-amber-500` (`#f59e0b`)                                                     |
| `dnd`                | `"Do Not Disturb"`              | `MinusCircle` icon `text-rose-500` (`#f43f5e`) + subtext `"You will not receive desktop notifications"`     |
| `invisible`          | `"Invisible"`                   | `rounded-full border-2 border-slate-400 bg-white` (`#64748b` neutral) + subtext `"You will appear offline"` |

#### Interactive & Accessibility States

- **Resting Trigger:** Borderless wrapper `border-0 bg-transparent hover:bg-slate-100/80 rounded-lg px-2 py-1.5`, with `group-hover:text-primary` on `<ChevronDown>` and `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30`.
- **Avatar Cutout:** Presence badge anchored at `-bottom-0.5 -right-0.5` with `ring-2 ring-white`.
- **Role Badge:** `rounded-md text-[11px] font-semibold` (`bg-primary/12 text-primary` for `admin`/`manager`; `bg-slate-100 text-slate-600` for `member`).
- **Floating Panels:** Main popover (`w-60 rounded-2xl p-1.5 border border-slate-200/80 shadow-(--shadow-elevated)`) and side/nested presence submenu (`w-auto sm:w-64 rounded-2xl p-1.5 border border-slate-200/80 shadow-(--shadow-elevated)`).
- **Menu Rows:** All primary rows and presence options use `px-3 py-2 rounded-lg text-sm font-medium` (`role="menuitem"` / `role="menuitemradio"` with `aria-checked`).

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<div className="relative" ref={menuRef}>
  <button
    type="button"
    onClick={handleToggleMenu}
    aria-haspopup="menu"
    aria-expanded={isOpen}
    className="group inline-flex items-center gap-2.5 px-2 py-1.5 border-0 bg-transparent hover:bg-slate-100/80 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30"
  >
    <div className="relative w-8 h-8 shrink-0">
      <Avatar
        src={user?.avatar}
        name={user?.name}
        email={user?.email}
        size="sm"
      />
      <span
        className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-white rounded-full ring-2 ring-white flex items-center justify-center"
        aria-hidden="true"
      >
        <PresenceIndicator status={presence} compact />
      </span>
    </div>

    <div className="hidden sm:flex flex-col items-start text-left min-w-0">
      <span className="text-sm font-semibold text-slate-900 leading-tight whitespace-nowrap max-w-36 truncate">
        {user?.name || "Team Member"}
      </span>
      <span className="mt-0.5 capitalize px-2 py-0.5 rounded-md text-[11px] font-semibold leading-none bg-primary/12 text-primary">
        {user?.role || "member"}
      </span>
    </div>

    <ChevronDown
      className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors shrink-0"
      aria-hidden="true"
    />
  </button>

  {isOpen && (
    <div
      role="menu"
      aria-label="User profile menu"
      className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-(--shadow-elevated) border border-slate-200/80 p-1.5 z-50"
    >
      <div className="px-3 py-2.5 border-b border-slate-100 flex items-center gap-3">
        <Avatar
          src={user?.avatar}
          name={user?.name}
          email={user?.email}
          size="md"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 truncate leading-tight">
            {user?.name}
          </p>
          <p className="text-xs text-slate-500 truncate mt-0.5 leading-tight">
            {user?.email}
          </p>
        </div>
      </div>

      {/* Presence Submenu Trigger + Floating Submenu (rounded-2xl p-1.5, rows px-3 py-2 rounded-lg) */}
      {/* Menu Items (My Profile, Settings, Console): px-3 py-2 rounded-lg hover:bg-slate-50 */}
      {/* Sign Out: px-3 py-2 rounded-lg text-rose-600 hover:bg-rose-50/80 */}
    </div>
  )}
</div>
```

---

### Blueprint 10: `ThinScrollbar`

- **Canonical Paths:**
  - `Frontend/src/shared/components/ui/ThinScrollbar.jsx`
  - `.thin-scrollbar` utility in `Frontend/src/styles/globals.css` (generalizing `.notification-scrollbar`)

#### Props & CSS Rules

| Prop / CSS Selector     | Default / Exact Rule                                                            | Notes                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `as`                    | `"div"`                                                                         | Polymorphic wrapper tag (`"div"`, `"ul"`, `"section"`, etc.)                            |
| `className`             | `""`                                                                            | Combine with max-height constraints such as `max-h-96`                                  |
| `children`              | Required                                                                        | Scrollable content                                                                      |
| `.thin-scrollbar`       | `scrollbar-width: thin; scrollbar-color: rgba(203, 213, 225, 0.8) transparent;` | `4px` width & height in WebKit, transparent track, pill thumb (`border-radius: 9999px`) |
| `.thin-scrollbar:hover` | `scrollbar-color: rgba(63, 150, 253, 0.6) transparent;`                         | Shifts thumb to Sky Blue tint on hover                                                  |

#### Copy-Pasteable CSS & Component Recipe

```css
/* Frontend/src/styles/globals.css */
.thin-scrollbar {
  scrollbar-width: thin;
  scrollbar-color: rgba(203, 213, 225, 0.8) transparent;
}

.thin-scrollbar:hover {
  scrollbar-color: rgba(63, 150, 253, 0.6) transparent;
}

.thin-scrollbar::-webkit-scrollbar {
  width: 4px;
  height: 4px;
}

.thin-scrollbar::-webkit-scrollbar-track {
  background: transparent;
}

.thin-scrollbar::-webkit-scrollbar-thumb {
  background-color: rgba(203, 213, 225, 0.8);
  border-radius: 9999px;
  transition: background-color 0.15s ease-in-out;
}

.thin-scrollbar::-webkit-scrollbar-thumb:hover {
  background-color: rgba(63, 150, 253, 0.6);
}
```

```jsx
export const ThinScrollbar = ({
  as: Component = "div",
  className = "",
  children,
  ...props
}) => (
  <Component
    className={`thin-scrollbar overflow-y-auto ${className}`}
    {...props}
  >
    {children}
  </Component>
);
```

---

### Blueprint 11: `Skeleton / Empty / Error` States

- **Canonical Paths:**
  - `Frontend/src/shared/components/ui/PageLoadingFallback.jsx`
  - `Frontend/src/shared/components/ui/EmptyState.jsx`
  - `Frontend/src/shared/components/ui/InlineAlert.jsx`
  - `Frontend/src/shared/components/ui/AppErrorBoundary.jsx` & `RouteErrorBoundary.jsx`
  - Feature skeletons inside `StatsOverviewCards.jsx`, `CompletionVelocityChart.jsx`, `AssignedTasksList.jsx`, `DashboardWeatherClock.jsx`, and `ScheduleRightRail.jsx`

#### State Rules & Dimension Parity (Layout-Shift-Free)

| State                                          | Container Geometry                                                                                                                                       | Exact Dimension & Surface Rules                                                                                                                                                                                                                           |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Route Suspense (`PageLoadingFallback`)**     | `min-h-screen bg-surface-page flex items-center justify-center p-6`                                                                                      | Centered `w-12 h-12 rounded-xl bg-primary-light border border-primary-subtle` with `<Loader2 className="w-6 h-6 text-primary animate-spin" />` + `rounded-xl border border-border-default bg-surface-card p-4` skeleton preview                           |
| **KPI Strip Skeleton (`StatsOverviewCards`)**  | `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`                                                                                                        | 4 cards (`rounded-xl p-4 sm:p-5 border border-border-default bg-surface-card animate-pulse`) matching loaded height: header (`h-3.5 w-24` + `h-10 w-10 rounded-xl`), numeral (`h-8 w-16`), bar (`h-2.5 w-full rounded-full`), and legend row (`h-3 w-32`) |
| **Chart Skeleton (`CompletionVelocityChart`)** | `h-56` container (`p-5 sm:p-6 rounded-xl`)                                                                                                               | Matches exact `h-56` (`224px`) loaded chart body height (`flex items-end justify-between gap-4 px-8 pb-6 animate-pulse` with `bg-surface-subtle rounded-t-md` bars)                                                                                       |
| **Task List Skeleton (`AssignedTasksList`)**   | `space-y-2.5 animate-pulse`                                                                                                                              | 4 placeholder rows (`h-17 rounded-xl bg-surface-input border border-border-default/70`) matching loaded task item height                                                                                                                                  |
| **Right Rail Skeleton (`ScheduleRightRail`)**  | `rounded-xl p-5 border border-border-default bg-surface-card animate-pulse`                                                                              | Placeholder schedule & recent activity blocks matching loaded `ScheduleRightRail` section heights                                                                                                                                                         |
| **Widget / Section `EmptyState`**              | `p-6 sm:p-10 text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200/80 flex flex-col items-center justify-center space-y-3`         | `w-11 h-11 rounded-xl bg-white border border-slate-200/80 shadow-(--shadow-card) flex items-center justify-center text-slate-400`, `text-sm font-bold text-slate-800`, `text-xs text-slate-500`, optional `<Button variant="primary" size="sm">`          |
| **Inline / API Error Retry**                   | `<InlineAlert variant="error" message={error} action={<Button variant="secondary" size="sm" leftIcon={RefreshCw} onClick={retry}>Try Again</Button>} />` | Used inside `DashboardPage`, `ForgotPasswordForm`, and widget error states                                                                                                                                                                                |
| **App / Route Error Boundary**                 | `w-full max-w-md bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-(--shadow-card) text-center`                                          | Icon badge `w-12 h-12 mx-auto mb-4 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-500` (or `bg-amber-50 border-amber-200/80 text-amber-500`), actions rendered via `<Button variant="secondary">` / `<Button variant="primary">`               |

#### Copy-Pasteable `EmptyState` & Error Boundary Recipe

```jsx
{
  /* Inline EmptyState */
}
<div
  className={`p-6 sm:p-10 text-center bg-slate-50/60 rounded-xl border border-dashed border-slate-200/80 flex flex-col items-center justify-center space-y-3 ${className}`}
>
  <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/80 shadow-(--shadow-card) flex items-center justify-center text-slate-400">
    <Icon size={20} aria-hidden="true" />
  </div>
  <div className="space-y-1 max-w-sm">
    <h3 className="text-sm font-bold text-slate-800">{title}</h3>
    {description && (
      <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
    )}
  </div>
  {actionText && onAction && (
    <Button variant="primary" size="sm" onClick={onAction}>
      {actionText}
    </Button>
  )}
</div>;

{
  /* Route / App Error Fallback Card */
}
<div className="min-h-screen bg-surface-page flex items-center justify-center p-4 sm:p-6">
  <div className="w-full max-w-md bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-(--shadow-card) text-center">
    <div className="w-12 h-12 mx-auto mb-4 bg-rose-50 border border-rose-200/80 rounded-xl flex items-center justify-center text-rose-500">
      <AlertTriangle size={22} aria-hidden="true" />
    </div>
    <h1 className="text-xl font-bold text-slate-900 tracking-tight">{title}</h1>
    <p className="mt-1.5 text-sm text-slate-500 leading-snug">{message}</p>
    <div className="mt-6 flex items-center justify-center gap-3">
      <Button variant="secondary" onClick={onSecondary}>
        Go Back
      </Button>
      <Button variant="primary" onClick={onPrimary}>
        Reload Page
      </Button>
    </div>
  </div>
</div>;
```

---

### Blueprint 12: `ViewToggle`

- **Canonical Path:** `Frontend/src/shared/components/ui/ViewToggle.jsx`
- **Primary Consumers:** `DriveWorkspace` (`grid` / `list` display mode), `TasksPage` (`grid` / `list` view mode).

#### Props & Variants

| Prop                       | Type                                          | Default                                | Notes                                                                                                                                                           |
| -------------------------- | --------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `value` / `view`           | `string`                                      | `"grid"`                               | Controlled active option value (`value` takes precedence over `view`)                                                                                           |
| `onChange`                 | `(nextValue: string) => void`                 | Required                               | Invoked with the clicked option's `value`                                                                                                                       |
| `options`                  | `Array<{ value \| id, label, icon, title? }>` | `grid` (`LayoutGrid`), `list` (`List`) | Extensible option list for icon toggle controls                                                                                                                 |
| `ariaLabel` / `aria-label` | `string`                                      | `"View mode"`                          | Accessible label for `role="group"` container                                                                                                                   |
| `size`                     | `"sm" \| "md"`                                | `"md"`                                 | `sm`: `h-9 max-h-10` container, `w-7 h-7` (`28px`) button (`w-3.5 h-3.5` icon); `md`: `h-[40px] max-h-10` container, `w-8 h-8` (`32px`) button (`w-4 h-4` icon) |
| `className`                | `string`                                      | `""`                                   | Optional extra classes on the outer track                                                                                                                       |

#### Interactive & Accessibility States

- **Outer Track:** `inline-flex items-center gap-1 p-[3px] rounded-lg bg-surface-subtle/50 border border-border-default h-[40px] max-h-10 self-start sm:self-auto shrink-0` (`40px` outer height with `3px` breathing padding around `32px` buttons) with `role="group"` and `aria-label`.
- **Layout-Shift Prevention:** Every toggle button locks fixed square dimensions (`w-8 h-8` for `md`, `w-7 h-7` for `sm`), `rounded-md`, `shrink-0`, and `1px` `border box-border` (`border-transparent` when inactive) so switching to `.t-surface-neutral` causes zero layout shift.
- **Active State:** `t-surface-neutral text-primary` with `aria-pressed={true}`.
- **Inactive State:** `border-transparent bg-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200` with `aria-pressed={false}`.
- **Focus-Visible:** `focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30`.

#### Copy-Pasteable Anatomy & Tailwind Recipe

```jsx
<div
  role="group"
  aria-label={resolvedAriaLabel}
  className={`inline-flex items-center gap-1 p-0.75 rounded-lg bg-surface-subtle/50 border border-border-default ${resolvedSize.container} self-start sm:self-auto shrink-0 ${className}`.trim()}
>
  {normalizedOptions.map((opt) => {
    const isActive = activeValue === opt.value;
    const Icon = opt.icon;
    return (
      <button
        key={opt.value}
        type="button"
        aria-label={opt.label}
        aria-pressed={isActive}
        title={opt.title || opt.label}
        onClick={() => onChange?.(opt.value)}
        className={`inline-flex items-center justify-center rounded-md border box-border shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/30 ${resolvedSize.button} ${
          isActive
            ? "t-surface-neutral text-primary"
            : "border-transparent bg-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        }`}
      >
        {Icon && (
          <Icon
            className={`${resolvedSize.icon} shrink-0`}
            aria-hidden="true"
          />
        )}
      </button>
    );
  })}
</div>
```
