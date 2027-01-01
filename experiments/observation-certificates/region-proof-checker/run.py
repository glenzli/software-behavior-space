"""Tiny declared synthetic proof checks only; no fine solver or source claim."""
import json,copy
from cert import *
pass_=lambda to:{'kind':'pass','to':to}
bad={'kind':'bad'};unknown={'kind':'unknown'}
# Two states in each block; exact bad distance [2,1]; no unknown.
g={'identity':'synthetic-static-proof','actions':['a','b'],'rows':[
    [pass_(2),pass_(0)],[pass_(3),pass_(2)],[bad,pass_(2)],[bad,bad]]}
q=[0,0,1,1]
r={'bad':{'lower':[2,1],'upper':[2,1]},'unknown':{'lower':[None,None],'upper':[None,None]}}
s=summary(g,q);proof=check_certificate(g,q,s,r);assert proof['authority']=='EXACT_DISTANCE_PAIR'
assert first_actions(g,q,r)==[{'bad':'a','unknown':None}]*4
# Original accepted proof summary: upper min profiles omit dominated
# supersets; both actual row profiles still covered.
def rejected(fn):
    try:fn()
    except ValueError as e:return str(e)
    raise AssertionError('forged proof accepted')
controls={}
x=copy.deepcopy(r);x['bad']['lower']=[None,None];x['bad']['upper']=[None,None]
controls['infinite_with_terminal']=rejected(lambda:check_certificate(g,q,s,x))
x=copy.deepcopy(r);x['bad']['lower'][0]=1;x['bad']['upper'][0]=1
controls['too_small_without_descent']=rejected(lambda:check_certificate(g,q,s,x))
x=copy.deepcopy(s);x['blocks'][1]['may']=[e for e in x['blocks'][1]['may'] if e[0]!='bad']
controls['omitted_terminal_summary']=rejected(lambda:check_certificate(g,q,x,r))
x=copy.deepcopy(s);x['blocks'][0]['minimal_profiles']=[]
controls['vacuous_upper_profile']=rejected(lambda:check_certificate(g,q,x,r))
# Lower and upper bounds may be loose but are not exact authority:
bounded=copy.deepcopy(r);bounded['bad']['lower'][0]=1
assert check_certificate(g,q,s,bounded)['authority']=='BOUNDED_DISTANCE_PAIR'
controls['partial_cannot_emit_first_actions']=rejected(lambda:first_actions(g,q,bounded))
# Non-witness pass can change to a different but already legal rank target;
# exact ranks retain validity. Terminal-to-unknown destroys both upper and
# lower proof on the precise changed row.
ok=copy.deepcopy(g);ok['identity']='nonwitness-changed';ok['rows'][0][1]=pass_(3)
delta_ok=updated_rank_obligations(g,ok,q,r,s);assert delta_ok['old_rank_reusable']
assert check_certificate(ok,q,summary(ok,q),r)['authority']=='EXACT_DISTANCE_PAIR'
bad_change=copy.deepcopy(g);bad_change['identity']='terminal-unknown';bad_change['rows'][3]=[unknown,unknown]
delta_bad=updated_rank_obligations(g,bad_change,q,r,s);assert not delta_bad['old_rank_reusable']
assert {(f['type'],f['terminal']) for f in delta_bad['failed']}=={('lower','unknown'),('upper','bad')}
controls['new_unknown_invalidates_old_rank']=rejected(lambda:check_certificate(bad_change,q,summary(bad_change,q),r))
# Canonical action order can change without unlabeled profile/rank changes;
# original first action still must be rebuilt.
swap=copy.deepcopy(g);swap['identity']='swap-a-b-row';swap['rows'][0].reverse()
assert changed_profiles(g,swap,q)==[]
assert check_certificate(swap,q,summary(swap,q),r)['authority']=='EXACT_DISTANCE_PAIR'
assert first_actions(swap,q,r)[0]['bad']=='b'
# Deleting the sole minimum profile can promote a dominated remaining
# profile. Profile multiset retained, or affected block must be re-read.
old=summary(g,q)['blocks'][1]
assert old['minimal_profiles']==[[['bad',0]]]
promote={'identity':'promote-dominated','actions':['a','b'],'rows':[g['rows'][0],[pass_(2),pass_(2)],g['rows'][2]]}
# only proof-summary check, graph reduction not a claimed scoped source edit
ps=summary(promote,[0,0,1])['blocks'][1]
assert ps['minimal_profiles']==[[['bad',0],['pass',1]]]
out={'scope':'declared synthetic certificate acceptance/rejection, no BFS/source/production/timing','proof':proof,'summary':s,'first':first_actions(g,q,r),
     'controls':controls,'bounded_authority':check_certificate(g,q,s,bounded)['authority'],
     'incremental':{'rank_reusable':delta_ok,'invalidated':delta_bad,'canonical_witness_recomputed':first_actions(swap,q,r)[0],
        'profile_promotion_after_removal':{'previous':old['minimal_profiles'],'new':ps['minimal_profiles']}},
     'nonempty_antichain_required':True}
print(json.dumps(out,sort_keys=True,indent=2))
