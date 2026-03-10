#!/bin/bash
# ════════════════════════════════════════════════════════════════
# E.D.I.T.H. — One-Click Setup
# ════════════════════════════════════════════════════════════════
set -e

echo ""
echo "  ╔═══════════════════════════════════════╗"
echo "  ║  E.D.I.T.H. Setup                    ║"
echo "  ╚═══════════════════════════════════════╝"
echo ""

# ── 1. Python venv ──────────────────────────────────────────
if [ ! -d ".venv" ]; then
    echo "→ Creating Python virtual environment..."
    python3 -m venv .venv
else
    echo "→ Python venv already exists"
fi
source .venv/bin/activate
echo "  Python: $(python3 --version)"

# ── 2. Python dependencies ──────────────────────────────────
echo "→ Installing Python dependencies..."
pip install -q --upgrade pip
pip install -q -r requirements.txt

# ── 3. Node dependencies ────────────────────────────────────
echo "→ Installing Node dependencies..."
if ! command -v node &>/dev/null; then
    echo "  ⚠ Node.js not found. Install from https://nodejs.org"
    exit 1
fi
echo "  Node: $(node --version)"
(cd renderer && npm install --silent)
(cd electron && npm install --silent)

# ── 4. Environment file ─────────────────────────────────────
if [ ! -f ".env" ]; then
    cp .env.example .env
    echo "→ Created .env from .env.example"
    echo "  ⚠ Edit .env to add your API keys before running"
else
    echo "→ .env already exists"
fi

# ── 5. Build frontend ───────────────────────────────────────
echo "→ Building frontend..."
(cd renderer && npx vite build --mode production 2>/dev/null)

echo ""
echo "  ✓ Setup complete!"
echo ""
echo "  Next steps:"
echo "    1. Edit .env with your API keys (at minimum OPENAI_API_KEY)"
echo "    2. Run:  python3 desktop_launcher.py"
echo "       Or:   make desktop"
echo ""
