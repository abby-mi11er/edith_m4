# E.D.I.T.H. — AI Research Assistant

**Even Dead I'm The Hero**

A local-first, privacy-hardened AI research assistant built for academic work. E.D.I.T.H. combines dual-brain AI architecture, 14 external connectors, and a full citation pipeline to help you research, analyze, and write — all from your own hardware.

---

## Why E.D.I.T.H.?

- **Your data stays yours.** No telemetry, no cloud storage, no tracking. Everything runs locally on your machine and an external drive.
- **Dual-brain AI.** A fine-tuned OpenAI model (Winnie) handles domain expertise while Gemini provides reasoning and second opinions.
- **Real academic tools.** Citation graphs, causal DAGs, methodological deconstruction, Socratic debate — not just a chatbot.
- **14 connectors.** OpenAlex, Semantic Scholar, CrossRef, NYT, Mendeley, MathPix, Notion, and more.

---

## Quick Start

```bash
git clone <repo-url>
cd edith
bash setup.sh
cp .env.example .env    # Add your API keys
python3 desktop_launcher.py
```

### First Run

The onboarding wizard walks you through:
1. **Welcome** — overview of capabilities
2. **Connect** — paste your API keys
3. **Index** — point to your research folder (PDFs, papers, notes)

---

## Architecture

| Layer | Stack |
|-------|-------|
| **Frontend** | React + Vite, 24 panels |
| **Backend** | FastAPI, circuit breakers, resilience layer |
| **AI** | Dual-brain (OpenAI fine-tuned + Gemini Flash) |
| **Agentic** | Intent classification, autonomous planning, pipeline chaining |
| **Index** | ChromaDB vector store, hybrid BM25 + semantic search |
| **Security** | Encrypted chat logs, biometric vault, anomaly detection |

### Panels

| Category | Panels |
|----------|--------|
| **Research** | Winnie Chat, Library, Discover, Home |
| **Tools** | Vibe Coder, Methods Lab, Paper Dive, Citations, Notes, Datasets |
| **Advanced** | Causal Lab, Socratic Chamber, Oracle, Cockpit, Security, System Health, Training, Doctor, Rhythm, DevOps |

### Connectors

| Connector | Cost | Purpose |
|-----------|------|---------|
| OpenAI / Winnie | ~$3-8/mo | Fine-tuned research AI |
| Gemini | Free | Reasoning, second brain |
| Anthropic | ~$2-5/mo | Second-opinion analysis |
| NYT | Free | Policy journalism 1851–present |
| OpenAlex | Free | 250M+ papers, citations |
| Semantic Scholar | Free | Citation search |
| CrossRef | Free | DOI resolution |
| Connected Papers | Free | Citation graph visualization |
| Mendeley | Free | Library + annotations |
| MathPix | Free tier | Equation OCR |
| Notion | Free | Workspace export |
| Overleaf | Free | LaTeX export |
| Google Earth Engine | Free | Satellite imagery |
| Stata | License | MLE, sensitivity analysis |

**Realistic monthly cost: $5–15/month.** Only OpenAI and Anthropic cost money.

---

## Key Features

### Winnie — Your Research AI
Fine-tuned language model trained on your academic domain. Cites sources using `[S#]` tags, refuses to fabricate, and writes in your voice.

### Vibe Coder
26 one-click research tools: generate Stata/R/Python code, run difference-in-differences, build regression tables, create visualizations — all from natural language.

### Methods Lab
Deconstruct any paper's methodology. Compare methods across studies. Ray-trace citation chains. Stress-test research designs.

### Causal Lab
Interactive DAG builder for causal inference. Define variables, draw edges, run structural causal models.

### Socratic Chamber
Three AI sages with adjustable rigor challenge your claims using adversarial questioning, evidence evaluation, and methodological scrutiny.

### Paper Dive
Visual citation graph explorer. Discover connected papers, trace intellectual lineages, find gaps in the literature.

### Oracle
Research monitoring dashboard. Watchlists, synthesis actions, guardrails, and shadow scanning for emerging literature.

---

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd+K` | Command palette |
| `Cmd+N` | New chat |
| `Cmd+,` | Settings |
| `Cmd+1-9` | Switch tabs |
| `Cmd+Shift+R` | Re-index library |
| `Cmd+E` | Save state |
| `Cmd+Shift+E` | Export to Word |

---

## External Drive Setup

E.D.I.T.H. is designed to run from an external drive for data sovereignty:

```
/Volumes/YourDrive/
├── Edith/              # App code (this repo)
├── Library/            # Your PDFs and papers
├── ChromaDB/           # Vector search index
├── Brain/              # Knowledge graphs
├── Connectome/         # Neural state snapshots
└── Vault/              # Encrypted backups
```

Set `EDITH_DATA_ROOT=/Volumes/YourDrive` in your `.env` file.

---

## Privacy

All data stays on your machine. No telemetry, no tracking, no cloud storage. Chat logs are encrypted at rest. See [PRIVACY_POLICY.md](docs/PRIVACY_POLICY.md).

---

## Docs

- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — System architecture
- [CONNECTOR_SETUP.md](docs/CONNECTOR_SETUP.md) — API key setup guide
- [SOVEREIGN_ARCHITECTURE.md](docs/SOVEREIGN_ARCHITECTURE.md) — Data sovereignty design
- [PRIVACY_POLICY.md](docs/PRIVACY_POLICY.md) — Privacy policy

---

## Related

- **[E.D.I.T.H. M2](https://github.com/YOUR_USERNAME/edith_m2)** — Lightweight 7-panel companion for everyday research. Same backend, streamlined UI.

---

## License

**Source-Available, Non-Commercial.** Free to use, modify, and learn from. Cannot be sold or republished as your own. See [LICENSE](LICENSE).
