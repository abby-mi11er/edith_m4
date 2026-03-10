# Edith / Winnie — Data Classification Policy

> **Version:** 1.0 | **Last Updated:** 2026-02-19

---

## Classification Levels

| Level | Label | Description | Handling |
|---|---|---|---|
| **C1** | Public | Published papers, public datasets | No restrictions |
| **C2** | Internal | Draft research, course materials | Auth required, audit logged |
| **C3** | Confidential | Student data, PII, unpublished research | Auth + RBAC + encrypted at rest |
| **C4** | Restricted | API keys, passwords, credentials | Keychain only, never in logs |

## Data Type Classification

| Data Type | Level | Storage | Access |
|---|---|---|---|
| Published academic papers | C1 | ChromaDB | All roles |
| Draft documents | C2 | ChromaDB | Editor+ |
| Student records (FERPA) | C3 | N/A (should not be indexed) | Admin only |
| User queries | C2 | Audit log (redacted) | Admin only |
| Training feedback | C2 | Local JSONL | Editor+ |
| API keys | C4 | macOS Keychain | System only |
| App password | C4 | Keychain / .env | System only |
| LLM responses | C2 | Not persisted (session only) | Authenticated users |

## Handling Rules

### C1 — Public
- May be stored unencrypted
- May be transmitted over any channel
- No access restrictions

### C2 — Internal
- Must be behind authentication
- Access logged in audit trail
- PII redacted from logs

### C3 — Confidential
- Must be encrypted at rest (FileVault)
- Access requires RBAC role `editor` or higher
- Must not leave the local system
- Logged with full audit trail

### C4 — Restricted
- Must be stored in OS keychain or equivalent
- Never written to logs, even redacted
- Never included in LLM prompts
- Rotated on schedule or on suspected compromise

## Review

- Classification reviewed when new data types are added
- Annual review of all classifications
- Any reclassification requires security team approval
