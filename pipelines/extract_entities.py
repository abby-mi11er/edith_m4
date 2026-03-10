"""
Pipeline: extract_entities.py
Hybrid extraction: Gemini Flash for rich semantic claims + regex fallback.

Source: EDITH_APP_DATA_DIR/ontology/objects/papers.json + Raw Text from Files
Target: EDITH_APP_DATA_DIR/ontology/objects/{claims.json, experiments.json}

The Gemini extractor catches claims in any academic domain (political science,
IR theory, comparative politics) rather than only CS/ML phrasing.
"""
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from edith.env import load_env, get_app_data_dir, get_data_root, read_doc_text


# ---------------------------------------------------------------------------
# Gemini-based extraction (primary)
# ---------------------------------------------------------------------------
CLAIM_PROMPT = """You are an academic research analyst. Extract the {max_claims} most important empirical claims from this paper excerpt.

For each claim, return a JSON array of objects with:
- "text": the claim stated clearly in one sentence
- "evidence": what evidence or data the author cites to support it
- "methodology": the method used (survey, case study, regression, experiment, etc.)
- "confidence": your confidence this is a genuine empirical claim (0.0-1.0)

Only return the JSON array, no other text.

Paper excerpt:
{text}"""

EXPERIMENT_PROMPT = """You are a research methods expert. Extract all quantitative findings from this paper excerpt.

For each finding, return a JSON array of objects with:
- "metric": what was measured (e.g., "voter turnout", "GDP growth", "correlation coefficient")
- "value": the reported value (e.g., "0.73", "15%", "statistically significant at p<0.05")
- "context": one-sentence description of the experimental/analytical context
- "methodology": the method (regression, t-test, diff-in-diff, survey experiment, etc.)

Only return the JSON array, no other text.

Paper excerpt:
{text}"""


def _parse_json_response(text: str) -> list:
    """Parse JSON array from a model response, handling markdown fences."""
    text = text.strip()
    # Strip markdown fences
    if text.startswith("```"):
        lines = text.split("\n")
        text = "\n".join(lines[1:])
        if text.endswith("```"):
            text = text[:-3]
    text = text.strip()
    try:
        result = json.loads(text)
        return result if isinstance(result, list) else []
    except json.JSONDecodeError:
        # Try to find a JSON array in the response
        match = re.search(r'\[.*\]', text, re.DOTALL)
        if match:
            try:
                return json.loads(match.group())
            except json.JSONDecodeError:
                pass
    return []


def extract_claims_gemini(text: str, paper_id: str, model, max_claims: int = 10) -> list:
    """Use Gemini Flash to extract claims from paper text."""
    # Take first 8000 chars to stay within token limits while getting good coverage
    snippet = text[:8000]
    prompt = CLAIM_PROMPT.format(max_claims=max_claims, text=snippet)

    try:
        response = model.generate_content(prompt)
        items = _parse_json_response(response.text)
        claims = []
        for idx, item in enumerate(items[:max_claims]):
            claims.append({
                "id": f"{paper_id}_claim_{idx}",
                "type": "Claim",
                "properties": {
                    "text": item.get("text", ""),
                    "evidence": item.get("evidence", ""),
                    "methodology": item.get("methodology", ""),
                    "paper_id": paper_id,
                    "confidence": float(item.get("confidence", 0.8)),
                    "extraction_method": "gemini",
                }
            })
        return claims
    except Exception as e:
        print(f"  [gemini] claim extraction failed for {paper_id}: {e}")
        return []


def extract_experiments_gemini(text: str, paper_id: str, model) -> list:
    """Use Gemini Flash to extract quantitative findings."""
    snippet = text[:8000]
    prompt = EXPERIMENT_PROMPT.format(text=snippet)

    try:
        response = model.generate_content(prompt)
        items = _parse_json_response(response.text)
        experiments = []
        for idx, item in enumerate(items):
            experiments.append({
                "id": f"{paper_id}_exp_{idx}",
                "type": "Experiment",
                "properties": {
                    "metric": item.get("metric", ""),
                    "value": item.get("value", ""),
                    "context": item.get("context", ""),
                    "methodology": item.get("methodology", ""),
                    "paper_id": paper_id,
                    "extraction_method": "gemini",
                }
            })
        return experiments
    except Exception as e:
        print(f"  [gemini] experiment extraction failed for {paper_id}: {e}")
        return []


# ---------------------------------------------------------------------------
# Regex-based extraction (fallback)
# ---------------------------------------------------------------------------
def extract_claims_regex(text: str, paper_id: str, max_claims: int = 10) -> list:
    """Original regex-based extraction for when Gemini is unavailable."""
    sentences = re.split(r'(?<=[.!?])\s+', text)
    markers = [
        "we show", "we find", "we demonstrate", "we propose", "we argue",
        "results show", "results indicate", "results suggest",
        "evidence shows", "evidence suggests", "data show", "data suggest",
        "analysis reveals", "analysis shows", "findings indicate", "findings suggest",
        "this paper argues", "this study finds", "this article demonstrates",
        "our results", "the results", "our findings",
    ]
    claims = []

    for idx, sent in enumerate(sentences):
        if len(sent) < 20:
            continue
        low = sent.lower()
        if any(m in low for m in markers):
            claim_id = f"{paper_id}_claim_{idx}"
            claims.append({
                "id": claim_id,
                "type": "Claim",
                "properties": {
                    "text": sent.strip(),
                    "paper_id": paper_id,
                    "confidence": 0.6,
                    "extraction_method": "regex",
                }
            })
            if len(claims) >= max_claims:
                break
    return claims


