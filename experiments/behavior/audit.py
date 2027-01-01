"""Independent Python check. No adapter, IR, graph or solver import."""
import gzip
import itertools
from collections import Counter
import json
from pathlib import Path
import sys

if not __debug__:
    raise RuntimeError("assertions must be enabled")
root = Path(sys.argv[1]) if len(sys.argv) == 2 else Path(__file__).parent / "evidence"
with gzip.open(root / "traces.json.gz", "rt") as f:
    records = json.load(f)
study = json.loads((root / "study.json").read_text())
with gzip.open(root / "inputs.json.gz", "rt") as f:
    inputs = json.load(f)
maximum = 2**64 - 1


def mask(key, word):
    # State consists only of the register, the point string and an optional
    # identity. The generation of a live request must be the current one.
    start = {"near": maximum-4, "cap": maximum}.get(key, 1)
    gen, job, points = start, 0, ""
    for k in word:
        result = "-"
        if k in "ABN0M":
            token = {"B": 2, "0": 0, "M": maximum}.get(k, 1)
            if token and not job and (points or (key != "early" and k != "N")):
                job = token
                result = f"{job}/{gen}/{points}"
        elif k in "CX":
            if gen < maximum and (k == "X" or job):
                result = job or "-"
                job = 0
                gen += 1
                if k == "X":
                    points = ""
        elif k in "FDWV":
            t = {"W": 2, "F": job or 1}.get(k, 1)
            g = {"D": start, "V": 2}.get(k, gen)
            matched = job == t and ((g == gen) != (key == "mutant"))
            result = "Current" if matched and g == gen else "Stale"
            if matched:
                job = 0
        else:
            assert k in "PQJTHGYZUKI"
            if job:
                result = "Busy"
            elif k in "JTHGYZ":
                result = "InvalidPoint"
            elif k in "PQ" and len(points) == 16:
                result = "PointLimitReached"
            elif k in "UK" and not points:
                result = "Empty"
            elif gen == maximum:
                result = "GenerationExhausted"
            else:
                result = "Applied"
                gen += 1
                if k in "PQ":
                    points += k
                elif k == "U":
                    points = points[:-1]
                elif k == "K":
                    points = ""
        yield f"{result}:{gen}:{job or '-'}:{int(bool(job))}:{points};"


def update(s, k):
    r, a, p, photo, version, rev = s
    out = "-"
    if k in "RC":
        nxt = "R" if k == "R" else ""
        out = str(int(nxt != r))
        r = nxt
    elif k in "Aa":
        a = "A" if k == "A" else ""
    elif k in "Pp":
        p = "P" if k == "P" else ""
    elif k in "M0":
        rev = "M" if k == "M" else ""
    elif k in "Oo":
        photo = k
    elif k in "XT":
        if k == "T":
            out = photo or "-"
        photo = ""
    elif k in "LlSs":
        if version and version.upper() != k.upper():
            return None
        version = k
    else:
        assert k in "BUVD"
        target = {"B": "L", "U": "S", "V": "L", "D": version.upper()}[k]
        remove = bool(version) and target == version.upper()
        if k in "DB":
            out = str(int(remove))
        if remove:
            if k in "UV":
                out = version
            version = ""
    return (r, a, p, photo, version, rev), out


def store(word):
    s = ("",)*6
    for k in word:
        s, out = update(s, k)
        r, a, p, photo, v, rev = s
        flags = [r, a, p, photo, v.upper() == "S", v.upper() == "L", any(s[1:5])]
        yield out + ":" + "".join(str(int(bool(b))) for b in flags) + f":{maximum if rev else 0};"


def corpus(subject):
    rows = records[subject]
    data = dict(rows)
    assert len(data) == len(rows)
    for word, actual in rows:
        expected = store(word) if subject == "store" else mask(subject, word)
        assert "".join(expected) == actual, (subject, word, actual)
    return data


def classify(values):
    ids = {}
    return [ids.setdefault(v, len(ids)) for v in values]


def store_quotients(data):
    # Reconstruct the Cartesian domain independently of JS discovery order.
    evidence = study["store"]
    states = list(itertools.product(["", "R"], ["", "A"], ["", "P"],
                                    ["", "O", "o"], ["", "S", "s", "L", "l"], ["", "M"]))
    states.sort(key=lambda s: evidence["accessIds"]["".join(s)])
    ids = {s: i for i, s in enumerate(states)}
    edges = []
    for s in states:
        assert ids[s] == evidence["accessIds"]["".join(s)]
        row = []
        for op in "RCAaPpOoXTSsLlBUVDM0":
            edge = update(s, op)
            if edge is not None:
                to, out = edge
                assert "".join(s)+op in data
                row.append((op, out, ids[to]))
        edges.append(row)
    assert len(states) == evidence["states"] == 240
    assert sum(map(len, edges)) == evidence["edges"] == 4416
    sizes = []
    for name in ["full", "deferredAndPayload", "deferred", "guards"]:
        def view(s):
            if name == "full":
                return s
            return None if name == "guards" else any(s[1:5])

        def read(op, out):
            if name == "full" or (name == "deferredAndPayload" and op in "TUV"):
                return out
            return None

        colors = classify(map(view, states))
        while True:
            refined = classify((colors[i], tuple((k, read(k, y), colors[t]) for k, y, t in row))
                               for i, row in enumerate(edges))
            if refined == colors:
                break
            colors = refined
        assert classify(evidence["levels"][name]["map"]) == colors
        sizes.append(len(set(colors)))
    assert sizes == [240, 60, 24, 3]
    # All later images equal the full set if one more step maps it to itself.
    image = {ids[("",)*6]}
    for n in range(8):
        got = evidence["lengths"][n]
        assert int(got["n"]) == (10**12 if n == 7 else n)
        assert got["states"] == len(image)
        assert got["withPending"] == sum(bool(any(states[i][1:5])) for i in image)
        nxt = {t for i in image for _, _, t in edges[i]}
        if n >= 6:
            assert image == nxt == set(ids.values())
        image = nxt


