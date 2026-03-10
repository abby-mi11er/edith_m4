# Edith Brain OS — Multi-Model Cognitive Architecture (v2)

> A growing mind, not a chat app over documents.

---

## The Core Principle

**Debate generates candidates. Verification filters. Learning is curation + tuning.**

Multi-agent debate improves reasoning and factuality—but only when deliberation artifacts are validated, stored, and reused. Showing raw debate to a user doesn't equal transparency; structured outputs do.

---

## 1. Memory Hierarchy

Edith's continuity comes from hierarchical memory, not from any single model.

| Tier | Analogy | What Lives Here | Current Implementation |
|------|---------|----------------|----------------------|
| **Working Memory** | RAM | Current Evidence Packet: top chunks, short summaries, active goals, conversation context | System prompt + retrieved sources per query |
| **Session Memory** | Recent recall | Cross-session topic continuity, document references, decisions | `session_memory.py` → `session_summaries.jsonl` |
| **Curated Memory** | Long-term | Validated syntheses, concept maps, "what I believe and why" (always with citations) | PhD-OS artifacts: `glossary_graph.json`, `citation_graph.json`, `claim_inventory.json`, etc. |
| **Archival Corpus** | Library | Raw PDFs, notes, datasets, emails on Edith Drive | `/path/to/drive/EdithData/library` → 2,300+ files |

### Upgrade Path: Promotion Rules

A finding enters **Curated Memory** only after passing:
1. **Citation entailment** — every claim traces to a source chunk
2. **Hallucination gate** — no fabricated authors/dates/statistics
3. **User confirmation** (for high-stakes claims) or **dual-model agreement**

This is the difference between "a brain that remembers" and "a brain that remembers wrong things."

---

## 2. Perception: Hybrid Retrieval (Already Built)

Edith's retrieval pipeline in `chroma_backend.py` is already strong:

```
Query → Rewrite (2-3 variants) → Hybrid Retrieval → Rerank → MMR Diversity → Evidence Packet
```

| Component | Implementation | Status |
|-----------|---------------|--------|
| Embedding search | `all-MiniLM-L6-v2` via Chroma | ✅ 34,845 chunks indexed |
| BM25 keyword search | Custom `_bm25_scores()` | ✅ |
| Hybrid fusion | Configurable `bm25_weight` (default 0.35) | ✅ |
| Cross-encoder reranking | `ms-marco-MiniLM-L-6-v2` | ✅ |
| MMR diversity | `_mmr_select()` with `diversity_lambda` | ✅ |
| Query intent classification | `classify_query_intent()` | ✅ |
| Negative memory | SHA256 exclusion list | ✅ |
| Neighbor stitching | Adjacent chunk retrieval | ✅ |
| Family capping | Max chunks per document | ✅ |

### What to Add Next

- **Full-document retrieval for deep reads**: `retrieve_full_documents()` exists but isn't wired into the main ask flow yet. Use for dissertation-length questions.
- **Graph-augmented retrieval**: Use `glossary_graph.json` and `citation_graph.json` to find conceptually adjacent documents that pure vector search misses.

---

## 3. Reasoning: ReAct-Style Loop

The current pipeline already does plan-then-answer with audit:

```
Question → Query Rewrite → Retrieve → Plan Outline → Draft Answer → Hallucination Audit → Corrections → Final
```

**What makes this better than single-pass RAG**: the `audit_answer()` step in `backend_logic.py` checks every cited claim against source text. Claims that fail verification get removed or flagged.

### Upgrade: Iterative Evidence Pull

When the audit finds unsupported claims, instead of just removing them:
1. Reformulate a targeted retrieval query for the unsupported claim
2. Pull new evidence
3. Re-attempt the claim with fresh sources
4. If still unsupported → explicitly state uncertainty

This is the ReAct pattern: **reason → act (retrieve) → revise**.

---

## 4. Multi-Model Society: Fixed Roles, Not Free Chat

Don't let models "chat." Make them perform jobs with strict outputs.

### Agent Roles (Mapping to Existing Code)

| Agent | Model | Job | Output Contract |
|-------|-------|-----|----------------|
| **Router** | Gemini Flash (cheap) | Decide depth: quick answer vs. full debate. Classify paradigms/methods relevant to the query. | `{depth: "quick"|"standard"|"debate", paradigms: [...]}` |
| **Librarian** | Retrieval pipeline | Build the Evidence Packet (top chunks + extractive summaries) | `sources[]` with `{doc_id, title, page, chunk_id, snippet}` |
| **Author** | GPT-4o-mini fine-tuned (`winnie-v1`) | Write the best answer *only from evidence*. Produce a Claim Table. | `{answer: str, claims: [{text, source_ids}]}` |
| **Committee Reviewer** | Gemini 2.0 Flash | Attack like a dissertation committee: unsupported claims, missing lit, causal ID threats, measurement validity, paradigm bias | `{unsupported: [...], missing_lit: [...], threats: [...]}` |
| **Judge / Synthesizer** | Best available model | Merge, keeping only supported claims. Resolve disputes. State uncertainty. | Final answer with citations + dispute summary |
| **Verifier** | Rule-based + model | Citation entailment gate + hallucination gate (from `audit_answer()`) | `{verified_claims: [...], removed_claims: [...], confidence: float}` |

