"""Independent finite fixtures and negative controls for proof checking."""

from copy import deepcopy
import unittest

from src.compatibility.check import gaps, verify


S0, S1, S2 = "state_0", "state_1", "state_2"


def requirement(predicate, horizon=2):
    return {"format": "sbs.evaluate/1", "unit": "action", "environment": "synthetic",
            "initial": [S0], "actions": ["a"], "H": horizon, "role": "synthetic obligation", "forbidden": predicate}


def requests():
    return [requirement(["read", "outcome", "blocked"]), requirement(["read", "outcome", "uncertain"]),
            requirement(["eq", ["read", "outcome", "severity"], ["lit", "red"]])]


def option(name, *branches):
    return {"id": name, "branches": [{"to": target, "outcome": {"kind": "return", **outcome}}
                                     for target, outcome in branches]}


def design():
    good = {"blocked": False, "uncertain": False, "severity": "green"}
    bad = {"blocked": True, "severity": "red"}
    return {"format": "sbs.design/1", "environment": "synthetic", "unit": "action", "initial": [S0],
            "states": [{"id": sid, "values": {"tag": sid}, "enabled": ["a"] if sid != S2 else []} for sid in (S0, S1, S2)],
            "actions": [{"id": "a", "params": {}, "choices": {}}],
            "rows": [{"stateId": S0, "actionId": "a", "open": False,
                      "options": [option("first", (S1, good)), option("alternate", (S1, good))]},
                     {"stateId": S1, "actionId": "a", "open": False,
                      "options": [option("red", (S2, good), (S2, bad)), option("blue", (S2, bad), (S2, bad))]}]}


def reply(name, branch, violations=(), unresolved=()):
    return {"option": name, "branch": branch, "violations": list(violations), "unresolved": list(unresolved)}


def obstruction(state, *replies):
    return {"stateId": state, "actionId": "a", "replies": list(replies)}


def policy(state, option_id):
    return {"stateId": state, "actionId": "a", "option": option_id}


def certificate():
    return {"status": "UNSAT", "guaranteed": 1, "possible": 1,
            "lower": {S0: 1, S1: 0, S2: 2}, "upper": {S0: 1, S1: 0, S2: 2},
            "policy": [policy(S0, "first")],
            "obstruction": [obstruction(S0, reply("first", 0), reply("alternate", 0)),
                            obstruction(S1, reply("red", 1, (0, 2), (1,)), reply("blue", 0, (0, 2), (1,)))]}


