#!/usr/bin/env bash
# S2: Rotate API keys — step-by-step guide with validation
#
# This script:
# 1. Checks your current keys exist in .env or Keychain
# 2. Opens the relevant dashboards for rotation
# 3. Validates the new keys work
# 4. Migrates them to macOS Keychain
#
# Usage:
#   ./scripts/rotate_keys.sh

set -eo pipefail

echo "═══════════════════════════════════════════"
echo "  🔑 Edith API Key Rotation Guide"
echo "═══════════════════════════════════════════"
echo ""

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
ENV_FILE="$PROJECT_ROOT/.env"

# Step 1: Check current keys
echo "Step 1: Checking current keys..."
echo ""

check_key() {
    local name="$1"
    local keychain_account="$2"
    
    # Check Keychain first
    if security find-generic-password -s "Edith" -a "$keychain_account" >/dev/null 2>&1; then
        echo "  ✅ $name — found in Keychain"
        return 0
    fi
    
    # Check .env
    local val
    val=$(grep "^${name}=" "$ENV_FILE" 2>/dev/null | head -1 | cut -d'=' -f2- | tr -d '"' | tr -d "'" || echo "")
    if [ -n "$val" ] && [[ "$val" != "#"* ]]; then
        echo "  ⚠️  $name — found in .env (should be rotated!)"
        return 1
    fi
    
    echo "  ❌ $name — not found"
    return 2
}

check_key "GOOGLE_API_KEY" "edith-google-api-key" || true
check_key "OPENAI_API_KEY" "edith-openai-api-key" || true
check_key "GOOGLE_OAUTH2_CLIENT_SECRET" "edith-google-oauth-secret" || true

echo ""
echo "Step 2: Rotate keys at these dashboards:"
echo ""
echo "  🔵 Google API Key:"
echo "     https://console.cloud.google.com/apis/credentials"
echo ""
echo "  🟢 OpenAI API Key:"
echo "     https://platform.openai.com/api-keys"
echo ""
echo "  🔵 Google OAuth2 Secret (if applicable):"
echo "     https://console.cloud.google.com/apis/credentials"
echo ""

read -p "Have you rotated your keys? (y/n) " -n 1 -r
echo ""

if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo ""
    echo "Step 3: Update .env with new keys..."
    echo ""
    
    read -p "New GOOGLE_API_KEY (or press Enter to skip): " NEW_GOOGLE_KEY
    if [ -n "$NEW_GOOGLE_KEY" ]; then
        # Validate: try a simple API call
        echo "  Testing Google API key..."
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
            "https://generativelanguage.googleapis.com/v1beta/models?key=$NEW_GOOGLE_KEY" 2>/dev/null || echo "000")
        if [ "$HTTP_CODE" = "200" ]; then
            echo "  ✅ Google API key is valid!"
            sed -i '' "s|^GOOGLE_API_KEY=.*|GOOGLE_API_KEY=$NEW_GOOGLE_KEY|" "$ENV_FILE" 2>/dev/null || \
                echo "GOOGLE_API_KEY=$NEW_GOOGLE_KEY" >> "$ENV_FILE"
        else
            echo "  ❌ Google API key returned HTTP $HTTP_CODE — please check"
        fi
    fi
    
    read -p "New OPENAI_API_KEY (or press Enter to skip): " NEW_OPENAI_KEY
    if [ -n "$NEW_OPENAI_KEY" ]; then
        echo "  Testing OpenAI API key..."
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" \
            -H "Authorization: Bearer $NEW_OPENAI_KEY" \
            "https://api.openai.com/v1/models" 2>/dev/null || echo "000")
        if [ "$HTTP_CODE" = "200" ]; then
            echo "  ✅ OpenAI API key is valid!"
            sed -i '' "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=$NEW_OPENAI_KEY|" "$ENV_FILE" 2>/dev/null || \
                echo "OPENAI_API_KEY=$NEW_OPENAI_KEY" >> "$ENV_FILE"
        else
            echo "  ❌ OpenAI API key returned HTTP $HTTP_CODE — please check"
        fi
    fi
    
    echo ""
    echo "Step 4: Migrating to macOS Keychain..."
    bash "$SCRIPT_DIR/migrate_keys_to_keychain.sh"
    
    echo ""
    echo "✅ Key rotation complete!"
    echo "   Old keys should be deleted from their respective dashboards."
else
    echo ""
    echo "No changes made. Run this script again after rotating keys."
fi
