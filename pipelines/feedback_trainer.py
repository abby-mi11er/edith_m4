#!/usr/bin/env python3
"""
Feedback Training Loop — Learn From Your Corrections
=====================================================
When you thumbs-down an answer or correct Winnie, this module captures
the correction as training data for the next fine-tuning round.

Improvements implemented:
- Training #5: Feedback loop training
- Training #1: Syllabus-grounded training
- Training #7: Writing style training  
- Training #9: Office hours FAQ training
"""

import json
import time
import hashlib
from pathlib import Path
from typing import Optional


class FeedbackTrainer:
    """Captures feedback and corrections as training data."""

    def __init__(self, store_dir: Path = None):
        self.store_dir = Path(store_dir or "data/feedback_training")
        self.store_dir.mkdir(parents=True, exist_ok=True)
        self.feedback_path = self.store_dir / "feedback_log.jsonl"
        self.training_path = self.store_dir / "training_pairs.jsonl"

    def log_thumbs_down(self, question: str, bad_answer: str,
                         correction: str = "", reason: str = ""):
        """Log a thumbs-down with optional correction."""
        entry = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "type": "thumbs_down",
            "question": question,
            "bad_answer": bad_answer[:2000],
            "correction": correction,
            "reason": reason,
            "id": hashlib.sha256(f"{question}{time.time()}".encode()).hexdigest()[:12],
        }
        with open(self.feedback_path, "a") as f:
            f.write(json.dumps(entry) + "\n")

        # If correction provided, create training pair
        if correction:
            self.create_training_pair(question, correction, source="correction")

    def log_thumbs_up(self, question: str, good_answer: str):
        """Log a thumbs-up — good answers become positive training examples."""
        entry = {
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "type": "thumbs_up",
            "question": question,
            "good_answer": good_answer[:2000],
        }
        with open(self.feedback_path, "a") as f:
            f.write(json.dumps(entry) + "\n")

        # Good answers are also training data
        self.create_training_pair(question, good_answer, source="approved")

    def create_training_pair(self, question: str, answer: str,
                              source: str = "feedback", system: str = ""):
        """Create a training pair in OpenAI fine-tuning format."""
        from server.prompts import SYSTEM_PROMPT
        pair = {
            "messages": [
                {"role": "system", "content": system or SYSTEM_PROMPT},
                {"role": "user", "content": question},
                {"role": "assistant", "content": answer},
            ],
            "source": source,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        with open(self.training_path, "a") as f:
            f.write(json.dumps(pair) + "\n")

    def generate_from_syllabus(self, syllabus_text: str) -> list:
        """Generate Q&A training pairs from a course syllabus.
        
        Extracts readings, topics, and generates questions a student
        might ask about each week's material.
        """
        import re
        pairs = []
        
        # Extract week/topic blocks
        blocks = re.split(r'(?:Week|Module|Session|Class)\s*\d+', syllabus_text, flags=re.IGNORECASE)
        
        for block in blocks:
            if len(block.strip()) < 50:
                continue
            
            # Extract topic
            lines = block.strip().split('\n')
            topic = lines[0].strip(':- ').strip() if lines else "Unknown"
            
            # Extract readings
            readings = []
            for line in lines:
                if any(kw in line.lower() for kw in ['read', 'chapter', 'pp.', 'pages', 'article']):
                    readings.append(line.strip())
            
            # Generate Q&A pairs
            if topic and len(topic) > 5:
                pairs.append({
                    "question": f"What are the key concepts and debates in {topic}?",
                    "topic": topic,
                    "readings": readings[:5],
                })
                pairs.append({
                    "question": f"How would you explain {topic} to a graduate student?",
                    "topic": topic,
                    "readings": readings[:5],
                })
                if readings:
                    pairs.append({
                        "question": f"Summarize the main arguments from this week's readings on {topic}.",
                        "topic": topic,
                        "readings": readings[:5],
                    })
        
        return pairs

    def generate_from_faq(self, faqs: list[dict]) -> None:
        """Import office hours FAQ pairs as training data.
        
        faqs: [{"question": "...", "answer": "..."}]
        """
        for faq in faqs:
            self.create_training_pair(
                faq["question"],
                faq["answer"],
                source="office_hours_faq"
            )

    def export_for_finetuning(self, output_path: Path = None) -> Path:
        """Export all training pairs in OpenAI fine-tuning format."""
        output = output_path or self.store_dir / "finetuning_data.jsonl"
        
        pairs = []
        if self.training_path.exists():
            with open(self.training_path) as f:
                for line in f:
                    try:
                        pairs.append(json.loads(line))
                    except json.JSONDecodeError:
                        continue
        
        # Write OpenAI format
        with open(output, "w") as f:
            for pair in pairs:
                f.write(json.dumps({"messages": pair["messages"]}) + "\n")
        
        return output

    def stats(self) -> dict:
        """Return feedback statistics."""
        feedback_count = 0
        thumbs_up = 0
        thumbs_down = 0
        
        if self.feedback_path.exists():
            with open(self.feedback_path) as f:
                for line in f:
                    try:
                        entry = json.loads(line)
                        feedback_count += 1
                        if entry.get("type") == "thumbs_up":
                            thumbs_up += 1
                        elif entry.get("type") == "thumbs_down":
                            thumbs_down += 1
                    except json.JSONDecodeError:
                        continue
        
        training_count = 0
        if self.training_path.exists():
            with open(self.training_path) as f:
                training_count = sum(1 for _ in f)
        
        return {
            "total_feedback": feedback_count,
            "thumbs_up": thumbs_up,
            "thumbs_down": thumbs_down,
            "training_pairs": training_count,
        }
