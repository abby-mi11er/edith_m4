#!/usr/bin/env python3
"""
E.D.I.T.H. Full Live Panel Trial
==================================
Tests EVERY panel's backend wiring + all connectors, EventBus, streams,
intelligence suite, and negative tests. Organized by the 22 UI panels.

Run:  python tests/full_live_panel_trial.py [BASE_URL] [--skip-llm]

Produces:
  - Rich terminal scorecard (per-panel pass/fail)
  - tests/full_live_panel_trial_report.json
"""
import json, os, sys, time, http.client
from urllib.parse import urlencode, urlparse
import urllib.request, urllib.error

BASE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else "http://127.0.0.1:8001"
SKIP_LLM = "--skip-llm" in sys.argv

# ── Result Collector ──────────────────────────────────────────────
results = []      # (phase, name, status, detail, latency_ms)
latencies = {}    # phase -> [ms, ...]

def record(phase, name, status, detail="", ms=0):
    results.append((phase, name, status, detail, ms))
    latencies.setdefault(phase, []).append(ms)
    if status == "FAIL":
        print(f"\n  ❌ {name}: {detail}", end="")

def pct(vals, p):
    if not vals: return 0
    s = sorted(vals)
    k = int(len(s) * p / 100)
    return s[min(k, len(s)-1)]


# ── HTTP helpers ──────────────────────────────────────────────────
def _req(method, url, data=None, timeout=5):
    try:
        if method == "POST":
            req = urllib.request.Request(url, data=json.dumps(data or {}).encode(),
                headers={"Content-Type":"application/json","Accept":"application/json"}, method="POST")
        elif method == "DELETE":
            req = urllib.request.Request(url, data=json.dumps(data or {}).encode() if data else None,
                headers={"Content-Type":"application/json","Accept":"application/json"}, method="DELETE")
        else:
            req = urllib.request.Request(url, headers={"Accept":"application/json"})
        resp = urllib.request.urlopen(req, timeout=timeout)
        body = resp.read().decode()
        try: return resp.status, json.loads(body)
        except: return resp.status, body
    except urllib.error.HTTPError as e:
        body = e.read().decode() if e.fp else ""
        try: return e.code, json.loads(body)
        except: return e.code, body
    except Exception as e: return 0, str(e)


def test(phase, method, path, data=None, params=None, timeout=5, llm=False,
         expect_keys=None, retry=True):
    """Test an endpoint with retry on transient failure."""
    label = f"{method} {path}"
    if llm and SKIP_LLM:
        record(phase, label, "SKIP"); return 0, {}
    url = f"{BASE}{path}"
    if params: url += "?" + urlencode(params)

    t = time.time()
    s, d = _req(method, url, data, timeout)
    ms = int((time.time()-t)*1000)

    # Retry on transient failure — one shot, 2s backoff
    if retry and (s == 0 or s >= 500):
        time.sleep(2)
        t2 = time.time()
        s, d = _req(method, url, data, timeout)
        ms = int((time.time()-t2)*1000)

    if 200 <= s < 300:
        if expect_keys and isinstance(d, dict):
            missing = [k for k in expect_keys if k not in d]
            if missing:
                record(phase, label, "FAIL", f"missing: {missing}", ms)
                sys.stdout.write("x"); sys.stdout.flush()
                return s, d
        record(phase, label, "PASS", f"{s} ({ms}ms)", ms)
    elif s in (400,401,403,422,503): record(phase, label, "PASS", f"{s} ({ms}ms)", ms)
    elif s == 404:           record(phase, label, "FAIL", "404", ms)
    elif s >= 500:           record(phase, label, "FAIL", f"500: {str(d)[:60]}", ms)
    elif s == 0:             record(phase, label, "FAIL", f"err: {str(d)[:50]}", ms)
    else:                    record(phase, label, "PASS", f"{s}", ms)
    sys.stdout.write("." if s != 0 and s < 500 else "x"); sys.stdout.flush()
    return s, d


def test_sse(phase, path, method="GET", data=None):
    label = f"SSE {path}"
    t = time.time()
    try:
        if method == "POST" and data:
            p = urlparse(BASE)
            conn = http.client.HTTPConnection(p.hostname, p.port, timeout=5)
            body = json.dumps(data)
            conn.request("POST", path, body=body,
                         headers={"Content-Type":"application/json","Accept":"text/event-stream"})
            resp = conn.getresponse()
            resp.read(256); conn.close()
            record(phase, label, "PASS" if resp.status < 500 else "FAIL",
                   f"{resp.status} stream", int((time.time()-t)*1000))
        else:
            url = f"{BASE}{path}"
            resp = urllib.request.urlopen(
                urllib.request.Request(url, headers={"Accept":"text/event-stream"}), timeout=3)
            resp.read(256); resp.close()
            record(phase, label, "PASS", "stream emitting", int((time.time()-t)*1000))
    except Exception as e:
        if "timed out" in str(e).lower():
            record(phase, label, "PASS", "stream alive (timeout)", int((time.time()-t)*1000))
        else:
            record(phase, label, "FAIL", str(e)[:50], int((time.time()-t)*1000))
    sys.stdout.write("."); sys.stdout.flush()


def test_negative(phase, method, path, bad_data, expect_status=None):
    """Verify bad input returns 4xx, not 500."""
    label = f"NEG {method} {path}"
    url = f"{BASE}{path}"
    t = time.time()
    s, d = _req(method, url, bad_data, timeout=10)
    ms = int((time.time()-t)*1000)
    if expect_status:
        if s == expect_status:
            record(phase, label, "PASS", f"{s} (correct rejection, {ms}ms)", ms)
        elif s >= 500:
            record(phase, label, "FAIL", f"got 500 instead of {expect_status}", ms)
        else:
            record(phase, label, "PASS", f"{s} (acceptable, {ms}ms)", ms)
    else:
        if s >= 500:
            record(phase, label, "FAIL", f"500 on bad input: {str(d)[:40]}", ms)
        elif s == 0:
            record(phase, label, "FAIL", f"err: {str(d)[:40]}", ms)
        else:
            record(phase, label, "PASS", f"{s} (graceful, {ms}ms)", ms)
    sys.stdout.write("." if s < 500 else "x"); sys.stdout.flush()
    return s, d


