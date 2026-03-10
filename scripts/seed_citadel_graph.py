#!/usr/bin/env python3
"""
Seed the Citadel Knowledge Graph with core concepts.

Bootstraps the citadel_graph ChromaDB collection by running a few seed
documents through the GraphVectorEngine pipeline, which extracts entities
(THEORY, METHOD, DATASET, AUTHOR, CONCEPT) and relationships.

Usage:
    python scripts/seed_citadel_graph.py
    make seed-graph
"""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from server.graph_vector_engine import GraphVectorEngine

SEED_TEXTS = [
    {
        "label": "institutional_choice",
        "text": (
            "Ostrom's institutional analysis and development framework argues that "
            "institutional choice shapes collective action outcomes. Path dependence "
            "in welfare state design constrains future policy options. Pierson demonstrates "
            "that policy feedback creates self-reinforcing dynamics that make retrenchment "
            "difficult. Mettler's work on the submerged state shows how tax expenditures "
            "hide government intervention from citizens, creating adverse selection in "
            "political support. Administrative burden theory, developed by Herd and Moynihan, "
            "explains how learning costs, compliance costs, and psychological costs reduce "
            "take-up rates in social programs. Street-level bureaucracy, as Lipsky argues, "
            "means that frontline workers exercise significant discretion in policy implementation."
        ),
    },
    {
        "label": "quantitative_methods",
        "text": (
            "Regression discontinuity design (RDD) provides strong causal identification "
            "when treatment assignment depends on a continuous running variable crossing "
            "a threshold. Difference-in-differences (DiD) estimates causal effects by "
            "comparing changes over time between treatment and control groups. Propensity "
            "score matching addresses selection bias by balancing covariates between groups. "
            "OLS regression with fixed effects controls for time-invariant unobserved "
            "heterogeneity. Synthetic control methods construct a counterfactual from a "
            "weighted combination of control units. The V-Dem dataset measures democracy "
            "across multiple dimensions. ANES provides individual-level political behavior data. "
            "Bayesian inference allows incorporating prior knowledge into statistical estimation."
        ),
    },
    {
        "label": "state_capacity",
        "text": (
            "State capacity determines government effectiveness in implementing policy. "
            "Mann distinguishes between despotic power (power over society) and "
            "infrastructural power (power through society). Extractive capacity "
            "enables revenue collection, while administrative capacity enables service "
            "delivery. Fukuyama argues that state building precedes democratization. "
            "Acemoglu and Robinson's framework links inclusive institutions to long-run "
            "economic growth. Devolution transfers authority from central to subnational "
            "governments. New public management promotes privatization and market-based "
            "governance. Crowding out occurs when government spending displaces private "
            "investment. Moral hazard arises when insurance reduces incentives for risk "
            "prevention. Tilly's model explains state formation through war-making and "
            "extraction. Quality of Government data measures bureaucratic quality across countries."
        ),
    },
    {
        "label": "nonprofit_governance",
        "text": (
            "Nonprofit organizations serve as intermediaries between government and citizens "
            "in service delivery. Principal-agent theory explains accountability challenges "
            "when donors delegate to nonprofits. Aldrich examines how political institutions "
            "shape nonprofit advocacy strategies. Social capital theory suggests that "
            "civic participation builds trust and reciprocity. Local governance structures "
            "determine whether nonprofit-government partnerships succeed. Blame avoidance "
            "strategies lead elected officials to delegate controversial programs to "
            "nonprofits. The Fragile States Index identifies countries with weak governance. "
            "Correlates of War data tracks international conflict patterns."
        ),
    },
]


def main():
    print("🧠 Seeding Citadel Knowledge Graph...")
    engine = GraphVectorEngine()

    for seed in SEED_TEXTS:
        # Write seed text to a temp file and ingest
        import tempfile
        with tempfile.NamedTemporaryFile(mode="w", suffix=".txt", delete=False) as f:
            f.write(seed["text"])
            tmp_path = f.name

        result = engine.ingest_document(tmp_path, source_label=seed["label"])
        os.unlink(tmp_path)

        if "error" in result:
            print(f"  ❌ {seed['label']}: {result['error']}")
        else:
            print(f"  ✓ {seed['label']}: {result['chunks_created']} chunks, "
                  f"{result['entities_extracted']} entities, "
                  f"{result['relationships_found']} relationships")

    stats = engine.get_graph_stats()
    print(f"\n📊 Graph Stats:")
    print(f"  Entities:      {stats['total_entities']}")
    print(f"  Relationships: {stats['total_relationships']}")
    print(f"  Entity types:  {stats['entity_types']}")
    print(f"  Hub entities:  {[h['name'] for h in stats['hub_entities'][:5]]}")


if __name__ == "__main__":
    main()
