# E.D.I.T.H. — Complete Module Wiring Architecture

> **Verified 2026-02-26 14:17 CT** · 134 server modules · 36 route files · ~312 registered endpoints · 30 frontend panels · 15 components · 12 hooks · 70,625 backend lines · 15,813 panel lines · 21,152 CSS lines · **285/285 frontend fetch() calls wired (100%)**

---

## Part 1 — Frontend Panels → Backend Wiring

Every panel in `renderer/src/panels/` and the backend modules + route files that serve it.

| # | Panel | Lines | Fetch Calls | Backend Modules | Route Files | Status |
|---|-------|-------|-------------|-----------------|-------------|--------|
| 1 | **ChatPanel** | 1,704 | 23 | `completions.py`, `backend_logic.py`, `session_memory.py` | `brain.py`, `streams.py` | ✅ |
| 2 | **LibraryPanel** | 1,478 | 21 | `chroma_backend.py`, `index_pedagogy.py`, `auto_annotator.py` | `library.py`, `indexing.py`, `brain.py` | ✅ |
| 3 | **GraphPanel** (Atlas) | 1,218 | 19 | `knowledge_graph.py`, `graph_vector_engine.py`, `vector_mapping.py` | `brain.py`, `citadel_api.py` | ✅ |
| 4 | **InspectorPanel** | 826 | 6 | `paper_deconstructor.py`, `citation_formatter.py` | `brain.py` | ✅ |
| 5 | **MapPanel** | 809 | 12 | `google_earth_bridge.py`, `vector_mapping.py` | `connectors_hub.py`, `earth.py` | ✅ |
| 6 | **OpenAlexPanel** (Discover) | 807 | 11 | `openalex.py`, `shadow_discovery.py`, `discovery_mode.py` | `openalex.py`, `brain.py` | ✅ |
| 7 | **NotesPanel** | 677 | 16 | `export_notes.py` | `notes.py` | ✅ |
| 8 | **SettingsPanel** | 680 | 24 | `resilience.py`, `connectors_full.py`, `config.py`, `model_registry.py` | `connectors_hub.py`, `models.py`, resilience (inline) | ✅ |
| 9 | **NeuralHudPanel** | 651 | 8 | `neural_health_hud.py`, `metabolic_monitor.py`, `hw_monitor.py` | `system.py`, `brain.py` | ✅ |
| 10 | **ForensicWorkbenchPanel** | 637 | 7 | `forensic_audit.py`, `sniper_audit.py`, `method_lab.py` | `sniper.py`, `brain.py` | ✅ |
| 11 | **DoctorPanel** | 636 | 17 | `doctor.py`, `citadel_boot.py`, `monitoring.py` | `doctor.py`, `system.py` | ✅ |
| 12 | **RunsPanel** | 635 | 23 | `training_devops.py`, `training_tools.py`, `lora_trainer.py` | `training.py`, `orchestration.py` | ✅ |
| 13 | **TrustCenterPanel** | 535 | 11 | `trust_center.py`, `security.py`, `security_hardening.py` | `security.py`, trust_center (prefix) | ✅ |
| 14 | **SetupWizard** | 527 | 6 | `drive_initialization.py`, `vault_config.py` | `vault.py` | ✅ |
| 15 | **WelcomePage** | 525 | 5 | `backend_logic.py`, `citadel_boot.py` | `citadel_api.py` | ✅ |
| 16 | **SocraticChamberPanel** | 494 | 9 | `socratic_navigator.py`, `socratic_coach.py`, `committee.py` | `brain.py`, `socratic.py`, `cognitive.py` | ✅ |
| 17 | **CommandPalette** | 478 | 16 | All backend modules (search/discovery) | `brain.py`, `search.py` | ✅ |
| 18 | **CausalLabPanel** | 446 | 17 | `causal_engine.py`, `causal_discovery.py`, `causal_raytracing.py` | `causal.py` | ✅ |
| 19 | **DatasetsPanel** | 413 | 9 | `chroma_backend.py`, `stata_bridge.py` | `brain.py` | ✅ |
| 20 | **MissionMapPanel** | 334 | 8 | `mission_runner.py`, `mission_templates.py` | `missions.py` | ✅ |
| 21 | **DevOpsPanel** | 174 | 3 | `training_devops.py`, `infrastructure.py` | `system.py`, `orchestration.py` | ✅ |
| 22 | **ToolsPanel** | 165 | 1 | `method_lab.py`, `export_academic.py` | inline main.py | ✅ |
| 23 | **OraclePanel** | 165 | 2 | `oracle_engine.py`, `jarvis_layer.py` | `jarvis.py` | ✅ |
| 24 | **DocumentViewer** | 155 | — | `chroma_backend.py` | `library.py` | ✅ |
| 25 | **CognitivePanel** | 144 | 4 | `cognitive_engine.py`, `semantic_drift.py` | `cognitive.py` | ✅ |
| 26 | **RhythmPanel** | 136 | 1 | `operational_rhythm.py` | `system.py` | ✅ |
| 27 | **ErrorBoundary** | 104 | 1 | — | — | ✅ |
| 28 | **IndexingBanner** | 103 | 3 | `chroma_backend.py` | `indexing.py` | ✅ |
| 29 | **ThreadSidebar** | 102 | — | `session_memory.py` | `brain.py` | ✅ |
| 30 | **ToastProvider** | — | — | — | — | ✅ (utility) |

