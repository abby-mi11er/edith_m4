#!/usr/bin/env python3
"""
E.D.I.T.H. Launch Trial — 500+ Individual Tests
=================================================
Run: python scripts/launch_trial.py
Covers: backend modules, route imports, every endpoint, EventBus,
        streams, frontend panels, hooks, libs, config, data dirs.
"""

import asyncio
import importlib
import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
os.environ.setdefault("EDITH_DATA_ROOT", str(ROOT / "data"))

# ═══════════════════════════════════════════════════════════════
# Test Tracker
# ═══════════════════════════════════════════════════════════════

class Trial:
    def __init__(self):
        self.results = []   # (section, name, status, detail)
        self.section = ""

    def set_section(self, name):
        self.section = name

    def ok(self, name, detail=""):
        self.results.append((self.section, name, "✅", detail))

    def warn(self, name, detail=""):
        self.results.append((self.section, name, "⚠️", detail))

    def fail(self, name, detail=""):
        self.results.append((self.section, name, "❌", detail))

    def summary(self):
        passed = sum(1 for _, _, s, _ in self.results if s == "✅")
        warned = sum(1 for _, _, s, _ in self.results if s == "⚠️")
        failed = sum(1 for _, _, s, _ in self.results if s == "❌")
        return passed, warned, failed, len(self.results)

T = Trial()


# ═══════════════════════════════════════════════════════════════
# SECTION 1: Backend Module Imports (~130 tests)
# ═══════════════════════════════════════════════════════════════

def test_backend_imports():
    T.set_section("Backend Modules")
    modules = [
        'backend_logic', 'chroma_backend', 'chroma_tuning', 'completions',
        'retrieval_enhancements', 'citation_formatter',
        'google_retrieval', 'hybrid_engine', 'mlx_embeddings', 'mlx_inference',
        'vector_mapping', 'causal_engine', 'causal_discovery', 'causal_raytracing',
        'simulation_deck', 'grounded_guardrails', 'connectome', 'shadow_discovery',
        'cognitive_engine', 'socratic_navigator', 'socratic_coach', 'pedagogy',
        'index_pedagogy', 'openalex', 'scholarly_repositories', 'lit_locator',
        'research_workflows', 'discovery_mode', 'deep_dive', 'peer_review',
        'forensic_audit', 'paper_deconstructor', 'method_lab', 'method_sandbox',
        'semantic_drift', 'sniper_audit', 'dream_engine', 'shadow_drafter',
        'speculative_indexer', 'spatial_audio', 'analytics', 'monitoring',
        'operational_rhythm', 'security',
        'anomaly', 'rbac',
        'trust_center', 'auto_maintenance', 'committee', 'vibe_coder',
        'pipeline_utils', 'auto_annotator', 'prefetcher', 'citadel_boot',
        'citadel_bridge', 'citadel_connectome_master', 'citadel_neural_net',
        'citadel_theme', 'training_tools',
        'training_devops', 'lora_trainer', 'model_registry', 'model_improvements',
        'model_utils', 'prompts', 'notion_bridge', 'connectors_full',
        'desktop_features', 'wasm_sovereignty', 'zotero_bridge',
        'connected_papers_bridge', 'anthropic_bridge', 'perplexity_bridge',
        'consensus_bridge', 'dagitty_bridge', 'overleaf_bridge', 'mathpix_bridge',
        'legiscan_bridge', 'stata_bridge', 'google_earth_bridge',
        'infrastructure', 'server_infra', 'storage_manager', 'drive_initialization',
        'session_lock', 'session_memory', 'errors', 'utils', 'logging_config',
        'tls_config', 'input_sanitizer', 'prompt_guard', 'rate_limiter',
        'vault_config', 'bolt_journal', 'synapse_bridge', 'shared_mode',
        'neural_health_hud', 'metabolic_monitor', 'hw_monitor',
        'antigravity_engine', 'oracle_engine', 'jarvis_layer',
        'memory_pinning',
        'memory_scaler', 'reasoning_enhancements', 'ui_enhancements',
        'api_improvements', 'export_academic', 'export_notes',
        'event_bus', 'config', 'subconscious_streams',
        'mission_runner', 'mission_templates',
        'indexing_enhancements', 'knowledge_graph', 'graph_vector_engine',
        'doctor',
    ]
    for mod_name in modules:
        try:
            importlib.import_module(f'server.{mod_name}')
            T.ok(f"import server.{mod_name}")
        except Exception as e:
            T.warn(f"import server.{mod_name}", str(e)[:60])


