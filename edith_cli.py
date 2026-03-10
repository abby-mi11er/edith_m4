#!/usr/bin/env python3
"""
E.D.I.T.H. CLI — Unified command-line interface
=================================================
Wraps the most commonly used scripts into a single `edith` command.

Usage:
    edith serve              # Start the backend server
    edith index [path]       # Index documents from a path
    edith eval               # Run evaluation suite
    edith doctor             # Run full system diagnostics
    edith backup             # Create a vault backup
    edith train              # Run training pipeline
    edith status             # Show system status

Install:
    pip install -e .         # Registers 'edith' command via pyproject.toml
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys


def cmd_serve(args):
    """Start the FastAPI server."""
    port = args.port or os.environ.get("EDITH_PORT", "5001")
    cmd = [sys.executable, "-m", "uvicorn", "server.main:app",
           "--port", str(port), "--host", "127.0.0.1"]
    if args.reload:
        cmd.append("--reload")
    print(f"Starting E.D.I.T.H. on port {port}...")
    subprocess.run(cmd)


def cmd_index(args):
    """Index documents from a path."""
    from scripts.chroma_index import main as index_main
    sys.argv = ["chroma_index"]
    if args.path:
        sys.argv.extend(["--path", args.path])
    if args.collection:
        sys.argv.extend(["--collection", args.collection])
    index_main()


def cmd_eval(args):
    """Run evaluation suite."""
    subprocess.run([sys.executable, "-m", "pytest", "tests/", "-v"])


def cmd_doctor(args):
    """Run full system diagnostics."""
    try:
        from server.doctor import run_full_diagnostic
        result = run_full_diagnostic()
        for check_name, check_result in result.items():
            status = "✅" if check_result.get("ok") else "❌"
            print(f"  {status} {check_name}: {check_result.get('message', '')}")
    except ImportError:
        print("Doctor module not available. Ensure server/ is in your PYTHONPATH.")
        sys.exit(1)


def cmd_backup(args):
    """Create a vault backup."""
    script = os.path.join(os.path.dirname(__file__), "scripts", "backup.sh")
    if os.path.exists(script):
        subprocess.run(["bash", script])
    else:
        print("Backup script not found at scripts/backup.sh")
        sys.exit(1)


def cmd_train(args):
    """Run training pipeline."""
    try:
        from scripts.run_training_pipeline import main as train_main
        train_main()
    except ImportError:
        print("Training pipeline not available.")
        sys.exit(1)


def cmd_status(args):
    """Show system status."""
    import json
    try:
        import httpx
        port = os.environ.get("EDITH_PORT", "5001")
        r = httpx.get(f"http://127.0.0.1:{port}/api/status", timeout=5)
        data = r.json()
        print(json.dumps(data, indent=2))
    except Exception as e:
        print(f"Server not reachable: {e}")
        print("Is E.D.I.T.H. running? Try: edith serve")


def cmd_smoke(args):
    """Run smoke tests."""
    subprocess.run([sys.executable, "-m", "pytest", "tests/test_smoke.py", "-v"])


def main():
    parser = argparse.ArgumentParser(
        prog="edith",
        description="E.D.I.T.H. — Enhanced Document Intelligence for Thesis & Hypothesis",
    )
    sub = parser.add_subparsers(dest="command")

    # serve
    p_serve = sub.add_parser("serve", help="Start the backend server")
    p_serve.add_argument("--port", type=int, help="Port (default: 5001)")
    p_serve.add_argument("--reload", action="store_true", help="Enable auto-reload")
    p_serve.set_defaults(func=cmd_serve)

    # index
    p_index = sub.add_parser("index", help="Index documents from a path")
    p_index.add_argument("path", nargs="?", help="Directory or file to index")
    p_index.add_argument("--collection", help="ChromaDB collection name")
    p_index.set_defaults(func=cmd_index)

    # eval
    p_eval = sub.add_parser("eval", help="Run evaluation suite")
    p_eval.set_defaults(func=cmd_eval)

    # doctor
    p_doctor = sub.add_parser("doctor", help="Run full system diagnostics")
    p_doctor.set_defaults(func=cmd_doctor)

    # backup
    p_backup = sub.add_parser("backup", help="Create a vault backup")
    p_backup.set_defaults(func=cmd_backup)

    # train
    p_train = sub.add_parser("train", help="Run training pipeline")
    p_train.set_defaults(func=cmd_train)

    # status
    p_status = sub.add_parser("status", help="Show system status")
    p_status.set_defaults(func=cmd_status)

    # smoke
    p_smoke = sub.add_parser("smoke", help="Run smoke tests")
    p_smoke.set_defaults(func=cmd_smoke)

    args = parser.parse_args()
    if not args.command:
        parser.print_help()
        return

    args.func(args)


if __name__ == "__main__":
    main()