---

## Part 2 — Route Files (36 files, ~312 endpoints)

Every file in `server/routes/` and all endpoints it registers.

### Active Route Files (endpoints via `@router`)

| Route File | Lines | Endpoints | Prefix | Key Routes |
|-----------|-------|-----------|--------|------------|
| `brain.py` | 764 | 40 | — | `/api/chat`, `/api/query`, `/api/status`, `/api/search/*`, `/api/socratic/*`, `/api/library/*`, `/api/graph/*` |
| `connectors_hub.py` | 560 | 26 | — | `/api/connectors/*` (Zotero, Mendeley, Overleaf, Notion, MathPix, Google Scholar) |
| `jarvis.py` | 266 | 23 | — | `/api/jarvis/*`, `/api/oracle/*`, `/api/dream/*`, `/api/analysis/*`, `/api/memo/*` |
| `causal.py` | 370 | 21 | — | `/api/causal/*` (simulate, guardrails, dag, raycast, test, robustness) |
| `intelligence.py` | 463 | 15 | — | `/api/intelligence/*` (reason, deep-dive, hypothesis, evidence, synthesize) |
| `streams.py` | 209 | 14 | — | `/api/stream/*`, `/api/subconscious/*`, SSE endpoints |
| `cognitive.py` | 219 | 14 | — | `/api/cognitive/*` (process, state, drift, socratic/question, socratic/evaluate) |
| `citadel_api.py` | 166 | 13 | — | `/api/hybrid/*`, `/api/pedagogy/*`, `/api/simulation/shock`, `/api/focus/*`, `/api/atlas/lod`, `/api/theme`, `/api/boot`, `/api/audit/recent`, `/api/rag/priority` |
| `orchestration.py` | 293 | 12 | — | `/api/orchestration/*` (pipeline, status, jobs, schedule, cancel) |
| `system.py` | 218 | 12 | — | `/api/system/*` (health, logs, env, restart, cleanup, memory) |
| `antigravity.py` | 129 | 10 | — | `/api/antigrav/*` (analysis, perspective, memo, status, challenge) |
| `integrations.py` | 176 | 8 | — | `/api/integrations/*` (export, import, bridges, sync) |
| `missions.py` | 166 | 8 | `/api/missions` | `/templates`, `/create`, `/list`, `/{id}/status`, `/{id}/cancel`, `/{id}/stream`, `/{id}/artifact`, `/active` |
| `security.py` | 101 | 6 | — | `/api/bolt/heartbeat-sync`, `/api/security/anomaly/*`, `/api/security/soul/*`, `/api/lockdown`, `/api/auth/*`, `/api/manifest/verify` |
| `earth.py` | 273 | 5 | — | `/api/earth/kml-export`, `/api/earth/satellite`, `/api/earth/regions`, `/api/earth/overlay`, `/api/earth/geocode` |
| `event_bus.py` | 68 | 5 | — | `/api/events/*` (subscribe, emit, list, status, history) |
| `openalex.py` | 86 | 5 | — | `/api/openalex/*` (search, works, recommend, import, status) |
| `sniper.py` | 195 | 5 | `/api/sniper` | `/audit`, `/defend`, `/replicate`, `/geospatial`, `/status` |
| `vault.py` | 214 | 4 | — | `/api/vault/init`, `/api/vault/on-mount`, `/api/vault/save-artefact`, `/api/session/archive` |
| `cockpit.py` | 78 | 4 | — | `/api/cockpit/atlas`, `/api/cockpit/topology`, `/api/cockpit/clusters`, `/api/cockpit/status` |
| `notes.py` | 94 | 4 | `/api/notes` | ` ` (list), `/draft`, `/commit`, `/{note_id}` (delete) |
| `ferrari.py` | 319 | 3 | — | `/api/ferrari/*` (sprint, status, results) |
| `training.py` | 90 | 3 | — | `/api/training/*` (start, status, data) |
| `socratic.py` | 61 | 1 | — | `/api/socratic/challenge` |
| `pipelines.py` | 36 | 1 | — | `/api/pipelines/run` |

