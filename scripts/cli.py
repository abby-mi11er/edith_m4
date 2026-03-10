#!/usr/bin/env python3
"""
E.D.I.T.H. Unified CLI — §IMP-9.1
====================================
Single entry point for all E.D.I.T.H. operations.

Usage:
    edith index [--dir PATH]           Index documents into ChromaDB
    edith train [--file FILE]          Run training pipeline
    edith eval  [--suite SUITE]        Run evaluation benchmark
    edith health                       Check system health
    edith costs                        Show session API costs
    edith sim   [--months N]           Run agent-based simulation
    edith audit [--last N]             Show recent audit events
    edith brief                        Generate morning briefing
"""

import argparse
import json
import os
import sys

# Ensure project root is on path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def cmd_index(args):
    """Index documents into ChromaDB."""
    from scripts.chroma_index import main as index_main
    index_main()


def cmd_train(args):
    """Run training pipeline."""
    from scripts.run_training_pipeline import main as train_main
    train_main()


def cmd_eval(args):
    """Run evaluation benchmark."""
    from scripts.eval_benchmark import main as eval_main
    eval_main()


def cmd_health(args):
    """Check system health."""
    from server.infrastructure import get_system_health
    health = get_system_health()
    print(f"\n🏥 System Health: {health['health_score']}/100 ({health['label']})")
    for component, info in health.get("components", {}).items():
        print(f"  {component}: {info['score']}/{info['max']}")
    print()


def cmd_costs(args):
    """Show session API costs."""
    from server.backend_logic import get_session_costs
    costs = get_session_costs()
    print(f"\n💰 Session Costs:")
    print(f"  Requests:      {costs['request_count']}")
    print(f"  Input tokens:  {costs['total_input_tokens']:,}")
    print(f"  Output tokens: {costs['total_output_tokens']:,}")
    print(f"  Total cost:    ${costs['total_cost_usd']:.4f}")
    if costs.get("by_model"):
        print(f"\n  Per-model breakdown:")
        for model, info in costs["by_model"].items():
            print(f"    {model}: {info['calls']} calls, ${info['cost_usd']:.4f}")
    print()


def cmd_sim(args):
    """Run agent-based simulation."""
    from server.simulation_deck import AgentBasedModel
    n_months = args.months or 12
    print(f"\n🔬 Running {n_months}-month simulation...")
    model = AgentBasedModel(n_agents=1000)
    pop = model.populate()
    print(f"  Agents: {pop['agents_created']}, Source: {pop.get('census_source', 'synthetic')}")
    result = model.simulate_months(n_months)
    print(f"  Final anger:  {result['final_state']['mean_anger']:.4f}")
    print(f"  Final turnout: {result['final_state']['voter_turnout']:.4f}")
    print(f"  Elapsed: {result['total_elapsed_ms']:.0f}ms")
    print()


def cmd_audit(args):
    """Show recent audit events."""
    vault_path = os.path.join(
        os.environ.get("EDITH_DATA_ROOT", "."), "ARTEFACTS", ".security_log.jsonl"
    )
    n = args.last or 10
    if os.path.exists(vault_path):
        with open(vault_path) as f:
            lines = f.readlines()
        print(f"\n📋 Last {n} audit events:")
        for line in lines[-n:]:
            try:
                event = json.loads(line)
                print(f"  [{event.get('event', '?')}] {line.strip()[:120]}")
            except json.JSONDecodeError:
                pass
    else:
        print("No audit log found.")
    print()


def cmd_brief(args):
    """Generate morning briefing."""
    from server.jarvis_layer import OvernightSandbox
    sandbox = OvernightSandbox()
    briefing = sandbox.generate_morning_briefing()
    print(f"\n☀️ Morning Briefing:")
    print(json.dumps(briefing, indent=2, default=str))
    print()


def main():
    parser = argparse.ArgumentParser(
        prog="edith",
        description="E.D.I.T.H. — Unified CLI for research operations",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__,
    )
    sub = parser.add_subparsers(dest="command", help="Available commands")

    sub.add_parser("index", help="Index documents into ChromaDB")
    sub.add_parser("train", help="Run training pipeline")
    sub.add_parser("eval", help="Run evaluation benchmark")
    sub.add_parser("health", help="Check system health (0-100)")
    sub.add_parser("costs", help="Show session API costs")

    sim_p = sub.add_parser("sim", help="Run agent-based simulation")
    sim_p.add_argument("--months", type=int, default=12, help="Months to simulate")

    audit_p = sub.add_parser("audit", help="Show recent audit events")
    audit_p.add_argument("--last", type=int, default=10, help="Number of events")

    sub.add_parser("brief", help="Generate morning briefing")

    args = parser.parse_args()

    commands = {
        "index": cmd_index, "train": cmd_train, "eval": cmd_eval,
        "health": cmd_health, "costs": cmd_costs, "sim": cmd_sim,
        "audit": cmd_audit, "brief": cmd_brief,
    }

    if args.command in commands:
        commands[args.command](args)
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
