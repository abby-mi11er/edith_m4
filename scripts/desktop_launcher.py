#!/usr/bin/env python3
import os
import sys
import threading
import webbrowser
from pathlib import Path

from streamlit.web import bootstrap


def resource_path(relative_path: str) -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS) / relative_path
    return Path(__file__).parent / relative_path


def ensure_config():
    config_dir = Path.home() / "Library" / "Application Support" / "Edith"
    config_dir.mkdir(parents=True, exist_ok=True)
    target_env = config_dir / ".env"
    if not target_env.exists():
        example = resource_path(".env.example")
        if example.exists():
            target_env.write_text(example.read_text())
    os.environ.setdefault("EDITH_DOTENV_PATH", str(target_env))
    os.environ.setdefault("EDITH_APP_DATA_DIR", str(config_dir))
    os.environ.setdefault("EDITH_MODEL_PROFILE", "latest")
    os.environ.setdefault("EDITH_ALLOW_PREVIEW_MODELS", "true")


def open_browser(port: int):
    webbrowser.open(f"http://127.0.0.1:{port}")


def main():
    ensure_config()
    app_path = resource_path("app.py")
    port = int(os.environ.get("EDITH_PORT", "8501"))

    flag_options = {
        "server.address": "127.0.0.1",
        "server.port": port,
        "server.headless": True,
        "server.enableCORS": True,
        "server.enableXsrfProtection": True,
        "browser.gatherUsageStats": False,
        "global.developmentMode": False,
    }

    open_browser_flag = os.environ.get("EDITH_OPEN_BROWSER", "true").lower() == "true"
    if open_browser_flag:
        threading.Timer(1.2, open_browser, args=(port,)).start()
    bootstrap.run(str(app_path), "", [], flag_options)


if __name__ == "__main__":
    main()