### Proxy/Delegator Route Files (endpoints via `getattr()` dynamic wiring)

These files use `router.get(path)(getattr(module, fn))` instead of `@router` decorators:

| Route File | Lines | Endpoints | Delegates To |
|-----------|-------|-----------|-------------|
| `library.py` | 22 | ~4 | `server.backend_logic` |
| `indexing.py` | 23 | ~3 | `server.backend_logic` |
| `research.py` | 24 | ~3 | `server.backend_logic` |
| `search.py` | 30 | ~3 | `server.backend_logic` |
| `chat.py` | 18 | ~2 | `server.backend_logic` |
| `doctor.py` | 22 | ~2 | `server.backend_logic` |
| `export.py` | 23 | ~2 | `server.backend_logic` |
| `reasoning.py` | 20 | ~2 | `server.backend_logic` |

### Non-Endpoint Route Files

| Route File | Lines | Purpose |
|-----------|-------|---------|
| `__init__.py` | 33 | Package init |
| `HANDLER_MAP.py` | 63 | Route→handler lookup table |
| `models.py` | 197 | Pydantic request/response models |

---

## Part 3 — Inline `main.py` Routes (37 endpoints, 7,402 lines)

Routes registered directly on the FastAPI `app` object instead of through route files.

| Route | Line | Method | Purpose |
|-------|------|--------|---------|
| `/api/nyt/search` | 5752 | GET | NYT article search |
| `/api/nyt/policy` | 5759 | GET | NYT policy tracker |
| `/api/nyt/popular` | 5766 | GET | NYT popular articles |
| `/api/nyt/top` | 5770 | GET | NYT top stories |
| `/api/nyt/status` | 5774 | GET | NYT bridge status |
| `/oauth/mendeley/start` | 5792 | GET | Mendeley OAuth init |
| `/oauth/mendeley/callback` | 5801 | GET | Mendeley OAuth callback |
| `/api/mendeley/status` | 5823 | GET | Mendeley connection status |
| `/api/mendeley/sync` | 5827 | POST | Mendeley library sync |
| `/api/mendeley/documents` | 5837 | GET | Mendeley document list |
| `/api/cockpit/atlas` | 6141 | POST | Cockpit atlas overlay |
| `/api/cockpit/topology` | 6150 | POST | Cockpit topology map |
| `/api/cockpit/clusters` | 6156 | GET | Cockpit k-means clusters |
| `/api/cockpit/status` | 6166 | GET | Cockpit full status |
| `/api/metrics/routes` | 6623 | GET | Route metrics dashboard |
| `/api/method/decode` | 6645 | POST | Method name decoder |
| `/api/export/overleaf` | 6712 | POST | Export to Overleaf LaTeX |
| `/api/tools/flashcard/stats` | 6741 | GET | Flashcard statistics |
| `/api/suggestions` | 6772 | GET | Auto-complete suggestions |
| `/api/reclassify` | 6848 | POST | Reclassify document AI |
| `/api/activity/log` | 6974 | POST | Activity logger |
| `/api/tools/flashcard` | 6985 | POST | Create flashcard |
| `/api/export/bibtex` | 7026 | POST | Export BibTeX |
| `/api/chat/followups` | 7083 | POST | Generate follow-up questions |
| `/api/chat/debate` | 7102 | POST | Multi-model debate |
| `/api/library/gaps` | 7121 | GET | Literature gap analysis |
| `/api/library/method-audit` | 7146 | GET | Method audit |
| `/api/library/data-overlap` | 7168 | GET | Dataset overlap detector |
| `/api/library/author-network` | 7187 | GET | Co-author network graph |
| `/api/library/temporal` | 7221 | GET | Temporal citation trends |
| `/api/annotations/search` | 7245 | GET | Annotation search |
| `/api/library/notes` | 7252 | POST | Library inline notes |
| `/api/library/cite` | 7274 | GET | Citation formatter |
| `/api/vault/health` | 7300 | GET | Vault health check |
| `/api/export/csv` | 7338 | GET | Export library CSV |
| `/api/library/mission-history` | 7359 | GET | Mission run history |
| `/{full_path:path}` | 7386 | GET | SPA fallback (catch-all) |

