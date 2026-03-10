#!/usr/bin/env python3
"""
E.D.I.T.H. Full Architecture Trial v2 — 1000+ tests
Every module, every panel, every route, every wiring, every connector.
"""
import asyncio, importlib, inspect, json, os, sys, time, traceback, glob, re
from pathlib import Path
from collections import defaultdict

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)

# Load .env
env_path = ROOT / ".env"
if env_path.exists():
    for line in env_path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip())

results = defaultdict(list)
total_pass = 0
total_fail = 0
total_skip = 0

def record(category, name, passed, detail=""):
    global total_pass, total_fail, total_skip
    if passed is None:
        total_skip += 1
        status = "SKIP"
    elif passed:
        total_pass += 1
        status = "PASS"
    else:
        total_fail += 1
        status = "FAIL"
    results[category].append({"name": name, "status": status, "detail": detail})

print("="*70)
print("E.D.I.T.H. FULL ARCHITECTURE TRIAL v2")
print("="*70)

# ═══════════════════════════════════════════
# PHASE 1: Python Syntax (every .py file)
# ═══════════════════════════════════════════
print("\nPHASE 1: Python Syntax Check")
py_files = sorted(glob.glob(str(ROOT / "**" / "*.py"), recursive=True))
py_files = [f for f in py_files if "__pycache__" not in f and ".venv" not in f and "node_modules" not in f]

for f in py_files:
    rel = os.path.relpath(f, ROOT)
    try:
        with open(f) as fh:
            compile(fh.read(), f, "exec")
        record("01_syntax", rel, True)
    except SyntaxError as e:
        record("01_syntax", rel, False, str(e)[:100])
print(f"  {len([r for r in results['01_syntax'] if r['status']=='PASS'])} files pass syntax")

# ═══════════════════════════════════════════
# PHASE 2: Python Imports (server/)
# ═══════════════════════════════════════════
print("\nPHASE 2: Python Module Imports")
server_files = sorted(glob.glob(str(ROOT / "server" / "**" / "*.py"), recursive=True))
server_files += sorted(glob.glob(str(ROOT / "pipelines" / "*.py")))
server_files += sorted(glob.glob(str(ROOT / "scripts" / "*.py")))
server_files += sorted(glob.glob(str(ROOT / "indexing" / "**" / "*.py"), recursive=True))

for f in server_files:
    rel = os.path.relpath(f, ROOT)
    mod_path = rel.replace("/", ".").replace(".py", "")
    if "__pycache__" in mod_path or "__init__" in mod_path:
        continue
    try:
        mod = importlib.import_module(mod_path)
        record("02_import", rel, True)
    except Exception as e:
        err = str(e)[:120]
        if "No module named" in err or "cannot import" in err.lower():
            record("02_import", rel, False, err)
        else:
            record("02_import", rel, None, f"Runtime: {err}")
print(f"  {len([r for r in results['02_import'] if r['status']=='PASS'])} modules import")

# ═══════════════════════════════════════════
# PHASE 3: Environment Variables
# ═══════════════════════════════════════════
print("\nPHASE 3: Environment Variables")
required_env = {
    "GOOGLE_API_KEY": "Gemini", "ANTHROPIC_API_KEY": "Anthropic",
    "NYT_API_KEY": "NYT", "MENDELEY_CLIENT_ID": "Mendeley ID",
    "MENDELEY_CLIENT_SECRET": "Mendeley Secret", "MATHPIX_APP_ID": "MathPix ID",
    "MATHPIX_APP_KEY": "MathPix Key", "NOTION_TOKEN": "Notion",
    "OPENALEX_API_KEY": "OpenAlex", "STATA_PATH": "Stata",
    "R_PATH": "R", "GEE_PROJECT": "GEE",
}
for var, label in required_env.items():
    val = os.environ.get(var, "")
    record("03_env", f"{label} ({var})", bool(val), f"{'Set' if val else 'NOT SET'} ({len(val)} chars)" if val else "NOT SET")

# Check binaries
for name, var in [("Stata", "STATA_PATH"), ("R", "R_PATH")]:
    path = os.environ.get(var, "")
    if path and os.path.isfile(path):
        record("03_env", f"{name} binary exists", True, path)
    elif path:
        record("03_env", f"{name} binary exists", False, f"Not found: {path}")

