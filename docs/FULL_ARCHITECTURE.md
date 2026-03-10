# E.D.I.T.H. — Full Architecture (Updated)

Updated: 2026-03-04

This document reflects the current architecture and wiring for the live Edith desktop stack, including the recent fixes for:
- PDF-grounded retrieval in chat
- class-based library organization
- datasets visibility from Bolt files
- chat scroll/trackpad behavior

## 0) Source Snapshot (Generated)

From `docs/architecture_snapshot.json` (generated 2026-03-04):

| Area | Files | Lines |
|---|---:|---:|
| `server/` | 180 | 87,026 |
| `renderer/` | 109 | 50,864 |
| `scripts/` | 87 | 23,401 |
| `tests/` | 19 | 7,915 |
| `pipelines/` | 13 | 4,341 |
| `electron/` | 8 | 3,066 |
| `edith/` | 6 | 1,269 |
| **Total** | **422** | **177,882** |

Route snapshot from the same generation:
- Total routes: 577
- API routes (`/api/*`): 566
- Methods: GET 223, POST 330, DELETE 13

## 1) Runtime Topology

```mermaid
graph TD
    Electron["Electron Shell\nmain.js + preload.js"]
    Renderer["React Renderer\nrenderer/src"]
    Backend["FastAPI Backend\nserver/main.py"]
    Chroma["ChromaDB\n/path/to/drive/ChromaDB"]
    Vault["Data Root\n/path/to/drive/Library"]
    AppState["App State\n~/Library/Application Support/Edith"]
    Connectors["External Connectors\nOpenAlex, NYT, Mendeley, etc."]

    Electron --> Renderer
    Electron --> Backend
    Renderer --> Backend
    Backend --> Chroma
    Backend --> Vault
    Backend --> AppState
    Backend --> Connectors
```

## 2) Canonical Paths

- Source workspace: `/path/to/edith`
- Installed backend bundle: `/Applications/Edith.app/Contents/Resources/edith_backend`
- Runtime env file: `~/Library/Application Support/Edith/.env`
- Runtime data root: `/path/to/drive/Library`
- Runtime vector store: `/path/to/drive/ChromaDB`
- Active collection: `edith_docs_pdf`

## 3) Boot Sequence

1. Electron starts via `electron/main.js`.
2. Electron spawns backend launcher `desktop_launcher.py`.
3. Launcher resolves/validates Chroma path and sets env.
4. Uvicorn starts `server.main:app`.
5. `server/main.py` registers routers and startup services.
6. Library cache warmup and infrastructure gates complete.
7. Renderer panel calls hit `/api/*` and `/chat/stream`.

## 4) Frontend Architecture

Primary shell and routing:
- `renderer/src/App.tsx`
- `renderer/src/components/PanelNav.tsx`

Panel map (23 active panel IDs in `PANEL_MAP`):
- `home`, `chat`, `agent`, `missions`, `notes`
- `documents`, `search`, `atlas`, `map`, `datasets`
- `causal`, `socratic`, `forensic`, `oracle`, `tools`
- `hud`, `doctor`, `runs`, `devops`, `rhythm`, `settings`
- plus `cockpit`, `cognitive`

State and infra:
- Zustand store: `renderer/src/store/*`
- Global fetch middleware: `renderer/src/lib/fetchInterceptor.ts`
- Resilience UI bridge: `renderer/src/components/ResilienceUI.tsx`

Recent UX fix:
- `renderer/src/panels/ChatPanel.tsx`
- Removed manual wheel hijacking in `handleCanvasWheel`; native scrolling now controls chat viewport, improving trackpad behavior.

## 5) Backend Architecture

Entrypoint and core orchestration:
- `server/main.py`
- `server/backend_logic.py`
- `server/completions.py`
- `server/chroma_backend.py`

Route layer (`server/routes`, 44 modules excluding `__init__.py`):
- Core: `brain.py`, `chat.py`, `search.py`, `research.py`, `reasoning.py`, `system.py`, `security.py`
- Library/indexing: `library.py`, `indexing.py`, `library_analytics.py`
- Missions/pipelines/training: `missions.py`, `pipeline.py`, `pipelines.py`, `training.py`
- Tools/research systems: `sniper.py`, `causal.py`, `cognitive.py`, `antigravity.py`, `jarvis.py`, `intelligence.py`
- Connectors: `connectors_hub.py`, `openalex.py`, `mendeley.py`, `nyt.py`, `earth.py`, `integrations.py`
- Platform: `event_bus.py`, `streams.py`, `vault.py`, `cockpit.py`, `ferrari.py`, `flywheel.py`, `flywheel_advanced.py`, `compat.py`, `agent.py`

Route volume snapshot (runtime import of `server.main`):
- Total routes: 577
- `/api/*` routes: 566
- API methods: GET 223, POST 330, DELETE 13

## 6) Retrieval and Chat Wiring

Primary chat path:
- `POST /chat/stream` (from `ChatPanel`)
- Retrieval backend: `server/chroma_backend.py`
- Completion routing: `server/completions.py`

