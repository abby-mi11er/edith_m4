# Edith Safe Chat: Data Storage Guide

This project uses a **Hybrid Storage Strategy** to keep your code safe, your data private, and your computer fast.

## 1. Where is Everything?

### 📁 **Edith Drive** (External Hard Drive)
**Location:** `/path/to/drive/EdithData`
**Content:** Everything. The "Computer".
- `library/`: **Your Documents.** All PDF, CSV, and text files.
- `chroma/`: **The Live Index.** The database is run directly from here.
- `exports/`: **Vault Data.**
- `backups/`: **Snapshots.**

### 💻 **Local Computer** (The Borrower)
**Location:** `/path/to/edith`
**Content:** Just the keys and the engine.
- `app.py`: The code.
- `.env`: **API Keys.** The only secret stored locally.
- `run_desktop.command`: **The Launcher.** Starts the Desktop App.
- `electron/`: The desktop shell wrapper.

### ☁️ **GitHub** (The Blueprint)
**Location:** `https://github.com/YOUR_USERNAME/edith_safe_chat`
**Content:** Code Only. No Data. No Keys.

---

## 2. Daily Workflow

### To Run Edith:
1.  Plug in **Edith Drive**.
2.  Open Terminal.
3.  Run: `./run_desktop.command`
    - This launches the **Edith Desktop App**. It runs the brain from the drive but looks like a native Mac app.

### To Add Files:
- Drag and drop new PDFs into `/path/to/drive/EdithData/library/documents`.

---

## 3. Vault & Email (MBOX)
- **Vault Exports:** Place `mbox` or ZIP files in `exports/`.
- **Important:** Edith **does not index** `.mbox` files directly.
- **The Sync Process:** You must run `./sync_vault_exports.sh` (or let the auto-watcher do it). This converts emails into individual `.txt` files in `library/` so they can be searched.

---

## 3. Safety & Security

- **Is it safe?** Yes. Your data never leaves the external drive (except for temporary processing in memory).
- **Is it secure?**
    - **Physical Security:** The drive *is* the security. If you lock the drive in a safe, your data is gone from the world.
    - **Encryption:** Ideally, "Edith Drive" should be formatted as APFS (Encrypted) so if it's lost, no one can read it.
    - **Secrets:** Your API keys are in `.env` on your laptop. This separates the "Key" (laptop) from the "Vault" (drive). You need *both* to run the full system.