def extract_experiments_regex(text: str, paper_id: str) -> list:
    """Original regex-based experiment extraction."""
    experiments = []
    patterns = [
        r"(accuracy|f1[- ]?score|auc|precision|recall|r-squared|r²|coefficient|p-value|p\s*[<>=]\s*[0-9.])\s*(?:of|is|:|=)?\s*([0-9.]+%?)",
        r"(achieves|yields|obtains)\s*([0-9.]+%?)\s*(accuracy|f1)",
        r"(statistically\s+significant|significant\s+at)\s*(?:at\s+)?(?:the\s+)?([0-9.]+%?\s*(?:level|percent)?)",
    ]

    for pat in patterns:
        matches = re.findall(pat, text, re.I)
        for i, m in enumerate(matches):
            val = m[1] if len(m) > 1 and m[1] and m[1][0].isdigit() else m[0]
            metric = m[0] if not m[0][0].isdigit() else (m[2] if len(m) > 2 else "metric")

            experiments.append({
                "id": f"{paper_id}_exp_{i}",
                "type": "Experiment",
                "properties": {
                    "metric": str(metric),
                    "value": str(val),
                    "paper_id": paper_id,
                    "extraction_method": "regex",
                }
            })
    return experiments


# ---------------------------------------------------------------------------
# Pipeline entrypoint
# ---------------------------------------------------------------------------
def run_pipeline():
    load_env()

    app_data = get_app_data_dir()
    objects_dir = app_data / "ontology" / "objects"

    papers_file = objects_dir / "papers.json"
    if not papers_file.exists():
        print("No papers.json found. Run ingest_papers.py first.")
        return

    papers = json.loads(papers_file.read_text(encoding="utf-8"))

    # Resolve library path
    data_root = get_data_root()
    if data_root.name == "library":
        library_root = data_root
    else:
        library_root = data_root / "library"

    # Try to initialize Gemini Flash (primary extractor)
    model = None
    try:
        import google.generativeai as genai
        api_key = os.environ.get("GOOGLE_API_KEY", "").strip()
        if api_key:
            genai.configure(api_key=api_key)
            model = genai.GenerativeModel("gemini-2.5-flash")
            print("✅ Using Gemini Flash for entity extraction")
        else:
            print("⚠️  No GOOGLE_API_KEY — falling back to regex extraction")
    except ImportError:
        print("⚠️  google-generativeai not installed — falling back to regex extraction")

    all_claims = []
    all_experiments = []

    print(f"Extracting entities from {len(papers)} papers...")

    for i, p in enumerate(papers):
        rel_path = p["properties"].get("pdf_path")
        if not rel_path:
            continue

        full_path = library_root / rel_path
        if not full_path.exists():
            continue

        text = read_doc_text(full_path, max_chars=50000)
        if not text:
            continue

        paper_id = p["id"]

        if model:
            # Use Gemini (with regex fallback on failure)
            claims = extract_claims_gemini(text, paper_id, model)
            if not claims:
                claims = extract_claims_regex(text, paper_id)
            exps = extract_experiments_gemini(text, paper_id, model)
            if not exps:
                exps = extract_experiments_regex(text, paper_id)
        else:
            claims = extract_claims_regex(text, paper_id)
            exps = extract_experiments_regex(text, paper_id)

        all_claims.extend(claims)
        all_experiments.extend(exps)

        if i % 10 == 0:
            gemini_claims = sum(1 for c in all_claims if c["properties"].get("extraction_method") == "gemini")
            print(f"  [{i}/{len(papers)}] {len(all_claims)} claims ({gemini_claims} via Gemini), {len(all_experiments)} experiments")

    # Save
    objects_dir.mkdir(parents=True, exist_ok=True)
    (objects_dir / "claims.json").write_text(json.dumps(all_claims, indent=2, ensure_ascii=False))
    (objects_dir / "experiments.json").write_text(json.dumps(all_experiments, indent=2, ensure_ascii=False))

    gemini_claims = sum(1 for c in all_claims if c["properties"].get("extraction_method") == "gemini")
    regex_claims = len(all_claims) - gemini_claims
    print(f"\n{'='*50}")
    print(f"EXTRACTION COMPLETE")
    print(f"{'='*50}")
    print(f"Claims:      {len(all_claims)} ({gemini_claims} Gemini, {regex_claims} regex)")
    print(f"Experiments: {len(all_experiments)}")
    print(f"{'='*50}")


if __name__ == "__main__":
    run_pipeline()
