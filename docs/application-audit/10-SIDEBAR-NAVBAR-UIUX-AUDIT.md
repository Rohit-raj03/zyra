# 10 — Sidebar & Header (Navbar) UI/UX Audit

This document audits the **application shell** of ZYRA — the persistent left `Sidebar` and the top `Navbar` header (including the header action cluster: notifications and profile) — for visual consistency, interaction design, responsiveness, accessibility, and design-system compliance. Findings are based on static code review plus exact WCAG contrast math; runtime browser verification items are explicitly marked.

**Audit date:** 12 December 2026
**Audit type:** Frontend UI/UX + Accessibility (WCAG 2.2 AA target)
**Status:** Source code modified — branding and header restructure applied (see §4 and §5)
**App shell instance:** Single instance via `Frontend/src/shared/components/layout/MainLayout.jsx` (used by all authenticated routes)

---

## 1. Executive Summary

| Dimension | Rating | Summary |
|---|---|---|
| **Visual design quality** | 🟢 Good | Brand standardized to `Zyra` with `A product by CloudAgentra` subtitle; header logo + text restructured so only the logo is a button; toggle uses theme tokens; token deviations: mobile drawer logo `w-9 h-9` (36px) vs `w-11 h-11` (44px) on desktop, collapsed icons `text-slate-400` contrast 2.56:1. Contrast failures: active nav 2.77:1, focus ring 1.38:1. |
| **Motion & interaction feel** | 🟢 Strong | Cubic-bezier expand/collapse, smooth drawer exit, persisted collapse state, hover/focus tooltips. |
| **Accessibility (WCAG 2.2 AA)** | 🔴 **Fails** | Active nav contrast **2.77:1**, focus rings **1.38:1**, drawer has **no focus trap**, search has **no accessible name / combobox semantics**. |
| **Responsive behavior** | 🟠 Needs work | Under 375px the header search collapses to ~110px; desktop header has no page context and the search hugs the far-left edge. |
| **Code health** | 🟠 Needs work | ~350 lines of duplicated mobile/desktop nav markup, already drifting; `Sidebar` has no entry in `design.md`'s blueprint set. |
| **Design-system compliance** | 🟡 Partial | Active-state treatment contradicts `design.md`'s own "Primary Active Tint" rule; hit targets vary 36px / 44px (sidebar toggle 36px, navbar bell 36px, profile ≈44px). |

**Bottom line:** the shell *looks* production-grade and branding is now standardized (`Zyra` / `A product by CloudAgentra`), but it is not accessible enough to ship as AA-compliant. Four of five P0 items are small, isolated changes (class tokens, ARIA attributes, one reused focus-trap hook) with low regression risk.

---

## 2. Audit Scope & Method

### 2.1 Files Reviewed

| File | Role |
|---|---|
| `Frontend/src/shared/components/layout/Sidebar.jsx` (559 lines) | Desktop rail, mobile drawer, nav items, collapse toggle, tooltips |
| `Frontend/src/shared/components/layout/Navbar.jsx` (295 lines) | Header shell, mobile hamburger + logo, global search + results popover |
| `Frontend/src/shared/components/layout/ProfileDropdown.jsx` (389 lines) | Header profile trigger, presence submenu |
| `Frontend/src/features/notifications/components/NotificationDropdown.jsx` | Header bell trigger + panel |
| `Frontend/src/shared/components/layout/MainLayout.jsx` | Shell composition, z-index stacking, scroll containers |
| `Frontend/src/shared/components/ui/Modal.jsx` | Reference implementation of focus trap / restore |
| `Frontend/src/styles/globals.css` | `@theme` tokens, `t-surface-*`, scrollbar utilities |
| `Frontend/design.md` | Master Design System (tokens, spacing, Blueprints 7–9) |
| `Frontend/src/shared/constants/branding.js`, `routes.js` | Brand strings, nav targets |

### 2.2 Method

1. **Static structure review** of every state, class, and ARIA attribute on the shell.
2. **WCAG 2.2 contrast calculation** using the WCAG relative-luminance formula (appendix §11) for every text/icon/focus state.
3. **Design-system diff** against `design.md` Sections 1, 3, 4 and Blueprints 7–9.
4. **Responsive arithmetic** at 320 / 360 / 375 / 768 / 1024 / 1440px using declared widths and flex constraints.
5. **Cross-reference** with `08-MISSING-FEATURES-AND-GAPS.md` for navigation completeness.

### 2.3 Out of Scope / Not Verified

- No browser/dev-server session: truncation and crowding findings are **calculated** and must be confirmed visually.
- No automated axe/Lighthouse run (no a11y tooling in `package.json`).
- Color-blind simulation and RTL layouts are out of scope.
- Content of the notification feed and search backend result quality are out of scope.

---

## 3. Component Map

