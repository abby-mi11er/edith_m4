#!/usr/bin/env bash
# Full pipeline dashboard — run anytime to see all steps
# Usage: bash scripts/dashboard.sh
cd "$(dirname "$0")/.."

# Load .env
if [ -f .env ]; then
    while IFS= read -r line || [ -n "$line" ]; do
        [[ -z "$line" || "$line" == \#* ]] && continue
        export "$line" 2>/dev/null || true
    done < .env
fi

JOB_ID="${1:-ftjob-z9Gxbj8n5aaQfQ0g10MIb69h}"

python3 << PYEOF
import json, urllib.request, os, time, sys
from pathlib import Path

API_KEY = os.environ.get("OPENAI_API_KEY", "")
JOB_ID = "$JOB_ID"

def bar(pct, width=30, label=""):
    filled = int(width * pct / 100)
    b = "█" * filled + "░" * (width - filled)
    status = "✅" if pct >= 100 else "🏃" if pct > 0 else "⏳"
    return f"{status} [{b}] {pct:3.0f}%  {label}"

print()
print("╔═════════════════════════════════════════════════════════╗")
print("║        🧠 Winnie Training Pipeline — Dashboard          ║")
print(f"║        {time.strftime('%Y-%m-%d %H:%M:%S')}                          ║")
print("╠═════════════════════════════════════════════════════════╣")

pcts = {}

# ── Step 1: Training Data ──
train_files = sorted(Path(".").glob("edith_*_train.jsonl"))
skip = {"edith_master_train.jsonl", "edith_master_val.jsonl",
        "edith_openai_finetune.jsonl", "edith_openai_val.jsonl"}
train_files = [f for f in train_files if f.name not in skip]
total_lines = sum(sum(1 for l in f.read_text().splitlines() if l.strip()) for f in train_files)
target = 500
pcts[1] = min(100, total_lines / target * 100)
print(f"║                                                         ║")
print(f"║  STEP 1: Training Data Collection                       ║")
print(f"║  {bar(pcts[1], 30, f'{total_lines}/{target} examples'): <54}║")
print(f"║  {'  ' + str(len(train_files)) + ' source files': <54}║")

# ── Step 2: Master Build ──
master = Path("edith_master_train.jsonl")
val = Path("edith_master_val.jsonl")
if master.exists() and val.exists():
    train_n = sum(1 for l in master.read_text().splitlines() if l.strip())
    val_n = sum(1 for l in val.read_text().splitlines() if l.strip())
    pcts[2] = 100
    label2 = f"{train_n} train + {val_n} val"
else:
    pcts[2] = 0
    label2 = "Not built yet"
print(f"║                                                         ║")
print(f"║  STEP 2: Master Dataset Build                           ║")
print(f"║  {bar(pcts[2], 30, label2): <54}║")

# ── Step 3: Fine-Tuning ──
model = None
ft_status = "unknown"
try:
    req = urllib.request.Request(
        f"https://api.openai.com/v1/fine_tuning/jobs/{JOB_ID}",
        headers={"Authorization": f"Bearer {API_KEY}"}
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        d = json.loads(resp.read())
    ft_status = d.get("status", "unknown")
    model = d.get("fine_tuned_model")
    est = d.get("estimated_finish")
    created = d.get("created_at")
    tokens = d.get("trained_tokens")

    ft_pcts = {"validating_files": 10, "queued": 20, "running": 60, "succeeded": 100, "failed": 0}
    pcts[3] = ft_pcts.get(ft_status, 0)
    if ft_status == "running" and est and created:
        elapsed = time.time() - created
        total_t = est - created
        if total_t > 0:
            pcts[3] = min(95, int(10 + (elapsed / total_t) * 85))

    ft_label = ft_status
    if model:
        # Show just the suffix
        ft_label = f"✨ ...{model[-25:]}"
    if tokens:
        ft_label += f" ({tokens:,} tokens)"
except:
    pcts[3] = 0
    ft_label = "Error checking"

print(f"║                                                         ║")
print(f"║  STEP 3: Fine-Tuning (OpenAI)                           ║")
print(f"║  {bar(pcts[3], 30, ft_label): <54}║")

# ── Step 4: Model Swap ──
current_model = os.environ.get("WINNIE_OPENAI_MODEL", "")
if model and current_model and model == current_model:
    pcts[4] = 100
    swap_label = "Active in .env"
elif ft_status == "succeeded":
    pcts[4] = 50
    swap_label = "Ready — update .env"
else:
    pcts[4] = 0
    swap_label = "Waiting for fine-tune"
print(f"║                                                         ║")
print(f"║  STEP 4: Model Swap (.env)                              ║")
print(f"║  {bar(pcts[4], 30, swap_label): <54}║")

# ── Step 5: Dual-Brain Sharpening ──
sharp = Path("edith_sharpened_train.jsonl")
if sharp.exists():
    sharp_n = sum(1 for l in sharp.read_text().splitlines() if l.strip())
    sharp_target = 100
    pcts[5] = min(100, sharp_n / sharp_target * 100)
    sharp_label = f"{sharp_n}/{sharp_target} consensus pairs"
else:
    pcts[5] = 0
    sharp_label = "Not started"
print(f"║                                                         ║")
print(f"║  STEP 5: Dual-Brain Sharpening (v2 ↔ Gemini)           ║")
print(f"║  {bar(pcts[5], 30, sharp_label): <54}║")

# ── Step 6: Eval Benchmark ──
report = Path("eval/out/benchmark_report.md")
if report.exists():
    pcts[6] = 100
    eval_label = "Report ready ✨"
else:
    pcts[6] = 0
    eval_label = "Waiting for v2"
print(f"║                                                         ║")
print(f"║  STEP 6: Eval Benchmark (v1 vs v2)                      ║")
print(f"║  {bar(pcts[6], 30, eval_label): <54}║")

# ── Step 7: RAG Training ──
rag = Path("edith_rag_train.jsonl")
if rag.exists():
    rag_n = sum(1 for l in rag.read_text().splitlines() if l.strip())
    pcts[7] = min(100, rag_n / 25 * 100)
    rag_label = f"{rag_n}/25 pairs"
else:
    pcts[7] = 0
    rag_label = "Not started"
print(f"║                                                         ║")
print(f"║  STEP 7: RAG Training Pairs                             ║")
print(f"║  {bar(pcts[7], 30, rag_label): <54}║")

# ── Overall ──
done = sum(1 for v in pcts.values() if v >= 100)
overall = int((done / 7) * 100)
print(f"║                                                         ║")
print(f"╠═════════════════════════════════════════════════════════╣")
print(f"║  OVERALL CYCLE PROGRESS                                 ║")
print(f"║  {bar(overall, 30, f'{done}/7 steps complete'): <54}║")
print(f"╚═════════════════════════════════════════════════════════╝")
print()
PYEOF
