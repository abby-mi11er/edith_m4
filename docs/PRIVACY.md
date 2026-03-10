# E.D.I.T.H. Privacy & Data Protection Policy

## Data Sovereignty

E.D.I.T.H. is designed with **data sovereignty** as a core principle. Your research data never touches a cloud server you don't control.

### Where Your Data Lives

| Data Type | Location | Encrypted | Cloud Sync |
|-----------|----------|:---------:|:----------:|
| Research papers, notes, datasets | Edith Bolt (USB-C SSD) | ✅ APFS optional | ❌ Never |
| ChromaDB vectors (110K+ chunks) | Edith Bolt `/ChromaDB/` | ✅ APFS optional | ❌ Never |
| Training data (JSONL) | Edith Bolt `/Brain/` | ✅ APFS optional | ❌ Never |
| API keys | macOS Keychain (Secure Enclave) | ✅ Hardware | ❌ Never |
| Session state | Edith Bolt `/Connectome/` | ✅ APFS optional | ❌ Never |
| App code | Mac SSD (git-managed) | ❌ Not needed | ✅ GitHub |

### What Goes to External APIs

| API | What's Sent | Why | Retention |
|-----|------------|-----|-----------|
| OpenAI | Chat prompts + context | AI responses | Per OpenAI policy |
| Google Gemini | Chat prompts + context | AI responses | Per Google policy |
| Anthropic Claude | Selective queries | Second-opinion | Per Anthropic policy |
| Perplexity Sonar | Fact-check claims | Verification | Per Perplexity policy |
| OpenAlex | Search queries | Paper discovery | Public API, no PII |

> [!IMPORTANT]
> No raw research data, datasets, or personal files are sent to any external API. Only the text of your queries and relevant context chunks are transmitted.

### Security Layers

1. **Physical** — Data only on Bolt; pull it and data leaves with you
2. **Ghost Protocol** — Drive pulled → RAM purge → screen lock → API kill
3. **Biometric Vault** — API keys in macOS Keychain (Secure Enclave), decrypted only with Touch ID + Bolt UUID
4. **Encryption** — `.vault/` AES-256; Bolt supports APFS FileVault
5. **Session** — JWT tokens revoked on window close

### GDPR / Data Rights

- **Right to access**: All your data is on the Bolt — you have physical access
- **Right to erasure**: Wipe the Bolt; there's no cloud copy to chase
- **Right to portability**: Plug Bolt into any Mac, clone git, run the app
- **Data minimization**: Only query text sent to APIs, never raw files

### Audit Trail

The Trust Center panel (`/api/trust/audit-log`) records all data access events. Ghost Protocol events are logged to `/path/to/drive/Vault/encrypted_logs/`.
