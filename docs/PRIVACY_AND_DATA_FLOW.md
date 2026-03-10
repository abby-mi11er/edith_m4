# E.D.I.T.H. Privacy & Data Flow Guide

**What stays local, what leaves, and exactly who sees what.**

---

## What Stays 100% Local (Never Leaves Your Machine or Bolt)

**Your documents.** Every PDF, paper, and file you index stays on the Bolt drive in `Library/PDFs/`. When E.D.I.T.H. indexes a document, it splits the text into chunks, generates vector embeddings, and stores those embeddings in ChromaDB on the Bolt at `ChromaDB/`. The raw text chunks are also stored locally in ChromaDB. None of this is sent anywhere — the embedding generation happens locally on your Mac using Apple's MLX framework or a local embedding model.

**Your notes.** Everything you write in the Notes panel saves directly to `Bolt/Library/notes/`. Never transmitted.

**Your Stata datasets.** Census data, welfare enrollment data, anything in `Stata_Work/` — this never leaves the Bolt. Stata runs locally on your Mac.

**Your knowledge graph.** The connections between papers, entities, and concepts in `Connectome/` are computed locally and stored locally.

**Your session state.** What you were working on, your search history, your preferences — all stored on the Bolt in `Connectome/Snapshots/`.

**Your training data.** Every JSONL file in `Brain/` — your dissertation essays, sharpened examples, feedback corrections — stays on the Bolt. There is one exception explained in the OpenAI section below.

**Your API keys.** Stored either in `.env` on the Mac or in the macOS Keychain via the Biometric Vault. Never transmitted to any service except as authentication headers in API requests.

---

## What Gets Sent to OpenAI

