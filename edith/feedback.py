"""
Edith Feedback — Feedback store and eval case management.

Extracts feedback database interactions and eval case generation
from app.py into a testable module.

Usage:
    from edith.feedback import FeedbackStore
    store = FeedbackStore(db_path)
    store.record_event(message, "positive", 1)
"""

from __future__ import annotations

import json
import os
import sqlite3
from datetime import datetime
from pathlib import Path


class FeedbackStore:
    """SQLite-backed feedback event store."""

    DDL = """
    CREATE TABLE IF NOT EXISTS feedback_events (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp       TEXT NOT NULL,
        run_id          TEXT,
        query           TEXT,
        answer_snippet  TEXT,
        feedback_type   TEXT NOT NULL,
        value           INTEGER NOT NULL DEFAULT 0,
        note            TEXT DEFAULT '',
        source_keys     TEXT DEFAULT '',
        retrieval_meta  TEXT DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_feedback_ts ON feedback_events(timestamp);
    CREATE INDEX IF NOT EXISTS idx_feedback_run ON feedback_events(run_id);
    """

    def __init__(self, db_path: Path):
        self.db_path = db_path
        self._ensure_db()

    def _ensure_db(self):
        db_path = self.db_path
        db_path.parent.mkdir(parents=True, exist_ok=True)
        con = sqlite3.connect(str(db_path))
        con.executescript(self.DDL)
        con.close()

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(str(self.db_path))

    def record_event(
        self,
        message: dict,
        feedback_type: str,
        value: int,
        note: str = "",
    ):
        """Record a feedback event."""
        run_id = message.get("run_id", "")
        query = message.get("query", "")[:500]
        answer = (message.get("answer", "") or message.get("content", ""))[:300]
        sources = json.dumps(message.get("source_keys", []))[:1000]
        retrieval = json.dumps(message.get("retrieval_meta", {}))[:1000]

        con = self._connect()
        con.execute(
            """INSERT INTO feedback_events
               (timestamp, run_id, query, answer_snippet, feedback_type, value, note, source_keys, retrieval_meta)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                datetime.utcnow().isoformat() + "Z",
                run_id, query, answer, feedback_type, value, note,
                sources, retrieval,
            ),
        )
        con.commit()
        con.close()

    def load_summary(self, days: int = 60) -> dict:
        """Load feedback summary for the given period."""
        con = self._connect()
        try:
            total = con.execute("SELECT COUNT(*) FROM feedback_events").fetchone()[0]
            positive = con.execute("SELECT COUNT(*) FROM feedback_events WHERE value > 0").fetchone()[0]
            negative = con.execute("SELECT COUNT(*) FROM feedback_events WHERE value < 0").fetchone()[0]
            return {"total": total, "positive": positive, "negative": negative}
        except Exception:
            return {"total": 0, "positive": 0, "negative": 0}
        finally:
            con.close()

    def load_positive_run_ids(self) -> set[str]:
        """Return set of run_ids with positive feedback."""
        con = self._connect()
        try:
            rows = con.execute(
                "SELECT DISTINCT run_id FROM feedback_events WHERE value > 0 AND run_id != ''"
            ).fetchall()
            return {r[0] for r in rows}
        except Exception:
            return set()
        finally:
            con.close()

    def export_failures(self, limit: int = 30) -> list[dict]:
        """Export negative feedback events for eval case generation."""
        con = self._connect()
        try:
            rows = con.execute(
                """SELECT query, answer_snippet, source_keys, timestamp
                   FROM feedback_events WHERE value < 0
                   ORDER BY timestamp DESC LIMIT ?""",
                (limit,),
            ).fetchall()
            return [
                {"query": r[0], "answer": r[1], "sources": r[2], "timestamp": r[3]}
                for r in rows
            ]
        except Exception:
            return []
        finally:
            con.close()
