# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| `1.x` (GNOME Shell 46) | Yes |
| Earlier snapshots | No |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities (such as command injection in the Command card, unsafe `gsettings`/IPC handling, or privacy leaks from notification/microphone/weather integrations).

Instead, report vulnerabilities privately through **GitHub Security Advisories**:

1. Go to the **Security** tab of `ArkanFzi/noir-island`.
2. Click **Report a vulnerability**.
3. Include:
   - Affected file/component and GNOME Shell / Ubuntu version.
   - Steps to reproduce or a minimal proof of concept.
   - Expected vs. actual impact.

We aim to acknowledge reports within **72 hours** and coordinate a fix before public disclosure.

## Design Notes

- Weather requests (`libgweather` / MET Norway) are disabled unless `weather-location` is explicitly set.
- Synced lyrics (`lrclib.net`) are fetched read-only and cached only in memory for the current session.
- Automated checks in `scripts/check.sh` block hardcoded `/home/<user>` paths from shipped extension files.
