# Codex & Claude Code Quota Keeper

**Track AI coding usage limits and automatically start fresh subscription windows.**

[**See how it works**](https://weitsenyuu.github.io/codex-claude-quota-keeper/?lang=en) · [繁體中文](README.zh-TW.md) · Python CLI · Agent Skill · MIT

[![Example figures: a ring shows 7% of Codex quota left, due to reset at 14:00. At 11:20 it fills to 100%. The chart shows usage dropping early, then the four checks that must pass before it sends anything.](docs/demo.gif)](https://weitsenyuu.github.io/codex-claude-quota-keeper/?lang=en)

Quota Keeper monitors the 5-hour and weekly rate limits of OpenAI Codex and Claude Code, detects possible unexpected resets, and optionally sends one small request to start a new usage window. It runs locally, with no dashboard, additional dependencies, credential collection or API key setup.

> **v0.1 preview:** Live quota lookup for both providers works on the tested macOS CLIs. Auto-wake was tested with simulated resets; the standalone release still needs real reset validation. Claude’s `/usage` adapter and Linux support have compatibility limitations.

```text
# Illustrative output (not real account data)
Codex   5h  34.0% used  |  reset 2027-01-01 14:00 UTC
Codex   7d  24.0% used  |  reset 2027-01-07 09:00 UTC
Claude  5h  12.0% used  |  reset 2027-01-01 15:10 UTC
Claude  7d  51.0% used  |  reset 2027-01-06 12:00 UTC
```

## Why?

A scheduled timestamp or old conversation log cannot tell you whether the provider reset your quota unexpectedly. Quota Keeper asks the Codex App Server for fresh rate-limit data every minute without starting a model turn. The watcher also highlights possible early resets when the observed percentage drops and the provider changes the future reset time. These are observed changes, not guaranteed official reset notifications. If the next window is already active, it leaves it alone.

| Feature | Codex | Claude Code |
|---|---|---|
| Live quota lookup | App Server `account/rateLimits/read` | Experimental `/usage` CLI adapter |
| Monitoring | 60-second polling | 60-second polling |
| Automatic wake | Explicit opt-in (preview) | Explicit opt-in (preview) |

## Quick start

Requires Python 3.9+, macOS or Linux, and a locally installed, signed-in CLI. Clone the repository and run the standalone script directly:

```bash
git clone https://github.com/weitsenyuu/codex-claude-quota-keeper.git
cd codex-claude-quota-keeper
python3 skills/quota-keeper/scripts/quota_keeper.py status
python3 skills/quota-keeper/scripts/quota_keeper.py status --json
python3 skills/quota-keeper/scripts/quota_keeper.py watch
```

To include Claude Code, explicitly select it:

```bash
python3 skills/quota-keeper/scripts/quota_keeper.py status --provider claude
python3 skills/quota-keeper/scripts/quota_keeper.py watch --provider both
```

The watcher targets one polling cycle every 60 seconds for both selected providers. Queries and wake calls do not overlap, so a slow call can delay the next cycle. The watcher runs in the foreground. Stop it with Ctrl+C. The JSON option emits a single JSON array per lookup or a line of JSON per polling cycle. The state file is local under `~/.local/state/quota-keeper/` by default. Use `--state-dir` to isolate instances; do not run multiple watchers for the same account.

## Use with your coding agent

Share this repository URL with your local coding agent and ask:

> Read the Quota Keeper skill, check my installed CLI versions, and show me my remaining quota. Do not enable automatic wake or install a background service unless I ask.

The repository follows the [Agent Skills specification](https://agentskills.io/specification). Install with the [skills CLI](https://skills.sh/docs/cli) (Node.js required by the installer):

```bash
npx skills add weitsenyuu/codex-claude-quota-keeper
```

Choose your agent and installation scope. To inspect the available skill without installing it, append `--list`. You can also copy the self-contained `skills/quota-keeper/` directory into a compatible agent's skills directory. Installing a Skill does **not** automatically launch a service. The [skills.sh leaderboard](https://skills.sh/docs/faq) indexes skills based on actual user installations; an install command is not a guarantee of listing.

## Optional wake (preview)

```bash
python3 skills/quota-keeper/scripts/quota_keeper.py watch --provider both --wake
```

This is **not** a free model call. Each selected provider sends a small real model request to start a new window only after two matching idle observations and known weekly capacity. For Codex, only Plus/Pro replies enable this preview. Claude uses a minimal Haiku request. Enable one provider independently with `--wake-codex` or `--wake-claude` (select the relevant provider). It records the attempt before sending; a timeout is an unknown result, not a reason to retry. If quota is unavailable, weekly capacity is exhausted or ambiguous, or a window is already active, it does not send. No API-key environment variable is accepted for wake. Check your billing/credits and plan settings before opting in; token consumption is not zero, and the provider controls all limits and billing. The tool does not increase quota or bypass rate limits. Stop with Ctrl+C. No background service or login changes are made.

The Claude adapter is intentionally explicit: `/usage` is human-readable CLI output, not a guaranteed read-only structured API. If a CLI version changes how slash commands behave, it may fail or consume usage. Its wake adapter recognizes explicit idle text or an exact zero-use status without a reset date; unfamiliar or unparseable output does not trigger wake. These recognition rules need further live compatibility testing. The Claude adapter rejects detected API-key and third-party provider environment modes. Other billing configurations cannot be ruled out; use it only with a subscription account.

## Privacy and compatibility

- Codex queries only the locally authenticated App Server. No conversation/history scraping, analytics or credential collection.
- Local state contains quota readings and wake outcomes; no raw provider responses, API keys or prompts are stored by the monitor.
- If the provider response changes or authentication fails, errors are shown rather than inventing quota values.
- Uses the machine's timezone for display. Reset times are estimates supplied by the provider, not guaranteed schedules.
- Codex CLI and Claude Code evolve independently. See [REFERENCES.md](REFERENCES.md) and [TESTING.md](TESTING.md) for tested scope.

## Development

```bash
python3 -m unittest discover -s tests -v
python3 skills/quota-keeper/scripts/quota_keeper.py --help
```

The automated tests use synthetic data and mock CLI responses. They do not call a model. Feedback on the idle-window behavior across CLI versions is especially useful.

## License & credits

[MIT License](LICENSE) · Maintained by [weitsenyuu](https://github.com/weitsenyuu). Provider interfaces and related independent projects are credited in [REFERENCES.md](REFERENCES.md). This is an independent community tool, not affiliated with OpenAI or Anthropic.
