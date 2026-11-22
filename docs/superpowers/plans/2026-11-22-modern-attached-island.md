# Modern Attached-Notch Dynamic Island Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform `noir-island` from a rigid F1-centric attached notch into an ultra-modern, glassmorphic Attached-Notch Dynamic Island with spring physics, modular Bento cards, MediaMate-style HUD, and functional drag-and-drop staging.

**Architecture:** Maintain GNOME Shell 46 Clutter actor attached flush to the top panel. Modernize visual identity via liquid glass tokens and inset specular refraction in `stylesheet.css`. Upgrade motion transitions in `island.js` to spring-damped curves (`EASE_OUT_BACK`), eliminate the 10-button footer dock in favor of contextual Bento layouts, integrate Gvc volume/brightness HUD morphing, and wire `Clutter.DropAction` for temporary file staging.

**Tech Stack:** GNOME Shell 46 (ESM GJS 1.80), Clutter, St, Gvc 1.0, GLib, Gio, CSS.

**Spec:** Redesign specification based on 2024–2026 desktop dynamic island research (Boring Notch, MediaMate, DynamicLake, and Apple Attached-Notch standards).

## Global Constraints

- Platform: Ubuntu 24.04 LTS, GNOME Shell 46 (Wayland).
- Zero external build tools (Pure GJS and St CSS).
- Flush Bezel Constraint: Top edge must stay attached to the top panel (`border-radius: 0 0 24px 24px`).
- No hardcoded paths: All file/profile paths must use `GLib.get_home_dir()`.
- Pass all 6 checks in `make check` (JS syntax, schema, metadata, no hardcoded paths, shellcheck, CSS class alignment).

## Review Focus

1. **Top Panel Flush Alignment:** Expanding or resizing the island must never create a 1px gap or visual flicker against the top panel.
2. **Input Region Responsiveness:** Expanding from pill to card must update `Main.layoutManager` chrome input regions smoothly without trapping mouse events.
3. **OSD Interception Stability:** Intercepting volume/brightness must not conflict with GNOME Shell's native OSD or crash if Gvc mixer drops.
4. **Drag-and-Drop Event Cleanup:** Dragging files away without dropping must cleanly collapse the staging shelf without leaving phantom Clutter actors.
5. **DND & Fullscreen Guards:** When fullscreen or Do-Not-Disturb is active, all dropdown animations, HUD morphs, and ambient glows must remain inhibited.

---

### Task 1: Modern Liquid Glass & Attached-Notch Design Tokens in `stylesheet.css`

**Files:**
- Modify: `stylesheet.css`

**Interfaces:**
- Produces: CSS classes for `.noir-island`, `.noir-island--glass`, `.noir-island-hud`, `.noir-island-bento`, `.noir-island-wave`, `.noir-island-drop-shelf`.

- [ ] **Step 1: Define modern glassmorphic base styles for `.noir-island`**
  - Update `.noir-island` with `background-color: rgba(13, 14, 18, 0.82);`
  - Set `border-radius: 0 0 24px 24px;`
  - Replace flat white border with inset specular highlight: `box-shadow: inset 0 -1px 0 0 rgba(255, 255, 255, 0.12), inset 1px 0 0 0 rgba(255, 255, 255, 0.08), inset -1px 0 0 0 rgba(255, 255, 255, 0.08);`
  - Add ambient bottom-glow style `.noir-island--ambient-glow` with subtle drop shadow.

- [ ] **Step 2: Add styles for Bento Grid card layout**
  - Define `.noir-island-bento-grid`, `.noir-island-bento-card`, `.noir-island-bento-primary`, and `.noir-island-bento-secondary`.
  - Provide rounded inner tiles (`border-radius: 14px; background: rgba(255, 255, 255, 0.04);`).

- [ ] **Step 3: Add styles for MediaMate HUD and Waveform Scrubber**
  - Define `.noir-island-hud-pill` (slim 28px height, rounded slider fill).
  - Define `.noir-island-wave-bar` and active scrubber states.

- [ ] **Step 4: Deprecate legacy rigid F1 dock styling**
  - Remove/deactivate `.noir-island-nav-dock` and `.noir-island-nav-btn` clutter in CSS.

- [ ] **Step 5: Verify CSS classes with make check**
  - Run: `make check`
  - Expected: CSS check passes or notes missing classes to be implemented in JS.

---

### Task 2: Refactor Motion & Spring Dropdown Easing in `island.js`

**Files:**
- Modify: `island.js`

**Interfaces:**
- Consumes: Clutter animation modes.
- Produces: Spring dropdown transition helpers (`_animateHeight`, `_animateWidth`) using `Clutter.AnimationMode.EASE_OUT_BACK` / `EASE_OUT_CUBIC`.

