---
name: quota-keeper
description: Check local Codex and Claude Code subscription quota, reset times, and unexpected resets. Use when the user asks about remaining quota, current usage, or running a local quota monitor. Can optionally start a new Codex or Claude Code usage window after a confirmed idle reset, only with explicit user approval.
license: MIT
---
# Quota Keeper

This skill ships a standalone local Python CLI. Resolve `scripts/quota_keeper.py` relative to this `SKILL.md`; do not assume an installation path. Review the script before running it. It needs no Python dependencies. Never request, copy, print, or transmit credentials.

- Check Codex: `python3 scripts/quota_keeper.py status --json`
- Check Claude Code only when requested: `python3 scripts/quota_keeper.py status --provider claude --json`. Its `/usage` adapter is experimental and may behave differently on different versions; explain that limitation.
- Monitor: `python3 scripts/quota_keeper.py watch --json`. It polls every minute and writes local state; Ctrl+C stops it. Request permission before installing a persistent scheduler or starting unattended monitoring. For both providers add `--provider both` (both selected providers are sampled each 60-second cycle; a slow call may delay the next cycle).
- Auto-start fresh usage windows: only if explicitly requested and after checking the user is on a supported subscription, understands real model usage and any billing risk, and wants it running unattended. Add `--wake` to `watch` for the selected providers, or `--wake-codex` / `--wake-claude` individually. It requires two idle readings, known weekly capacity, and reserves each attempt before sending. Never add API keys, circumvent limits, or retry ambiguous wake results automatically.
- No background service is installed by this skill. Ask before creating a user service; provide its stop and removal commands. Preserve other local tools and settings.

Use returned timestamps and usage percentages, not guesses. `status: error` means missing data, never zero usage. A reset read is not proof that an automatic wake worked. Report observed evidence and limitations. Claude wake uses a minimal Haiku request. Its CLI idle parser is experimental; unfamiliar output must not trigger a request.
