# Contributing to Noir Island

Thanks for considering contributing to **Noir Island**! Bug reports, performance fixes, UI refinements, documentation improvements, and GNOME Shell compatibility patches are all welcome.

## Development Setup

Requirements for running checks locally (no GNOME session needed):

- `node` (syntax checks and unit tests)
- `libglib2.0-bin` (`glib-compile-schemas`)
- `python3` (metadata validation)
- `shellcheck` (optional, recommended for `scripts/*.sh`)
- `zip` (packaging)

Clone and verify your baseline:

```bash
git clone https://github.com/ArkanFzi/noir-island.git
cd noir-island
bash scripts/check.sh
bash scripts/pack.sh
```

Run JavaScript unit tests:

```bash
node tests/test_notif_autohide.js
node tests/test_kinetic_primitives.js
```

## Making Changes

1. Fork the repository and create a branch from `main`.
2. Keep changes focused and minimal; avoid unrelated edits.
3. Never hardcode absolute user paths (`/home/<user>`) or secrets — `scripts/check.sh` enforces this.
4. For UI or animation changes on Wayland, test locally with `make dev` (or log out/in) and include a screenshot or short recording in your PR.
5. Follow [Conventional Commits](https://www.conventionalcommits.org/) with a single-line summary:
   - `feat(<scope>): ...`
   - `fix(<scope>): ...`
   - `docs(<scope>): ...`
   - `refactor(<scope>): ...`
   - `test(<scope>): ...`

## Pull Request Checklist

- `bash scripts/check.sh` passes.
- `bash scripts/pack.sh` builds a clean zip containing only runtime files.
- Relevant tests pass and new behavior has matching coverage when practical.
- Documentation (`README.md`, `README.id.md`, `docs/`) is updated if user-facing behavior or `gsettings` keys change.

By participating in this project, you agree to abide by the [Code of Conduct](CODE_OF_CONDUCT.md).
