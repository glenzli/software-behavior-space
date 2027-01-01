def certificate(name,anchors,effects,candidates,*,worlds='row-product',tol=None,coverage='qualified-upper',identity=True):
 # anchors: (id, role, step, capacity, owner, epoch, observed_key, anchor_value)
 # effects: (id, role, step, owner, epoch), candidates: (effect,anchor,identity,error_upper)
 H=max([0]+[a[2] for a in anchors]+[e[2] for e in effects])
 return {'schema':'causal-anchor/1','id':name,'claim':{'horizon_unit':'event','H':H,'need_identity':identity,'error_tolerance':tol},
  'worlds':worlds,'coverage':coverage,'anchors':[dict(zip(['id','role','step','capacity','owner','epoch','observed_key','numeric_anchor'],a)) for a in anchors],
  'effects':[dict(zip(['id','role','step','owner','epoch'],e)) for e in effects],
  'edges':[dict(zip(['effect','anchor','identity','error_upper'],x)) for x in candidates]}
def a(id,role='linear-grant',step=0,cap=1,owner='slot',epoch='epoch0',key='ticket7',num=None):
 return (id,role,step,cap,owner,epoch,key,num)
def e(id,role='consume',step=1,owner='slot',epoch='epoch0'):
 return (id,role,step,owner,epoch)
def edge(i,j,iden='proved',err='0'):return(i,j,iden,err)
def cases():
 A=[a('G0')]; E=[e('T0')]
 C=[certificate('paint_fixed_epoch',A,E,[edge('T0','G0')])]
 # Two successful take events on one grant deliberately contradict no-regrant.
 C.append(certificate('paint_same_epoch_double_take',A,E+[e('T1',step=2)],[edge('T0','G0'),edge('T1','G0')]))
 # A consumed writer value may enter commit or cancel branch; no native durability inferred.
 # One event at step2 consumes a previously generated right to invoke downstream commit.
 C.append(certificate('paint_consume_to_one_commit_call',[a('T0',step=1)], [e('P0','commit-invoke',2)],[edge('P0','T0')]))
 C.append(certificate('paint_unqualified_durable_effect',[a('T0',step=1)],[e('P0','publish-durable',2)],[edge('P0','T0','unknown',None)],coverage='unqualified'))
 A=[a('old',epoch='epoch0'),a('new',step=1,epoch='epoch1')]
 E=[e('success0',step=2,epoch='epoch0'),e('success1',step=3,epoch='epoch1')]
 D=[edge(i,j,'proved' if (i,j) in [('success0','old'),('success1','new')] else 'violated') for i in ['success0','success1'] for j in ['old','new']]
 C.append(certificate('ticket_ABA_ambiguous',A,E,D))
 C.append(certificate('ticket_ABA_capacity_does_not_resolve_identity',A,E,D,worlds='qualified-capacity'))
 C.append(certificate('ticket_epochs_qualified',A,E,[D[0],D[3]]))
 # Two outcomes share one observed key; existence of a matching is not universal capacity.
 A=[a('A'),a('B',key='same token')];E=[e('p'),e('q')]
 D=[edge(i,j) for i in ['p','q'] for j in ['A','B']]
 C.append(certificate('Hall_only_not_actual_injection',A,E,D))
 C.append(certificate('qualified_injection_without_unique_assignment',A,E,D,worlds='qualified-capacity'))
 C.append(certificate('inconsistent_qualified_injection',A[:1],E,[edge('p','A'),edge('q','A')],worlds='qualified-capacity'))
 # Actual numerical anchor ambiguity may be resolved by independent qualified
 # linear capacity, not by treating numeric closeness as an identifier.
 A=[a('A',num='-200'),a('B',num='-600')]
 E=[e('value600','restore-projection'),e('value200','restore-projection')]
 D=[edge('value600','A',err='400'),edge('value600','B'),edge('value200','A')]
 C.append(certificate('numeric_edge_without_correlation',A,E,D,tol='100'))
 C.append(certificate('capacity_eliminates_unfeasible_numeric_edge',A,E,D,worlds='qualified-capacity',tol='100'))
 # Wave history is reusable, no linear grant bound applies.
 A=[a('past','history-anchor',cap=None,num='-200'),a('saved','history-anchor',cap=None,num='-600')]
 E=[e('undo1','history-restore',1),e('redo1','history-restore',2),e('undo2','history-restore',3)]
 D=[edge('undo1','past',err='400'),edge('redo1','saved'),edge('undo2','past',err='400')]
 C.append(certificate('wave_history_latest_anchor_100',A,E,D,tol='100'))
 C.append(certificate('wave_history_latest_anchor_400',A,E,D,tol='400'))
 # No-op acceptance is not a changed-version append; revision is reusable in no-op class.
 A=[a('r2','reusable-observation',cap=None,key='rev2')]
 E=[e('save1','native-cas-noop',1),e('save2','native-cas-noop',2)]
 C.append(certificate('wave_noop_same_revision',A,E,[edge('save1','r2'),edge('save2','r2')]))
 A=[a('r2','changed-version',cap=1,key='rev2')]
 E=[e('append1','changed-cas',1),e('append2','changed-cas',2)]
 C.append(certificate('wave_two_changed_appends_same_revision_forbidden_if_noABA',A,E,[edge('append1','r2'),edge('append2','r2')]))
 # Storybook three attempts only, repeated failed CAS read does not consume a changed revision.
 A=[a('v0','reusable-observation',cap=None,key='last_modified0'),a('v1','changed-version',step=2,cap=1,key='last_modified1')]
 E=[e('rejected','failed-cas',1),e('accepted','changed-cas',3)]
 C.append(certificate('storybook_retry_different_effect_roles',A,E,[edge('rejected','v0'),edge('accepted','v1')]))
 C.append(certificate('storybook_same_revision_changed_payload_unknown',A,E,[edge('rejected','v0'),edge('accepted','v1','unknown')]))
 return C
