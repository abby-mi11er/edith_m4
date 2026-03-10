#!/usr/bin/env python3
"""
Overnight Sharpening Loop — Make Both Models Brilliant While You Sleep
======================================================================
Run nightly via cron or Jarvis. Generates questions from your corpus,
runs both Winnie and Gemini through the dual-brain judge, and captures
training data for the next fine-tune round.

Usage:
    python scripts/overnight_sharpen.py [--n 50] [--dry-run]

Pipeline:
    1. Generate questions from ChromaDB paper abstracts
    2. Run sharpen_cycle() from dual_brain.py (both models answer)
    3. Pipe results into FeedbackTrainer (training pairs)
    4. Check fine-tune trigger (>100 new pairs = ready)
    5. Log summary + check ConsensusTracker trend
"""

import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

# Add project root to path
ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))

from pipelines.utils import load_env
load_env()

import logging
log = logging.getLogger("edith.sharpen")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")


def generate_questions_from_corpus(n: int = 50) -> list[str]:
    """Generate research questions from ChromaDB paper abstracts."""
    questions = []
    
    try:
        import chromadb
        chroma_dir = os.environ.get("EDITH_CHROMA_DIR", str(ROOT / "chroma"))
        collection_name = os.environ.get("EDITH_CHROMA_COLLECTION", "edith_docs")
        
        client = chromadb.PersistentClient(path=chroma_dir)
        coll = client.get_collection(collection_name)
        
        # Get a sample of documents
        sample = coll.peek(limit=min(n * 2, 200))
        docs = sample.get("documents", [])
        
        if not docs:
            log.warning("No documents found in ChromaDB")
            return _fallback_questions()
        
        # Generate questions from document content
        question_templates = [
            "What is the main argument in: {topic}?",
            "How does {topic} relate to existing literature?",
            "What methodology is used to study {topic}?",
            "What are the key findings regarding {topic}?",
            "Compare and contrast different perspectives on {topic}.",
            "What are the policy implications of {topic}?",
            "What gaps exist in the research on {topic}?",
            "How would you critique the approach to studying {topic}?",
        ]
        
        import random
        for doc in docs:
            if not doc or len(doc) < 100:
                continue
            # Extract a topic phrase from the first 200 chars
            topic = doc[:200].split(".")[0].strip()
            if len(topic) < 20:
                continue
            template = random.choice(question_templates)
            questions.append(template.format(topic=topic[:100]))
            if len(questions) >= n:
                break
        
        # Supplement with cross-document synthesis questions
        if len(docs) >= 4:
            for _ in range(min(10, n - len(questions))):
                pair = random.sample(docs[:20], 2)
                t1 = pair[0][:100].split(".")[0].strip()
                t2 = pair[1][:100].split(".")[0].strip()
                if len(t1) > 20 and len(t2) > 20:
                    questions.append(
                        f"How does '{t1}' connect to '{t2}'? What synthesis is possible?"
                    )
        
    except Exception as e:
        log.warning(f"ChromaDB question generation failed: {e}")
        return _fallback_questions()
    
    return questions[:n]


def _fallback_questions() -> list[str]:
    """Fallback questions if ChromaDB is unavailable."""
    return [
        "What is the submerged state thesis and how does it affect welfare policy?",
        "How does policy feedback theory explain path dependence in social programs?",
        "Compare clientelistic and programmatic models of welfare distribution.",
        "What role do iron triangles play in American bureaucratic politics?",
        "How does principal-agent theory apply to SNAP administration?",
        "What are the causal mechanisms linking charity density to voter turnout?",
        "How do collective action problems manifest in welfare state retrenchment?",
        "What methodological challenges exist in studying the submerged state?",
        "Compare the institutionalist and behavioralist approaches to policy analysis.",
        "What is the relationship between bureaucratic discretion and policy outcomes?",
    ]


