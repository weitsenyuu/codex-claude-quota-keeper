import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().parents[1]/"skills/quota-keeper/scripts/quota_keeper.py"
spec = importlib.util.spec_from_file_location("keeper", SCRIPT)
k = importlib.util.module_from_spec(spec)
spec.loader.exec_module(k)
T = 1900000000


def sample(t, used=0, reset=None, weekly=30, provider="codex"):
    return {"provider": provider, "status": "ok", "sampled_at": t, "plan": "plus",
            "windows": {"300": k.window(used, reset), "10080": k.window(weekly, t+400000)}}


class TestKeeper(unittest.TestCase):
    def test_no_previous(self):
        self.assertEqual(k.wake_decision(None, sample(T), False), "wait")

    def test_explicit_idle(self):
        self.assertEqual(k.wake_decision(sample(T), sample(T+60), False), "idle")

    def test_sliding_idle(self):
        self.assertEqual(k.wake_decision(sample(T, reset=T+18000), sample(T+60, reset=T+18060), False), "idle")

    def test_fixed_window(self):
        self.assertEqual(k.wake_decision(sample(T, reset=T+18000), sample(T+60, reset=T+18000), True), "active")

    def test_weekly_exhausted(self):
        self.assertEqual(k.wake_decision(sample(T), sample(T+60, weekly=100), False), "wait")

    def test_unknown_weekly(self):
        cur = sample(T+60); del cur["windows"]["10080"]
        self.assertEqual(k.wake_decision(sample(T), cur, False), "wait")

    def test_failed_read(self):
        self.assertEqual(k.wake_decision(sample(T), {"status":"error"}, False), "wait")

    def test_claimed_never_retries(self):
        self.assertEqual(k.wake_decision(sample(T), sample(T+60), True), "wait")

    def test_early_reset_observation(self):
        old = sample(T, used=65, reset=T+9000)
        cur = sample(T+60, reset=T+18060)
        self.assertEqual(k.reset_events(old,cur)[0]["type"], "possible_early_reset")
        self.assertEqual(k.reset_events(old,sample(T+60,used=65,reset=T+18060)),[])

    def test_expired_not_idle(self):
        self.assertEqual(k.wake_decision(sample(T, reset=T-100), sample(T+60, reset=T-100), False), "wait")

    def test_claude_ambiguous_not_idle(self):
        self.assertEqual(k.wake_decision(sample(T, provider="claude"), sample(T+60, provider="claude"), False), "wait")

    def test_claude_idle_parser(self):
        for body in ("0% used", "No active session", "Not started yet"):
            row = k.parse_claude_usage("Current session: " + body)
            self.assertTrue(row["windows"]["300"]["idle_evidence"])
        row = k.parse_claude_usage("Current session: 0% used · resets unexpected format")
        self.assertFalse(row["windows"]["300"].get("idle_evidence", False))

    def test_claude_idle_two_readings(self):
        prev, cur = sample(T, provider="claude"), sample(T+60, provider="claude")
        prev["windows"]["300"]["idle_evidence"] = True
        cur["windows"]["300"]["idle_evidence"] = True
        self.assertEqual(k.wake_decision(prev, cur, False), "idle")
        self.assertEqual(k.wake_decision(prev, cur, True), "wait")

    def test_claude_wake_when_opted_in(self):
        import argparse
        prev, cur = sample(T, provider="claude"), sample(T+60, provider="claude")
        prev["windows"]["300"]["idle_evidence"] = True
        cur["windows"]["300"]["idle_evidence"] = True
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            k.save(base/"state.json", {"claude":{"sample":prev}})
            args = argparse.Namespace(state_dir=base,wake_claude=True,once=True,json=True)
            with patch.object(k,"sample",return_value=cur), patch.object(k,"wake_claude",return_value=False) as wake, patch.object(k,"display"), patch.object(k,"api_mode",return_value=False):
                k.watch(args,["claude"]); k.watch(args,["claude"])
                wake.assert_called_once()
            self.assertTrue(k.load(base/"state.json")["claude"]["claimed"])

    def test_claude_api_mode_stops_wake(self):
        import argparse
        prev, cur = sample(T, provider="claude"), sample(T+60, provider="claude")
        prev["windows"]["300"]["idle_evidence"] = True
        cur["windows"]["300"]["idle_evidence"] = True
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            k.save(base/"state.json", {"claude":{"sample":prev}})
            args = argparse.Namespace(state_dir=base,wake=True,once=True,json=True)
            with patch.object(k,"sample",return_value=cur), patch.object(k,"wake_claude") as wake, patch.object(k,"display"), patch.object(k,"api_mode",return_value=True):
                k.watch(args,["claude"])
                wake.assert_not_called()

    def test_claude_wake_uses_minimal_cli(self):
        from types import SimpleNamespace
        with patch.object(k,"api_mode",return_value=False), patch.object(k,"executable",return_value="claude"), patch.object(k,"run_cli",return_value=SimpleNamespace(returncode=0)) as run:
            self.assertTrue(k.wake_claude())
            argv, timeout = run.call_args.args
            self.assertEqual(argv[:5],["claude","-p","ok","--model","haiku"])
            self.assertIn("--no-session-persistence",argv)
            self.assertEqual(argv[argv.index("--tools")+1],"")

    def test_both_providers_queried_each_cycle(self):
        import argparse
        with tempfile.TemporaryDirectory() as tmp:
            args = argparse.Namespace(state_dir=Path(tmp),wake=False,once=False,json=True)
            rows = [sample(T,provider="codex"), sample(T,provider="claude"),
                    sample(T+60,provider="codex"), sample(T+60,provider="claude")]
            with patch.object(k,"sample",side_effect=rows) as read, patch.object(k,"display"), patch.object(k.time,"sleep",side_effect=[None,KeyboardInterrupt]), patch.object(k,"wake_codex") as wc, patch.object(k,"wake_claude") as wl:
                with self.assertRaises(KeyboardInterrupt):
                    k.watch(args,["codex","claude"])
                self.assertEqual([call.args[0] for call in read.call_args_list], ["codex","claude","codex","claude"])
                wc.assert_not_called(); wl.assert_not_called()

    def test_claude_api_mode_stops_usage_query(self):
        with patch.object(k,"api_mode",return_value=True),patch.object(k,"run_cli") as run:
            with self.assertRaises(RuntimeError): k.claude_usage()
            run.assert_not_called()

    def test_invalid_usage(self):
        for used in (None, False, float("nan"), 101):
            with self.assertRaises(ValueError): k.window(used, None)

    def test_claude_parser(self):
        row=k.parse_claude_usage("Current session: 2% used · resets Dec 29 at 8:10pm (Asia/Taipei)\nCurrent week (all models): 97% used · resets Dec 31 at 5am (Asia/Taipei)")
        self.assertEqual(row['windows']['300']['used_percent'], 2)
        self.assertEqual(row['windows']['10080']['used_percent'], 97)

    def test_provider_parse(self):
        with patch.object(k, 'rpc', return_value={'rateLimits': {'limitId':'codex','planType':'plus','primary':{'windowDurationMins':300,'usedPercent':0,'resetsAt':None}}}):
            row=k.codex_usage()
            self.assertEqual(row['windows']['300'], k.window(0, None))

    def test_codex_protocol_and_entrypoint(self):
        with tempfile.TemporaryDirectory() as tmp:
            fake=Path(tmp)/'codex'
            fake.write_text('#!'+sys.executable+'\nimport json, sys\ndef read(): return json.loads(sys.stdin.readline())\ndef say(v): print(json.dumps(v),flush=True)\nassert sys.argv[1:]==["app-server"]\nassert read()["method"]=="initialize"\nsay({"id":1,"result":{}})\nassert read()["method"]=="initialized"\nassert read()["method"]=="account/rateLimits/read"\nsay({"id":2,"result":{"rateLimits":{"limitId":"codex","planType":"plus","primary":{"windowDurationMins":300,"usedPercent":5,"resetsAt":1900003600},"secondary":{"windowDurationMins":10080,"usedPercent":50,"resetsAt":1900100000}}}})\n')
            fake.chmod(0o700)
            env=dict(os.environ, PATH=tmp+os.pathsep+os.environ['PATH'])
            r=subprocess.run([sys.executable,str(SCRIPT),'watch','--once','--json','--state-dir',tmp+'/state'],env=env,capture_output=True,text=True,timeout=10)
            self.assertEqual(r.returncode,0,r.stderr)
            self.assertEqual(json.loads(r.stdout)[0]['windows']['300']['used_percent'],5)
            self.assertFalse(json.loads(Path(tmp+'/state/state.json').read_text())['codex'].get('claimed',False))

    def test_mocked_watch_reservation(self):
        with tempfile.TemporaryDirectory() as tmp:
            import argparse
            base=Path(tmp); k.save(base/'state.json',{'codex':{'sample':sample(T)}})
            args=argparse.Namespace(state_dir=base,wake_codex=True,once=True,json=True)
            with patch.object(k,'sample',return_value=sample(T+60)),patch.object(k,'wake_codex',return_value=False) as wake,patch.object(k,'display'),patch.dict(os.environ,{'OPENAI_API_KEY':'','CODEX_API_KEY':''}):
                k.watch(args,['codex']); k.watch(args,['codex'])
                wake.assert_called_once()
            self.assertTrue(k.load(base/'state.json')['codex']['claimed'])

if __name__=='__main__': unittest.main()
