#!/bin/bash
# ─────────────────────────────────────────────────────────────────
# build.sh — Full E.D.I.T.H. build pipeline
# Produces:  electron/dist/Edith-1.0.0-mac-*.dmg
# ─────────────────────────────────────────────────────────────────
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "═══════════════════════════════════════════════════════"
echo "  E.D.I.T.H. Build Pipeline"
echo "═══════════════════════════════════════════════════════"

# ── 1. Build React frontend ─────────────────────────────────────
echo ""
echo "▶ Step 1/4: Building React frontend..."
cd renderer
npm ci --silent 2>/dev/null || npm install --silent
npm run build
echo "  ✅ Frontend built → renderer/dist/"

# ── 2. Bundle Python backend with PyInstaller ────────────────────
echo ""
echo "▶ Step 2/4: Bundling Python backend..."
cd "$ROOT"

# Ensure PyInstaller is installed
pip3 install pyinstaller --quiet 2>/dev/null || true

python3 -m PyInstaller edith_backend.spec --noconfirm --clean 2>&1 | tail -5

if [ ! -f "dist/edith_backend/edith_backend" ]; then
    echo "  ❌ PyInstaller build failed"
    exit 1
fi
echo "  ✅ Backend bundled → dist/edith_backend/"

# ── 3. Copy bundled backend to electron extraResources ───────────
echo ""
echo "▶ Step 3/4: Staging for Electron..."
cd "$ROOT"

# Remove old staged backend
rm -rf electron/extraResources/edith_backend 2>/dev/null || true
mkdir -p electron/extraResources

# Copy bundled backend
cp -R dist/edith_backend electron/extraResources/edith_backend

echo "  ✅ Backend staged → electron/extraResources/edith_backend/"

# ── 4. Build Electron DMG ────────────────────────────────────────
echo ""
echo "▶ Step 4/4: Building Electron DMG..."
cd "$ROOT/electron"
npm ci --silent 2>/dev/null || npm install --silent
npm run dist:mac

echo ""
echo "═══════════════════════════════════════════════════════"
echo "  ✅ BUILD COMPLETE"
echo "  DMG: electron/dist/Edith-*.dmg"
echo "═══════════════════════════════════════════════════════"
ls -lh dist/Edith-*.dmg 2>/dev/null || echo "  (check electron/dist/ for output)"