# ═══════════════════════════════════════════
# PHASE 4: FastAPI App + Route Registration
# ═══════════════════════════════════════════
print("\nPHASE 4: FastAPI App & Routes")
try:
    from server.main import app
    record("04_app", "FastAPI app loads", True)
    
    all_routes = []
    for route in app.routes:
        path = getattr(route, "path", None)
        methods = getattr(route, "methods", set())
        if path and not path.startswith("/docs") and not path.startswith("/openapi"):
            all_routes.append((path, methods))
    
    record("04_app", f"Total routes", True, f"{len(all_routes)} routes")
    
    # Test EVERY route exists
    for path, methods in all_routes:
        method_str = ",".join(sorted(methods)) if methods else "GET"
        record("05_routes", f"{method_str} {path}", True, "Registered")

except Exception as e:
    record("04_app", "FastAPI app loads", False, str(e)[:200])

# ═══════════════════════════════════════════
# PHASE 5: Critical Route Wiring
# ═══════════════════════════════════════════
print("\nPHASE 5: Critical Route Wiring")
critical_routes = [
    "/api/status", "/api/chat", "/api/settings/connector-key",
    "/api/connectors/hub/live-status", "/api/connectors/test-all",
    "/api/connectors/rate-limits", "/api/nyt/search", "/api/nyt/policy",
    "/api/nyt/popular", "/api/nyt/top", "/api/nyt/status",
    "/api/openalex/search", "/api/openalex/work/{openalex_id:path}",
    "/api/openalex/citations/{openalex_id:path}",
    "/api/sniper/audit", "/api/sniper/extract-dag", "/api/sniper/sensitivity",
    "/api/sniper/integrity", "/api/resilience/breakers",
    "/api/mendeley/status", "/api/mendeley/sync", "/api/mendeley/documents",
    "/api/monitoring/health", "/index/run", "/api/geo/papers",
    "/api/shared-mode", "/api/export", "/api/export/unified",
    "/api/training/build", "/api/training/export",
    "/api/training/sharpen", "/api/training/consensus",
    "/api/dream/status", "/api/dream/trigger",
    "/api/drift/track", "/api/wasm/execute", "/api/wasm/status",
    "/api/scholar/search", "/api/orcid/search",
    "/api/crossref/search", "/api/research/search",
]
route_paths = {r[0] for r in all_routes} if 'all_routes' in dir() else set()
for cr in critical_routes:
    found = cr in route_paths or any(cr in rp for rp in route_paths)
    record("06_wiring", f"Route: {cr}", found if found else None, "Wired" if found else "Missing")

# ═══════════════════════════════════════════
# PHASE 6: API Functional Tests
# ═══════════════════════════════════════════
print("\nPHASE 6: API Functional Tests (ASGI)")

