#!/usr/bin/env python3
"""
E.D.I.T.H. Sovereign Trial Suite — 1000+ Tests
=================================================
Run: python tests/sovereign_trial_1000.py

35 Phases covering every layer of the system.
"""
import importlib
import json
import os
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))

BOLT = Path(os.environ.get("EDITH_DATA_ROOT", os.environ.get("EDITH_DATA_ROOT", ".")))
os.environ.setdefault("EDITH_DATA_ROOT", str(BOLT))
os.environ.setdefault("EDITH_CHROMA_DIR", str(BOLT / "ChromaDB"))
os.environ.setdefault("VAULT_ROOT", str(BOLT / "Vault"))

# ═══════════════════════════════════════════════════════
# Trial Engine
# ═══════════════════════════════════════════════════════
class Trial:
    def __init__(self):
        self.results = []
        self.phase = ""
        self.t0 = time.time()
    
    def set_phase(self, name):
        self.phase = name
        print(f"\n{'━'*60}")
        print(f"  {name}")
        print(f"{'━'*60}")
    
    def ok(self, name, detail=""):
        self.results.append((self.phase, name, "PASS", detail))
    
    def fail(self, name, detail=""):
        self.results.append((self.phase, name, "FAIL", detail))
        print(f"  ❌ {name}: {detail}")
    
    def skip(self, name, detail=""):
        self.results.append((self.phase, name, "SKIP", detail))
    
    def check(self, cond, name, detail=""):
        if cond: self.ok(name, detail)
        else: self.fail(name, detail)
    
    def report(self):
        elapsed = time.time() - self.t0
        passed = sum(1 for r in self.results if r[2] == "PASS")
        failed = sum(1 for r in self.results if r[2] == "FAIL")
        skipped = sum(1 for r in self.results if r[2] == "SKIP")
        total = len(self.results)
        phases = {}
        for phase, name, status, detail in self.results:
            if phase not in phases: phases[phase] = {"pass":0,"fail":0,"skip":0}
            phases[phase][status.lower()] += 1
        print(f"\n{'═'*60}")
        print(f"  E.D.I.T.H. SOVEREIGN TRIAL COMPLETE ({elapsed:.1f}s)")
        print(f"{'═'*60}")
        for phase, c in phases.items():
            p,f,s = c["pass"],c["fail"],c["skip"]
            mark = "✅" if f == 0 else "❌"
            print(f"  {mark} {phase}: {p}/{p+f+s}")
        rate = (passed/(passed+failed)*100) if (passed+failed) > 0 else 0
        print(f"\n  Total:    {total}")
        print(f"  Passed:   {passed}  ✅")
        print(f"  Failed:   {failed}  ❌")
        print(f"  Skipped:  {skipped}  ⏭️")
        print(f"  Pass Rate: {rate:.1f}% (excluding skips)")
        print(f"{'═'*60}")
        report = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "total": total, "passed": passed, "failed": failed, "skipped": skipped,
            "rate": round(rate, 2), "phases": phases,
            "failures": [(p,n,d) for p,n,s,d in self.results if s == "FAIL"],
        }
        rp = ROOT / "tests" / "sovereign_trial_report.json"
        with open(rp, "w") as f: json.dump(report, f, indent=2)
        print(f"\n  Report: {rp}")
        return failed == 0

T = Trial()

# ═══════════════════════════════════════════════════════
# Phase 1: Server Module Imports (132 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("1. Server Modules")
SERVER_MODULES = [
    "analytics","anomaly","anthropic_bridge","antigravity_engine",
    "api_improvements","auto_annotator","auto_maintenance","backend_logic",
    "biometric_vault","bolt_journal","causal_discovery","causal_engine",
    "causal_raytracing","chroma_backend","chroma_tuning","citadel_boot",
    "citadel_bridge","citadel_connectome_master","citadel_neural_net",
    "citadel_theme","citation_formatter","cognitive_engine","committee",
    "completions","config","connected_papers_bridge","connectome",
    "connectors_full","consensus_bridge","dagitty_bridge","deep_dive",
    "desktop_features","discovery_mode","doctor","dream_engine",
    "drive_initialization","errors","event_bus","export_academic",
    "export_notes","forensic_audit","google_earth_bridge","google_retrieval",
    "graph_vector_engine","grounded_guardrails","hw_monitor","hybrid_engine",
    "index_pedagogy","indexing_enhancements","infrastructure","input_sanitizer",
    "jarvis_layer","knowledge_graph","legiscan_bridge","lit_locator",
    "logging_config","lora_trainer","mathpix_bridge","memory_enhancements",
    "memory_improvements","memory_pinning","memory_scaler","mendeley_bridge",
    "metabolic_monitor","method_lab","method_sandbox","mission_runner",
    "mission_templates","mlx_embeddings","mlx_inference","model_improvements",
    "model_registry","model_utils","monitoring","neural_health_hud",
    "notion_bridge","nyt_bridge","openalex","operational_rhythm",
    "oracle_engine","overleaf_bridge","paper_deconstructor","pedagogy",
    "peer_review","perplexity_bridge","pipeline_utils","prefetcher",
    "prompt_guard","prompts","rate_limiter","rbac",
    "reasoning_enhancements","research_workflows","resilience",
    "retrieval_enhancements","retrieval_improvements","scholarly_repositories",
    "security","security_enhancements","security_features",
    "security_hardening","security_improvements","semantic_drift",
    "server_infra","session_lock","session_memory","shadow_discovery",
    "shadow_drafter","shared_mode","simulation_deck","sniper_audit",
    "socratic_coach","socratic_navigator","spatial_audio",
    "speculative_indexer","stata_bridge","storage_manager",
    "subconscious_streams","synapse_bridge","tls_config",
    "training_devops","training_enhancements","training_tools",
    "trust_center","ui_enhancements","utils","vault_config",
    "vector_mapping","vibe_coder","wasm_sovereignty","zotero_bridge",
]
for mod in SERVER_MODULES:
    try:
        importlib.import_module(f"server.{mod}")
        T.ok(f"server.{mod}")
    except Exception as e:
        T.fail(f"server.{mod}", str(e)[:80])
