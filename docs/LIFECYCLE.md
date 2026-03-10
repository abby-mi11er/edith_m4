# E.D.I.T.H. — Lifecycle of a Thought

> How a query travels from your fingertips through the API nervous system,
> into the Bolt's Soul, and back again.

---

## 1 · The Ignition (Hardware Handshake)

When you launch the app, the Electron shell performs a "Physical Soul" check.

| Step | Module | What it does |
|------|--------|-------------|
| **Detect** | [driveDetection.js](../electron/driveDetection.js) | Polls `/Volumes` every 1.5 s for `.edith_drive.json` sentinel |
| **Gate** | [citadel_boot.py](../server/citadel_boot.py) | Runs the "Cerulean Pulse" — verifies the Bolt's UUID against encrypted key |
| **Weld** | [citadel_boot.py → StateWelder](../server/citadel_boot.py) | Reads `Connectome/Snapshots/state_weld.json`; restores open tabs, scroll position, active document IDs |

> On mount, `driveDetection.js` posts to `/api/set_data_root` and `/api/index/run`.
> On unmount, it posts to `/api/drive_lost`, triggering Ghost Protocol.

---

## 2 · The Input (Frontend & Command Routing)

You type a question into the `GlobalComposer.tsx` (the universal input bar).

| Step | Module | What it does |
|------|--------|-------------|
| **Compose** | [GlobalComposer.tsx](../renderer/src/components/GlobalComposer.tsx) | Captures text, selects mode (grounded/committee/quick), passes to ChatPanel |
| **Stream** | [ChatPanel.tsx](../renderer/src/panels/ChatPanel.tsx) | Opens SSE fetch to `/chat/stream` with `ChatRequest` payload |
| **Route** | [jarvis_layer.py](../server/jarvis_layer.py) | If it's a `/command`, routes directly to the tool; otherwise passes to the Brain |

---

## 3 · The Retrieval (Searching the Connectome)

This is where the "Soul" on the Bolt comes alive.

| Step | Module | What it does |
|------|--------|-------------|
| **Classify** | [main.py → `_classify_depth()`](../server/main.py) | Routes query to `quick` / `standard` / `debate` depth |
| **Vector Search** | [chroma_backend.py → `retrieve_local_sources()`](../server/chroma_backend.py) | BM25 hybrid search into `Connectome/Vectors/` on the Bolt; adaptive `top_k` scaled by hardware profile |
| **Graph Expansion** | [cognitive_engine.py → `graph_enhanced_retrieve()`](../server/cognitive_engine.py) | Finds related scholars and theories via knowledge graph traversal |
| **Google Fallback** | [google_retrieval.py](../server/google_retrieval.py) | If local sources are empty, falls back to Google Retrieval API with circuit breaker |
| **Temporal Rerank** | [retrieval_enhancements.py](../server/retrieval_enhancements.py) | Boosts recent sources, deduplicates near-identical chunks |

---

## 4 · The Reasoning (The Committee)

Now E.D.I.T.H. has raw data. It needs to "think."

