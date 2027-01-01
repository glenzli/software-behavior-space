"""Action permutations on a checked deterministic response graph, not source renamings."""
from collections import deque

from .machine import need


def transport(transitions, actions, permutation):
    """Use only after closure has been checked. Reconstruct the state pairing from the root."""
    need(set(permutation) == set(permutation.values()) == set(actions), "ACTION_BIJECTION")
    first = ("state_0", "state_0")
    paths = {first: []}
    queue = deque([first])
    checked = 0
    while queue:
        pair = left, right = queue.popleft()
        for aid in actions:
            one, other = transitions[left, aid], transitions[right, permutation[aid]]
            checked += 1
            suffix = one["to"], other["to"]
            if one["outcome"] != other["outcome"]:
                word = paths[pair] + [aid]
                return {"status": "DISTINGUISHED", "actions": permutation,
                        "word": word, "renamed": [permutation[x] for x in word],
                        "counts": [one["outcome"]["count"], other["outcome"]["count"]]}
            if suffix not in paths:
                paths[suffix] = paths[pair] + [aid]
                queue.append(suffix)
    # Reaching the same left state with distinct right states refutes a
    # commuting bijection, even when every continuation has equal outputs.
    lefts, rights = zip(*paths)
    bijective = len(set(lefts)) == len(paths) == len(set(rights))
    return {"status": "ISOMORPHISM" if bijective else "OBSERVATIONAL_EQUIVALENCE", "actions": permutation,
            "pairs": [list(pair) for pair in paths], "checkedTransitions": checked}