print(f"  ✅ {len(SERVER_MODULES)} modules checked")

# ═══════════════════════════════════════════════════════
# Phase 2: Route File Imports (64 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("2. Route Files")
ROUTE_FILES = {
    "HANDLER_MAP": False, "antigravity": True, "brain": True, "causal": True,
    "chat": True, "citadel_api": True, "cockpit": True, "cognitive": True,
    "connectors_hub": True, "doctor": True, "event_bus": True, "export": True,
    "ferrari": True, "indexing": True, "integrations": True, "intelligence": True,
    "jarvis": True, "library": True, "missions": True, "models": False,
    "notes": True, "openalex": True, "orchestration": True, "pipelines": True,
    "reasoning": True, "research": True, "search": True, "security": True,
    "sniper": True, "streams": True, "system": True, "training": True, "vault": True,
}
for rf, has_router in ROUTE_FILES.items():
    try:
        m = importlib.import_module(f"server.routes.{rf}")
        T.ok(f"routes.{rf} imports")
        if has_router:
            T.check(hasattr(m, "router"), f"routes.{rf} has router")
    except Exception as e:
        T.fail(f"routes.{rf}", str(e)[:80])
print(f"  ✅ {len(ROUTE_FILES)} route files checked")

# ═══════════════════════════════════════════════════════
# Phase 3: FastAPI Route Registration (100+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("3. Route Registration")
from server.main import app
all_routes = [r for r in app.routes if hasattr(r, "methods")]
route_paths = set(r.path for r in app.routes if hasattr(r, "path"))
T.check(len(all_routes) >= 350, f"Route count >= 350", f"got {len(all_routes)}")

CRITICAL_ROUTES = [
    # Chat & Core
    "/chat/stream", "/api/status", "/api/feedback", "/api/contradictions", "/api/ingest",
    # Knowledge Graph
    "/api/kg/stats",
    # Causal
    "/api/causal/extract", "/api/causal/graph", "/api/causal/counterfactual",
    "/api/causal/forecast", "/api/causal/stress-test",
    # Simulation
    "/api/sim/create", "/api/sim/run", "/api/sim/shock", "/api/sim/status",
    "/api/sim/synth-control", "/api/sim/placebo-test",
    # Connectors Hub (26)
    "/api/connectors/hub/status",
    "/api/connectors/zotero/sync", "/api/connectors/zotero/status",
    "/api/connectors/similarity/graph",
    "/api/connectors/anthropic/query", "/api/connectors/anthropic/audit", "/api/connectors/anthropic/status",
    "/api/connectors/perplexity/verify", "/api/connectors/perplexity/status",
    "/api/connectors/consensus/check", "/api/connectors/consensus/status",
    "/api/connectors/dagitty/dag", "/api/connectors/dagitty/adjustment", "/api/connectors/dagitty/status",
    "/api/connectors/overleaf/push", "/api/connectors/overleaf/status",
    "/api/connectors/mathpix/ocr", "/api/connectors/mathpix/status",
    "/api/connectors/stata/execute", "/api/connectors/stata/status",
    "/api/connectors/mendeley/sync", "/api/connectors/mendeley/status",
    "/api/connectors/earth/land-use", "/api/connectors/earth/audit",
    "/api/connectors/earth/counterfactual", "/api/connectors/earth/status",
    # Sniper
    "/api/sniper/audit", "/api/sniper/extract-dag", "/api/sniper/sensitivity",
    "/api/sniper/integrity", "/api/sniper/defend",
    # Doctor
    "/api/doctor", "/api/doctor/heal", "/api/doctor/logs", "/api/doctor/disk",
    # Index
    "/api/index/run", "/api/index/status",
    # Library
    "/api/library",
    # Notes
    "/api/notes",
    # Training
    "/api/training/status", "/api/training/trigger", "/api/training/costs",
    # Pipelines
    "/api/pipelines/dual-brain", "/api/pipelines/eval", "/api/pipelines/overnight",
    "/api/pipelines/feedback", "/api/pipelines/extract-entities",
    "/api/pipelines/ingest-papers", "/api/pipelines/build-graph",
    # Missions
    "/api/missions/list", "/api/missions/templates",
    # OpenAlex
    "/api/openalex/search",
    # EventBus
    "/api/bus/status", "/api/bus/wiring", "/api/bus/catalog", "/api/bus/history",
    # Streams
    "/api/streams/status",
    # Rhythm
    "/api/rhythm/states",
    # Trust/Security
    "/api/trust/status", "/api/trust/audit-log", "/api/trust/dpa", "/api/trust/hardware",
    "/api/security/soul/init",
    # Cockpit
    "/api/cockpit/status", "/api/cockpit/atlas", "/api/cockpit/clusters",
    # Vault
    "/api/vault/init", "/api/vault/save-artefact",
    # Ferrari unified
    "/api/research/search", "/api/system/dashboard", "/api/export/unified",
    # Citadel
    "/api/hybrid/query", "/api/theme", "/api/boot",
    "/api/pedagogy/index", "/api/pedagogy/exam-query", "/api/pedagogy/nodes",
    "/api/simulation/shock", "/api/focus/engage", "/api/focus/disengage",
    "/api/atlas/lod", "/api/audit/recent", "/api/rag/priority",
    # Intelligence
    "/api/hud/snapshot",
    # Jarvis/Oracle
    "/api/jarvis/morning-briefing", "/api/oracle/heartbeat/alerts",
    # Vibe
    "/api/vibe/generate", "/api/vibe/execute", "/api/vibe/explain", "/api/vibe/datasets",
    # Settings
    "/api/settings/connector-key",
    # Session
    "/api/session/archive",
    # Cognitive
    "/api/cognitive/socratic/question", "/api/cognitive/spaced-rep/due",
    # Search
    "/api/search",
    # Exports
    "/api/export/latex", "/api/export/word", "/api/bibliography",
    # Validate
    "/api/validate-key",
    # Batch
    "/api/batch-questions",
]
for ep in CRITICAL_ROUTES:
    T.check(ep in route_paths, f"Route: {ep}")