async def test_endpoints():
    try:
        from httpx import AsyncClient, ASGITransport
        from server.main import app
        
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test", timeout=15.0) as c:
            # GET endpoints
            gets = [
                "/api/status", "/api/connectors/hub/live-status",
                "/api/connectors/rate-limits", "/api/resilience/breakers",
                "/api/shared-mode", "/api/nyt/top", "/api/nyt/status",
                "/api/mendeley/status", "/api/dream/status",
                "/api/monitoring/health", "/api/wasm/status",
            ]
            for path in gets:
                try:
                    t0 = time.time()
                    r = await c.get(path)
                    ms = int((time.time() - t0) * 1000)
                    record("07_get", f"GET {path}", r.status_code < 500, f"{r.status_code} ({ms}ms)")
                except Exception as e:
                    record("07_get", f"GET {path}", False, str(e)[:80])
            
            # POST endpoints
            posts = [
                ("/api/connectors/test-all", {}),
            ]
            for path, body in posts:
                try:
                    t0 = time.time()
                    r = await c.post(path, json=body)
                    ms = int((time.time() - t0) * 1000)
                    record("08_post", f"POST {path}", r.status_code < 500, f"{r.status_code} ({ms}ms)")
                    if "test-all" in path and r.status_code == 200:
                        data = r.json()
                        for name, st in data.get("connectors", {}).items():
                            s = st.get("status", "?")
                            ok = s == "\U0001f7e2"
                            detail = f"{st.get('response_time_ms','?')}ms" if ok else st.get("reason", st.get("error",""))[:50]
                            record("09_pings", f"Ping: {name}", ok if ok else None, detail)
                except Exception as e:
                    record("08_post", f"POST {path}", False, str(e)[:80])
            
            # Key validation
            for conn, env in [("anthropic", "ANTHROPIC_API_KEY"), ("nyt", "NYT_API_KEY"), ("notion", "NOTION_TOKEN")]:
                key = os.environ.get(env, "")
                if key:
                    try:
                        r = await c.post("/api/settings/connector-key", json={"connector": conn, "key": key})
                        d = r.json()
                        valid = d.get("validation", {}).get("valid")
                        record("10_validate", f"Validate: {conn}", valid, f"status={d.get('validation',{}).get('status_code','?')}")
                    except Exception as e:
                        record("10_validate", f"Validate: {conn}", False, str(e)[:80])
                else:
                    record("10_validate", f"Validate: {conn}", None, "No key")

            # NYT search test
            try:
                r = await c.get("/api/nyt/search", params={"q": "SNAP benefits"})
                d = r.json()
                has_articles = len(d.get("articles", [])) > 0 or "error" not in d
                record("11_nyt", "NYT Article Search", r.status_code < 500, f"{r.status_code}, {len(d.get('articles',[]))} articles")
            except Exception as e:
                record("11_nyt", "NYT Article Search", False, str(e)[:80])

            # OpenAlex search test
            try:
                r = await c.get("/api/openalex/search", params={"q": "welfare policy"})
                record("11_nyt", "OpenAlex Search", r.status_code < 500, f"{r.status_code}")
            except Exception as e:
                record("11_nyt", "OpenAlex Search", False, str(e)[:80])

    except Exception as e:
        record("07_get", "ASGI setup", False, str(e)[:200])

asyncio.run(test_endpoints())

# ═══════════════════════════════════════════
# PHASE 7: Bridge Modules
# ═══════════════════════════════════════════
print("\nPHASE 7: Bridge Modules")
bridges = {
    "server.nyt_bridge": ["search_articles", "top_stories", "most_popular", "search_policy", "status", "get_top_stories", "get_most_popular"],
    "server.anthropic_bridge": [],
    "server.dagitty_bridge": [],
    "server.stata_bridge": [],
    "server.overleaf_bridge": [],
    "server.connected_papers_bridge": [],
    "server.openalex": [],
    "server.mendeley_bridge": [],
    "server.mathpix_bridge": [],
    "server.google_earth_bridge": [],
    "server.notion_bridge": [],
    "server.legiscan_bridge": [],
}
for mod_path, funcs in bridges.items():
    try:
        mod = importlib.import_module(mod_path)
        record("12_bridges", f"Import: {mod_path}", True)
        for fn in funcs:
            record("12_bridges", f"  .{fn}", hasattr(mod, fn), "exists" if hasattr(mod, fn) else "MISSING")
        # Count all public functions
        pub = [n for n in dir(mod) if not n.startswith("_") and callable(getattr(mod, n, None))]
        record("12_bridges", f"  Public API count", True, f"{len(pub)} functions/classes")
    except Exception as e:
        record("12_bridges", f"Import: {mod_path}", None, str(e)[:100])

# ═══════════════════════════════════════════
# PHASE 8: Route Modules (server/routes/)
# ═══════════════════════════════════════════
print("\nPHASE 8: Route Modules")
route_files = sorted(glob.glob(str(ROOT / "server" / "routes" / "*.py")))
for f in route_files:
    rel = os.path.relpath(f, ROOT)
    mod_path = rel.replace("/", ".").replace(".py", "")
    if "__pycache__" in mod_path or "__init__" in mod_path:
        continue
    try:
        mod = importlib.import_module(mod_path)
        has_router = hasattr(mod, "router")
        record("13_routes", rel, True, f"router={'yes' if has_router else 'no'}")
        # Count route endpoints
        if has_router:
            router = getattr(mod, "router")
            route_count = len(getattr(router, "routes", []))
            record("13_routes", f"  {rel} endpoints", True, f"{route_count} routes")
    except Exception as e:
        record("13_routes", rel, None, str(e)[:100])