def run_sharpening(n_questions: int = 50, dry_run: bool = False):
    """Run the full sharpening loop."""
    t0 = time.time()
    log.info(f"§SHARPEN: Starting overnight sharpening with {n_questions} questions")

    # §BUS: Emit sharpen start event
    try:
        from server.event_bus import bus
        import asyncio
        loop = asyncio.new_event_loop()
        loop.run_until_complete(bus.emit("training.sharpen_started", {
            "n_questions": n_questions, "dry_run": dry_run,
        }, source="overnight_sharpen"))
    except Exception:
        pass  # EventBus may not be available in script mode
    
    # Step 1: Generate questions
    log.info("Step 1/5: Generating questions from corpus...")
    questions = generate_questions_from_corpus(n_questions)
    log.info(f"  Generated {len(questions)} questions")
    
    if dry_run:
        log.info("DRY RUN — questions generated but not executed:")
        for i, q in enumerate(questions[:10]):
            log.info(f"  [{i+1}] {q[:80]}")
        return {"status": "dry_run", "questions": len(questions)}
    
    # Step 2: Run sharpen_cycle
    log.info("Step 2/5: Running dual-brain sharpen cycle...")
    from pipelines.dual_brain import sharpen_cycle, consensus_tracker
    results = sharpen_cycle(questions)
    
    agreements = len(results.get("agreements", []))
    disagreements = len(results.get("disagreements", []))
    training_pairs = results.get("new_training_pairs", [])
    log.info(f"  Agreements: {agreements}, Disagreements: {disagreements}")
    log.info(f"  New training pairs: {len(training_pairs)}")
    
    # Step 3: Pipe into FeedbackTrainer
    log.info("Step 3/5: Saving training data...")
    from pipelines.feedback_trainer import FeedbackTrainer
    ft = FeedbackTrainer()
    saved = 0
    for pair in training_pairs:
        msgs = pair.get("messages", [])
        if len(msgs) >= 3:
            ft.create_training_pair(
                question=msgs[1]["content"],
                answer=msgs[2]["content"],
                source=f"sharpen_{pair.get('quality_tier', 'unknown')}",
            )
            saved += 1
            # §BUS: Emit training pair event
            try:
                loop.run_until_complete(bus.emit("training.pair_logged", {
                    "question": msgs[1]["content"][:200],
                    "source": "overnight_sharpen",
                    "quality_tier": pair.get("quality_tier", "unknown"),
                }, source="overnight_sharpen"))
            except Exception:
                pass
    log.info(f"  Saved {saved} training pairs to FeedbackTrainer")
    
    # Step 4: Check fine-tune trigger
    log.info("Step 4/5: Checking fine-tune trigger...")
    from server.training_tools import check_finetune_trigger
    trigger = check_finetune_trigger(
        autolearn_path=ft.training_path,
        threshold=100,
    )
    if trigger.get("trigger"):
        log.info(f"  🔥 FINE-TUNE TRIGGER: {trigger.get('new_pairs', 0)} new pairs — ready for winnie-v{trigger.get('next_version', '?')}")
    else:
        log.info(f"  Not enough data yet ({trigger.get('new_pairs', 0)}/{trigger.get('threshold', 100)})")
    
    # Step 5: Log consensus trend
    log.info("Step 5/5: Checking consensus trend...")
    trend = consensus_tracker.status()
    log.info(f"  Consensus: {trend.get('rolling_consensus', 0):.0%} | Trend: {trend.get('trend', 'unknown')}")
    
    # Save sharpening log
    elapsed = round(time.time() - t0, 1)
    summary = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "questions": len(questions),
        "agreements": agreements,
        "disagreements": disagreements,
        "training_pairs_saved": saved,
        "finetune_trigger": trigger.get("trigger", False),
        "consensus_trend": trend.get("trend", "unknown"),
        "elapsed_s": elapsed,
    }
    
    log_path = ROOT / "data" / "sharpening_log.jsonl"
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with open(log_path, "a") as f:
        f.write(json.dumps(summary) + "\n")
    
    log.info(f"§SHARPEN: Complete in {elapsed}s — {saved} pairs saved, trigger={trigger.get('trigger')}")

    # §BUS: Emit sharpen completed event
    try:
        loop.run_until_complete(bus.emit("training.sharpen_completed", summary, source="overnight_sharpen"))
        loop.close()
    except Exception:
        pass

    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Overnight Sharpening Loop")
    parser.add_argument("--n", type=int, default=50, help="Number of questions")
    parser.add_argument("--dry-run", action="store_true", help="Generate questions only")
    args = parser.parse_args()
    
    result = run_sharpening(n_questions=args.n, dry_run=args.dry_run)
    print(json.dumps(result, indent=2))