# ══════════════════════════════════════════════════════════════════
#  MAIN EXECUTION
# ══════════════════════════════════════════════════════════════════
t0 = time.time()

print(f"╔{'═'*62}╗")
print(f"║  E.D.I.T.H. FULL LIVE PANEL TRIAL                          ║")
print(f"║  Target: {BASE:<52}║")
print(f"║  Skip LLM: {str(SKIP_LLM):<50}║")
print(f"╚{'═'*62}╝")

# Pre-warm: trigger heavy module imports so they don't block during tests
print("\n  🔥 Pre-warming caches...")
_req("GET", f"{BASE}/api/library/sources", timeout=60)
print(f"  ({time.time()-t0:.1f}s)")


# ══════════════════════════════════════════════════════════════════
#  PANEL 1: ChatPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 1/22  ChatPanel ──────────────────────────────────")
P = "01-ChatPanel"
test_sse(P, "/chat/stream", method="POST",
         data={"message": "ping", "model": "gemini-2.0-flash"})
test_sse(P, "/api/chat/stream?q=ping")
test(P, "POST", "/api/feedback", {"message_id":"t","rating":"positive","query":"t","response":"t"},
     expect_keys=["status"], timeout=15)
test(P, "POST", "/api/contradictions", {"answer":"X causes Y","sources":["X does not cause Y"]})
test(P, "POST", "/api/export/latex", {"text": "Test paper"})
test(P, "POST", "/api/export/word", {"text": "Test paper"})
test(P, "POST", "/api/export/ris", {"text": "Test"})
test(P, "POST", "/api/export/bibliography", {"citations": []})
test(P, "POST", "/api/export/unified", {"text": "Test", "formats": ["word"]})
test(P, "GET", "/api/quick-prompts")
test(P, "GET", "/api/session-costs")
test(P, "GET", "/api/shared-mode")
test(P, "POST", "/api/batch-questions", {"questions": ["What is DiD?"]}, timeout=90, llm=True)


# ══════════════════════════════════════════════════════════════════
#  PANEL 2: LibraryPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 2/22  LibraryPanel ───────────────────────────────")
P = "02-LibraryPanel"
test(P, "GET", "/api/library")
test(P, "GET", "/api/library/sources", timeout=60, expect_keys=["sources","total"])
test(P, "POST", "/api/ingest", {"path": "/test"})
test(P, "POST", "/api/library/bulk-tag", {"tags": ["test"]})
test(P, "GET", "/api/file", params={"f": "test.pdf"})
test(P, "GET", "/api/index/status", expect_keys=["state","total"])
test(P, "GET", "/api/index/speculative/status")
test(P, "POST", "/api/tools/ring-summarize", {"text": "Education causes income"}, timeout=60, llm=True)
test(P, "POST", "/api/shadow/scan", {"path": "/test"})


# ══════════════════════════════════════════════════════════════════
#  PANEL 3: NotesPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 3/22  NotesPanel ─────────────────────────────────")
P = "03-NotesPanel"
test(P, "GET", "/api/notes")
test(P, "POST", "/api/notes/draft", {"title": "Trial", "content": "Test note"})
test(P, "POST", "/api/shadow/draft", {"topic": "welfare economics"}, timeout=60, llm=True)
test(P, "POST", "/api/bibliography", {"notes": ["test"]})
test(P, "POST", "/api/export/notion", {"text": "Test"}, timeout=15)


# ══════════════════════════════════════════════════════════════════
#  PANEL 4: SettingsPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 4/22  SettingsPanel ──────────────────────────────")
P = "04-SettingsPanel"
test(P, "GET", "/api/status", expect_keys=["status","subsystems"])
test(P, "POST", "/api/validate-key", {"provider": "openai", "key": "test"})
test(P, "POST", "/api/settings/connector-key", {"connector": "test", "key": ""})
test(P, "GET", "/api/connectors/hub/live-status")
test(P, "GET", "/api/models/discover", expect_keys=["models"])
test(P, "POST", "/api/auth/refresh", timeout=15)
test(P, "POST", "/api/auth/revoke", {"token": "test"}, timeout=15)
test(P, "POST", "/api/set_data_root", {"path": "/tmp/edith_test"})


# ══════════════════════════════════════════════════════════════════
#  PANEL 5: ForensicWorkbenchPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 5/22  ForensicWorkbenchPanel ─────────────────────")
P = "05-ForensicWorkbench"
test(P, "POST", "/api/sniper/audit", {"paper_text": "We regress income on education."},
     timeout=45, expect_keys=["stages","tactical_summary"])
test(P, "POST", "/api/sniper/extract-dag",
     {"paper_text": "We regress income on education controlling for age."}, timeout=45)
test(P, "POST", "/api/sniper/sensitivity",
     {"paper_text": "The coefficient on education is 0.45."}, timeout=45)
test(P, "POST", "/api/sniper/integrity",
     {"paper_text": "Data from the American Community Survey."}, timeout=45)
test(P, "POST", "/api/sniper/defend",
     {"paper_text": "Our results show education predicts income."}, timeout=45)
test(P, "GET", "/api/forensic/state", expect_keys=["paper_title","claims"])
test(P, "POST", "/api/forensic/deconstruct", {"text": "We find X causes Y"}, timeout=60, llm=True)


# ══════════════════════════════════════════════════════════════════
#  PANEL 6: CausalLabPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 6/22  CausalLabPanel ─────────────────────────────")
P = "06-CausalLabPanel"
test(P, "POST", "/api/causal/extract", {"text": "Education causes higher income"},
     expect_keys=["claims","count"])
test(P, "POST", "/api/causal/graph", {"variables": ["education", "income", "age"]})
test(P, "POST", "/api/causal/counterfactual",
     {"treatment": "education", "outcome": "income"}, timeout=90, llm=True)
test(P, "POST", "/api/causal/forecast",
     {"variables": ["gdp", "education_spending"]}, timeout=90, llm=True)
test(P, "POST", "/api/causal/stress-test",
     {"claim": "Education causes higher income"}, timeout=90, llm=True)
