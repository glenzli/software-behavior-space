"""Focused fixed-archive controls; no original source or runtime invocation."""
from copy import deepcopy
import unittest
from check import load_model, derive, assess, issue, adjudicate, verify, digest


class RetainedCut(unittest.TestCase):
    def setUp(self):
        self.scope,self.old,self.pins,self.req=load_model()

    def relation(self):
        return derive(self.scope,self.old,self.pins)

    def test_exact_independent_oracle(self):
        p=issue();c=adjudicate(p)
        self.assertEqual((c["archiveMemberCount"],c["goalMemberClassifications"]),(2,8))
        self.assertEqual(c["sameReturnedValueClasses"],1)
        self.assertEqual(c["jointEntryLiveLabelClasses"],2)
        self.assertEqual(c["actualRuntime"],"UNKNOWN")
        self.assertIsNone(c["wholeInvocationCompletionClock"])
        self.assertEqual(c["broaderSourceCoverage"],"NOT_REESTABLISHED")

    def test_joint_role_projection_not_returned_value(self):
        r=self.relation();a=assess(r,self.req)
        left,right=r["members"];b1,b2=left["observation"],right["observation"]
        self.assertEqual(b1["before"],b2["before"])
        self.assertEqual(b1["afterPrefix"]["requestAfter"],b2["afterPrefix"]["requestAfter"])
        self.assertEqual(b1["afterPrefix"]["returned"],b2["afterPrefix"]["returned"])
        self.assertNotEqual(b1["afterPrefix"]["liveProjection"],b2["afterPrefix"]["liveProjection"])
        self.assertNotEqual(left["worldRef"],right["worldRef"])
        self.assertNotEqual(left["memberRef"],right["memberRef"])
        by={q["id"]:q for q in a["results"]}
        self.assertEqual([m["label"] for m in by["entryFrame"]["classified"]],["PASS","PASS"])
        self.assertEqual([m["label"] for m in by["jointEntryAndLive"]["classified"]],["BAD","PASS"])
        self.assertEqual(by["jointEntryAndLive"]["conditionalCutWitnessRefs"],[left["memberRef"]])
        self.assertTrue(all(q["broaderSourceUniversal"]=="UNKNOWN" and not q["actualCounterexample"]
                            for q in a["results"]))

    def test_conditional_model_root_rebinding_identity(self):
        left,right=self.relation()["members"]
        lm,rm=left["modelRoles"],right["modelRoles"]
        self.assertEqual(lm["retainedIndexPoolBeforeAwaitRef"],lm["retainedIndexPoolAtCutRef"])
        self.assertEqual(lm["entryOwnerIndexRootRef"],lm["retainedIndexPoolAtCutRef"])
        self.assertNotEqual(lm["entryOwnerIndexRootRef"],lm["ownerIndexRootAtCutRef"])
        self.assertEqual(rm["entryOwnerIndexRootRef"],rm["ownerIndexRootAtCutRef"])
        self.assertNotEqual(lm["entryOwnerIndexRootRef"],rm["entryOwnerIndexRootRef"])
        self.assertTrue(all(not x["actualPointerIdentityLogged"] and not x["actualOwnerEpochEstablished"]
                            for x in (lm,rm)))

    def test_wrong_scope_source_mode_or_alias_rejects(self):
        for key,value in (("oldMode","freeze"),("clockKind","WHOLE_CALL_COMPLETION"),("actualRuntime","KNOWN"),
                          ("responseMembers",self.scope["responseMembers"][:1]),
                          ("rawNativePointerIdentityLogged",True),("allBroaderSourceCoverage","COMPLETE")):
            with self.subTest(key=key):
                b=deepcopy(self.scope);b[key]=value
                with self.assertRaises(ValueError):
                    derive(b,self.old,self.pins)
        o=deepcopy(self.old)
        o["store_read_write_aliases"]["clear"]["writes"][0][0]="referent_clear"
        with self.assertRaises(ValueError):
            derive(self.scope,o,self.pins)
        o=deepcopy(self.old);o["probes"][2]["input"][1]=["irrelevant"]
        with self.assertRaises(ValueError):
            derive(self.scope,o,self.pins)

    def test_unqualified_hidden_role_rejected(self):
        for expr in (["read","params","world"],["read","outcome","realPointer"],["read","afterPrefix","ownerEpoch"]):
            req=deepcopy(self.req);req["goals"][0]["forbidden"]=expr
            with self.assertRaises(ValueError):
                assess(self.relation(),req)

    def test_self_sealed_wrong_record_or_coverage_does_not_replay(self):
        p=issue();self.assertTrue(verify(p)["checked"])
        def seal(b): b["seal"]=digest({k:v for k,v in b.items() if k!="seal"})
        a=deepcopy(p);ms=a["relation"]["members"]
        ms[0]["observation"]["afterPrefix"]["liveProjection"]=deepcopy(ms[1]["observation"]["afterPrefix"]["liveProjection"])
        ms[0]["memberRef"]=digest({k:v for k,v in ms[0].items() if k!="memberRef"})
        seal(a)
        with self.assertRaisesRegex(ValueError,"RETAINED_CUT_PROOF_REPLAY"):
            verify(a)
        for change in ("dropHistory","broaderCoverage","wholeClock","actualPointer"):
            b=deepcopy(p)
            if change=="dropHistory": b["relation"]["members"].pop(0)
            elif change=="broaderCoverage": b["relation"]["broaderSourceCoverage"]="COMPLETE"
            elif change=="wholeClock": b["relation"]["wholeInvocationCompletionClock"]=1
            else: b["relation"]["members"][0]["modelRoles"]["actualPointerIdentityLogged"]=True
            seal(b)
            with self.assertRaisesRegex(ValueError,"RETAINED_CUT_PROOF_REPLAY"):
                verify(b)


if __name__=="__main__":
    unittest.main()
