# Edith / Winnie — Data Processing Agreement (DPA)

> **Version:** 1.0 | **Last Updated:** 2026-02-19
> **Applies to:** All data processed by the Edith/Winnie platform

---

## 1. Definitions

- **Controller:** The user operating the Edith application
- **Processor:** Edith application and its subprocessors (see `SUBPROCESSORS.md`)
- **Personal Data:** Any information relating to an identifiable natural person
- **Processing:** Any operation performed on personal data

## 2. Scope of Processing

| Data Category | Purpose | Legal Basis |
|---|---|---|
| User queries | LLM inference, answer generation | Legitimate interest |
| Document content | Indexing, retrieval, citation | Legitimate interest |
| Feedback data | Model training improvement | Consent (explicit thumbs up) |
| Audit logs | Security monitoring, compliance | Legal obligation |

## 3. Data Protection Measures

### Technical
- [x] Encryption in transit (TLS for API calls to Google/OpenAI)
- [x] Encryption at rest (macOS FileVault for local storage)
- [x] Access control (bearer token auth + RBAC)
- [x] Audit logging with PII redaction
- [x] Rate limiting
- [x] Prompt injection detection
- [x] Output filtering (PII, API key redaction)

### Organizational
- [x] Subprocessor documentation (`SUBPROCESSORS.md`)
- [x] Incident response plan (`INCIDENT_RESPONSE.md`)
- [x] SDLC documentation (`SDLC.md`)
- [x] Data classification policy (`DATA_CLASSIFICATION.md`)

## 4. Data Subject Rights (GDPR Art. 15-22)

| Right | Implementation |
|---|---|
| **Access** | User has full access to all local data (ChromaDB, training files) |
| **Rectification** | User can re-index corrected documents |
| **Erasure** | Delete ChromaDB collection + training data files |
| **Portability** | Export via `/api/export` endpoint |
| **Objection** | User controls all processing locally |

## 5. Data Retention

| Data Type | Retention | Deletion Method |
|---|---|---|
| ChromaDB index | Until re-indexed | Delete chroma directory |
| Training JSONL | Indefinite (user-owned) | Delete file |
| Audit logs | 90 days | Automatic rotation |
| API call data | Not retained (per API TOS) | N/A |

## 6. Cross-Border Transfers

- Google API: Data may transit US servers (Google is Privacy Shield certified)
- OpenAI API: Data transits US servers (OpenAI DPA available)
- All local data remains on user's machine (no Edith cloud)

## 7. Breach Notification

Per GDPR Article 33, any personal data breach will be:
- Reported to supervisory authority within 72 hours
- Reported to affected data subjects without undue delay if high risk
- Documented in post-incident report

See `INCIDENT_RESPONSE.md` for detailed procedures.

## 8. Subprocessors

See `SUBPROCESSORS.md` for the complete list of data processors, their purposes, and security certifications.
