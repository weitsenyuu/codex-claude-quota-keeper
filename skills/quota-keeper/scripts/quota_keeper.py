#!/usr/bin/env python3
"""Local subscription quota monitor. Monitoring is the default; wake is opt-in."""
import argparse
import datetime as dt
import fcntl
import json
import math
import os
from pathlib import Path
import re
import select
import shutil
import subprocess
import sys
import tempfile
import time
from zoneinfo import ZoneInfo


def number(v):
    return type(v) in (int, float) and math.isfinite(v)


def window(used, reset):
    if not number(used) or not 0 <= used <= 100:
        raise ValueError("invalid usage percentage")
    if reset is not None and (not number(reset) or not 0 < reset < 10**11):
        raise ValueError("invalid reset timestamp")
    return {"used_percent": used, "resets_at": reset}


def executable(name):
    path = shutil.which(name)
    if not path:
        raise RuntimeError(f"Install and sign in to {name} CLI first")
    return path


def rpc(timeout=20):
    # No thread/start or turn/start calls: only the account rate-limit read.
    with tempfile.TemporaryDirectory(prefix="quota-keeper-") as cwd:
        p = subprocess.Popen([executable("codex"), "app-server"], stdin=subprocess.PIPE,
                             stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, cwd=cwd)
        try:
            def send(msg):
                p.stdin.write(json.dumps(msg).encode() + b"\n")
                p.stdin.flush()
            send({"id": 1, "method": "initialize", "params": {"clientInfo": {
                "name": "quota-keeper", "title": "Quota Keeper", "version": "0.1.0"}}})
            end, buf, initialized = time.monotonic() + timeout, b"", False
            while True:
                left = end - time.monotonic()
                if left <= 0 or not select.select([p.stdout], [], [], left)[0]:
                    raise RuntimeError("Codex rate-limit request timed out")
                chunk = os.read(p.stdout.fileno(), 65536)
                if not chunk:
                    raise RuntimeError("Codex App Server exited before replying")
                buf += chunk
                if len(buf) > 2_000_000:
                    raise RuntimeError("Oversized App Server response")
                *lines, buf = buf.split(b"\n")
                for line in lines:
                    if not line.strip():
                        continue
                    msg = json.loads(line)
                    if not isinstance(msg, dict) or "method" in msg or msg.get("id") not in (1, 2):
                        continue
                    if "error" in msg:
                        raise RuntimeError("Codex rate-limit RPC failed; check CLI login/version")
                    if msg["id"] == 2 and initialized:
                        return msg["result"]
                    if msg["id"] == 1 and not initialized:
                        initialized = True
                        send({"method": "initialized"})
                        send({"id": 2, "method": "account/rateLimits/read"})
        finally:
            if p.poll() is None:
                p.kill()
            p.wait()
            p.stdin.close()
            p.stdout.close()


def codex_usage():
    res = rpc()
    rl = (res.get("rateLimitsByLimitId") or {}).get("codex") or res.get("rateLimits") or {}
    if rl.get("limitId") not in (None, "codex"):
        raise ValueError("No Codex quota in reply")
    windows = {}
    for key in ("primary", "secondary"):
        w = rl.get(key)
        if isinstance(w, dict) and w.get("windowDurationMins") in (300, 10080):
            windows[str(w["windowDurationMins"])] = window(w.get("usedPercent"), w.get("resetsAt"))
    if not windows:
        raise ValueError("No recognized Codex quota windows")
    return {"plan": rl.get("planType"), "windows": windows, "sampled_at": time.time()}


def run_cli(args, timeout):
    # Run outside the user's projects. Do not print provider output or credentials.
    with tempfile.TemporaryDirectory(prefix="quota-keeper-") as cwd:
        return subprocess.run(args, cwd=cwd, stdin=subprocess.DEVNULL, capture_output=True,
                              text=True, timeout=timeout)