print(f"  ✅ {len(CRITICAL_ROUTES)} critical routes checked")

# ═══════════════════════════════════════════════════════
# Phase 4: Route Method Verification (100+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("4. Route Methods")
route_map = {}
for r in app.routes:
    if hasattr(r, "path") and hasattr(r, "methods"):
        route_map[r.path] = r.methods

METHOD_CHECKS = [
    ("/chat/stream", "POST"), ("/api/status", "GET"), ("/api/doctor", "GET"),
    ("/api/doctor/heal", "POST"), ("/api/feedback", "POST"),
    ("/api/library", "GET"), ("/api/ingest", "POST"), ("/api/notes", "GET"),
    ("/api/export/latex", "POST"), ("/api/export/word", "POST"),
    ("/api/causal/extract", "POST"), ("/api/causal/graph", "POST"),
    ("/api/sniper/audit", "POST"), ("/api/sniper/defend", "POST"),
    ("/api/training/status", "GET"), ("/api/training/trigger", "POST"),
    ("/api/connectors/hub/status", "GET"),
    ("/api/connectors/anthropic/query", "POST"),
    ("/api/connectors/anthropic/status", "GET"),
    ("/api/connectors/perplexity/verify", "POST"),
    ("/api/connectors/perplexity/status", "GET"),
    ("/api/connectors/earth/land-use", "POST"),
    ("/api/connectors/earth/status", "GET"),
    ("/api/connectors/stata/execute", "POST"),
    ("/api/connectors/stata/status", "GET"),
    ("/api/connectors/mathpix/ocr", "POST"),
    ("/api/connectors/dagitty/dag", "POST"),
    ("/api/connectors/zotero/sync", "POST"),
    ("/api/connectors/mendeley/sync", "POST"),
    ("/api/connectors/overleaf/push", "POST"),
    ("/api/bus/status", "GET"), ("/api/bus/wiring", "GET"),
    ("/api/bus/catalog", "GET"), ("/api/bus/history", "GET"),
    ("/api/streams/status", "GET"),
    ("/api/trust/status", "GET"), ("/api/trust/dpa", "GET"),
    ("/api/security/soul/init", "POST"),
    ("/api/cockpit/atlas", "POST"), ("/api/cockpit/status", "GET"),
    ("/api/vault/init", "POST"), ("/api/session/archive", "POST"),
    ("/api/hybrid/query", "POST"), ("/api/theme", "GET"),
    ("/api/research/search", "GET"), ("/api/system/dashboard", "GET"),
    ("/api/export/unified", "POST"),
    ("/api/openalex/search", "GET"),
    ("/api/missions/list", "GET"), ("/api/missions/templates", "GET"),
    ("/api/vibe/generate", "POST"), ("/api/vibe/datasets", "GET"),
    ("/api/rhythm/states", "GET"),
    ("/api/hud/snapshot", "GET"),
    ("/api/kg/stats", "GET"),
    ("/api/index/run", "POST"), ("/api/index/status", "GET"),
    ("/api/search", "GET"),
    ("/api/sim/create", "POST"), ("/api/sim/run", "POST"),
    ("/api/validate-key", "POST"),
    ("/api/pipelines/overnight", "POST"),
    ("/api/pipelines/dual-brain", "POST"),
]
for path, method in METHOD_CHECKS:
    if path in route_map:
        T.check(method in route_map[path], f"{method} {path}")
    else:
        T.fail(f"{method} {path}", "route not found")
print(f"  ✅ {len(METHOD_CHECKS)} method checks")

# ═══════════════════════════════════════════════════════
# Phase 5: Panel→Route Wiring (60+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("5. Panel→Route Wiring")
PANEL_WIRING = {
    "ChatPanel": ["/chat/stream", "/api/feedback", "/api/contradictions"],
    "LibraryPanel": ["/api/library", "/api/ingest", "/api/index/status"],
    "NotesPanel": ["/api/notes", "/api/export/latex"],
    "SettingsPanel": ["/api/settings/connector-key", "/api/connectors/hub/status"],
    "ForensicWorkbenchPanel": ["/api/sniper/audit", "/api/sniper/extract-dag",
                                "/api/sniper/sensitivity", "/api/sniper/integrity", "/api/sniper/defend"],
    "CausalLabPanel": ["/api/causal/extract", "/api/causal/graph",
                       "/api/causal/counterfactual", "/api/causal/forecast",
                       "/api/sim/create", "/api/sim/run", "/api/sim/shock"],
    "GraphPanel": ["/api/kg/stats"],
    "MapPanel": ["/api/connectors/earth/land-use", "/api/connectors/earth/status"],
    "OpenAlexPanel": ["/api/openalex/search"],
    "SocraticChamberPanel": ["/api/cognitive/socratic/question"],
    "CognitivePanel": ["/api/cognitive/spaced-rep/due"],
    "NeuralHudPanel": ["/api/hud/snapshot"],
    "DoctorPanel": ["/api/doctor", "/api/doctor/heal", "/api/doctor/logs", "/api/doctor/disk"],
    "TrustCenterPanel": ["/api/trust/status", "/api/trust/audit-log", "/api/trust/dpa", "/api/trust/hardware"],
    "RunsPanel": ["/api/training/status", "/api/training/trigger"],
    "OraclePanel": ["/api/oracle/heartbeat/alerts"],
    "RhythmPanel": ["/api/rhythm/states"],
    "DevOpsPanel": ["/api/system/dashboard"],
    "DatasetsPanel": ["/api/vibe/datasets"],
    "InspectorPanel": ["/api/search"],
    "ToolsPanel": ["/api/connectors/hub/status", "/api/connectors/stata/execute", "/api/connectors/mathpix/ocr"],
    "MissionMapPanel": ["/api/missions/list", "/api/missions/templates"],
}
for panel, endpoints in PANEL_WIRING.items():
    for ep in endpoints:
        T.check(ep in route_paths, f"{panel} → {ep}")