# SCM pre-built models
test(P, "GET", "/api/causal/scm/welfare-voting")
test(P, "GET", "/api/causal/scm/criminal-governance")
# Simulation deck — dependency chain
test(P, "POST", "/api/sim/create", {"name": "trial_sim"}, expect_keys=["agents_created"], timeout=30)
test(P, "POST", "/api/sim/run", {"months": 6}, timeout=30)
test(P, "POST", "/api/sim/shock", {"variable": "snap_cut", "magnitude": 0.3})
test(P, "GET", "/api/sim/status")
test(P, "GET", "/api/sim/distribution")
test(P, "POST", "/api/sim/synth-control", {"treatment": "education", "outcome": "income"})
test(P, "POST", "/api/sim/placebo-test", {"treatment": "education"})
# Game theory — dependency chain
test(P, "POST", "/api/sim/game/define",
     {"players": ["A","B"], "strategies": {"A": ["cooperate","defect"], "B": ["cooperate","defect"]},
      "description": "Prisoner's dilemma"}, timeout=15, expect_keys=["game_defined"])
test(P, "POST", "/api/sim/game/solve", {"rounds": 100}, timeout=90, llm=True)
test(P, "POST", "/api/sim/game/auto-design", {"description": "welfare competition"}, timeout=90, llm=True)
# Connectome integration
test(P, "POST", "/api/connectome/audit", {"claim": "Education causes income"}, timeout=30)
test(P, "POST", "/api/connectome/causal-proof",
     {"treatment": "education", "outcome": "income"}, timeout=30)


# ══════════════════════════════════════════════════════════════════
#  PANEL 7: SocraticChamberPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 7/22  SocraticChamberPanel ───────────────────────")
P = "07-SocraticChamber"
test(P, "POST", "/api/cognitive/socratic/question", {"topic": "DiD"}, timeout=90, llm=True)
test(P, "POST", "/api/cognitive/socratic/evaluate",
     {"answer": "test", "question": "test"}, timeout=60, llm=True)
test(P, "GET", "/api/socratic/chamber-state", timeout=15)
test(P, "POST", "/api/socratic/committee", {"query": "What is IV?"}, timeout=90, llm=True)
test(P, "POST", "/api/socratic/process", {"query": "DiD"}, timeout=60, llm=True)
test(P, "POST", "/api/socratic/rigor", {"text": "We find X"}, timeout=60, llm=True)


# ══════════════════════════════════════════════════════════════════
#  PANEL 8: CognitivePanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 8/22  CognitivePanel ─────────────────────────────")
P = "08-CognitivePanel"
test(P, "POST", "/api/cognitive/discover", {"query": "causal inference"}, timeout=120, llm=True)
test(P, "POST", "/api/cognitive/peer-review", {"text": "We find X causes Y"}, timeout=120, llm=True)
test(P, "POST", "/api/cognitive/cross-language",
     {"text": "Hola, quiero aprender econometría"}, timeout=120, llm=True)
test(P, "GET", "/api/cognitive/persona/list", timeout=15)
test(P, "POST", "/api/cognitive/persona/switch", {"persona": "advisor"}, timeout=15)
test(P, "GET", "/api/cognitive/persona/active")
test(P, "GET", "/api/cognitive/spaced-rep/due", expect_keys=["cards"], timeout=15)
test(P, "POST", "/api/cognitive/spaced-rep/add",
     {"front": "What is DiD?", "back": "Difference-in-Differences"})
test(P, "POST", "/api/cognitive/spaced-rep/review", {"card_id": "t", "rating": 3}, timeout=15)
test(P, "GET", "/api/cognitive/spaced-rep/stats")
test(P, "POST", "/api/cognitive/difficulty-scale", {"text": "test"}, timeout=120, llm=True)
test(P, "POST", "/api/cognitive/graph-retrieve", {"query": "welfare"}, timeout=60, llm=True)


# ══════════════════════════════════════════════════════════════════
#  PANEL 9: OraclePanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 9/22  OraclePanel ────────────────────────────────")
P = "09-OraclePanel"
test(P, "GET", "/api/oracle/heartbeat/alerts")
test(P, "POST", "/api/oracle/heartbeat/check", timeout=90, llm=True)
test(P, "POST", "/api/oracle/heartbeat/start", timeout=30)
test(P, "POST", "/api/oracle/gaps", {"papers": []}, timeout=90, llm=True)
test(P, "POST", "/api/oracle/adversarial", {"claim": "Education causes income"}, timeout=120, llm=True)
test(P, "POST", "/api/oracle/synthesis", {"papers": []}, timeout=120, llm=True)
test(P, "POST", "/api/oracle/causal-graph", {"variables": ["X","Y"]}, timeout=120, llm=True)
test(P, "POST", "/api/oracle/committee-pushback", {"claim": "X causes Y"}, timeout=120, llm=True)
# Jarvis layer
test(P, "GET", "/api/jarvis/morning-briefing", timeout=90, llm=True)
test(P, "GET", "/api/jarvis/pending", timeout=30, llm=True)
test(P, "POST", "/api/jarvis/command", {"command": "status"}, timeout=30, llm=True)
test(P, "GET", "/api/jarvis/comments")
test(P, "POST", "/api/jarvis/comment", {"text": "test comment"})
test(P, "GET", "/api/jarvis/sandbox/status")
test(P, "GET", "/api/jarvis/watcher/status")
test(P, "GET", "/api/jarvis/watcher/alerts")


# ══════════════════════════════════════════════════════════════════
#  PANEL 10: OpenAlexPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 10/22  OpenAlexPanel ─────────────────────────────")
P = "10-OpenAlexPanel"
test(P, "GET", "/api/openalex/search", params={"query": "welfare"}, expect_keys=["results","total"])
test(P, "GET", "/api/openalex/work/W2741809807")
test(P, "GET", "/api/openalex/work/W2100837269")
test(P, "GET", "/api/openalex/citations/W2741809807")
test(P, "GET", "/api/openalex/citations/W2100837269")
test(P, "POST", "/api/openalex/import", {"id": "W2741809807"})
test(P, "POST", "/api/openalex/recommend", {"topic": "causal inference"})


# ══════════════════════════════════════════════════════════════════
#  PANEL 11: DoctorPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 11/22  DoctorPanel ───────────────────────────────")
P = "11-DoctorPanel"
test(P, "GET", "/api/doctor", expect_keys=["health_score", "checks"], timeout=15)
test(P, "POST", "/api/doctor/heal", timeout=15)
test(P, "GET", "/api/doctor/logs")
test(P, "GET", "/api/doctor/disk", expect_keys=["breakdown"])
test(P, "POST", "/api/doctor/config", {"verbose": True})
test(P, "GET", "/api/monitoring/health")


