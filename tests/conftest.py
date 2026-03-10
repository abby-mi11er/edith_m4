"""
Pytest conftest — shared fixtures for E.D.I.T.H. backend tests.
"""

import os
import tempfile
from pathlib import Path

import pytest

# Keep tests hermetic: never write runtime artifacts into the repo tree.
_TEST_ROOT = Path(tempfile.mkdtemp(prefix="edith-tests-")).resolve()
_TEST_DATA_ROOT = _TEST_ROOT / "data"
_TEST_CHROMA_DIR = _TEST_ROOT / "chroma"
_TEST_APP_DATA_DIR = _TEST_ROOT / "app"
_TEST_LOG_DIR = _TEST_ROOT / "logs"

for _dir in (_TEST_DATA_ROOT, _TEST_CHROMA_DIR, _TEST_APP_DATA_DIR, _TEST_LOG_DIR):
    _dir.mkdir(parents=True, exist_ok=True)

# Disable auth and force explicit test mode.
os.environ.setdefault("EDITH_APP_MODE", "test")
os.environ.setdefault("EDITH_ENV", "test")
os.environ["EDITH_DISABLE_AUTH"] = "1"
os.environ["EDITH_DATA_ROOT"] = str(_TEST_DATA_ROOT)
os.environ["EDITH_CHROMA_DIR"] = str(_TEST_CHROMA_DIR)
os.environ["EDITH_APP_DATA_DIR"] = str(_TEST_APP_DATA_DIR)
os.environ["EDITH_LOG_DIR"] = str(_TEST_LOG_DIR)
os.environ["EDITH_USE_GEMINI_EMBED"] = "0"
os.environ["EDITH_LOCAL_EMBED"] = "0"
os.environ["EDITH_EMBED_LOCAL_FILES_ONLY"] = "1"
os.environ["EDITH_GEMINI_EMBED_TIMEOUT_S"] = "4"


@pytest.fixture(scope="session")
def test_runtime_root() -> Path:
    """Session-local runtime root for test artifacts."""
    return _TEST_ROOT


@pytest.fixture(scope="session")
def app():
    """Create FastAPI test app with auth disabled."""
    from server.main import app as _app

    return _app


@pytest.fixture(scope="session")
def client(app):
    """Synchronous test client."""
    from fastapi.testclient import TestClient

    return TestClient(app)


@pytest.fixture
def auth_headers():
    """Return auth headers (empty when auth is disabled)."""
    return {"Authorization": "Bearer test-token"}