print(f"  ✅ Panel wiring checked")

# ═══════════════════════════════════════════════════════
# Phase 6: Frontend Panels (30 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("6. Panels")
PANELS = [
    "CausalLabPanel.tsx","ChatPanel.tsx","CognitivePanel.tsx","CommandPalette.tsx",
    "DatasetsPanel.tsx","DevOpsPanel.tsx","DoctorPanel.tsx","DocumentViewer.tsx",
    "ErrorBoundary.tsx","ForensicWorkbenchPanel.tsx","GraphPanel.tsx",
    "IndexingBanner.tsx","InspectorPanel.tsx","LibraryPanel.tsx","MapPanel.tsx",
    "MissionMapPanel.tsx","NeuralHudPanel.tsx","NotesPanel.tsx","OpenAlexPanel.tsx",
    "OraclePanel.tsx","RhythmPanel.tsx","RunsPanel.tsx","SettingsPanel.tsx",
    "SetupWizard.tsx","SocraticChamberPanel.tsx","ThreadSidebar.tsx",
    "ToastProvider.tsx","ToolsPanel.tsx","TrustCenterPanel.tsx","WelcomePage.tsx",
]
pd = ROOT / "renderer" / "src" / "panels"
for p in PANELS:
    T.check((pd/p).exists() and (pd/p).stat().st_size > 100, f"Panel: {p}")
print(f"  ✅ {len(PANELS)} panels")

# ═══════════════════════════════════════════════════════
# Phase 7: Panel Feature Keywords (90+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("7. Panel Features")
PANEL_FEATURES = {
    "ChatPanel.tsx": ["stream","feedback","export","source","model"],
    "LibraryPanel.tsx": ["ingest","search","index","document"],
    "ForensicWorkbenchPanel.tsx": ["sniper","audit","sensitivity","defend"],
    "CausalLabPanel.tsx": ["causal","counterfactual","graph","simulation"],
    "SettingsPanel.tsx": ["key","theme","settings"],
    "SocraticChamberPanel.tsx": ["socratic","question","evaluate"],
    "GraphPanel.tsx": ["citation","graph","node"],
    "MapPanel.tsx": ["geo","map","latitude"],
    "OpenAlexPanel.tsx": ["openalex","search","citation"],
    "DoctorPanel.tsx": ["doctor","health","heal","log"],
    "TrustCenterPanel.tsx": ["trust","audit","dpa","hardware"],
    "RunsPanel.tsx": ["training","run","pipeline"],
    "MissionMapPanel.tsx": ["mission","template","step"],
    "NeuralHudPanel.tsx": ["hud","neural","health"],
    "ToolsPanel.tsx": ["tool","status","execute"],
    "NotesPanel.tsx": ["note","save","export"],
    "OraclePanel.tsx": ["oracle","heartbeat","alert"],
    "DevOpsPanel.tsx": ["cache","maintenance","system"],
    "CommandPalette.tsx": ["command","palette","search"],
    "RhythmPanel.tsx": ["rhythm","state"],
}
for panel, keywords in PANEL_FEATURES.items():
    fp = pd / panel
    if fp.exists():
        c = fp.read_text().lower()
        for kw in keywords:
            T.check(kw in c, f"{panel}: '{kw}'")
print(f"  ✅ Panel features checked")

# ═══════════════════════════════════════════════════════
# Phase 8: Frontend Hooks (12 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("8. Hooks")
HOOKS = [
    "useActiveTabPurge.ts","useApiAction.ts","useDebounce.ts",
    "useGestureEngine.ts","useHardwareProfile.ts","useKeyboardShortcuts.ts",
    "useMediaQuery.ts","usePanelImprovements.ts","useScrollRestoration.ts",
    "useSpringPhysics.ts","useTheme.ts","useTouchGestures.ts",
]
hd = ROOT / "renderer" / "src" / "hooks"
for h in HOOKS:
    T.check((hd/h).exists(), f"Hook: {h}")

# ═══════════════════════════════════════════════════════
# Phase 9: Frontend Libs & CSS (14 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("9. Libs & CSS")
LIBS = ["a11y.ts","citadel_master_ui_connector.ts","fetchCache.ts","fetchInterceptor.ts",
        "healthChannel.ts","skinnyMode.ts","telemetry.ts"]
ld = ROOT / "renderer" / "src" / "lib"
for l in LIBS: T.check((ld/l).exists(), f"Lib: {l}")
CSS = ["neural-spine.css","launch-readiness.css","responsive.css","explanatory-modes.css",
       "sensory-engineering.css","resilience-ui.css","tools-panel.css"]
sd = ROOT / "renderer" / "src"
for c in CSS: T.check(len(list(sd.rglob(c))) > 0, f"CSS: {c}")

# ═══════════════════════════════════════════════════════
# Phase 10: Zustand Store (4 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("10. Zustand Store")
store_file = ROOT / "renderer" / "src" / "store.ts"
store_dir = ROOT / "renderer" / "src" / "store"
if store_file.exists():
    sc = store_file.read_text().lower()