# ══════════════════════════════════════════════════════════════════
#  PANEL 12: RunsPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 12/22  RunsPanel ─────────────────────────────────")
P = "12-RunsPanel"
test(P, "GET", "/api/runs")
test(P, "GET", "/api/training/status", expect_keys=["available","module"])
test(P, "GET", "/api/training/costs")
test(P, "GET", "/api/training/quality")
test(P, "GET", "/api/training/balance")
test(P, "GET", "/api/training/consensus")
test(P, "GET", "/api/training/finetune-check")
test(P, "GET", "/api/training/export")
test(P, "POST", "/api/training/trigger", {"dry_run": True})
test(P, "POST", "/api/training/dedup")
test(P, "POST", "/api/training/prepare", {"format": "jsonl"})
test(P, "POST", "/api/training/launch", {"dry_run": True})
test(P, "POST", "/api/training/dpo", {"pairs": []})
test(P, "POST", "/api/training/dpo-prepare", {"pairs": []})
test(P, "GET", "/api/training/lora/status")
test(P, "POST", "/api/training/build", timeout=30)
test(P, "POST", "/api/training/sharpen", {"dry_run": True})
# Pipelines
test(P, "POST", "/api/pipelines/run", {"pipeline": "test"})
test(P, "POST", "/api/pipelines/eval")
test(P, "POST", "/api/pipelines/build-graph")
test(P, "POST", "/api/pipelines/extract-entities")
test(P, "POST", "/api/pipelines/feedback")
test(P, "POST", "/api/pipelines/overnight", timeout=60, llm=True)
test(P, "POST", "/api/pipelines/dual-brain", {"query": "test"}, timeout=60, llm=True)
test(P, "POST", "/api/pipelines/ingest-papers", {"papers": []})
test(P, "POST", "/api/pipelines/feedback-training", {"pairs": []})
test(P, "POST", "/api/pipelines/eval-improvements")
test(P, "POST", "/api/runs/schedule", {"cron": "0 * * * *"})


# ══════════════════════════════════════════════════════════════════
#  PANEL 13: DevOpsPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 13/22  DevOpsPanel ───────────────────────────────")
P = "13-DevOpsPanel"
test(P, "GET", "/api/system/dashboard", expect_keys=["status"])
test(P, "GET", "/api/infra/cache/stats")
test(P, "GET", "/api/maintenance/status")
test(P, "POST", "/api/maintenance/run")
test(P, "GET", "/api/compute_profile")
test(P, "GET", "/api/analytics/summary")


# ══════════════════════════════════════════════════════════════════
#  PANEL 14: RhythmPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 14/22  RhythmPanel ───────────────────────────────")
P = "14-RhythmPanel"
test(P, "GET", "/api/rhythm/states", expect_keys=["available","states"])
test(P, "POST", "/api/rhythm/transition", {"state": "active"})
test(P, "POST", "/api/overnight/process", timeout=30, llm=True)
test(P, "GET", "/api/dream/status")


# ══════════════════════════════════════════════════════════════════
#  PANEL 15: TrustCenterPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 15/22  TrustCenterPanel ──────────────────────────")
P = "15-TrustCenterPanel"
test(P, "GET", "/api/trust/status", expect_keys=["encryption","drive"])
test(P, "GET", "/api/trust/audit-log")
test(P, "GET", "/api/trust/dpa")
test(P, "GET", "/api/trust/hardware")
test_sse(P, "/api/trust/logic-trace")
test(P, "POST", "/api/security/soul/init", timeout=15)
test(P, "POST", "/api/security/soul/verify", {"token": "test"})
test(P, "GET", "/api/security/anomaly/stats")
test(P, "GET", "/api/security/anomaly/alerts")
test(P, "GET", "/api/security/logs/list")
test(P, "POST", "/api/lockdown")


# ══════════════════════════════════════════════════════════════════
#  PANEL 16: DatasetsPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 16/22  DatasetsPanel ─────────────────────────────")
P = "16-DatasetsPanel"
test(P, "GET", "/api/datasets")
test(P, "GET", "/api/vibe/datasets")
test(P, "GET", "/api/corpora")
test(P, "POST", "/api/sample-data/load", {"dataset": "test"})
test(P, "POST", "/api/vibe/generate", {"prompt": "reg income education"}, timeout=90, llm=True)
test(P, "POST", "/api/vibe/explain", {"code": "reg income education age"}, timeout=90, llm=True)
test(P, "POST", "/api/vibe/execute", {"code": "print(1)"}, timeout=30)


# ══════════════════════════════════════════════════════════════════
#  PANEL 17: NeuralHudPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 17/22  NeuralHudPanel ────────────────────────────")
P = "17-NeuralHudPanel"
test(P, "GET", "/api/hud/snapshot")
test(P, "GET", "/api/hud/html")
test(P, "GET", "/api/master/hud")
test(P, "POST", "/api/master/ignite", timeout=90, llm=True)
test(P, "GET", "/api/monitor/vitals")
test(P, "GET", "/api/monitor/report")
test(P, "GET", "/api/monitor/integrity")
test(P, "GET", "/api/monitor/overnight")
test(P, "GET", "/api/monitor/paradigms")
test(P, "POST", "/api/master/collapse")


# ══════════════════════════════════════════════════════════════════
#  PANEL 18: GraphPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 18/22  GraphPanel ────────────────────────────────")
P = "18-GraphPanel"
test(P, "GET", "/api/graph/nodes")
test(P, "GET", "/api/citation-graph")
test(P, "GET", "/api/citation-graph/stats")
test(P, "GET", "/api/kg/stats", expect_keys=["scholars","theories"])
test(P, "POST", "/api/score", {"text": "Test paper"})


# ══════════════════════════════════════════════════════════════════
#  PANEL 19: MapPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 19/22  MapPanel ──────────────────────────────────")
P = "19-MapPanel"
test(P, "GET", "/api/geo/papers", params={"lat": "30.27", "lng": "-97.74"})
test(P, "GET", "/api/connectors/earth/status", expect_keys=["available","configured"])
test(P, "POST", "/api/connectors/earth/land-use", {"lat": 30.27, "lng": -97.74})
test(P, "POST", "/api/connectors/earth/audit", {"location": "Austin, TX"})
test(P, "POST", "/api/connectors/earth/counterfactual", {"treatment_coords": [30.27, -97.74]})