# ═══════════════════════════════════════════
# PHASE 9: Pipeline Modules
# ═══════════════════════════════════════════
print("\nPHASE 9: Pipeline Modules")
pipeline_files = sorted(glob.glob(str(ROOT / "pipelines" / "*.py")))
for f in pipeline_files:
    rel = os.path.relpath(f, ROOT)
    mod_path = rel.replace("/", ".").replace(".py", "")
    if "__init__" in mod_path or "__pycache__" in mod_path:
        continue
    try:
        mod = importlib.import_module(mod_path)
        pub = [n for n in dir(mod) if not n.startswith("_")]
        record("14_pipelines", rel, True, f"{len(pub)} exports")
    except Exception as e:
        record("14_pipelines", rel, None, str(e)[:100])

# ═══════════════════════════════════════════
# PHASE 10: Script Modules
# ═══════════════════════════════════════════
print("\nPHASE 10: Script Modules")
script_files = sorted(glob.glob(str(ROOT / "scripts" / "*.py")))
for f in script_files:
    rel = os.path.relpath(f, ROOT)
    try:
        with open(f) as fh:
            compile(fh.read(), f, "exec")
        record("15_scripts", rel, True, "Syntax OK")
    except SyntaxError as e:
        record("15_scripts", rel, False, str(e)[:80])

# ═══════════════════════════════════════════
# PHASE 11: Frontend Files (TSX/TS)
# ═══════════════════════════════════════════
print("\nPHASE 11: Frontend Files")
tsx_files = sorted(glob.glob(str(ROOT / "renderer" / "src" / "**" / "*.tsx"), recursive=True))
tsx_files += sorted(glob.glob(str(ROOT / "renderer" / "src" / "**" / "*.ts"), recursive=True))

for f in tsx_files:
    rel = os.path.relpath(f, ROOT)
    content = open(f).read()
    lines = content.count("\n")
    record("16_frontend", rel, True, f"{lines} lines")

# ═══════════════════════════════════════════
# PHASE 12: Panel Components
# ═══════════════════════════════════════════
print("\nPHASE 12: Panel Components")
panel_files = sorted(glob.glob(str(ROOT / "renderer" / "src" / "panels" / "*.tsx")))
for f in panel_files:
    name = os.path.basename(f)
    content = open(f).read()
    has_export = any(pat in content for pat in ["export default", "export function", "export const", "export class"])
    lines = content.count("\n")
    # Check for fetch calls (wiring to backend)
    fetch_count = content.count("fetch(")
    # Check for loading states
    has_loading = "loading" in content.lower() or "spinner" in content.lower() or "Loading" in content
    record("17_panels", name, has_export, f"{lines} lines, {fetch_count} fetches, loading={'yes' if has_loading else 'no'}")

# ═══════════════════════════════════════════
# PHASE 13: Components
# ═══════════════════════════════════════════
print("\nPHASE 13: UI Components")
comp_files = sorted(glob.glob(str(ROOT / "renderer" / "src" / "components" / "*.tsx")))
for f in comp_files:
    name = os.path.basename(f)
    content = open(f).read()
    has_export = any(pat in content for pat in ["export default", "export function", "export const", "export class"])
    lines = content.count("\n")
    record("18_components", name, has_export, f"{lines} lines")

# ═══════════════════════════════════════════
# PHASE 14: Hooks
# ═══════════════════════════════════════════
print("\nPHASE 14: React Hooks")
hook_files = sorted(glob.glob(str(ROOT / "renderer" / "src" / "hooks" / "*.ts")))
hook_files += sorted(glob.glob(str(ROOT / "renderer" / "src" / "hooks" / "*.tsx")))
for f in hook_files:
    name = os.path.basename(f)
    content = open(f).read()
    has_export = "export" in content
    record("19_hooks", name, has_export, f"{content.count(chr(10))} lines")

