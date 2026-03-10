# How a Paper Moves Through E.D.I.T.H. — Complete Lifecycle

> Every subsystem, every function, every transformation. Nothing left out.

---

## Stage 0 — Upload

**Panel**: LibraryPanel (1,478 lines) or drag-and-drop on App shell  
**Route**: `POST /api/upload` → `library.py` → `backend_logic.upload_file()`  
**What happens**:
1. File arrives (PDF, .docx, .txt, or image via MathPix OCR)
2. Saved to `EDITH_DATA_ROOT/papers/` on the Bolt drive
3. Returns `{filename, path, size_kb}` to the panel

```
User drops PDF → LibraryPanel fetch('/api/upload') → backend_logic → Bolt drive
```

---

## Stage 1 — Indexing (ChromaDB)

**Module**: `chroma_backend.py` (2,144 lines)  
**Route**: `POST /api/ingest` → `library.py` → `backend_logic.ingest_endpoint()`  
**What happens**:
1. **Text extraction**: PDF → raw text (via PyPDF2 or pdfplumber)
2. **Chunking**: Text split into ~512-token overlapping chunks
3. **Embedding**: Each chunk → vector via MLX embeddings (`mlx_embeddings.py`, 211 lines) or OpenAI `text-embedding-3-small`
4. **ChromaDB insert**: Vectors + metadata (filename, page, section, sha256) stored in local ChromaDB collection
5. **Library cache update**: `_library_cache` in `backend_logic.py` refreshed with new document metadata

```
PDF → text extraction → chunk (512 tokens) → embed → ChromaDB → library cache
```

**Supporting modules**:
- `chroma_tuning.py` (155 lines) — collection-level tuning (distance metric, HNSW params)
- `indexing_enhancements.py` (501 lines) — batch indexing, progress tracking, dedup detection

---

## Stage 2 — Auto-Annotation

**Module**: `auto_annotator.py` (570 lines)  
**Trigger**: Automatic after indexing, or via `POST /api/reclassify`  
**What happens**:
1. **Academic topic classification**: LLM classifies paper into topic (e.g., "SNAP policy", "immigration", "education")
2. **Document type detection**: article, working paper, thesis, textbook, dataset, syllabus, exam
3. **Method extraction**: DID, RDD, IV, OLS, probit, logit, Monte Carlo, etc.
4. **Country/region tagging**: Pulls geographic context from text
5. **Year extraction**: Publication year from citations or headers
6. **Author extraction**: First-author parsing from filename or text

```
Raw text → LLM classify → {topic, doc_type, method, country, year, author} → stored as metadata
```

---

## Stage 3 — Paper Deconstruction

**Module**: `paper_deconstructor.py` (722 lines)  
**Class**: `PaperDeconstructor.full_forensic_audit(text, title)`  
**Panel**: InspectorPanel (826 lines)  
**What happens**:
1. **Citation extraction** (`_extract_citations`): Regex + NLP to pull every citation → `[ExtractedCitation]`
2. **Cross-reference vault** (`_cross_reference_vault`): Check which citations exist in your own library
3. **Dataset identification** (`_identify_datasets`): Find named datasets (ACS, PSID, CPS, SNAP QC, SIPP, etc.)
4. **Estimator classification** (`_classify_estimators`): Identify statistical methods used (DID, IV, RDD, probit, tobit, etc.)
5. **Variable extraction** (`_extract_variables`): Dependent, independent, control, instrumental variables
6. **Theory mapping** (`_identify_theory`): Link to theoretical frameworks (human capital, rational choice, etc.)
7. **Sample info** (`_extract_sample_info`): Sample size, time period, unit of analysis

```
Paper text → deconstructor.full_forensic_audit() → {citations[], datasets[], estimators[], variables{}, theory{}, sample{}}
```

---

## Stage 4 — Knowledge Graph