Grounding path:
1. Query normalization and expansion.
2. Vector retrieval from collection (`edith_docs_pdf`).
3. Optional rerank/family-cap pruning.
4. Source merge and response synthesis.
5. Citations and source chips returned to UI.

Recent reliability fixes:
- `merge_sources` call path in `server/chroma_backend.py` fixed to handle source lists correctly.
- Doc-type filtering now supports semantic aliases:
  - `paper` includes `empirical_paper`, `theoretical_paper`, `review_paper`, etc.
- This removes the false-zero source issue when `EDITH_DOC_TYPE_FILTER=paper` is set.

## 7) Indexing Architecture (PDF Focus)

Indexer:
- `scripts/chroma_index.py`

Runtime mode now used for launch:
- `EDITH_PDF_ONLY=true`
- `EDITH_CHROMA_COLLECTION=edith_docs_pdf`
- `EDITH_DATA_ROOT=/path/to/drive/Library`

Pipeline:
1. Walk vault tree with skip dirs.
2. Extract text from PDFs.
3. Chunk + embed.
4. Upsert chunks/sections into Chroma.
5. Save incremental manifest to app state.

Key manifest behavior:
- When target collection is empty, manifest hashes are ignored and a full reindex for that collection is forced.

## 8) Library Architecture

Library APIs:
- `GET /api/library`
- `GET /api/library/sources`

Implementation:
- `server/routes/library.py`

How it builds cards:
1. Read Chroma metadata/docs when available.
2. Derive class/topic from deep folder paths.
3. Merge filesystem scan results from data root so files still appear even if not yet indexed.
4. Restrict library listing to readable paper artifacts (PDF-focused).

Class derivation supports:
- `Courses/Active/<Class>/...`
- `Courses/Past/<Class>/...`
- `Research/<Project>/...`
- legacy tier folders (`canon`, `past`, `inbox`, `projects`)

## 9) Datasets Architecture

Datasets API:
- `GET /api/datasets`

Implementation:
- `server/main.py` (`datasets_endpoint`)

Resolution order:
1. Manifest source of truth: `.../Vault/datasets.json` (if present)
2. Chroma metadata collection scan (dataset-like extensions)
3. Filesystem fallback scan under data root

Recent fix:
- Filesystem fallback now ensures the Datasets panel is populated from Bolt files even when no manifest exists.

## 10) Storage Model

Chroma:
- Chunks and section embeddings in `edith_docs_pdf` and companion collections.

App state:
- `~/Library/Application Support/Edith`
- holds manifest, progress, telemetry, chat/session data, cache files.

Vault:
- `/path/to/drive/Library`
- canonical user content source for papers and datasets.

## 11) Connector Layer

Connected through route modules and bridge modules in `server/`:
- OpenAlex, Mendeley, NYT, Earth/geo, Notion, Overleaf, MathPix, Zotero, CrossRef/Semantic integrations.

Atlas and discovery UX rely on these connector routes; if keys are missing, the UI remains available but corresponding tools degrade to offline/local behavior.

## 12) Security and Controls

Controls include:
- session lock
- RBAC
- endpoint rate limiting
- audit logging hooks
- resilience/circuit-breaker layer
- optional password gate and token checks

Core files:
- `server/security.py`
- `server/rbac.py`
- `server/rate_limiter.py`
- `server/resilience.py`
- `server/session_lock.py`

## 13) Current Operational Snapshot (from latest local checks)

- Active Chroma collection: `edith_docs_pdf`
- Collection chunk count: growing and live (validated >37k chunks during latest run)
- Library source listing: 1,282 PDFs found from Bolt Library tree
- Class grouping: active in library cache (28 classes detected)
- Datasets endpoint: populated via auto scan (manifest + fallback)
- Chat retrieval with `doc_type_filter=paper`: returns grounded sources after alias fix

## 14) Known Runtime Dependencies

Required for full LLM paths:
- `GOOGLE_API_KEY` for Gemini routes
- optional OpenAI key for OpenAI-backed paths

If keys are missing:
- UI still loads
- local retrieval/library functions still work
- cloud LLM answers and some connector flows fail or fall back

## 15) Files Most Relevant to Launch-Critical Wiring

- Electron launch: `electron/main.js`
- Backend launcher: `desktop_launcher.py`
- App server: `server/main.py`
- Retrieval core: `server/chroma_backend.py`
- Library endpoints: `server/routes/library.py`
- Missions endpoints: `server/routes/missions.py`
- Pipelines status/list endpoints: `server/routes/pipelines.py`
- Indexing pipeline: `scripts/chroma_index.py`
- Chat UI/scroll behavior: `renderer/src/panels/ChatPanel.tsx`
- Datasets UI: `renderer/src/panels/DatasetsPanel.tsx`
- Documents UI: `renderer/src/panels/LibraryPanel.tsx`

---

If you want, the next step is generating a machine-readable wiring export (panel -> endpoints -> backend modules) into `docs/architecture_snapshot.json` + a compact `docs/MODULE_WIRING_MAP.md` refresh in the same format as this update.
