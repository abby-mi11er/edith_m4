# Edith Training & Privacy Guide

## How Training Works
Your training pipeline uses **Supervised Fine-Tuning (SFT)** to adapt the AI model to your specific writing style, sourcing standards, and knowledge base.

### The Loop
1.  **Data Generation**:
    *   **Manual**: High-quality examples you write (e.g., `institutions_training_cases.jsonl`).
    *   **Synthetic**: The system generates Q&A pairs from your documents automatically.
2.  **Evaluation (The Gate)**:
    *   The system *tests* the current model on these questions.
    *   It checks: "Did the AI cite sources correctly? Did it hallucinate? Was the tone right?"
    *   Only examples that *pass* these strict checks become training data.
3.  **Formatting**:
    *   Passing examples are converted into OpenAI's conversation format.
    *   System Prompt + User Question + Ideal Assistant Answer (with citations).
4.  **Fine-Tuning**:
    *   The file is uploaded to OpenAI.
    *   A training job runs on their servers, adjusting the model weights.
    *   Result: A custom model ID (e.g., `ft:gpt-4o-mini:...`) that only you can use.

## Data Privacy: What is Shared?

### 1. OpenAI (Model Provider)
*   **What is shared**:
    *   **Training Examples**: The specific questions, answers, and *cited snippets* used in the `.jsonl` file.
    *   **NOT Shared**: Your entire library is *not* uploaded. Only the text segments actually used in a training example.
*   **Retention**: OpenAI retains fine-tuning files for the life of the model but does not use them to train their *base* models (per their Enterprise/API policy).

### 2. Google (Search Provider)
*   *Only applies if `retrieval_backend="google"` is active.*
*   **What is shared**:
    *   **Full Documents**: When using Google Drive indexing, the file content is indexed by Google's semantic search.
    *   **Privacy**: This data lives in your private Google Cloud project. It is not public.
*   **Current Status**: You are using **Chroma (Local)**.
    *   **Zero Sharing**: Your documents live on your external drive (`/path/to/drive`).
    *   **No Google Upload**: Nothing is sent to Google Cloud.

### 3. Local Data (Edith Drive)
*   **Vector Index**: Stored locally on the drive.
*   **Databases**: Chat history and feedback are local SQLite files.
*   **Encryption**: Chat history is encrypted with your password if enabled.

## Monitoring
You can watch the training progress in the terminal or via the distinct "Training" status in the app (coming soon to UI).
