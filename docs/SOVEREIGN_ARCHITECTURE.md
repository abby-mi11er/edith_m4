# E.D.I.T.H. — Complete Operations Guide

**How everything works, where it lives, and how to verify it.**

---

## The Two-Piece Architecture

E.D.I.T.H. is split into two physical halves that must be joined to work:

### Mac Internal SSD — The Engine

Everything at `/path/to/edith/`. This is the **app code** — replaceable from git.

```
/path/to/edith/
├── server/                    132 Python backend modules (FastAPI)
│   ├── main.py                App entry point, 400+ routes
│   ├── completions.py         AI inference (speculative_generate)
│   ├── chroma_backend.py      Vector search engine
│   ├── vault_config.py        Path registry → all paths point to Bolt
│   ├── drive_initialization.py Soul drive setup + verification
│   ├── biometric_vault.py     Keychain + Touch ID integration
│   ├── citadel_boot.py        Ignition sequence
│   ├── routes/                9 route modules (citadel, cockpit, etc.)
│   └── ... (128 more modules)
├── renderer/src/              React frontend
│   ├── App.tsx                Root component, panel routing
│   ├── panels/                30 TSX panel components
│   ├── polish.css             Arctic Crystal styling
│   └── hooks/                 Data fetching hooks
├── pipelines/                 AI pipelines (dual_brain, entity extraction)
├── scripts/                   Tools (mount_watcher, overnight_sharpen)
├── electron/                  Desktop app wrapper
├── training/                  JSONL training files (COPIES — originals on Bolt)
├── data/                      Knowledge graphs, feedback (COPIES — originals on Bolt)
├── tests/                     Trial scripts
├── docs/                      Architecture, privacy, wiring docs
├── .venv/                     Python virtual environment
├── node_modules/              React packages
├── .env                       API keys (never committed)
└── .git/                      Version history
```

**If you lose the Mac:** Clone git, `pip install`, `npm install`, plug in Bolt → back in business.

### Edith Bolt — The Soul

Everything at `/path/to/drive/`. This is **your data** — irreplaceable, physically yours.

