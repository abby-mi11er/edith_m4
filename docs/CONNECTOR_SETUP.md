# E.D.I.T.H. Connector Setup Guide

> Arctic Crystal Ferrari Edition — All 16 external connectors, organized by "Avengers" role.

---

## Quick Start

1. Go to **Settings → Connectors Hub** in E.D.I.T.H.
2. Click each connector's **key icon** to enter your API key
3. Click **⚡ Test All Connectors** to verify everything

> **Pro Tip (M4 Pro):** Paste keys into the Switchboard UI rather than editing `.env` manually — this ensures they are immediately available to all bridge modules without a restart.

---

## 🛡️ Intelligence & Verification Layer

### Anthropic (Claude)
| | |
|---|---|
| **Role** | Deep methodological reasoning, "Second Opinion" in chat |
| **Key Setup** | [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) |
| **Env Var** | `ANTHROPIC_API_KEY` |
| **Bridge Module** | `anthropic_bridge.py` |
| **Used By** | ChatPanel (second opinion), ForensicWorkbench (sniper audit), committee voting |
| **Success Indicator** | Winnie starts providing "Second Opinions" on debate-depth queries |

### New York Times (Article Search API)
| | |
|---|---|
| **Role** | Policy journalism coverage 1851–present, 170+ years of SNAP/welfare/immigration reporting |
| **Key Setup** | [developer.nytimes.com](https://developer.nytimes.com/accounts/create) → Create App → Copy API key |
| **Env Var** | `NYT_API_KEY` |
| **Bridge Module** | `nyt_bridge.py` (Article Search, Most Popular, Top Stories, policy search helper) |
| **Used By** | ChatPanel (policy fact-checking), ForensicWorkbench (media coverage audit) |
| **Success Indicator** | Policy queries show NYT article citations |
| **Cost** | **Free** — 500 requests/day, no credit card |

### Consensus
| | |
|---|---|
| **Role** | Scientific grounding; checks thesis claims vs. 200M+ papers |
| **Key Setup** | [consensus.app/home/api](https://consensus.app/home/api) |
| **Env Var** | `CONSENSUS_API_KEY` |
| **Bridge Module** | `consensus_bridge.py` |
| **Used By** | ChatPanel (evidence synthesis), CognitivePanel (peer review) |
| **Success Indicator** | Answers show "Consensus: X% of papers agree" |

---

## 🏛️ "Soul" Feeders (Library Sync)

### Zotero
| | |
|---|---|
| **Role** | Bibliography sync — bi-directional with your Zotero library |
| **Key Setup** | [zotero.org/settings/keys](https://www.zotero.org/settings/keys) → Create new private key → Check "Allow library access" |
| **Env Vars** | `ZOTERO_API_KEY`, `ZOTERO_USER_ID` |
| **Bridge Module** | `zotero_bridge.py` |
| **Used By** | LibraryPanel (import/sync), export flow (RIS), SettingsPanel (Sync Zotero button) |
| **Success Indicator** | Library shows Zotero items, "Sync Zotero" button shows item count |

### Mendeley
| | |
|---|---|
| **Role** | Import from Mendeley library + annotations |
| **Key Setup** | [dev.mendeley.com/myapps.html](https://dev.mendeley.com/myapps.html) → Register new app → Get Client ID + Secret |
| **Env Var** | `MENDELEY_ACCESS_TOKEN` |
| **Bridge Module** | `mendeley_bridge.py` |
| **Used By** | LibraryPanel (import), Bolt protocol (mirror) |
| **Success Indicator** | Oyen Bolt begins mirroring your Mendeley library |

---

## ✍️ Output & Math Layer

### MathPix (OCR → LaTeX)
| | |
|---|---|
| **Role** | Convert iPad equation sketches directly into LaTeX code |
| **Key Setup** | [accounts.mathpix.com](https://accounts.mathpix.com) |
| **Env Vars** | `MATHPIX_APP_ID`, `MATHPIX_APP_KEY` |
| **Bridge Module** | `mathpix_bridge.py` |
| **Used By** | NotesPanel (image paste), ChatPanel (equation rendering) |
| **Success Indicator** | Hand-drawn math renders in the NotesPanel |

### Overleaf (Git Integration + Open in Overleaf)
| | |
|---|---|
| **Role** | One-click push your thesis to Overleaf via Git |
| **Method 1: Git Push** | Open project → Menu (top left) → **Git** → Copy Git URL. Set `OVERLEAF_PROJECT_URL` to the Git URL and `OVERLEAF_GIT_TOKEN` to your Overleaf password |
| **Method 2: Open in Overleaf** | E.D.I.T.H. can also generate a direct `https://www.overleaf.com/docs?snip_uri=...` link that opens your exported LaTeX in a new Overleaf project — no Git setup needed |
| **Key Setup** | [overleaf.com/project](https://www.overleaf.com/project) → Open project → Menu → Git |
| **Env Vars** | `OVERLEAF_GIT_TOKEN`, `OVERLEAF_PROJECT_URL` |
| **Bridge Module** | `overleaf_bridge.py` |
| **Used By** | Export flow (Push to Overleaf), ForensicWorkbench (adversarial defender auto-audits before push) |
| **Success Indicator** | "Push to Overleaf" button glows green |

### Notion
| | |
|---|---|
| **Role** | Workspace export — push answers, notes, and research to Notion |
| **Key Setup** | [notion.so/my-integrations](https://www.notion.so/my-integrations) → Create integration → Copy token |
| **Env Var** | `NOTION_TOKEN` |
| **Bridge Module** | `notion_bridge.py` |
| **Used By** | CommandPalette (Push to Notion), export flow |
| **Success Indicator** | "Push to Notion" command works in ⌘K |

---

## 🌍 Truth & Logic Layer

### Google Earth Engine (GEE)
| | |
|---|---|
| **Role** | Satellite imagery, land-use analysis, geospatial audit for data integrity |
| **Setup (Local, recommended)** | Run 3 commands in terminal (see below). No JSON key file needed. |
| **Setup (Service Account)** | Create SA key in GCP Console → set `GOOGLE_EARTH_ENGINE_KEY` to JSON path. For unattended/server use. |
| **Env Vars** | `GOOGLE_EARTH_ENGINE_PROJECT` (GCP project ID, e.g. `edith-thesis`) |
| **Bridge Module** | `google_earth_bridge.py` (356 lines — `analyze_land_use`, `audit_location`, `counterfactual_analysis`) |
| **Used By** | MapPanel, ForensicWorkbench (Stage 3: data integrity), Sniper audit |
| **Success Indicator** | MapPanel shows satellite data, sniper audit includes geospatial validation |

**Quick Setup (M4 Mac — 3 commands, one time):**
```bash
pip install earthengine-api
earthengine authenticate       # opens browser, stores creds in ~/.config/earthengine/
earthengine set_project edith-thesis
```

After this, E.D.I.T.H.'s `google_earth_bridge.py` automatically picks up your credentials via `ee.Initialize()`.

**GCP Project Setup:**
1. Go to [console.cloud.google.com](https://console.cloud.google.com) → Create project (e.g. `edith-thesis`)
2. Enable the **Earth Engine API**: APIs & Services → Library → Search "Earth Engine" → Enable
3. Register for Earth Engine: [code.earthengine.google.com/register](https://code.earthengine.google.com/register)
4. Noncommercial use (academic research) is **free**

### DAGitty
| | |
|---|---|
| **Role** | Causal DAG analysis — backdoor path identification |
| **Bridge Module** | `dagitty_bridge.py` |
| **Used By** | CausalLabPanel, ForensicWorkbench (Stage 1) |
| **Note** | No API key required — uses embedded DAGitty engine |

### Stata
| | |
|---|---|
| **Role** | Live Stata subprocess execution: Oster δ, Monte Carlo, Cook's D |
| **Env Var** | `STATA_PATH` (path to local Stata executable) |
| **Bridge Module** | `stata_bridge.py` |
| **Used By** | ForensicWorkbench (Stage 2: sensitivity), Vibe Coder |
| **Success Indicator** | Sniper audit Stage 2 produces sensitivity analysis results |

---

## 🔍 Discovery Layer (No Keys Required)

### OpenAlex
| | |
|---|---|
| **Role** | Bulk paper discovery, citation data, recommendation engine |
| **Polite Pool** | Uses `mailto:your.email@university.edu` header for faster rate limits |
| **Env Var** | `OPENALEX_POLITE_EMAIL` (default: your university email) |
| **Bridge Module** | `openalex.py` |
| **Used By** | OpenAlexPanel, ForensicWorkbench (Stage 1.5: library cross-ref), discovery mode |
| **Note** | No API key required. Set your email for the "Polite Pool" (higher rate limits) |

### CrossRef
| | |
|---|---|
| **Role** | DOI resolution and metadata |
| **Bridge Module** | via `integrations.py` |
| **Note** | No API key required |

### ORCID
| | |
|---|---|
| **Role** | Researcher identity lookup |
| **Bridge Module** | via `integrations.py` |
| **Note** | No API key required |

### Connected Papers
| | |
|---|---|
| **Role** | Citation graph visualization, similarity clusters |
| **Bridge Module** | `connected_papers_bridge.py` |
| **Used By** | GraphPanel |

---

## 📊 `.env` Setup Checklist

| Variable | Priority | Success Indicator |
|----------|:--------:|-------------------|
| `ANTHROPIC_API_KEY` | 🔴 High | Winnie gives "Second Opinions" |
| `NYT_API_KEY` | 🔴 High | Policy queries show NYT article citations (free) |
| `CONSENSUS_API_KEY` | 🔴 High | Evidence synthesis percentages appear |
| `MENDELEY_ACCESS_TOKEN` | 🔴 High | Oyen Bolt mirrors your library |
| `ZOTERO_API_KEY` + `ZOTERO_USER_ID` | 🟡 Medium | "Sync Zotero" imports items |
| `MATHPIX_APP_ID` + `MATHPIX_APP_KEY` | 🟡 Medium | Hand-drawn math renders |
| `OVERLEAF_GIT_TOKEN` + `OVERLEAF_PROJECT_URL` | 🟡 Medium | "Push to Overleaf" glows green |
| `NOTION_TOKEN` | 🟢 Low | "Push to Notion" works |
| `GOOGLE_EARTH_ENGINE_KEY` + `_PROJECT` | 🟡 Medium | MapPanel shows satellite data |
| `STATA_PATH` | 🟡 Medium | Sniper Stage 2 runs Stata |
| `OPENALEX_POLITE_EMAIL` | 🟢 Low | Faster OpenAlex rate limits |

---

## Circuit Breaker Protection

Every keyed connector is protected by a circuit breaker in `resilience.py`:
- **Closed** (🟢): Working normally
- **Half-Open** (🟡): Recovering from failures, testing
- **Open** (🔴): 3+ consecutive failures, 5-minute cooldown

Monitor live status: **⌘⇧R** (Resilience Overlay) or `GET /api/resilience/breakers`