def parse_claude_reset(line, now=None):
    # /usage is a CLI display, not a stable structured API. Unknown layouts fail closed.
    now = now or dt.datetime.now().astimezone()
    zone = re.search(r"\(([A-Za-z_]+(?:/[A-Za-z_+\-]+)+)\)\s*$", line)
    tz = ZoneInfo(zone.group(1)) if zone else now.tzinfo
    now = now.astimezone(tz)
    m = re.search(r"resets\s+(?:([A-Z][a-z]{2})\s+(\d{1,2}),?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*([ap]m)", line, re.I)
    if not m:
        return None
    mon, day, h, minute, ap = m.groups()
    h = int(h) % 12 + (12 if ap.lower() == "pm" else 0)
    minute = int(minute or 0)
    if mon:
        year = now.year
        month = dt.datetime.strptime(mon.title(), "%b").month
        candidates = []
        for y in (year - 1, year, year + 1):
            try:
                candidates.append(dt.datetime(y, month, int(day), h, minute, tzinfo=tz))
            except ValueError:
                pass
        if not candidates:
            raise ValueError("Invalid Claude reset date")
        return min(candidates, key=lambda d: abs((d - now).total_seconds())).timestamp()
    d = now.replace(hour=h, minute=minute, second=0, microsecond=0)
    return (d if d > now - dt.timedelta(hours=1) else d + dt.timedelta(days=1)).timestamp()


def parse_claude_usage(output):
    windows = {}
    for key, label in (("300", "Current session"), ("10080", "Current week")):
        line = next((l.strip() for l in output.splitlines() if l.strip().startswith(label)), None)
        if line is None:
            continue
        pct = re.search(r"(\d+(?:\.\d+)?)%", line)
        reset = parse_claude_reset(line)
        # Preserve the idle-window behavior of the original tool but distinguish
        # a recognizable idle indication from an unrecognized reset format.
        body = line.split(":", 1)[-1].strip()
        idle = (key == "300" and reset is None and not re.search(r"reset", body, re.I)
                and (bool(re.fullmatch(r"0(?:\.0+)?% used[.]?", body, re.I))
                     or bool(re.fullmatch(r"(?:no active session|not started(?: yet)?|idle)[.]?", body, re.I))))
        if not pct and not idle:
            continue
        used = float(pct.group(1)) if pct else 0
        windows[key] = window(used, reset)
        if idle:
            windows[key]["idle_evidence"] = True
    if not windows:
        raise ValueError("Unrecognized Claude /usage output")
    return {"plan": None, "windows": windows, "sampled_at": time.time()}


def claude_usage():
    # Compatibility adapter: explicitly selected by the user. Its behavior may change.
    if api_mode("claude"):
        raise RuntimeError("Claude API/third-party provider mode is not supported")
    r = run_cli([executable("claude"), "-p", "/usage", "--no-session-persistence"], 90)
    if r.returncode:
        raise RuntimeError("Claude /usage failed; check CLI login/version")
    return parse_claude_usage(r.stdout)


def sample(provider):
    try:
        data = codex_usage() if provider == "codex" else claude_usage()
        return {"provider": provider, "status": "ok", **data}
    except (OSError, ValueError, KeyError, TypeError, AttributeError, RuntimeError, subprocess.TimeoutExpired) as e:
        # Never store raw provider responses. Fail closed on format changes.
        return {"provider": provider, "status": "error", "error": type(e).__name__,
                "hint": f"Check {provider} CLI installation, login and version", "sampled_at": time.time()}


def reset_events(previous, current):
    """Report observed changes, not a guaranteed official reset notification."""
    if not previous or previous.get("status") != "ok" or current.get("status") != "ok":
        return []
    t = current["sampled_at"]
    events = []
    for key, w in current["windows"].items():
        old = previous["windows"].get(key)
        if not old:
            continue
        r, prev = w["resets_at"], old["resets_at"]
        if prev is None or prev <= t or w["used_percent"] >= old["used_percent"]:
            continue
        if r is None or r > prev + 300:
            events.append({"type": "possible_early_reset", "window_minutes": int(key),
                           "previous_reset": prev, "observed_reset": r})
    return events