---

## Part 4 — `resilience.py` Self-Registered Routes (12 endpoints)

Registered via `register_resilience_routes(app)` called at `main.py:5856`.

| Route | Line | Method | Purpose |
|-------|------|--------|---------|
| `/api/resilience/status` | 631 | GET | Full resilience layer status |
| `/api/resilience/cache/stats` | 642 | GET | Response cache statistics |
| `/api/resilience/cache/invalidate` | 646 | POST | Clear response cache |
| `/api/resilience/breakers` | 651 | GET | Circuit breaker status |
| `/api/session-costs` | 655 | GET | Accumulated session costs |
| `/api/settings/connector-key` | 664 | POST | Save connector API key |
| `/api/connectors/hub/live-status` | 757 | GET | Connector live status |
| `/api/connectors/test-all` | 796 | POST | Ping all connectors |
| `/api/connectors/rate-limits` | 888 | GET | Rate limit usage |
| `/api/chat/stream` | 907 | GET | SSE streaming chat |
| `/ws/dashboard` | 922 | WS | WebSocket live updates |

---

## Part 5 — `trust_center.py` Prefix-Registered Routes (5 endpoints)

Registered via `include_router(_trust_router)` at `main.py:556`. Prefix: `/api/trust`.

| Route | Line | Method | Purpose |
|-------|------|--------|---------|
| `/api/trust/status` | 32 | GET | Trust center overview |
| `/api/trust/audit-log` | 98 | GET | Audit event log |
| `/api/trust/hardware` | 110 | GET | Hardware attestation |
| `/api/trust/dpa` | 157 | GET | Data processing agreement |
| `/api/trust/logic-trace` | 237 | GET | Logic transparency trace |

---

## Part 6 — Backend Modules (134 files, 70,625 lines)

Every file in `server/*.py`, grouped by subsystem.

### Core Engine (14,408 lines)

| Module | Lines | Purpose | Imported By |
|--------|-------|---------|------------|
| `main.py` | 7,402 | FastAPI app, inline routes, module bootstrapping | Entry point |
| `backend_logic.py` | 1,155 | Central query logic, library cache, RAG chain | `main.py`, route proxies |
| `completions.py` | 1,406 | LLM completion routing (OpenAI, Gemini, Anthropic) | `backend_logic.py`, `brain.py` |
| `config.py` | 130 | Environment config loader | All modules |
| `errors.py` | 229 | Centralized error types | All modules |
| `utils.py` | 90 | Shared utility functions | All modules |
| `logging_config.py` | 94 | Structured logging setup | All modules |
| `__init__.py` | 23 | Package init | — |
| `prompts.py` | 568 | System prompt templates | `completions.py`, `backend_logic.py` |

### AI / Reasoning Engines (9,853 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `cognitive_engine.py` | 1,078 | Cognitive processing, semantic understanding |
| `oracle_engine.py` | 867 | Oracle Q&A, deep research synthesis |
| `antigravity_engine.py` | 1,060 | Perspective shifting, research memos |
| `causal_engine.py` | 1,083 | Causal inference, DAGs, interventions |
| `causal_discovery.py` | 608 | Causal structure learning |
| `causal_raytracing.py` | 429 | Causal pathway tracing |
| `simulation_deck.py` | 1,183 | Monte Carlo simulations, policy shocks |
| `reasoning_enhancements.py` | 452 | Reasoning quality improvements |
| `deep_dive.py` | 533 | Deep research dives |
| `method_lab.py` | 952 | Methodology workbench |
| `method_sandbox.py` | 599 | Method sandbox execution |
| `peer_review.py` | 574 | Simulated peer review |
| `forensic_audit.py` | 834 | Forensic reasoning audit |
| `sniper_audit.py` | 611 | Methodological sniper mode |

### Socratic / Committee (2,724 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `socratic_navigator.py` | 782 | Socratic questioning engine |
| `socratic_coach.py` | 520 | Adaptive Socratic coaching |
| `committee.py` | 1,422 | Multi-perspective committee deliberation |

### Jarvis Layer (1,559 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `jarvis_layer.py` | 1,559 | Oracle, dream engine, memos, Jarvis assistant |

### Knowledge Graph / Vector (2,233 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `knowledge_graph.py` | 616 | Graph construction, traversal |
| `graph_vector_engine.py` | 772 | Graph-vector hybrid queries |
| `vector_mapping.py` | 845 | Vector space mapping, GeoJSON |