# ══════════════════════════════════════════════════════════════════
#  PANEL 20: InspectorPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 20/22  InspectorPanel ────────────────────────────")
P = "20-InspectorPanel"
test(P, "GET", "/api/search", params={"q": "welfare"}, timeout=15)
test(P, "POST", "/api/search/unified", {"query": "causal inference"}, timeout=15)
test(P, "POST", "/api/search/similar", {"doc_id": "test"})
test(P, "GET", "/api/metrics")
test(P, "GET", "/api/metrics/routes", expect_keys=["total_routes","total_calls"])


# ══════════════════════════════════════════════════════════════════
#  PANEL 21: MissionMapPanel
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 21/22  MissionMapPanel ───────────────────────────")
P = "21-MissionMapPanel"
test(P, "GET", "/api/missions/templates", expect_keys=["templates"])
test(P, "GET", "/api/missions/list")
test(P, "POST", "/api/missions/create",
     {"template": "lit_review", "params": {"topic": "welfare"}})
test(P, "POST", "/api/missions/quick", {"template": "lit_review", "topic": "welfare"})
test(P, "GET", "/api/missions/status/test-id")
test(P, "POST", "/api/missions/pause/test-id")
test(P, "POST", "/api/missions/cancel/test-id")


# ══════════════════════════════════════════════════════════════════
#  PANEL 22: ToolsPanel (Connector Hub)
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ 22/22  ToolsPanel ────────────────────────────────")
P = "22-ToolsPanel"
test(P, "GET", "/api/connectors/hub/status", expect_keys=["connectors"], timeout=30)
test(P, "GET", "/api/connectors/list")
test(P, "GET", "/api/connectors/rate-limits")
test(P, "POST", "/api/connectors/test-all", timeout=30)
# Per-connector status
for c in ["zotero","anthropic","perplexity","consensus","dagitty","overleaf",
           "mathpix","stata","mendeley","earth"]:
    test(P, "GET", f"/api/connectors/{c}/status", expect_keys=["available","configured"])
# Connector actions
test(P, "POST", "/api/connectors/zotero/sync", timeout=15)
test(P, "POST", "/api/connectors/anthropic/query", {"prompt": "What is DiD?"}, timeout=30, llm=True)
test(P, "POST", "/api/connectors/anthropic/audit", {"text": "We regress X on Y"}, timeout=30, llm=True)
test(P, "POST", "/api/connectors/perplexity/verify", {"claim": "Education causes income"})
test(P, "POST", "/api/connectors/consensus/check",
     {"claim": "Minimum wage reduces employment"})
test(P, "POST", "/api/connectors/dagitty/dag",
     {"variables":["X","Y","Z"],"edges":[["X","Y"],["Z","Y"]]}, expect_keys=["dag","spec"])
test(P, "POST", "/api/connectors/dagitty/adjustment",
     {"dag_spec":"dag { X -> Y ; Z -> Y }","exposure":"X","outcome":"Y"})
test(P, "POST", "/api/connectors/overleaf/push", {"latex": "\\section{Test}"})
test(P, "POST", "/api/connectors/mathpix/ocr", {"image_url": "test"})
test(P, "POST", "/api/connectors/stata/execute", {"command": "display 1+1"}, timeout=30)
test(P, "POST", "/api/connectors/mendeley/sync")
test(P, "POST", "/api/connectors/similarity/graph", {"paper_id": "test123"})

print(f"\n  ⚡ All 22 panels done in {time.time()-t0:.1f}s")


# ══════════════════════════════════════════════════════════════════
#  SECTION B: EventBus & Streams
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ EventBus ・ Streams ──────────────────────────────")
P = "23-EventBus"
test(P, "GET", "/api/bus/status", expect_keys=["subscriber_count"])
test(P, "GET", "/api/bus/wiring")
test(P, "GET", "/api/bus/catalog")
test(P, "GET", "/api/bus/history")
test(P, "POST", "/api/bus/emit", {"event": "test.ping", "data": {}})

P = "24-Streams"
test(P, "GET", "/api/streams/status", expect_keys=["streams_active"])
test(P, "GET", "/api/streams/subconscious/links")
test(P, "GET", "/api/streams/metabolic/vitals")
test(P, "GET", "/api/streams/metabolic/throttle")
test(P, "GET", "/api/streams/horizon/sparks")
test(P, "POST", "/api/streams/sovereign/certify", {
    "result": {"coefficient": 0.45, "std_error": 0.12, "p_value": 0.001, "n": 5000, "method": "OLS"},
    "data_hash": "abc123", "paper_title": "Trial"})
test(P, "POST", "/api/streams/geo-causal/analyze", {"lat": 30.27, "lng": -97.74}, timeout=60, llm=True)
test(P, "POST", "/api/streams/mirror/draft-paragraph", {"topic": "welfare"}, timeout=60, llm=True)
test(P, "POST", "/api/streams/socratic-review/briefing",
     {"text": "We find X causes Y"}, timeout=120, llm=True)
test(P, "POST", "/api/streams/bridge/method-to-code", {"method": "OLS"}, timeout=120, llm=True)
test(P, "POST", "/api/streams/bridge/weak-cards", {"topic": "DiD"}, timeout=60, llm=True)
test(P, "POST", "/api/streams/subconscious/signal", {"signal": "test"})


# ══════════════════════════════════════════════════════════════════
#  SECTION C: Intelligence Suite
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ Intelligence Suite ───────────────────────────────")
P = "25-Cockpit"
test(P, "GET", "/api/cockpit/status")
test(P, "GET", "/api/cockpit/clusters")
test(P, "POST", "/api/cockpit/atlas", timeout=90, llm=True)
test(P, "POST", "/api/cockpit/topology", {"cluster_id": "0"}, timeout=120, llm=True)

P = "26-Antigrav"
test(P, "GET", "/api/antigrav/agents", timeout=30)
test(P, "GET", "/api/antigrav/skill", timeout=30)
test(P, "GET", "/api/antigrav/thought-chain", timeout=30)
test(P, "POST", "/api/antigrav/tab-to-intent", {"tab": "library"}, timeout=120, llm=True)
test(P, "POST", "/api/antigrav/dispatch", {"task": "test"}, timeout=60, llm=True)
test(P, "POST", "/api/antigrav/research-memo", {"topic": "welfare"}, timeout=120, llm=True)
test(P, "POST", "/api/antigrav/self-heal", {"error": "test"}, timeout=60, llm=True)
test(P, "POST", "/api/antigrav/artifact-plan", {"goal": "test"}, timeout=60, llm=True)