| Step | Module | What it does |
|------|--------|-------------|
| **Committee Mode** | [committee.py → `run_committee_streaming()`](../server/committee.py) | On M4: spins up multi-agent debate (Methodologist, Librarian, Analyst, Devil's Advocate, Citator, etc.) |
| **Socratic Check** | [socratic_navigator.py](../server/socratic_navigator.py) | Flags contradictory evidence; generates Socratic questions |
| **Model Cascade** | [completions.py](../server/completions.py) | Committee → Local MLX (quick) → Winnie (OpenAI FT) → Gemini fallback |
| **Answer Planning** | [main.py → `plan_answer_outline()`](../server/main.py) | For `debate` depth: generates structured outline before synthesis |

> Model routing: M4 = Committee (parallel agents) → M2 = Focus (single fast path).
> Quick queries hit local MLX without any API call.

---

## 5 · The Synthesis & Audit (The Answer Factory)

Before you see a single word, the system performs a quality check.

| Step | Module | What it does |
|------|--------|-------------|
| **Claim Audit** | [main.py → `audit_answer()`](../server/main.py) | Compares each claim against source text; flags unsupported assertions |
| **RAG Enforcement** | [grounded_guardrails.py → `enforce_rag_only()`](../server/grounded_guardrails.py) | If the AI "hallucinates" a citation not in the Corpus, the audit fails → regeneration |
| **Corrections** | [main.py → `apply_corrections()`](../server/main.py) | Auto-patches flagged claims using source evidence |
| **Citation Format** | [citation_formatter.py](../server/citation_formatter.py) | Wraps sources in APSA/Chicago style |
| **Citation Middleware** | [grounded_guardrails.py → `citation_middleware()`](../server/grounded_guardrails.py) | Scans for author mentions, appends inline citations |

---

## 6 · The Stream (The Sensory UX)

The answer "pulses" into the UI via Server-Sent Events.

| Step | Module | What it does |
|------|--------|-------------|
| **SSE Tokens** | [ChatPanel.tsx](../renderer/src/panels/ChatPanel.tsx) | `fetch('/chat/stream')` → progressive token rendering |
| **Neural HUD** | [NeuralHudPanel.tsx](../renderer/src/panels/NeuralHudPanel.tsx) | Polls `/api/hud/snapshot` every 5 s: tokens/sec, memory pressure, active lobe, metabolic stream |
| **Soul Gauge** | [SoulGauge.tsx](../renderer/src/components/SoulGauge.tsx) | Breathing glow: green = healthy Bolt connection; double-tap = soul verification |
| **Stage Events** | SSE `event: stage` | Sends `routing` → `retrieving` → `committee` → `generating` → `auditing` → `done` |

---

## 7 · The Eject (Ghost Protocol)

When you pull the Bolt or close the lid:

| Step | Module | What it does |
|------|--------|-------------|
| **Heartbeat** | [security_hardening.py → `BoltHeartbeat`](../server/security_hardening.py) | 5 s Bolt poll; auto-triggers on disconnect |
| **RAM Wipe** | [security_hardening.py → `secure_wipe_ram()`](../server/security_hardening.py) | Clears ResponseCache, flushes MLX VRAM, overwrites env vars |
| **Final Weld** | [citadel_boot.py → `save_state_weld()`](../server/citadel_boot.py) | Writes tab state, scroll position, chat history, connectome hash to Bolt |
| **Ghost Mode** | UI turns red | The Mac is a hollow shell; the Soul is in your pocket |

---

## The Pedagogy of Winnie

How Winnie evolves from a generic LLM to a political economy specialist.

### Tier 1 — The Forge (Feedback Loop)

| Module | What it does |
|--------|-------------|
| [feedback.py](../edith/feedback.py) + [feedback.sqlite3](../feedback.sqlite3) | Every correction you make is tagged as "expert-gold" training data |
| [shadow_discovery.py](../server/shadow_discovery.py) | Finds concepts you've researched but Winnie hasn't internalized |
| [feedback_trainer.py](../pipelines/feedback_trainer.py) | Converts feedback into fine-tuning batches |

### Tier 2 — Fine-Tuning (The "Winnie-v1" Update)

| Module | What it does |
|--------|-------------|
| [build_master_training.py](../scripts/build_master_training.py) | Pulls from feedback.sqlite3, comps essays, gold summaries |
| [completions.py](../server/completions.py) | Routes to `ft:gpt-4o-mini:winnie-v1` with latency fallback to Gemini |

### Tier 3 — Local Soul Integration (RAG & Memory)

| Module | What it does |
|--------|-------------|
| [memory_pinning.py](../server/memory_pinning.py) | Pinned facts become permanent prompt context |
| [knowledge_graph.py](../server/knowledge_graph.py) + [graph_vector_engine.py](../server/graph_vector_engine.py) | Feeds the exact "neural neighborhood" of your query |
| [index_pedagogy.py](../server/index_pedagogy.py) | Learns how you want information structured from syllabi and exams |

### Tier 4 — The Nightly Dream

| Module | What it does |
|--------|-------------|
| [dream_engine.py → `DreamEngine.dream()`](../server/dream_engine.py) | At 3 AM on M4: scans reasoning traces, finds contradictions, generates Bridge Notes |
| [dream_engine.py → `find_bridges()`](../server/dream_engine.py) | Cross-pollinates between dissertation subfields (welfare policy ↔ criminal governance) |
| [dream_engine.py → `_detect_gaps()`](../server/dream_engine.py) | Flags literature gaps for next fine-tuning batch |

---

## Data Flow Summary

| Layer | Module | Location |
|-------|--------|----------|
| **Search** | `chroma_backend.py` | Bolt (Vectors) |
| **Logic** | `cognitive_engine.py` + `committee.py` | Mac (CPU/GPU) |
| **Memory** | `session_memory.py` + `memory_pinning.py` | Bolt (SQLite) |
| **UI** | `ChatPanel.tsx` + `NeuralHudPanel.tsx` | Mac (RAM) |
| **Security** | `security_hardening.py` | Mac → Bolt → Wipe |
| **Growth** | `dream_engine.py` + `feedback.py` | Bolt overnight |
