# Verification — preview

- 23 isolated unittest cases: handshake with a fake App Server, JSON CLI entrypoint, idle and sliding window recognition, possible early reset observation, active window, weekly exhaustion, unknown weekly capacity, missing prior reading, failed read, ambiguous Claude status, duplicate prevention with an unsuccessful wake, invalid percentage, parsing synthetic data, Claude idle recognition, Claude opt-in durable reservation, API-mode exclusion, minimal Haiku command flags, unified polling cycles and API-mode query exclusion.
- Local macOS / Python 3.9.6 / Codex CLI 0.177.1: live `status --json` succeeded (about 0.8 s). No model turn was started by the Codex RPC. Actual account numbers are intentionally not recorded here.
- Both-provider `status --provider both --json` also succeeded on macOS Codex CLI 0.177.1 and Claude Code 2.1.358: each returned both quota windows. This was one query per provider, not a wake or long-duration test.
- Skill frontmatter passed the local Codex skill validator.
- Non-interactive CLI probe: status returns parseable JSON and exit 0; invalid subcommand returns exit 2.

- Public repository discovery verified using `skills@1.13.1 add ... --list` with telemetry disabled: one skill discovered, exit 0, no installation or model calls.
- Separate, existing local quota keeper observed a Codex reset followed by an already-active window (no additional wake), and one Claude idle reset followed by a successful wake and a new five-hour reset time on 2026-12-29. This is evidence from the original implementation, not an end-to-end wake test of this standalone preview.

Not validated end to end in this public draft: real reset followed by auto-wake, Claude automatic wake after a real reset, actual installation from a public URL, Linux/Windows, and long-running unattended scheduling. No production service was changed, installed or started by these tests.

## Website

Run `node tests/site.cjs` with Playwright and its Chromium and WebKit engines installed. It opens every page of the site in both languages at 12 sizes, including the height Safari leaves on an iPhone, and checks that nothing overlaps, leaves the screen or moves by itself. It also covers the controls, copying, rotation and a slow stylesheet. Pass a URL to check a published copy. A physical iPhone is not part of this test.