```
/path/to/drive/
│
├── .edith_anchor              Soul UUID — app won't boot without this
│
├── ChromaDB/                  [4.5 GB] Vector database — Winnie's long-term memory
│   ├── chroma.sqlite3         The indexed embedding store
│   └── negative_memory.json   Retrieval feedback adjustments
│
├── Library/                   [42+ GB] Your entire research library
│   ├── PDFs/                  Paper PDFs (Mendeley/Zotero mirror)
│   ├── Research/              Paper projects
│   │   ├── 2 Year Paper GIS/       (1.7 GB)
│   │   ├── SNAP Paper Revisions/   (3.0 GB)
│   │   ├── Second Year Paper/      (6.1 GB)
│   │   ├── BECO/                   (7.1 MB)
│   │   └── Nationalized Politics Book Chapter/ (9.5 MB)
│   ├── Courses/               Course materials
│   │   ├── Active/                  (1.4 GB)
│   │   ├── Methods/                 (89 MB)
│   │   └── Past/                    (30 GB)
│   ├── Notability/            Handwritten notes (110 MB)
│   ├── Notion_Exports/        Notion exports (3.6 MB)
│   ├── EdithData/             Canon documents, inbox, projects (9.9 MB)
│   ├── FUTURE_PROJECTS/       Future research plans
│   ├── notes/                 Notes panel content
│   ├── pedagogy/              Teaching materials, mastery data
│   ├── mendeley/              Mendeley import data
│   └── bibliography_db.json   Bibliography database
│
├── Brain/                     [23+ MB] Winnie's training & learning data
│   ├── edith_master_train.jsonl     Master training set (3,091 examples)
│   ├── edith_openai_finetune.jsonl  OpenAI fine-tune format
│   ├── edith_dissertation_essays_train.jsonl
│   ├── edith_comparative_politics_train.jsonl
│   ├── edith_pei_train.jsonl
│   ├── edith_rag_train.jsonl
│   ├── edith_ontology_train.jsonl
│   ├── edith_sharpened_train.jsonl
│   ├── anki_all_*.jsonl             Anki flashcard decks
│   ├── ... (23 JSONL files total)
│   ├── Forge/                 Fine-tuning infrastructure
│   │   ├── Fine_Tuning/       Fine-tuning runs
│   │   ├── Runs/              Experiment runs
│   │   ├── Audit/             Audit logs
│   │   └── feedback.sqlite3   Student feedback database
│   ├── personas/              AI persona configurations
│   ├── feedback_training/     User correction data
│   ├── drive_training/        Training data from old Edith Drive
│   ├── experiment_ledger.json Experiment tracking
│   ├── feedback.sqlite3       Feedback database
│   └── spaced_rep.json        Spaced repetition state
│
├── Stata_Work/                [3.6 GB] Sensitive research datasets
│   ├── Raw_Data/              Census, welfare, Mexico voting data
│   │   ├── Mexico_VT_2009-2021/
│   │   └── conjunto_de_datos(2020_controls)/
│   ├── datasets/              Working datasets
│   └── mle_logs/              MLE analysis logs
│
├── Connectome/                [9+ MB] Knowledge graph & session state
│   ├── Snapshots/             StateWeld session saves
│   │   └── sessions/          Saved session states
│   ├── knowledge_graph/       Semantic knowledge
│   │   ├── scholars.json      Scholar profiles
│   │   ├── concepts.json      Research concepts
│   │   ├── debates.json       Academic debates
│   │   ├── theories.json      Theoretical frameworks
│   │   └── method_edges.json  Methodology connections
│   ├── contradictions/        Research contradiction logs
│   ├── vault_connectome/      Semantic graph from Vault
│   ├── sandbox/               Experimental work
│   ├── auto_nodes.json        Auto-generated knowledge nodes
│   ├── citation_graph.json    Citation network
│   ├── glossary_graph.json    Term glossary
│   ├── chapter_anchors.json   Dissertation chapter structure
│   ├── claim_inventory.json   Research claims inventory
│   ├── entity_timeline.json   Entity timeline data
│   ├── .edith_state.json      Application state
│   ├── .edith_socratic_state.json  Socratic dialogue state
│   ├── .edith_embed_cache.sqlite3  Embedding cache
│   ├── .edith_environment.json     Environment config
│   ├── .edith_commentary      AI commentary logs
│   └── .edith_journal         Research journal
│
├── Vault/                     [245 MB] Curated research vault
│   ├── Corpus/                Living library (125 MB)
│   │   ├── Vault/             Core curated papers
│   │   ├── Archives/          Historical archives
│   │   ├── Discovery/         Discovery queue
│   │   └── notebooks/         Research notebooks
│   ├── Forge/                 Training infrastructure (87 MB)
│   │   ├── Fine_Tuning/       Fine-tuning data
│   │   ├── Runs/              Training runs
│   │   ├── Audit/             Audit logs
│   │   ├── commentary/        Model commentary
│   │   ├── student_logs/      Learning logs
│   │   └── feedback.sqlite3   Feedback database
│   ├── VAULT/                 Encrypted materials (23 MB)
│   ├── Connectome/            Vault-level semantic graph (8.6 MB)
│   ├── FUTURE_PROJECTS/       Future project plans
│   ├── sovereign/             Sovereignty verification data
│   └── encrypted_logs/        Encrypted operation logs
│
├── .vault/                    Encrypted keys (AES-256), session tokens
│
├── exports/                   Export outputs
│   ├── artefacts/             Stata .do files, trial outputs
│   └── archive/               Archived exports
│
├── backups/                   [3.3 GB] Automated backups
│
├── Memory/                    EHBM — speculative retrieval cache
├── Scratch/                   EHBM — Stata temp + working compute
├── Weights/                   EHBM — LoRA adapter weights
└── Sovereign_Proofs/          ZKP hash certificates
```

**If you lose the Bolt:** You lose your research data. There is no cloud backup. This is by design — sovereign means YOU control the only copy.

**Rule: The app WILL NOT BOOT without the Bolt.**

---

## Step-by-Step: How It All Works

### 1. First-Time Setup (One-Time)

