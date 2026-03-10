# Edith / Winnie — Subprocessor & Data Processor List

> **Last Updated:** 2026-02-19
> **Purpose:** Documents all third-party services that process, store, or transmit user data as part of the Edith/Winnie platform.

---

## Data Processors

| Processor | Purpose | Data Shared | Retention | Security | Link |
|---|---|---|---|---|---|
| **Google GenAI (Gemini)** | LLM inference, embeddings | User queries, document content (via prompts) | Not retained per API TOS | TLS 1.3, SOC2 | [policies](https://ai.google.dev/terms) |
| **OpenAI** | Fine-tuned model inference | User queries (via prompts) | Not retained for training (API) | TLS 1.3, SOC2 Type II | [security](https://openai.com/security) |
| **ChromaDB** | Local vector storage | Embedded document chunks | Local disk only | Local process, no network | [docs](https://docs.trychroma.com) |
| **Sentence Transformers** | Local embedding fallback | Document text | Local process only | Open-source, runs locally | [repo](https://huggingface.co/sentence-transformers) |
| **Notion** | (Optional) Note sync | Exported notes | Per Notion TOS | TLS, SOC2 | [security](https://www.notion.so/security) |

## Data Flow Diagram

```
User Query → Edith Server (local)
    ├── ChromaDB (local) → retrieve relevant chunks
    ├── Google Gemini API → generate embeddings / answers
    ├── OpenAI API → fine-tuned model inference
    └── Response → User
```

## Key Controls

1. **No cloud storage of user data** — all ChromaDB data is stored locally on the Edith Drive
2. **API data not used for training** — both Google and OpenAI API TOS confirm API data is not used for model training
3. **Queries are ephemeral** — API calls do not persist user queries beyond the request lifecycle
4. **Local-first architecture** — Edith runs entirely on the user's machine; no Edith-operated cloud servers

## Review Process

- Subprocessors are reviewed when adding new API integrations
- Security posture of each processor is validated annually
- This document is updated whenever a new data processor is added
