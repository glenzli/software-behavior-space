"""Representation-neutral finite partial retraction, Boolean transport and edit closure.
All data must be finite exact semantic evidence for the announced domain. Nothing
in this module establishes that a frontend, a caller, or a production trace is exact.
"""
from collections import Counter,defaultdict
class Invalid(Exception): pass
def check(cond,why):
 if not cond:raise Invalid(why)
def retraction(success,expected_image=None):
 """Map from every successful input to encoded-success output, separately from the rejected inputs.
 The map has common pre/post value type (already established by caller). Partiality is not a no-op.
 """
 check(bool(success),'empty domain'); image=set(success.values())
 check(image<=success.keys(),'output outside successful domain')
 check(all(success[v]==v for v in image),'round trip is not idempotent')
 if expected_image is not None:check(image==set(expected_image),'canonical image does not match')
 fibers=defaultdict(list)
 for pre,post in sorted(success.items()):fibers[post].append(pre)
 check(sum(map(len,fibers.values()))==len(success),'fiber cover')
 return dict(sorted(fibers.items()))
def transport(fibers,query):
 """Complete Boolean must/may image. A singleton fiber in *truth*, not in size,
 suffices for a unique total exact lift. Maximal pointwise sound answers by definition.
 """
 classes=Counter();bad=0;witness=None;changed=0;first_change=None
 for post,preimages in fibers.items():
  vals=[query(q) for q in preimages]
  check(all(type(x) is bool for x in vals),'non-Boolean Q')
  if all(vals):classes['must_true']+=1
  elif not any(vals):classes['must_false']+=1
  else:
   classes['mixed']+=1
   if witness is None: witness={'post':post,'raw_false':preimages[vals.index(False)],'raw_true':preimages[vals.index(True)]}
  for pre,value in zip(preimages,vals):
   if value!=query(post):
    changed+=1
    if first_change is None:first_change={'pre':pre,'post':post,'before':value,'after':query(post)}
 return {'exactly_factors':classes['mixed']==0,'image_points':len(fibers),'must_true':classes['must_true'],'must_false':classes['must_false'],'mixed':classes['mixed'],'may_true':classes['must_true']+classes['mixed'],'changed_inputs':changed,'first_mixed_fiber':witness,'first_changed_input':first_change}
def invariance(fibers,edges,alphabet):
 """Fail-closed total transition source on C×A, inhabiting Value(C) ⨄ Exit.
 Every value post lies in C; every failure really is a terminal, not a synthetic state.
 Thus inserting/removing normalization steps, including intermediate observations, is inert
 on C for arbitrary finite words. Induction, no depth bound. No fairness/liveness claim.
 """
 good=fail=0; image=set(fibers);seen=set()
 for pre,act,result in edges:
  check(pre in image and act in alphabet and (pre,act) not in seen,'coverage or duplicate');seen.add((pre,act))
  tag,v=result
  if tag=='OK':check(v in image,'success leaves image');good+=1
  elif tag=='ERR':check(v is not None,'absent terminal tag');fail+=1
  else:raise Invalid('unknown result')
 check(len(seen)==len(image)*len(alphabet),'incomplete edit coverage')
 return {'initial_states':len(image),'actions':len(alphabet),'closed_value_edges':good,'terminal_error_edges':fail,'total_edges':good+fail,'arbitrary_finite_words':True}
