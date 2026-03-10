#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 /path/to/Edith.app [EXPECTED_TEAM_ID]"
  exit 2
fi

APP_PATH="$1"
EXPECTED_TEAM_ID="${2:-${EDITH_EXPECTED_TEAM_ID:-}}"

if [ ! -d "$APP_PATH" ]; then
  echo "App not found: $APP_PATH"
  exit 2
fi

codesign --verify --deep --strict --verbose=2 "$APP_PATH"
spctl -a -vv "$APP_PATH"

if command -v xcrun >/dev/null 2>&1; then
  xcrun stapler validate "$APP_PATH" || true
fi

TEAM_ID=""
if command -v codesign >/dev/null 2>&1; then
  TEAM_ID="$(codesign -dv --verbose=4 "$APP_PATH" 2>&1 | awk -F= '/TeamIdentifier=/{print $2}' | tail -1 | tr -d '[:space:]')"
fi

if [ -n "$EXPECTED_TEAM_ID" ]; then
  if [ "$TEAM_ID" != "$EXPECTED_TEAM_ID" ]; then
    echo "Team identifier mismatch. expected=$EXPECTED_TEAM_ID actual=${TEAM_ID:-unknown}"
    exit 3
  fi
fi

echo "Signature verification passed. team_id=${TEAM_ID:-unknown}"
