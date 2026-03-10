# How New Information Flows Through E.D.I.T.H.

## The Full Pipeline — One Document, Every Tool

When you add a new PDF, paper, or dataset, here's exactly what happens at each stage and which tools see it:

```mermaid
graph TD
    A["📄 New Document"] --> B["chroma_index.py"]
    B --> C["ChromaDB<br/>88K+ chunks"]
    B --> D["citation_graph.json<br/>scholars, theories"]
    B --> E["build_phd_os_indexes.py<br/>knowledge artifacts"]
    B --> F["ScholarlyRepos<br/>datasets, methods, countries"]
    B --> G["CitadelGraph<br/>entities, relationships"]
    
    C --> H["_library_cache<br/>3,297 docs"]
    C --> I["RAG Search<br/>retrieve_local_sources()"]
    C --> J["Atlas/Graph<br/>GraphPanel"]
    
    I --> K["Chat + Winnie<br/>answers with citations"]
    K --> L["Training Data<br/>DPO pairs from feedback"]
    K --> M["Spaced Rep<br/>cards from Q&A"]
    K --> N["Active Learning<br/>uncertainty queue"]
    
    D --> O["KG Panel<br/>scholars, debates"]
    
    H --> J
    F --> J
    
    P["OpenAlex API"] -.-> I
    P -.-> O
    
    style A fill:#f0883e,color:#000
    style C fill:#388bfd,color:#fff
    style F fill:#ec4899,color:#fff
    style G fill:#06b6d4,color:#fff
    style K fill:#3fb950,color:#000
```

## Stage-by-Stage Breakdown

### Stage 1: Ingestion (you add a document)

| Method | Trigger | What happens |
|--------|---------|-------------|
| **Drop file** into Vault folder | `chroma_index.py` on next run | Auto-detected, chunked, embedded |
| **Upload** via Library panel | `POST /api/library/upload` | Saved to Vault, triggers indexing |
| **Notion sync** | `POST /api/connectors/notion/sync` | Pages pulled, saved as markdown |
| **URL import** | Chat: "index this paper" | Downloaded, saved to Vault |

### Stage 2: Indexing (`chroma_index.py`)

The indexer extracts text, chunks it, and stores with rich metadata:

| Metadata Field | Source | Example |
|---|---|---|
| `sha256` | File hash | `a1b2c3...` |
| `academic_topic` | Path inference | "American Politics" |
| `doc_type` | Extension + content | "journal_article" |
| `project` | Folder name | "Urban-Poverty-Project" |
| `author_guess` | PDF metadata + heuristics | "Mettler, Suzanne" |
| `year_guess` | Title/metadata parsing | "2020" |
| `title_guess` | PDF metadata + filename | "The Submerged State" |
| `doc_family` | Title+author normalization | Groups versions together |
| `section` | Heading detection | "Literature Review" |
| `tag` | Folder inference | "welfare", "methods" |

### Stage 3: Downstream Propagation

After ChromaDB indexing, the **post-index hook** triggers:

| Store | What it receives | Auto? |
|-------|-----------------|-------|
| **ChromaDB** | Chunks + embeddings + metadata | ✅ Always |
| **Library Cache** | Deduplicated doc list (builds on boot) | ✅ Auto on server start |
| **ScholarlyRepos** | Datasets (ANES, V-Dem...), Methods (RDD, DiD...), Countries | ✅ Post-index hook |
| **CitadelGraph** | Entities (THEORY, METHOD, AUTHOR, CONCEPT, DATASET) + relationships | ✅ Post-index hook |
| **citation_graph.json** | Scholar profiles, theories, debates | ✅ Via `build_phd_os_indexes.py` |
| **Atlas/Graph** | Topic-document co-occurrence + scholarly overlay | ✅ Reads from all above |
| **RAG Search** | Vector similarity search over chunks | ✅ Via ChromaDB |
| **OpenAlex** | Enriched metadata (citations, journal, DOI) | ✅ Live API on search |

### Stage 4: Usage — Every Tool Gets It

| Tool | How it sees the new doc | Trigger |
|------|------------------------|---------|
| **Chat (Winnie)** | RAG retrieval finds relevant chunks, includes as context | User asks question |
| **Library** | Shows in doc list with metadata, filterable | Auto on cache refresh |
| **Atlas/Graph** | Appears as node connected to topic, with dataset/method/country overlays | Auto on graph load |
| **Knowledge Graph** | Scholars, theories, debates extracted | On indexing |
| **Search** | Full-text + vector search over all chunks | User searches |
| **Spaced Rep** | Cards generated from Q&A interactions with the doc | User asks question → Winnie generates card |
| **Training** | DPO pairs captured from feedback on answers about the doc | User rates answer |
| **Active Learning** | Low-confidence queries about the doc queued for review | Uncertainty threshold |
| **Connectors** | OpenAlex, CrossRef enrich with external metadata | On search/select |

## Perplexity-Inspired Design Notes

Perplexity's key patterns worth emulating:

1. **Inline numbered citations** `[1][2][3]` — E.D.I.T.H. already does this in RAG answers via `source_indices`
2. **Sources panel** — Library panel shows all sources for a query
3. **Threads + Collections** — Could map to E.D.I.T.H.'s session memory + projects
4. **Semantic Scholar integration** — E.D.I.T.H. uses OpenAlex + CrossRef for enrichment
5. **Deep Research mode** — Maps to E.D.I.T.H.'s DeepDive + PeerReview multi-agent pipeline

## Summary: Zero-Gap Flow

```
New Doc → Vault → chroma_index.py
  ├→ ChromaDB (search + RAG + library)
  ├→ ScholarlyRepos (datasets, methods, countries)
  ├→ CitadelGraph (entities, relationships)
  ├→ citation_graph.json (scholars, debates)
  └→ Library Cache → Atlas/Graph
       └→ Chat → Training → Spaced Rep
```

**Every tool now gets the document automatically. No manual steps needed after dropping a file in the Vault.**