### Indexing / Retrieval (5,116 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `chroma_backend.py` | 2,144 | ChromaDB vector store, indexing |
| `chroma_tuning.py` | 155 | ChromaDB collection tuning |
| `index_pedagogy.py` | 611 | Pedagogical indexer (syllabi, exams) |
| `speculative_indexer.py` | 350 | Pre-fetch speculative indexing |
| `prefetcher.py` | 215 | Query result prefetching |
| `retrieval_improvements.py` | 535 | Retrieval quality improvements |
| `retrieval_enhancements.py` | 237 | Additional retrieval features |
| `auto_annotator.py` | 570 | Automatic document annotation |
| `indexing_enhancements.py` | 501 | Indexing pipeline improvements |

### LLM Infrastructure (2,097 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `model_registry.py` | 208 | Model version registry |
| `model_improvements.py` | 454 | Model quality improvements |
| `model_utils.py` | 354 | Model utility functions |
| `mlx_inference.py` | 302 | Apple MLX local inference |
| `mlx_embeddings.py` | 211 | MLX embedding generation |
| `pipeline_utils.py` | 429 | LLM pipeline orchestration |
| `input_sanitizer.py` | 134 | Prompt injection protection |
| `prompt_guard.py` | 184 | Prompt safety guardrails |

### Research / Discovery (3,348 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `discovery_mode.py` | 692 | Research discovery engine |
| `shadow_discovery.py` | 714 | Shadow (serendipity) discovery |
| `paper_deconstructor.py` | 722 | Academic paper parsing |
| `lit_locator.py` | 486 | Literature location finder |
| `openalex.py` | 308 | OpenAlex API bridge |
| `scholarly_repositories.py` | 401 | Repository aggregation |
| `connected_papers_bridge.py` | 121 | Connected Papers API |
| `citation_formatter.py` | 137 | APA/Chicago/BibTeX formatting |
| `research_workflows.py` | 354 | Research workflow automation |
| `grounded_guardrails.py` | 443 | Grounded assertion guardrails |

### External Bridges (2,199 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `notion_bridge.py` | 516 | Notion API integration |
| `mendeley_bridge.py` | 369 | Mendeley reference manager |
| `nyt_bridge.py` | 333 | NYT article search |
| `zotero_bridge.py` | 101 | Zotero library sync |
| `overleaf_bridge.py` | 98 | Overleaf LaTeX export |
| `mathpix_bridge.py` | 102 | MathPix equation OCR |
| `stata_bridge.py` | 116 | Stata .do file generation |
| `anthropic_bridge.py` | 97 | Anthropic Claude API |
| `perplexity_bridge.py` | 96 | Perplexity search API |
| `dagitty_bridge.py` | 130 | DAGitty causal diagram |
| `google_retrieval.py` | 257 | Google search retrieval |
| `google_earth_bridge.py` | 355 | Google Earth Engine |
| `consensus_bridge.py` | 79 | Consensus.app API |
| `connectors_full.py` | 351 | Unified connector manager |

### Security / Authentication (3,677 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `security.py` | 845 | Core security middleware |
| `security_hardening.py` | 836 | Hardened security features |
| `security_improvements.py` | 706 | Security improvement batch |
| `security_enhancements.py` | 392 | Additional security features |
| `security_features.py` | 355 | Security feature flags |
| `rbac.py` | 247 | Role-based access control |
| `session_lock.py` | 206 | Session locking mechanism |
| `anomaly.py` | 138 | Anomaly detection |
| `tls_config.py` | 141 | TLS/HTTPS configuration |
| `biometric_vault.py` | 252 | Touch ID/Keychain (unwired) |

### Citadel Infrastructure (4,853 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `citadel_boot.py` | 1,193 | Boot health checks, 10-point verification |
| `citadel_bridge.py` | 997 | Citadel UI↔backend bridge |
| `citadel_neural_net.py` | 573 | Neural network spine |
| `citadel_connectome_master.py` | 590 | Connectome wiring master |
| `citadel_theme.py` | 276 | Dynamic theme tokens |
| `infrastructure.py` | 1,396 | System infrastructure |

### Memory / Session (1,975 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `session_memory.py` | 472 | Conversation memory |
| `memory_pinning.py` | 462 | Pinned memory management |
| `memory_enhancements.py` | 457 | Memory quality improvements |
| `memory_improvements.py` | 183 | Additional memory features |
| `memory_scaler.py` | 258 | Memory auto-scaling |
| `semantic_drift.py` | 555 | Semantic drift detection |

