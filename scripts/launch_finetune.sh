#!/usr/bin/env bash
# Launch OpenAI fine-tuning job for Winnie
# Features: validation split, adaptive learning rate, auto-versioning
# Run: bash scripts/launch_finetune.sh
set -e
cd "$(dirname "$0")/.."

# Load .env (handles paths with spaces and comments)
if [ -f .env ]; then
    while IFS= read -r line || [ -n "$line" ]; do
        # Skip blanks and comments
        [[ -z "$line" || "$line" == \#* ]] && continue
        export "$line" 2>/dev/null || true
    done < .env
fi

if [ -z "$OPENAI_API_KEY" ]; then
    echo "ERROR: OPENAI_API_KEY not set in .env"
    exit 1
fi

# Step 1: Build master training data (with validation split)
echo "=== Building master training data ==="
python3 scripts/build_master_training.py

# Step 2: Convert to OpenAI fine-tune format (train + val)
echo ""
echo "=== Preparing OpenAI format ==="
python3 << 'PYEOF'
import json

for src, dst, label in [
    ("edith_master_train.jsonl", "edith_openai_finetune.jsonl", "training"),
    ("edith_master_val.jsonl", "edith_openai_val.jsonl", "validation"),
]:
    count = 0
    with open(dst, "w") as out:
        for line in open(src):
            if not line.strip(): continue
            entry = json.loads(line)
            msgs = entry.get("messages", [])
            if len(msgs) >= 2:
                out.write(json.dumps({"messages": msgs}) + "\n")
                count += 1
    print(f"Prepared {count} {label} examples")
PYEOF

# Step 3: Determine adaptive learning rate and version
echo ""
echo "=== Computing hyperparameters ==="
TRAIN_COUNT=$(wc -l < edith_openai_finetune.jsonl | tr -d ' ')
HYPERPARAMS=$(python3 << HPEOF
count = $TRAIN_COUNT
# Adaptive learning rate
if count < 300:
    lr = 1.8
    epochs = 3
elif count < 500:
    lr = 1.4
    epochs = 3
else:
    lr = 1.0
    epochs = 2  # More data = fewer epochs needed

# Adaptive batch size
if count < 200:
    batch = 4
elif count < 500:
    batch = 8
else:
    batch = 16

print(f"{lr}|{epochs}|{batch}")
HPEOF
)

LR=$(echo "$HYPERPARAMS" | cut -d'|' -f1)
EPOCHS=$(echo "$HYPERPARAMS" | cut -d'|' -f2)
BATCH=$(echo "$HYPERPARAMS" | cut -d'|' -f3)

# Auto-detect version
EXISTING_MODELS=$(curl -s "https://api.openai.com/v1/fine_tuning/jobs?limit=20" \
    -H "Authorization: Bearer $OPENAI_API_KEY" | \
    python3 -c "import sys,json; jobs=json.load(sys.stdin).get('data',[]); versions=[j.get('user_provided_suffix','') for j in jobs if j.get('status')=='succeeded']; print(len([v for v in versions if 'winnie' in v])+1)" 2>/dev/null || echo "2")

VERSION="v${EXISTING_MODELS}"
SUFFIX="winnie-${VERSION}"

echo "  Training examples: $TRAIN_COUNT"
echo "  Learning rate:     ${LR}x (adaptive)"
echo "  Epochs:            $EPOCHS"
echo "  Batch size:        $BATCH"
echo "  Model suffix:      $SUFFIX"

# Step 4: Upload training file
echo ""
echo "=== Uploading training file ==="
UPLOAD_RESULT=$(curl -s https://api.openai.com/v1/files \
    -H "Authorization: Bearer $OPENAI_API_KEY" \
    -F "purpose=fine-tune" \
    -F "file=@edith_openai_finetune.jsonl")

FILE_ID=$(echo "$UPLOAD_RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))")
echo "Training File ID: $FILE_ID"

if [ -z "$FILE_ID" ]; then
    echo "Upload failed: $UPLOAD_RESULT"
    exit 1
fi

# Step 5: Upload validation file
echo ""
echo "=== Uploading validation file ==="
VAL_UPLOAD=$(curl -s https://api.openai.com/v1/files \
    -H "Authorization: Bearer $OPENAI_API_KEY" \
    -F "purpose=fine-tune" \
    -F "file=@edith_openai_val.jsonl")

VAL_FILE_ID=$(echo "$VAL_UPLOAD" | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))")
echo "Validation File ID: $VAL_FILE_ID"

# Step 6: Wait for file processing
echo "Waiting for file processing..."
sleep 5

# Step 7: Submit fine-tuning job with validation
echo ""
echo "=== Submitting fine-tuning job ==="

# Build JSON payload
JOB_JSON=$(python3 << JPEOF
import json
payload = {
    "training_file": "$FILE_ID",
    "model": "gpt-4o-mini-2024-07-18",
    "suffix": "$SUFFIX",
    "hyperparameters": {
        "n_epochs": $EPOCHS,
        "batch_size": $BATCH,
        "learning_rate_multiplier": $LR
    }
}
val_id = "$VAL_FILE_ID"
if val_id:
    payload["validation_file"] = val_id
print(json.dumps(payload))
JPEOF
)

JOB_RESULT=$(curl -s https://api.openai.com/v1/fine_tuning/jobs \
    -H "Authorization: Bearer $OPENAI_API_KEY" \
    -H "Content-Type: application/json" \
    -d "$JOB_JSON")

JOB_ID=$(echo "$JOB_RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('id',''))")
STATUS=$(echo "$JOB_RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status',''))")

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║         Fine-tuning job submitted!               ║"
echo "╠══════════════════════════════════════════════════╣"
echo "║  Job ID:     $JOB_ID"
echo "║  Status:     $STATUS"
echo "║  Version:    $SUFFIX"
echo "║  Examples:   $TRAIN_COUNT train + val holdout"
echo "║  LR:         ${LR}x  Epochs: $EPOCHS  Batch: $BATCH"
echo "╚══════════════════════════════════════════════════╝"
echo ""
echo "Check status:  bash scripts/check_finetune_status.sh $JOB_ID"
echo ""
echo "Once complete, update .env with:"
echo "  WINNIE_OPENAI_MODEL=ft:gpt-4o-mini-2024-07-18:personal:$SUFFIX:<id>"

# Save job info
echo "$JOB_RESULT" | python3 -m json.tool > training/finetune_job_${VERSION}.json 2>/dev/null || true
echo "Job info saved to training/finetune_job_${VERSION}.json"