```
MainLayout (h-screen, overflow-hidden)
├── Sidebar
│   ├── Mobile overlay + drawer   (< lg)      — role="dialog", backdrop, slide animation
│   │   ├── Drawer header (logo button w/ hover scale + title + subtitle as plain text)
│   │   ├── Nav list (6 items, 1 disabled)
│   │   └── Settings footer
│   └── Desktop rail              (>= lg)     — sticky, collapsible (w-60 ↔ w-17)
│       ├── Brand header: logo button (hover:scale-105) + title + subtitle as plain text
│       ├── Collapse toggle: w-9 h-9 rounded-full, theme tokens (--color-primary), PanelLeft / PanelLeftClose icons
│       ├── Nav list (6 items, 1 disabled) + hover/focus tooltips
│       └── Settings footer
└── Content column
    ├── Navbar (h-20, sticky, z-30)
    │   ├── Left: hamburger + logo + wordmark (lg:hidden)
    │   ├── Center-left: global search + results popover (z-50)
    │   └── Right: NotificationDropdown + ProfileDropdown
    └── <main> (overflow-y-auto, p-4 sm:p-6)
```

**Breakpoint policy:** `< 1024px` = drawer navigation; `>= 1024px` = permanent rail. Sidebar starts collapsed only from persisted state (`agentrazira_sidebar_collapsed`).

---

## 4. Verified Strengths

These behaviors are implemented correctly and should be preserved through any refactor.

| # | Strength | Evidence |
|---|---|---|
| 1 | Collapse state persists across sessions | `Sidebar.jsx:31-33, 83-90` via `storage` util |
| 2 | Brand standardized to `Zyra` with `A product by CloudAgentra` subtitle | `branding.js:10-11, 19` (`PRODUCT_NAME: "Zyra"`, `PRODUCT_SHORT_ATTRIBUTION`) |
| 3 | Header logo is the only clickable brand element; title/subtitle are plain text | `Sidebar.jsx:310-343` (desktop), `Sidebar.jsx:160-193` (mobile) |
| 4 | Collapse toggle uses theme tokens, not hardcoded hexes | `Sidebar.jsx:349-356` (`bg-[var(--color-primary)]/10`, `text-[var(--color-primary)]`, `border border-slate-200/80`) |
| 5 | Toggle icons use `PanelLeft` (collapsed) / `PanelLeftClose` (open) at `18px`, `strokeWidth={2}` | `Sidebar.jsx:365-369` |
| 6 | Dynamic `title`/`aria-label` ("Collapse sidebar" / "Expand sidebar") + `aria-expanded` | `Sidebar.jsx:361-363` |
| 7 | Motion uses a deliberate spring-like easing token | `slideEasing = "ease-[cubic-bezier(0.22,1,0.36,1)]"` (`Sidebar.jsx:118`) applied to width, labels, and drawer |
| 8 | Mobile drawer has enter **and** exit animation | `Sidebar.jsx:38-57, 135-155` (`shouldRenderMobile` + double `requestAnimationFrame`) |
| 9 | Drawer dismissal affordances are complete | Backdrop click, `Escape` key, explicit close button, auto-close on nav click (`Sidebar.jsx:59-81, 144, 184, 225, 257`) |
| 10 | Body scroll lock while drawer is open, with restore | `Sidebar.jsx:69-81` |
| 11 | Search is debounced (250ms) and cancels stale requests | `Navbar.jsx:52-81` (`AbortController` + `isAbortError`) |
| 12 | Search popover dismisses on outside `pointerdown` and `Escape` | `Navbar.jsx:84-108` |
| 13 | Collapse toggle exposes `aria-label`, `aria-expanded`, `title` | `Sidebar.jsx:361-363` |
| 14 | `NavLink` provides automatic `aria-current="page"` on active routes | via React Router 7 |
| 15 | Header triggers use borderless resting states matching Blueprint 7–9 | `Navbar.jsx:119-127`, `ProfileDropdown.jsx:171` |
| 16 | z-index layering is deliberate: header `z-30` < drawer/menus `z-50` | `Navbar.jsx:116`, `Sidebar.jsx:137`, `ProfileDropdown.jsx:210` |

---

## 5. Findings

Severity: **P0** = accessibility/compliance failure, **P1** = user-facing UX or visual defect, **P2** = maintainability/design-system debt.

### 5.1 P0 — Accessibility Failures

#### [A11Y-01] Active sidebar item fails WCAG contrast (2.77:1)