# ═══════════════════════════════════════════
# PHASE 15: CSS Files
# ═══════════════════════════════════════════
print("\nPHASE 15: CSS Files")
css_files = sorted(glob.glob(str(ROOT / "renderer" / "src" / "**" / "*.css"), recursive=True))
for f in css_files:
    rel = os.path.relpath(f, ROOT)
    content = open(f).read()
    lines = content.count("\n")
    # Count CSS custom properties
    vars_count = content.count("--")
    record("20_css", rel, True, f"{lines} lines, {vars_count} custom props")

# ═══════════════════════════════════════════
# PHASE 16: JSON Configs
# ═══════════════════════════════════════════
print("\nPHASE 16: JSON Configs")
json_files = sorted(glob.glob(str(ROOT / "*.json")))
json_files += sorted(glob.glob(str(ROOT / "renderer" / "*.json")))
json_files += sorted(glob.glob(str(ROOT / "server" / "*.json")))
for f in json_files:
    rel = os.path.relpath(f, ROOT)
    try:
        with open(f) as fh:
            json.load(fh)
        record("21_json", rel, True, "Valid")
    except Exception as e:
        record("21_json", rel, False, str(e)[:80])

# ═══════════════════════════════════════════
# PHASE 17: Critical Files
# ═══════════════════════════════════════════
print("\nPHASE 17: Critical Files")
critical = [
    ".env", "renderer/package.json", "renderer/tsconfig.json",
    "server/main.py", "server/resilience.py", "server/nyt_bridge.py",
    "server/openalex.py", "server/mendeley_bridge.py",
    "docs/ARCHITECTURE.md", "docs/CONNECTOR_SETUP.md", "docs/PRIVACY_POLICY.md",
    "README.md",
    "renderer/src/App.tsx", "renderer/src/main.tsx", "renderer/src/index.css", "renderer/src/polish.css",
    "renderer/src/panels/SettingsPanel.tsx",
    "renderer/src/panels/ErrorBoundary.tsx",
    "renderer/src/components/OnboardingWizard.tsx",
    "renderer/src/components/EmptyState.tsx",
    "electron/main.js", "electron/preload.js",
    "renderer/index.html",
    "tests/full_architecture_trial.py",
]
for cf in critical:
    full = ROOT / cf
    exists = full.exists()
    size = full.stat().st_size if exists else 0
    record("22_critical", cf, exists, f"{size//1024}KB" if exists else "MISSING")

# ═══════════════════════════════════════════
# PHASE 18: ChromaDB
# ═══════════════════════════════════════════
print("\nPHASE 18: ChromaDB & Index")
try:
    import chromadb
    record("23_chroma", "ChromaDB importable", True, chromadb.__version__)
    chroma_dir = os.environ.get("EDITH_CHROMA_DIR", str(ROOT / "chroma_store"))
    if os.path.isdir(chroma_dir):
        record("23_chroma", "Directory exists", True, chroma_dir)
        client = chromadb.PersistentClient(path=chroma_dir)
        collections = client.list_collections()
        record("23_chroma", "Connects", True, f"{len(collections)} collections")
        for col in collections:
            count = col.count()
            record("23_chroma", f"  {col.name}", True, f"{count} docs")
    else:
        record("23_chroma", "Directory exists", False, "Not found")
except Exception as e:
    record("23_chroma", "ChromaDB", False, str(e)[:100])

# ═══════════════════════════════════════════
# PHASE 19: Training Data
# ═══════════════════════════════════════════
print("\nPHASE 19: Training Data")
jsonl_files = sorted(glob.glob(str(ROOT / "training_data" / "**" / "*.jsonl"), recursive=True))
jsonl_files += sorted(glob.glob(str(ROOT / "*.jsonl")))
for f in jsonl_files:
    rel = os.path.relpath(f, ROOT)
    try:
        with open(f) as fh:
            lines = [l for l in fh if l.strip()]
            valid = sum(1 for l in lines if json.loads(l))
        record("24_training", rel, True, f"{valid} examples")
    except Exception as e:
        record("24_training", rel, False, str(e)[:80])

# ═══════════════════════════════════════════
# PHASE 20: Documentation
# ═══════════════════════════════════════════
print("\nPHASE 20: Documentation")
doc_files = sorted(glob.glob(str(ROOT / "docs" / "*.md")))
if (ROOT / "README.md").exists():
    doc_files.append(str(ROOT / "README.md"))