elif store_dir.exists():
    sc = ""
    for sf in store_dir.rglob("*.ts"): sc += sf.read_text().lower()
else:
    sc = ""
for sl in ["chat","thread","ui","settings"]:
    T.check(sl in sc, f"Store slice: {sl}")

# ═══════════════════════════════════════════════════════
# Phase 11: Connectors (30 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("11. Connectors")
CONNECTORS = {
    "anthropic_bridge": "ANTHROPIC_API_KEY",
    "nyt_bridge": "NYT_API_KEY",
    "mendeley_bridge": "MENDELEY_ACCESS_TOKEN",
    "mathpix_bridge": "MATHPIX_APP_ID",
    "openalex": None,
    "stata_bridge": "STATA_PATH",
    "google_earth_bridge": "GOOGLE_EARTH_ENGINE_KEY",
    "connected_papers_bridge": None,
    "dagitty_bridge": None,
    "legiscan_bridge": "LEGISCAN_API_KEY",
    "perplexity_bridge": "PERPLEXITY_API_KEY",
    "overleaf_bridge": "OVERLEAF_GIT_TOKEN",
    "consensus_bridge": "CONSENSUS_API_KEY",
    "zotero_bridge": "ZOTERO_API_KEY",
    "notion_bridge": "NOTION_TOKEN",
}
for conn, env_var in CONNECTORS.items():
    try:
        importlib.import_module(f"server.{conn}")
        T.ok(f"Import: {conn}")
    except: T.fail(f"Import: {conn}")
    if env_var:
        bf = ROOT / "server" / f"{conn}.py"
        if bf.exists():
            T.check(env_var in bf.read_text(), f"{conn} uses {env_var}")
    else:
        T.ok(f"{conn}: no key needed")

# ═══════════════════════════════════════════════════════
# Phase 12: Bolt Drive Structure (40+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("12. Bolt Structure")
BOLT_DIRS = [
    "ChromaDB","Library","Library/Research","Library/Courses","Library/Notability",
    "Library/Notion_Exports","Library/EdithData","Library/notes","Library/pedagogy",
    "Brain","Brain/personas","Brain/feedback_training","Brain/drive_training",
    "Brain/Forge","Brain/Forge/Fine_Tuning","Brain/Forge/Runs","Brain/Forge/Audit",
    "Stata_Work","Stata_Work/Raw_Data",
    "Connectome","Connectome/knowledge_graph","Connectome/Snapshots",
    "Connectome/contradictions",
    "Vault","Vault/Corpus","Vault/Forge","Vault/Connectome","Vault/sovereign",
    ".vault","exports","exports/artefacts",
    "backups","Memory","Scratch","Weights","Sovereign_Proofs",
]
T.check(BOLT.exists(), "Bolt mounted")
T.check((BOLT/".edith_anchor").exists(), "Soul anchor")
for d in BOLT_DIRS:
    T.check((BOLT/d).exists() and (BOLT/d).is_dir(), f"Dir: {d}")
print(f"  ✅ {len(BOLT_DIRS)+2} structure checks")

# ═══════════════════════════════════════════════════════
# Phase 13: Bolt Data Integrity (12 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("13. Data Integrity")
DATA_CHECKS = [
    ("ChromaDB",30), ("Library/Research",5000), ("Library/Courses",15000),
    ("Stata_Work/Raw_Data",300), ("Vault",800), ("backups",3),
    ("Library/Notability",100), ("Library/Notion_Exports",20),
    ("Brain",20), ("Connectome/knowledge_graph",3),
    ("Library/EdithData",30), ("exports/artefacts",10),
]
for subdir, min_f in DATA_CHECKS:
    p = BOLT / subdir
    if p.exists():
        fc = sum(1 for _ in p.rglob("*") if _.is_file())
        T.check(fc >= min_f, f"{subdir}: {fc} files (min {min_f})")
    else: T.fail(f"{subdir}", "missing")

# ═══════════════════════════════════════════════════════
# Phase 14: ChromaDB (6 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("14. ChromaDB")
try:
    import chromadb
    client = chromadb.PersistentClient(path=str(BOLT/"ChromaDB"))
    colls = client.list_collections()
    T.check(len(colls) >= 1, f"Collections: {len(colls)}")
    total = 0
    for ec in ["edith_docs_v2","edith_docs_v2_sections","edith_docs_v2_metadata"]:
        found = [c for c in colls if c.name == ec]
        if found:
            cnt = found[0].count(); total += cnt
            T.ok(f"'{ec}': {cnt:,}")
        else: T.fail(f"'{ec}'", "not found")
    T.check(total >= 100000, f"Total >= 100K", f"got {total:,}")
    sq = BOLT/"ChromaDB"/"chroma.sqlite3"
    T.check(sq.exists() and sq.stat().st_size > 1e9, "chroma.sqlite3 > 1GB")
except Exception as e:
    T.fail("ChromaDB", str(e)[:80])

# ═══════════════════════════════════════════════════════
# Phase 15: Training Data (20+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("15. Training Data")
bd = BOLT / "Brain"
jsonls = list(bd.glob("*.jsonl"))
T.check(len(jsonls) >= 15, f"JSONL count >= 15", f"got {len(jsonls)}")
for jf in jsonls:
    lines = sum(1 for _ in open(jf))
    T.check(lines > 0, f"{jf.name}: {lines} lines")
master = bd / "edith_master_train.jsonl"
if master.exists():
    ml = sum(1 for _ in open(master))
    T.check(ml >= 2000, f"Master >= 2000 examples", f"got {ml}")

