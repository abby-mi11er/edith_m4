#!/bin/bash
# Securely launch Edith with API keys from macOS Keychain

echo "Edith Secure Launcher"
echo "====================="
echo "Retrieving keys from macOS Keychain..."

# Attempt to load Google API Key
GOOGLE_KEY=$(security find-generic-password -a "$USER" -s "edith/google_api_key" -w 2>/dev/null)
if [ -n "$GOOGLE_KEY" ]; then
    export GOOGLE_API_KEY="$GOOGLE_KEY"
    echo "✅ GOOGLE_API_KEY loaded."
else
    echo "⚠️  GOOGLE_API_KEY not found in Keychain."
fi

# Attempt to load OpenAI API Key
OPENAI_KEY=$(security find-generic-password -a "$USER" -s "edith/openai_api_key" -w 2>/dev/null)
if [ -n "$OPENAI_KEY" ]; then
    export OPENAI_API_KEY="$OPENAI_KEY"
    echo "✅ OPENAI_API_KEY loaded."
else
    echo "⚠️  OPENAI_API_KEY not found in Keychain."
fi

echo ""
echo "Starting Edith in Secure Mode..."
source .venv/bin/activate
export EDITH_ALLOW_INSECURE_SECRET_FALLBACK=false
streamlit run app.py