def protocol_graph(key, data):
    # Read native frames as edges. Do not consult JS-generated paths.
    n = 0 if key == "cap" else 4
    report = study["tails"][key]
    machine = report["machine"]
    ids = {(int(row["value"]["g"]), int(row["value"]["token"] or 0)): i
           for i, row in enumerate(machine["rows"])}
    start = maximum - n
    assert len(ids) == len(machine["rows"]) == (n+1)*3
    assert ids[(start, 0)] == machine["initial"]
    edges = {}
    for gen, token in ids:
        word = "AF" + "X"*(gen-start) + ["", "A", "B"][token]
        row = machine["rows"][ids[(gen, token)]]["edges"]
        legal = "CFDX" if token else "ABDX"
        assert sorted(legal) == sorted(row)
        outgoing = []
        for op in legal:
            frames = data[word+op].rstrip(";").split(";")
            prev = frames[-2].split(":")
            assert (prev[1], prev[2]) == (str(gen), str(token or "-"))
            ret, g, owner, _, _ = frames[-1].split(":")
            dst = (int(g), int(owner) if owner != "-" else 0)
            flag = ret == "Current" if op in "FD" else ret != "-"
            assert row[op] == {"out": flag, "to": ids[dst]}
            outgoing.append((op, flag, dst))
        edges[(gen, token)] = outgoing
    for policy in ("any", "barrier", "fresh"):
        queue = [((start, 0), False, "")]
        visited, fail = set(), None
        for st, open_gate, word in queue:
            if (st, open_gate) in visited or fail:
                continue
            visited.add((st, open_gate))
            for k, flag, dst in edges[st]:
                if k == "A" and (policy == "fresh" or (policy == "barrier" and not open_gate)):
                    continue
                if k == "D" and flag:
                    fail = word + k
                    break
                queue.append((dst, open_gate or k in "CX", word+k))
        item = report["results"][policy]
        assert item["kind"] == ("witness" if fail else "excluded")
        if fail:
            assert list(fail) == item["word"]


def linked():
    # Derive the issued job from a bounded integer. Do not read any MIR.
    rows, outputs = inputs["linkedInputs"], inputs["link"]["traces"]
    assert len(rows) == len(outputs) == len(set(map(tuple, rows))) == 1371
    accepted = Counter()
    cohorts = Counter()
    for (seed, word), actual in zip(rows, outputs):
        counter, gen, live = int(seed), 1, 0
        watch = counter + 1
        assert word.startswith("AF") and word.endswith("D")
        expected = []
        for op in word:
            event = "-"
            if op in "AS":
                assert op == "S" or not live
                if counter == maximum:
                    event = "E"
                else:
                    counter += 1
                    event = op
                    if op == "A":
                        live = counter
            elif op in "FD":
                assert op == "D" or live
                if op == "F" or (live == watch and gen == 1):
                    event, live = "Y", 0
                else:
                    event = "N"
            elif op == "R":
                assert not live
                counter = 0
            else:
                assert op == "X" or (op == "C" and live)
                if live:
                    event = op
                live = 0
                gen += 1
            expected.append(f"{event}:{counter}:{gen}:{live};")
        assert "".join(expected) == actual
        group = ("exhaustion" if int(seed) else "same" if "R" not in word else
                 "restartOnly" if "X" not in word else "restartAndReset")
        cohorts[group] += 1
        accepted[group] += int(event == "Y")
    for group, n in cohorts.items():
        info = study["linked"]["classes"][group]
        assert (info["words"], info["accepted"]) == (n, accepted[group])


def parameters():
    # Independently derive the minimum distance. Only one flag changes.
    # Each other occupied slot needs a distinct action to clear it.
    counts = Counter()
    seen = set()
    for row in inputs["trial"]["witnesses"]:
        pre, post = row["word"].split("Z")
        s = ("",)*6
        for op in pre:
            s = update(s, op)[0]
        r, app, photo, opening, version, rev = s
        shape = (bool(r), bool(app), bool(photo), bool(opening), version.upper())
        assert shape not in seen and not rev
        seen.add(shape)
        d = None if photo else sum(map(bool, [app, opening, version]))
        counts["never" if d is None else str(d)] += 1
        assert len(post) == (d or 0)
        for name in ("original", "changed"):
            # At this revision Z keeps the snapshot zero. On the changed
            # side it additionally requests photo close, with void output.
            operation = "P" if name == "changed" else "0"
            assert row[name] == "".join(store(pre+operation+post))
    assert len(seen) == 48
    assert dict(counts) == study["parameters"]["effect"]["counts"]


count = 0
for subject in ["early", "mask", "store", "near", "cap", "mutant"]:
    raw = corpus(subject)
    count += len(raw)
    if subject == "store":
        store_quotients(raw)
    elif subject in ("near", "cap"):
        protocol_graph(subject, raw)
linked()
parameters()
print(f"Independent audit OK: {count} traces, 4416 store edges, 72 boundary edges, "
      "6 protocol searches, 1371 linked traces, 48 parameter contrasts")
