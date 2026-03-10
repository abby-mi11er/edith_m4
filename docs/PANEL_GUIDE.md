# E.D.I.T.H. Panel Guide

5 panels, 30 tools. Every module, every route, every capability in one place.

---

## 1. Chat

The conversational hub. Talk to Winnie, run research missions, take notes.

### Home
The landing page. Shows system status, quick actions (new conversation, load course, run mission), and a summary of recent activity. Start here every session.

### Winnie
Your AI research assistant. Ask questions about your indexed documents, get grounded answers with citations, or switch to general knowledge mode. Supports streaming responses, source verification, and follow-up suggestions.

- **Grounded mode**: Answers only from your indexed papers. Citations link back to source documents.
- **General mode**: Uses broad knowledge. Useful for brainstorming or context.
- **Verify mode**: Cross-checks answers against multiple sources automatically.
- **Follow-ups**: Auto-generated question suggestions appear after each response.
- **Debate detection**: Flags when your sources disagree with each other.

Backend: `/api/chat`, `/api/query`, `/chat/stream`, `/api/tools/followups`, `/api/tools/debate`

### Missions
Autonomous research tasks that run in the background. Define a goal, and Winnie dispatches agents to search, analyze, and compile results.

- **Launch mission**: Describe what you want researched. Missions run across your library + external sources.
- **Mission map**: Live visualization of agent activity.
- **Templates**: Pre-built missions (literature review, method comparison, gap analysis).
- **Pause/Resume**: Control running missions without losing progress.

Backend: `/api/missions/create`, `/api/missions/run`, `/api/missions/list`, `/api/missions/cancel`

### Notes
Free-form research notes with version history and auto-bibliography.

- **Drafting**: Write notes with markdown support.
- **Version history**: Every save creates a recoverable snapshot with word-level diffs.
- **Auto-bibliography**: Generate citation lists from papers mentioned in your notes.
- **Export**: Push notes to Overleaf as LaTeX, download as markdown.

Backend: `/api/notes/*`, `/api/flywheel/notes-versions/*`, `/api/flywheel/bib-from-notes`

---

## 2. Library

Your entire research corpus. Upload, search, discover, visualize, and export.

### Documents
Upload and manage your PDF library. Browse by topic, tag, method, or date.

- **Upload**: Drag-and-drop PDFs or point to a folder. Auto-indexed with ChromaDB embeddings.
- **Indexing**: Real-time progress via the IndexingBanner. Supports pause/resume.
- **Tags**: Auto-classified by topic, method, and data type. Reclassify manually if needed.
- **Reading progress**: Track what you've read, annotated, and cited.
- **Smart suggestions**: "If you liked this paper, also read..." based on topic/method/author overlap.

Backend: `/api/library/*`, `/api/index/*`, `/api/library-analytics/suggestions`

### Search
Unified search across all sources in one interface.

- **Local library**: Full-text + semantic search across your indexed documents.
- **OpenAlex**: 250M+ academic papers. Filter by year, field, citations, open access.
- **NYT**: New York Times articles 1851-present. Policy-focused search with section filters.
- **Google Scholar / Crossref / ORCID**: Additional academic databases.
- **Unified**: Single search bar queries all sources simultaneously via the Ferrari endpoint.

Backend: `/api/search/*`, `/api/openalex/*`, `/api/nyt/*`, `/api/ferrari/search`

### Atlas
Interactive knowledge graph visualization of your research corpus.

- **Node map**: Papers, concepts, and methods as interconnected nodes.
- **Clusters**: Auto-detected topic clusters with color coding.
- **Level-of-Detail**: Zoom for overview (cluster level) or detail (individual papers).
- **Pedagogy nodes**: Learning pathway visualization — what leads to what.

Backend: `/api/graph/*`, `/api/atlas/lod`, `/api/pedagogy/nodes`, `/api/cockpit/atlas`

### Map
Geospatial visualization of research locations using Google Earth Engine.

- **Paper locations**: See where research was conducted on an interactive globe.
- **Satellite context**: View satellite imagery for research regions.
- **Region density**: Analyze research activity by geography.
- **KML export**: Export locations for use in GIS tools.
- **GeoJSON overlays**: Custom map layers from your data.

Backend: `/api/earth/*` (KML, satellite, regions, geocode, overlay)

### Datasets
Manage and analyze your Stata datasets.

- **Dataset browser**: View available .dta files with variable summaries.
- **Stata-to-LaTeX**: Convert Stata regression output to publication-ready LaTeX tables.
- **Bridge**: Run Stata commands from the interface and view results.

Backend: `/api/brain/datasets`, `/api/flywheel/stata-to-latex`

### Inspector
Deep-dive analysis of individual papers.

- **Paper deconstruction**: Extract methodology, variables, data sources, and findings.
- **Method decode**: Explain any research method in plain language.
- **Reclassify**: Change a paper's topic/method classification and update ChromaDB.
- **Annotations**: Full-text annotation search.
- **Citation formatting**: One-click copy in APA, Chicago, or BibTeX.