**Module**: `knowledge_graph.py` (616 lines)  
**Class**: `KnowledgeGraphManager`  
**Panel**: GraphPanel / Atlas (1,218 lines)  
**What happens**:
1. **Scholar nodes**: Authors added as nodes with paper lists, affiliations, H-index
2. **Theory nodes**: Theories linked to proponents and rival theories
3. **Concept trees**: Hierarchical concept ontology (e.g., welfare → SNAP → SNAP participation → take-up rate)
4. **Debate edges**: Scholar A vs Scholar B on topic X, with positions and evidence
5. **Vector atlas**: `vector_mapping.py` (845 lines) maps document chunks to 3D coordinates for Atlas visualization
6. **Gap detection**: `detect_atlas_gaps()` finds underrepresented areas in your knowledge space
7. **Bridge papers**: `find_bridge_papers()` identifies papers connecting separate knowledge clusters

```
Deconstructed paper → add scholars, theories, concepts → Knowledge Graph → Atlas 3D visualization
```

---

## Stage 5 — Library & Retrieval

**Module**: `backend_logic.py` (1,155 lines)  
**Route**: `GET /api/library` → full document list with metadata  
**Panel**: LibraryPanel (1,478 lines)  
**What happens**:
1. **Browse**: Full library with topic/method/year/country faceted filtering
2. **Search**: Hybrid retrieval combining ChromaDB vector search + BM25 keyword search
3. **RAG priority chain**: `get_rag_priority()` determines retrieval strategy
4. **Retrieval improvements**: `retrieval_improvements.py` (535 lines) + `retrieval_enhancements.py` (237 lines) add re-ranking, query expansion, and source diversity

```
User query → vector search (ChromaDB) + BM25 → re-rank → top-k sources → context window
```

---

## Stage 6 — Chat / Grounded Q&A

**Module**: `completions.py` (1,406 lines) + `backend_logic.py`  
**Route**: `POST /api/chat` → `brain.py`  
**Route**: `GET /api/chat/stream` → `resilience.py` (SSE)  
**Panel**: ChatPanel (1,704 lines)  
**What happens**:
1. **Query routing**: Determine if grounded (uses papers) or general knowledge
2. **Source retrieval**: Pull relevant chunks from ChromaDB (Stage 5)
3. **Prompt construction**: `prompts.py` (568 lines) builds system prompt with retrieved sources
4. **LLM call**: Route to Gemini, OpenAI (Winnie fine-tune), or Anthropic via `completions.py`
5. **Grounded guardrails**: `grounded_guardrails.py` (443 lines) ensures claims are supported by sources
6. **Citation injection**: Format inline citations [Source 1], [Source 2] linking back to papers
7. **Input sanitization**: `input_sanitizer.py` (134 lines) + `prompt_guard.py` (184 lines)
8. **Streaming**: SSE via `resilience.py` `/api/chat/stream` with stage indicators (routing → retrieving → grounding → synthesizing)

```
Question → retrieve sources → build prompt → LLM → guardrail check → cite sources → stream to user
```

**The paper's text is now directly answering the researcher's questions, grounded in the actual content.**

---

## Stage 7 — Socratic Chamber

**Module**: `socratic_navigator.py` (782 lines) + `socratic_coach.py` (520 lines)  
**Class**: `SocraticNeedle.interrogate(text, source)` → `[SocraticChallenge]`  
**Route**: `POST /api/socratic/process` → `brain.py`  
**Panel**: SocraticChamberPanel (494 lines)  
**What happens**:
1. **Interrogation**: The Socratic Needle reads the paper and generates challenges:
   - "What evidence supports this causal claim?"
   - "Is this generalizeable beyond the sample?"
   - "What alternative explanations were not tested?"
2. **Challenge types**: methodological, theoretical, empirical, logical
3. **Resolve**: `resolve_challenge(challenge_id, response)` — you respond, Socratic evaluates your reasoning
4. **Method sandbox**: `launch_sandbox(method)` — hands-on method exploration (e.g., "try DID yourself")
5. **Scholar matching**: `_find_relevant_scholar(text)` — identifies which scholar's framework fits

```
Paper text → SocraticNeedle.interrogate() → challenges[] → user responds → evaluate reasoning quality
```

---

## Stage 8 — Committee Deliberation

