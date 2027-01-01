"""Independent typed interpretation of the reviewed synthetic Paint packet archive."""
from collections import Counter
from struct import unpack_from
from ..compatibility import certificate as joint
from ..feedback.runtime import canonical, digest, files, sha
from ..obligation.machine import need
from .paths import walk

MODES = {"exact": "SAT", "wrong_endian": "UNSAT", "swapped_dims": "UNSAT",
         "short_payload": "UNSAT", "hidden_origin": "UNKNOWN"}
KINDS = {"png": 0, "tiff": 1, "cmyk": 2}
INTENTS = {"relative": 0, "perceptual": 1}


def dimension_guard(w, h, o):
    return 1 <= w <= 8192 and 1 <= h <= 8192 and w*h <= 64_000_000 and 0 <= o <= 2


def packet_witness(mode, row):
    fid = row["id"]
    data = bytes.fromhex(row["packet"])
    w0, h0 = row["width"], row["height"]
    o0, i0 = KINDS[row["kind"]], INTENTS[row["intent"]]
    need(type(w0) is type(h0) is int and 0 <= w0 < 2**32 and 0 <= h0 < 2**32,
         "PAINT_U32_RANGE")
    w, h, profile, name, o, i = unpack_from("<IIIHBB", data)
    need(profile == 0 and name == row["nameLength"] and 16+name <= len(data)
         and (o, i) == (o0, i0), "PAINT_HEADER")
    need(data[16:16+name].decode("utf-8").startswith("样例 - "), "NON_SYNTHETIC_PACKET")
    payload = len(data)-16-profile-name
    expected_wire = ((int.from_bytes(w0.to_bytes(4,"big"), "little"), h0) if mode == "wrong_endian"
                     else (h0,w0) if mode == "swapped_dims" else (w0,h0))
    need((w,h) == expected_wire and payload == w0*h0*8-(8 if mode == "short_payload" else 0),
         "PAINT_PACKET_MUTATION")
    accepted = dimension_guard(w,h,o) and payload == w*h*8
    expected_rust = f"yes {w} {h} {o} {i} {payload}" if accepted else "no"
    need(row["rust"] == expected_rust and row["c"] == (f"yes {payload}" if accepted else None),
         "PAINT_OBSERVED_OUTCOME")
    initial = {"fixture":fid,"phase":"intended","width":w0,"height":h0,"output":o0,"intent":i0,
               "expectedPayload":w0*h0*8,"expectedDecode":accepted,"wireWidth":w,"wireHeight":h,"wirePayload":payload}
    if mode == "hidden_origin" and fid == "tiff-2x3":
        initial.pop("height")
    decoded = {"fixture":fid,"phase":"decoded","payload":payload}
    outcome = {"kind":"return","phase":"received","accepted":accepted}
    if accepted:
        outcome.update(width=w,height=h,output=o,intent=i,payload=payload)
    steps = [("receive", outcome, decoded)]
    if accepted:
        steps.append(("c_entry", {"kind":"return","phase":"cexit","accepted":True,"size":payload},
                      {"fixture":fid,"phase":"cexit"}))
    origin = [initial.get(k) for k in ("width","height","output","intent","expectedPayload")]
    actual = [w,h,o,i,payload]
    tuple_status = ("REJECTED" if not accepted else "UNKNOWN" if None in origin
                    else "EXACT" if origin == actual else "MISMATCH")
    return {"identity":fid, "evidence":digest(row), "initial":initial, "steps":steps,
            "accepted":accepted, "binding":{"wireSHA":sha(data), "origin":origin,
              "decoded":actual, "tuple":tuple_status, "slice":[16+profile+name,len(data)]}}


