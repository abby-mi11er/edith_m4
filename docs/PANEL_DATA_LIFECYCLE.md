# Panel Data Lifecycles — How Each Panel Handles New & Old Data

> Every panel, every fetch, every data source, every persistence layer.

---

## 1. WelcomePage (Home) — 525 lines

**Data sources**: `/api/status`, `/api/library/sources`, `/api/vault/health`, `/api/tools/flashcard/stats`, `/api/morning-brief`
**State**: `useState`, `useEdithStore`, `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Boot** | `GET /api/status` | Checks backend connection, API key status, drive mount | None — pure status check |
| **Library summary** | `GET /api/library/sources` | Counts papers by topic, method, year | Reads from ChromaDB scan cache (`_library_cache`) |
| **Vault health** | `GET /api/vault/health` | Disk usage, file counts, index freshness | Reads vault root metadata + cache timestamp |
| **Flashcard pulse** | `GET /api/tools/flashcard/stats` | Card count, due count | Reads `.json` files from `Vault/flashcards/` |
| **Morning brief** | `GET /api/morning-brief` | LLM-generated daily research summary | Reads recent audit log + library cache + overnight results |

**Persistence**: `localStorage` stores last visit timestamp. `useEdithStore` provides `activeTab`, `backendConnected`.

---

## 2. ChatPanel — 1,704 lines

**Data sources**: 21 fetch calls (most of any panel)
**State**: `useState`, `useEdithStore` (messages, isLoading, sources, citations)

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Send message** | `POST /chat/stream` (SSE) | Streams LLM response token by token | Retrieves sources from ChromaDB via hybrid search |
| **Legacy send** | `POST /chat` | Full response in one shot | Same retrieval pipeline |
| **Follow-ups** | `POST /api/chat/followups` | LLM generates 3 follow-up questions | Uses last Q&A as context |
| **Debate detection** | `POST /api/chat/debate` | Flags disagreeing sources | Scans retrieved source snippets for contradiction markers |
| **Contradiction check** | `POST /api/contradictions` | LLM analyzes source agreement | Reads retrieved sources |
| **Source freshness** | `POST /api/source-freshness` | Checks if sources are outdated | Reads publication years from metadata |
| **Paragraph confidence** | `POST /api/paragraph-confidence` | Per-paragraph grounding scores | Cross-references each paragraph against source chunks |
| **Quick prompts** | `GET /api/quick-prompts` | Suggested starter prompts | Based on library topics |
| **Flashcard** | `POST /api/tools/flashcard` | Creates spaced-rep card from Q&A | Saves to `Vault/flashcards/*.json` + appends to training JSONL |
| **Export** | `POST /api/export/{latex,word,notion,ris,refworks}` | Formats chat session for export | Reads current messages from store |
| **Diary** | `POST /api/diary` | Saves research diary entry | Appends to `.edith_diary.jsonl` |
| **Lit review** | `POST /api/literature-review` | LLM writes literature review from sources | Retrieves top-k from ChromaDB |
| **Research design** | `POST /api/research-design` | LLM suggests research design | Uses recent chat context + retrieved sources |
| **Doctor** | `GET /api/doctor` | System health check | Reads backend state |
| **Search preview** | `GET /api/search?q=&limit=4` | Quick source preview while typing | ChromaDB vector search |
| **Notes** | `GET /api/notes` | Fetch saved notes | Reads from server-side JSON |
| **Feedback** | `POST /api/feedback` | User rates answer quality | Appends to training data JSONL |

**Persistence**: Messages stored in `useEdithStore.messages` → `localStorage` (last 200 messages). Current thread saved to `localStorage` on `switchThread`. Citations linked by `sha256` to library.

---

## 3. LibraryPanel — 1,478 lines

**Data sources**: 16 fetch calls
**State**: `useState`, `useEdithStore`, `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Browse library** | via `useEdithStore` | None — reads from store | `_library_cache` populated from ChromaDB batch scan |
| **Upload file** | `POST /api/upload` | Saves PDF to Bolt drive | None |
| **Ingest** | `POST /api/ingest` | Chunks, embeds, indexes into ChromaDB | Adds to existing collection (dedup by sha256) |
| **Bulk tag** | `POST /api/library/bulk-tag` | Updates metadata for selected papers | Modifies ChromaDB chunk metadata in-place |
| **Reclassify** | `POST /api/reclassify` | LLM re-classifies paper, writes new metadata | Reads existing chunks, overwrites classification |
| **Method decode** | `POST /api/method/decode` | LLM extracts research methodology | Reads paper text from chunks |
| **Paper notes** | `POST /api/library/notes` | Saves/gets free-text notes per paper | Server-side `.edith_paper_notes.json` keyed by sha256 |
| **Ring summarize** | `POST /api/tools/ring-summarize` | LLM generates summary | Reads paper chunks |
| **BibTeX export** | `POST /api/export/bibtex` | Formats library as BibTeX | Reads metadata from cache |
| **LaTeX/Word export** | `POST /api/export/{latex,word}` | Formats for export | Reads current selection |
| **Contradictions** | `POST /api/contradictions` | Cross-paper contradiction check | Reads multiple papers from library |
| **Source freshness** | `POST /api/source-freshness` | Checks recency | Reads publication year |
| **Paragraph confidence** | `POST /api/paragraph-confidence` | Grounding score | Cross-refs against sources |
| **Lit review** | `POST /api/literature-review` | LLM writes review | Uses library sources |
| **Manifest verify** | `POST /api/manifest/verify` | Crypto integrity check | Verifies sha256 hashes match stored files |
| **Speculative indexing** | `POST /api/index/speculative` | Pre-indexes on hover/selection | Adds to ChromaDB speculatively |
| **Zotero sync** | `POST /api/zotero/sync` | Imports from Zotero | Merges with existing library |

**Persistence**: Library data lives in ChromaDB (permanent) + `_library_cache` (in-memory, rebuilt every 5 min). Paper notes in `.edith_paper_notes.json`. Tags/classifications in ChromaDB metadata.

---

## 4. InspectorPanel — 826 lines

**Data sources**: `/api/explain-term`, `/api/peer-review`, `/api/zotero/sync`
**State**: `useState`, `useEdithStore` (selection, pinnedSources), `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Explain term** | `POST /api/explain-term` | LLM defines an academic term in context | Uses selected text + surrounding context |
| **Peer review** | `POST /api/peer-review` | Simulates 2-3 AI reviewers critiquing paper | Reads paper text from ChromaDB chunks |
| **Zotero sync** | `POST /api/zotero/sync` | Import reference metadata | Merges into library |

**Data flow**: Inspector reacts to `useEdithStore.selection` — when you click a source in ChatPanel, Inspector shows its details. Pinned sources stored in `useEdithStore.pinnedSources`. Source metadata displayed from the `Source` objects attached to chat messages.

---

## 5. GraphPanel (Atlas) — 1,218 lines

**Data sources**: 11 fetch calls
**State**: `useState`, `useEdithStore`, `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Citation graph** | `GET /api/citation-graph` | Builds node-edge graph from library citations | Reads all papers' citation metadata from ChromaDB |
| **Citation stats** | `GET /api/citation-graph/stats` | Aggregate stats (nodes, edges, clusters) | Same data, summarized |
| **KG stats** | `GET /api/kg/stats` | Knowledge graph size (scholars, concepts, theories) | Reads `knowledge_graph.json` |
| **Build graph** | `POST /api/pipelines/build-graph` | Constructs KG from library papers | Processes all papers → adds scholars, theories, concepts |
| **Extract entities** | `POST /api/pipelines/extract-entities` | NER on paper text | Reads paper chunks |
| **Dedup sources** | `POST /api/sources/dedup` | Finds duplicate papers in library | Compares sha256 + title similarity |
| **Bibliography** | `POST /api/bibliography` | Generates formatted reference list | Reads library metadata |
| **VIBE analysis** | `POST /api/vibe/{datasets,execute,explain,generate}` | Statistical analysis and visualization | Reads paper data, generates plots |

**Persistence**: Knowledge graph persisted to `knowledge_graph.json` on Bolt drive. Citation graph computed on-demand from ChromaDB metadata. Atlas 3D positions cached in memory (`vector_mapping.py`).

---

## 6. SocraticChamberPanel — 494 lines

**Data sources**: 8 fetch calls
**State**: `useState`, `useEffect`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Process paper** | `POST /api/socratic/process` | LLM analyzes paper, generates Socratic challenges | Reads paper text from ChromaDB |
| **Chamber state** | `GET /api/socratic/chamber-state` | Current challenge list + progress | Reads from `SocraticNeedle` in-memory state |
| **Resolve challenge** | `POST /api/socratic/resolve` | You respond to a challenge, LLM evaluates | Reads challenge context + your response |
| **Rigor score** | `POST /api/socratic/rigor` | Overall rigor assessment | Aggregates resolved challenges |
| **Committee** | `POST /api/socratic/committee` | 5 AI agents independently analyze | Each agent does separate RAG retrieval |
| **Sandbox** | `POST /api/socratic/sandbox` | Hands-on method exploration | Generates toy data matching paper's method |
| **Socratic question** | `POST /api/cognitive/socratic/question` | Single probing question from AI | Uses paper + knowledge graph context |
| **Evaluate response** | `POST /api/cognitive/socratic/evaluate` | Evaluates your answer to a Socratic question | Cross-references against sources |

**Persistence**: Challenge state lives in `SocraticNeedle` (in-memory per session). Committee results not persisted — regenerated each time. Sandbox results saved to audit log.

---

## 7. CausalLabPanel — 446 lines

**Data sources**: 11 fetch calls
**State**: `useState`, `useEffect`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Extract claims** | `POST /api/causal/extract` | NLP extracts "X causes Y" claims from paper | Reads paper text |
| **Build DAG** | `POST /api/causal/graph` | Constructs DAG from extracted claims | Combines all causal claims into directed graph |
| **Counterfactual** | `POST /api/causal/counterfactual` | "What if X had not happened?" | Uses structural causal model |
| **Forecast** | `POST /api/causal/forecast` | Projects future effects along causal chains | Uses DAG + parameter estimates |
| **Stress test** | `POST /api/causal/stress-test` | Tests robustness of causal claims | Perturbs DAG parameters |
| **Policy shock** | `POST /api/simulation/shock` | Monte Carlo: 10K agents react to policy change | Creates synthetic population, simulates months |
| **Synth control** | `POST /api/sim/synth-control` | Synthetic control method estimation | Generates control unit from donor pool |
| **Placebo test** | `POST /api/sim/placebo-test` | Placebo/falsification test | Re-runs analysis with fake treatment |
| **Sim status** | `GET /api/sim/status` | Current simulation state | In-memory `MonteCarloEngine` state |
| **Causal proof** | `POST /api/connectome/causal-proof` | Formal verification of causal pathway | Traverses knowledge graph for evidence chain |
| **Ghost variables** | `GET /api/monitor/ghost-variables` | Detects unobserved confounders | Analyzes DAG for incomplete conditioning |

**Persistence**: DAGs and simulation results are in-memory per session. Causal claims extracted fresh each time from paper text. Monte Carlo populations regenerated each run unless cached.

---

## 8. ForensicWorkbenchPanel — 637 lines

**Data sources**: 6 fetch calls
**State**: `useState`, `useEffect`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Deconstruct paper** | `POST /api/forensic/deconstruct` | Full forensic audit: citations, datasets, estimators, variables, theory | Reads paper text → PaperDeconstructor pipeline |
| **Sniper audit** | `POST /api/sniper/audit` | 3-stage forensic teardown (causal structure → cross-ref → sensitivity) | Cross-references against entire library |
| **Defend claims** | `POST /api/sniper/defend` | Counter-argument generation for audit findings | Uses audit results + library sources |
| **Sandbox** | `POST /api/forensic/sandbox` | Method experimentation environment | Generates synthetic data matching paper |
| **Drift report** | `GET /api/drift/report` | Semantic drift analysis for key terms | Reads historical term usage from `semantic_drift.json` |
| **State** | `GET /api/forensic/state` | Current workbench session state | In-memory `ForensicWorkbench` state |

**Persistence**: Forensic results in-memory per session. Drift data persisted to `semantic_drift.json`. Sniper audit results logged to audit trail.

---

## 9. CognitivePanel — 144 lines

**Data sources**: 4 fetch calls
**State**: `useState`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Active persona** | `GET /api/cognitive/persona/active` | Current AI persona (Methodologist, Theorist, etc.) | Reads from `cognitive_engine` state |
| **List personas** | `GET /api/cognitive/persona/list` | All available personas + descriptions | Hardcoded persona definitions |
| **Spaced rep due** | `GET /api/cognitive/spaced-rep/due` | Cards due for review today | Reads from flashcard files |
| **Spaced rep stats** | `GET /api/cognitive/spaced-rep/stats` | Overall learning statistics | Aggregates flashcard review history |

**Persistence**: Persona selection stored in `cognitive_engine` module state. Flashcard stats come from `Vault/flashcards/*.json` files.

---

## 10. OraclePanel — 165 lines

**Data sources**: 2 fetch calls
**State**: `useState`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Check heartbeat** | `POST /api/oracle/heartbeat/check` | Queries OpenAlex/Scholar for new papers on your topics | Reads watch topics from oracle config |
| **Get alerts** | `GET /api/oracle/heartbeat/alerts` | List of new paper alerts | Reads persisted alerts from `.edith_oracle_alerts.json` |

**Persistence**: Alerts persisted to `.edith_oracle_alerts.json`. Watch topics configured in OracleWatcher. Runs in background thread when started.

---

## 11. MapPanel — 809 lines

**Data sources**: 5 fetch calls
**State**: `useState`, `useEdithStore`, `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Batch questions** | `POST /api/batch-questions` | Run multiple questions against library | Retrieves sources for each question |
| **Bibliography** | `POST /api/bibliography` | Formatted reference list | Reads library metadata |
| **Language detect** | `POST /api/detect-language` | Identifies paper language | Analyzes text sample |
| **KML export** | `GET /api/earth/kml-export` | Downloads .kml for Google Earth | Reads geo metadata from library papers |
| **Reading list** | `POST /api/reading-list` | LLM generates suggested reading order | Based on library topics + gaps |

**Persistence**: Map state (zoom, center) in `localStorage`. KML generated on-demand. Research density computed from library metadata.

---

## 12. NotesPanel — 677 lines

**Data sources**: 14 fetch calls
**State**: `useState`, `useEdithStore`, `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Get notes** | `GET /api/notes` | All saved research notes | Reads from `.edith_notes.json` |
| **Draft note** | `POST /api/notes/draft` | Auto-save draft as you type | Writes to `.edith_notes_draft.json` |
| **Commit note** | `POST /api/notes/commit` | Finalize and save note | Moves from draft to committed notes |
| **Shadow draft** | `POST /api/shadow/draft` | AI co-writing assistant | LLM continues your draft text |
| **Diary** | `GET/POST /api/diary` | Research diary entries | Reads/writes `.edith_diary.jsonl` |
| **Search sources** | `GET /api/search?q=` | Find sources to cite in notes | ChromaDB vector search |
| **Export** | `POST /api/export/{latex,word,notion}` | Export notes in various formats | Reads current note content |
| **Bibliography** | `POST /api/bibliography` | Reference list for cited sources | Reads library metadata |
| **Reading list** | `POST /api/reading-list` | Suggested further reading | Based on note topics |
| **Contradictions** | `POST /api/contradictions` | Check if note claims contradict sources | Cross-references note text |
| **Source freshness** | `POST /api/source-freshness` | Recency check on cited sources | Reads publication years |
| **Paragraph confidence** | `POST /api/paragraph-confidence` | Per-paragraph grounding scores | Cross-refs each paragraph |

**Persistence**: Notes in `.edith_notes.json`, drafts in `.edith_notes_draft.json`, diary in `.edith_diary.jsonl` — all on server. Local `localStorage` for editor state.

---

## 13. OpenAlexPanel (Discover) — 807 lines

**Data sources**: 5 fetch calls
**State**: `useState`, `useEdithStore`, `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Recommend** | `POST /api/openalex/recommend` | Searches OpenAlex for papers matching your library | Analyzes library topics → queries external APIs |
| **Import paper** | `POST /api/openalex/import` | Downloads and indexes a discovered paper | Adds to ChromaDB, becomes part of library |
| **Score paper** | `POST /api/score` | Relevance scoring for discovered papers | Compares against library embeddings |
| **Chat about paper** | `POST /chat` | Discuss discovered paper with Winnie | Uses paper abstract as context |
| **Bibliography** | `POST /api/bibliography` | Reference list for discovered papers | Reads metadata |

**Persistence**: Discovered papers saved to search history in `localStorage`. Imported papers become permanent ChromaDB index entries.

---

## 14. DatasetsPanel — 413 lines

**Data sources**: 9 fetch calls
**State**: `useState`, `useEdithStore`, `useEffect`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **List datasets** | `GET /api/datasets` | Datasets referenced across library papers | Scans library metadata for dataset names |
| **Index health** | `GET /api/index/health` | ChromaDB collection health | Reads collection stats |
| **Run indexing** | `POST /api/index/run` | Re-indexes documents | Processes all files on Bolt drive |
| **Upload** | `POST /api/upload` | Upload new dataset or paper | Saves to Bolt drive |
| **KG stats** | `GET /api/kg/stats` | Knowledge graph size | Reads KG JSON |
| **Entity extraction** | `POST /api/pipelines/extract-entities` | NER on datasets/papers | Processes text |
| **Paper ingestion** | `POST /api/pipelines/ingest-papers` | Batch ingest multiple papers | Chunks + embeds all at once |
| **Dedup** | `POST /api/sources/dedup` | Find duplicate files | Compares sha256 hashes |
| **Language detect** | `POST /api/detect-language` | Identifies dataset language | Text analysis |

**Persistence**: Datasets identified from library metadata (ChromaDB). Upload saves to Bolt drive. Entity extraction results displayed but not separately persisted.

---

## 15. RunsPanel — 635 lines

**Data sources**: 20 fetch calls
**State**: `useState`, `useEdithStore`, `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **List runs** | `GET /api/runs` | Past pipeline run history | Reads from run log on disk |
| **Schedule run** | `POST /api/runs/schedule` | Schedule overnight pipeline | Saves to overnight queue |
| **Trigger training** | `POST /api/training/trigger` | Start fine-tuning job | Reads training JSONL → sends to OpenAI |
| **Training status** | `GET /api/training/status` | Fine-tune job progress | Polls OpenAI API status |
| **Training costs** | `GET /api/training/costs` | $/tokens for training | Reads from cost tracker |
| **Quality check** | `GET /api/training/quality` | Training data quality metrics | Analyzes JSONL for issues |
| **Dedup training** | `POST /api/training/dedup` | Remove duplicate training examples | Reads + deduplicates JSONL |
| **DPO prepare** | `POST /api/training/dpo-prepare` | Prepare preference data for DPO | Reads feedback log |
| **Fine-tune check** | `GET /api/training/finetune-check` | Pre-flight validation | Checks JSONL format + size |
| **Balance** | `POST /api/training/balance` | Balance training data distribution | Reads + rebalances JSONL |
| **Dual brain** | `POST /api/pipelines/dual-brain` | Run Winnie vs Gemini comparison | Both models answer, judge evaluates |
| **Eval** | `POST /api/pipelines/eval` | Evaluate model quality | Runs test suite against model |
| **Feedback** | `POST /api/pipelines/feedback` | Log model quality feedback | Appends to feedback JSONL |
| **Overnight** | `POST /api/pipelines/overnight` | Run overnight batch pipeline | Processes all queued jobs |
| **A/B test** | `POST /api/ab-test` | Run A/B test between models | Queries both, compares results |
| **Active learning** | `POST /api/active-learning` | Identify high-value training examples | Scores unlabeled data by uncertainty |
| **Active learning review** | `POST /api/active-learning/review` | Human review of suggested examples | Marks examples as approved/rejected |
| **Index controls** | `GET/POST /api/index/{health,run,pause,resume}` | Index management | ChromaDB controls |

**Persistence**: Training data in `edith_master_train.jsonl`. Run history in run log files. Cost tracking in `_session_costs`. Fine-tune jobs tracked via OpenAI API.

---

## 16. SettingsPanel — 664 lines

**Data sources**: 21 fetch calls
**State**: `useState`, `useEdithStore`, `useEffect`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Status** | `GET /api/status` | Full system status | Backend state |
| **Set data root** | `POST /api/set_data_root` | Configure Bolt drive path | Writes to env |
| **Validate key** | `POST /api/validate-key` | Test API key validity | Calls Gemini/OpenAI API |
| **Connector key** | `POST /api/settings/connector-key` | Save API key for a connector | Writes to `.edith_keys.json` |
| **Connector status** | `GET /api/connectors/hub/live-status` | Test all connector API keys | Pings each API |
| **Rate limits** | `GET /api/connectors/rate-limits` | Current API rate limit usage | Reads from rate limiter |
| **Test all** | `POST /api/connectors/test-all` | Batch test all connectors | Calls each API |
| **Mendeley status** | `GET /api/mendeley/status` | OAuth token status | Reads stored token |
| **Mendeley sync** | `POST /api/mendeley/sync` | Full library sync | Fetches from Mendeley API |
| **Zotero sync** | `POST /api/zotero/sync` | Full library sync | Fetches from Zotero API |
| **Quick prompts** | `GET /api/quick-prompts` | Starter prompt list | Based on library |
| **Run indexing** | `POST /api/index/run` | Trigger indexing | ChromaDB pipeline |
| **Index version** | `GET /api/index/version` | Index format version | Reads from collection metadata |
| **Training costs** | `GET /api/training/costs` | Fine-tuning costs | OpenAI cost tracker |
| **Fine-tune check** | `GET /api/training/finetune-check` | Pre-flight for training | JSONL validation |
| **Sample data** | `POST /api/sample-data/load` | Load demo papers | Downloads sample PDFs |
| **Trust status** | `GET /api/trust/status` | Security posture | Reads security config |
| **DPA** | `POST /api/trust/dpa` | Data processing agreement | Reads/writes DPA acceptance |
| **Shared mode** | `POST /api/shared-mode` | Enable/disable multi-user | Toggles auth requirement |
| **Alert subscribe** | `POST /api/alerts/subscribe` | Register for push alerts | Saves webhook URL |

**Persistence**: API keys in `.edith_keys.json` (encrypted). Data root in environment. Trust/Security config in `.edith_trust.json`. OAuth tokens in `.edith_mendeley_token.json`.

---

## 17. DoctorPanel — 636 lines

**Data sources**: 16 fetch calls
**State**: `useState`, `useEffect`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Health check** | `GET /api/doctor` | Full diagnostic (ChromaDB, APIs, disk, memory) | Reads system state |
| **Heal** | `POST /api/doctor/heal` | Auto-fix detected issues | Repairs ChromaDB, clears caches |
| **Logs** | `GET /api/doctor/logs` | Server log tail | Reads log file |
| **Disk** | `GET /api/doctor/disk` | Disk usage breakdown | `du` on data directories |
| **Config** | `POST /api/doctor/config` | Read/write server config | Reads/writes config files |
| **Index controls** | `GET/POST /api/index/{health,version,pause,resume}` | Index management | ChromaDB state |
| **Lockdown** | `POST /api/lockdown` | Emergency security lockdown | Disables all write operations |
| **Manifest verify** | `POST /api/manifest/verify` | Verify file integrity | Checks sha256 hashes |
| **Corpora** | `GET /api/corpora` | List ChromaDB collections | Reads collection names |
| **Trust center** | `GET /api/trust/{status,dpa,hardware,audit-log}` | Security posture | Reads security config + hardware info |

**Persistence**: Diagnostic results not persisted (real-time checks). Config changes written to server config files. Audit log appended to `.edith_audit.jsonl`.

---

## 18. NeuralHudPanel — 651 lines

**Data sources**: 8 fetch calls
**State**: `useState`, `useEffect`, `localStorage`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Vitals** | `GET /api/monitor/vitals` | CPU, memory, API latency, error rates | Real-time system metrics |
| **HUD snapshot** | `GET /api/hud/snapshot` | Current system state summary | Aggregates all module statuses |
| **Master HUD** | `GET /api/master/hud` | Comprehensive dashboard data | All metrics in one call |
| **HUD HTML** | `GET /api/hud/html` | Server-rendered HUD panel | Pre-rendered HTML |
| **Integrity** | `GET /api/monitor/integrity` | File integrity verification | Checks sha256 manifest |
| **Overnight** | `GET /api/monitor/overnight` | Overnight batch results | Reads completed job results |
| **Paradigm** | `GET /api/monitor/paradigm` | Research paradigm analysis | LLM analysis of library trends |
| **Report** | `GET /api/monitor/report` | Full monitoring report | Aggregates all vitals |

**Persistence**: Vitals in-memory (real-time). Overnight results on disk. HUD auto-refreshes on WebSocket (`/ws/dashboard`).

---

## 19. TrustCenterPanel — 535 lines

**Data sources**: 11 fetch calls
**State**: `useState`, `useEffect`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Trust status** | `GET /api/trust/status` | Overall security posture | Reads config |
| **Hardware** | `GET /api/trust/hardware` | Secure enclave, TPM status | System hardware check |
| **DPA** | `POST /api/trust/dpa` | Data processing agreement | Reads/writes acceptance |
| **Logic trace** | `GET /api/trust/logic-trace` | AI reasoning transparency log | Recent chain-of-thought |
| **Audit log** | `GET /api/trust/audit-log?limit=20` | Recent system events | Reads `.edith_audit.jsonl` |
| **Recent audits** | `GET /api/audit/recent` | Latest security audits | Reads audit trail |
| **Soul init** | `POST /api/security/soul/init` | Initialize thought-chain signing | Creates crypto key pair |
| **Soul verify** | `POST /api/security/soul/verify` | Verify thought chain integrity | Checks signatures |
| **Anomaly stats** | `GET /api/security/anomaly/stats` | Anomaly detection statistics | ML-based pattern analysis |
| **Anomaly alerts** | `GET /api/security/anomaly/alerts` | Active anomaly alerts | Reads alert queue |
| **Security logs** | `GET /api/security/logs/list` | Security event log | Reads `_security_audit.log` |

**Persistence**: Audit trail in `.edith_audit.jsonl` (append-only). Trust config in `.edith_trust.json`. Thought chains in `antigravity_engine` signed index. Security logs in `_security_audit.log`.

---

## 20. MissionMapPanel — 334 lines

**Data sources**: 4 fetch calls
**State**: `useState`, `useEdithStore`, `useEffect`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **List missions** | `GET /api/missions/list` | Active and past missions | Reads from mission store |
| **Templates** | `GET /api/missions/templates` | Available mission templates | Hardcoded + custom templates |
| **Create mission** | `POST /api/missions/create` | Launch a new research mission | Writes to mission store |
| **Route metrics** | `GET /api/metrics/routes` | Which routes are busiest | Reads from in-memory call counter |

**Persistence**: Missions stored server-side. Templates include hardcoded defaults. Route metrics reset on server restart.

---

## 21. DevOpsPanel — 174 lines

**Data sources**: 3 fetch calls
**State**: `useState`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Cache stats** | `GET /api/infra/cache/stats` | Cache hit/miss rates | Reads from in-memory cache metrics |
| **Watcher status** | `GET /api/jarvis/watcher/status` | Jarvis file watcher state | Reads from `AmbientWatcher` |
| **Maintenance status** | `GET /api/maintenance/status` | Overnight job status | Reads from job queue |

**Persistence**: All in-memory stats. Resets on restart.

---

## 22. RhythmPanel — 136 lines

**Data sources**: 1 fetch call
**State**: `useState`

| Action | Endpoint | New Data | Old Data |
|---|---|---|---|
| **Rhythm states** | `GET /api/rhythm/states` | Research activity rhythm analysis | Analyzes audit log timestamps for work patterns |

**Persistence**: Reads from `.edith_audit.jsonl` timestamps. No separate persistence.

---

## 23–30. Remaining Panels

| Panel | Lines | Fetch Calls | Data Pattern |
|---|---|---|---|
| **CommandPalette** | 478 | 15 | Keyboard-triggered commands → calls various APIs (boot, fix, train, vault) |
| **SetupWizard** | 527 | 3 | First-run wizard → validates key, loads sample data, checks status |
| **DocumentViewer** | 155 | 0 | Pure display — receives PDF path from selection, renders in iframe |
| **IndexingBanner** | 103 | 3 | Status bar showing indexing progress → pause/resume controls |
| **ThreadSidebar** | 102 | 0 | Thread management UI → reads/writes `useEdithStore.threads` → `localStorage` |
| **ToolsPanel** | 165 | 0 | Navigation hub → no data of its own, launches other panels |
| **ToastProvider** | 71 | 0 | Notification display → reads `useEdithStore.toasts` |
| **ErrorBoundary** | 104 | 1 | Crash recovery → checks `/api/monitoring/health`, shows error UI |

---

## Data Persistence Summary

```
┌─────────────────────────────────────────────────┐
│                 PERSISTENCE LAYERS              │
├─────────────┬───────────────────────────────────┤
│ ChromaDB    │ All paper chunks + embeddings     │
│             │ All metadata (topic, method, etc.) │
│             │ Permanent until deleted            │
├─────────────┼───────────────────────────────────┤
│ Bolt Drive  │ Original PDFs/docs                │
│             │ Flashcards (.json)                │
│             │ Training data (.jsonl)            │
│             │ Knowledge graph (.json)           │
│             │ Dream engine bridges (.md)        │
├─────────────┼───────────────────────────────────┤
│ Server JSON │ .edith_paper_notes.json           │
│             │ .edith_notes.json                 │
│             │ .edith_diary.jsonl                │
│             │ .edith_audit.jsonl (append-only)  │
│             │ .edith_keys.json (encrypted)      │
│             │ .edith_trust.json                 │
│             │ .edith_oracle_alerts.json         │
│             │ semantic_drift.json               │
│             │ knowledge_graph.json              │
├─────────────┼───────────────────────────────────┤
│ In-Memory   │ _library_cache (rebuilt every 5m) │
│             │ SocraticNeedle challenges          │
│             │ MonteCarloEngine populations       │
│             │ ForensicWorkbench session          │
│             │ CausalDAG graphs                   │
│             │ Route call counters                │
│             │ System metrics/vitals              │
├─────────────┼───────────────────────────────────┤
│ localStorage│ Chat history (last 200 msgs)      │
│             │ Research threads                   │
│             │ Active mode/theme                  │
│             │ Map zoom/center                    │
│             │ Discovery search history           │
│             │ Editor state (notes)               │
├─────────────┼───────────────────────────────────┤
│ External    │ OpenAI fine-tune jobs              │
│ APIs        │ Mendeley OAuth tokens              │
│             │ Zotero API keys                    │
│             │ OpenAlex paper metadata            │
└─────────────┴───────────────────────────────────┘
```
