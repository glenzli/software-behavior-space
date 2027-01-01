import copy,json,random,unittest
from itertools import product
from pathlib import Path
from src.threshold_transfer import count,power,controls,certificate
from src.monitor_histogram import support
from src.monitor_histogram.controls import make,trace
from src.feedback.runtime import ROOT,digest


class TransferTests(unittest.TestCase):
    def test_near_and_k3(self):
        g=controls.near();p=count.issue(g,10**12,2,2,3,3)
        self.assertEqual(count.check(g,10**12,2,2,3,3,p)['exactDistinct'],1)
        bad=copy.deepcopy(p);bad['result']['exactDistinct']=2
        with self.assertRaises(ValueError):count.check(g,10**12,2,2,3,3,bad)
        p=count.issue(controls.broad(),1,3,2,7,7)
        self.assertEqual(p['result']['moments'],[3,9,27]);self.assertEqual(p['result']['exactDistinct'],1)

    def test_cap_scope_and_reconvergence(self):
        g=controls.reconverge()
        cap=count.ambiguity(g,2,1)
        self.assertFalse(count.cap_holds(g,2,1,1,cap))
        with self.assertRaises(ValueError):count.cap_holds(g,1,1,1,cap)
        with self.assertRaises(ValueError):count.cap_holds(controls.near(),2,1,1,cap)
        p=count.issue(controls.broad(),1,1,1,1,1)
        with self.assertRaises(ValueError):count.check(controls.broad(),1,1,1,7,7,p)
        with self.assertRaises(ValueError):count.issue(controls.broad(),1,1,1,1,7)

    def test_sticky_unknown_blocked(self):
        g=controls.unknown()
        with self.assertRaises(ValueError):count.issue(g,1,2,1,9,9)
        with self.assertRaises(ValueError):count.issue(g,1,2,1,15,4,'POSSIBLE_TERMINAL_EXISTENCE')
        p=count.issue(g,1,2,2,9,9,'POSSIBLE_TERMINAL_EXISTENCE')
        self.assertEqual(p['result']['decision'],'YES')
        malformed=copy.deepcopy(g);malformed['rows']['u']['a']=['t']
        with self.assertRaises(ValueError):count.issue(malformed,1,2,2,9,9,'POSSIBLE_TERMINAL_EXISTENCE')

    def test_power_and_invalidation(self):
        A=[{0:2,1:1},{1:1}];B=[{0:2},{1:1}]
        s={'initial':[(0,1)],'source':'old'};t={'initial':[(0,1)],'source':'new'}
        proof=power.build(A,s,10,17);old=power.verify(A,s,10,17,proof)
        bad=copy.deepcopy(proof);bad['nodes'][1][0][0][1]+=1
        with self.assertRaises(ValueError):power.verify(A,s,10,17,bad)
        bad=copy.deepcopy(proof);bad['nodes'][1][0].pop()
        with self.assertRaises(ValueError):power.verify(A,s,10,17,bad)
        with self.assertRaises(ValueError):power.endpoint(old,t,{0:1},4,5)
        with self.assertRaises(ValueError):power.endpoint(old,s,{0:1},4,11)
        with self.assertRaises(ValueError):power.endpoint(old,s,{1:1},4,5)
        patch=power.repair(old,s,B,t);new=power.verify_repair(old,s,B,t,patch)
        fresh=power.verify(B,t,10,17,power.build(B,t,10,17))
        self.assertEqual(new.powers,fresh.powers)
        bad=copy.deepcopy(patch);bad['levels'][0]['changed']=[]
        with self.assertRaises(ValueError):power.verify_repair(old,s,B,t,bad)
        self.assertEqual(power.endpoint(new,t,{0:1},4,5)[0],{0:5})
        self.assertEqual(power.endpoint(fresh,t,{0:1},0,5)[0],{0:1})

    def test_small_direct_word_oracle(self):
        rng=random.Random(433);actions=['a','b'];states=['p','q'];checks=0
        for _ in range(12):
            g=make('ATTEMPTED_STICKY',actions,['p'],{
                **{s:{a:[t for t in states if rng.randrange(3)==0] for a in actions} for s in states},
                'z':{a:['z'] for a in actions}}, {'p':0,'q':0,'z':1},['GOOD','BLOCKED'],'z')
            ids,edges,_=support.prepare(g);counts=[]
            for w in product(actions,repeat=3):
                vec={ids['p']:1}
                for a in w:
                    nxt={}
                    for i,n in vec.items():
                        for t in range(len(g['states'])):
                            if edges[g['states'][i]][a]&(1<<t):nxt[t]=nxt.get(t,0)+n
                    vec=nxt
                counts.append(sum(vec.get(ids[t],0) for t in states))
            for k in (1,2):
                amb=count.ambiguity(g,3,k)
                self.assertEqual(count.cap_holds(g,3,k,1,amb),max(counts)<=k)
                if max(counts)<=k:
                    for target in (1,3):
                        p,_,_=count._proof(g,3,k,target,1,1,'KNOWN_TERMINAL_EXISTENCE',capture=True,qualified=amb)
                        self.assertEqual(p['result']['decision']=='YES',sum(c>0 for c in counts)>=target);checks+=1
        self.assertGreaterEqual(checks,12)

    def test_top_self_seal_not_authority(self):
        p=json.loads((ROOT/'experiments/threshold-transfer/receipts/proof.json').read_text())
        p['scope']['countedClock']='wall time';p['seal']=digest({k:v for k,v in p.items() if k!='seal'})
        with self.assertRaises(ValueError):certificate.check(p)


if __name__=='__main__':unittest.main()