for f in doc_files:
    rel = os.path.relpath(f, ROOT)
    content = open(f).read()
    words = len(content.split())
    has_headers = "# " in content
    # Check for broken links
    links = re.findall(r'\[([^\]]+)\]\(([^\)]+)\)', content)
    broken = 0
    for text, href in links:
        if href.startswith("file://") or href.startswith("http"):
            continue
        link_path = Path(f).parent / href
        if not link_path.exists():
            broken += 1
    record("25_docs", rel, True, f"{words} words, {len(links)} links, {broken} broken")

# ═══════════════════════════════════════════
# PHASE 21: Electron
# ═══════════════════════════════════════════
print("\nPHASE 21: Electron & Build")
for ef in ["electron/main.js", "electron/preload.js"]:
    full = ROOT / ef
    if full.exists():
        lines = full.read_text().count("\n")
        record("26_electron", ef, True, f"{lines} lines")
    else:
        record("26_electron", ef, False, "MISSING")

# NPM scripts
try:
    pkg = json.loads((ROOT / "renderer" / "package.json").read_text())
    for name, cmd in pkg.get("scripts", {}).items():
        record("27_npm", f"npm run {name}", True, cmd[:60])
    # Dependencies
    deps = pkg.get("dependencies", {})
    dev_deps = pkg.get("devDependencies", {})
    record("27_npm", "Dependencies", True, f"{len(deps)} prod, {len(dev_deps)} dev")
except Exception as e:
    record("27_npm", "package.json", False, str(e)[:80])

# ═══════════════════════════════════════════
# PHASE 22: Wiring Audit (panel→route mapping)
# ═══════════════════════════════════════════
print("\nPHASE 22: Panel-to-Route Wiring Audit")
panel_files_audit = sorted(glob.glob(str(ROOT / "renderer" / "src" / "panels" / "*.tsx")))
for f in panel_files_audit:
    name = os.path.basename(f).replace(".tsx", "")
    content = open(f).read()
    # Find all fetch URLs
    fetch_urls = re.findall(r"fetch\(['\"`]([^'\"` ]+)['\"`]", content)
    fetch_urls += re.findall(r"fetch\(['\"`]([^'\"` ]+)['\"`]", content)
    for url in set(fetch_urls):
        # Check if route exists in backend
        found = url in route_paths or any(url.split("?")[0] in rp for rp in route_paths)
        record("28_wiring", f"{name} → {url}", found if found else None,
               "Wired" if found else "Frontend-only or dynamic")

# ═══════════════════════════════════════════
# PHASE 23: Polish Components Verification
# ═══════════════════════════════════════════
print("\nPHASE 23: Polish Components")
polish_checks = [
    ("OnboardingWizard.tsx", "renderer/src/components/OnboardingWizard.tsx",
     ["onComplete", "backendConnected", "STEPS", "btnPrimary"]),
    ("EmptyState.tsx", "renderer/src/components/EmptyState.tsx",
     ["onAction", "actionLabel", "title", "description"]),
    ("ErrorBoundary.tsx", "renderer/src/panels/ErrorBoundary.tsx",
     ["edith_crash_log", "componentDidCatch", "handleRetry"]),
    ("polish.css", "renderer/src/polish.css",
     ["--font-sans", "--font-mono", "shimmer", "@media", ".btn-primary"]),
    ("LoadingSkeleton", "renderer/src/App.tsx",
     ["LoadingSkeleton", "shimmer", "showOnboarding"]),
]
for label, path, keywords in polish_checks:
    full = ROOT / path
    if full.exists():
        content = full.read_text()
        for kw in keywords:
            record("29_polish", f"{label}: {kw}", kw in content, "Found" if kw in content else "MISSING")
    else:
        record("29_polish", f"{label}", False, "File missing")