def wake_decision(previous, current, claimed):
    """One confirmed idle 5h window, weekly capacity known, never retry unknown sends."""
    if current.get("status") != "ok":
        return "wait"
    t = current["sampled_at"]
    x = current["windows"].get("300")
    if not x:
        return "wait"
    if x["used_percent"] > 0 and x["resets_at"] is not None and x["resets_at"] > t:
        return "active"
    if not previous or previous.get("status") != "ok":
        return "wait"
    o = previous["windows"].get("300")
    if not o:
        return "wait"
    r, oldr = x["resets_at"], o["resets_at"]
    if r is not None and oldr is not None and r > t and abs(r-oldr) <= 2:
        return "active"
    gap = t - previous["sampled_at"]
    if not 30 <= gap <= 180:
        return "wait"
    weekly = current["windows"].get("10080")
    if not weekly or weekly["used_percent"] >= 100:
        return "wait"
    if ((weekly["resets_at"] is None and weekly["used_percent"] != 0)
            or (weekly["resets_at"] is not None and weekly["resets_at"] <= t)):
        return "wait"
    if x["used_percent"] != 0 or o["used_percent"] != 0 or claimed:
        return "wait"
    if current["provider"] == "codex":
        if r is None and oldr is None:
            return "idle"
        if r is not None and oldr is not None and r > t and abs((r-oldr)-gap) <= 15:
            return "idle"
    elif current["provider"] == "claude":
        if r is None and oldr is None and x.get("idle_evidence") and o.get("idle_evidence"):
            return "idle"
    return "wait"


def wake_codex():
    # This is a real inference request; it consumes quota and may incur charges.
    # Opt-in only. Reuse the CLI's authenticated subscription, not an API key.
    if os.environ.get("OPENAI_API_KEY") or os.environ.get("CODEX_API_KEY"):
        raise RuntimeError("Remove API-key environment variables before enabling wake")
    r = run_cli([executable("codex"), "exec", "--ephemeral", "--skip-git-repo-check",
                 "--sandbox", "read-only", "--ignore-user-config",
                 "-c", "model_reasoning_effort=low", "Reply with just: ok"], 180)
    return r.returncode == 0


CLAUDE_API_ENV = ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK",
                  "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY", "ANTHROPIC_BASE_URL")


def api_mode(provider):
    names = ("OPENAI_API_KEY", "CODEX_API_KEY") if provider == "codex" else CLAUDE_API_ENV
    return any(os.environ.get(name) for name in names)


def wake_claude():
    # The original lightweight Haiku request. No project context, tools or session persistence.
    if api_mode("claude"):
        raise RuntimeError("Remove API/third-party provider environment settings before enabling wake")
    r = run_cli([executable("claude"), "-p", "ok", "--model", "haiku", "--tools", "",
                 "--strict-mcp-config", "--setting-sources", "", "--system-prompt", "Reply with: ok",
                 "--no-session-persistence"], 120)
    return r.returncode == 0


def wake_enabled(args, provider):
    return getattr(args, "wake", False) or getattr(args, "wake_" + provider, False)


def save(path, data):
    tmp = path.with_suffix(".tmp")
    with open(tmp, "w", opener=lambda p, f: os.open(p, f, 0o600)) as f:
        json.dump(data, f, indent=2, allow_nan=False)
    os.replace(tmp, path)


def load(path):
    if not path.exists():
        return {}
    data = json.loads(path.read_text())
    if not isinstance(data, dict):
        raise ValueError("Invalid monitor state; inspect before restarting")
    return data


