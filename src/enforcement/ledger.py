"""Which exact source cells does the caller need? Retrospective, pointwise evidence only."""
from scripts.evaluate import documents
from ..environment import contract, game
from ..feedback.runtime import ROOT, digest
from ..obligation import bridge, product
from ..obligation.machine import need
from . import control, storybook
from .domain import census


def stages(proof, scope, horizon):
    doc = documents(ROOT / "experiments/obligation/receipts/storybook-source.json", 1_048_576)
    need(doc["seal"] == proof["origin"]["ledger"], "STALE_LEDGER")
    rule = contract.validate("storybook", proof["request"])
    results = []
    for i, (relation, effects) in enumerate(bridge.stages("storybook", doc)):
        table, _ = product.evaluate(relation, effects, rule, {})
        base = game.arena(table, "all", proof["request"]["always"])
        arena = control.bind(base, storybook.rights(table, "beforeAccept", scope))
        derived = control.synthesize(table, arena)
        solved = derived["solution"]
        rows = {(r["stateId"], r["actionId"]): r for r in table["rows"]}
        gaps = control.forced_gaps(arena)
        for gap in gaps:
            row = rows[gap["stateId"], gap["actionId"]]
            need(row["sourceOutcome"] == "unknown", "OPEN_MONITOR_GAP")
            gap["source"] = row["journal"][0]["sourceCell"]
        results.append({"stage": i, "sourceRelation": digest(relation), "product": digest(table),
                        "added": None if not i else doc["probes"][i - 1]["evidenceRef"],
                        "status": solved["status"], "depth": derived["depth"],
                        "forcedGaps": gaps, "boundsAgreeAtFixpoint":
                            solved["lower"]["layers"][-1] == solved["upper"]["layers"][-1],
                        "reachable": derived.get("reachable"), "rawDomain": census(base, horizon)})
    need(results[-1]["product"] == digest(proof["product"]), "FINAL_PRODUCT_DRIFT")
    return results