### System / Operations (3,397 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `resilience.py` | 1,234 | Circuit breakers, caching, resilience routes |
| `event_bus.py` | 600 | EventBus pub/sub system |
| `monitoring.py` | 108 | System monitoring |
| `rate_limiter.py` | 167 | API rate limiting |
| `hw_monitor.py` | 436 | Hardware state monitoring |
| `neural_health_hud.py` | 340 | Neural health dashboard |
| `metabolic_monitor.py` | 763 | System metabolic tracking |
| `operational_rhythm.py` | 190 | Operational rhythm pacing |
| `server_infra.py` | 321 | Server infrastructure utils |

### Training / Fine-Tuning (1,169 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `training_devops.py` | 421 | Training DevOps pipeline |
| `training_tools.py` | 288 | Training data tools |
| `training_enhancements.py` | 480 | Training quality improvements |
| `lora_trainer.py` | 374 | LoRA fine-tuning |

### Vault / Drive (1,241 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `vault_watcher.py` | 155 | Vault file watcher |
| `vault_config.py` | 108 | Vault configuration |
| `drive_initialization.py` | 230 | Soul drive initialization |
| `storage_manager.py` | 236 | Data storage management |
| `bolt_journal.py` | 184 | Bolt drive journaling |

### Export / Publishing (391 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `export_academic.py` | 249 | Academic export (PDF, docx) |
| `export_notes.py` | 142 | Notes export |

### Specialized Subsystems (3,754 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `trust_center.py` | 263 | Trust center dashboard |
| `subconscious_streams.py` | 1,005 | Background processing streams |
| `dream_engine.py` | 517 | Dream engine (overnight processing) |
| `shadow_drafter.py` | 341 | Shadow draft generation |
| `synapse_bridge.py` | 571 | Synapse communication bridge |
| `vibe_coder.py` | 662 | Vibe-coded interactions |
| `wasm_sovereignty.py` | 443 | WebAssembly sovereignty |
| `spatial_audio.py` | 398 | Spatial audio feedback |
| `shared_mode.py` | 111 | Shared mode configuration |
| `doctor.py` | 272 | System diagnostics |
| `analytics.py` | 294 | Usage analytics |

### Mission System (848 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `mission_runner.py` | 470 | Mission execution engine |
| `mission_templates.py` | 378 | Pre-built mission templates |

### UI / Desktop (1,045 lines)

| Module | Lines | Purpose |
|--------|-------|---------|
| `desktop_features.py` | 295 | Electron desktop features |
| `ui_enhancements.py` | 391 | UI improvement batch |
| `api_improvements.py` | 335 | API quality improvements |

### Unwired / Planned

| Module | Lines | Status |
|--------|-------|--------|
| `biometric_vault.py` | 252 | Planned — Touch ID/Keychain |
| `legiscan_bridge.py` | 107 | Unwired by request — TX legislature |
| `pedagogy.py` | 365 | Utility — imported by `index_pedagogy.py` |
| `hybrid_engine.py` | 668 | Utility — imported by `main.py` |

---

## Part 7 — Frontend Components (15 files, 3,957 lines)

| Component | Lines | Purpose |
|-----------|-------|---------|
| `CockpitView.tsx` | 1,107 | Full cockpit dashboard view |
| `CommandPalette.tsx` | 449 | ⌘K command palette (duplicate of panel) |
| `ResilienceUI.tsx` | 379 | EventBus toasts, connector status, overlay |
| `ExplanatoryModes.tsx` | 316 | Research/Analysis/Synthesis mode router |
| `LaunchReadiness.tsx` | 302 | Error boundaries, skeletons, offline indicator |
| `OnboardingWizard.tsx` | 229 | First-run onboarding flow |
| `ActionComponents.tsx` | 204 | Reusable action buttons and controls |
| `NavRail.tsx` | 193 | Vertical navigation rail |
| `GlobalComposer.tsx` | 187 | Floating input composer |
| `StateWelding.tsx` | 161 | State synchronization |
| `SoulGauge.tsx` | 129 | Soul drive health gauge |
| `StressTest.tsx` | 90 | System stress test runner |
| `ModeSwitcher.tsx` | 88 | Intent mode switcher UI |
| `LoadingSkeleton.tsx` | 69 | Loading shimmer skeleton |
| `EmptyState.tsx` | 54 | Empty state placeholder |

---

## Part 8 — Hooks (12 files, 1,571 lines)