**Module**: `committee.py` (1,422 lines)  
**Function**: `run_committee(query, persona_names, sources)`  
**Route**: `POST /api/socratic/committee` → `brain.py`  
**Panel**: SocraticChamberPanel  
**What happens**:
1. **Multi-agent**: 3-5 personas (each a different LLM call with unique system prompts) independently analyze the paper
2. **Persona pool**: Methodologist, Theorist, Policy Analyst, Skeptic, etc.
3. **Agent retrieval**: Each agent does independent RAG retrieval (`_run_agent_retrieval`)
4. **Judge**: A final LLM call synthesizes the committee's views and renders a verdict
5. **Consensus analysis**: `_analyze_consensus()` — where do the agents agree vs disagree?
6. **Paragraph fix**: `committee_fix_paragraph()` — committee rewrites a weak paragraph

```
Paper + question → 5 agents independently answer → judge synthesizes → consensus + dissent report
```

---

## Stage 9 — Oracle

**Module**: `oracle_engine.py` (867 lines)  
**Class**: `OracleWatcher` — continuous literature monitoring  
**Route**: `POST /api/oracle/query` → `jarvis.py`  
**Panel**: OraclePanel (165 lines)  
**What happens**:
1. **Synthesis bridges**: `find_synthesis_bridges(sources)` — finds conceptual connections between papers you've never noticed
2. **Watch alerts**: OracleWatcher monitors for new papers on your topics via OpenAlex/Google Scholar
3. **Alert generation**: "A new DID paper on SNAP participation was published by [Author] yesterday"
4. **Cross-pollination**: Identifies when a method from one subfield could solve a problem in another

```
Your paper + library → Oracle finds hidden connections → "Paper X contradicts Paper Y on claim Z"
```

---

## Stage 10 — Jarvis Layer

**Module**: `jarvis_layer.py` (1,559 lines)  
**Class**: `AmbientWatcher` — file system watcher  
**Class**: `DreamEngine` (in `dream_engine.py`, 517 lines)  
**Route**: `/api/jarvis/*` → `jarvis.py` (23 endpoints)  
**Panel**: via ChatPanel (ambient), OraclePanel  
**What happens**:
1. **Ambient watching**: Jarvis monitors your Bolt drive for file changes
2. **Stata log analysis**: When a .log file appears, Jarvis reads it for errors and generates fixes (`_analyze_stata_log`, `_generate_stata_fix`)
3. **Python script analysis**: Analyzes .py files for issues (`_analyze_python_script`)
4. **Draft analysis**: Reads .md/.docx drafts for quality issues (`_analyze_draft`)
5. **Overnight queue**: `queue_overnight_job()` / `run_overnight_queue()` — batch processing while you sleep
6. **Dream Engine**: `dream()` — overnight synthesis that scans the vault, finds bridges between unconnected papers, and generates BridgeNotes

```
Paper lands on Bolt → Jarvis detects → analyzes context → alerts you OR queues overnight job
Dream Engine: vault scan → find unexplored bridges → generate insight memos for morning
```

---

## Stage 11 — Causal Engine

**Module**: `causal_engine.py` (1,083 lines) + `causal_discovery.py` (608 lines) + `causal_raytracing.py` (429 lines)  
**Route**: `/api/causal/*` → `causal.py` (21 endpoints)  
**Panel**: CausalLabPanel (446 lines)  
**What happens**:
1. **Claim extraction**: `extract_causal_claims(text)` — finds every causal claim in the paper ("X causes Y", "X affects Y")
2. **DAG construction**: `build_causal_graph(sources)` — builds directed acyclic graphs from extracted relationships
3. **Backdoor path analysis**: `identify_backdoor_paths(treatment, outcome)` — which confounders need conditioning?
4. **do-calculus interventions**: `do_intervention(variable, value)` — "What happens if we set SNAP benefit to $200?"
5. **Counterfactual queries**: `counterfactual_query()` — "What would Y have been if X had not changed?"
6. **Causal raytracing**: Traces causal pathways through the DAG to visualize intervention effects
7. **Robustness testing**: Tests whether causal claims survive alternative specifications

```
Paper → extract causal claims → build DAG → identify backdoor paths → run interventions → test robustness
```

---