Backend: `/api/brain/deconstruct`, `/api/tools/method-decode`, `/api/tools/reclassify`, `/api/tools/annotations`

---

## 3. Analysis

All reasoning, critique, simulation, and research intelligence tools.

### Causal Lab
Causal inference workbench for extracting, testing, and simulating causal claims.

- **DAG extraction**: Identify causal variables and draw directed acyclic graphs from text.
- **Counterfactual**: "What if X hadn't happened?" analysis.
- **Forecasting**: Project trends from your causal model.
- **Stress test**: Monte Carlo simulation to test robustness.
- **SCM**: Structural Causal Model builder.
- **Guardrails**: RAG check, persona audit, hawk mode, stress-test for AI responses.

Backend: `/api/causal/*` (21 endpoints)

### Socratic
Committee-based interrogation of arguments and claims.

- **Chamber**: Three expert personas challenge your argument from different angles.
- **Challenge**: Submit text for Socratic interrogation — identifies assumptions, gaps, contradictions.
- **Committee**: Multi-perspective deliberation on a claim.
- **Rigor check**: Formal assessment of methodological rigor.
- **Resolve**: Synthesize committee debate into actionable conclusions.
- **Sandbox**: Safe space to test arguments before presenting them.

Backend: `/api/socratic/*`, `/api/cognitive/socratic/*`

### Forensic
Methodological audit and defense tools.

- **Sniper audit**: 3-stage audit (DAG extraction, Oster sensitivity bounds, geospatial integrity).
- **Defend**: Generate pre-emptive responses to likely Reviewer 2 attacks.
- **Sensitivity analysis**: Oster bounds, coefficient stability tests.
- **Integrity**: Cross-check data sources for consistency.

Backend: `/api/sniper/*` (audit, defend, DAG, sensitivity, integrity)

### Oracle
AI synthesis engine that reads across your entire library.

- **Synthesis**: Generate a comprehensive answer drawing from all indexed papers.
- **Adversarial search**: Find counter-arguments to your thesis.
- **Gap analysis**: Identify what's missing from your research coverage.
- **Pushback**: Devil's advocate responses to test your reasoning.
- **Causal graph**: Auto-generated causal map from Oracle synthesis.

Backend: `/api/oracle/*` (synthesis, adversarial, gaps, pushback, causal-graph)

### Cockpit
Bird's-eye view of your research system.

- **Atlas overlay**: Vector-space visualization of all indexed documents.
- **Topology**: Structural summary of how your research connects.
- **Clusters**: Auto-detected research clusters with member lists.
- **Status**: Module-by-module health check of all system components.

Backend: `/api/cockpit/*` (atlas, topology, clusters, status)

### Cognitive
AI-powered learning and cognitive enhancement tools.

- **Persona**: Switch Winnie's expertise profile (methods expert, theory expert, etc.).
- **Peer review simulator**: Simulated Reviewer 2 critique of your draft.
- **Cross-language**: Search and analyze papers in multiple languages.
- **Spaced repetition**: Auto-generated flashcards from your Q&A history.
- **Difficulty scaling**: Adjust explanation complexity.
- **Semantic drift**: Track how your understanding of concepts evolves over time.

Backend: `/api/cognitive/*` (14 endpoints)

### Method Lab
Research methodology comparison and code generation.

- **Method comparison**: Compare DiD vs IV vs RDD for your research design.
- **Decode**: Plain-language explanation of any methodology.
- **Vibe Coder**: Describe analysis in natural language, get Stata/R code.
- **Deep Dive**: Multi-step research exploration with interactive follow-ups.

Backend: `/api/orchestration/*`, `/api/antigravity/*`, `/api/reasoning/*`

---

## 4. System

Monitor health, run training, manage pipelines, view diagnostics.

### Neural HUD
Real-time system dashboard.

- **Vitals**: CPU, RAM, GPU utilization, disk space.
- **Model health**: Current model status, response latency, error rates.
- **Metabolic monitor**: System "metabolism" — how efficiently resources are being used.
- **Hardware profile**: Apple Silicon optimization status (M1/M2/M4).

Backend: `/api/hud_status`, `/api/monitor/*`

### Doctor
Diagnostics and self-healing.

- **Health check**: Full system diagnostic (disk, memory, index, connections).
- **Heal**: Auto-repair for common issues (stale indexes, broken connections).
- **Logs**: Searchable system logs.
- **Metrics**: Route call counts, response times, error rates.
- **Vault health**: Index freshness and disk usage report.

Backend: `/api/doctor`, `/api/tools/metrics`, `/api/tools/vault-health`

### Training
Model sharpening and fine-tuning.

- **Trigger training**: Kick off a new fine-tuning cycle.
- **LoRA adapters**: Manage lightweight adapter models.
- **Sharpening loop**: Real-time training dashboard showing DPO pairs, consensus scores.
- **Quality metrics**: Training data balance, deduplication, evaluation scores.
- **Export datasets**: Export training data as JSONL for external training.
- **Active learning**: Auto-select the most informative examples for training.

