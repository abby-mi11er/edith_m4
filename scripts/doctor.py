#!/usr/bin/env python3
"""
Edith Doctor - Preflight Checks
Verifies the environment, external drive, and configuration.
"""

import os
import sys
import shutil
from pathlib import Path

# Try to load .env
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    print("❌ python-dotenv not installed. Run: pip install python-dotenv")

def check_drive_mount():
    data_root = os.environ.get("EDITH_DATA_ROOT", "")
    if not data_root:
        print("❌ EDITH_DATA_ROOT is not set in .env")
        return False
    
    path = Path(data_root)
    if not path.exists():
        print(f"❌ EDITH_DATA_ROOT not found: {data_root}")
        print("   -> Is 'Edith Drive' plugged in?")
        return False
    
    # Check writability
    if not os.access(path, os.W_OK):
        print(f"❌ EDITH_DATA_ROOT is not writable: {data_root}")
        return False
        
    print(f"✅ Data Root: {data_root} (Found & Writable)")
    return True

def check_backend_config():
    backend = os.environ.get("EDITH_RETRIEVAL_BACKEND", "chroma").lower()
    print(f"ℹ️  Backend: {backend}")
    
    if backend == "google":
        store_id = os.environ.get("EDITH_STORE_ID")
        if not store_id:
            print("❌ Google backend selected but EDITH_STORE_ID is missing.")
            return False
        if not store_id.startswith("fileSearchStores/"):
            print(f"⚠️  EDITH_STORE_ID format looks suspicious: {store_id}")
            # Non-fatal, just warn
            
    elif backend == "chroma":
        chroma_dir = os.environ.get("EDITH_CHROMA_DIR")
        if chroma_dir:
            path = Path(chroma_dir)
            if not path.exists():
                 # It might be created on first run, so check parent
                 if not path.parent.exists():
                     print(f"❌ EDITH_CHROMA_DIR parent not found: {path.parent}")
                     return False
                 print(f"⚠️  Chroma DB not found at {chroma_dir} (Will be created on first run)")
            else:
                print(f"✅ Chroma DB: {chroma_dir} (Found)")
        else:
            print("ℹ️  Chroma running in ephemeral/default mode (EDITH_CHROMA_DIR not set)")
            
    return True

def check_secrets():
    key = os.environ.get("GOOGLE_API_KEY")
    if not key:
        print("❌ GOOGLE_API_KEY is missing.")
        return False
    if not key.startswith("AIza"):
        print("⚠️  GOOGLE_API_KEY does not start with 'AIza'. Check for copy-paste errors.")
    else:
        print("✅  GOOGLE_API_KEY found.")
    return True

def main():
    print("🏥  Edith Doctor: Running preflight checks...\n")
    
    checks = [
        ("Secrets", check_secrets),
        ("Drive Mount", check_drive_mount),
        ("Backend Config", check_backend_config),
    ]
    
    all_passed = True
    for name, func in checks:
        print(f"--- Checking {name} ---")
        if not func():
            all_passed = False
        print("")
        
    if all_passed:
        print("✅  All Systems Go! You are ready to launch.")
        sys.exit(0)
    else:
        print("🛑  Checks Failed. Please fix the issues above.")
        sys.exit(1)

if __name__ == "__main__":
    main()