## Stage 12 — Forensic Workbench

**Module**: `forensic_audit.py` (834 lines) + `sniper_audit.py` (611 lines)  
**Class**: `ForensicWorkbench.full_pipeline(pdf_path, title)`  
**Route**: `/api/sniper/audit` → `sniper.py`  
**Panel**: ForensicWorkbenchPanel (637 lines)  
**What happens**:
1. **Full pipeline**: PDF → text → deconstruct → citations → method audit → highlight passages
2. **Cross-reference library**: `cross_reference_library()` — which of their citations do you have?
3. **Sensitivity analysis**: `run_sensitivity_analysis()` — challenges the paper's statistical robustness
4. **Data integrity audit**: `audit_data_integrity()` — checks for red flags in reported statistics
5. **Passage highlighting**: `_pre_highlight(text)` — marks claim-heavy passages for close reading
6. **Sniper full audit**: `full_sniper_audit()` — complete 3-stage forensic teardown:
   - Stage 1: Causal structure extraction
   - Stage 2: Cross-reference with your library
   - Stage 3: Sensitivity stress-test
   - Tactical summary with vulnerabilities ranked

```
Paper → extract causal structure → cross-reference → sensitivity test → vulnerability report with severity rankings
```

---

## Stage 13 — Cognitive Engine

**Module**: `cognitive_engine.py` (1,078 lines) + `semantic_drift.py` (555 lines)  
**Route**: `/api/cognitive/*` → `cognitive.py` (14 endpoints)  
**Panel**: CognitivePanel (144 lines)  
**What happens**:
1. **Graph-enhanced retrieval**: `graph_enhanced_retrieve()` — combines vector search with knowledge graph traversal
2. **Persona-grounded responses**: `get_active_persona()` — responds as Methodologist, Theorist, etc.
3. **Simulated peer review**: `simulate_peer_review(text)` — 3 AI reviewers critique the paper independently
4. **Literature discovery**: `discover_literature(query)` — finds related papers across OpenAlex, Semantic Scholar, Google Scholar
5. **Multilingual query expansion**: `expand_query_multilingual()` — searches in Spanish, Portuguese for Latin America research
6. **Semantic drift tracking**: `SemanticDriftTracker.analyze_drift(term)` — how has a term's meaning shifted over time? (e.g., "welfare" in 1960 vs 2020)

```
Paper → cognitive processing → persona analysis + peer review simulation + semantic drift awareness
```

---

## Stage 14 — Simulation Deck (Monte Carlo)

**Module**: `simulation_deck.py` (1,183 lines) + `method_sandbox.py` (599 lines)  
**Route**: `POST /api/simulation/shock` → `citadel_api.py`  
**Panel**: CausalLabPanel  
**What happens**:
1. **Agent population**: `MonteCarloEngine(n_agents=10000)` — synthetic population of 10,000 agents with demographic properties
2. **Census calibration**: `populate(census_data)` — calibrate to real demographics (Lubbock County default)
3. **Policy shock**: `introduce_shock()` — simulate a policy change (e.g., "SNAP benefits cut by 20%")
4. **Social network**: `_build_social_network()` — agents influence neighbors through network effects
5. **Time simulation**: `simulate_months(12)` — simulate 12 months of agent behavior under the shock
6. **Distribution analysis**: `get_distribution("anger")` — what does the anger/welfare distribution look like?

```
Paper's policy claim → MonteCarloEngine → 10K agents → introduce shock → simulate 12 months → distribution outcomes
```

**Method Sandbox** (`method_sandbox.py`):
- `SyntheticPopulationEngine.generate_population(10000)` — generates synthetic data for testing the paper's method
- Build mock datasets matching the paper's described sample for replication exercises

---

## Stage 15 — Antigravity Engine

**Module**: `antigravity_engine.py` (1,060 lines)  
**Route**: `/api/antigrav/*` → `antigravity.py` (10 endpoints)  
**What happens**:
1. **Thought chain signing**: `sign_thought()` — cryptographic chain-of-thought integrity
2. **Research memo generation**: `generate_research_memo(context)` — summarize session insights about the paper
3. **Artifact planning**: `generate_artifact_plan()` — plan code, analysis, or writing artifacts from the paper
4. **Self-healing scripts**: `self_heal_script()` — if any analysis code breaks, auto-repair it
5. **Tab-to-intent mapping**: `tab_to_intent(tab)` — infers what you're trying to do based on which panel you're in + the paper context

