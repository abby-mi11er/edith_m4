# Privacy Policy — E.D.I.T.H.

**Last updated**: February 25, 2026

## Summary

E.D.I.T.H. is a local-first research assistant. Your data stays on your machine. We do not collect, store, or sell any personal information.

## Data Storage

- **All research data** (papers, notes, indexes) is stored locally on your computer
- **API keys** are stored in your local `.env` file and macOS Keychain — never transmitted to us
- **Chat history** is stored locally in your browser's storage
- **ChromaDB index** is stored locally in the `chroma_store/` directory

## External Services

E.D.I.T.H. communicates with the following external APIs **only when you initiate a search or action**:

| Service | Data Sent | Purpose |
|---------|-----------|---------|
| OpenAI / Gemini | Your query text | AI responses |
| Anthropic | Your query text | Second-opinion analysis |
| New York Times | Search terms | Policy journalism search |
| OpenAlex | Search terms | Academic paper discovery |
| Semantic Scholar | Search terms | Citation data |
| CrossRef | DOIs | Metadata resolution |
| MathPix | Equation images | LaTeX OCR |
| Notion | Document content | Workspace export |
| Mendeley | OAuth token | Library sync |
| Google Earth Engine | Region coordinates | Satellite imagery |

## What We Do NOT Do

- We do **not** collect telemetry or usage analytics
- We do **not** track your searches or research queries
- We do **not** share data with third parties
- We do **not** store any data on our servers (there are no servers)
- We do **not** use your data for AI training

## Your Rights

Since all data is local, you have full control:
- **Delete**: Remove the `chroma_store/` directory to erase your index
- **Export**: Use the Export button to download your configurations
- **Revoke**: Remove API keys from `.env` at any time

## Contact

For questions about this privacy policy, contact:
- **Email**: your.contact@email.com
- **GitHub**: https://github.com/edith-research/edith_safe_chat

## App Store Compliance

This privacy policy is effective as of February 25, 2026 and applies to the E.D.I.T.H. desktop application distributed via macOS.
