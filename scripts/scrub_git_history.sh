#!/usr/bin/env bash
# Scrub sensitive keys from git history
#
# ⚠️  WARNING: This rewrites git history!
# Only run if your repo is private or you're certain no one has cloned/forked it.
#
# Usage:
#   ./scripts/scrub_git_history.sh          # dry run (show what would be removed)
#   ./scripts/scrub_git_history.sh --force  # actually rewrite history
#
# Requires: git-filter-repo (pip install git-filter-repo)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Patterns to scrub (regex)
PATTERNS=(
    "AIzaSy[A-Za-z0-9_-]{33}"        # Google API key
    "sk-[A-Za-z0-9]{20,}"            # OpenAI API key
    "ntn_[A-Za-z0-9]{40,}"           # Notion key
)

echo "=== Git History Key Scrub ==="
echo ""

# Check for git-filter-repo
if ! command -v git-filter-repo &>/dev/null; then
    echo "❌ git-filter-repo not found. Install it:"
    echo "   pip install git-filter-repo"
    exit 1
fi

if [[ "${1:-}" == "--force" ]]; then
    echo "⚠️  FORCE MODE — rewriting git history!"
    echo ""

    # Create a replacements file
    REPLACEMENTS_FILE=$(mktemp)
    cd "$PROJECT_ROOT"

    for pattern in "${PATTERNS[@]}"; do
        # Find all instances of the pattern in git history
        git log --all -p | grep -oE "$pattern" | sort -u | while read -r match; do
            echo "${match}==>[REDACTED]" >> "$REPLACEMENTS_FILE"
        done
    done

    if [[ ! -s "$REPLACEMENTS_FILE" ]]; then
        echo "✅ No sensitive keys found in git history!"
        rm "$REPLACEMENTS_FILE"
        exit 0
    fi

    echo "Found $(wc -l < "$REPLACEMENTS_FILE") key(s) to scrub:"
    cat "$REPLACEMENTS_FILE" | sed 's/==>.*/ → [REDACTED]/'
    echo ""

    git filter-repo --replace-text "$REPLACEMENTS_FILE" --force
    rm "$REPLACEMENTS_FILE"

    echo ""
    echo "✅ History rewritten!"
    echo "⚠️  You must force-push: git push --force --all"
    echo "⚠️  All collaborators must re-clone the repo"
else
    # Dry run: just show what would be found
    echo "DRY RUN — scanning for sensitive patterns..."
    echo ""
    cd "$PROJECT_ROOT"

    FOUND=0
    for pattern in "${PATTERNS[@]}"; do
        matches=$(git log --all -p 2>/dev/null | grep -cE "$pattern" || true)
        if [[ "$matches" -gt 0 ]]; then
            echo "  ⚠️  Pattern '$pattern': $matches occurrence(s) in history"
            FOUND=$((FOUND + matches))
        else
            echo "  ✅ Pattern '$pattern': clean"
        fi
    done

    echo ""
    if [[ "$FOUND" -gt 0 ]]; then
        echo "Found $FOUND potential key(s) in git history."
        echo "Run with --force to scrub them: ./scripts/scrub_git_history.sh --force"
    else
        echo "✅ No sensitive keys found in git history!"
    fi
fi