class CompatibilityVerifierTest(unittest.TestCase):
    def test_issuer_output_checks_on_a_schema_qualified_design(self):
        from src.compatibility.schema import validate
        from src.compatibility.solve import solve

        model, requirements = design(), requests()
        validate(model, requirements)
        issued = solve(model, requirements)
        self.assertEqual(issued["lower"], {S0: 1, S1: 0, S2: 2})
        self.assertIs(verify(model, requirements, issued), True)

    def test_valid_alternative_strategies_and_branch_witnesses_are_accepted(self):
        first = certificate()
        self.assertIs(verify(design(), requests(), first), True)
        other = deepcopy(first)
        other["policy"][0]["option"] = "alternate"
        other["obstruction"][1]["replies"][1]["branch"] = 1
        other["obstruction"][1]["replies"].reverse()
        other["obstruction"].reverse()
        self.assertIs(verify(design(), requests(), other), True)

    def test_forged_ranks_totals_or_policy_are_rejected(self):
        for field, value in [
            ("lower", {S0: True, S1: 0, S2: 2}), ("lower", {S0: 1.0, S1: 0, S2: 2}),
            ("lower", {S0: 0, S1: 0, S2: 2}), ("upper", {S0: 2, S1: 0, S2: 2}),
            ("upper", {S0: 1, S1: 0, S2: 2, "foreign": 2}), ("guaranteed", True),
            ("possible", 2), ("status", "SAT"), ("policy", []), ("policy", [policy(S0, "red")]),
            ("policy", [policy(S0, "first"), policy(S0, "first")]),
        ]:
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                verify(design(), requests(), {**certificate(), field: value})

    def test_obstruction_needs_a_sufficient_branch_and_exact_rule_indices(self):
        for changed in [reply("red", 0), reply("red", True, (0, 2), (1,)), reply("red", 1, (0, 2), (True,)),
                        reply("red", 1, (2, 0), (1,)), reply("red", 1, (0, 2), ()), reply("red", 1, (0, 0, 2), (1,))]:
            forged = certificate()
            forged["obstruction"][1]["replies"][0] = changed
            with self.subTest(reply=changed), self.assertRaises(ValueError):
                verify(design(), requests(), forged)
        missing = certificate()
        missing["obstruction"][1]["replies"].pop()
        with self.assertRaisesRegex(ValueError, "omits"):
            verify(design(), requests(), missing)
        duplicate = certificate()
        duplicate["obstruction"][1]["replies"].append(duplicate["obstruction"][1]["replies"][0])
        with self.assertRaisesRegex(ValueError, "repeated"):
            verify(design(), requests(), duplicate)
        old = requests()
        with self.assertRaisesRegex(ValueError, "indices differ"):
            verify(design(), [old[1], old[0], old[2]], certificate())

    def test_open_response_keeps_the_upper_rank_and_preserves_known_lower_options(self):
        model = design()
        model["rows"][1]["open"] = True
        open_proof = {**certificate(), "status": "UNKNOWN", "possible": 2,
                      "upper": {S0: 2, S1: 2, S2: 2}, "obstruction": []}
        self.assertIs(verify(model, requests(), open_proof), True)
        at = {"stateId": S1, "actionId": "a"}
        self.assertEqual(gaps(model, requests()), [{**at, "kind": "OPEN_RESPONSES"}, *[
            {**at, "kind": "MONITOR_GAP", "option": option_id, "branch": index, "unresolved": [1]}
            for option_id, index in [("red", 1), ("blue", 0), ("blue", 1)]
        ]])
        model["rows"][1]["options"].append(option("safe", (S2, {"blocked": False, "uncertain": False, "severity": "green"})))
        rank = {S0: 2, S1: 2, S2: 2}
        safe = {**open_proof, "status": "SAT", "guaranteed": 2, "lower": rank,
                "policy": [policy(S0, "first"), policy(S1, "safe")]}
        self.assertIs(verify(model, requests(), safe), True)
        wrong_policy = {**safe, "policy": [policy(S0, "first"), policy(S1, "red")]}
        with self.assertRaisesRegex(ValueError, "support the lower rank"):
            verify(model, requests(), wrong_policy)

    def test_open_action_cannot_be_used_for_an_obstruction(self):
        model = design()
        model["actions"].append({"id": "other", "params": {}, "choices": {}})
        model["states"][1]["enabled"].append("other")
        model["rows"].append({"stateId": S1, "actionId": "other", "open": True, "options": []})
        requirements = [{**req, "actions": ["a", "other"]} for req in requests()]
        self.assertIs(verify(model, requirements, certificate()), True)
        forged = certificate()
        forged["obstruction"][1] = {"stateId": S1, "actionId": "other", "replies": []}
        with self.assertRaisesRegex(ValueError, "closed action"):
            verify(model, requirements, forged)

    def test_zero_requirements_with_horizon_and_zero_horizon(self):
        rank = {S0: 2, S1: 2, S2: 2}
        no_requirements = {"status": "SAT", "guaranteed": 2, "possible": 2, "lower": rank, "upper": rank,
                           "policy": [policy(S0, "first"), policy(S1, "red")], "obstruction": []}
        self.assertIs(verify(design(), [], no_requirements, horizon=2), True)
        for missing in (None, True):
            with self.assertRaises(ValueError):
                verify(design(), [], no_requirements, horizon=missing)
        zero = {**no_requirements, "guaranteed": 0, "possible": 0, "lower": dict.fromkeys(rank, 0),
                "upper": dict.fromkeys(rank, 0), "policy": []}
        self.assertIs(verify(design(), [requirement(["lit", True], 0)], zero), True)

    def test_typed_monitor_compilation_and_short_circuit(self):
        model = {"format": "sbs.design/1", "environment": "synthetic", "unit": "action", "initial": [S0],
                 "states": [{"id": S0, "enabled": ["a"], "values": {"flags": [True]}}],
                 "actions": [{"id": "a", "params": {"wanted": 1}, "choices": {}}],
                 "rows": [{"stateId": S0, "actionId": "a", "open": False, "options": [option("safe", (S0, {}))]}]}
        unknown = ["read", "outcome", "missing"]
        monitors = [requirement(["contains", ["read", "before", "flags"], ["read", "params", "wanted"]]),
                    requirement(["not", ["eq", ["array", ["lit", True]], ["read", "afterPrefix", "flags"]]]),
                    requirement(["and", ["lit", False], unknown])]
        known = {"status": "SAT", "guaranteed": 2, "possible": 2, "lower": {S0: 2}, "upper": {S0: 2},
                 "policy": [policy(S0, "safe")], "obstruction": []}
        self.assertIs(verify(model, monitors, known), True)
        monitors[2] = requirement(["and", unknown, ["lit", False]])
        unresolved = {**known, "status": "UNKNOWN", "guaranteed": 0, "lower": {S0: 0}, "policy": []}
        self.assertIs(verify(model, monitors, unresolved), True)
        self.assertEqual(gaps(model, monitors), [{"stateId": S0, "actionId": "a", "kind": "MONITOR_GAP",
                                                  "option": "safe", "branch": 0, "unresolved": [2]}])
        for forbidden in (["and"], ["not", ["lit", 1]], ["read", "before", "flags", False],
                          ["and", ["lit", False], ["read", "journal", 0]]):
            with self.assertRaises(ValueError):
                verify(model, [requirement(forbidden)], known)
