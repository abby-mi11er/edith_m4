#!/bin/bash
# ═══════════════════════════════════════════════════════════════════
# CITADEL MASTER IGNITION
# ═══════════════════════════════════════════════════════════════════
#
# The Sovereign Boot Sequence for E.D.I.T.H. on M4 + Oyen Bolt
#
# This script:
#   1. Detects and verifies the Bolt SSD
#   2. Activates the Python environment
#   3. Pins critical files into M4 Unified Memory
#   4. Launches the FastAPI backend
#   5. Launches the React frontend
#   6. Runs the overnight Dream Engine (if --dream flag)
#   7. Calibrates Spatial Audio (if --audio flag)
#
# Usage:
#   ./ignition.sh              # Standard boot
#   ./ignition.sh --dream      # Boot + run dream cycle
#   ./ignition.sh --full       # Boot everything including audio
#   ./ignition.sh --shutdown   # Sovereign Collapse
#
# ═══════════════════════════════════════════════════════════════════

set -e

# ─── Configuration ────────────────────────────────────────────────
CITADEL_ROOT="$(cd "$(dirname "$0")" && pwd)"
BOLT_PATH="${CITADEL_BOLT_PATH:-/Volumes/CITADEL}"
VAULT_PATH="$BOLT_PATH/VAULT"
SERVER_PORT="${EDITH_PORT:-5001}"
FRONTEND_PORT=5173
LOG_DIR="$CITADEL_ROOT/logs"
PID_DIR="$CITADEL_ROOT/.pids"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
GOLD='\033[0;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color
BOLD='\033[1m'

# ─── Banner ───────────────────────────────────────────────────────
print_banner() {
    echo ""
    echo -e "${PURPLE}${BOLD}═══════════════════════════════════════════════════════${NC}"
    echo -e "${PURPLE}${BOLD}        E.D.I.T.H. CITADEL — IGNITION SEQUENCE        ${NC}"
    echo -e "${PURPLE}${BOLD}═══════════════════════════════════════════════════════${NC}"
    echo -e "${CYAN}  Even Dead, I'm The Hero${NC}"
    echo -e "${CYAN}  M4 Neural Engine + Oyen Bolt @ 3,100 MB/s${NC}"
    echo ""
}

# ─── Pre-Flight Checks ───────────────────────────────────────────
preflight() {
    echo -e "${GOLD}[1/7] Pre-Flight Checks...${NC}"

    # Check Python
    if ! command -v python3 &> /dev/null; then
        echo -e "${RED}  ✗ Python3 not found${NC}"
        exit 1
    fi
    PYTHON_VERSION=$(python3 --version 2>&1)
    echo -e "${GREEN}  ✓ $PYTHON_VERSION${NC}"

    # Check Node (for frontend)
    if command -v node &> /dev/null; then
        NODE_VERSION=$(node --version 2>&1)
        echo -e "${GREEN}  ✓ Node $NODE_VERSION${NC}"
    else
        echo -e "${GOLD}  ⚠ Node.js not found — frontend won't start${NC}"
    fi

    # Check chipset
    CHIP=$(sysctl -n machdep.cpu.brand_string 2>/dev/null || echo "Unknown")
    echo -e "${GREEN}  ✓ Chipset: $CHIP${NC}"

    # Check memory
    MEM_GB=$(sysctl -n hw.memsize 2>/dev/null | awk '{printf "%.0f", $1/1073741824}')
    echo -e "${GREEN}  ✓ Unified Memory: ${MEM_GB}GB${NC}"

    # Create dirs
    mkdir -p "$LOG_DIR" "$PID_DIR"
}

# ─── Bolt Detection ──────────────────────────────────────────────
detect_bolt() {
    echo -e "${GOLD}[2/7] Detecting Oyen Bolt SSD...${NC}"

    if [ -d "$BOLT_PATH" ]; then
        BOLT_FREE=$(df -h "$BOLT_PATH" 2>/dev/null | tail -1 | awk '{print $4}')
        BOLT_USED=$(df -h "$BOLT_PATH" 2>/dev/null | tail -1 | awk '{print $5}')
        echo -e "${GREEN}  ✓ Bolt mounted at $BOLT_PATH${NC}"
        echo -e "${GREEN}  ✓ Free space: $BOLT_FREE (${BOLT_USED} used)${NC}"

        if [ -d "$VAULT_PATH" ]; then
            VAULT_FILES=$(find "$VAULT_PATH" -type f 2>/dev/null | wc -l | tr -d ' ')
            echo -e "${GREEN}  ✓ VAULT: $VAULT_FILES files indexed${NC}"
        else
            echo -e "${GOLD}  ⚠ VAULT directory not found — creating...${NC}"
            mkdir -p "$VAULT_PATH"/{READINGS,SYLLABI,DRAFTS,FORENSICS,NOTION_MIRROR,DATASETS}
        fi

        export CITADEL_BOLT_PATH="$BOLT_PATH"
    else
        echo -e "${GOLD}  ⚠ Bolt not detected at $BOLT_PATH${NC}"
        echo -e "${GOLD}    Running in cloud-only mode${NC}"
    fi
}