def verify(qual, native, composition):
    need(qual["tools"]["native"] == files(*qual["tools"]["native"]), "PAINT_TOOL_DRIFT")
    wire = qual["wire"]
    fields = ["width","height","profileLength","nameLength","output","intent"]
    layout = [(0,32,"little"),(4,32,"little"),(8,32,"little"),
              (12,16,"little"),(14,8,"none"),(15,8,"none")]
    need(all([(x["offset"],x["bits"],x["endian"]) for x in wire[k]] == layout
             for k in ("typescript","rust")) and [x["field"] for x in wire["rust"]] == fields
             and wire["packetPrefix"] == 16 and wire["marshalExact"],
         "PAINT_WIRE_LAYOUT")
    bridge = qual["bridge"]
    v = lambda name: ["var", name]
    literal = lambda n: ["lit", n]
    guards = [[op,v(name),literal(bound)] for name in ("width","height")
              for op,bound in (("ge",1),("le",8192))]
    guards.append(["le",["mul",v("width"),v("height")],literal(64_000_000)])
    expected_guard = {canonical(x) for x in guards}
    need(bridge["calleeArgs"] == [["pixels","const uint8_t *"],["width","size_t"],["height","size_t"],
         ["output","uint8_t"],["profile","const uint8_t *"],["profile_length","size_t"],["intent","uint8_t"]]
         and bridge["sourceByteCount"] == ["mul",["mul",["var","width"],["var","height"]],["lit",8]]
         and bridge["cOutput"] == ["le",v("output"),literal(2)]
         and {canonical(x) for x in bridge["rustDimensionConjuncts"]} == expected_guard
              == {canonical(x) for x in bridge["cDimensionConjuncts"]}, "PAINT_SLOT_BINDING")
    dimensions = native["dimensions"]
    need(len(dimensions)==210 and len({canonical(x["input"]) for x in dimensions})==210, "PAINT_DIMENSION_DOMAIN")
    for row in dimensions:
        w,h,o = (row["input"][k] for k in ("width","height","output"))
        expected = f"yes {w*h*8}" if dimension_guard(w,h,o) else "no"
        need(row["rust"] == row["c"] == expected, "PAINT_DIMENSION_RESULT")
    n = native["packets"]
    need(len(n)==16 and set(composition["cases"]) == set(MODES), "PAINT_CASE_DOMAIN")
    results={}
    for index, (mode, expected) in enumerate(MODES.items()):
        case = composition["cases"][mode]; design, rules = case["design"],case["requirements"]
        selected = n[(index if index < 4 else 0)*4:][:4]
        witnesses = [packet_witness(mode,row) for row in selected]
        paths = walk(design,rules,witnesses)
        local = joint.check(design,rules[:2],case["local"])
        full = joint.check(design,rules,case["joint"])
        need(local["status"]=="SAT" and full["status"]==expected, "PAINT_JOINT_STATUS")
        statuses = dict(Counter(w["binding"]["tuple"] for w in witnesses))
        results[mode]={"local":local,"joint":full,"paths":paths,
                       "accepted":sum(w["accepted"] for w in witnesses),"tupleEvidence":statuses,
                       "gaps":case["joint"]["gaps"],
                       "core":case["joint"]["core"]["indices"] if case["joint"]["core"] else []}
    pairs = sum(min(8192,64_000_000//w) for w in range(1,8193))
    need(pairs == qual["customDomainCount"]["acceptedPositivePairs"], "PAINT_ALGEBRA_COUNT")
    return {"authority":"ISOLATED_CUT_AND_CONDITIONAL_LINK","liveRuntime":"UNKNOWN",
            "transportAndActualObjectIdentity":"UNKNOWN","sourcePins":qual["inputs"],
            "anchorRefs":qual["anchors"],"wireLayout":[{"field":f,"offset":o,"bits":b,"endian":e}
                for f,(o,b,e) in zip(fields,layout)],"declaredCSlots":bridge["calleeArgs"],
            "tupleFields":["width","height","output","intent","payloadBytes"],
            "clock":{"unit":"action","H":2,"scope":"declared local receive then C entry, or receive rejection"},
            "assumptions":[wire["semanticPreconditions"],bridge["guarantee"],
                 "Same actual packet and matching positional arguments at the reviewed Rust-to-C cut; no whole-program FFI binding or ownership proof."],
            "dimensionNativeComparisons":420,"algebraicPositivePairs":pairs,"cases":results}
