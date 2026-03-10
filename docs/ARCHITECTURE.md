# E.D.I.T.H. — Architecture Index

Updated: 2026-03-04 (post-cleanup)

## Canonical Architecture Docs

- Full architecture (current, launch-facing): `docs/FULL_ARCHITECTURE.md`
- Machine-readable snapshot (generated): `docs/architecture_snapshot.json`
- Module wiring map (legacy deep map): `docs/MODULE_WIRING_MAP.md`
- Data ingestion details: `docs/DATA_INGESTION_PIPELINE.md`
- Privacy/data flow details: `docs/PRIVACY_AND_DATA_FLOW.md`

## Current Runtime Baseline

- Data root: `/path/to/drive/Library`
- Chroma dir: `/path/to/drive/ChromaDB`
- Active collection: `edith_docs_pdf`
- Library strategy: Chroma + filesystem merge, class/topic path derivation
- Datasets strategy: manifest -> metadata scan -> filesystem fallback

## Recent Architecture-Level Fixes

- Retrieval doc-type aliasing fixed (`paper` now matches paper subtypes).
- Source merge logic hardened for nested source arrays.
- Datasets endpoint no longer depends solely on manifest.
- Chat panel wheel interception removed to restore smooth native trackpad scrolling.

## Post-Cleanup Status (2026-03-04)

- **Backups:** Trimmed from 61 → 5 (189 GB → 16 GB, ~173 GB freed)
- **`__pycache__`:** Purged 13 dirs, 555 `.pyc` files
- **`.DS_Store`:** Removed 15 files
- **App Support:** `~/Library/Application Support/Edith` (8.8 GB) — removed (stale)
- **Electron caches:** `~/Library/Caches/electron` + `electron-builder` (909 MB) — cleared

### Current Data Sizes

| Store | Size |
|-------|------|
| ChromaDB | 4.7 GB |
| Library (PDFs) | 39 GB |
| Backups (5 latest) | 16 GB |
| Stata_Work | 3.6 GB |
| VAULT | 134 MB |
| Brain (training) | 9.5 MB |
| Connectome (graph) | 2.8 MB |

For full component and route wiring, use `docs/FULL_ARCHITECTURE.md`.