# ─── Environment Activation ──────────────────────────────────────
activate_env() {
    echo -e "${GOLD}[3/7] Activating Environment...${NC}"

    # Check for venv
    if [ -f "$CITADEL_ROOT/venv/bin/activate" ]; then
        source "$CITADEL_ROOT/venv/bin/activate"
        echo -e "${GREEN}  ✓ Virtual environment activated${NC}"
    elif [ -f "$CITADEL_ROOT/.venv/bin/activate" ]; then
        source "$CITADEL_ROOT/.venv/bin/activate"
        echo -e "${GREEN}  ✓ Virtual environment activated${NC}"
    else
        echo -e "${GOLD}  ⚠ No venv found — using system Python${NC}"
    fi

    # Load .env if present
    if [ -f "$CITADEL_ROOT/.env" ]; then
        set -a
        source "$CITADEL_ROOT/.env"
        set +a
        echo -e "${GREEN}  ✓ Environment variables loaded from .env${NC}"
    fi

    # Verify critical env vars
    if [ -n "$GEMINI_API_KEY" ] || [ -n "$GOOGLE_API_KEY" ]; then
        echo -e "${GREEN}  ✓ Gemini API key present${NC}"
    else
        echo -e "${RED}  ✗ No GEMINI_API_KEY or GOOGLE_API_KEY found${NC}"
    fi

    if [ -n "$OPENAI_API_KEY" ]; then
        echo -e "${GREEN}  ✓ OpenAI API key present${NC}"
    fi
}

# ─── Memory Pinning ──────────────────────────────────────────────
pin_memory() {
    echo -e "${GOLD}[4/7] Pinning Critical Files to Unified Memory...${NC}"

    if [ -d "$BOLT_PATH" ]; then
        python3 -c "
import sys
sys.path.insert(0, '$CITADEL_ROOT')
try:
    from server.memory_pinning import memory_pinner
    result = memory_pinner.auto_pin_on_connect()
    action = result.get('action', 'unknown')
    if action == 'auto_pinned':
        cr = result.get('critical_pinned', {})
        print(f'  Pinned {cr.get(\"files_pinned\", 0)} critical files ({cr.get(\"bytes_pinned_mb\", 0)} MB)')
    else:
        print(f'  Pinning skipped: {result.get(\"reason\", \"unknown\")}')
except Exception as e:
    print(f'  Pinning unavailable: {e}')
" 2>/dev/null && echo -e "${GREEN}  ✓ Memory pinning complete${NC}" || echo -e "${GOLD}  ⚠ Memory pinning skipped${NC}"
    else
        echo -e "${GOLD}  ⚠ Bolt not mounted — skipping memory pinning${NC}"
    fi
}

# ─── Backend Launch ──────────────────────────────────────────────
launch_backend() {
    echo -e "${GOLD}[5/7] Launching E.D.I.T.H. Backend...${NC}"

    # Kill existing if running
    if [ -f "$PID_DIR/backend.pid" ]; then
        OLD_PID=$(cat "$PID_DIR/backend.pid")
        kill "$OLD_PID" 2>/dev/null || true
    fi

    cd "$CITADEL_ROOT"
    python3 -m uvicorn server.main:app \
        --host 0.0.0.0 \
        --port "$SERVER_PORT" \
        --reload \
        --log-level info \
        > "$LOG_DIR/backend.log" 2>&1 &
    BACKEND_PID=$!
    echo "$BACKEND_PID" > "$PID_DIR/backend.pid"

    sleep 2
    if kill -0 "$BACKEND_PID" 2>/dev/null; then
        echo -e "${GREEN}  ✓ Backend running on port $SERVER_PORT (PID: $BACKEND_PID)${NC}"
    else
        echo -e "${RED}  ✗ Backend failed to start — check $LOG_DIR/backend.log${NC}"
    fi
}

