# Noir Island

> Indonesian documentation: [`README.id.md`](README.id.md)

[![CI](https://github.com/ArkanFzi/noir-island/actions/workflows/ci.yml/badge.svg)](https://github.com/ArkanFzi/noir-island/actions/workflows/ci.yml)
![Platform](https://img.shields.io/badge/GNOME%20Shell-46-blue?style=flat-square)
![Session](https://img.shields.io/badge/Wayland-Ubuntu%2024.04-orange?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)

A standalone, **motorsport-inspired Dynamic Island for GNOME Shell 46 (Ubuntu 24.04 / Wayland)**. It combines borderless dark-glass surfaces, synced MPRIS lyrics, interactive notification cards, **Kinetic 2D & Micro3D** animations, a crimson progress rail, and **10 cockpit-style modes** centered at the top of your panel — with zero dependency on external docks, themes, or extensions.

## Live Preview

### Collapsed Pill (Now-Playing)
![Noir Island collapsed pill live](docs/gambar/island-pill.png)

### Media Card (Synced Lyrics & Mode Dock)
![Noir Island media card live with synced lyrics and media pill](docs/gambar/island-media.png)

<details>
<summary>Previous Version Screenshot Archive</summary>

| Pit-Wall Telemetry & 4-Zone Heatmap | 3D Telemetry | Racing Intro Animation | Wipe Transition |
|---|---|---|---|
| ![Telemetry legacy](docs/gambar/island-telemetry.png) | ![Telemetry 3D legacy](docs/gambar/island-telemetry-3d.png) | ![Intro legacy](docs/gambar/island-intro-f1.png) | ![Transisi Wipe legacy](docs/gambar/island-transisi-wipe.png) |

</details>

## Why Noir Island?

Most GNOME top-bar add-ons solve one narrow job (either a media widget, a system monitor, or a timer) and clash visually with each other. Noir Island unifies them into a single priority-driven cockpit surface (`NOTIF > MEDIA > AMBIENT > IDLE`) that sleeps out of the way when idle, stays hidden during fullscreen or Do Not Disturb, and wakes smoothly on hover or activity.

## Key Features

- **Borderless Dark-Glass Cockpit**: Clean Title Case typography, low-glare dark glass surfaces, crimson racing accents, and separated indicator dots to eliminate clock overlap.
- **Now-Playing Pill (MPRIS)**: Live track title, spring equalizer, queue badge, `Seeked` signal support, clean position reset on track change, and `posQuery` timeout guards.
- **Notification Cards & Auto-Hide**: Replaces stock shell banners with source icon, title, body, native action buttons, hover-to-extend timers, and awake-state microphone privacy gating so auto-hide/unhide recovers cleanly.
- **Synced Lyrics**: Fetched read-only from [lrclib.net](https://lrclib.net) into a full-width card strip and cached in memory for the current session only (never written to disk).
- **Kinetic 2D & Micro3D Engine**:
  - `Kinetic2DManager` core primitives for crisp 2D micro-interactions.
  - `Micro3DManager` with a studio 3D lighting rig, Wave 1 (hero) & Wave 2 (utility) presets, and **`zero-idle-gpu`** tab synchronization.
- **Notch Teleprompter & Camera Mirror**: Inline teleprompter mode inside the notch plus a quick squircle camera preview.
- **Dual-Zone Drop Shelf**: Drag-and-drop staging shelf supporting WebP, vector indexing, and summary droplet cards.
- **Pit-Wall Dual-Mode Telemetry**: Combines host CPU/RAM/network telemetry (4-zone thermal heatmap) with optional live motorsport feed support.
- **Hermes Agents Bridge**: Schedule monitor, CLI approval cues, and an **Agents Bento** card for local AI agent workflows.
- **10-Mode Rotary Switcher**: Media, Telemetry, Timer, Radar, Drop, Clipboard, Command, Radio, Ignition, and Weather.
- **Crimson Horizon Rail**: A 2 px racing-red rail flanking the island that pulses with playback progress.

## Requirements

| Item | Version |
|---|---|
| OS | Ubuntu 24.04 LTS |
| GNOME Shell | 46.x |
| Session | Wayland (X11 untested) |
| Packages | `libglib2.0-bin`, `libcanberra-gtk3-module` (optional SFX) |

No Python, Node.js, npm, or build step is required to install or run the extension.

## Installation

```bash
git clone https://github.com/ArkanFzi/noir-island.git
cd noir-island
make install
```

On Wayland, **log out and log back in** to load the extension. Then verify:

```bash
gnome-extensions list --enabled | grep noir-island
journalctl --user -b /usr/bin/gnome-shell | grep noir-island | tail
```

To remove (preserving `dconf` settings):

```bash
make uninstall
```

## Configuration (`gsettings`)

```bash
S=org.gnome.shell.extensions.noir-island
gsettings set $S weather-location "-6.2,106.8"          # Enable weather (met.no)
gsettings set $S command-repo-path "$HOME/noir-island" # Repo for Command card Git button
gsettings set $S idle-hide-ms 0                        # Never auto-hide
gsettings set $S ambient-clock true                    # Show date in ambient slot
```

| Key | Default | Description |
|---|---|---|
| `persistent-pill` | `true` | Keep the pill visible while content is active |
| `show-when-paused` | `true` | Treat paused media as active content |
| `hold-normal-ms` | `15000` | Duration for normal-urgency notifications |
| `hold-high-ms` | `20000` | Duration for high-urgency notifications |
| `hold-critical-ms` | `45000` | Duration for critical notifications |
| `hold-hover-extra-ms` | `30000` | Extra hold time while hovering a card |
| `peek-ms` | `3000` | Duration of brief peek announcements |
| `idle-hide-ms` | `6000` | Sleep timeout when idle (`0` = never) |
| `ambient-clock` | `false` | Show clock/date in ambient slot |
| `ambient-mic` | `true` | Surface active microphone apps in the pill |
| `ambient-agenda` | `true` | Surface upcoming agenda items in the pill |
| `ambient-weather` | `true` | Surface weather in the pill |
| `weather-location` | `''` | `"lat,lon"`; empty disables weather requests |
| `command-repo-path` | `''` | Repository path used by the Command card |

## Quick Controls

| Action | Result |
|---|---|
| Click pill | Expand active card |
| Click outside card | Collapse card |
| Scroll on island / rail / dock | Switch between the 10 modes |
| Scroll on album art | Adjust volume by ±5% |
| Click album art | Raise the active media player (`Raise`) |
| Click progress rail | Seek playback (hover previews timestamp) |
| Hover top panel | Wake the island from idle sleep |

Detailed mode guide: [`docs/MODES.md`](docs/MODES.md).

## Development & Testing

```bash
make check                                  # JS syntax, schema, metadata, paths, shellcheck, CSS classes
make dev                                    # Rebuild and hot-reload locally
make pack                                   # Build dist/noir-island@arkan.zip for GNOME Extensions
node tests/test_notif_autohide.js           # Notification auto-hide logic test
node tests/test_kinetic_primitives.js       # Kinetic2DManager lifecycle test
```

- Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Development guide: [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)
- Roadmap: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- Contributing: [`CONTRIBUTING.md`](CONTRIBUTING.md)
- Security policy: [`SECURITY.md`](SECURITY.md)
- Changelog: [`CHANGELOG.md`](CHANGELOG.md)

## Companion Repositories

- [`ArkanFzi/noir-vitrine`](https://github.com/ArkanFzi/noir-vitrine) — 3D desktop showcase companion.
- [`ArkanFzi/ferrari-ubuntu`](https://github.com/ArkanFzi/ferrari-ubuntu) — Original Ubuntu 24.04 / GNOME 46 desktop setup that Noir Island was extracted from.

## License & Disclaimer

Original source code, stylesheets, scripts, documentation, and synthesized audio are released under the **MIT License** — see [`LICENSE`](LICENSE). Third-party font credits, external data service notes, and trademark disclaimers are listed in [`NOTICE`](NOTICE). Noir Island is an independent open-source project inspired by motorsport cockpit aesthetics and is not affiliated with or endorsed by any racing team or brand.