- [ ] **Step 1: Sanitize hardcoded home directory paths in `island.js`**
  - Replace `/home/arkan/` at lines ~1740 and ~1751 with `GLib.get_home_dir()`.
  - Run `make check` to confirm path check passes.

- [ ] **Step 2: Update dimension constants for modern proportions**
  - Adjust `PILL_W = 220`, `PILL_H = 32`, `CARD_H` dynamically per Bento content.
  - Ensure top positioning remains anchored at `y = panel.height` with 0px top margin.

- [ ] **Step 3: Update `_place` and `_levelFor` transition easing**
  - Replace linear ease ramps with `Clutter.AnimationMode.EASE_OUT_BACK` for expansion and `EASE_OUT_CUBIC` for stowing.
  - Implement organic squash-and-stretch scale adjustment during mode changes.

- [ ] **Step 4: Test motion transition in GNOME Shell**
  - Run `make dev` and trigger pill click.
  - Verify smooth dropdown without frame stutter.

---

### Task 3: Redesign Media & Telemetry Cards into Bento Grid

**Files:**
- Modify: `island.js`
- Modify: `stylesheet.css`

**Interfaces:**
- Consumes: MPRIS player data, system resource sensors.
- Produces: Modern 2-column Bento layouts for Media and Telemetry without the bottom 10-button dock.

- [ ] **Step 1: Remove the 10-button dock footer (`this._dock`)**
  - Cleanly remove `this._dock` actor from `this._card`.
  - Reallocate vertical card height from dock to primary content.

- [ ] **Step 2: Build Bento Media Card**
  - Left tile: Square album artwork (56x56) with rounded corners (14px) and play/pause overlay.
  - Right tile: Title, artist marquee, and interactive audio waveform progress seeker.
  - Bottom strip: Synced lyrics or ambient status.

- [ ] **Step 3: Build Bento Telemetry Card**
  - Reorganize CPU, RAM, and Network stats into 3 clean pill cards with SVG gauge rings instead of raw monospace terminal text.

- [ ] **Step 4: Verify build with make check**
  - Run `make check`
  - Expected: PASS all 6 checks.

---

### Task 4: MediaMate-Style HUD Replacement for Volume & Brightness

**Files:**
- Modify: `island.js`
- Modify: `stylesheet.css`

**Interfaces:**
- Consumes: `Gvc.MixerControl` volume changes, display brightness dbus.
- Produces: `_showHud(type, value, icon)` method in `Island`.

- [ ] **Step 1: Add volume listener via `Gvc.MixerControl`**
  - Listen to default sink volume and mute changes.
  - Filter out programmatic fluctuations (debounce 50ms).

- [ ] **Step 2: Implement slim HUD dropdown pill**
  - When volume or brightness key is pressed, morph island into slim HUD pill (`width: 200px, height: 28px`).
  - Render icon + smooth horizontal progress fill + percentage label.
  - Auto-hide after 1800ms back to previous state (pill, card, or stow).

- [ ] **Step 3: Verify HUD responsiveness**
  - Test volume keys up/down.
  - Confirm HUD drops smoothly from notch and stows cleanly.

---

### Task 5: Implement Functional Drag & Drop Staging Shelf

**Files:**
- Modify: `island.js`
- Modify: `stylesheet.css`

**Interfaces:**
- Consumes: Clutter drag-and-drop / Shell `DND.makeDraggable` / target signals.
- Produces: Staging drop zone actor `this._dropShelf` to stash files temporarily.

- [ ] **Step 1: Wire DND target signals on `this._island`**
  - Connect `drag-enter`, `drag-leave`, and `drag-drop`.
  - On `drag-enter`: morph notch down to reveal magnetic staging shelf.

- [ ] **Step 2: Handle dropped URIs and files**
  - Extract dropped file paths / URLs and populate staging thumbnail cards.
  - Provide quick actions: Open in Files, Copy Path, or Clear.

- [ ] **Step 3: Test dragging files to notch**
  - Verify dropping a file from Nautilus triggers the shelf and holds the file reference.

---

### Task 6: Final Verification, Smoke Testing & Packaging

**Files:**
- Test all modified files.

- [ ] **Step 1: Run comprehensive make check**
  - Run: `make check`
  - Expected: All 6 stages OK (sintaks, schema, metadata, no hardcoded paths, shellcheck, CSS class alignment).

- [ ] **Step 2: Deploy and verify runtime via make dev**
  - Run: `make dev`
  - Check journalctl logs: `journalctl --user -b /usr/bin/gnome-shell | grep noir-island | tail -n 20`
  - Confirm 0 errors, 0 warnings.

- [ ] **Step 3: Single-line Conventional Commit**
  - Commit format: `refactor(noir-island): modernize attached notch ui with liquid glass, bento layout, and hud`
