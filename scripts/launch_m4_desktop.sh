#!/bin/bash
set -euo pipefail

# M4-safe launcher: always targets Edith_M4, never Edith_M2.
M4_ROOT="${EDITH_DATA_ROOT:-.}"
M4_ENV="$M4_ROOT/.env"
M4_ELECTRON_DIR="$M4_ROOT/electron"
M4_BACKEND_LOG="$M4_ROOT/logs/m4_backend.log"
M4_BACKEND_PID="$M4_ROOT/.edith_backend_m4.pid"

if [[ ! -d "$M4_ROOT" ]]; then
  echo "M4 root not found: $M4_ROOT"
  exit 1
fi
if [[ ! -f "$M4_ENV" ]]; then
  echo "Missing .env at $M4_ENV"
  exit 1
fi
if [[ ! -d "$M4_ELECTRON_DIR" ]]; then
  echo "Missing electron directory at $M4_ELECTRON_DIR"
  exit 1
fi

mkdir -p "$M4_ROOT/logs"

export EDITH_DATA_ROOT="$M4_ROOT"
export EDITH_CHROMA_DIR="$M4_ROOT/ChromaDB"
export EDITH_CHROMA_COLLECTION="${EDITH_CHROMA_COLLECTION:-edith_docs_pdf}"
export EDITH_CHROMA_COLLECTION_STRICT="${EDITH_CHROMA_COLLECTION_STRICT:-true}"
export EDITH_DOTENV_PATH="$M4_ENV"
export EDITH_PORT="${EDITH_PORT:-8014}"
export EDITH_BACKEND_URL="http://127.0.0.1:${EDITH_PORT}"
export EDITH_VITE_ORIGIN="${EDITH_VITE_ORIGIN:-http://127.0.0.1:5173}"
export EDITH_APP_DATA_DIR="${EDITH_APP_DATA_DIR:-$HOME/Library/Application Support/Edith_M4}"
export EDITH_USER_DATA_DIR="${EDITH_USER_DATA_DIR:-$HOME/Library/Application Support/Edith_M4}"
export EDITH_SESSION_DATA_DIR="${EDITH_SESSION_DATA_DIR:-$HOME/Library/Application Support/Edith_M4/SessionData}"

if [[ ! -d "$EDITH_CHROMA_DIR" ]]; then
  echo "Shared Chroma directory missing: $EDITH_CHROMA_DIR"
  exit 1
fi
if [[ ! -f "$EDITH_CHROMA_DIR/chroma.sqlite3" ]]; then
  echo "Shared Chroma sqlite missing: $EDITH_CHROMA_DIR/chroma.sqlite3"
  echo "Refusing to launch without the indexed database."
  exit 1
fi

echo "Launching E.D.I.T.H. in M4 mode"
echo "  root: $M4_ROOT"
echo "  port: $EDITH_PORT"
echo "  chroma: $EDITH_CHROMA_DIR"
echo "  collection: $EDITH_CHROMA_COLLECTION (strict=$EDITH_CHROMA_COLLECTION_STRICT)"
echo "  app data: $EDITH_APP_DATA_DIR"

if [[ "${EDITH_DRY_RUN:-false}" == "true" ]]; then
  echo "Dry run complete. Skipping backend/electron launch."
  exit 0
fi

if curl -fsS "http://127.0.0.1:${EDITH_PORT}/api/status" >/dev/null 2>&1; then
  echo "Backend already healthy on :$EDITH_PORT"
else
  echo "Starting backend..."
  (
    cd "$M4_ROOT"
    python3 desktop_launcher.py >>"$M4_BACKEND_LOG" 2>&1
  ) &
  echo $! > "$M4_BACKEND_PID"

  READY=0
  for _ in $(seq 1 120); do
    if curl -fsS "http://127.0.0.1:${EDITH_PORT}/api/status" >/dev/null 2>&1; then
      READY=1
      break
    fi
    sleep 1
  done
  if [[ "$READY" -ne 1 ]]; then
    echo "Backend did not become healthy. Check: $M4_BACKEND_LOG"
    exit 1
  fi
  echo "Backend healthy."
fi

echo "Starting Electron..."
cd "$M4_ELECTRON_DIR"
npm run dev