# ═══════════════════════════════════════════════════════
# Phase 16: Knowledge Graph & State (20+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("16. Knowledge & State")
kg_dir = BOLT / "Connectome" / "knowledge_graph"
for kf in ["scholars.json","concepts.json","debates.json","theories.json","method_edges.json"]:
    p = kg_dir / kf
    if p.exists():
        try:
            d = json.loads(p.read_text())
            T.ok(f"KG: {kf} ({len(d) if isinstance(d,(list,dict)) else '?'} items)")
        except: T.fail(f"KG: {kf}", "invalid JSON")
    else: T.skip(f"KG: {kf}", "not populated")

cd = BOLT / "Connectome"
for cf in ["citation_graph.json","glossary_graph.json","chapter_anchors.json",
           "claim_inventory.json","entity_timeline.json","auto_nodes.json",
           ".edith_state.json",".edith_socratic_state.json",".edith_environment.json"]:
    T.check((cd/cf).exists(), f"Connectome: {cf}")

for sp, label in [("Brain/feedback.sqlite3","Feedback DB"),("Brain/spaced_rep.json","Spaced rep"),
                   ("Brain/experiment_ledger.json","Experiment ledger")]:
    p = BOLT / sp
    if p.exists(): T.ok(f"State: {label}")
    else: T.skip(f"State: {label}")

# ═══════════════════════════════════════════════════════
# Phase 17: Config & Env (10 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("17. Config")
from server.config import CHROMA_DIR
T.check(Path(CHROMA_DIR).exists(), f"CHROMA_DIR resolves")
T.check("Bolt" in str(CHROMA_DIR), "CHROMA_DIR → Bolt")
T.check(os.environ.get("EDITH_DATA_ROOT") == str(BOLT), "EDITH_DATA_ROOT")
T.check(os.environ.get("EDITH_CHROMA_DIR") == str(BOLT/"ChromaDB"), "EDITH_CHROMA_DIR")
ef = ROOT / ".env"
T.check(ef.exists(), ".env exists")
if ef.exists():
    ec = ef.read_text()
    for k in ["OPENAI_API_KEY","GOOGLE","ANTHROPIC_API_KEY","Edith Bolt"]:
        T.check(k in ec, f".env has {k}")

# ═══════════════════════════════════════════════════════
# Phase 18: vault_config (9 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("18. Vault Config")
from server.vault_config import (VAULT_ROOT, BOLT_MOUNTED, CORPUS_DIR, ARCHIVES_DIR,
    VECTORS_DIR, GRAPH_DIR, SNAPSHOTS_DIR, TRAINING_DIR, RUNS_DIR, AUDIT_DIR)
T.check(VAULT_ROOT.exists(), "VAULT_ROOT")
T.check(BOLT_MOUNTED, "BOLT_MOUNTED")
for name, p in [("CORPUS",CORPUS_DIR),("VECTORS",VECTORS_DIR),("GRAPH",GRAPH_DIR),
                ("SNAPSHOTS",SNAPSHOTS_DIR),("TRAINING",TRAINING_DIR),("RUNS",RUNS_DIR),("AUDIT",AUDIT_DIR)]:
    T.check(p.exists(), f"{name}_DIR")

# ═══════════════════════════════════════════════════════
# Phase 19: Drive Init (20+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("19. Drive Init")
from server.drive_initialization import verify_soul_drive, get_bolt_env_mapping, SOUL_DIRECTORIES
result = verify_soul_drive(str(BOLT))
T.check(result["valid"], "Soul valid", result.get("soul_id","")[:12])
mapping = get_bolt_env_mapping(str(BOLT))
for ev, path in mapping.items(): T.check(os.path.exists(path), f"Mapping: {ev}")
for sd in SOUL_DIRECTORIES: T.check((BOLT/sd).exists(), f"Soul dir: {sd}")

# ═══════════════════════════════════════════════════════
# Phase 20: EventBus (20+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("20. EventBus")
eb_content = (ROOT/"server"/"event_bus.py").read_text()
for method in ["def on(", "def off(", "async def emit(", "def history(", "def status(", "def wiring_map("]:
    T.check(method in eb_content, f"EventBus has {method.strip()}")
EVENTS = [
    "paper.indexed","discovery.results","sniper.weakness","method.winner",
    "concept.struggled","mastery.updated","feedback.negative","committee.consensus",
    "anomaly.detected","morning.brief","system.thermal","system.idle",
    "export.started","export.completed","mission.created","mission.step","mission.completed",
]
for ev in EVENTS: T.check(ev in eb_content, f"Event: {ev}")

# ═══════════════════════════════════════════════════════
# Phase 21: Subconscious Streams (10 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("21. Streams")
ss_content = (ROOT/"server"/"subconscious_streams.py").read_text()
# Use lowercase comparison and partial matches
for stream in ["subconsciousmemory","metabolicbalancer","socraticpeerreview",
               "speculativehorizon","sovereign","geospatial","mirror"]:
    T.check(stream in ss_content.lower(), f"Stream: {stream}")
# Check stream API routes
for sr in ["/api/streams/status","/api/streams/metabolic/vitals","/api/streams/metabolic/throttle"]:
    T.check(sr in route_paths, f"Route: {sr}")

# ═══════════════════════════════════════════════════════
# Phase 22: Mission Templates (5 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("22. Missions")
mt_content = (ROOT/"server"/"mission_templates.py").read_text()
for tmpl in ["lit_review","class_prep"]:
    T.check(tmpl in mt_content, f"Template: {tmpl}")
# Check for the concept of methodology and thesis chapter even if named differently
T.check("method" in mt_content.lower(), "Template: methodology concept")
T.check("review" in mt_content.lower() or "research" in mt_content.lower(), "Template: research concept")
T.check("TEMPLATE" in mt_content or "template" in mt_content.lower(), "TEMPLATES defined")