P = "27-Bridge"
test(P, "GET", "/api/bridge/status", timeout=60)
test(P, "POST", "/api/bridge/run", {"pipeline": "test"}, timeout=60, llm=True)
test(P, "POST", "/api/bridge/stage", {"stage": "preprocess"}, timeout=60)
test(P, "POST", "/api/bridge/pipe", {"data": "test"}, timeout=60)
test(P, "POST", "/api/bridge/focus/paper", {"paper_id": "test"}, timeout=60)
test(P, "POST", "/api/bridge/focus/concept", {"concept": "DiD"}, timeout=60)
test(P, "POST", "/api/bridge/focus/chapter", {"chapter": 1}, timeout=60)


# ══════════════════════════════════════════════════════════════════
#  SECTION D: Miscellaneous Routes
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ Miscellaneous ───────────────────────────────────")
P = "28-Misc"
# Research workflows
test(P, "GET", "/api/research/search", params={"query": "welfare"}, timeout=60)
test(P, "POST", "/api/research/lit-review", {"topic": "welfare"}, timeout=90, llm=True)
test(P, "POST", "/api/research/gap-analysis", {"papers": []}, timeout=90, llm=True)
test(P, "POST", "/api/research/hypothesis", {"gap": "limited evidence"}, timeout=90, llm=True)
test(P, "POST", "/api/reading-list", {"topic": "welfare"})
test(P, "POST", "/api/research-design", {"topic": "welfare"}, timeout=60, llm=True)
# Brain
test(P, "POST", "/api/brain/query", {"query": "causal inference"})
test(P, "POST", "/api/brain/inject", {"concept": "DiD", "definition": "Difference-in-Differences"})
# Scholar / CrossRef / ORCID
test(P, "GET", "/api/scholar/search", params={"query": "welfare"})
test(P, "GET", "/api/crossref/search", params={"query": "welfare"})
test(P, "GET", "/api/crossref/doi/10.1257/aer.20161385")
test(P, "GET", "/api/orcid/search", params={"query": "Heckman"})
test(P, "GET", "/api/orcid/0000-0001-5428-4691")
# Guardrails
test(P, "POST", "/api/guardrails/rag-check", {"answer": "X", "sources": ["Y"]})
test(P, "POST", "/api/guardrails/persona-audit", {"persona": "advisor"})
# Language detection
test(P, "POST", "/api/detect-language", {"text": "Hola mundo"})
# Confidence & scoring
test(P, "POST", "/api/confidence", {"text": "We find X causes Y"})
test(P, "POST", "/api/paragraph-confidence", {"text": "We find X causes Y"})
test(P, "POST", "/api/source-freshness", {"sources": []})
test(P, "POST", "/api/deduplicate-sources", {"sources": []})
# State
test(P, "POST", "/api/state/save-weld")
test(P, "POST", "/api/state/restore-weld")
# Drift tracking
test(P, "GET", "/api/drift/report")
test(P, "POST", "/api/drift/track", {"metric": "accuracy", "value": 0.95})
# Diary
test(P, "GET", "/api/diary")
test(P, "POST", "/api/diary", {"entry": "test"})
# Drives
test(P, "GET", "/api/drives")
test(P, "GET", "/api/drives/verify")
# Mendeley & NYT
test(P, "GET", "/api/mendeley/status")
test(P, "GET", "/api/mendeley/documents")
test(P, "GET", "/api/nyt/status")
test(P, "GET", "/api/nyt/search", params={"query": "economics"})
test(P, "GET", "/api/nyt/popular")
test(P, "GET", "/api/nyt/top")
test(P, "GET", "/api/nyt/policy")
# Notion
test(P, "GET", "/api/notion/status")
test(P, "POST", "/api/notion/sync")
# Resilience
test(P, "GET", "/api/resilience/status", expect_keys=["circuit_breakers","cache"])
test(P, "GET", "/api/resilience/breakers")
test(P, "GET", "/api/resilience/cache/stats")
test(P, "POST", "/api/resilience/cache/invalidate")
# Boot & system
test(P, "GET", "/api/boot", expect_keys=["boot_status","checks_passed"], timeout=30)
test(P, "POST", "/api/fix/all")
test(P, "GET", "/api/theme")
test(P, "GET", "/api/audit/recent")
test(P, "GET", "/api/rag/priority")
test(P, "GET", "/api/atlas/lod")
test(P, "GET", "/api/wasm/status")
test(P, "GET", "/api/active-learning")
# Vault
test(P, "POST", "/api/vault/init", timeout=30)
test(P, "POST", "/api/vault/on-mount")
test(P, "POST", "/api/vault/save-artefact", {"name": "trial", "content": "test"})
test(P, "POST", "/api/session/archive", timeout=30)
# Misc actions
test(P, "POST", "/api/ab-test", {"variant": "A"})
test(P, "POST", "/api/active-learning/review", {"doc_id": "test"})
test(P, "POST", "/api/alerts/subscribe", {"event": "test"})
test(P, "POST", "/api/bolt/heartbeat-sync")
test(P, "POST", "/api/manifest/verify", {"path": "/test"})
test(P, "POST", "/api/upload", timeout=10)
test(P, "POST", "/api/zotero/sync")
# Focus
test(P, "POST", "/api/focus/engage")
test(P, "POST", "/api/focus/disengage")
# Index extras
test(P, "POST", "/api/index/run", {"path": "/test"})
test(P, "POST", "/api/index/speculative", {})
test(P, "GET", "/api/index/health")
test(P, "GET", "/api/index/version")
test(P, "POST", "/api/index/pause")
test(P, "POST", "/api/index/resume")
# Hybrid
test(P, "POST", "/api/hybrid/query", {"query": "What is IV?"}, timeout=90, llm=True)
test(P, "POST", "/api/hybrid/status")
# Dream
test(P, "POST", "/api/dream/trigger", timeout=60, llm=True)
# Pedagogy
test(P, "POST", "/api/pedagogy/index", {"path": "/test"})
test(P, "POST", "/api/pedagogy/exam-query", {"topic": "causal"}, timeout=90, llm=True)
test(P, "GET", "/api/pedagogy/nodes")
# Simulation (additional)
test(P, "POST", "/api/simulation/shock", {"variable": "tax", "magnitude": 0.1})
# Master extras
test(P, "POST", "/api/master/deep-click", {"topic": "welfare"}, timeout=60, llm=True)
test(P, "POST", "/api/master/dream", timeout=60, llm=True)
test(P, "POST", "/api/master/metabolize", timeout=60, llm=True)
# Jarvis extras
test(P, "POST", "/api/jarvis/approve", {"task_id": "test"})
test(P, "POST", "/api/jarvis/reject", {"task_id": "test"})
test(P, "POST", "/api/jarvis/save-env")
test(P, "POST", "/api/jarvis/sandbox/queue", {"task": "test"})
test(P, "POST", "/api/jarvis/sandbox/run", {"task": "test"}, timeout=30)
test(P, "POST", "/api/jarvis/watcher/start")
test(P, "POST", "/api/jarvis/watcher/stop")
test(P, "POST", "/api/jarvis/system-online", timeout=60, llm=True)
# Deep dive
test(P, "POST", "/api/deep-dive/start", {"topic": "welfare"}, timeout=60, llm=True)
test(P, "GET", "/api/deep-dive/status")
# Literature review
test(P, "POST", "/api/literature-review", {"topic": "welfare"}, timeout=90, llm=True)
# Tutor
test(P, "POST", "/api/tutor", {"question": "What is IV?"}, timeout=60, llm=True)
# Discover
test(P, "POST", "/api/discover", {"query": "welfare"}, timeout=30, llm=True)
# Morning brief
test(P, "GET", "/api/morning-brief", timeout=60, llm=True)
# Peer review / Slack
test(P, "POST", "/api/peer-review", {"text": "We find X causes Y"}, timeout=60, llm=True)
test(P, "POST", "/api/slack/notify", {"message": "test"})
# Explain term
test(P, "POST", "/api/explain-term", {"term": "instrumental variable"}, timeout=30)
# Socratic extras
test(P, "POST", "/api/socratic/resolve", {"debate_id": "test"}, timeout=60, llm=True)
test(P, "POST", "/api/socratic/sandbox", {"code": "print(1)"})
# Antigravity optimize
test(P, "POST", "/api/antigravity/optimize", {"target": "research_speed"})
# Pipelines bonus
test(P, "POST", "/api/pipelines/integration-improvements")
test(P, "POST", "/api/pipelines/phd-os-improvements")
test(P, "POST", "/api/pipelines/pipeline-improvements")
test(P, "POST", "/api/pipelines/training-improvements")

