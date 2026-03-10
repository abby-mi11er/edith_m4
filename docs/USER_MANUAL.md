# Winnie & Peanut: User Manual

**Winnie** is your **AI Research Agent** (The Brain).
**Peanut** is your **Research Interface** (The Desktop App).

Together, they form a privacy-first research system that runs entirely on your Mac.

---

## 1. Starting the System

### Quick Start (Recommended)
```bash
cd /path/to/edith
make serve     # Starts the FastAPI backend on port 8000
```
Then launch the Electron app:
```bash
make desktop   # Opens Peanut (the desktop app)
```

### Alternative: Shell Script
```bash
./start_edith.sh
```

---

## 2. Chatting with Winnie

### Asking Questions
Type your question in the chat box and press **Enter**. Winnie will:
1. Search your indexed documents for relevant sources
2. Ground her answer in your actual papers
3. Show clickable citation badges like **[S1]** **[S2]** in her response

### Templates
Every new chat shows **6 starter templates**:
- 📚 Literature Review
- 🔬 Research Design
- ✍️ Writing Feedback
- 📊 Data Analysis
- 🤔 Critical Analysis
- 💡 Brainstorm

Click any template to start a focused conversation.

### Keyboard Shortcuts
| Shortcut | Action |
|----------|--------|
| **⌘ N** | New chat |
| **⌘ K** | Focus search |
| **⌘ E** | Export chat as Markdown |
| **⌘ ?** | Toggle shortcuts panel |
| **Enter** | Send message |
| **Shift+Enter** | New line |
| **Esc** | Close panels |

---

## 3. Features

### 💡 Highlights
Select any text in Winnie's answers to see a **"💡 Save Highlight"** button.
- Saved highlights appear as a golden badge counter in the top-right
- Click the badge to view, manage, or delete all highlights
- Highlights persist across sessions

### 🔀 Chat Branching
Hover over any message to see a **🔀** button. Click to fork the conversation at that point — creates a new branch chat with all messages up to that point.

### 📄 File Upload
Drag and drop PDFs, Word docs, or text files via the upload API:
```bash
curl -X POST http://localhost:8000/api/upload -F "file=@paper.pdf"
```
Uploaded files go to `DATA_ROOT/uploads/` and can be indexed.

### 📦 Batch Research
Submit up to 10 questions at once:
```bash
curl -X POST http://localhost:8000/api/batch-questions \
  -H "Content-Type: application/json" \
  -d '{"questions": ["What is X?", "How does Y work?"]}'
```

### 📝 Research Notes
Create, edit, and organize research notes linked to your chats and documents.

### 🔍 OpenAlex Discovery
Search and discover academic papers from the OpenAlex database directly within the app.

---

## 4. Indexing Your Documents

### First-Time Index
```bash
make index
```
This scans your `DATA_ROOT` directory and indexes all supported file types:
PDF, DOCX, TXT, MD, XLSX, XLS, DTA, DBF, RTF, ZIP, IPYNB, RMD.

### Re-indexing
Run `make index` again after adding new files. Only changed files are re-indexed (incremental via SHA256 manifest).

---

## 5. Training Winnie

### Generate Training Data
```bash
python3 scripts/generate_ontology_training_data.py
```

### Fine-Tune the Model
```bash
python3 scripts/train_winnie.py
```

### Dual Brain Sharpening
```bash
python3 pipelines/dual_brain.py
```
Runs both OpenAI fine-tuned and Gemini models side by side, comparing answers and logging consensus.

---

## 6. Configuration

| Variable | Purpose |
|----------|---------|
| `EDITH_DATA_ROOT` | Path to your document library |
| `EDITH_MODEL` | Default Gemini model |
| `EDITH_CHROMA_TOP_K` | Number of sources to retrieve (default: 12) |
| `EDITH_REQUIRE_PASSWORD` | Enable password protection |
| `WINNIE_OPENAI_MODEL` | Fine-tuned OpenAI model ID |
| `WINNIE_GEMINI_MODEL` | Gemini model name |

### Security
API keys are stored in macOS Keychain. To migrate or rotate:
```bash
./scripts/migrate_keys_to_keychain.sh   # First-time migration
./scripts/rotate_keys.sh                 # Rotate exposed keys
```

---

## 7. Development

```bash
make test      # Run all 178 tests
make lint      # Lint with ruff
make format    # Auto-format with ruff
make doctor    # Check system health
make clean     # Remove caches and build artifacts
make help      # Show all available targets
```

### Docker (Optional)
```bash
docker compose up --build
```
