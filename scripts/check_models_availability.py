#!/usr/bin/env python3
import os
import re
from pathlib import Path
from dotenv import load_dotenv
from google import genai

def load_env():
    # ... (simplified load_env for script)
    load_dotenv()

def model_sort_key(name: str):
    # ... (simplified sort)
    return name

def main():
    load_env()
    api_key = os.environ.get("GOOGLE_API_KEY")
    client = genai.Client(api_key=api_key, http_options={"api_version": "v1alpha"})

    print("Listing models for v1alpha...")
    try:
        for m in client.models.list():
            print(f"Model object fields: {dir(m)}")
            # Try accessing name directly if possible
            if hasattr(m, "name"):
                print(f"FOUND: {m.name}")
            if hasattr(m, "display_name"):
                print(f"DISPLAY: {m.display_name}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    main()
