#!/usr/bin/env python3
"""One-shot wiring scan: extracts every /api/ from backend + frontend, diffs them."""
import re, os

backend_routes = set()
server_dir = 'server'

# 1. @app.get/post in main.py
with open(os.path.join(server_dir, 'main.py'), 'r') as f:
    for line in f:
        m = re.search(r'@app\.(get|post|put|delete)\(["\'](/api/[^"\')]+)', line)
        if m:
            backend_routes.add(m.group(2))

# 2. router.get/post in routes/*.py
routes_dir = os.path.join(server_dir, 'routes')
for fname in os.listdir(routes_dir):
    if not fname.endswith('.py') or fname.startswith('__'):
        continue
    with open(os.path.join(routes_dir, fname), 'r') as f:
        content = f.read()
        prefix_m = re.search(r'prefix=["\'](/api/[^"\']+)', content)
        prefix = prefix_m.group(1) if prefix_m else ''
        for m in re.finditer(r'router\.(get|post|put|delete)\(["\'](/[^"\')]*)', content):
            route = m.group(2)
            if route.startswith('/api/'):
                backend_routes.add(route)
            elif prefix:
                backend_routes.add(prefix + route)

# 3. Frontend /api/ URLs
frontend_urls = set()
renderer_dir = 'renderer/src'
for root, dirs, files in os.walk(renderer_dir):
    for fname in files:
        if not fname.endswith(('.tsx', '.ts')):
            continue
        with open(os.path.join(root, fname), 'r') as f:
            content = f.read()
            for m in re.finditer(r'["\'](/api/[a-zA-Z0-9/_.-]+)', content):
                frontend_urls.add(m.group(1).split('?')[0])

# Diff
backend_only = sorted(backend_routes - frontend_urls)
frontend_only = sorted(frontend_urls - backend_routes)
matched = sorted(backend_routes & frontend_urls)

print(f'BACKEND: {len(backend_routes)} | FRONTEND: {len(frontend_urls)} | MATCHED: {len(matched)}')
print()
if backend_only:
    print(f'BACKEND-ONLY ({len(backend_only)}):')
    for r in backend_only:
        print(f'  {r}')
else:
    print('ALL BACKEND ROUTES COVERED IN FRONTEND')
print()
if frontend_only:
    print(f'FRONTEND-ONLY ({len(frontend_only)}):')
    for r in frontend_only:
        print(f'  {r}')
else:
    print('ALL FRONTEND CALLS HAVE BACKEND ROUTES')