**On the Mac:**
```bash
# Clone the repo
git clone <repo> /path/to/edith
cd /path/to/edith

# Create Python environment
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Install frontend
cd renderer && npm install && cd ..

# Set up .env with API keys
cp .env.example .env
# Edit .env with your keys
```

**On the Bolt (plug it in):**
```bash
# Initialize the Soul
source .venv/bin/activate
python -c "
from server.drive_initialization import initialize_soul_drive
result = initialize_soul_drive('/path/to/drive', owner='Your Name')
print(result)
"
```

This creates:
- `.edith_anchor` — UUID that identifies this as YOUR Soul
- All directories: ChromaDB, Library, Brain, .vault, Stata_Work, Connectome, Memory, Scratch, Weights

### 2. The Ignition Sequence (Every Launch)

When you start E.D.I.T.H., this happens in order:

```
Step 1: ANCHOR CHECK
  └─ App looks for /path/to/drive/.edith_anchor
  └─ If missing → "INSERT SOUL DRIVE" lockout screen
  └─ If found → read Soul UUID

Step 2: ENVIRONMENT MAPPING
  └─ Set EDITH_DATA_ROOT=/path/to/drive
  └─ Set CHROMA_DB_PATH=/path/to/drive/ChromaDB
  └─ Set EDITH_LIBRARY_PATH=/path/to/drive/Library
  └─ Set EDITH_BRAIN_PATH=/path/to/drive/Brain
  └─ Set STATA_DATA=/path/to/drive/Stata_Work

Step 3: BACKEND BOOT
  └─ FastAPI starts on localhost:8000
  └─ 350 routes register
  └─ ChromaDB loads from Bolt
  └─ Connectors authenticate (Anthropic, NYT, etc.)

Step 4: FRONTEND BOOT
  └─ Vite dev server or Electron app loads
  └─ React UI mounts (30 panels)
  └─ WebSocket connects to event bus

Step 5: GHOST PROTOCOL ARMED
  └─ Mount Watcher starts monitoring Bolt at 100Hz
  └─ If Bolt pulled → RAM purge + screen lock
```

### 3. The Desktop App

**Current state: Development mode**
```bash
# Terminal 1: Backend
cd /path/to/edith
source .venv/bin/activate
uvicorn server.main:app --host 0.0.0.0 --port 8000

# Terminal 2: Frontend
cd /path/to/edith/renderer
npm run dev
# Opens at http://localhost:5173

# Terminal 3: Ghost Protocol (optional)
python scripts/mount_watcher.py --daemon
```

**Production mode (Electron):**
```bash
# Build the frontend
cd renderer && npm run build && cd ..

# Launch Electron
cd electron && npm start
# Opens native macOS app window
```

**What the user sees:**
1. Arctic Crystal UI with 30 tabbed panels
2. Chat with Winnie (CMD+1)
3. Library browser (CMD+2)
4. Knowledge Atlas (CMD+3)
5. Research Map (CMD+4)
6. OpenAlex Discovery (CMD+5)
7. Notes (CMD+6)
8. CMD+K for command palette

### 4. The Syncing Process

**What syncs and when:**

| Data | From | To | When |
|------|------|----|------|
| **ChromaDB vectors** | Generated at runtime | `Bolt/ChromaDB/` | Auto — when you index documents |
| **Training data** | Generated by overnight_sharpen | `Bolt/Brain/` | Nightly — automated |
| **PDFs/papers** | Drag-and-drop or Mendeley | `Bolt/Library/PDFs/` | Manual import |
| **Notes** | Created in Notes panel | `Bolt/Library/notes/` | Auto-saved on edit |
| **Stata work** | Generated by Stata | `Bolt/Stata_Work/` | Set as Stata working dir |
| **Knowledge graph** | Built during queries | `Bolt/Connectome/` | Auto — grows over time |
| **LoRA weights** | Generated by sharpening | `Bolt/Weights/` | Nightly — automated |
| **Session state** | Current session | `Bolt/Connectome/Snapshots/` | Auto — CMD+E to save |

