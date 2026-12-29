# Verification — preview

- 23 isolated unittest cases: handshake with a fake App Server, JSON CLI entrypoint, idle and sliding window recognition, possible early reset observation, active window, weekly exhaustion, unknown weekly capacity, missing prior reading, failed read, ambiguous Claude status, duplicate prevention with an unsuccessful wake, invalid percentage, parsing synthetic data, Claude idle recognition, Claude opt-in durable reservation, API-mode exclusion, minimal Haiku command flags, unified polling cycles and API-mode query exclusion.
- Local macOS / Python 3.9.6 / Codex CLI 0.177.1: live `status --json` succeeded (about 0.8 s). No model turn was started by the Codex RPC. Actual account numbers are intentionally not recorded here.
- Both-provider `status --provider both --json` also succeeded on macOS Codex CLI 0.177.1 and Claude Code 2.1.358: each returned both quota windows. This was one query per provider, not a wake or long-duration test.
- Skill frontmatter passed the local Codex skill validator.
- Non-interactive CLI probe: status returns parseable JSON and exit 0; invalid subcommand returns exit 2.

Not validated end to end in this public draft: real reset followed by auto-wake, Claude automatic wake after a real reset, installation from a public URL, Linux/Windows, and long-running unattended scheduling. No production service was changed, installed or started by these tests.