### Current Implementation

`dual_brain.py` already implements the Author + Reviewer + Judge pattern:
- `query_openai()` → Author (GPT fine-tuned)
- `query_gemini()` → Reviewer (Gemini base/tuned)
- `judge_answers()` → Judge (Jaccard similarity + number overlap + citation overlap)

**Key upgrade**: the Judge shouldn't just compare *similarity*—it should compare *evidentiary support*. Two answers can be different in wording but equally well-supported, or similar in wording but one is hallucinated.

---

## 5. Deliberation: What the User Sees vs. What Runs Internally

> *"Does exposing deliberation help humans?"* — Anca Dragan

Research says: **not automatically.** Raw reasoning chains can increase cognitive load and decrease calibration. Plausible-sounding step-by-step rationales may not reflect actual model reasoning (CoT faithfulness problem).

### The Rule

| Internal (for training/curation) | User-Facing (for decisions) |
|---|---|
| Full debate transcripts | **Final answer** with inline citations |
| Raw chain-of-thought | **Top disputes** (3–7 bullets) |
| All rejected drafts | **Unsupported claims removed** (with explanation) |
| Token-level confidence scores | **"What would change the conclusion?"** (next-best-action list) |

### Probe Mode (High-Leverage Interaction)

When the user needs to *dig in*, Edith surfaces structured deliberation artifacts:

1. **Claim–Evidence Table**: Each key claim → attached citations/quotes from corpus. Unsupported claims marked explicitly.
2. **Disagreement Map**: What GPT and Gemini disagree on, and *why* (causal mechanism? measurement validity? scope conditions?).
3. **Stress Tests**: "What evidence would falsify this?", "What alternative mechanisms fit?", "Strongest counterargument?"
4. **Decision Controls**: Adjust weights—prioritize interpretivist vs. positivist standards, internal vs. external validity.

This is Human-AI *deliberation* (Ma et al., arXiv 2403.16812): the user isn't passively accepting—they're using model disagreement as a trigger for reflection.

---

## 6. Verification Immune System

Before Edith stores *anything* to Curated Memory, two gates must pass:

### Gate A: Citation Entailment
For each claim in the answer:
- Does the cited chunk actually entail this claim?
- Method: send `(claim, chunk_text)` to a model and ask "does the source support this claim? yes/no/partial"
- If no → remove claim or mark "uncertain"

*Already partially implemented*: `audit_answer()` in `backend_logic.py`

### Gate B: Hallucination Detection
Flag any **author name / dataset name / statistic / date / journal title** that does not appear in the Evidence Packet.

*This prevents the "plausible PhD voice" failure mode*—Edith sounding authoritative while citing nonexistent papers.

### Gate C: Self-Consistency (for high-stakes answers)
Sample 3–5 independent reasoning paths for the same question. If they converge → high confidence. If they diverge → surface the divergence to the user.

Use on: comps answers, causal inference critiques, theory synthesis.

---

## 7. Learning Loop: Sleep + Consolidation

This is where Edith actually **improves over time**.

### What Gets Stored (Promotion to Curated Memory)

Only "promoted" artifacts enter long-term memory:

```json
{
  "type": "validated_synthesis",
  "question": "...",
  "answer": "...",
  "claim_table": [...],
  "reviewer_notes": "what changed and why",
  "tags": ["welfare_state", "causal_inference", "Mettler"],
  "paradigm": "historical_institutionalism",
  "quality_score": 0.87,
  "model_versions": {"author": "winnie-v1", "reviewer": "gemini-2.0-flash"},
  "timestamp": "2026-02-16T18:00:00Z"
}
```

### Periodic Consolidation ("Sleep")

- Merge duplicate/overlapping syntheses
- Re-score old memories with updated rubrics
- Generate literature maps and concept graphs from new data
- Create new eval questions from weak areas
- Update `glossary_graph.json`, `citation_graph.json` with new connections

**This is what makes Edith feel "alive"**: she wakes up *changed*.

### Training Data Generation

