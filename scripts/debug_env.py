
from pathlib import Path
import os
from dotenv import load_dotenv

APP_HOME_DEFAULT = Path.home() / "Library" / "Application Support" / "Edith"
DOTENV_CANDIDATES = []
dotenv_override = os.environ.get("EDITH_DOTENV_PATH")
if dotenv_override:
    DOTENV_CANDIDATES.append(Path(dotenv_override).expanduser())
DOTENV_CANDIDATES.extend(
    [
        Path.cwd() / ".env",
        APP_HOME_DEFAULT / ".env",
    ]
)

print(f"Checking candidates: {DOTENV_CANDIDATES}")
seen = set()
for env_path in DOTENV_CANDIDATES:
    key = str(env_path)
    if key in seen:
        continue
    seen.add(key)
    if env_path.exists():
        print(f"Loading {env_path}")
        load_dotenv(dotenv_path=env_path, override=True) # Override to see what happens
    else:
        print(f"Skipping {env_path} (not found)")

print(f"GOOGLE_API_KEY: {os.environ.get('GOOGLE_API_KEY')}")
print(f"EDITH_APP_PASSWORD: {os.environ.get('EDITH_APP_PASSWORD')}")
print(f"EDITH_RETRIEVAL_BACKEND: {os.environ.get('EDITH_RETRIEVAL_BACKEND')}")
