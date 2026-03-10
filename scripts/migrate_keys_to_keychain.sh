#!/usr/bin/env bash
# Migrate API keys from .env to macOS Keychain
# After running, .env will contain only non-secret config values
#
# Usage:
#   ./scripts/migrate_keys_to_keychain.sh
#
# This stores each key in the macOS Keychain under the service "Edith"
# and removes it from .env, replacing it with a comment.

set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
ENV_FILE="$PROJECT_ROOT/.env"

if [ ! -f "$ENV_FILE" ]; then
    echo "ERROR: .env file not found at $ENV_FILE"
    exit 1
fi

echo "=== Edith Key Migration: .env → macOS Keychain ==="
echo ""

MIGRATED=0

migrate_key() {
    local env_var="$1"
    local account="$2"

    # Extract current value from .env
    local value
    value=$(grep "^${env_var}=" "$ENV_FILE" 2>/dev/null | head -1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" || echo "")

    if [ -z "$value" ]; then
        echo "⏭️  $env_var — not found in .env, skipping"
        return
    fi

    # Check if already in Keychain
    if security find-generic-password -s "Edith" -a "$account" >/dev/null 2>&1; then
        echo "✅ $env_var — already in Keychain as '$account'"
    else
        # Add to Keychain
        security add-generic-password -s "Edith" -a "$account" -w "$value" -T ""
        echo "🔑 $env_var → Keychain ('$account')"
    fi

    # Replace value in .env with a comment pointing to Keychain
    sed -i '' "s|^${env_var}=.*|# ${env_var} — moved to macOS Keychain (account: ${account})|" "$ENV_FILE"
    MIGRATED=$((MIGRATED + 1))
}

# Migrate each key
migrate_key "GOOGLE_API_KEY" "edith-google-api-key"
migrate_key "GEMINI_API_KEY" "edith-gemini-api-key"
migrate_key "OPENAI_API_KEY" "edith-openai-api-key"
migrate_key "GOOGLE_OAUTH2_CLIENT_SECRET" "edith-google-oauth-secret"
migrate_key "OPENALEX_API_KEY" "edith-openalex-api-key"
migrate_key "NOTION_KEY" "edith-notion-key"
migrate_key "EDITH_ACCESS_PASSWORD" "edith-access-password"

echo ""
echo "✅ Migration complete: $MIGRATED key(s) moved to Keychain"
echo ""
echo "Your .env now contains only non-secret config values."
echo "To load keys at runtime, use edith_secure_launcher.sh or:"
echo '  security find-generic-password -s "Edith" -a "edith-google-api-key" -w'
echo ""
echo "⚠️  IMPORTANT: Consider scrubbing these keys from git history."
echo "   See: scripts/scrub_git_history.sh"