```
Paper context → memo generation + artifact planning + self-healing code generation
```

---

## Stage 16 — Peer Review Simulation

**Module**: `peer_review.py` (574 lines)  
**Function**: `simulate_review(text, reviewers)` + `run_faculty_review(text)`  
**Route**: via `cognitive.py`  
**What happens**:
1. **Build personas from corpus**: `build_persona_from_corpus()` — creates reviewer personas based on your own library
2. **Simulate review**: 2-3 AI reviewers each write R&R-style reviews
3. **Faculty review**: Simulates committee discussion (advisor, committee member, outside reader)
4. **Jargon detection**: `detect_jargon(text)` — flags inaccessible language
5. **Socratic query**: `socratic_query()` — generate probing questions a reviewer would ask

```
Paper → build reviewer personas from your library → simulate R&R → get feedback with strengths/weaknesses/suggestions
```

---

## Stage 17 — Map & Google Earth

**Module**: `google_earth_bridge.py` (355 lines) + `vector_mapping.py` (845 lines)  
**Route**: `/api/earth/*` → `earth.py` (5 endpoints)  
**Panel**: MapPanel (809 lines)  
**What happens**:
1. **Geographic extraction**: Pull country/region from paper metadata
2. **Research density overlay**: `earth.py` `/api/earth/overlay` → GeoJSON of research density by country
3. **KML export**: `/api/earth/kml-export` → download .kml for Google Earth Pro with all paper locations
4. **Satellite context**: `/api/earth/satellite` → Google Earth Web / Maps links for the study location
5. **Land use audit**: `google_earth_bridge.audit_location(lat, lon)` — satellite analysis of the study area
6. **Counterfactual geography**: `counterfactual_analysis()` — compare study area to similar geographic controls

```
Paper's study location → geocode → plot on map → satellite view → land use audit → geographic comparison
```

---

## Stage 18 — Deep Dive

**Module**: `deep_dive.py` (533 lines)  
**Class**: `DeepDiveEngine.start_dive(question)`  
**Route**: via `intelligence.py`  
**What happens**:
1. **Long-form research query**: Submit a deep question about the paper
2. **Multi-step retrieval**: Engine does iterative search — retrieve, summarize, refine query, retrieve more
3. **Job tracking**: Runs asynchronously, returns when complete
4. **Synthesis**: Produces a multi-page research brief answering the question

```
Deep question about paper → iterative retrieval loops → multi-page research brief
```

---

## Stage 19 — Discovery & Shadow Discovery

**Module**: `discovery_mode.py` (692 lines) + `shadow_discovery.py` (714 lines)  
**Panel**: OpenAlexPanel / Discover (807 lines)  
**What happens**:
1. **Literature search**: `DiscoveryEngine.search(topic)` — searches OpenAlex, Semantic Scholar, Google Scholar
2. **Citation graph**: `build_citation_graph(sources)` — builds who-cites-whom network from the paper's references
3. **Shadow variables**: `find_shadow_variables(sources)` — finds variables mentioned in the paper's citations that the paper itself ignores
4. **Bridge hypothesis**: `_generate_bridge_hypothesis()` — generates hypotheses connecting disconnected clusters in the citation graph
5. **Connected components**: Identifies isolated citation clusters — are there parallel literatures the paper doesn't connect?

```
Paper's references → build citation graph → find shadow variables → generate bridge hypotheses
```

---

## Stage 20 — Lit Locator

**Module**: `lit_locator.py` (486 lines)  
**Class**: `LitLocator.locate_paper(text, title)`  
**What happens**:
1. **Theory ancestry mapping**: `_map_ancestry(text)` → traces the paper's theoretical lineage (e.g., Becker → human capital → SNAP participation model)
2. **Gap detection**: `_detect_gaps(text)` — identifies what's missing from the paper's literature review
3. **Theory node linking**: Creates `TheoryNode` objects linking paper to theoretical framework hierarchy