| Hook | Lines | Purpose |
|------|-------|---------|
| `usePanelImprovements.ts` | 235 | Panel UX improvement hook |
| `useGestureEngine.ts` | 174 | Touch gesture recognition |
| `useSpringPhysics.ts` | 138 | Spring animation physics |
| `useHardwareProfile.ts` | 135 | Hardware capability detection |
| `useKeyboardShortcuts.ts` | 115 | Global keyboard shortcuts |
| `useApiAction.ts` | 116 | Fetch + loading/error state |
| `useActiveTabPurge.ts` | 108 | Tab memory purging |
| `useScrollRestoration.ts` | 54 | Scroll position persistence |
| `useDebounce.ts` | 53 | Debounce hook |
| `useMediaQuery.ts` | 42 | Responsive breakpoint hook |
| `useTouchGestures.ts` | — | Four-finger swipe gestures |

---

## Part 9 — Store (`store.ts`, 643 lines)

**Active state fields**: `activeTab`, `activeMode`, `modeFocusPanel`, `backendConnected`, `setupComplete`, `driveStatus`, `sourcePolicy`, `chatMode`, `theme`, `verifyMode`, `messages`, `pinnedContext`, `graphFilter`

**Active methods**: `setActiveTab`, `setActiveMode`, `setModeFocusPanel`, `setBackendConnected`, `setSetupComplete`, `setDriveStatus`, `setTheme`, `toggleTheme`, `clearMessages`, `addMessage`, `pinContext`, `unpinContext`

**Tech debt — unused store methods** (~30): `addCustomMission`, `removeCustomMission`, `missionFavorites`, `toggleMissionFavorite`, `addRecentSearch`, `recentSearches`, `pinnedAnswers`, `unpinAnswer`, `focusDocument`, `clearDocFocus`, `dismissToast`, `setGraphFilter`, `selectNode`, `setActiveQuery`, `setSetupComplete`, `setVerifyMode`, `dragPayload`, `emptySelection`, `driveId`, `drivePath`, `createdAt`, `graphFilter`

---

## Part 10 — Lib Files (7 files, 1,095 lines)

| File | Lines | Purpose |
|------|-------|---------|
| `citadel_master_ui_connector.ts` | 447 | Citadel nervous system bridge |
| `a11y.ts` | 161 | Accessibility setup and utilities |
| `telemetry.ts` | 129 | Frontend telemetry collection |
| `fetchInterceptor.ts` | 97 | Auto JWT auth/retry/dedup on all fetch() |
| `healthChannel.ts` | 98 | Health check polling channel |
| `skinnyMode.ts` | 91 | Reduced-feature skinny mode |
| `fetchCache.ts` | 72 | Client-side fetch response cache |

---

## Part 11 — CSS Stylesheets (21,152 lines)

| File | Lines | Purpose |
|------|-------|---------|
| `panels.css` | 3,302 | All panel layouts and styles |
| `library.css` | 3,234 | Library panel detail styles |
| `shell.css` | 2,662 | App shell, nav, chrome |
| `discovery.css` | 1,874 | Discovery/OpenAlex styles |
| `controls.css` | 1,062 | Form controls, inputs, buttons |
| `components.css` | 839 | Component-specific styles |
| `neural-hud.css` | 806 | Neural HUD panel styles |
| `cockpit.css` | 666 | Cockpit view styles |
| `sensory-engineering.css` | 614 | Sensory feedback animations |
| `resilience-ui.css` | 498 | Resilience overlay styles |
| `responsive.css` | 455 | Responsive breakpoints |
| `chat-panel.css` | 398 | Chat panel detail styles |
| `explanatory-modes.css` | 262 | Mode switcher styles |
| `neural-spine.css` | 218 | Neural spine animations |
| `launch-readiness.css` | 164 | Error boundary/skeleton styles |
| `tools-panel.css` | 292 | Tools panel styles |
| `README.css` | 42 | Documentation (not imported) |

---

## Part 12 — App Shell (`App.tsx`, 1,041 lines)

- **22 lazy-loaded panels** registered in `NAV_TABS` and `TabContent` switch
- **3 lazy-loaded components**: `ExplanatoryModeRouter`, `SoulGauge`, `StateWelding`
- **Tab sections**: 11 main tabs, 11 utility tabs
- **System features**: session persistence, notification center, undo/redo, keyboard shortcuts, drag-and-drop indexing, JWT refresh/revoke, responsive layout, theme switcher, onboarding wizard, Ghost Protocol lockout
- **Citadel spine**: Neural spine state, hardware pulse, self-healing indicator

