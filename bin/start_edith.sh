#!/bin/bash
cd "$(dirname "$0")"

# Ensure venv exists
if [ ! -d ".venv" ]; then
  echo "Creating virtual environment..."
  python3 -m venv .venv
fi

source .venv/bin/activate

# Auto-install deps if missing (lightweight check)
if ! python3 -c "import fastapi, chromadb, google.genai" 2>/dev/null; then
    echo "Installing dependencies..."
    pip install -r requirements.txt
fi

PORT="${EDITH_PORT:-8001}"

echo "Starting E.D.I.T.H. on http://127.0.0.1:${PORT} ..."
echo "Keys: Loaded from .env (Local)"
echo "Data: Loading from Edith Drive..."
sleep 1

# Open browser after a short delay
(sleep 2 && open "http://127.0.0.1:${PORT}" 2>/dev/null || true) &

python3 -m uvicorn server.main:app --host 127.0.0.1 --port "${PORT}"
