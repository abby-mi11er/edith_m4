#!/usr/bin/env bash
# Automated pipeline: wait for fine-tune → swap model → launch dual-brain engine
# Run: nohup bash scripts/finetune_then_sharpen.sh > logs/pipeline.log 2>&1 &
set -e
cd "$(dirname "$0")/.."
mkdir -p logs

# Load .env
if [ -f .env ]; then
    while IFS= read -r line || [ -n "$line" ]; do
        [[ -z "$line" || "$line" == \#* ]] && continue
        export "$line" 2>/dev/null || true
    done < .env
fi

JOB_ID="${1:-ftjob-z9Gxbj8n5aaQfQ0g10MIb69h}"

echo "╔══════════════════════════════════════════════════════════╗"
echo "║  🔄 Winnie Auto-Pipeline: Fine-tune → Dual-Brain        ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo ""
echo "  Job ID: $JOB_ID"
echo "  Started: $(date '+%Y-%m-%d %H:%M:%S')"
echo ""

# ── Phase 1: Wait for fine-tune ──────────────────────────────
echo "═══ PHASE 1: Waiting for fine-tune to complete ═══"
POLL_INTERVAL=30
MAX_POLLS=120  # 60 minutes max

for i in $(seq 1 $MAX_POLLS); do
    RESULT=$(curl -s "https://api.openai.com/v1/fine_tuning/jobs/$JOB_ID" \
        -H "Authorization: Bearer $OPENAI_API_KEY")
    
    STATUS=$(echo "$RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('status',''))")
    MODEL=$(echo "$RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('fine_tuned_model','') or '')")
    
    echo "  [$(date '+%H:%M:%S')] Status: $STATUS (poll $i/$MAX_POLLS)"
    
    if [ "$STATUS" = "succeeded" ]; then
        echo ""
        echo "  ✅ Fine-tuning complete!"
        echo "  Model: $MODEL"
        break
    elif [ "$STATUS" = "failed" ] || [ "$STATUS" = "cancelled" ]; then
        echo "  ❌ Fine-tuning $STATUS. Aborting pipeline."
        ERROR=$(echo "$RESULT" | python3 -c "import sys,json; print(json.load(sys.stdin).get('error',{}).get('message','unknown'))")
        echo "  Error: $ERROR"
        exit 1
    fi
    
    sleep $POLL_INTERVAL
done

if [ -z "$MODEL" ] || [ "$MODEL" = "" ]; then
    echo "  ❌ Timed out waiting for fine-tune. Aborting."
    exit 1
fi

# ── Phase 2: Swap model in .env ──────────────────────────────
echo ""
echo "═══ PHASE 2: Activating new model ═══"

# Back up current .env
cp .env .env.backup.$(date +%s)

# Update the model
if grep -q "^WINNIE_OPENAI_MODEL=" .env; then
    # Use python for safe replacement
    python3 -c "
import re
with open('.env') as f:
    content = f.read()
content = re.sub(
    r'^WINNIE_OPENAI_MODEL=.*$',
    'WINNIE_OPENAI_MODEL=$MODEL',
    content,
    flags=re.MULTILINE
)
with open('.env', 'w') as f:
    f.write(content)
print('  Updated WINNIE_OPENAI_MODEL in .env')
"
else
    echo "WINNIE_OPENAI_MODEL=$MODEL" >> .env
    echo "  Added WINNIE_OPENAI_MODEL to .env"
fi

echo "  Old model: $WINNIE_OPENAI_MODEL"
echo "  New model: $MODEL"
export WINNIE_OPENAI_MODEL="$MODEL"

# ── Phase 3: Launch dual-brain overnight engine ──────────────
echo ""
echo "═══ PHASE 3: Launching dual-brain self-improvement engine ═══"
echo "  Model (solver): $MODEL"
echo "  Model (auditor): gemini-2.0-flash"
echo "  Token budget: 250,000"
echo "  Started: $(date '+%Y-%m-%d %H:%M:%S')"
echo ""

# Run the overnight engine
python3 scripts/overnight_self_improve.py --min-tokens 250000 2>&1 | tee logs/overnight_$(date +%Y%m%d_%H%M).log

echo ""
echo "═══ PIPELINE COMPLETE ═══"
echo "  Finished: $(date '+%Y-%m-%d %H:%M:%S')"
echo ""
echo "  Next steps:"
echo "  1. Check logs/overnight_*.log for results"
echo "  2. Review edith_sharpened_train.jsonl for new gold pairs"
echo "  3. Run: python3 scripts/build_master_training.py"
echo "  4. Launch next fine-tune: bash scripts/launch_finetune.sh"