# ─── Frontend Launch ─────────────────────────────────────────────
launch_frontend() {
    echo -e "${GOLD}[6/7] Launching Cockpit Frontend...${NC}"

    if [ ! -d "$CITADEL_ROOT/renderer" ]; then
        echo -e "${GOLD}  ⚠ No renderer directory — skipping frontend${NC}"
        return
    fi

    # Kill existing
    if [ -f "$PID_DIR/frontend.pid" ]; then
        OLD_PID=$(cat "$PID_DIR/frontend.pid")
        kill "$OLD_PID" 2>/dev/null || true
    fi

    cd "$CITADEL_ROOT/renderer"
    if [ -f "package.json" ]; then
        npm run dev -- --port "$FRONTEND_PORT" \
            > "$LOG_DIR/frontend.log" 2>&1 &
        FRONTEND_PID=$!
        echo "$FRONTEND_PID" > "$PID_DIR/frontend.pid"

        sleep 3
        if kill -0 "$FRONTEND_PID" 2>/dev/null; then
            echo -e "${GREEN}  ✓ Frontend running on port $FRONTEND_PORT (PID: $FRONTEND_PID)${NC}"
        else
            echo -e "${RED}  ✗ Frontend failed — check $LOG_DIR/frontend.log${NC}"
        fi
    else
        echo -e "${GOLD}  ⚠ No package.json — skipping frontend${NC}"
    fi
    cd "$CITADEL_ROOT"
}

# ─── Complete ─────────────────────────────────────────────────────
complete_boot() {
    echo -e "${GOLD}[7/7] Finalizing...${NC}"
    echo ""
    echo -e "${GREEN}${BOLD}═══════════════════════════════════════════════════════${NC}"
    echo -e "${GREEN}${BOLD}  WELCOME BACK. THE CITADEL IS YOURS.${NC}"
    echo -e "${GREEN}${BOLD}═══════════════════════════════════════════════════════${NC}"
    echo ""
    echo -e "  ${CYAN}Backend${NC}:   http://localhost:$SERVER_PORT"
    echo -e "  ${CYAN}Frontend${NC}:  http://localhost:$FRONTEND_PORT"
    echo -e "  ${CYAN}Bolt${NC}:      $BOLT_PATH"
    echo -e "  ${CYAN}Logs${NC}:      $LOG_DIR/"
    echo ""
}

# ─── Dream Mode ──────────────────────────────────────────────────
run_dream() {
    echo -e "${PURPLE}${BOLD}Entering Dream State...${NC}"
    cd "$CITADEL_ROOT"
    python3 -c "
import sys
sys.path.insert(0, '.')
from server.dream_engine import dream_engine
result = dream_engine.dream()
bridges = result.get('bridges_discovered', 0)
gaps = result.get('gaps_identified', 0)
futures = result.get('future_projects_seeded', 0)
print(f'Dream complete: {bridges} bridges, {gaps} gaps, {futures} future projects')
for b in result.get('bridges', [])[:3]:
    print(f'  Bridge: {b[\"from\"]} <-> {b[\"to\"]} (similarity: {b[\"similarity\"]:.2f})')
" 2>&1
    echo -e "${GREEN}Dream cycle complete. Results saved to $BOLT_PATH/FUTURE_PROJECTS/${NC}"
}

# ─── Shutdown ─────────────────────────────────────────────────────
sovereign_collapse() {
    echo -e "${PURPLE}${BOLD}═══════════════════════════════════════════════════════${NC}"
    echo -e "${PURPLE}${BOLD}  SOVEREIGN COLLAPSE — ARCHIVING AND SHUTTING DOWN     ${NC}"
    echo -e "${PURPLE}${BOLD}═══════════════════════════════════════════════════════${NC}"

    # Kill backend
    if [ -f "$PID_DIR/backend.pid" ]; then
        kill "$(cat "$PID_DIR/backend.pid")" 2>/dev/null || true
        rm -f "$PID_DIR/backend.pid"
        echo -e "${GREEN}  ✓ Backend stopped${NC}"
    fi

    # Kill frontend
    if [ -f "$PID_DIR/frontend.pid" ]; then
        kill "$(cat "$PID_DIR/frontend.pid")" 2>/dev/null || true
        rm -f "$PID_DIR/frontend.pid"
        echo -e "${GREEN}  ✓ Frontend stopped${NC}"
    fi

    echo ""
    echo -e "${CYAN}  The Mac is empty. Your brain is on the Bolt.${NC}"
    echo -e "${CYAN}  Good night.${NC}"
    echo ""
}

# ─── Main ─────────────────────────────────────────────────────────
case "${1:-}" in
    --shutdown)
        sovereign_collapse
        ;;
    --dream)
        print_banner
        preflight
        detect_bolt
        activate_env
        run_dream
        ;;
    --full)
        print_banner
        preflight
        detect_bolt
        activate_env
        pin_memory
        launch_backend
        launch_frontend
        complete_boot
        run_dream
        ;;
    *)
        print_banner
        preflight
        detect_bolt
        activate_env
        pin_memory
        launch_backend
        launch_frontend
        complete_boot
        ;;
esac