- **Location:** `Sidebar.jsx:120-128` (`getNavItemClasses`), active branch `t-surface-primary text-white font-semibold`; mobile equivalent `Sidebar.jsx:229, 261`.
- **Evidence:** `--color-primary: #3f96fd`. White `#ffffff` on `#3f96fd` = **2.77:1** (appendix §11.1). Active label is 14px semibold — neither "large text" (needs 3:1) nor normal text (needs 4.5:1) passes. Active icons are also 2.77:1 vs the 3:1 non-text requirement.
- **Design-system conflict:** `design.md:81` states the canonical active treatment is the **Primary Active Tint** `rgba(63,150,253,0.12)` = `bg-primary/12`, used for "Active sidebar items". The implementation uses a solid primary fill instead, so it deviates from the design system *and* fails contrast.
- **Impact:** Low-vision users cannot reliably read the current page label — the single most important wayfinding signal in the shell.
- **Recommendation:** Adopt the documented tint pattern: `bg-primary/12 text-primary font-semibold` plus a 3px left indicator bar (`before:absolute before:left-0 before:h-5 before:w-[3px] before:rounded-full before:bg-primary`) inside `rounded-lg`. If a solid fill must stay, darken to `#1d4ed8` (≈ 6.4:1) and update `design.md` accordingly.
- **Related:** the role badge in `ProfileDropdown.jsx:17-21, 192-198` uses `bg-primary/12 text-primary` at 11px semibold = **2.45:1** — also fails. Same token fix needed (`text-primary-hover` is still only ~3.4:1; use `text-sky-700`/`text-primary` at `bg-primary/10` with a darker text token).

#### [A11Y-02] Focus rings are effectively invisible (1.38:1)

- **Location:** `Sidebar.jsx:114-115` (`sharedButtonBase`) — propagated to every rail button; also `Navbar.jsx:122, 149, 155`, `ProfileDropdown.jsx:171, 242, 273, 316, 331, 347, 377`, `NotificationDropdown.jsx:358`.
- **Evidence:** `focus-visible:ring-3 focus-visible:ring-primary/30` on white renders as `#bedffe` ≈ **1.38:1** against `#ffffff` (appendix §11.2). WCAG 2.2 SC 1.4.11 requires ≥ 3:1 for focus indicators.
- **Impact:** Keyboard-only users cannot see where focus is — affects every control in the shell, including the drawer close button, nav links, search field, bell, and profile trigger.
- **Recommendation:** Introduce one shared focus utility, e.g.
  `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-white`
  and replace all `ring-primary/30` occurrences. Keep the same class string in every shell control so focus never looks different between header and rail.

#### [A11Y-03] Mobile drawer declares `aria-modal` but has no focus management

- **Location:** `Sidebar.jsx:135-141` (dialog wrapper), `:152` (drawer `<aside>`), `:66-81` (Escape + scroll lock only).
- **Evidence:** No focus trap, no initial focus placement, no focus restore. Because `Sidebar` renders **before** `Navbar` in `MainLayout.jsx:32-36`, DOM tab order from the hamburger proceeds into page content behind the overlay, not into the drawer. This is the exact failure mode `Modal.jsx:40-131` already solves (focusable query, Tab/Shift+Tab wrap, `previouslyFocusedElementRef` restore).
- **Impact:** Keyboard and screen-reader users open the drawer and then interact with invisible, inert page content. Also fails the dialog contract promised by `aria-modal="true"`.
- **Recommendation:** Extract `Modal.jsx`'s trap logic into `shared/hooks/useFocusTrap.js` (accepts ref, `isActive`, returnFocusRef) and reuse it in the drawer. On open: focus the first nav link (or the close button); on close: restore focus to the hamburger. Add `aria-labelledby` pointing at a drawer heading.

#### [A11Y-04] Global search is unlabeled and has no keyboard/result semantics

- **Location:** `Navbar.jsx:141-166` (input + icon button), `:168-282` (results popover), `:110-113` (`hasAnyResult`).
- **Evidence:**
  - Input has only a `placeholder` — no `<label>`, `aria-label`, or `aria-labelledby`.
  - No `role="search"` landmark on the container.
  - Results panel has no `role="listbox"`/`dialog`, no `aria-live` announcement for "Searching…", "No results", or result count.
  - No `ArrowUp`/`ArrowDown`/`Enter` handling; `Enter` in the input does nothing.
  - The magnifier is a positioned `<button>` *inside* the input's right padding, so the field's click target is partially consumed by a second control.
