def A(group,epoch,cap=1):
 return {'cap':cap,'attrs':{'key':group,'epoch':epoch,'constant':'unchanged'}}
def P(event,field,cost=1):return {'event':event,'field':field,'cost':cost}
def c(name,A,R,target,probes,truth,mode='qualified-capacity'):
 return {'name':name,'anchors':A,'rows':R,'target':target,'probes':probes,'truth':truth,'mode':mode,'group':'key'}
def cases():
 # Different physical grants may share a logical token. Only target terminal
 # effects count for group duplicate; other rows are real capacity constraints.
 G={'A1':A('A','e1'),'A2':A('A','e2'),'B1':A('B','e3'),'B2':A('B','e4')}
 R={'t1':['A1','A2'],'t2':['A1','A2','B1','B2']}
 P1={'t2:key':P('t2','key'),'t1:epoch':P('t1','epoch',2),'t2:epoch':P('t2','epoch',2)}
 C=[c('coarse_key_enough',G,R,['t1','t2'],P1,{'t1':'A1','t2':'B1'})]
 # Global logical key collides across distinct lineages despite local cap1.
 C.append(c('distinct_epochs_same_logical_key',G,{'t1':['A1'],'t2':['A2']},['t1','t2'],{}, {'t1':'A1','t2':'A2'}))
 # Fixed physical grant only one success (a second alleged success is inconsistent).
 C.append(c('fixed_arc_consumed_once',G,{'t1':['A1']},['t1'],{}, {'t1':'A1'}))
 C.append(c('fixed_arc_alleged_double_success',G,{'t1':['A1'],'t2':['A1']},['t1','t2'],{}, {'t1':'A1','t2':'A1'}))
 # Absolute same-token read cannot discriminate actual lineage or semantic
 # duplicate if the available field is constant across contenders.
 C.append(c('indistinguishable_global_duplicate',G,R,['t1','t2'],{'t2:constant':P('t2','constant')},{'t1':'A1','t2':'B1'}))
 G={'a':A('K','a'),'b':A('K','b'),'c':A('C','c'),'d':A('D','d')}
 R={'t1':['a','c'],'t2':['b','d'],'background':['a','c']}
 P2={'t1:epoch':P('t1','epoch',3),'t2:epoch':P('t2','epoch',3),'background:key':P('background','key',1)}
 C.append(c('background_probe_breaks_residual_matching',G,R,['t1','t2'],P2,{'t1':'c','t2':'b','background':'a'}))
 # Individual supported edges t1→a and t2→b both feasible separately, jointly
 # impossible because third effect must choose one. Need pair completion.
 R2={'t1':['a','c'],'t2':['b','d'],'background':['a','b']}
 C.append(c('individual_edges_not_jointly_feasible',G,R2,['t1','t2'],{}, {'t1':'c','t2':'b','background':'a'}))
 C.append(c('row_product_loses_capacity_correlation',G,R2,['t1','t2'],{}, {'t1':'c','t2':'b','background':'a'},'row-product'))
 # For independently selectable candidate rows, endpoints-only conflict
 # elimination is exact when no other effect correlations assumed.
 G={'a':A('a','a'),'b':A('b','b'),'c':A('c','c')}
 R={'p':['a','b'],'q':['a','c']}
 P3={'p:epoch':P('p','epoch',1),'q:epoch':P('q','epoch',2)}
 C.append(c('independent_pair_elimination',G,R,['p','q'],P3,{'p':'b','q':'c'},'row-product'))
 # Role distinction: background effect is not target terminal/publication.
 return C