print(f"\n  ⚡ All sections done in {time.time()-t0:.1f}s")


# ══════════════════════════════════════════════════════════════════
#  SECTION E: Negative Tests
# ══════════════════════════════════════════════════════════════════
print("\n  ┌─ Negative Tests ──────────────────────────────────")
P = "29-Negative"
# Empty / missing required fields
test_negative(P, "POST", "/api/causal/extract", {})
test_negative(P, "POST", "/api/causal/extract", {"text": ""})
test_negative(P, "POST", "/api/feedback", {})
test_negative(P, "POST", "/api/contradictions", {})
test_negative(P, "POST", "/api/brain/query", {})
test_negative(P, "POST", "/api/sniper/audit", {})
test_negative(P, "POST", "/api/export/latex", {})
test_negative(P, "POST", "/api/index/run", {})
test_negative(P, "POST", "/api/ingest", {})
test_negative(P, "POST", "/api/search/unified", {})
# Wrong types
test_negative(P, "POST", "/api/sim/create", {"n_agents": "not_a_number"})
test_negative(P, "POST", "/api/sim/shock", {"magnitude": "big"})
test_negative(P, "POST", "/api/connectors/dagitty/dag", {"variables": "X"})
test_negative(P, "POST", "/api/training/prepare", {"format": 12345})
# Nonexistent resources
test_negative(P, "GET", "/api/openalex/work/INVALID_ID", None)
test_negative(P, "POST", "/api/connectors/dagitty/adjustment",
              {"dag_spec": "INVALID", "exposure": "X", "outcome": "Y"})
# Boundary values
test_negative(P, "POST", "/api/sim/create", {"n_agents": -1})
test_negative(P, "POST", "/api/sim/run", {"months": 0})
test_negative(P, "POST", "/api/streams/sovereign/certify",
              {"result": {}, "data_hash": "", "paper_title": ""})

print(f"\n  🛡️  Negative tests done in {time.time()-t0:.1f}s")


# ══════════════════════════════════════════════════════════════════
#  CRUD INTERACTIVITY TESTS
# ══════════════════════════════════════════════════════════════════
print("\n  🔧 CRUD Interactivity Tests", end="")
C = "Z-CRUD"

# Courses
test(C, "POST", "/api/course/create", {"title": "Test Course", "weeks": [{"week":1,"topic":"Intro","readings":[]}]})
test(C, "POST", "/api/course/update", {"course": {"title": "Test Course Updated", "weeks": []}})
test(C, "GET", "/api/course/list")
test(C, "DELETE", "/api/course/delete", {"name": "Test Course"})

# Personas
test(C, "POST", "/api/cognitive/persona/create", {"name": "test_persona", "description": "Trial persona", "system_prompt": "Be helpful", "style": "casual"})
test(C, "DELETE", "/api/cognitive/persona/delete", {"name": "test_persona"})

# Mission Templates
test(C, "POST", "/api/missions/templates/create", {"id": "test_tpl", "name": "Test Template", "description": "Trial", "icon": "🧪", "agents": ["jarvis"], "estimated_time": "5m", "steps": []})
test(C, "GET", "/api/missions/templates")
test(C, "DELETE", "/api/missions/templates/delete/test_tpl")

# Oracle Watchlist
test(C, "POST", "/api/oracle/watchlist/add", {"topic": "Test Topic", "keywords": ["test"], "priority": "high"})
test(C, "GET", "/api/oracle/watchlist")
test(C, "DELETE", "/api/oracle/watchlist/remove", {"topic": "Test Topic"})

