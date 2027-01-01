"""Pure journal controls for the admitted Storybook obligation adapter."""

from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from src.obligation.storybook import ACTIONS, ENV, lower


FILE = "app/src/components/studio/useIllustrationQueue.ts"
SCOPE = {
    "jobs": {
        "A": {"workspaceId": "w0", "pageId": "p0", "regionId": "r0"},
        "B": {"workspaceId": "w0", "pageId": "p0", "regionId": "r1"},
    },
    "keys": {"A": '["w0","p0","r0"]', "B": '["w0","p0","r1"]'},
}
A, B = SCOPE["keys"].values()
OPEN_DELIVERY = {"kind": "unknown", "reason": "unobserved cancellation delivery at await"}
ABORT_DELIVERY = {"kind": "throw", "reason": "AbortError", "code": "ABORT_ERR"}


def anchor(line, **event):
    return {**event, "at": {"file": FILE, "line": line, "column": 5}}


def action(aid):
    command, owner = aid.split("-")
    return {"id": aid, "params": {"op": command, "job": owner}, "choices": {}}


def row(aid, after, journal, outcome, *, status="normal-live", evidence=None):
    return {
        "actionId": aid, "sourceOutcome": status, "afterPrefix": {"held": after},
        "journal": journal, "outcome": outcome, "evidenceRef": evidence,
    }


def returned(value):
    return {"kind": "return", "value": value}


def release_entry(owner, key, *, abort=False, missing=False):
    if abort:
        capability, outcome = "events.once.abort", OPEN_DELIVERY if missing else ABORT_DELIVERY
    else:
        capability, outcome = "events.once.complete", {"kind": "ok"}
    return [
        anchor(921, kind="external", id=capability, args=[owner], outcome=outcome),
        anchor(925, kind="write", op="delete", key=key),
    ]


class StorybookObligationTest(unittest.TestCase):
    def test_start_creates_only_the_named_owner(self):
        self.assertEqual(ENV, "isolated-promote/1")
        self.assertEqual(ACTIONS, ("start-A", "finish-A", "abort-A", "start-B", "finish-B", "abort-B"))
        start = row("start-A", ["A", "B"], [
            anchor(918, kind="read", key=A, present=False),
            anchor(919, kind="write", op="add", key=A),
            anchor(921, kind="suspend", id="promoteStudioIllustration", job="A"),
        ], returned("held"))
        self.assertEqual(lower({"held": ["B"]}, action("start-A"), start, SCOPE),
                         [{"op": "create", "owner": "A", "resource": A, "at": 1}])

    def test_busy_and_idle_commands_leave_prior_owners_open(self):
        busy = row("start-A", ["A"], [anchor(918, kind="read", key=A, present=True)],
                   {"kind": "source-throw", "reason": "studio.alreadyQueued"}, status="caught-exception-live")
        self.assertEqual(lower({"held": ["A"]}, action("start-A"), busy, SCOPE), [])
        for command in ("finish", "abort"):
            aid = f"{command}-B"
            idle = row(aid, ["A"], [{"kind": "driver-idle", "op": command, "job": "B"}], returned("idle"))
            self.assertEqual(lower({"held": ["A"]}, action(aid), idle, SCOPE), [])

    def test_successful_deletion_fulfils_then_closes_only_the_named_holder(self):
        finish = row("finish-B", ["A"], release_entry("B", B), returned("completed"))
        abort = row("abort-B", ["A"], release_entry("B", B, abort=True),
                    {"kind": "external-throw", "reason": "AbortError"},
                    status="caught-exception-live", evidence="d" * 64)
        expected = [
            {"op": "fulfil", "owner": "B", "resource": B, "at": 1},
            {"op": "close", "owner": "B", "resource": "", "at": 2},
        ]
        for cut in (finish, abort):
            self.assertEqual(lower({"held": ["A", "B"]}, action(cut["actionId"]), cut, SCOPE), expected)

    def test_missing_cancellation_never_predicts_release(self):
        journal = release_entry("B", B, abort=True, missing=True)
        before = {"held": ["A", "B"]}
        partial = row("abort-B", before["held"], journal[:1], OPEN_DELIVERY, status="unknown")
        self.assertEqual(lower(before, action("abort-B"), partial, SCOPE), [])
        with self.assertRaisesRegex(ValueError, "STORYBOOK_UNKNOWN_PREFIX"):
            lower(before, action("abort-B"), {**partial, "journal": journal}, SCOPE)
        claimed = row("abort-B", ["A"], release_entry("B", B, abort=True),
                      {"kind": "external-throw", "reason": "AbortError"}, status="caught-exception-live")
        with self.assertRaisesRegex(ValueError, "STORYBOOK_ABORT_EVIDENCE"):
            lower(before, action("abort-B"), claimed, SCOPE)

    def test_wrong_owner_key_and_release_order_fail_closed(self):
        before = {"held": ["A", "B"]}
        finish = row("finish-B", ["A"], release_entry("B", B), returned("completed"))
        with self.assertRaisesRegex(ValueError, "STORYBOOK_ACTION_BINDING"):
            lower(before, action("finish-A"), finish, SCOPE)
        wrong_key = {**finish, "journal": release_entry("B", A)}
        with self.assertRaisesRegex(ValueError, "STORYBOOK_JOURNAL"):
            lower(before, action("finish-B"), wrong_key, SCOPE)
        reversed_ = {**finish, "journal": finish["journal"][::-1]}
        with self.assertRaisesRegex(ValueError, "STORYBOOK_JOURNAL"):
            lower(before, action("finish-B"), reversed_, SCOPE)
        wrong_scope = deepcopy(SCOPE)
        wrong_scope["keys"]["B"] = A
        with self.assertRaisesRegex(ValueError, "STORYBOOK_SCOPE_KEY"):
            lower(before, action("finish-B"), finish, wrong_scope)
        wrong_prefix = {**finish, "afterPrefix": {"held": []}}
        with self.assertRaisesRegex(ValueError, "STORYBOOK_RESULT"):
            lower(before, action("finish-B"), wrong_prefix, SCOPE)


if __name__ == "__main__":
    unittest.main()