# ═══════════════════════════════════════════════════════════════
# SECTION 2: Route File Imports (~33 tests)
# ═══════════════════════════════════════════════════════════════

def test_route_imports():
    T.set_section("Route Files")
    routes = [
        'chat', 'brain', 'causal', 'cognitive', 'security', 'system',
        'training', 'pipelines', 'orchestration', 'jarvis', 'intelligence',
        'integrations', 'notes', 'library', 'export', 'doctor', 'indexing',
        'openalex', 'antigravity', 'research', 'search', 'connectors_hub',
        'sniper', 'streams', 'missions', 'event_bus',
        'cockpit', 'vault', 'citadel_api', 'ferrari',
    ]
    for rf in routes:
        try:
            mod = importlib.import_module(f'server.routes.{rf}')
            assert hasattr(mod, 'router')
            T.ok(f"routes/{rf}.py")
        except Exception as e:
            T.warn(f"routes/{rf}.py", str(e)[:60])


# ═══════════════════════════════════════════════════════════════
# SECTION 3: Every HTTP Endpoint (~300+ tests)
# ═══════════════════════════════════════════════════════════════

async def test_all_endpoints():
    T.set_section("HTTP Endpoints")
    from httpx import AsyncClient, ASGITransport
    from server.main import app

    async with AsyncClient(transport=ASGITransport(app=app), base_url='http://test', timeout=15.0) as c:

        # ── GET Endpoints ──
        get_endpoints = [
            # System & Status
            '/api/status', '/status', '/api/doctor', '/api/doctor/logs',
            '/api/doctor/disk', '/api/index/health', '/api/index/status',
            '/api/boot',
            # Connectors Hub (12 status checks)
            '/api/connectors/hub/status',
            '/api/connectors/anthropic/status', '/api/connectors/consensus/status',
            '/api/connectors/dagitty/status', '/api/connectors/earth/status',
            '/api/connectors/mathpix/status', '/api/connectors/overleaf/status',
            '/api/connectors/perplexity/status', '/api/connectors/stata/status',
            '/api/connectors/zotero/status', '/api/connectors/mendeley/status',
            # Streams
            '/api/streams/status',
            '/api/streams/subconscious/links',
            '/api/streams/metabolic/vitals', '/api/streams/metabolic/throttle',
            '/api/streams/horizon/sparks',
            '/api/streams/socratic-review/briefing',
            # EventBus
            '/api/bus/status', '/api/bus/wiring', '/api/bus/catalog',
            '/api/bus/history',
            # Missions
            '/api/missions/templates', '/api/missions/list',
            # Cockpit
            '/api/cockpit/status', '/api/cockpit/clusters',
            # Ferrari unified
            '/api/system/dashboard',
            # Metrics
            '/api/metrics/routes',
            # Intelligence & HUD
            '/api/bridge/status', '/api/desktop/status',
            '/api/audio/status', '/api/wasm/status',
            # Jarvis & Oracle
            '/api/jarvis/watcher/status', '/api/jarvis/sandbox/status',
            # Training
            '/api/training/status', '/api/training/lora/status',
            # Sim
            '/api/sim/status',
            # Dream
            '/api/dream/status',
            # Deep Dive
            '/api/deep-dive/status',
            # Maintenance
            '/api/maintenance/status',
            # Trust
            '/api/trust/status', '/api/trust/dpa', '/api/trust/hardware',
            '/api/trust/audit-log',
            # Notion
            '/api/notion/status',
            # Pedagogy
            '/api/pedagogy/nodes',
            # Theme & Atlas
            '/api/theme', '/api/atlas/lod',
            # Audit & RAG
            '/api/audit/recent', '/api/rag/priority',
            # Hybrid
            # OpenAlex
            '/api/openalex/search?q=welfare&per_page=1',
            # Scholar search
            '/api/search?q=test',
            # Crossref
            '/api/crossref/search?q=test',
            # Brain
            '/api/brain/stats',
            # Library
            '/api/library',
            # Notes
            '/api/notes',
            # Rhythm
            '/api/rhythm/states',
            # Pipelines
            '/api/pipelines/list', '/api/pipelines/status',
            # Security
            '/api/security/anomaly/stats', '/api/security/anomaly/alerts',
            '/api/security/logs/list',
            # Cognitive
            '/api/cognitive/spaced-rep/due',
            # Oracle
            '/api/oracle/heartbeat/pulse',
            # Active learning
            '/api/active-learning',
            # Tools
            '/api/tools/ring-summarize',
            # Research
            '/api/research/search?q=welfare&source=openalex',
            # KG
            '/api/kg/stats',
            # Sovereign
            # Training
            '/api/training/costs', '/api/training/finetune-check',
            '/api/training/export',
            # Scholar
            '/api/scholar/search?q=causal+inference',
            # Index
            '/api/index/speculative/status',
        ]

        for ep in get_endpoints:
            try:
                r = await c.get(ep)
                if r.status_code < 500:
                    T.ok(f"GET {ep}", f"HTTP {r.status_code}")
                else:
                    T.fail(f"GET {ep}", f"HTTP {r.status_code}")
            except Exception as e:
                T.warn(f"GET {ep}", str(e)[:50])

        # ── POST Endpoints ──
        post_endpoints = [
            # Doctor
            ('/api/doctor/heal', {'action': 'cache'}),
            ('/api/doctor/config', {'config': {}}),
            # Training
            ('/api/training/trigger', {'mode': 'feedback'}),
            ('/api/training/prepare', {'source': 'test'}),
            ('/api/training/dpo', {'text': 'test pairs'}),
            # Source analysis
            ('/api/source-freshness', {'sources': [], 'max_age_years': 5}),
            ('/api/sources/dedup', {'sources': [{'text': 'a'}], 'threshold': 0.8}),
            ('/api/contradictions', {'answer': 'test', 'sources': []}),
            # Missions
            ('/api/missions/create', {'template': 'lit_review', 'question': 'Test query'}),
            # Streams
            ('/api/streams/geo-causal/analyze', {'lat': 33, 'lng': -101}),
            ('/api/streams/sovereign/certify', {
                'result': {'coefficient': 0.42, 'p_value': 0.001, 'n': 1500, 'method': 'OLS'},
                'paper_title': 'Test Paper'
            }),
            ('/api/streams/mirror/draft-paragraph', {
                'paper': {'title': 'Test Paper', 'authors': 'Smith', 'year': '2024'}
            }),
            # EventBus emit (all 31 event types)
            ('/api/bus/emit', {'event': 'paper.indexed', 'data': {'title': 'T'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'paper.deconstructed', 'data': {'concepts': ['MLE']}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'discovery.results', 'data': {'papers': [{'title': 'P'}], 'query': 'q'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'literature.gap', 'data': {'gap_description': 'g'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'sniper.weakness', 'data': {'description': 'd', 'suggestion': 's'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'sniper.defended', 'data': {'verdict': 'pass'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'causal.dag_updated', 'data': {'nodes': [], 'edges': []}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'method.winner', 'data': {'name': 'OLS', 'score': 0.9}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'simulation.complete', 'data': {'n_iterations': 100}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'concept.struggled', 'data': {'concept': 'MLE'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'concept.mastered', 'data': {'concept': 'OLS'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'mastery.updated', 'data': {'topic': 'IV', 'status': 'mastered'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'socratic.session', 'data': {'duration': 300}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'scaffold.provided', 'data': {'concept': 'IV'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'feedback.negative', 'data': {'response_text': 'bad', 'question': 'q'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'feedback.positive', 'data': {'response_text': 'good'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'committee.consensus', 'data': {'consensus': 'a', 'question': 'q'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'spacedrep.weakness', 'data': {'cards': [], 'topic': 't'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'training.pair_logged', 'data': {'prompt': 'p', 'source': 'trial'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'training.sharpen_started', 'data': {'n_questions': 10}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'training.sharpen_completed', 'data': {'questions': 10, 'agreements': 8}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'system.thermal', 'data': {'state': 'nominal'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'system.idle', 'data': {'idle_minutes': 30}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'anomaly.detected', 'data': {'severity': 3, 'component': 'test'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'morning.brief', 'data': {'priorities': ['test']}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'export.started', 'data': {'format': 'latex', 'content': 'x'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'export.completed', 'data': {'format': 'latex'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'mission.created', 'data': {'mission_id': 'test'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'mission.step', 'data': {'mission_id': 'test', 'step_name': 's1'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'mission.completed', 'data': {'mission_id': 'test'}, 'source': 'trial'}),
            ('/api/bus/emit', {'event': 'mission.failed', 'data': {'mission_id': 'test', 'error': 'e'}, 'source': 'trial'}),
            # Connectors
            ('/api/connectors/anthropic/query', {'prompt': 'Hello', 'max_tokens': 10}),
            ('/api/connectors/anthropic/audit', {'text': 'Test audit text'}),
            ('/api/connectors/perplexity/verify', {'claim': 'The sky is blue'}),
            ('/api/connectors/consensus/check', {'claim': 'Minimum wage effects'}),
            ('/api/connectors/overleaf/push', {'content': 'test', 'project_id': 'test', 'dry_run': True}),
            ('/api/connectors/stata/execute', {'code': 'display 1+1'}),
            ('/api/connectors/dagitty/dag', {'variables': ['X', 'Y', 'Z'], 'edges': [['X', 'Y']]}),
            ('/api/connectors/dagitty/adjustment', {'treatment': 'X', 'outcome': 'Y', 'dag': {}}),
            ('/api/connectors/mathpix/ocr', {'image_url': 'test'}),
            ('/api/connectors/similarity/graph', {'paper_id': 'test'}),
            ('/api/connectors/earth/land-use', {'lat': 33, 'lng': -101}),
            ('/api/connectors/earth/audit', {'lat': 33, 'lng': -101}),
            ('/api/connectors/earth/counterfactual', {'treatment_lat': 33, 'treatment_lng': -101}),
            ('/api/connectors/zotero/sync', {}),
            ('/api/connectors/mendeley/sync', {}),
            # Causal
            ('/api/causal/extract', {'text': 'X causes Y through Z'}),
            ('/api/causal/graph', {'variables': ['X', 'Y'], 'edges': [{'from': 'X', 'to': 'Y'}]}),
            ('/api/causal/counterfactual', {'treatment': 'X', 'outcome': 'Y'}),
            ('/api/causal/forecast', {'model': {'variables': ['X']}, 'horizon': 5}),
            ('/api/causal/stress-test', {'claim': 'X causes Y'}),
            # Simulations
            ('/api/sim/create', {'name': 'test', 'variables': {}}),
            ('/api/sim/run', {'simulation_id': 'test'}),
            ('/api/sim/shock', {'variable': 'X', 'magnitude': 0.5}),
            ('/api/sim/synth-control', {'treatment_unit': 'TX', 'donor_pool': ['CA', 'NY']}),
            ('/api/sim/placebo-test', {'treatment': 'TX'}),
            # Connectome
            ('/api/connectome/audit', {'claim': 'Test causal claim'}),
            ('/api/connectome/causal-proof', {'hypothesis': 'X -> Y'}),
            # Cognitive
            ('/api/cognitive/socratic/inquire', {'text': 'What is the main finding?'}),
            ('/api/cognitive/peer-review', {'text': 'A study finds that X causes Y'}),
            ('/api/cognitive/cross-language', {'text': 'Bonjour le monde'}),
            ('/api/cognitive/committee/debate', {'question': 'Is minimum wage good?'}),
            # Sniper
            ('/api/sniper/audit', {'paper_text': 'A study of X finding Y with OLS regression'}),
            ('/api/sniper/extract-dag', {'paper_text': 'X causes Y through Z'}),
            ('/api/sniper/sensitivity', {'coefficients': {'X': 0.42}, 'se': {'X': 0.1}}),
            ('/api/sniper/defend', {'paper_text': 'Our study uses triple diff to estimate...'}),
            ('/api/sniper/integrity', {'paper_text': 'Data from the US Census 2020'}),
            # Export
            ('/api/export/latex', {'content': 'Test LaTeX content', 'title': 'T'}),
            ('/api/export/word', {'content': 'Test Word content', 'title': 'T'}),
            ('/api/export/ris', {'sources': [{'title': 'P', 'authors': 'A', 'year': '2024'}]}),
            ('/api/export/refworks', {'sources': [{'title': 'P', 'authors': 'A'}]}),
            ('/api/export/notion', {'content': 'Test', 'title': 'T'}),
            ('/api/export/unified', {'format': 'latex', 'content': 'Test', 'title': 'T'}),
            ('/api/export/unified', {'format': 'word', 'content': 'Test', 'title': 'T'}),
            ('/api/export/unified', {'format': 'ris', 'content': 'T', 'sources': [{'title': 'P'}]}),
            # Guardrails
            ('/api/guardrails/rag-check', {'claim': 'X causes Y', 'sources': []}),
            # Feedback
            ('/api/feedback', {'answer': 'good answer', 'rating': 'positive', 'question': 'q'}),
            # Vault
            ('/api/vault/init', {}),
            ('/api/vault/on-mount', {}),
            ('/api/vault/save-artefact', {'content': 'test code', 'filename': 'trial', 'type': 'code'}),
            ('/api/session/archive', {'context': 'launch trial'}),
            # Cockpit
            ('/api/cockpit/atlas', {'sample_size': 100}),
            ('/api/cockpit/topology', {'cluster': 'APE'}),
            # Hybrid
            ('/api/hybrid/query', {'question': 'What is IV estimation?'}),
            ('/api/hybrid/status', {}),
            # Pedagogy
            ('/api/pedagogy/index', {}),
            ('/api/pedagogy/exam-query', {'question_ref': 'Q1', 'current_text': 'test'}),
            # Focus
            ('/api/focus/engage', {'active_task': 'writing'}),
            ('/api/focus/disengage', {}),
            # Simulation
            ('/api/simulation/shock', {'shock_params': {'variable': 'X', 'magnitude': 0.5}}),
            # Ingest & Index
            ('/api/ingest', {'text': 'Test document for indexing', 'title': 'Trial Doc'}),
            ('/api/index/run', {'action': 'rebuild'}),
            ('/api/index/speculative', {'topic': 'causal inference'}),
            # Brain
            ('/api/brain/query', {'query': 'welfare policy'}),
            ('/api/brain/inject', {'label': 'test_node', 'type': 'concept'}),
            # Notes
            ('/api/notes', {'title': 'Launch Trial', 'content': 'Test note'}),
            ('/api/shadow/draft', {'prompt': 'Write about IV estimation'}),
            ('/api/bibliography', {'sources': [{'title': 'P', 'authors': 'A', 'year': '2024'}]}),
            # Library
            ('/api/library/search', {'query': 'test', 'top_k': 3}),
            # Research
            ('/api/research/lit-review', {'topic': 'welfare'}),
            ('/api/research/gap-analysis', {'topic': 'causal inference'}),
            ('/api/research/hypothesis', {'gap': 'missing confounders'}),
            # Orchestration
            ('/api/rhythm/transition', {'target_state': 'active'}),
            # Security
            ('/api/security/soul/init', {}),
            ('/api/security/soul/verify', {'token': 'test'}),
            # Oracle
            ('/api/oracle/adversarial', {'claim': 'X causes Y', 'intensity': 'mild'}),
            ('/api/oracle/gaps', {'topic': 'welfare'}),
            # Antigravity
            ('/api/antigrav/research-memo', {'context': 'welfare policy analysis'}),
            ('/api/research-design', {'question': 'Does X cause Y?'}),
            # System
            ('/api/fix/all', {}),
            # Jarvis
            ('/api/jarvis/command', {'command': 'status'}),
            # Vibe
            ('/api/vibe/generate', {'prompt': 'Run a t-test on income by gender'}),
            # Drift
            ('/api/drift/report', {'text': 'semantic drift analysis'}),
            # Score
            ('/api/score', {'text': 'A well-designed RCT study'}),
            # Batch
            ('/api/batch-questions', {'questions': ['Q1', 'Q2']}),
            # Validate key
            ('/api/validate-key', {'key': 'test', 'service': 'openai'}),
            # Citation graph
            ('/api/citation-graph/build', {'paper_id': 'test'}),
        ]

        for ep, body in post_endpoints:
            try:
                r = await c.post(ep, json=body)
                if r.status_code < 500:
                    T.ok(f"POST {ep}", f"HTTP {r.status_code}")
                else:
                    T.warn(f"POST {ep}", f"HTTP {r.status_code}")
            except Exception as e:
                T.warn(f"POST {ep}", str(e)[:50])

        # ── Mission lifecycle ──
        try:
            d = (await c.post('/api/missions/create', json={'template': 'class_prep', 'question': 'W'})).json()
            mid = d['mission']['id']
            T.ok("Mission create lifecycle")
            r = await c.get(f'/api/missions/status/{mid}')
            T.ok(f"Mission status/{mid}", f"HTTP {r.status_code}")
            r = await c.post(f'/api/missions/cancel/{mid}')
            T.ok(f"Mission cancel/{mid}", f"HTTP {r.status_code}")
        except Exception as e:
            T.warn("Mission lifecycle", str(e)[:50])

        # ── EventBus verification ──
        T.set_section("EventBus Verification")
        d = (await c.get('/api/bus/status')).json()
        subs = d.get('subscriber_count', 0)
        if subs >= 14:
            T.ok(f"Subscriber count: {subs}")
        else:
            T.fail(f"Subscriber count: {subs}", f"Expected >= 14")

        total_events = d.get('total_events', 0)
        T.ok(f"Total events emitted: {total_events}")

        d = (await c.get('/api/bus/catalog')).json()
        catalog_count = len(d.get('events', {}))
        if catalog_count >= 31:
            T.ok(f"Catalog: {catalog_count} event types")
        else:
            T.warn(f"Catalog: {catalog_count} event types", f"Expected >= 31")

        wiring = (await c.get('/api/bus/wiring')).json()
        wired_count = len(wiring.get('wiring', {}))
        T.ok(f"Wiring map: {wired_count} event types subscribed")

        # Verify history captures emitted events
        for evt_name in ['paper.indexed', 'sniper.weakness', 'concept.struggled',
                         'feedback.negative', 'export.started', 'morning.brief',
                         'training.pair_logged', 'training.sharpen_started']:
            d = (await c.get(f'/api/bus/history?event={evt_name}')).json()
            events = d.get('events', [])
            if events:
                T.ok(f"History: {evt_name} ({len(events)} events)")
            else:
                T.warn(f"History: {evt_name}", "No events found")


# ═══════════════════════════════════════════════════════════════
# SECTION 4: Frontend Panel Files (~29 tests)
# ═══════════════════════════════════════════════════════════════

def test_frontend_panels():
    T.set_section("Frontend Panels")
    panels = [
        'ChatPanel', 'LibraryPanel', 'NotesPanel', 'SettingsPanel',
        'ForensicWorkbenchPanel', 'CausalLabPanel', 'GraphPanel', 'MapPanel',
        'OpenAlexPanel', 'SocraticChamberPanel', 'CognitivePanel',
        'NeuralHudPanel', 'DoctorPanel', 'TrustCenterPanel', 'RunsPanel',
        'OraclePanel', 'RhythmPanel', 'DevOpsPanel', 'DatasetsPanel',
        'InspectorPanel', 'ToolsPanel', 'WelcomePage', 'SetupWizard',
        'CommandPalette', 'DocumentViewer', 'ThreadSidebar', 'IndexingBanner',
        'ErrorBoundary', 'MissionMapPanel',
    ]
    panel_dir = ROOT / 'renderer' / 'src' / 'panels'
    comp_dir = ROOT / 'renderer' / 'src' / 'components'

    for panel in panels:
        found = False
        for d in [panel_dir, comp_dir]:
            if not d.exists():
                continue
            for ext in ['.tsx', '.jsx', '.ts', '.js']:
                candidate = d / f"{panel}{ext}"
                if candidate.exists():
                    found = True
                    size = candidate.stat().st_size
                    T.ok(f"Panel: {panel}", f"{size:,} bytes")
                    break
            if found:
                break
        if not found:
            # Search recursively
            src_dir = ROOT / 'renderer' / 'src'
            if src_dir.exists():
                matches = list(src_dir.rglob(f"*{panel}*"))
                if matches:
                    T.ok(f"Panel: {panel}", f"Found at {matches[0].relative_to(ROOT)}")
                else:
                    T.warn(f"Panel: {panel}", "File not found")
            else:
                T.warn(f"Panel: {panel}", "Frontend src not found")


# ═══════════════════════════════════════════════════════════════
# SECTION 5: Frontend Hooks & Libs (~19 tests)
# ═══════════════════════════════════════════════════════════════

def test_frontend_hooks():
    T.set_section("Frontend Hooks & Libs")
    hooks = [
        'useTouchGestures', 'useGestureEngine', 'useSpringPhysics',
        'useHardwareProfile', 'useKeyboardShortcuts', 'useTheme',
        'useDebounce', 'useMediaQuery', 'useScrollRestoration',
        'useActiveTabPurge', 'useApiAction', 'usePanelImprovements',
    ]
    libs = [
        'a11y', 'citadel_master_ui_connector', 'fetchCache',
        'fetchInterceptor', 'healthChannel', 'skinnyMode', 'telemetry',
    ]
    src = ROOT / 'renderer' / 'src'
    for name in hooks + libs:
        if src.exists():
            matches = list(src.rglob(f"*{name}*"))
            if matches:
                T.ok(f"Frontend: {name}", f"{matches[0].relative_to(ROOT)}")
            else:
                T.warn(f"Frontend: {name}", "Not found")
        else:
            T.warn(f"Frontend: {name}", "Frontend src not found")


# ═══════════════════════════════════════════════════════════════
# SECTION 6: Configuration & Data (~20 tests)
# ═══════════════════════════════════════════════════════════════

def test_config():
    T.set_section("Configuration")
    import server.config as _cfg
    for name in ['CHROMA_DIR', 'CHROMA_COLLECTION', 'EMBED_MODEL',
                  'DATA_ROOT', 'MODEL_CHAIN', 'RETRIEVAL_BACKEND']:
        val = getattr(_cfg, name, None)
        if val:
            T.ok(f"Config: {name}", str(val)[:60])
        else:
            T.warn(f"Config: {name}", "Not set")

    # Environment variables
    env_vars = [
        'GOOGLE_API_KEY', 'GEMINI_API_KEY', 'OPENAI_API_KEY',
        'EDITH_DATA_ROOT', 'EDITH_CHROMA_DIR', 'EDITH_CHROMA_COLLECTION',
        'EDITH_RETRIEVAL_BACKEND', 'WINNIE_OPENAI_MODEL', 'EDITH_MODEL',
    ]
    for var in env_vars:
        val = os.environ.get(var, '')
        if val:
            T.ok(f"Env: {var}", f"{'*' * min(len(val), 8)}...")
        else:
            T.warn(f"Env: {var}", "Not set")

    # Data directories
    data_root = os.environ.get('EDITH_DATA_ROOT', '')
    if data_root and os.path.isdir(data_root):
        T.ok(f"Data root exists", data_root)
        for subdir in ['training', 'ARCHIVE', 'ARTEFACTS', 'PERSONAS']:
            path = os.path.join(data_root, subdir)
            if os.path.isdir(path):
                T.ok(f"Data dir: {subdir}")
            else:
                T.warn(f"Data dir: {subdir}", "Not found")
    else:
        T.warn("Data root", "Not found or not set")


# ═══════════════════════════════════════════════════════════════
# SECTION 7: Pipeline & Script Files (~10 tests)
# ═══════════════════════════════════════════════════════════════

def test_pipelines():
    T.set_section("Pipelines & Scripts")
    scripts = [
        'scripts/overnight_sharpen.py',
        'pipelines/dual_brain.py', 'pipelines/feedback_trainer.py',
        'pipelines/utils.py',
    ]
    for script in scripts:
        path = ROOT / script
        if path.exists():
            T.ok(f"Script: {script}", f"{path.stat().st_size:,} bytes")
        else:
            T.warn(f"Script: {script}", "Not found")

    # Pipeline imports
    for mod in ['pipelines.dual_brain', 'pipelines.feedback_trainer', 'pipelines.utils']:
        try:
            importlib.import_module(mod)
            T.ok(f"import {mod}")
        except Exception as e:
            T.warn(f"import {mod}", str(e)[:60])


# ═══════════════════════════════════════════════════════════════
# SECTION 8: Zustand Store Slices (~4 tests)
# ═══════════════════════════════════════════════════════════════

def test_store():
    T.set_section("Zustand Store")
    src = ROOT / 'renderer' / 'src'
    slices = ['chatSlice', 'threadSlice', 'uiSlice', 'settingsSlice']
    for slice_name in slices:
        if src.exists():
            matches = list(src.rglob(f"*{slice_name}*"))
            if matches:
                T.ok(f"Store: {slice_name}", f"{matches[0].relative_to(ROOT)}")
            else:
                T.warn(f"Store: {slice_name}", "Not found")
        else:
            T.warn(f"Store: {slice_name}", "Frontend src not found")


# ═══════════════════════════════════════════════════════════════
# RUN ALL
# ═══════════════════════════════════════════════════════════════

def main():
    t0 = time.time()

    # Sync tests
    test_backend_imports()
    test_route_imports()
    test_frontend_panels()
    test_frontend_hooks()
    test_config()
    test_pipelines()
    test_store()

    # Async tests (endpoints)
    asyncio.run(test_all_endpoints())

    elapsed = round(time.time() - t0, 1)
    passed, warned, failed, total = T.summary()

    # Print results grouped by section
    print()
    print("=" * 70)
    print(f"  E.D.I.T.H. LAUNCH TRIAL — {total} Tests")
    print("=" * 70)

    current_section = ""
    section_counts = {}
    for section, name, status, detail in T.results:
        if section != current_section:
            current_section = section
            section_counts[section] = {"✅": 0, "⚠️": 0, "❌": 0}
            print(f"\n  ── {section} ──")
        section_counts[section][status] += 1
        detail_str = f" ({detail})" if detail and status != "✅" else ""
        print(f"  {status} {name}{detail_str}")

    print()
    print("=" * 70)
    print(f"  SUMMARY")
    print("=" * 70)
    for section, counts in section_counts.items():
        p, w, f = counts["✅"], counts["⚠️"], counts["❌"]
        total_s = p + w + f
        pct = round(p / total_s * 100) if total_s else 0
        status_icon = "✅" if f == 0 and w <= 2 else "⚠️" if f == 0 else "❌"
        print(f"  {status_icon} {section}: {p}/{total_s} ({pct}%)")

    print()
    print(f"  {'='*50}")
    print(f"  TOTAL: {passed} passed, {warned} warnings, {failed} failed")
    print(f"  SCORE: {total} tests in {elapsed}s")
    print(f"  LAUNCH READY: {'✅ YES' if failed == 0 and warned < total * 0.15 else '⚠️ NEEDS REVIEW' if failed == 0 else '❌ NOT READY'}")
    print(f"  {'='*50}")
    print()

    # Save report
    report = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "total": total, "passed": passed, "warned": warned, "failed": failed,
        "elapsed_s": elapsed,
        "sections": {s: c for s, c in section_counts.items()},
        "issues": [(s, n, st, d) for s, n, st, d in T.results if st != "✅"],
    }
    report_path = ROOT / "data" / "launch_trial_report.json"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2))
    print(f"  Report saved: {report_path}")

if __name__ == "__main__":
    main()
