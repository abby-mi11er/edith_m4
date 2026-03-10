#!/bin/bash
# rehome_venv.sh — Fix Python venv paths when switching between machines
# ======================================================================
# Python venvs hardcode absolute paths in pyvenv.cfg and bin/python.
# When you move the drive from M2 laptop → M4 desktop (different username
# or Python install path), the venv breaks.
#
# This script detects the current machine's Python and rewrites the paths.
# Safe to run repeatedly — it's idempotent.
#
# Usage:
#   bash scripts/rehome_venv.sh .venv
#   bash scripts/rehome_venv.sh /Volumes/YourDrive/edith/.venv

set -euo pipefail

VENV_DIR="${1:-.venv}"

if [ ! -d "$VENV_DIR" ]; then
    echo "rehome: venv not found at $VENV_DIR — skipping"
    exit 0
fi

PYVENV_CFG="$VENV_DIR/pyvenv.cfg"
if [ ! -f "$PYVENV_CFG" ]; then
    echo "rehome: pyvenv.cfg not found — not a valid venv"
    exit 1
fi

# Find the current machine's Python 3
CURRENT_PYTHON=$(python3 -c "import sys; print(sys.executable)" 2>/dev/null || which python3)
if [ -z "$CURRENT_PYTHON" ]; then
    echo "rehome: python3 not found on this machine"
    exit 1
fi

CURRENT_HOME=$(dirname "$CURRENT_PYTHON")
CURRENT_VERSION=$(python3 -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")

# Read the old home path from pyvenv.cfg
OLD_HOME=$(grep "^home = " "$PYVENV_CFG" | sed 's/^home = //')

if [ "$OLD_HOME" = "$CURRENT_HOME" ]; then
    echo "rehome: venv already homed to this machine ($CURRENT_HOME)"
    exit 0
fi

echo "rehome: Re-homing venv from '$OLD_HOME' → '$CURRENT_HOME'"

# 1. Fix pyvenv.cfg
sed -i '' "s|^home = .*|home = $CURRENT_HOME|" "$PYVENV_CFG"

# Also fix the executable line if present
if grep -q "^executable = " "$PYVENV_CFG"; then
    sed -i '' "s|^executable = .*|executable = $CURRENT_PYTHON|" "$PYVENV_CFG"
fi

# 2. Fix the bin/python symlink to point to current Python
VENV_BIN="$VENV_DIR/bin"
if [ -L "$VENV_BIN/python3" ] || [ -f "$VENV_BIN/python3" ]; then
    rm -f "$VENV_BIN/python3"
    ln -s "$CURRENT_PYTHON" "$VENV_BIN/python3"
fi
if [ -L "$VENV_BIN/python" ] || [ -f "$VENV_BIN/python" ]; then
    rm -f "$VENV_BIN/python"
    ln -s "$CURRENT_PYTHON" "$VENV_BIN/python"
fi

# Relink python3.X specifically
VERSIONED_LINK="$VENV_BIN/python$CURRENT_VERSION"
if [ -L "$VERSIONED_LINK" ] || [ -f "$VERSIONED_LINK" ]; then
    rm -f "$VERSIONED_LINK"
    ln -s "$CURRENT_PYTHON" "$VERSIONED_LINK"
fi

# 3. Fix shebang lines in bin/* scripts (pip, uvicorn, etc.)
OLD_VENV_PYTHON=$(echo "$OLD_HOME" | sed 's|/bin$||' | sed 's|/[^/]*$||')
VENV_ABS=$(cd "$VENV_DIR" && pwd)

for script in "$VENV_BIN"/*; do
    [ -f "$script" ] || continue
    [ -x "$script" ] || continue
    # Only fix text files with shebangs
    head -1 "$script" 2>/dev/null | grep -q "^#!" || continue
    # Replace old venv path in shebang
    if head -1 "$script" | grep -qv "$VENV_ABS"; then
        # The shebang points somewhere wrong — fix it  
        sed -i '' "1s|^#!.*python.*|#!$VENV_ABS/bin/python3|" "$script" 2>/dev/null || true
    fi
done

# 4. Sanity check
if "$VENV_BIN/python3" -c "import sys; print(f'rehome: ✓ Python {sys.version.split()[0]} at {sys.prefix}')" 2>/dev/null; then
    echo "rehome: ✓ venv re-homed successfully"
else
    echo "rehome: ⚠ venv activation may still be broken — try: python3 -m venv --upgrade $VENV_DIR"
fi