```
Paper text → map theoretical ancestry → detect literature gaps → link to theory tree
```

---

## Stage 21 — Method Lab

**Module**: `method_lab.py` (952 lines)  
**Class**: `MethodCourse.generate_short_course(estimator_id)`  
**Route**: via inline main.py endpoints  
**What happens**:
1. **Estimator identification**: From the paper's methods section, identify which estimators were used
2. **Toy dataset generation**: `generate_toy_dataset(estimator_id)` — create a small practice dataset matching the paper's method
3. **Short course generation**: Build a mini-tutorial teaching the paper's method with your own data
4. **Stata code generation**: Via `stata_bridge.py` (116 lines) — generate .do file replicating the paper's analysis

```
Paper's method → identify estimator → generate toy dataset → build tutorial → generate Stata code
```

---

## Stage 22 — Hybrid Engine (Training Data)

**Module**: `hybrid_engine.py` (668 lines)  
**Class**: `HybridTrainingEngine.ingest_sample(filepath)`  
**What happens**:
1. **QA pair generation**: `generate_qa_pairs()` — creates question-answer training pairs FROM the paper
2. **Section splitting**: Document split into meaningful sections
3. **Rule-based pairs**: Extract factual QA pairs from each section
4. **JSONL export**: `export_jsonl()` — export training data for fine-tuning Winnie

```
Paper → split into sections → generate QA pairs → export JSONL → fine-tune Winnie → Winnie gets smarter about this topic
```

**This means every paper you upload makes Winnie better at answering questions about that topic.**

---

## Stage 23 — Citation Formatting

**Module**: `citation_formatter.py` (137 lines)  
**Route**: `GET /api/library/cite` → inline main.py  
**What happens**:
1. `format_apa(citation)` → APA 7th edition
2. `format_bibtex(citation)` → BibTeX entry
3. `replace_source_markers(text, sources)` → replace [Source 1] markers with proper citations
4. `generate_bibliography(sources)` → full reference list

```
Paper metadata → APA citation + BibTeX entry + bibliography
```

---

## Stage 24 — Export

**Routes**: `POST /api/export/overleaf`, `POST /api/export/bibtex`, `GET /api/export/csv`  
**Modules**: `export_academic.py` (249 lines), `overleaf_bridge.py` (98 lines)  
**What happens**:
1. **Overleaf**: Push citations + notes to Overleaf LaTeX project
2. **BibTeX**: Export entire library's BibTeX
3. **CSV**: Export library metadata as spreadsheet
4. **Zotero/Mendeley sync**: Via bridge modules

---

## Stage 25 — Resilience Layer (Always Running)

**Module**: `resilience.py` (1,234 lines)  
**What happens behind every API call**:
1. **Circuit breakers**: If an LLM API fails 3x, circuit opens — fallback to cached/local model
2. **Response cache**: Identical queries return cached results
3. **Rate limiting**: `rate_limiter.py` (167 lines) — protect against API overuse
4. **Cost tracking**: `/api/session-costs` — tracks how much each query costs
5. **WebSocket dashboard**: `/ws/dashboard` — real-time updates to NeuralHudPanel

---

## Visual Summary — The Full Journey

