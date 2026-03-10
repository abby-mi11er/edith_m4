#!/usr/bin/env python3
"""
Mount Watcher — Ghost Protocol
================================
Background daemon that monitors the Bolt drive connection.
If the Bolt is pulled while E.D.I.T.H. is running:

  1. RAM purge — wipe all decrypted keys from memory
  2. Kill API tunnels — revoke all active sessions
  3. Lock the Mac — invoke screensaver lock
  4. Halt backend — graceful FastAPI shutdown

Usage:
    python scripts/mount_watcher.py           # foreground
    python scripts/mount_watcher.py --daemon   # background daemon

The watcher checks at ~100Hz (every 10ms) for drive disconnection.
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

log = logging.getLogger("edith.mount_watcher")

# ── Configuration ──────────────────────────────────────────────────
BOLT_VOLUME = os.environ.get("EDITH_BOLT_VOLUME", "${EDITH_DATA_ROOT:-.}")
ANCHOR_FILE = ".edith_anchor"
CHECK_INTERVAL = 0.01  # 100Hz — 10ms between checks
GRACE_PERIOD = 0.5     # 500ms grace before triggering (prevents false alerts)
PID_FILE = Path.home() / ".edith_mount_watcher.pid"
LOG_FILE = Path.home() / ".edith_mount_watcher.log"

# ── State ──────────────────────────────────────────────────────────
_running = True
_bolt_connected = False
_disconnect_time: float | None = None


def _is_bolt_connected() -> bool:
    """Check if the Bolt drive is mounted and has a valid anchor."""
    anchor = Path(BOLT_VOLUME) / ANCHOR_FILE
    return anchor.exists()


def _ram_purge():
    """Wipe sensitive data from process memory."""
    log.critical("§GHOST: RAM PURGE — wiping decrypted keys")

    # Clear all E.D.I.T.H. environment variables
    sensitive_keys = [
        "ANTHROPIC_API_KEY", "NYT_API_KEY", "NOTION_TOKEN",
        "MENDELEY_CLIENT_SECRET", "MATHPIX_APP_KEY",
        "OPENALEX_API_KEY", "GOOGLE_API_KEY", "OPENAI_API_KEY",
        "EDITH_DATA_ROOT", "CHROMA_DB_PATH", "STATA_DATA",
    ]
    for key in sensitive_keys:
        if key in os.environ:
            os.environ[key] = "PURGED"
            del os.environ[key]

    log.critical("§GHOST: Environment purged")


def _kill_api_tunnels():
    """Revoke all active API sessions."""
    log.critical("§GHOST: Killing API tunnels")

    # Kill any running uvicorn/FastAPI processes
    try:
        subprocess.run(
            ["pkill", "-f", "uvicorn.*server.main"],
            capture_output=True, timeout=3
        )
    except Exception:
        pass

    # Invalidate session lock
    session_lock = Path(BOLT_VOLUME) / ".edith_session.lock"
    try:
        if session_lock.exists():
            session_lock.unlink()
    except Exception:
        pass  # Drive already gone

    log.critical("§GHOST: API tunnels killed")


def _lock_screen():
    """Lock the Mac screen immediately."""
    log.critical("§GHOST: Locking screen")
    try:
        # pmset displaysleepnow locks the screen
        subprocess.run(
            ["/usr/bin/pmset", "displaysleepnow"],
            capture_output=True, timeout=2
        )
    except Exception:
        try:
            # Fallback: use osascript
            subprocess.run(
                ["osascript", "-e",
                 'tell application "System Events" to keystroke "q" using {command down, control down}'],
                capture_output=True, timeout=2
            )
        except Exception:
            pass


def _halt_backend():
    """Signal the FastAPI backend to shut down gracefully."""
    log.critical("§GHOST: Halting backend")

    # Try graceful shutdown via API
    try:
        import urllib.request
        urllib.request.urlopen(
            "http://localhost:8000/api/system/shutdown",
            timeout=1
        )
    except Exception:
        pass

    # Force kill uvicorn
    try:
        subprocess.run(
            ["pkill", "-9", "-f", "uvicorn"],
            capture_output=True, timeout=2
        )
    except Exception:
        pass


def _ghost_protocol():
    """Execute the full Ghost Protocol sequence."""
    log.critical("=" * 60)
    log.critical("§GHOST PROTOCOL ACTIVATED — BOLT DISCONNECTED")
    log.critical("=" * 60)

    _ram_purge()
    _kill_api_tunnels()
    _halt_backend()
    _lock_screen()

    log.critical("§GHOST: Protocol complete. System secured.")


def _on_bolt_connected():
    """Handle Bolt reconnection."""
    global _bolt_connected
    _bolt_connected = True
    log.info(f"§MOUNT: Bolt connected at {BOLT_VOLUME}")

    # Read anchor
    try:
        anchor = Path(BOLT_VOLUME) / ANCHOR_FILE
        data = json.loads(anchor.read_text())
        log.info(f"§MOUNT: Soul ID {data.get('soul_id', 'unknown')[:8]}")
    except Exception:
        log.warning("§MOUNT: Could not read anchor file")


def _on_bolt_disconnected():
    """Handle Bolt disconnection with grace period."""
    global _bolt_connected, _disconnect_time

    if _disconnect_time is None:
        _disconnect_time = time.monotonic()
        log.warning("§MOUNT: Bolt disconnect detected — grace period started")
        return

    elapsed = time.monotonic() - _disconnect_time
    if elapsed >= GRACE_PERIOD:
        _bolt_connected = False
        _disconnect_time = None
        _ghost_protocol()


def _write_pid():
    """Write PID file for daemon management."""
    PID_FILE.write_text(str(os.getpid()))


def _cleanup_pid(*_):
    """Remove PID file on exit."""
    global _running
    _running = False
    try:
        PID_FILE.unlink(missing_ok=True)
    except Exception:
        pass


def watch():
    """Main watch loop — runs at 100Hz."""
    global _bolt_connected, _disconnect_time, _running

    _write_pid()
    signal.signal(signal.SIGTERM, _cleanup_pid)
    signal.signal(signal.SIGINT, _cleanup_pid)

    log.info(f"§MOUNT: Watcher started (PID {os.getpid()})")
    log.info(f"§MOUNT: Monitoring {BOLT_VOLUME}")
    log.info(f"§MOUNT: Check interval: {CHECK_INTERVAL * 1000:.0f}ms")

    # Initial state
    _bolt_connected = _is_bolt_connected()
    if _bolt_connected:
        _on_bolt_connected()
    else:
        log.info("§MOUNT: Bolt not currently connected — waiting...")

    while _running:
        connected = _is_bolt_connected()

        if connected and not _bolt_connected:
            # Bolt just connected
            _disconnect_time = None
            _on_bolt_connected()
        elif not connected and _bolt_connected:
            # Bolt disconnected (or disconnecting)
            _on_bolt_disconnected()
        elif not connected and _disconnect_time is not None:
            # Still disconnected, check grace period
            _on_bolt_disconnected()

        time.sleep(CHECK_INTERVAL)

    log.info("§MOUNT: Watcher stopped")


def main():
    global BOLT_VOLUME

    parser = argparse.ArgumentParser(description="E.D.I.T.H. Mount Watcher — Ghost Protocol")
    parser.add_argument("--daemon", action="store_true", help="Run as background daemon")
    parser.add_argument("--stop", action="store_true", help="Stop running daemon")
    parser.add_argument("--status", action="store_true", help="Check daemon status")
    parser.add_argument("--bolt", default=BOLT_VOLUME, help="Bolt drive path")
    args = parser.parse_args()

    BOLT_VOLUME = args.bolt

    if args.status:
        if PID_FILE.exists():
            pid = int(PID_FILE.read_text().strip())
            try:
                os.kill(pid, 0)
                print(f"§MOUNT: Watcher running (PID {pid})")
                return 0
            except ProcessLookupError:
                PID_FILE.unlink(missing_ok=True)
        print("§MOUNT: Watcher not running")
        return 1

    if args.stop:
        if PID_FILE.exists():
            pid = int(PID_FILE.read_text().strip())
            try:
                os.kill(pid, signal.SIGTERM)
                print(f"§MOUNT: Stopped watcher (PID {pid})")
                PID_FILE.unlink(missing_ok=True)
                return 0
            except ProcessLookupError:
                PID_FILE.unlink(missing_ok=True)
        print("§MOUNT: No watcher running")
        return 1

    # Setup logging
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(message)s",
        datefmt="%H:%M:%S",
        handlers=[
            logging.StreamHandler(),
            logging.FileHandler(str(LOG_FILE)),
        ] if not args.daemon else [
            logging.FileHandler(str(LOG_FILE)),
        ]
    )

    if args.daemon:
        # Daemonize
        pid = os.fork()
        if pid > 0:
            print(f"§MOUNT: Watcher daemonized (PID {pid})")
            return 0
        os.setsid()
        # Redirect stdio
        sys.stdin = open(os.devnull, 'r')
        sys.stdout = open(str(LOG_FILE), 'a')
        sys.stderr = open(str(LOG_FILE), 'a')

    watch()
    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
