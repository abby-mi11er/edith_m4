#!/usr/bin/env python3
import time
import json
import os
import sys
from pathlib import Path
from datetime import datetime

try:
    from tqdm import tqdm
except ImportError:
    tqdm = None

def clear_screen():
    print("\033[H\033[J", end="")

def load_latest_summary():
    base = Path("eval/out/automation")
    if not base.exists():
        return None
    
    # Find latest run dir
    runs = sorted([d for d in base.iterdir() if d.is_dir()], key=lambda d: d.name, reverse=True)
    if not runs:
        return None
        
    latest = runs[0] / "summary.json"
    if not latest.exists():
        return None
        
    try:
        return json.loads(latest.read_text())
    except:
        return None

def count_chroma_docs():
    # Helper to count docs in chroma collection if possible
    try:
        import chromadb
        client = chromadb.PersistentClient(path="chroma_db") # Adjust path if needed
        coll = client.get_collection("edith_docs")
        return coll.count()
    except:
        return 0

def draw_progress_bar(label, value, total, width=40):
    if total <= 0:
        percent = 0
    else:
        percent = min(1.0, value / total)
    
    filled = int(width * percent)
    bar = "█" * filled + "░" * (width - filled)
    print(f"{label:<20} |{bar}| {int(percent*100)}% ({value}/{total})")

def main():
    print("Initializing Edith Progress Monitor...")
    
    while True:
        clear_screen()
        print(f"=== Edith Training & Indexing Monitor ({datetime.now().strftime('%H:%M:%S')}) ===\n")
        
        summary = load_latest_summary()
        
        if not summary:
            print("No active training run found.")
        else:
            run_dir = summary.get("run_dir", "Unknown")
            print(f"Run Directory: {run_dir}")
            
            steps = summary.get("steps", {})
            
            # 1. Indexing
            reindex = steps.get("reindex_if_changed", {})
            if reindex:
                status = "DONE" if reindex.get("ok") else "FAILED"
                if not reindex.get("ok") and not reindex.get("returncode"):
                    status = "RUNNING"
                print(f"Indexing Status:       [{status}]")
                if status == "FAILED":
                    print(f"  Error: {reindex.get('stderr', '').strip()[-200:]}")
            else:
                print("Indexing Status:       [PENDING]")

            # 2. Case Generation
            # We don't have granular progress in summary for this yet, usually fast.
            
            # 3. Practice/Eval
            # We can scan the summary for 'eval_results' or similar if implemented, 
            # or count lines in history.jsonl if we tailored it.
            # For now, let's look at key keys.
            
            # 4. Fine-tuning
            ft = steps.get("fine_tune", {})
            if ft:
                print(f"Fine-Tuning:           [{'DONE' if ft.get('ok') else 'FAILED'}]")
                if ft.get("job_id"):
                    print(f"  Job ID: {ft['job_id']}")
                    print(f"  Status: {ft.get('status', 'Unknown')}")
            
        print("\nPress Ctrl+C to exit.")
        time.sleep(2)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nExiting monitor.")