- **Impact:** Screen-reader users get a nameless text field and no notification that results appeared; keyboard users cannot select a result without reaching for the mouse.
- **Recommendation:** Wrap in `<div role="search" aria-label="Workspace search">`; give the input `aria-label="Search projects, tasks, and people"`; implement the combobox pattern (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant` with `role="listbox"`/`option`) or, at minimum, add an `aria-live="polite"` status region and Enter-to-open-first-result.

#### [A11Y-05] Hamburger and drawer are not programmatically linked

- **Location:** `Navbar.jsx:119-127` (toggle), `Sidebar.jsx:135-141` (dialog), `:152` (aside).
- **Evidence:** No `aria-expanded`, no `aria-controls` on the toggle; drawer aside has no `id`; dialog wrapper label is static `aria-label="Workspace navigation"` while the aside itself is unnamed.
- **Recommendation:** `aria-expanded={isOpen}`, `aria-controls="workspace-mobile-nav"`, `<aside id="workspace-mobile-nav" aria-labelledby="workspace-mobile-nav-title">`, and a visually-hidden `<h2>` as the label.

---

### 5.2 P1 — UX & Visual Defects

#### [UX-01] Header search collapses to unusable width below 375px

- **Location:** `Navbar.jsx:116-166`.
- **Evidence (calculated):** left cluster 36 (hamburger) + 8 (gap) + 44 (logo) = 88; container margins 16; right cluster ≈ 10 (gap) + 36 (bell) + ~92 (profile trigger) = 138. At 360px: `360 − 88 − 16 − 138 = 118px` for the input; at 320px: **78px**. Placeholder `"Search your projects, tasks, or team..."` (40 chars at 12px) needs ≈ 220px, so it is entirely clipped.
- **Impact:** On the most common Android widths the primary search affordance is a sliver the user cannot read or aim at.
- **Recommendation:** Below `sm`, replace the inline pill with a 36px icon button that opens a full-width search row/overlay under the header (input gets full focus + autofocus). Also reduce header height on mobile (`h-16 sm:h-20`) to reclaim vertical space.

#### [UX-02] Desktop header has no page context, and search is left-pinned

- **Location:** `Navbar.jsx:116` (`justify-between`), `:118` (`lg:hidden` on the left cluster), `:141` (`flex-1 max-w-md mx-2 sm:mx-4`).
- **Evidence:** On `>= lg`, the first flex child is `display:none`, so `justify-between` leaves the search group at the far left and the action cluster at the far right, with a large empty middle at 1280–1920px. There is no breadcrumb, section title, or route indicator anywhere in the header, and the `<main>` content does not start with one in every page.
- **Impact:** Users lose orientation on deep routes (`/projects/:id`, `/tasks/:id`) and the 80px bar feels visually unfinished on desktop.
- **Recommendation:** Use a 3-column grid (`brand/breadcrumb | centered search | actions`) or add a breadcrumb slot populated from the route. Move search to `mx-auto` with `max-w-lg`.

#### [UX-03] Brand tagline is truncated at expanded width (240px) — RESOLVED

- **Status:** Fixed. `BRAND.PRODUCT_TAGLINE` ("Project & Team Workspace") replaced with `BRAND.PRODUCT_SHORT_ATTRIBUTION` ("A product by CloudAgentra") which is shorter and fits within the rail width. Subtitle uses `whitespace-nowrap` + `truncate` to prevent wrapping/overflow.
- **Location:** `branding.js:19`; `Sidebar.jsx:328-343` (desktop), `Sidebar.jsx:178-192` (mobile).
- **Recommendation:** Verify visually at 1024px (worst case for `w-60`) that the subtitle does not clip.

#### [UX-04] Interactive hit targets vary 28 / 32 / 36 / 44px — PARTIALLY RESOLVED

- **Location:** `Sidebar.jsx:349-370` (toggle now `w-9 h-9` = 36px in both states), `:365-369` (icons at `18px`), `Navbar.jsx:122` and `NotificationDropdown.jsx:358` (36px), `ProfileDropdown.jsx:171` (≈44px tall).
- **Evidence:** Sidebar collapse/expand toggle is now `w-9 h-9 rounded-full` (36px) in both open and collapsed states — no size jump during animation. Navbar bell and other triggers remain at 36px; profile trigger at ≈44px.
- **Impact:** Sidebar toggle normalized. Remaining inconsistency is between sidebar/navbar triggers (36px) and profile trigger (≈44px).
- **Recommendation:** Normalize all shell controls to `w-9 h-9` (36px desktop) and `w-10 h-10` (40px on touch/`max-lg`).

#### [UX-05] Collapsed rail icons fail non-text contrast (2.56:1)

- **Location:** `Sidebar.jsx:453-472` (nav items, `text-slate-400`), `:514-533` (settings item, `text-slate-400`).
- **Evidence:** `#94a3b8` on `#ffffff` = **2.56:1** (appendix §11.3). In collapsed mode the icon is the *only* affordance (label width is 0), so it is a meaningful graphical object requiring 3:1.
- **Recommendation:** Use `text-slate-500` (4.34:1) or `text-slate-600` (7.0:1) for resting icons; keep `slate-400` for expanded mode only if desired, but prefer consistency.

#### [UX-06] Disabled-item tooltip inherits 55% opacity

- **Location:** `Sidebar.jsx:376-396` (`opacity-55` on disabled row wrapper) and `:423-431` (tooltip rendered inside that wrapper).
- **Impact:** The "Messages (Soon)" tooltip — the only explanation for why the item is disabled — renders washed out at the same 55% opacity as the disabled row, hurting legibility exactly where help is needed.
- **Recommendation:** Move the tooltip out of the dimmed wrapper, or apply `opacity-55` only to the icon/label/badge children instead of the row.

#### [UX-07] Stale search results during re-query

- **Location:** `Navbar.jsx:38-82` (effect), `:110-113` (`hasAnyResult`), `:170-179` (loading/empty branches).
- **Evidence:** Results are only cleared when the query is empty. On query change, `isSearching` becomes true but the *previous* query's results remain rendered and clickable (the "Searching…" state only appears when there is no existing result set). The 250ms debounce plus request latency creates a window where a user can click a row belonging to an older query.
- **Recommendation:** Clear `searchResults` when the trimmed query changes (or key results to the query), and show the inline spinner alongside a dimmed list. Add a request-id guard so out-of-order responses cannot overwrite newer results.

#### [UX-08] Top Navbar mobile logo is a clickable image element (not keyboard accessible) — NOT Sidebar drawer

- **Location:** `Navbar.jsx:129-134`.
- **Evidence:** `onClick` + `cursor-pointer` on the logo image element; no `role`, no `tabIndex`, no `aria-label`. Screen readers announce only the alt text of an image, and the dashboard shortcut is unreachable by keyboard/touch-assistive tech.
- **Note:** The **Sidebar drawer** logo (mobile < 1024px) is already wrapped in a `<button>` with proper ARIA (`Sidebar.jsx:161-176`). This finding applies only to the **top Navbar** mobile hamburger row logo.
- **Recommendation:** Wrap in `<button type="button" aria-label={`Go to ${BRAND.PRODUCT_NAME} dashboard`}>` or a `<Link to={ROUTES.DASHBOARD}>`.

#### [UX-09] Menu roles declared without menu keyboard behavior

- **Location:** `ProfileDropdown.jsx:206-211` (`role="menu"`), `:258-263` (nested `role="menu"`), `NotificationDropdown.jsx:370-372` (`role="menu"` with `SegmentedTabs` inside).
- **Evidence:** No roving `tabIndex`, no `ArrowUp`/`ArrowDown`/`Home`/`End`, no focus move into the menu on open. A `menu` containing a tablist (`SegmentedTabs`) is invalid ARIA — `role="menu"` expects `menuitem`/`menuitemradio` children only.
- **Impact:** Screen-reader users are told "menu" and then find controls that do not behave like one.
- **Recommendation:** Either implement the menu pattern (focus first item, arrow traversal, `Escape` returns focus to trigger) or, for panels with tabs/filters, use `role="dialog"` + `aria-label` and normal tab order. Pick one per component and document it in `design.md`.

#### [UX-10] Navigation completeness gaps in the sidebar

- **Evidence:**
  - **Team (`/team`)** is routed (`AppRouter.jsx:226`) and is reachable from Navbar search clicks (`Navbar.jsx:262`), but has **no sidebar entry** — discovered only via search.
  - **Messages (`/messages`)** is routed (`AppRouter.jsx:238`) with a full REST UI, yet the sidebar item is `disabled: true, badge: "Soon"` (`Sidebar.jsx:97-103`). Cross-referenced in `08-MISSING-FEATURES-AND-GAPS.md` §2.1.
- **Impact:** Two first-class destinations are unreachable (or presented as unavailable) from the primary navigation, which contradicts the routing reality.
- **Recommendation:** Add `Team` to `primaryNavItems` (icon: `Users`). Either enable Messages or keep it disabled **and** block direct URL access, so UI and routing agree.

#### [UX-11] Header and content gutters do not align

- **Location:** `MainLayout.jsx:37` (`p-4 sm:p-6` → 16/24px) vs `Navbar.jsx:116` (`px-4 md:px-5` → 16/20px).
- **Impact:** At `>= 768px` the search field's left edge sits 4px right of the page content's left edge; at `>= 640px` the mismatch is 8px. Subtle but visible on aligned card grids.
- **Recommendation:** Use one gutter token, e.g. `px-4 sm:px-6` on the header, and align the main container to the same value.

#### [UX-12] Tiny type below comfortable minimums

- **Location:** `Sidebar.jsx:176` (11px tagline), `:214` (10px badge), `ProfileDropdown.jsx:193` (11px role), `:288` (11px subtext), `Navbar.jsx:183, 205, 215, 252` (10px section headers).
- **Evidence:** The "Soon" badge is `text-slate-500` on `bg-surface-subtle` = **4.34:1** — just below the 4.5:1 minimum for small text (appendix §11.4). 10px uppercase labels are hard to read on mobile and below most platform accessibility minimums.
- **Recommendation:** Raise the floor to 11px (badges/meta) and 12px (helper text); bump badge text to `text-slate-600` (7.0:1 on the same surface).

---

### 5.3 P2 — Architecture & Design-System Debt

#### [ARCH-01] ~350 lines of duplicated nav markup, already drifting

- **Location:** Mobile drawer `Sidebar.jsx:193-283` vs desktop rail `:358-537`; tooltip markup repeated at `:403-416`, `:461-472`, `:524-535`.
- **Evidence of drift:** mobile disabled row uses `border border-slate-100` (`:201`) while desktop uses `border-transparent` (`:376`); mobile active rows omit the collapsed/expanded class branching; icon colour logic is duplicated four times.
- **Impact:** Every nav change must be made twice; the two surfaces already render differently.
- **Recommendation:** One `NAV_ITEMS` config + `<SidebarNavItem item collapsed tooltip onNavigate>` + `<SidebarBrand>` + `<SidebarTooltip>` primitives. Expect roughly 40% reduction in file size and a single source of truth for active/hover/disabled styling.

#### [ARCH-02] `Sidebar` has no blueprint in `design.md`

- **Evidence:** `design.md` defines 11 blueprints (Blueprint 7 Navbar, 8 NotificationsDropdown, 9 ProfileDropdown, 10 ThinScrollbar) but the **Sidebar is only referenced for widths** (`design.md:323`, `w-60`/`w-17`). It is the most complex layout component in the app and the one whose rules are most likely to drift.
- **Recommendation:** Add **Blueprint 12: `Sidebar`** covering: rail widths, header anatomy, active/hover/disabled states, collapsed tooltip spec, drawer motion timings (280/240/300ms), z-index, and the focus trap contract. Doing this *before* the ARCH-01 refactor keeps the doc and code in sync.

#### [ARCH-03] Inconsistent storage-key namespacing

- **Evidence:** `agentrazira_sidebar_collapsed` (`Sidebar.jsx:32, 87`), `agentrateam_user_presence` (`presence.js:3`), `agentrazira` prefix (`sessionEvents.js:10`), app package name `zyra-frontend` (`package.json`).
- **Recommendation:** Standardize on one prefix (e.g. `zyra_`) with a one-time migration read of the legacy keys.

#### [ARCH-04] `prefers-reduced-motion` is ignored

- **Evidence:** `transition-[width] duration-300`, `transition-transform duration-300`, `transition-all` in `Sidebar.jsx:153, 294, 321, 449, 511` with no `motion-reduce:` variants.
- **Recommendation:** Add `motion-reduce:transition-none motion-reduce:duration-0` to the rail, drawer, and label animations (WCAG 2.3.3 best practice; also reduces jank on low-end devices).

#### [ARCH-05] No "skip to main content" link

- **Location:** `MainLayout.jsx:29-40`.
- **Impact:** Every route begins with five to six nav items plus header controls in tab order before content.
- **Recommendation:** Add a visually-hidden-until-focused anchor to `#main-content` and `id="main-content"` on `<main>`.

#### [ARCH-06] Token drift in the shell

- **Evidence:** `Navbar.jsx:116` uses `bg-white` / `border-slate-100` instead of `bg-surface-card` / `border-border-subtle`; the sidebar's semi-transparent fixed values (`bg-slate-100/80`, `bg-slate-900/40`) are not tokens.
- **Impact:** Theme changes require hunting literals; the dark-mode variants that exist for `t-surface-neutral` in `globals.css:112-135` cannot reach the shell because it is hard-coded light.
- **Recommendation:** Replace literals with semantic tokens (`surface-card`, `border-subtle`, `overlay`, `primary/12`) and add dark variants only if dark mode is a committed feature — otherwise remove the unused `dark` scaffolding to avoid implying support.

#### [ARCH-07] Wayfinding opportunity: no counts/badges

- **Evidence:** Sidebar items carry no counts; the header bell is the only place unread state appears, and it is not mirrored in the rail.
- **Recommendation:** Add optional `badge: { count }` support to `NAV_ITEMS` for Messages/Tasks, with a `max 9+` cap and `aria-label` that includes the count.

#### [ARCH-08] Minor robustness nits

- `ProfileDropdown.jsx:372-376` — `await onLogout?.()` is not wrapped in `try/catch`; a rejected logout leaves the menu closed with the user still authenticated and no feedback.
- `Sidebar.jsx:59-64` — `handleCloseDrawer` schedules `onClose` after 240ms without cleanup; harmless today but should be cleared on unmount for consistency with the `isOpen` effect (`:52-55`).
- `Sidebar.jsx:92-111` — `primaryNavItems` is rebuilt every render; trivial now, but it is the natural place for `useMemo` once badges/data are added.
- `Sidebar.jsx:403-416` — disabled item carries `aria-disabled` on a plain `<div>` with no role; use `role="link" aria-disabled="true"` (or a disabled `<button>`) so assistive tech parses it.

---

## 6. Responsive Behavior Matrix

| Width | Navigation | Header composition | Observed / Predicted issue |
|---|---|---|---|
| 320px | Drawer + hamburger | hamburger 36 + logo 36 + search ~78px + bell + profile | Search unusable ([UX-01]); logo 36px (not 44px) inconsistent with desktop |
| 375px | Drawer + hamburger | search ~118px | Placeholder fully clipped ([UX-01]) |
| 640px | Drawer + hamburger | wordmark appears; profile shows name/role | Search ~300px; acceptable |
| 768px (`md`) | Drawer + hamburger | header `px-5` vs main `p-6` | 4px gutter mismatch ([UX-11]) |
| 1024px (`lg`) | Permanent rail, expanded by default (persisted) | left cluster hidden; search far-left, actions far-right | Large dead zone, no page context ([UX-02]); subtitle fits after UX-03 fix |
| 1440px | Rail expanded or collapsed | same | Dead zone grows; content stretches full-width (no max container) |
| Any | — | — | Hit-target size inconsistency ([UX-04]) |

---

## 7. Design-System Compliance Snapshot

| Rule in `design.md` | Reference | Implementation | Status |
|---|---|---|---|
| Primary Active Tint `bg-primary/12` for active sidebar items | §1.2, line 81 | Solid `t-surface-primary` fill | ❌ Deviates |
| Navbar shell `h-20 bg-white px-4 md:px-5 ... z-30` | Blueprint 7 | Matches | ✅ |
| Brand identity: `Zyra` + `A product by CloudAgentra` subtitle | `branding.js:10-11, 19` | `PRODUCT_NAME: "Zyra"`, `PRODUCT_SHORT_ATTRIBUTION: "A product by CloudAgentra"`; title/subtitle are plain text, only logo is a button | ✅ Applied |
| Logo size consistency (44px) | `branding.js` / `Sidebar.jsx` | Desktop rail uses `w-11 h-11` (44px); mobile drawer **still `w-9 h-9` (36px)** — needs update to `w-11 h-11` | ❌ Not applied |
| Collapse toggle theme colors | `--color-primary`, `--color-border-default` | `bg-[var(--color-primary)]/10`, `text-[var(--color-primary)]`, `border border-slate-200/80`, `hover:bg-[var(--color-primary)]/15` | ✅ Applied |
| Collapse toggle icons | lucide-react | `PanelLeftClose` (open) / `PanelLeft` (collapsed), `size={18}`, `strokeWidth={2}`, `w-[18px] h-[18px]` | ✅ Applied |
| Toggle `title`/`aria-label` dynamic | WCAG 2.2 | `"Collapse sidebar"` / `"Expand sidebar"` + `aria-expanded={!isCollapsed}` | ✅ Applied |
| Search pill `rounded-full bg-surface-input ...` | Blueprint 7 | Matches | ✅ |
| Search popover `rounded-2xl ... p-1.5` | Blueprint 7 | Matches | ✅ |
| Focus ring `ring-primary/30` | §4.2, line 369 | Matches doc — **but doc token itself fails 3:1** | ⚠️ Doc needs update |
| Sidebar widths `w-60` / `w-17` | §3.1, line 323 | Matches | ✅ |
| Internal dividers `border-slate-100` | §4.2 | Matches in shell; rest of app uses `border-border-subtle` | ⚠️ Token drift |
| `rounded-lg` for compact icon buttons (8px) | §4.3 | Matches | ✅ |
| Blueprint coverage for shell components | §5 | Navbar/Dropdowns covered; **Sidebar absent** | ❌ Gap |
| `44px` minimum touch target (implied by guidance) | §3.3 | Sidebar toggle now `w-9 h-9` (36px); navbar bell 36px; profile ≈44px; mobile drawer logo `w-9 h-9` (36px) — needs 44px | ❌ Still mixed |

---

## 8. Remediation Roadmap

| Phase | Items | Target files | Effort | Risk |
|---|---|---|---|---|
| **P0 — Accessibility** | A11Y-01 (active state), A11Y-02 (focus token), A11Y-03 (drawer focus trap), A11Y-04 (search semantics), A11Y-05 (hamburger ARIA) | `Sidebar.jsx`, `Navbar.jsx`, `ProfileDropdown.jsx`, new `useFocusTrap.js`, `globals.css` | ~0.5 day | Low — isolated class/ARIA changes plus one extracted hook |
| **P1 — Responsive & UX** | UX-01, UX-02, UX-05, UX-06, UX-07, UX-08, UX-10, UX-11 | `Navbar.jsx`, `Sidebar.jsx`, `MainLayout.jsx`, `ProfileDropdown.jsx` | ~1 day | Medium — layout changes need visual QA at 320/375/768/1024/1440 |
| **P1b — Brand Consistency** | Logo size 44px everywhere (mobile drawer + desktop rail), sidebar toggle 44px | `Sidebar.jsx` | ~0.5 day | Low — class name changes only |
| **P2 — Structure & DS** | ARCH-01 (primitives + `NAV_ITEMS`), ARCH-02 (`design.md` Blueprint 12), ARCH-06 (tokens) | `Sidebar.jsx`, `design.md`, `globals.css` | ~1–1.5 day | Medium — behavior-preserving refactor needs the existing tests |
| **P3 — Polish** | UX-09 (menu keyboard), UX-12 (type floor), ARCH-03, ARCH-04, ARCH-05, ARCH-07, ARCH-08 | All shell files | ~1 day | Low |

**Resolved since last audit:** UX-03 (brand tagline truncation — replaced with shorter subtitle "A product by CloudAgentra" using `whitespace-nowrap` + `truncate`), UX-04 (sidebar toggle now `w-9 h-9` 36px in both states, no size jump on collapse).

**Sequencing note:** ship P0 before P1/P2 so the contrast and focus fixes are not entangled with structural refactors. Do ARCH-02 (documentation) **before** ARCH-01 (refactor) so the blueprint describes the intended end state.

---

## 9. Verification Checklist

**Automated (existing harness):** `Frontend/tests/phase3_dashboard_header_ui.test.jsx` already renders `Navbar`, `ProfileDropdown`, and `NotificationDropdown`. Extend it with string assertions for:

- [ ] Active nav class includes `bg-primary/12` and `text-primary` (after A11Y-01)
- [ ] No `ring-primary/30` remains in shell files (after A11Y-02)
- [ ] Hamburger renders `aria-expanded` and `aria-controls` (A11Y-05)
- [ ] Search input renders `aria-label` and container renders `role="search"` (A11Y-04)
- [ ] Sidebar header renders `Zyra` title + `A product by CloudAgentra` subtitle (branding applied)
- [ ] Sidebar toggle renders `PanelLeft` (collapsed) / `PanelLeftClose` (open) at `18px`, `strokeWidth={2}`
- [ ] Sidebar toggle uses `bg-[var(--color-primary)]/10` / `text-[var(--color-primary)]` theme tokens (no hardcoded hex)
- [ ] Sidebar toggle `title`/`aria-label` switches between "Collapse sidebar" and "Expand sidebar"
- [ ] Logo size identical (w-11 h-11 = 44px) on mobile drawer and desktop rail

**Manual (browser):**

- [ ] Keyboard-only walk: hamburger → drawer (focus enters drawer, Tab cycles, Escape restores focus to hamburger)
- [ ] Focus visibility on every control in both themes of background (white card, slate-100 hover)
- [ ] `prefers-reduced-motion: reduce` → no rail/drawer animation
- [ ] 200% zoom and 320px width: no horizontal scroll, search reachable
- [ ] Screen reader (NVDA/VoiceOver): search announces label, result count, and empty state; active nav announces current page
- [ ] Contrast spot-check with DevTools: active nav, focus ring, collapsed icons, "Soon" badge, role badge
- [ ] Brand lockup: `Zyra` title + `A product by CloudAgentra` subtitle visible in both desktop rail and mobile drawer; subtitle on one line (no wrapping); only the logo button has hover scale
- [ ] Collapse toggle: icon switches `PanelLeftClose` ↔ `PanelLeft`; tooltip text switches "Collapse sidebar" ↔ "Expand sidebar"

---

## 10. Appendix — Contrast Calculations

WCAG relative luminance: for each sRGB channel `c = C/255`, `c_lin = ((c + 0.055) / 1.055)^2.4` when `c > 0.04045`; `L = 0.2126·R_lin + 0.7152·G_lin + 0.0722·B_lin`. Contrast ratio = `(L_light + 0.05) / (L_dark + 0.05)`.

### 10.1 White on `--color-primary` `#3f96fd`

| Channel | sRGB | Linear |
|---|---|---|
| R = 63 | 0.2471 | 0.0497 |
| G = 150 | 0.5882 | 0.3468 |
| B = 253 | 0.9922 | 0.9823 |

`L = 0.2126(0.0497) + 0.7152(0.3468) + 0.0722(0.9823) = 0.3295`
`Ratio = 1.05 / (0.3295 + 0.05) = ` **2.77:1** — fails 4.5:1 (normal) and 3:1 (large/UI).

### 10.2 Focus ring `#3f96fd` at 30% over white → `#bedffe`

`L ≈ 0.7124` → `Ratio = 1.05 / 0.7624 = ` **1.38:1** — fails 3:1 (SC 1.4.11).

### 10.3 `text-slate-400` `#94a3b8` on white

`L = 0.3595` → `Ratio = 1.05 / 0.4095 = ` **2.56:1** — fails 3:1 for meaningful icons.

### 10.4 `text-slate-500` `#64748b` on `--color-surface-subtle` `#f1f5f9`

`L_text = 0.1707`, `L_bg = 0.9087` → `Ratio = 0.9587 / 0.2207 = ` **4.34:1** — just below 4.5:1 for 10px bold text.

### 10.5 `text-primary` on `bg-primary/12` over white

Composite background `#e8f2ff`, `L_bg = 0.8789`, `L_text = 0.3295` → `Ratio = 0.9289 / 0.3795 = ` **2.45:1** — fails for the 11px role badge.

---

## 11. Related Documents

- `07-SECURITY-AUDIT.md` — role/authorization behavior behind the admin console entry surfaced in `ProfileDropdown`
- `08-MISSING-FEATURES-AND-GAPS.md` §2.1, §2.4 — Messages disabled-but-routed and Team omitted from navigation
- `Frontend/design.md` — Sections 1–5 (tokens, spacing, radius, Blueprints 7–9)
