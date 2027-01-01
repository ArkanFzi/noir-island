# Changelog

All notable changes to **Noir Island** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- English-first `README.md` with archived Indonesian documentation in `README.id.md`.
- Community and governance docs: `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, GitHub issue/PR templates, and `CHANGELOG.md`.
- Package artifact upload and JSON metadata validation in `.github/workflows/ci.yml`.

### Changed
- Cleaned `LICENSE` to standard SPDX MIT format and moved license scope notes + English trademark disclaimers to `NOTICE`.
- Neutralized third-party racing trademarks in `metadata.json` and public README copy while preserving the motorsport cockpit dark-glass theme.

## [1.0.0] - 2026-12-20

### Highlights
- Standalone **GNOME Shell 46 (Ubuntu 24.04 / Wayland)** dynamic island (`noir-island@arkan`) with zero external theme or dock dependencies.
- Borderless dark-glass cockpit aesthetic with separated indicator dot and clock layout to avoid overlap.
- MPRIS now-playing pill with spring equalizer, `Seeked` signal support, position reset on track change, `posQuery` timeout guard, and in-memory synced lyrics (`lrclib.net`).
- Notification cards replacing stock banners with hover-to-extend timers, action buttons, refined auto-hide behavior, and awake-state microphone privacy gating.
- **Kinetic 2D & Micro3D** animation engines (`Kinetic2DManager`, `Micro3DManager`) with `zero-idle-gpu` tab synchronization.
- 10 interactive cockpit modes: Media, Telemetry, Timer, Radar, Drop, Clipboard, Command, Radio, Ignition, and Weather.
- Additional modules: Notch Teleprompter, Camera Mirror, Dual-Zone Drop Shelf, Pit-Wall Dual-Mode Telemetry, and Hermes Agents Bridge.
- Local and CI quality gate (`scripts/check.sh`), packaging script (`scripts/pack.sh`), and unit tests (`tests/`).