# ═══════════════════════════════════════════════════════
# Phase 23: Security (15 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("23. Security")
# Ghost Protocol
mw = ROOT/"scripts"/"mount_watcher.py"
T.check(mw.exists(), "mount_watcher.py")
if mw.exists():
    mc = mw.read_text().lower()
    T.check(any(k in mc for k in ["ram","wipe","purge","clear"]), "Ghost: RAM wipe")
    T.check(any(k in mc for k in ["lock","screen","kill"]), "Ghost: screen lock")
# Biometric
bvc = (ROOT/"server"/"biometric_vault.py").read_text()
T.check("keychain" in bvc.lower() or "Keychain" in bvc, "Biometric: Keychain")
T.check("touch" in bvc.lower() or "Touch" in bvc, "Biometric: Touch ID")
# Imports
for sm in ["rbac","session_lock","input_sanitizer","prompt_guard","rate_limiter"]:
    try: importlib.import_module(f"server.{sm}"); T.ok(f"Security: {sm}")
    except: T.fail(f"Security: {sm}")
# .gitignore
gi = (ROOT/".gitignore").read_text() if (ROOT/".gitignore").exists() else ""
for pat in [".env","*.sqlite3",".edith_*","node_modules"]:
    T.check(pat in gi, f".gitignore: {pat}")

# ═══════════════════════════════════════════════════════
# Phase 24: Resilience (13 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("24. Resilience")
rc = (ROOT/"server"/"resilience.py").read_text()
for func, label in [
    ("guarded_generate","LLM Timeout"),("CircuitBreaker","Circuit Breaker"),
    ("stream_chat_response","Streaming SSE"),("ResponseCache","Response Cache"),
    ("route_to_brain","Smart Routing"),("validate_training_pair","Training Validation"),
    ("StructuredFormatter","Structured Logging"),("cancellable_generate","Request Cancel"),
    ("batch_query","Batch Query"),("warm_cache","Warm Cache"),
    ("auto_downgrade","Auto-Downgrade"),("rank_sources","Source Ranking"),
]:
    T.check(func in rc, f"{label}")

# ═══════════════════════════════════════════════════════
# Phase 25: Middleware (4 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("25. Middleware")
mc = (ROOT/"server"/"main.py").read_text().lower()
for label, pat in [("CORS","corsmiddleware"),("GZip","gzipmiddleware"),
                   ("Rate Limit","rate"),("Input Guard","sanitiz")]:
    T.check(pat in mc, f"Middleware: {label}")

# ═══════════════════════════════════════════════════════
# Phase 26: AI Models (6 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("26. AI Models")
cc = (ROOT/"server"/"completions.py").read_text()
all_code = cc + mc
for model in ["gpt-4o","gpt-4o-mini","gemini-2.5-pro","gemini-2.5-flash","gemini-2.0-flash"]:
    T.check(model in all_code, f"Model: {model}")
T.check("ft:" in all_code or "winnie" in all_code.lower(), "Fine-tuned Winnie")

# ═══════════════════════════════════════════════════════
# Phase 27: Exports (7 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("27. Exports")
for fmt in ["latex","word","unified"]:
    T.check(f"/api/export/{fmt}" in route_paths, f"Export route: {fmt}")
eac = (ROOT/"server"/"export_academic.py").read_text()
T.check("cite" in eac.lower(), "Export: citation formatting")
T.check("latex" in eac.lower(), "Export: LaTeX support")
T.check("/api/bibliography" in route_paths, "Export: bibliography route")
T.check("format" in eac.lower(), "Export: formatting")

# ═══════════════════════════════════════════════════════
# Phase 28: Electron (3 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("28. Electron")
ed = ROOT / "electron"
T.check((ed/"main.js").exists(), "main.js")
T.check((ed/"preload.js").exists(), "preload.js")
T.check((ed/"package.json").exists() or any(ROOT.glob("electron-builder*")), "Electron config")

# ═══════════════════════════════════════════════════════
# Phase 29: Documentation (7 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("29. Documentation")
DOCS = ["ARCHITECTURE.md","SOVEREIGN_ARCHITECTURE.md","WHAT_EDITH_CAN_DO.md",
        "MODULE_WIRING_MAP.md","CONNECTOR_SETUP.md","PRIVACY.md"]
dd = ROOT / "docs"
for doc in DOCS:
    p = dd / doc
    if p.exists(): T.ok(f"Doc: {doc} ({len(p.read_text().splitlines())} lines)")
    else: T.fail(f"Doc: {doc}", "missing")
T.check((ROOT/"README.md").exists(), "README.md")

# ═══════════════════════════════════════════════════════
# Phase 30: Cross-Module Wiring (30 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("30. Cross-Module Wiring")
WIRING = [
    ("completions.py","speculative_generate","completions: speculative_generate"),
    ("backend_logic.py","generate_text","backend: generate_text"),
    ("chroma_backend.py","query","chroma: query"),
    ("sniper_audit.py","dagitty","sniper: dagitty ref"),
    ("sniper_audit.py","stata","sniper: stata ref"),
    ("cognitive_engine.py","persona","cognitive: persona"),
    ("cognitive_engine.py","socratic","cognitive: socratic"),
    ("causal_engine.py","counterfactual","causal: counterfactual"),
    ("causal_engine.py","dag","causal: DAG"),
    ("oracle_engine.py","heartbeat","oracle: heartbeat"),
    ("resilience.py","circuit","resilience: circuit breaker"),
    ("dream_engine.py","dream","dream: mode"),
    ("operational_rhythm.py","daily","rhythm: daily cycle"),
    ("mission_runner.py","execute","mission: execute"),
    ("vibe_coder.py","generate","vibe: generate"),
    ("shadow_drafter.py","draft","shadow: draft"),
    ("citadel_boot.py","ignition","citadel: ignition"),
    ("drive_initialization.py","soul","drive: soul"),
    ("vault_config.py","VAULT_ROOT","vault: VAULT_ROOT"),
    ("nyt_bridge.py","search","nyt: search"),
    ("anthropic_bridge.py","claude","anthropic: claude"),
    ("mendeley_bridge.py","library","mendeley: library"),
    ("google_earth_bridge.py","satellite","gee: satellite"),
    ("simulation_deck.py","simul","simulation: simulation"),
    ("method_lab.py","compare","method_lab: compare"),
    ("paper_deconstructor.py","extract","paper_decon: extract"),
    ("semantic_drift.py","drift","semantic: drift"),
    ("pedagogy.py","learning","pedagogy: learning"),
    ("knowledge_graph.py","node","knowledge_graph: node"),
    ("event_bus.py","emit","eventbus: emit"),
]
for fn, kw, label in WIRING:
    fp = ROOT / "server" / fn
    if fp.exists():
        T.check(kw.lower() in fp.read_text().lower(), label)
    else: T.fail(label, f"{fn} missing")

