#!/usr/bin/env bash
# Edith Backup & Recovery Script
# Backs up critical data: ChromaDB index, config, training data, audit logs
#
# Usage:
#   ./scripts/backup.sh                  # backup to default location
#   ./scripts/backup.sh /path/to/dest    # backup to specific location
#   EDITH_BACKUP_VERIFY=1 ./scripts/backup.sh  # backup + verify
#
# Recovery:
#   ./scripts/backup.sh --restore /path/to/backup.tar.gz

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
BACKUP_DEST="${1:-${PROJECT_ROOT}/backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_NAME="edith_backup_${TIMESTAMP}"

# --- Restore mode ---
if [[ "${1:-}" == "--restore" ]]; then
    ARCHIVE="${2:?Usage: backup.sh --restore /path/to/backup.tar.gz}"
    if [[ ! -f "$ARCHIVE" ]]; then
        echo "ERROR: Backup archive not found: $ARCHIVE"
        exit 1
    fi
    echo "=== Edith Restore ==="
    echo "Archive: $ARCHIVE"
    echo "Target:  $PROJECT_ROOT"
    read -p "This will overwrite current data. Continue? [y/N] " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Aborted."
        exit 0
    fi
    tar -xzf "$ARCHIVE" -C "$PROJECT_ROOT"
    echo "✅ Restore complete. Restart the server."
    exit 0
fi

# --- Backup mode ---
echo "=== Edith Backup ==="
echo "Timestamp: $TIMESTAMP"
echo "Destination: $BACKUP_DEST"

mkdir -p "$BACKUP_DEST"
STAGING="${BACKUP_DEST}/${BACKUP_NAME}"
mkdir -p "$STAGING"

# 1. ChromaDB index
CHROMA_DIR="${EDITH_CHROMA_DIR:-${PROJECT_ROOT}/chroma}"
if [[ -d "$CHROMA_DIR" ]]; then
    echo "📦 Backing up ChromaDB index..."
    cp -r "$CHROMA_DIR" "$STAGING/chroma"
    echo "   $(du -sh "$STAGING/chroma" | cut -f1) copied"
else
    echo "⚠️  ChromaDB directory not found: $CHROMA_DIR"
fi

# 2. Config files
echo "📦 Backing up config..."
mkdir -p "$STAGING/config"
for f in .env edith_users.json; do
    [[ -f "$PROJECT_ROOT/$f" ]] && cp "$PROJECT_ROOT/$f" "$STAGING/config/"
done

# 3. Training data
echo "📦 Backing up training data..."
mkdir -p "$STAGING/training"
for f in edith_feedback_train.jsonl edith_feedback_negatives.jsonl edith_autolearn_train.jsonl; do
    [[ -f "$PROJECT_ROOT/$f" ]] && cp "$PROJECT_ROOT/$f" "$STAGING/training/"
done

# 4. Audit logs
echo "📦 Backing up audit logs..."
if [[ -d "$PROJECT_ROOT/logs" ]]; then
    cp -r "$PROJECT_ROOT/logs" "$STAGING/logs"
fi

# 5. Index manifest
echo "📦 Backing up index manifest..."
MANIFEST="${CHROMA_DIR}_manifest.json"
[[ -f "$MANIFEST" ]] && cp "$MANIFEST" "$STAGING/"

# Create archive
echo "📦 Creating archive..."
tar -czf "${BACKUP_DEST}/${BACKUP_NAME}.tar.gz" -C "$BACKUP_DEST" "$BACKUP_NAME"
rm -rf "$STAGING"

ARCHIVE_SIZE=$(du -sh "${BACKUP_DEST}/${BACKUP_NAME}.tar.gz" | cut -f1)
echo ""
echo "✅ Backup complete!"
echo "   Archive: ${BACKUP_DEST}/${BACKUP_NAME}.tar.gz"
echo "   Size: $ARCHIVE_SIZE"

# Optional: verify
if [[ "${EDITH_BACKUP_VERIFY:-0}" == "1" ]]; then
    echo ""
    echo "🔍 Verifying archive..."
    tar -tzf "${BACKUP_DEST}/${BACKUP_NAME}.tar.gz" | head -20
    echo "   ... ($(tar -tzf "${BACKUP_DEST}/${BACKUP_NAME}.tar.gz" | wc -l) files total)"
    echo "✅ Archive is valid"
fi

# Retention: keep only last 5 backups
echo ""
echo "🧹 Cleaning old backups (keeping last 5)..."
ls -t "${BACKUP_DEST}"/edith_backup_*.tar.gz 2>/dev/null | tail -n +6 | xargs -r rm -f
echo "Done."
