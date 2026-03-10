.PHONY: test serve index lint format clean help architecture-snapshot

help: ## Show this help message
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

test: ## Run all tests
	.venv/bin/python -m pytest tests/ -q

test-verbose: ## Run tests with verbose output
	.venv/bin/python -m pytest tests/ -v --tb=short

test-retrieval: ## Run retrieval integration tests only
	.venv/bin/python -m pytest tests/test_retrieval.py -v --tb=short

serve: ## Start the FastAPI backend server
	.venv/bin/python -m uvicorn server.main:app --host 127.0.0.1 --port 8000 --reload

index: ## Run full re-indexing
	.venv/bin/python chroma_index.py

index-dry-run: ## Dry-run indexing (show what would change)
	.venv/bin/python chroma_index.py --dry-run

lint: ## Lint with ruff
	.venv/bin/python -m ruff check server/ tests/ pipelines/ edith/ --select E,F,W

format: ## Format with ruff
	.venv/bin/python -m ruff format server/ tests/ pipelines/ edith/

sharpen: ## Run the dual-brain sharpening loop
	.venv/bin/python pipelines/dual_brain.py sharpen

eval: ## Run the eval benchmark
	.venv/bin/python scripts/eval_rag.py

audit: ## Run 500+ trial system audit (skip slow Gemini tests)
	.venv/bin/python scripts/trial_500.py --skip-slow

audit-full: ## Run full audit including slow Gemini tests (120s timeout)
	.venv/bin/python scripts/trial_500.py --full

architecture-snapshot: ## Generate docs/architecture_snapshot.json (source + route stats)
	.venv/bin/python scripts/generate_architecture_snapshot.py

seed-graph: ## Bootstrap the Citadel knowledge graph with seed concepts
	.venv/bin/python scripts/seed_citadel_graph.py

doctor: ## Run system health check
	.venv/bin/python scripts/doctor.py

clean: ## Clean caches and temporary files
	find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
	find . -name "*.pyc" -delete 2>/dev/null || true
	rm -rf .pytest_cache .ruff_cache

install: ## Install dependencies into .venv
	python3 -m venv .venv
	.venv/bin/pip install -r requirements.txt
	.venv/bin/pip install -r requirements-dev.txt

desktop: ## Launch the Electron desktop app
	cd electron && npm run dev
