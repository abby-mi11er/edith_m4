#!/usr/bin/env bash
# Check fine-tuning job status
# Run: bash scripts/check_finetune_status.sh
set -e
cd "$(dirname "$0")/.."

# Load .env
if [ -f .env ]; then
    while IFS= read -r line || [ -n "$line" ]; do
        [[ -z "$line" || "$line" == \#* ]] && continue
        export "$line" 2>/dev/null || true
    done < .env
fi

JOB_ID="${1:-ftjob-z9Gxbj8n5aaQfQ0g10MIb69h}"

echo "╔══════════════════════════════════════════════════╗"
echo "║         Winnie v2 Fine-Tuning Status             ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

RESULT=$(curl -s "https://api.openai.com/v1/fine_tuning/jobs/$JOB_ID" \
    -H "Authorization: Bearer $OPENAI_API_KEY")

python3 << PYEOF
import json, sys
from datetime import datetime

d = json.loads('''$RESULT''')

status = d.get('status', 'unknown')
model = d.get('fine_tuned_model', 'pending...')
tokens = d.get('trained_tokens')
created = d.get('created_at')
finished = d.get('finished_at')
est = d.get('estimated_finish')
error = d.get('error', {})

# Status emoji
emoji = {
    'validating_files': '🔍',
    'queued': '⏳',
    'running': '🏃',
    'succeeded': '✅',
    'failed': '❌',
    'cancelled': '🚫'
}.get(status, '❓')

print(f"  Job ID:    {d.get('id')}")
print(f"  Status:    {emoji} {status.upper()}")
print(f"  Model:     {model or 'pending...'}")

if tokens:
    print(f"  Tokens:    {tokens:,} trained")

if created:
    ct = datetime.fromtimestamp(created)
    print(f"  Started:   {ct.strftime('%Y-%m-%d %H:%M:%S')}")

if est:
    et = datetime.fromtimestamp(est)
    print(f"  ETA:       {et.strftime('%Y-%m-%d %H:%M:%S')}")

if finished:
    ft = datetime.fromtimestamp(finished)
    print(f"  Finished:  {ft.strftime('%Y-%m-%d %H:%M:%S')}")
    if created:
        dur = finished - created
        mins = int(dur) // 60
        print(f"  Duration:  {mins} minutes")

if error and error.get('message'):
    print(f"  Error:     {error['message']}")

print()

if status == 'succeeded':
    print("  🎉 TRAINING COMPLETE!")
    print(f"  Model ready: {model}")
    print()
    print("  To activate, update .env:")
    print(f"  WINNIE_OPENAI_MODEL={model}")
elif status == 'running':
    print("  Training in progress...")
    if est:
        import time
        remaining = est - time.time()
        if remaining > 0:
            mins_left = int(remaining) // 60
            print(f"  ~{mins_left} minutes remaining")
elif status == 'failed':
    print("  ⚠️  Training failed. Check error above.")
else:
    print(f"  Current phase: {status}")

print()
PYEOF

# Also show recent events
echo "─── Recent Events ───"
curl -s "https://api.openai.com/v1/fine_tuning/jobs/$JOB_ID/events?limit=5" \
    -H "Authorization: Bearer $OPENAI_API_KEY" | \
    python3 -c "
import sys, json
from datetime import datetime
data = json.load(sys.stdin)
for e in data.get('data', []):
    ts = datetime.fromtimestamp(e.get('created_at', 0)).strftime('%H:%M:%S')
    msg = e.get('message', '')
    print(f'  [{ts}] {msg}')
" 2>/dev/null || echo "  (events not yet available)"
echo ""
