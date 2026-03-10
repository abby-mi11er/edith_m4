#!/bin/bash
# Interactive setup for Edith API keys via macOS Keychain

echo "Edith Secure Key Setup"
echo "======================"
echo "This script will store your API keys in the macOS Keychain."
echo "They will not be saved to any file."
echo ""

read -p "Enter Google AI Studio Key (hidden): " -s GOOGLE_KEY
echo ""
if [ -n "$GOOGLE_KEY" ]; then
    security add-generic-password -a "$USER" -s "edith/google_api_key" -w "$GOOGLE_KEY" -U
    echo "✅ Google API Key saved to Keychain."
else
    echo "⚠️  Skipping Google Key."
fi

echo ""
read -p "Enter OpenAI Platform Key (hidden): " -s OPENAI_KEY
echo ""
if [ -n "$OPENAI_KEY" ]; then
    security add-generic-password -a "$USER" -s "edith/openai_api_key" -w "$OPENAI_KEY" -U
    echo "✅ OpenAI API Key saved to Keychain."
else
    echo "⚠️  Skipping OpenAI Key."
fi

echo ""
echo "Setup complete. Run ./edith_secure_launcher.sh to start Edith with these keys."
