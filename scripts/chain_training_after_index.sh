#!/bin/bash
# Wait for the current indexing to finish, then run training.
# Usage: nohup bash scripts/chain_training_after_index.sh &

cd "$(dirname "$0")/.."
PROJECT_ROOT="$(pwd)"

PYTHON="$PROJECT_ROOT/.venv/bin/python"
if [ ! -f "$PYTHON" ]; then
    PYTHON=$(which python3)
fi

LOG="$PROJECT_ROOT/logs/chain_train_$(date +%Y%m%d_%H%M%S).log"
mkdir -p "$(dirname "$LOG")"
exec > >(tee -a "$LOG") 2>&1

echo "=== Waiting for chroma_index.py to finish ==="
echo "Started waiting: $(date)"

# Wait for current indexer to complete
while pgrep -f "chroma_index.py" > /dev/null 2>&1; do
    echo "  [$(date +%H:%M:%S)] Indexing still running..."
    sleep 60
done

echo ""
echo "=== Indexing finished at $(date) ==="
echo ""

# Load .env
if [ -f "$PROJECT_ROOT/.env" ]; then
    while IFS='=' read -r key value; do
        [[ "$key" =~ ^#.*$ ]] && continue
        [[ -z "$key" ]] && continue
        key=$(echo "$key" | xargs)
        if [ -z "${!key}" ]; then
            export "$key"="$value"
        fi
    done < "$PROJECT_ROOT/.env"
fi
export EDITH_AUTOMATION_FINE_TUNE=true

# Report index status
echo "=== Chroma Status ==="
"$PYTHON" -c "
import chromadb, os
from pathlib import Path
chroma_dir = os.environ.get('EDITH_CHROMA_DIR', '')
if not chroma_dir:
    chroma_dir = str(Path.home() / 'Library/Application Support/Edith/chroma')
chroma_dir = str(Path(chroma_dir).expanduser().resolve())
try:
    client = chromadb.PersistentClient(path=chroma_dir)
    for c in client.list_collections():
        print(f'  {c.name}: {c.count()} chunks')
except Exception as e:
    print(f'  Error: {e}')
" 2>&1
echo ""

# Run training
echo "=== Starting Training Loop ==="
"$PYTHON" "$PROJECT_ROOT/scripts/run_practice_loop.py" \
    --mode "Files only" \
    --backend chroma \
    --practice-cases "$PROJECT_ROOT/eval/bibliography_cases_full.jsonl" \
    --export-sft \
    --fine-tune \
    --base-model gpt-4.1-mini \
    --no-reindex

echo ""
echo "=== Training Complete: $(date) ==="