def display(rows, as_json=False):
    if as_json:
        print(json.dumps(rows, allow_nan=False), flush=True)
        return
    for row in rows:
        provider = row["provider"].capitalize()
        if row["status"] != "ok":
            print(f"{provider}: unavailable ({row['hint']})", flush=True)
            continue
        for key, w in row["windows"].items():
            label = {"300": "5h", "10080": "7d"}[key]
            reset = w["resets_at"]
            when = dt.datetime.fromtimestamp(reset).astimezone().strftime("%Y-%m-%d %H:%M %Z") if reset else "unknown / idle"
            print(f"{provider:7s} {label:2s} {w['used_percent']:5.1f}% used  |  reset {when}", flush=True)
        for event in row.get("events", []):
            print(f"{provider}: possible early reset ({event['window_minutes']}m window)", flush=True)


def watch(args, providers):
    base = args.state_dir.expanduser()
    base.mkdir(mode=0o700, parents=True, exist_ok=True)
    state = base / "state.json"
    with open(base / "watch.lock", "a", opener=lambda p, f: os.open(p, f, 0o600)) as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("Another monitor is already running for this state directory")
        data = load(state)
        while True:
            started = time.monotonic()
            rows = []
            for provider in providers:
                record = data.get(provider, {})
                previous = record.get("sample")
                current = sample(provider)
                current["events"] = reset_events(previous, current)
                decision = wake_decision(previous, current, record.get("claimed", False))
                if decision == "active":
                    record["claimed"] = False
                record["sample"] = current
                data[provider] = record
                if (wake_enabled(args, provider) and decision == "idle" and not api_mode(provider)
                        and (provider == "claude" or current.get("plan") in ("plus", "pro"))):
                    # Reserve BEFORE inference. A timeout/crash must not repeat the same idle period.
                    record["claimed"] = True
                    record["wake_result"] = "unknown"
                    save(state, data)
                    try:
                        wake = wake_codex if provider == "codex" else wake_claude
                        record["wake_result"] = "sent" if wake() else "unknown"
                    except (OSError, RuntimeError, subprocess.TimeoutExpired):
                        pass
                    print(f"{provider.capitalize()} wake: {record['wake_result']}", file=sys.stderr, flush=True)
                save(state, data)
                rows.append(current)
            if rows:
                display(rows, args.json)
            if args.once:
                return 1 if any(r["status"] != "ok" for r in rows) else 0
            time.sleep(max(0, 60 - (time.monotonic() - started)))


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)
    for cmd in ("status", "watch"):
        q = sub.add_parser(cmd, help="Read live quota" if cmd == "status" else "Poll locally every minute")
        q.add_argument("--provider", choices=("codex", "claude", "both"), default="codex",
                       help="Claude uses an experimental /usage adapter; explicit opt-in")
        q.add_argument("--json", action="store_true", help="Emit JSON (watch: one array per line)")
        if cmd == "watch":
            q.add_argument("--state-dir", type=Path, default=Path.home()/".local"/"state"/"quota-keeper")
            q.add_argument("--once", action="store_true", help="Run one polling cycle and exit")
            q.add_argument("--wake", action="store_true", help="Opt in for selected providers: real request after confirmed idle reset")
            q.add_argument("--wake-codex", action="store_true", help="Opt in only for Codex")
            q.add_argument("--wake-claude", action="store_true", help="Opt in only for Claude Code")
    a = p.parse_args(argv)
    providers = ["codex", "claude"] if a.provider == "both" else [a.provider]
    try:
        if a.command == "watch":
            if a.wake_codex and "codex" not in providers or a.wake_claude and "claude" not in providers:
                p.error("wake provider must be included in --provider")
        if a.command == "status":
            rows = [sample(provider) for provider in providers]
            display(rows, a.json)
            return 1 if any(r["status"] != "ok" for r in rows) else 0
        return watch(a, providers)
    except KeyboardInterrupt:
        return 130
    except (OSError, ValueError, RuntimeError) as e:
        print(f"quota-keeper: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
