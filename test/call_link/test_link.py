"""Independent invariants and deliberate unsound shortcuts on both linked cuts."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
import unittest
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
from src.call_link import admission, certificate, paint, vox
from src.call_link.paths import walk
from src.compatibility import certificate as joint
from src.feedback.runtime import digest


class Links(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.vx,cls.q,cls.n,cls.c=admission.load()
        cls.receipt=certificate.issue()

    def test_verdicts_and_nonvacuity(self):
        p=self.receipt["links"]["paint"]["cases"]
        self.assertEqual({k:v["joint"]["status"] for k,v in p.items()},paint.MODES)
        self.assertEqual(p["swapped_dims"]["tupleEvidence"],{"EXACT":1,"MISMATCH":3})
        self.assertEqual(p["swapped_dims"]["accepted"],4)
        self.assertEqual(p["wrong_endian"]["accepted"],0)
        self.assertEqual(p["short_payload"]["accepted"],0)
        self.assertEqual(p["hidden_origin"]["gaps"][0]["unresolved"],[3])
        v=self.receipt["links"]["vox"]["cases"]
        self.assertEqual(v["wrong_wire"]["joint"]["status"],"SAT")
        self.assertEqual(v["wrong_wire"]["accepted"],0)
        self.assertEqual(v["wrong_wire"]["declaredCompletion"],{"MODEL_COUNTEREXAMPLE":4})
        self.assertEqual(v["hidden_identity"]["declaredCompletion"],{"UNKNOWN":4})
        self.assertEqual(self.receipt["links"]["vox"]["insertedTick"]["reason"],"DEADLINE_EXCEEDED")

    def vox_fixture(self):
        case=self.vx["links"]["exact"]
        frames=[f for f in self.vx["frames"] if f["mode"]=="exact"]
        return deepcopy(case["design"]),case["rules"],[vox.frame_witness(f,digest(self.vx)) for f in frames]

    def paint_fixture(self):
        case=self.c["cases"]["exact"]
        return deepcopy(case["design"]),case["requirements"],[
            paint.packet_witness("exact",r) for r in self.n["packets"][:4]]

    def test_common_witness_not_same_wire_or_same_area(self):
        design,rules,w=self.vox_fixture()
        design["rows"][0]["options"][0]["branches"][0]["to"]="pending01"
        with self.assertRaisesRegex(ValueError,"LINK_INTERMEDIATE_MISMATCH"):
            walk(design,rules,w)
        design,rules,w=self.paint_fixture()
        # Same area of 2x3 and 3x2. Different whole state/fixture.
        row=next(r for r in design["rows"] if r["stateId"]=="intended-tiff-2x3")
        row["options"][0]["branches"][0]["to"]="decoded-cmyk-3x2"
        with self.assertRaisesRegex(ValueError,"LINK_INTERMEDIATE_MISMATCH"):
            walk(design,rules,w)

    def test_all_initials_and_closed_required_branches(self):
        for getter in (self.vox_fixture,self.paint_fixture):
            design,rules,w=getter()
            with self.assertRaisesRegex(ValueError,"LINK_SCOPE"):
                walk(design,rules,w[:-1])
            design["rows"][0]["open"]=True
            with self.assertRaisesRegex(ValueError,"LINK_OPEN_RESPONSE"):
                walk(design,rules,w)
            design["rows"][0]["open"]=False
            branches=design["rows"][0]["options"][0]["branches"]
            branches.append(deepcopy(branches[0]))
            with self.assertRaisesRegex(ValueError,"LINK_OPEN_RESPONSE"):
                walk(design,rules,w)

    def test_clock_scope_and_stale_inner_receipt(self):
        d,r,w=self.vox_fixture()
        d["unit"]="wall_clock"
        with self.assertRaisesRegex(ValueError,"DESIGN_SCOPE"):
            walk(d,r,w)
        exact=self.c["cases"]["exact"]
        swapped=self.c["cases"]["swapped_dims"]
        with self.assertRaisesRegex(ValueError,"STALE_DESIGN_RECEIPT"):
            joint.check(swapped["design"],swapped["requirements"],exact["joint"])

    @staticmethod
    def reseal(proof):
        proof.pop("seal")
        proof["seal"]=digest(proof)
        return proof

    def test_resealed_forgery_not_trusted(self):
        changes=[("liveRuntime", "SAT"),("sourceBinding","LIVE")]
        for key,value in changes:
            fake=deepcopy(self.receipt)
            fake[key]=value
            with self.assertRaisesRegex(ValueError,"LINK_PROOF_DIFFERS"):
                certificate.check(self.reseal(fake))
        fake=deepcopy(self.receipt)
        fake["links"]["paint"]["cases"]["swapped_dims"]["tupleEvidence"]={"EXACT":4}
        with self.assertRaisesRegex(ValueError,"LINK_PROOF_DIFFERS"):
            certificate.check(self.reseal(fake))
        fake=deepcopy(self.receipt)
        fake["links"]["vox"]["cases"]["hidden_identity"]["declaredCompletion"]={"PROVED_CONDITIONAL":4}
        with self.assertRaisesRegex(ValueError,"LINK_PROOF_DIFFERS"):
            certificate.check(self.reseal(fake))
        fake=deepcopy(self.receipt)
        fake["archivePins"]={}
        with self.assertRaisesRegex(ValueError,"STALE_LINK_SOURCE"):
            certificate.check(self.reseal(fake))

    def test_modified_reviewed_archive_and_source_bytes_refused(self):
        with TemporaryDirectory() as name:
            root=Path(name)
            for path,pin in admission.PINS.items():
                target=root/path
                target.parent.mkdir(parents=True,exist_ok=True)
                target.write_bytes((ROOT/path).read_bytes())
            target=root/"experiments/call-link/archive/native.json"
            target.write_bytes(target.read_bytes()+b" ")
            with self.assertRaisesRegex(ValueError,"STALE_REVIEWED_INPUT"):
                admission.load(root)
            fake=root/self.q["inputs"]["ts"]["path"]
            fake.parent.mkdir(parents=True,exist_ok=True)
            fake.write_text("not reviewed source")
            with self.assertRaisesRegex(ValueError,"STALE_PAINT_SOURCE"):
                admission.source_bytes(self.q,root)

    def test_exact_cold_check(self):
        self.assertEqual(certificate.check(self.receipt)["checked"],True)
        self.assertEqual(self.receipt["liveRuntime"],"UNKNOWN")