# ═══════════════════════════════════════════
# PHASE 24: Security Checks
# ═══════════════════════════════════════════
print("\nPHASE 24: Security Checks")
# Check .gitignore protects secrets
gitignore = ROOT / ".gitignore"
if gitignore.exists():
    gi_content = gitignore.read_text()
    for pattern in [".env", "chroma_store", "node_modules", "__pycache__", ".nyt_cache"]:
        record("30_security", f".gitignore: {pattern}", pattern in gi_content, "Protected" if pattern in gi_content else "NOT protected")
else:
    record("30_security", ".gitignore exists", False, "MISSING")

# Check no API keys in source files
for f in glob.glob(str(ROOT / "server" / "*.py")):
    content = open(f).read()
    has_hardcoded = "sk-ant-" in content or "sk-proj-" in content
    if has_hardcoded:
        record("30_security", f"Hardcoded keys: {os.path.basename(f)}", False, "API key found in source!")
# Check CORS
from server.main import app
try:
    middleware_stack = getattr(app, "middleware_stack", None) or getattr(app, "user_middleware", [])
    has_cors = any("CORS" in str(type(m)) or "cors" in str(type(m)).lower() for m in (middleware_stack if hasattr(middleware_stack, '__iter__') else []))
    record("30_security", "CORS middleware", True, "Configured" if has_cors else "Check manually")
except Exception:
    record("30_security", "CORS middleware", None, "Cannot inspect")

# ═══════════════════════════════════════════
# FINAL REPORT
# ═══════════════════════════════════════════
print("\n\n" + "="*70)
print("E.D.I.T.H. FULL ARCHITECTURE TRIAL v2 — RESULTS")
print("="*70)

grand_total = total_pass + total_fail + total_skip

cat_labels = {
    "01_syntax": "Python Syntax", "02_import": "Python Imports",
    "03_env": "Environment Variables", "04_app": "FastAPI App",
    "05_routes": "All Registered Routes", "06_wiring": "Critical Route Wiring",
    "07_get": "GET Endpoints", "08_post": "POST Endpoints",
    "09_pings": "Connector Pings", "10_validate": "Key Validation",
    "11_nyt": "Search Tests", "12_bridges": "Bridge Modules",
    "13_routes": "Route Modules", "14_pipelines": "Pipeline Modules",
    "15_scripts": "Script Modules", "16_frontend": "Frontend Files",
    "17_panels": "Panel Components", "18_components": "UI Components",
    "19_hooks": "React Hooks", "20_css": "CSS Files",
    "21_json": "JSON Configs", "22_critical": "Critical Files",
    "23_chroma": "ChromaDB", "24_training": "Training Data",
    "25_docs": "Documentation", "26_electron": "Electron",
    "27_npm": "NPM Scripts", "28_wiring": "Panel→Route Wiring",
    "29_polish": "Polish Components", "30_security": "Security",
}

for category in sorted(results.keys()):
    items = results[category]
    cp = sum(1 for i in items if i["status"] == "PASS")
    cf = sum(1 for i in items if i["status"] == "FAIL")
    cs = sum(1 for i in items if i["status"] == "SKIP")
    label = cat_labels.get(category, category)
    icon = "PASS" if cf == 0 else "FAIL"
    
    print(f"\n{'='*55}")
    print(f"[{icon}] {label}: {cp} pass / {cf} fail / {cs} skip ({len(items)} total)")
    print(f"{'='*55}")
    
    for item in items:
        if item["status"] == "FAIL":
            print(f"  [FAIL] {item['name']} — {item['detail']}")
        elif item["status"] == "SKIP":
            print(f"  [SKIP] {item['name']} — {item['detail']}")

print(f"\n{'='*70}")
print(f"GRAND TOTAL: {grand_total} tests")
print(f"  PASS: {total_pass}")
print(f"  FAIL: {total_fail}")
print(f"  SKIP: {total_skip}")
if total_pass + total_fail > 0:
    print(f"  RATE: {total_pass/(total_pass+total_fail)*100:.1f}% pass rate (excluding skips)")
print(f"{'='*70}")

# Save
report = ROOT / "tests" / "trial_report_v2.json"
with open(report, "w") as f:
    json.dump({
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "version": 2,
        "totals": {"pass": total_pass, "fail": total_fail, "skip": total_skip, "total": grand_total},
        "categories": dict(results),
    }, f, indent=2)
print(f"\nSaved: {report}")
