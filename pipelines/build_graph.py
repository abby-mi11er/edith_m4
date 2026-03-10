
"""
Pipeline: build_graph.py
Consolidated Graph Builder — merges PhD-OS artifacts into the D3 graph.

Source: EDITH_APP_DATA_DIR/ontology/objects/{papers.json, claims.json, experiments.json,
        citation_graph.json, bibliography_db.json, glossary_graph.json, chapter_anchors.json}
Target: EDITH_APP_DATA_DIR/graph_viz.json
Logic: Load all PhD-OS Objects -> Create Nodes/Edges -> TF-IDF Similarity -> Export for D3
"""
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

try:
    from edith.env import load_env, get_app_data_dir
except ImportError:
    def load_env():
        try:
            from dotenv import load_dotenv
            load_dotenv(ROOT / ".env", override=False)
        except ImportError:
            pass
    def get_app_data_dir():
        return Path(os.environ.get("EDITH_APP_DATA_DIR",
                    str(Path.home() / "Library" / "Application Support" / "Edith"))).expanduser()


def _load_json(path: Path) -> list | dict:
    """Safely load a JSON file, returning empty list/dict on failure."""
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return []


def run_pipeline():
    load_env()
    app_data = get_app_data_dir()
    objects_dir = app_data / "ontology" / "objects"

    # Load all PhD-OS artifacts
    papers = _load_json(objects_dir / "papers.json")
    claims = _load_json(objects_dir / "claims.json")
    exps = _load_json(objects_dir / "experiments.json")
    citation_graph = _load_json(objects_dir / "citation_graph.json")
    bibliography = _load_json(objects_dir / "bibliography_db.json")
    glossary = _load_json(objects_dir / "glossary_graph.json")
    chapters = _load_json(objects_dir / "chapter_anchors.json")

    if not papers and not isinstance(papers, list):
        print("Missing papers.json.")
        return

    nodes = []
    links = []
    node_ids = set()  # Track to avoid duplicates

    # ── Paper Nodes ──────────────────────────────────────────────────
    for p in papers:
        pid = p.get("id", "")
        if not pid or pid in node_ids:
            continue
        node_ids.add(pid)
        nodes.append({
            "id": pid,
            "label": p.get("properties", {}).get("title", "")[:40],
            "group": "paper",
            "path": p.get("properties", {}).get("pdf_path"),
            "val": 10
        })

    # ── Claim Nodes ──────────────────────────────────────────────────
    for c in claims:
        cid = c.get("id", "")
        if not cid or cid in node_ids:
            continue
        node_ids.add(cid)
        text = c.get("properties", {}).get("text", "")
        method = c.get("properties", {}).get("methodology", "")
        nodes.append({
            "id": cid,
            "label": text[:50] + "..." if len(text) > 50 else text,
            "group": "claim",
            "methodology": method,
            "val": 5
        })
        links.append({
            "source": c.get("properties", {}).get("paper_id", ""),
            "target": cid,
            "type": "SUPPORTS"
        })

    # ── Experiment Nodes ─────────────────────────────────────────────
    for e in exps:
        eid = e.get("id", "")
        if not eid or eid in node_ids:
            continue
        node_ids.add(eid)
        metric = e.get("properties", {}).get("metric", "")
        value = e.get("properties", {}).get("value", "")
        nodes.append({
            "id": eid,
            "label": f"{metric} = {value}",
            "group": "experiment",
            "val": 4
        })
        links.append({
            "source": e.get("properties", {}).get("paper_id", ""),
            "target": eid,
            "type": "REPORTS"
        })

    # ── Citation Graph Edges (PhD-OS) ────────────────────────────────
    citation_count = 0
    if isinstance(citation_graph, dict):
        for src, targets in citation_graph.items():
            if isinstance(targets, list):
                for tgt in targets:
                    links.append({
                        "source": str(src),
                        "target": str(tgt),
                        "type": "CITES"
                    })
                    citation_count += 1
    elif isinstance(citation_graph, list):
        for edge in citation_graph:
            src = edge.get("source") or edge.get("source_doc", "")
            tgt = edge.get("target") or edge.get("cited_doc", "")
            if src and tgt:
                links.append({"source": src, "target": tgt, "type": "CITES"})
                citation_count += 1
    if citation_count:
        print(f"  Added {citation_count} citation edges from PhD-OS citation_graph.json")

    # ── Glossary Nodes ───────────────────────────────────────────────
    glossary_count = 0
    if isinstance(glossary, dict):
        for term, defn in glossary.items():
            term_id = f"glossary_{term.lower().replace(' ', '_')}"
            if term_id in node_ids:
                continue
            node_ids.add(term_id)
            label = term[:30]
            nodes.append({
                "id": term_id,
                "label": label,
                "group": "concept",
                "val": 3
            })
            # Link concept to papers that use it
            if isinstance(defn, dict) and "papers" in defn:
                for paper_ref in defn["papers"]:
                    links.append({"source": paper_ref, "target": term_id, "type": "DEFINES"})
            glossary_count += 1
    elif isinstance(glossary, list):
        for entry in glossary:
            term = entry.get("term", "")
            if not term:
                continue
            term_id = f"glossary_{term.lower().replace(' ', '_')}"
            if term_id in node_ids:
                continue
            node_ids.add(term_id)
            nodes.append({
                "id": term_id,
                "label": term[:30],
                "group": "concept",
                "val": 3
            })
            glossary_count += 1
    if glossary_count:
        print(f"  Added {glossary_count} glossary/concept nodes from PhD-OS")

    # ── Chapter Anchors ──────────────────────────────────────────────
    chapter_count = 0
    if isinstance(chapters, list):
        for ch in chapters:
            ch_id = ch.get("id", "")
            if not ch_id or ch_id in node_ids:
                continue
            node_ids.add(ch_id)
            nodes.append({
                "id": ch_id,
                "label": ch.get("title", "Chapter")[:40],
                "group": "chapter",
                "val": 7
            })
            for ref in ch.get("references", []):
                links.append({"source": ch_id, "target": ref, "type": "REFERENCES"})
            chapter_count += 1
    if chapter_count:
        print(f"  Added {chapter_count} chapter anchor nodes")

    # ── Feedback Loop: Metric Learning ───────────────────────────────
    feedback_file = Path.cwd() / "eval" / "human_feedback.jsonl"
    feedback_scores = {}
    if feedback_file.exists():
        print("Incorporating Human Feedback...")
        lines = feedback_file.read_text().splitlines()
        for line in lines:
            try:
                entry = json.loads(line)
                claim_id = entry.get("item_id")
                label = entry.get("label")
                if label == "positive":
                    feedback_scores[claim_id] = feedback_scores.get(claim_id, 0) + 1.0
                elif label == "negative":
                    feedback_scores[claim_id] = feedback_scores.get(claim_id, 0) - 5.0
            except Exception:
                pass

    # Apply Feedback Weights
    final_links = []
    for link in links:
        target_id = link.get("target", "")
        if target_id in feedback_scores:
            score = feedback_scores[target_id]
            if score < -4.0:
                print(f"  Pruning recalled claim: {target_id}")
                continue
            elif score > 0:
                link["value"] = link.get("value", 1) + (score * 2)
                link["type"] = "VERIFIED"
        final_links.append(link)
    links = final_links

    # ── Similarity Edges (The "Idea Network") ────────────────────────
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity

        print("Computing Idea Network (TF-IDF)...")
        corpus = []
        paper_ids = []
        for p in papers:
            text = p.get("properties", {}).get("title", "") + " " + p.get("properties", {}).get("abstract", "")
            corpus.append(text)
            paper_ids.append(p.get("id", ""))

        if len(corpus) > 1:
            tfidf = TfidfVectorizer(stop_words='english', max_features=1000)
            matrix = tfidf.fit_transform(corpus)
            sims = cosine_similarity(matrix)

            sim_count = 0
            for i in range(len(sims)):
                for j in range(i + 1, len(sims)):
                    if sims[i][j] > 0.3:
                        links.append({
                            "source": paper_ids[i],
                            "target": paper_ids[j],
                            "type": "RELATED",
                            "value": float(round(sims[i][j], 3))
                        })
                        sim_count += 1
            print(f"  Added {sim_count} similarity edges.")
    except ImportError:
        print("  sklearn not found, skipping Idea Network.")

    # ── Save ─────────────────────────────────────────────────────────
    graph_viz = {"nodes": nodes, "links": links}
    out_path = app_data / "graph_viz.json"
    out_path.write_text(json.dumps(graph_viz, indent=2, ensure_ascii=False), encoding="utf-8")

    print(f"\n{'='*50}")
    print(f"GRAPH BUILD COMPLETE")
    print(f"{'='*50}")
    print(f"  Nodes:  {len(nodes)} ({sum(1 for n in nodes if n['group']=='paper')} papers, "
          f"{sum(1 for n in nodes if n['group']=='claim')} claims, "
          f"{sum(1 for n in nodes if n['group']=='experiment')} experiments, "
          f"{sum(1 for n in nodes if n['group']=='concept')} concepts, "
          f"{sum(1 for n in nodes if n['group']=='chapter')} chapters)")
    print(f"  Edges:  {len(links)}")
    print(f"  Output: {out_path}")
    print(f"{'='*50}")


if __name__ == "__main__":
    run_pipeline()