**When you chat with Winnie (the fine-tuned model):**
- Your **question** (the text you type) gets sent to OpenAI's API
- The **system prompt** (Winnie's persona instructions) gets sent
- The **retrieved context** — this is the important one. When Winnie answers with grounding, E.D.I.T.H. pulls relevant chunks from ChromaDB and includes them in the API request as context. So if you ask "What does Smith say about welfare stigma?", the actual text chunks from Smith's paper that ChromaDB found relevant get sent to OpenAI as part of that request

**What OpenAI sees:** Your question + Winnie's system prompt + the specific text chunks (not the full PDF, just the relevant paragraphs) pulled from your library for that specific query.

**When you fine-tune Winnie:**
- The JSONL training file gets uploaded to OpenAI's fine-tuning endpoint. This contains example conversations — question/answer pairs — that teach Winnie your domain. This data is used to train your custom model.
- OpenAI's policy (as of their current terms) states that data sent via the API is **not** used to train their base models. Fine-tuning data is used only for your custom model.
- However, OpenAI may retain API inputs for up to 30 days for abuse monitoring.

**What OpenAI does NOT see:** Your raw PDFs, your Stata datasets, your notes, your knowledge graph, your session state, or anything stored on the Bolt that wasn't specifically pulled as context for a query.

---

## What Gets Sent to Google (Gemini)

**When Winnie uses the Gemini brain:**
- Same pattern as OpenAI. Your **question**, the **system prompt**, and the **retrieved context chunks** from ChromaDB get sent to Google's Gemini API.
- The dual-brain architecture means both OpenAI and Gemini might see the same query and the same context chunks for any given question.

**Google's policy:** As of their current API terms, data sent via the Gemini API is **not** used to train Google's models when you use the paid API tier. If you use the free tier, Google may use your data for model improvement.

**What Google does NOT see:** Same as OpenAI — no raw PDFs, no Stata data, no notes, no knowledge graph.

---

## What Gets Sent to Anthropic (Claude)

**When the committee or consensus mode calls Claude:**
- Your **question** and **retrieved context chunks** get sent, same pattern.
- Anthropic's API policy states data is **not** used for training and is retained for a limited period for safety.

**When is Claude actually called?** Only when you explicitly use the committee/consensus feature, or if a route specifically invokes the Anthropic bridge. Claude is not called on every query — it is a secondary opinion, not the primary model.

---

## What Gets Sent to Other Services

**New York Times:** Your search queries (like "welfare policy SNAP"). No documents, no personal data. NYT returns article metadata and snippets.

**OpenAlex:** Your academic search queries (like "welfare stigma MLE"). No documents. OpenAlex returns paper metadata, abstracts, and citation data. This is a public academic database.

**Mendeley:** If you sync your Mendeley library, your Mendeley OAuth token authenticates you, and Mendeley returns your library metadata (titles, authors, tags). The PDFs themselves are downloaded and stored locally.

**MathPix:** When you OCR an equation, the **image of that equation** (cropped from the PDF) gets sent to MathPix's servers. MathPix returns the LaTeX. This is just the equation image, not the full paper.

**Notion:** If you export notes to Notion, the text content of those specific notes gets sent to Notion's API.

**Google Earth Engine:** Geographic coordinates and query parameters. Research data stays local.

**Semantic Scholar / CrossRef / Connected Papers:** Paper DOIs and search queries. These are public metadata services. No personal data.

**DAGitty:** DAG structure data (variable names and relationships). If you name your variables generically, no sensitive information is exposed.

**LegiScan:** Bill search queries. Public legislative data.

**Perplexity:** Search queries, if used. Same pattern as other AI services — your question gets sent.

---

## The Privacy Hierarchy

Ordered from most exposure to least:

| Service | What They See | How Often | Train On It? |
|---------|--------------|-----------|--------------|
| **OpenAI** | Questions + relevant paper chunks | Every Winnie query | No (API policy) |
| **Google Gemini** | Questions + relevant paper chunks | Every dual-brain query | No (paid API) |
| **Anthropic** | Questions + relevant paper chunks | Only committee mode | No (API policy) |
| **MathPix** | Equation/table images from PDFs | Only when you OCR | Unknown |
| **OpenAI Fine-tune** | Training JSONL files | When you retrain | Only for your model |
| **NYT/OpenAlex/etc.** | Search queries only | When you search | N/A (public) |
| **Your Mac** | App code, runtime, API keys | Always | N/A |
| **Your Bolt** | Everything else | Always | N/A (yours) |

---

## The Uncomfortable Truth

The core privacy trade-off is this: **to use cloud AI models, your questions and the relevant document chunks must leave your machine.** There is no way around this. When you ask Winnie "What's the problem with Smith's MLE specification?", OpenAI's servers see that question and the relevant paragraphs from Smith's paper.

What E.D.I.T.H. does is **minimize** what leaves:
- Only the relevant chunks go out, not the full documents
- Your raw data (PDFs, datasets, notes) never leaves
- You control which connectors are active — you can turn off Anthropic, Gemini, or any other service
- The Ghost Protocol ensures that if you physically disconnect, everything in RAM is purged

---

## What E.D.I.T.H. Does That Most AI Tools Don't

Most AI research tools — ChatGPT, Perplexity, Google's AI tools, Elicit — are cloud services. Your data lives on their servers. You have no way to physically control it, and their policies can change.

E.D.I.T.H. is different in five ways:

1. **Your documents stay on hardware you physically hold.** The Bolt drive is in your hand. No cloud copy exists.

2. **You choose which AI services to use.** Every connector can be enabled or disabled individually. You can run entirely on Gemini and never send a byte to OpenAI, or vice versa.

3. **The Trust Center shows you exactly what was sent.** Every API call is logged with timestamp, endpoint, and payload size. You can audit what left your machine at any time.

4. **Physical disconnection is an option.** Pull the Bolt, and all personal data is gone from the Mac. Ghost Protocol wipes decrypted keys from RAM within milliseconds.

5. **The path to full sovereignty exists.** As local models (MLX, llama.cpp) improve, you can shift inference entirely to the M4's NPU. The architecture already supports this via `speculative_generate`. When a local model matches GPT-4 quality for your domain, you can stop sending anything to the cloud entirely.

---

## Recommendations for Sensitive Work

If you're working with data that must not leave your machine under any circumstances — such as restricted census microdata or IRB-protected survey responses:

1. **Do not paste that data into the chat.** Chat queries go to cloud AI. Describe what you want without including the raw data.
2. **Use Stata locally.** Run your MLE estimations through Stata, which executes entirely on your Mac. E.D.I.T.H. can generate the .do file, but the data itself stays local.
3. **Use ZKP exports.** Share statistical results via Zero-Knowledge Proofs so your committee can verify the math without seeing the underlying data.
4. **Turn off unnecessary connectors.** If you only need Winnie and Stata for a session, disable Anthropic, Gemini, NYT, and everything else.
5. **Review the Trust Center.** After any sensitive session, check the audit log to confirm what left your machine.