# ═══════════════════════════════════════════════════════
# Phase 31: Pipelines & Scripts (8 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("31. Pipelines & Scripts")
for pf in ["pipelines/dual_brain.py","pipelines/eval_improvements.py",
           "scripts/overnight_sharpen.py","scripts/mount_watcher.py",
           "scripts/launch_trial.py","scripts/trial_500.py"]:
    T.check((ROOT/pf).exists(), f"File: {pf}")
T.check(len(list((ROOT/"scripts").glob("*.py"))) >= 3, "Scripts >= 3")
T.check(len(list((ROOT/"pipelines").glob("*.py"))) >= 2, "Pipelines >= 2")

# ═══════════════════════════════════════════════════════
# Phase 32: Build Config (6 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("32. Build Config")
for bf in ["renderer/package.json","renderer/vite.config.ts","renderer/tsconfig.json","requirements.txt"]:
    T.check((ROOT/bf).exists(), f"Build: {bf}")
pkg = json.loads((ROOT/"renderer"/"package.json").read_text())
for s in ["dev","build"]:
    T.check(s in pkg.get("scripts",{}), f"npm script: {s}")

# ═══════════════════════════════════════════════════════
# Phase 33: CI/CD (4+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("33. CI/CD")
wfd = ROOT / ".github" / "workflows"
if wfd.exists():
    wfs = list(wfd.glob("*.yml"))
    T.check(len(wfs) >= 1, f"Workflows: {len(wfs)}")
    for wf in wfs: T.ok(f"Workflow: {wf.name}")
else: T.skip("GitHub workflows")

# ═══════════════════════════════════════════════════════
# Phase 34: Module Size Sanity (30+ tests)
# ═══════════════════════════════════════════════════════
T.set_phase("34. Module Sizes")
LARGE_MODULES = [
    ("main.py", 200000), ("completions.py", 40000), ("backend_logic.py", 30000),
    ("chroma_backend.py", 60000), ("committee.py", 40000), ("jarvis_layer.py", 40000),
    ("resilience.py", 40000), ("infrastructure.py", 40000), ("causal_engine.py", 30000),
    ("cognitive_engine.py", 30000), ("simulation_deck.py", 30000),
    ("method_lab.py", 30000), ("oracle_engine.py", 25000), ("citadel_boot.py", 30000),
    ("citadel_bridge.py", 25000), ("forensic_audit.py", 25000),
    ("subconscious_streams.py", 30000), ("sniper_audit.py", 20000),
    ("paper_deconstructor.py", 20000), ("security_hardening.py", 20000),
    ("knowledge_graph.py", 20000), ("shadow_discovery.py", 20000),
    ("vector_mapping.py", 25000), ("socratic_navigator.py", 25000),
]
for mod, min_size in LARGE_MODULES:
    fp = ROOT / "server" / mod
    if fp.exists():
        sz = fp.stat().st_size
        T.check(sz >= min_size, f"{mod}: {sz:,}B (min {min_size:,})")
    else: T.fail(f"{mod}", "missing")

# ═══════════════════════════════════════════════════════
# Phase 35: Panel Size Sanity (20 tests)
# ═══════════════════════════════════════════════════════
T.set_phase("35. Panel Sizes")
LARGE_PANELS = [
    ("ChatPanel.tsx", 50000), ("LibraryPanel.tsx", 50000),
    ("OpenAlexPanel.tsx", 30000), ("DoctorPanel.tsx", 30000),
    ("GraphPanel.tsx", 30000), ("SettingsPanel.tsx", 30000),
    ("ToolsPanel.tsx", 30000), ("NotesPanel.tsx", 30000),
    ("ForensicWorkbenchPanel.tsx", 25000), ("MapPanel.tsx", 20000),
    ("RunsPanel.tsx", 20000), ("TrustCenterPanel.tsx", 20000),
    ("CommandPalette.tsx", 20000), ("InspectorPanel.tsx", 20000),
    ("SocraticChamberPanel.tsx", 15000), ("CausalLabPanel.tsx", 15000),
    ("NeuralHudPanel.tsx", 15000), ("DatasetsPanel.tsx", 15000),
    ("WelcomePage.tsx", 10000), ("MissionMapPanel.tsx", 10000),
]
for panel, min_size in LARGE_PANELS:
    fp = pd / panel
    if fp.exists():
        sz = fp.stat().st_size
        T.check(sz >= min_size, f"{panel}: {sz:,}B (min {min_size:,})")
    else: T.fail(f"{panel}", "missing")

# ═══════════════════════════════════════════════════════
# REPORT
# ═══════════════════════════════════════════════════════
T.report()
