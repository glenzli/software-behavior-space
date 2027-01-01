"""Bind a new joint receipt to an independently validated old native optimum."""
from ..feedback.runtime import digest,files
from ..obligation.machine import need
from . import admission, case, chain, reuse


def tools():
    return files('scripts/readout_reuse.py',*(f'src/readout_reuse/{n}.py' for n in ('__init__','admission','case','chain','reuse','certificate')))


def admitted():
    domain,base,joint,wave,comparative=admission.load()
    old,cert,new,literal,scope=case.shadow(domain,base,joint)
    return old,cert,new,literal,scope,wave,joint['certificate'],comparative


def structural(literal,new,wave):
    equal=chain.factor(literal,new)
    priced={**new,'cost':{**new['cost'],'active':2}}
    f=chain.factor(literal,priced); upper=reuse.audit(priced,chain.tree(literal,f['jointOrder']))
    need(f['jointTotal']==str(upper['total']) and not f['free'],"PRICE_STRUCTURE_DIFFERS")
    return {'equalPrice':equal,'changedPriceHypothetical':{'factor':f,'upper':upper},'wave':case.wave(wave)}


def derive(old,cert,new,literal,scope,wave,tree,accepted):
    result=reuse.verify(old,cert,new,tree,accepted,lambda x:x[-1])
    prior=reuse.audit(new,cert['policy'],diagnostic=True)
    prior['tightPath']=reuse.tight(old,cert,cert['policy'])
    need(len(prior['mixedLeaves'])==2,"OLD_MIXED_LEAF_CONTROL_DRIFT")
    f=structural(literal,new,wave)
    need((result['candidate']['worst'],str(result['candidate']['total']))==(f['equalPrice']['worst'],f['equalPrice']['jointTotal']),"GUARD_PROOF_DIFFERS")
    return {'reuse':result,'oldTreeDiagnostic':prior,'structure':f}


def compare_structure(result,comparison):
    # Independent comparator is archived, not rerun or used as the lower proof.
    ref=comparison['guard-chain']
    for name,row in result['structure']['wave']['cases'].items():
        native=ref['wave']['cases'][name]; f=row['factor']
        need(str(native['freshNativeLast']['total'])==f['lastTotal'] and
             str(native['freshNativeJoint']['total'])==f['jointTotal'] and
             native['freshNativeLast']['worst']==native['freshNativeJoint']['worst']==f['worst'],"WAVE_ARCHIVED_REFERENCE_DIFFERS")
    return {'waveNumericNativeReferences':'MATCH_PINNED_INDEPENDENT_EXPERIMENT','replayedFreshWaveLowerNodes':0}


def issue():
    pins=tools();old,cert,new,L,scope,wave,reference,comparison=admitted()
    accepted=reuse.accept(old,cert)
    tree=chain.tree(L,chain.factor(L,new)['jointOrder'])
    result=derive(old,cert,new,L,scope,wave,tree,accepted)
    result["comparative"]=compare_structure(result,comparison)
    adaptive,_=admission.native()
    body={'format':'sbs.readout-reuse/1','sourcePins':admission.PINS,'rawArchivePins':admission.RAW,'tools':pins,'scope':scope,
          'tree':tree,'result':result,'independentArchivedJointRef':adaptive.digest(reference),
          'liveRuntime':'UNKNOWN','mayPromoteLive':False}
    need(tools()==pins,"READOUT_PROGRAM_DRIFT")
    return {**body,'seal':digest(body)}


def check(candidate):
    pins=tools();old,cert,new,L,scope,wave,reference,comparison=admitted()
    adaptive,_=admission.native()
    need(type(candidate) is dict and set(candidate)=={'format','sourcePins','rawArchivePins','tools','scope','tree','result',
          'independentArchivedJointRef','liveRuntime','mayPromoteLive','seal'} and candidate['format']=='sbs.readout-reuse/1',"READOUT_FORMAT")
    need(candidate['sourcePins']==admission.PINS and candidate['rawArchivePins']==admission.RAW and candidate['tools']==pins
         and candidate['scope']==scope and candidate['independentArchivedJointRef']==adaptive.digest(reference)
         and candidate['liveRuntime']=='UNKNOWN' and candidate['mayPromoteLive'] is False,"READOUT_SCOPE_DRIFT")
    need(candidate['seal']==digest({k:v for k,v in candidate.items() if k!='seal'}),"READOUT_OUTER_SEAL")
    accepted=reuse.accept(old,cert)
    wanted=derive(old,cert,new,L,scope,wave,candidate['tree'],accepted)
    wanted["comparative"]=compare_structure(wanted,comparison)
    need(candidate['result']==wanted and tools()==pins,"READOUT_RESULT_DIFFERS")
    return {'checked':True,'seal':candidate['seal'],'scopeRef':digest(scope),'liveRuntime':'UNKNOWN','mayPromoteLive':False,
            'independentArchivedJointRef':candidate['independentArchivedJointRef'],**wanted}


def reference():
    old,cert,new,L,scope,wave,reference,comparison=admitted()
    adaptive,checker=admission.native()
    checker.verify(new,reference)
    need(reference['status']=='CERTIFIED_OPTIMUM' and (reference['worst'],reference['mass_total_cost'])==(cert['worst'],cert['mass_total_cost']),"JOINT_REFERENCE_DIFFERS")
    return {'checked':True,'scopeRef':digest(scope),'nativeJointLowerNodes':len(reference['nodes']),
            'nativeJointProofRef':adaptive.digest(reference),'worst':reference['worst'],'total':reference['mass_total_cost'],'liveRuntime':'UNKNOWN'}