Dual-brain debate traces become supervised training data:
- **Agreements** → high-confidence gold pairs (already in `sharpen_cycle()`)
- **Disagreements resolved by Judge** → preference pairs for DPO
- **Audit corrections** → "before/after" pairs for hallucination reduction

---

## 8. Evaluation: The Nervous System

Without measurement, you can't distinguish growth from style drift.

### Current Eval Infrastructure

| Resource | Location | Purpose |
|----------|----------|---------|
| Comps questions | `eval/combined_manual_cases.jsonl` | Core competency (168 cases) |
| Hallucination traps | `eval/hallucination_traps.jsonl` | Fabrication detection |
| Bibliography cases | `eval/bibliography_cases.jsonl` | Citation accuracy |
| Dual brain evals | `eval/dual_brain/` | Agreement/disagreement tracking |
| US Gov gold set | `eval/us_gov_goldset.json` | Factual grounding |

### Metrics to Track Over Time

| Metric | What It Measures | Target |
|--------|-----------------|--------|
| Citation correctness | % of cited sources that actually support the claim | > 90% |
| Hallucination rate | % of answers containing fabricated entities | < 5% |
| Retrieval recall | % of relevant documents surfaced | > 80% |
| Dual-brain agreement | % of questions where both models converge | Trending up |
| Eval suite score | Correctness on comps + hallucination traps | Monotonically improving |

---

## 9. Optional: Weight-Level Growth

### DPO (Preference Learning)
Turn debate into preference pairs:
- `(prompt, best_final_answer)` vs. `(prompt, rejected_draft)`
- Optimize with Direct Preference Optimization

### LoRA / QLoRA (Efficient Fine-Tuning)
Keep a base open model as Edith's persistent "cortex":
- GPT + Gemini = teachers/committee
- Local LoRA-tuned model = Edith's mind
- Distill improvements from debate weekly/monthly

### Best Hybrid Setup
```
Cloud models (GPT, Gemini) = Committee / Teachers
Local LoRA-tuned model     = Persistent cortex (grows over time)
Chroma + curated JSON      = Long-term memory (always grounded)
```

---

## 10. The Full Pipeline (One Diagram)

```
User Question
     │
     ▼
┌─────────┐
│  Router  │ ── Decide depth: quick / standard / debate
└────┬────┘
     ▼
┌──────────┐
│ Librarian │ ── Build Evidence Packet (Chroma + BM25 + rerank + curated memory)
└────┬─────┘
     ▼
┌─────────┐         ┌────────────────┐
│  Author  │ ──────▶ │   Claim Table   │
│  (GPT)   │         └────────────────┘
└────┬────┘
     ▼
┌───────────────────┐
│ Committee Reviewer │ ── Unsupported? Missing lit? Causal threats?
│    (Gemini)        │
└────────┬──────────┘
         ▼
┌────────────────┐
│ Judge/Synthesize│ ── Keep supported claims, resolve disputes, state uncertainty
└────────┬───────┘
         ▼
┌──────────┐
│ Verifier  │ ── Citation entailment + hallucination gate
└────┬─────┘
     ▼
┌──────────────┐
│ Score + Store │ ── If quality > threshold → promote to curated memory + training data
└──────────────┘
```

---

## What to Build Next (Priority Order)

| Priority | Feature | Effort | Impact |
|----------|---------|--------|--------|
| **1** | Wire citation entailment into every answer (not just audit mode) | Medium | Eliminates "plausible PhD voice" hallucinations |
| **2** | Promotion rules for curated memory | Medium | Edith starts *learning* from validated answers |
| **3** | Router agent (skip debate for simple queries) | Low | Saves cost + latency on -80% of questions |
| **4** | Graph-augmented retrieval from PhD-OS artifacts | Medium | Finds conceptual connections vector search misses |
| **5** | Probe Mode UI (claim table, disagreement map, stress tests) | High | Transforms Edith from assistant to research partner |
| **6** | Periodic consolidation ("sleep") job | Medium | Edith improves between sessions |
| **7** | DPO training from debate traces | High | Persistent model improvement |

---

## How This Differs from V1

| V1 (Current) | V2 (Brain OS) |
|---|---|
| Single-model answers with retrieval | Multi-model debate with role separation |
| Session memory is topic strings | Curated memory with promotion gates |
| Audit is optional post-hoc | Verification is mandatory pre-storage |
| Training data is manually curated | Training data auto-generated from debate consensus |
| Flat retrieval | Graph-augmented retrieval using PhD-OS knowledge artifacts |
| User sees "answer + sources" | User sees "answer + claims + disputes + what would change this" |

---

*This document supersedes the raw blueprint notes. Implementation should proceed in priority order, with each feature validated against the eval suite before shipping.*