```mermaid
graph TD
    A["📄 PDF Upload"] --> B["📦 Text Extraction"]
    B --> C["🧩 Chunk (512 tokens)"]
    C --> D["🔢 Embed (MLX/OpenAI)"]
    D --> E["💾 ChromaDB Index"]
    
    B --> F["🏷️ Auto-Annotate"]
    F --> G["{topic, method, country, year}"]
    
    B --> H["🔬 Paper Deconstructor"]
    H --> H1["Citations"]
    H --> H2["Datasets"]
    H --> H3["Estimators"]
    H --> H4["Variables"]
    H --> H5["Theory"]
    
    E --> I["💬 Chat/RAG Query"]
    I --> J["🤖 LLM (Gemini/Winnie/Claude)"]
    J --> K["✅ Guardrail Check"]
    K --> L["📝 Cited Answer"]
    
    E --> M["🏛️ Socratic Chamber"]
    M --> M1["Interrogate"]
    M --> M2["Committee (5 agents)"]
    M --> M3["Method Sandbox"]
    
    E --> N["🔮 Oracle"]
    N --> N1["Synthesis Bridges"]
    N --> N2["Literature Alerts"]
    
    E --> O["🤖 Jarvis"]
    O --> O1["Ambient Watch"]
    O --> O2["Stata Fix"]
    O --> O3["Dream Engine"]
    
    H --> P["⚡ Causal Lab"]
    P --> P1["DAG Builder"]
    P --> P2["do-Interventions"]
    P --> P3["Monte Carlo Sim"]
    
    H --> Q["🔍 Forensic Sniper"]
    Q --> Q1["Cross-Reference"]
    Q --> Q2["Sensitivity Test"]
    Q --> Q3["Vulnerability Report"]
    
    E --> R["🧠 Cognitive Engine"]
    R --> R1["Peer Review Sim"]
    R --> R2["Semantic Drift"]
    R --> R3["Persona Analysis"]
    
    G --> S["🌍 Map/Earth"]
    S --> S1["Research Density"]
    S --> S2["Satellite View"]
    S --> S3["KML Export"]
    
    H --> T["🗺️ Knowledge Graph"]
    T --> T1["Scholar Nodes"]
    T --> T2["Theory Trees"]
    T --> T3["Atlas 3D"]
    
    B --> U["🎓 Training Data"]
    U --> U1["QA Pairs"]
    U --> U2["Fine-tune Winnie"]
    
    H --> V["📚 Lit Locator"]
    V --> V1["Theory Ancestry"]
    V --> V2["Gap Detection"]
    
    H --> W["🔭 Discovery"]
    W --> W1["Citation Graph"]
    W --> W2["Shadow Variables"]
    W --> W3["Bridge Hypotheses"]
```

---

## The Paper Touches 25 Subsystems

| # | Subsystem | What It Does With the Paper |
|---|-----------|---------------------------|
| 0 | **Upload** | Saves to Bolt drive |
| 1 | **ChromaDB** | Chunks, embeds, indexes for retrieval |
| 2 | **Auto-Annotator** | Classifies topic, method, country, year |
| 3 | **Deconstructor** | Extracts citations, datasets, estimators, variables, theory |
| 4 | **Knowledge Graph** | Adds scholars, theories, concepts, debates |
| 5 | **Library/Retrieval** | Makes paper searchable via hybrid vector+keyword |
| 6 | **Chat/RAG** | Answers questions grounded in paper content |
| 7 | **Socratic** | Challenges your understanding of the paper |
| 8 | **Committee** | 5 AI agents independently analyze the paper |
| 9 | **Oracle** | Finds hidden connections to other papers |
| 10 | **Jarvis** | Watches for related files, fixes Stata errors |
| 11 | **Causal Engine** | Extracts causal claims, builds DAGs, runs interventions |
| 12 | **Forensic Sniper** | 3-stage vulnerability audit of the paper |
| 13 | **Cognitive** | Persona analysis, peer review simulation, semantic drift |
| 14 | **Monte Carlo** | Simulates policy claims with 10K synthetic agents |
| 15 | **Antigravity** | Generates research memos and artifact plans |
| 16 | **Peer Review** | Simulates full R&R with AI reviewers |
| 17 | **Map/Earth** | Plots study location, satellite context, geographic comparison |
| 18 | **Deep Dive** | Multi-step iterative research brief |
| 19 | **Discovery** | Citation graph, shadow variables, bridge hypotheses |
| 20 | **Lit Locator** | Theory ancestry mapping, gap detection |
| 21 | **Method Lab** | Tutorial generation, toy datasets, Stata code |
| 22 | **Hybrid Training** | Generates QA pairs → fine-tunes Winnie |
| 23 | **Citation Formatter** | APA, BibTeX, bibliography generation |
| 24 | **Export** | Overleaf, CSV, Zotero/Mendeley sync |
| 25 | **Resilience** | Circuit breakers, caching, cost tracking on every call |