Backend: `/api/training/*` (11 endpoints), `/api/flywheel/training-dashboard`

### DevOps
Infrastructure and maintenance.

- **Pipelines**: Build knowledge graph, extract entities, ingest papers, feedback training, dual-brain evaluation, overnight batch jobs.
- **Jarvis watcher**: Ambient file watching and auto-indexing.
- **Event bus**: Monitor event-to-subscriber wiring, view event history, emit test events.
- **Maintenance**: Nightly re-indexing, log purge, state snapshots, auto-backup.
- **Intelligence streams**: Dream engine, semantic drift analytics, speculative indexing.

Backend: `/api/pipelines/*`, `/api/jarvis/*`, `/api/event-bus/*`, `/api/intelligence/*`

### Rhythm
Operational cadence and session management.

- **Morning briefing**: Auto-generated summary of overnight activity.
- **Session snapshots**: Save and restore your complete workspace state.
- **Rhythm states**: Track your research flow through the day.
- **Autopilot status**: View all autonomous background processes and their outputs.

Backend: `/api/intelligence/rhythm`, `/api/flywheel-advanced/snapshots/*`, `/api/flywheel-advanced/autopilot-status`

---

## 5. Settings

Configuration, security, connectors, vault management.

### General
Core application settings.

- **Models**: Dynamic model selector — auto-discovers available models via `/api/models/discover`. Falls back to Gemini 2.0 Flash and Winnie fine-tuned if discovery unavailable.
- **Theme**: 5-option picker — Dark, Light, Solarized, Nord, High-Contrast. Persisted to `localStorage` and applied via `data-theme` attribute.
- **Drive status**: Edith Drive mount status, data root path (`EDITH_DATA_ROOT`), and Chroma directory.
- **Indexing**: One-click re-index via `/api/index/run`. Real-time document/chunk counts from `/api/status`.
- **State welding**: M2/M4 context preservation across sessions.
- **Focus mode**: Engage/disengage deep focus (hides non-essential UI).
- **Shared mode**: Shows shared mode status (active/off, role).

Backend: `/api/system/*`, `/api/citadel/*` (theme, boot, focus), `/api/models/discover`, `/api/index/run`, `/api/shared-mode`

### Connectors Hub
Manage all external service integrations from one place.

| Connector | What it does |
|-----------|-------------|
| **Zotero** | Sync your Zotero library |
| **Mendeley** | OAuth connect + full library sync |
| **Overleaf** | Push LaTeX to your Overleaf projects |
| **Anthropic** | Claude API for Oracle synthesis |
| **Perplexity** | Web-search augmented answers |
| **DAGitty** | Causal diagram builder integration |
| **MathPix** | OCR for equations in scanned PDFs |
| **Notion** | Sync notes and databases bidirectionally |
| **Google Earth** | Satellite imagery and geospatial analysis |
| **Stata** | Bridge for running Stata commands |
| **WASM** | WebAssembly sovereignty for offline compute |

Backend: `/api/connectors/*` (26 endpoints), `/api/mendeley/*`, `/oauth/mendeley/*`

### Security
Authentication and threat detection.

- **Anomaly detection**: Flags unusual API access patterns.
- **Soul verification**: Cryptographic verification of Edith Drive integrity.
- **Lockdown**: Emergency mode that disables external connections.
- **Auth**: JWT token management, session locks, TLS configuration.

Backend: `/api/security/*`, `/api/auth/*`

### Trust Center
Audit and compliance dashboard.

- **Status**: Overall trust assessment.
- **Audit log**: Full history of all API calls with timestamps and status codes.
- **Hardware attestation**: Verify the physical hardware profile.
- **Data Protection Assessment**: Privacy and data handling compliance.
- **Logic trace**: Step-by-step trace of any AI reasoning chain.

Backend: `/api/trust/*` (status, audit-log, hardware, DPA, logic-trace)

### Vault / Drive
Portable research vault management.

- **Initialize**: Set up a new Edith Drive with directory structure.
- **Mount**: Connect to an existing drive and start background watchers.
- **Save artefacts**: Archive generated code, memos, and research outputs.
- **Session archive**: Bundle current session state for later restoration.
- **Park Brain**: Safe eject — flush all buffers before disconnecting the drive.

Backend: `/api/vault/*` (init, on-mount, save-artefact, session-archive)

### Course Builder
Academic course management tools.

- **Parse syllabus**: Upload a PDF syllabus and auto-extract readings, dates, topics.
- **Match readings**: Cross-reference syllabus readings against your library.
- **Activate course**: Set the active course to filter library views.
- **Course list**: View and switch between saved courses.

Backend: `/api/course-builder/*` (parse, activate, match, list, get-active)

---

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| Cmd+K | Command Palette (universal search) |
| Cmd+N | New conversation |
| Cmd+, | Open Settings |
| Cmd+/ | Keyboard shortcut help |
| Cmd+Z | Undo |
| Cmd+1-5 | Switch to panel 1-5 |