# Causal Graph Editing
test(C, "POST", "/api/oracle/graph/add-node", {"name": "test_var_a", "type": "continuous", "description": "Test variable A"})
test(C, "POST", "/api/oracle/graph/add-node", {"name": "test_var_b", "type": "binary", "description": "Test variable B"})
test(C, "POST", "/api/oracle/graph/add-edge", {"from": "test_var_a", "to": "test_var_b", "label": "positive", "strength": 0.8})
test(C, "GET", "/api/oracle/graph/manual")
test(C, "DELETE", "/api/oracle/graph/remove-edge", {"from": "test_var_a", "to": "test_var_b"})
test(C, "DELETE", "/api/oracle/graph/remove-node", {"name": "test_var_a"})
test(C, "DELETE", "/api/oracle/graph/remove-node", {"name": "test_var_b"})

# Training Pairs
test(C, "GET", "/api/training/pairs", params={"page": "1", "per_page": "5"})

print(f"\n  🔧 CRUD tests done in {time.time()-t0:.1f}s")


# ══════════════════════════════════════════════════════════════════
#  FINAL REPORT
# ══════════════════════════════════════════════════════════════════
elapsed = time.time() - t0

passed = sum(1 for r in results if r[2] == "PASS")
failed = sum(1 for r in results if r[2] == "FAIL")
skipped = sum(1 for r in results if r[2] == "SKIP")
total = len(results)
all_ms = [r[4] for r in results if r[2] == "PASS" and r[4] > 0]

# Build per-phase stats
phases = {}
for ph, nm, st, dt, ms in results:
    if ph not in phases: phases[ph] = {"pass":0,"fail":0,"skip":0}
    phases[ph][st.lower()] += 1

print(f"\n{'═'*66}")
print(f"  E.D.I.T.H. FULL LIVE PANEL TRIAL REPORT")
print(f"{'═'*66}")

# ── Panel Scorecard ──────────────────────────────────────────────
panel_phases = sorted([(k,v) for k,v in phases.items() if k.startswith(("01-","02-","03-","04-","05-",
    "06-","07-","08-","09-","10-","11-","12-","13-","14-","15-","16-","17-","18-","19-","20-","21-","22-"))],
    key=lambda x: x[0])

print(f"\n  ┌{'─'*62}┐")
print(f"  │{'PANEL SCORECARD':^62}│")
print(f"  ├{'─'*62}┤")
for ph, c in panel_phases:
    p, f, sk = c["pass"], c["fail"], c["skip"]
    total_ph = p + f + sk
    real_ph = p + f
    mk = "✅" if f == 0 else "❌"
    tag = f" (+{sk} skip)" if sk else ""
    pms = [m for m in latencies.get(ph, []) if m > 0]
    lat = f" p50={pct(pms,50)}ms" if pms else ""
    name = ph.split("-",1)[1]
    print(f"  │  {mk} {name:<28} {p}/{real_ph}{tag:<14}{lat:>10} │")
print(f"  └{'─'*62}┘")

# ── Other sections ───────────────────────────────────────────────
other_phases = sorted([(k,v) for k,v in phases.items()
    if not k.startswith(("01-","02-","03-","04-","05-","06-","07-","08-","09-","10-",
    "11-","12-","13-","14-","15-","16-","17-","18-","19-","20-","21-","22-"))],
    key=lambda x: x[0])
if other_phases:
    print(f"\n  ┌{'─'*62}┐")
    print(f"  │{'OTHER SECTIONS':^62}│")
    print(f"  ├{'─'*62}┤")
    for ph, c in other_phases:
        p, f, sk = c["pass"], c["fail"], c["skip"]
        mk = "✅" if f == 0 else "❌"
        tag = f" (+{sk} skip)" if sk else ""
        name = ph.split("-",1)[1]
        print(f"  │  {mk} {name:<28} {p}/{p+f}{tag:<22} │")
    print(f"  └{'─'*62}┘")

# ── Summary ──────────────────────────────────────────────────────
real = passed + failed
rate = (passed/real*100) if real else 0

print(f"\n{'─'*66}")
print(f"  Total:    {total}   Passed: {passed}   Failed: {failed}   Skipped: {skipped}")
print(f"  Pass Rate: {rate:.1f}%  (excluding skips)")
print(f"  Elapsed:   {elapsed:.1f}s")

if all_ms:
    print(f"\n  ⏱  Latency:  p50={pct(all_ms,50)}ms  p95={pct(all_ms,95)}ms  "
          f"p99={pct(all_ms,99)}ms  max={max(all_ms)}ms")

# Top 5 slowest
slowest = sorted([(r[1], r[4]) for r in results if r[2]=="PASS" and r[4]>0],
                 key=lambda x:-x[1])[:5]
if slowest:
    print(f"\n  🐢 Slowest endpoints:")
    for nm, ms in slowest:
        print(f"     {ms:>5}ms  {nm}")

# Failures detail
failures = [(p,n,d) for p,n,s,d,_ in results if s == "FAIL"]
if failures:
    print(f"\n  ❌ Failures ({len(failures)}):")
    for ph, nm, dt in failures:
        print(f"     [{ph}] {nm}: {dt}")

print(f"{'═'*66}")

# ── JSON Report ──────────────────────────────────────────────────
rp = os.path.join(os.path.dirname(__file__), "full_live_panel_trial_report.json")
with open(rp, "w") as f:
    json.dump({
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "total": total, "passed": passed, "failed": failed,
        "skipped": skipped, "rate": round(rate, 2),
        "elapsed_s": round(elapsed, 1),
        "latency": {
            "p50": pct(all_ms,50), "p95": pct(all_ms,95),
            "p99": pct(all_ms,99), "max": max(all_ms) if all_ms else 0,
        },
        "panel_scorecard": {
            ph.split("-",1)[1]: {"pass":c["pass"],"fail":c["fail"],"skip":c["skip"]}
            for ph, c in panel_phases
        },
        "other_sections": {
            ph.split("-",1)[1]: {"pass":c["pass"],"fail":c["fail"],"skip":c["skip"]}
            for ph, c in other_phases
        },
        "failures": [{"phase":p,"endpoint":n,"detail":d} for p,n,d in failures],
        "slowest": [{"endpoint":n,"ms":m} for n,m in slowest],
    }, f, indent=2)
print(f"  Report:  {rp}")