**Edith Drive → Bolt (one-time migration):**
This copies your existing research data from the old Edith Drive to the new Bolt:
```bash
# With BOTH drives plugged in:
rsync -a "/path/to/drive/sovereign/"      "/path/to/drive/Vault/sovereign/"
rsync -a "/path/to/drive/encrypted_logs/" "/path/to/drive/Vault/encrypted_logs/"
rsync -a "/path/to/drive/notes/"           "/path/to/drive/Library/notes/"
rsync -a "/path/to/drive/pedagogy/"        "/path/to/drive/Library/pedagogy/"
rsync -a "/path/to/drive/ARTEFACTS/"       "/path/to/drive/exports/artefacts/"
rsync -a "/path/to/drive/session_states/"  "/path/to/drive/Connectome/Snapshots/sessions/"
rsync -a "/path/to/drive/training/"        "/path/to/drive/Brain/drive_training/"
rsync -a "/path/to/drive/knowledge_graph/" "/path/to/drive/Connectome/"
cp "/path/to/drive/feedback.sqlite3"       "/path/to/drive/Brain/"
cp "/path/to/drive/spaced_rep.json"        "/path/to/drive/Brain/"
cp "/path/to/drive/.edith_state.json"      "/path/to/drive/Connectome/"
```
`rsync -a` is resumable — if interrupted, re-run and it skips already-copied files.

### 5. Two-Machine Setup (M2 + M4)

```
M2 MacBook Air                              M4 Mac
├── /path/to/edith/  ←── git clone (same repo)
├── .venv/ (M2-specific)         ←── pip install (per machine)
├── .env (M2-specific keys)      ←── same keys, local copy
└── Points to Bolt when plugged in

The Bolt is the ONLY thing that moves between machines.
Same Soul UUID. Same data. Same Winnie. Different engine.
```

### 6. Security Layers

```
Layer 1: PHYSICAL
  └─ Data only on Bolt — pull it and data leaves

Layer 2: GHOST PROTOCOL (mount_watcher.py)
  └─ Drive pulled → RAM purge → screen lock → API kill

Layer 3: BIOMETRIC VAULT (biometric_vault.py)
  └─ API keys in macOS Keychain (Secure Enclave)
  └─ Only decrypted when Bolt UUID + Touch ID verified

Layer 4: ENCRYPTION
  └─ .vault/ encrypted with AES-256
  └─ Bolt can be APFS Encrypted (FileVault for external)

Layer 5: SESSION
  └─ JWT tokens revoked on window close
  └─ .edith_session.lock invalidated on disconnect
```

### 7. How to Verify Everything Works

**Quick smoke test:**
```bash
source .venv/bin/activate

# 1. Check Bolt is detected
python -c "from server.drive_initialization import find_bolt; print(find_bolt())"

# 2. Check backend boots
uvicorn server.main:app --port 8000 &
sleep 3
curl http://localhost:8000/api/system/dashboard | python -m json.tool

# 3. Check connectors
curl http://localhost:8000/api/connectors/test-all -X POST | python -m json.tool

# 4. Run full architecture trial (1,719 tests)
python tests/full_architecture_trial.py
```

**Full verification checklist:**
- [ ] Bolt mounts → `.edith_anchor` readable
- [ ] Backend boots → 350 routes registered
- [ ] ChromaDB loads from `Bolt/ChromaDB/`
- [ ] Connectors authenticate (Anthropic ✅, Notion ✅, OpenAlex ✅)
- [ ] Chat with Winnie works
- [ ] Index a document → vectors saved to Bolt
- [ ] Notes save to `Bolt/Library/notes/`
- [ ] Ghost Protocol: pull Bolt → screen locks
- [ ] Architecture trial: 99.9%+ pass rate

---

## What's Still Needed

| Item | Status | What To Do |
|------|--------|------------|
| Finish Edith Drive → Bolt sync | 🔄 Paused | Plug both drives in, re-run rsync commands above |
| NYT API key activation | ⏳ Waiting | Key may need 24hrs to activate on NYT's end |
| Mendeley OAuth | 🔲 Manual | Open Settings panel → click "Authorize Mendeley" |
| Electron production build | 🔲 Future | `npm run build` + code signing for app store |
| APFS Encryption on Bolt | 🔲 Future | Disk Utility → encrypt drive |
| Cold Storage venv symlink | 🔲 Future | Move .venv to Bolt, symlink back |
