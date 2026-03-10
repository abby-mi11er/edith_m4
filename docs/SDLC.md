# Edith / Winnie — Secure Development Lifecycle (SDLC)

> **Version:** 1.0 | **Last Updated:** 2026-02-19

---

## 1. Branching Strategy

| Branch | Purpose | Protection |
|---|---|---|
| `main` | Production-ready code | Requires PR + review |
| `develop` | Integration branch | CI must pass |
| `feature/*` | New features | No restrictions |
| `hotfix/*` | Critical fixes | Fast-track review |

## 2. Code Review Policy

- **All changes** to `main` require at least 1 approving review
- Security-sensitive files (`server/security.py`, `server/rbac.py`, `electron/main.js`) require **2 reviewers**
- Review checklist:
  - [ ] No hardcoded secrets or credentials
  - [ ] Input validation on new endpoints
  - [ ] Error handling doesn't leak stack traces
  - [ ] CORS and auth not weakened
  - [ ] Dependencies are pinned or version-bounded

## 3. CI/CD Pipeline

Every push triggers (`.github/workflows/security.yml`):
1. **Dependency audit** — `pip-audit` + `npm audit`
2. **SAST scan** — `bandit` for Python
3. **Posture check** — `scripts/security_checks.py`
4. **Reports** — uploaded as artifacts (90-day retention)

## 4. Dependency Management

- Python deps pinned with `>=` lower bounds in `requirements.txt`
- Electron deps locked via `package-lock.json`
- Monthly dependency review cycle
- CVE monitoring via GitHub Dependabot (recommended to enable)

## 5. Secret Management

| Secret | Storage | Rotation |
|---|---|---|
| API keys | macOS Keychain via `edith_secure_launcher.sh` | Quarterly |
| App password | `.env` (gitignored) | On suspicion of compromise |
| Bearer tokens | Derived at runtime (SHA-256 of password) | Rotates with password |

## 6. Release Process

1. Feature complete on `develop`
2. Create release PR → `main`
3. CI passes all checks
4. Manual smoke test (5 queries, verify sources)
5. Tag release (`vX.Y.Z`)
6. Code-sign Electron build
7. Deploy

## 7. Vulnerability Disclosure

- Report vulnerabilities to: **security@edith-app.dev** (or open a private security advisory on GitHub)
- Response within 48 hours
- Fix within 7 days for Critical/High severity
