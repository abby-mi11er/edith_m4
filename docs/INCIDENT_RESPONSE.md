# Edith / Winnie — Incident Response Plan

> **Version:** 1.0 | **Last Updated:** 2026-02-19
> **Owner:** Project Maintainer

---

## 1. Incident Classification

| Severity | Description | Response Time | Examples |
|---|---|---|---|
| **P0 — Critical** | Active data breach, key compromise | < 1 hour | API key exposed publicly, unauthorized data access |
| **P1 — High** | Vulnerability exploited, service down | < 4 hours | Prompt injection bypassed, server compromise |
| **P2 — Medium** | Vulnerability discovered, degraded service | < 24 hours | New CVE in dependency, rate limit bypass |
| **P3 — Low** | Minor issue, no user impact | < 72 hours | Failed login attempts, suspicious patterns |

## 2. Response Procedures

### Immediate (First 30 Minutes)
1. **Contain** — Isolate affected system (kill server, revoke API keys)
2. **Assess** — Review `logs/edith_audit.log` for scope of breach
3. **Communicate** — Notify stakeholders

### Investigation (1-24 Hours)
4. **Root cause** — Identify attack vector from audit logs
5. **Evidence** — Preserve logs, screenshots, system state
6. **Remediate** — Patch vulnerability, rotate credentials

### Recovery (24-72 Hours)
7. **Restore** — Restart services with fixes applied
8. **Verify** — Confirm patch effectiveness
9. **Document** — Write post-incident report

## 3. Key Credential Rotation

| Credential | Location | Rotation Steps |
|---|---|---|
| `GOOGLE_API_KEY` | macOS Keychain / `.env` | Regenerate in Google Cloud Console → update Keychain → restart |
| `OPENAI_API_KEY` | macOS Keychain / `.env` | Regenerate in OpenAI dashboard → update Keychain → restart |
| `EDITH_ACCESS_PASSWORD` | `.env` / Electron setup | Change in Electron Settings → auto-derives new bearer token |
| `NOTION_KEY` | `.env` | Regenerate in Notion → update `.env` → restart |

## 4. Breach Notification

- **User notification:** Within 72 hours of confirmed breach (GDPR requirement)
- **Regulatory:** As required by applicable law (FERPA if student data)
- **Vendor:** Notify Google/OpenAI if their API keys were compromised

## 5. Post-Incident Review

Every incident produces a post-mortem documenting:
- Timeline of events
- Root cause analysis
- Remediation actions taken
- Preventive measures implemented
- Lessons learned

## 6. Contact Information

| Role | Contact |
|---|---|
| Incident Lead | Project Maintainer |
| Security Review | [TBD — assign security reviewer] |