---

## Part 13 — Documentation (20 files)

| File | Purpose |
|------|---------|
| `ARCHITECTURE.md` | System architecture overview |
| `AUDIT_REPORT.md` | Codebase audit report |
| `BRAIN_OS.md` | Brain OS specification |
| `CONNECTOR_SETUP.md` | External connector setup guide |
| `DATA_CLASSIFICATION.md` | Data classification policy |
| `DATA_GUIDE.md` | Data management guide |
| `DATA_INGESTION_PIPELINE.md` | Ingestion pipeline spec |
| `DPA.md` | Data processing agreement |
| `INCIDENT_RESPONSE.md` | Incident response plan |
| `LIFECYCLE.md` | Application lifecycle spec |
| `MODULE_WIRING_MAP.md` | This file |
| `PRIVACY.md` | Privacy overview |
| `PRIVACY_AND_DATA_FLOW.md` | Privacy data flow analysis |
| `PRIVACY_POLICY.md` | End-user privacy policy |
| `SDLC.md` | Software development lifecycle |
| `SOVEREIGN_ARCHITECTURE.md` | Sovereignty/data residency spec |
| `SUBPROCESSORS.md` | Third-party subprocessor list |
| `TRAINING_GUIDE.md` | Model training guide |
| `USER_MANUAL.md` | End-user manual |
| `WHAT_EDITH_CAN_DO.md` | Capability description |

---

## Part 14 — Codebase Totals

| Category | Files | Lines |
|----------|-------|-------|
| Backend modules (`server/*.py`) | 134 | 70,625 |
| Route files (`server/routes/*.py`) | 36 | 5,686 |
| Frontend panels (`panels/*.tsx`) | 30 | 15,813 |
| Frontend components (`components/*.tsx`) | 15 | 3,957 |
| App shell (`App.tsx`) | 1 | 1,041 |
| Store (`store.ts`) | 1 | 643 |
| Hooks (`hooks/*.ts`) | 12 | 1,571 |
| Lib utilities (`lib/*.ts`) | 7 | 1,095 |
| CSS stylesheets | 17 | 21,152 |
| Documentation | 20 | — |
| **Total** | **~273** | **~121,583** |

### Endpoint Summary

| Source | Endpoints |
|--------|-----------|
| Route files (`@router.*`) | 258 |
| `main.py` inline (`@app.*`) | 37 |
| `resilience.py` (self-registered) | 12 |
| `trust_center.py` (prefix-registered) | 5 |
| **Total registered endpoints** | **~312** |

### Wiring Health

| Metric | Value |
|--------|-------|
| Frontend panels with backend routes | 30/30 (100%) |
| Frontend fetch() calls with backends | 285/285 (100%) |
| Route files registered in main.py | 36/36 (100%) |
| Duplicate routes | 0 |
| Orphan panels (no imports) | 0 |
| Unwired modules (intentional) | 2 (`biometric_vault.py`, `legiscan_bridge.py`) |

---       

## Part 12 — Autopilot Event Bus (8 auto-triggers)

> **Added 2026-02-26** — All wired in `server/event_bus.py` `register_all_subscribers()`

| Event | Handler | What It Does |
|-------|---------|-------------|
| `paper.indexed` | `auto_classify` | Detect method (DiD/IV/RDD/etc) + topic (Labor/Health/etc), update Chroma metadata |
| `paper.indexed` | `auto_relate` | Find 5 similar papers by cosine distance, log to `paper_relations.jsonl` |
| `paper.indexed` | `reading_init` | Set reading progress to "unread" |
| `paper.focused` | `reading_focused` | Mark paper as "reading" when user views it |
| `paper.deconstructed` | `reading_done` | Mark paper as "done" after forensic breakdown |
| `chat.response` | `training_capture` | Save audit-clean chat turns to `edith_master_train.jsonl` |
| `chat.response` | `method_suggest` | Detect RQs ("effect of X on Y"), log to RQ evolution tracker |
| `export.started` | `export_review` | Pre-export Reviewer 2 checks, save warnings to `pre_export_review.json` |

### Autopilot Status Endpoint

`GET /api/autopilot/status` → Returns: trigger list, counts (relations, claims, training pairs, RQ versions), event bus status, reading progress summary, and full wiring map.

### Chat Intelligence (Inline)

- **Confidence badge**: 🟢/🟡/🔴 computed from source count + citation coverage + hedging detection
- **Method suggestion**: Auto-appended when RQ detected — includes Stata commands

