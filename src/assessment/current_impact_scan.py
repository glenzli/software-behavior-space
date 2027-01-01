"""Explicit multi-record metadata scan; uses the existing typed inspect owners.
No source proof replay, semantic comparison, automatic reissue or mutation.
"""
from pathlib import Path
import re
from ..feedback.runtime import digest,sha
from ..obligation.machine import need
from . import current_maintenance as cm,wave_pair_maintenance as wm,raw_wave_pair,raw_ts,raw_python

FORMAT='sbs.current-evidence-scan-request/1'
OUTPUT='sbs.current-evidence-metadata-scan/1'
LIMIT=65_536
MAX_ENTRIES=16
MATCH='MATCHES_RECORDED_IDENTITY_ONLY'
RAW={'TYPESCRIPT_CURRENT_RAW_CALL':raw_ts,'PYTHON_CURRENT_RAW_CALL':raw_python}
WAVE=raw_wave_pair.PROVIDER


def permitted_file_path(path):
    need(type(path) is str and path.strip() and path!='-' and len(path)<=2048,'CURRENT_SCAN_FILE_PATH')
    # As with existing intake, do not read stdin or a final symlink. The
    # typed owners independently enforce their fixed source workspace paths.
    need(not Path(path).is_symlink(),'CURRENT_SCAN_FILE_PATH')


def load_manifest(path):
    permitted_file_path(path);raw,m=cm.load(path,LIMIT)
    need(type(m) is dict and set(m)=={'format','entries'} and m['format']==FORMAT
         and type(m['entries']) is list and 1<=len(m['entries'])<=MAX_ENTRIES,'CURRENT_SCAN_MANIFEST')
    ids=set()
    for x in m['entries']:
        need(type(x) is dict and set(x)=={'id','workspace','record','request','qualification','proof'}
             and type(x['id']) is str and re.fullmatch(r'[A-Za-z0-9_.:-]{1,96}',x['id'])
             and x['id'] not in ids and type(x['workspace']) is str and x['workspace'].strip()
             and x['workspace']!='-' and len(x['workspace'])<=2048,'CURRENT_SCAN_ENTRY')
        ids.add(x['id'])
        for k in ('record','request','qualification','proof'):permitted_file_path(x[k])
    return raw,m


def type_of(record):
    need(type(record) is dict,'CURRENT_SCAN_RECORD_KIND')
    p=record.get('provider')
    if p in RAW and record.get('format')==cm.RECORD:return p,cm
    if p==WAVE and record.get('format')==wm.RECORD:return p,wm
    raise ValueError('CURRENT_SCAN_RECORD_KIND')


def action_support(provider):
    if provider in RAW:
        return {'explicitReplay':'OWNER_CHECK_REQUIRED',
                'originalCarrierReissue':'EXPLICIT_ORIGINAL_RECORD_RECHECK_AND_REISSUE_AVAILABLE_IF_QUALIFIED',
                'versionComparison':'TWO_INDEPENDENTLY_CHECKED_VERSION_PROOFS_REQUIRED'}
    if provider==WAVE:
        return {'explicitReplay':'FIXED_CURRENT_BYTE_MATCH_OWNER_CHECK_REQUIRED',
                'originalCarrierReissue':'CHANGED_SOURCE_REISSUE_UNAVAILABLE_FIXED_SOURCE',
                'versionComparison':'CHANGED_SOURCE_COMPARISON_UNAVAILABLE_FIXED_SOURCE'}
    return {'explicitReplay':'UNAVAILABLE_UNKNOWN_RECORD','originalCarrierReissue':'UNAVAILABLE_UNKNOWN_RECORD',
            'versionComparison':'UNAVAILABLE_UNKNOWN_RECORD'}


def metadata_matches(provider,i):
    if provider==WAVE:
        return (i['sourceSnapshotStatus']=='AVAILABLE'
                and all(x['status']==MATCH for x in i['sourceIdentity'])
                and all(x==MATCH for x in i['externalEvidenceIdentity'].values())
                and i['selectedRegistrationAvailable'] is True and i['toolBytesMatch'] is True
                and i['maintenanceOwnerByteMatch'] is True and i['sameFixedSourceRequest'] is True
                and i['sameIndependentRequirement'] is True
                and i['plans']==['EXPLICIT_FIXED_OWNER_REPLAY_REQUIRED_NO_CURRENT_CHECK'])
    return (all(x==MATCH for x in i['identity'].values()) and i['toolBytesMatch'] is True
            and i['maintenanceOwnerByteMatch'] is True and i['sameIndependentRequirements'] is True
            and i['sameOriginalCaller'] is True and i['sameSourceRequest'] is True
            and i['plans']==['EXPLICIT_OWNER_REPLAY_REQUIRED_NO_CURRENT_PROOF_CHECK'])


def source_group(provider,record,inspection,workspace):
    """Recorded scope + observed byte identity alignment, never proof authority.
    Only use when every typed inspection identity matches the supplied record.
    """
    s=record['typedScope'];q=record['qualificationRequest']
    scope={k:s[k] for k in ('sourceRef','scopeRef','semanticRef','qualificationRef','sourceRequestRef',
                            'qualificationReceiptSHA','qualificationReceiptSeal','scopeKind','clock','observation','authorityScope')}
    identity=record['inputs']
    need(s['provider']==provider and scope['sourceRequestRef']==digest(q)
         and scope['qualificationReceiptSHA']==identity['qualificationByteSHA']
         and scope['qualificationReceiptSeal']==identity['qualificationSeal'],'CURRENT_SCAN_GROUP_SCOPE')
    if provider==WAVE:
        need(s['clock']=='SERIAL_FIXTURE_ACTION_COMPLETION' and q['source']['file']==raw_wave_pair.SOURCE and
             q['testCaller']['file']==raw_wave_pair.TEST,'CURRENT_SCAN_GROUP_SCOPE')
        scope.update({k:s[k] for k in ('ownerRef','epochRef','joinRef')})
        vector=[{k:x[k] for k in ('role','file','sha256')} for x in inspection['sourceIdentity']]
        need([x['file'] for x in vector]==[raw_wave_pair.SOURCE,raw_wave_pair.TEST]
             and vector[0]['sha256']==s['sourceSHA']==q['source']['sha256']
             and vector[1]['sha256']==s['diagnosticTestSHA']==q['testCaller']['sha256']
             and vector==identity['sourceVector'],'CURRENT_SCAN_GROUP_SCOPE')
    else:
        own=RAW[provider]
        need(s['clock']=='SERIAL_FUNCTION_CALL_COMPLETION' and s['sourceFile']==q['source']['file']==own.SOURCE
             and inspection['currentSourceSHA']==s['sourceSHA']==q['source']['sha256']==identity['sourceSHA'],
             'CURRENT_SCAN_GROUP_SCOPE')
        scope.update({k:s[k] for k in ('actorRef','actionRef','callerContract','parameterType')})
        vector=[{'role':'SOURCE','file':own.SOURCE,'sha256':inspection['currentSourceSHA']}]
    # Workspace reference binds the exact canonical root string already passed
    # to inspect; do not resolve again after its stability check.
    # Include exact receipt identity and full qualification request in the key,
    # but not the separate independent predicate or old verdict.
    source={'provider':provider,'workspaceRef':digest({'resolvedWorkspace':workspace}),
            'observedSourceVector':vector,'recordedScope':scope,'recordedSourceRequestRef':digest(q)}
    return digest(source),source


def resolved_workspace(path):
    try:
        root=Path(path).expanduser().resolve(strict=True)
        return str(root) if root.is_dir() else None
    except (OSError,RuntimeError):
        return None


def safe_reason(e):
    reason=str(e) if type(e) is ValueError else ''
    return reason if re.fullmatch(r'[A-Z][A-Z_0-9]{1,96}',reason) else 'UNAVAILABLE_'+type(e).__name__.upper()


def scan(manifest_path):
    raw,manifest=load_manifest(manifest_path)
    counters={'recordLoadAttempts':0,'recordLoadsSucceeded':0,'typedInspectInvocations':0,
              'typedInspectionsCompleted':0,'metadataMatchedItems':0,'withdrawnOrUnavailableItems':0}
    items=[];groups={}
    for x in manifest['entries']:
        provider=None;record_sha=None;record_seal=None;catalog_key=None;binding=None
        counters['recordLoadAttempts']+=1
        try:
            record_raw,record=cm.load(x['record'],cm.LIMIT)
            counters['recordLoadsSucceeded']+=1;record_sha=sha(record_raw)
            provider,typed=type_of(record)
            record_seal=record.get('seal');catalog_key=record.get('catalogKey')
            # Owner-specific inspect is metadata only and validates record
            # integrity, never the underlying source proof.
            counters['typedInspectInvocations']+=1
            # Fix the resolved root *before* the typed owner reads source.
            # Recheck the explicit root afterwards; do not group bytes from
            # a prior root under a silently changed root alias.
            bound=resolved_workspace(x['workspace'])
            i=typed.inspect(bound if bound is not None else x['workspace'],x['request'],x['qualification'],x['proof'],record)
            stable=bound is not None and resolved_workspace(x['workspace'])==bound
            binding={'resolvedRootRef':None if bound is None else digest({'resolvedWorkspace':bound}),
                     'stableAcrossInspection':stable}
            need(i['proofRechecked'] is False and i['parserEnvironmentRechecked'] is False
                 and i['actualRuntime']=='UNKNOWN' and i['mayPromoteLive'] is False,'CURRENT_SCAN_INSPECT_SCOPE')
            counters['typedInspectionsCompleted']+=1
            matched=metadata_matches(provider,i) and stable;group_ref=None
            if matched:
                counters['metadataMatchedItems']+=1
                status='MATCHES_RECORDED_METADATA_ONLY_EXPLICIT_REPLAY_REQUIRED'
                # A malformed claimed scope can be a metadata match but is
                # ineligible for alignment. Never promote it to provenance.
                try:
                    gid,key=source_group(provider,record,i,bound)
                    g=groups.setdefault(gid,{'groupRef':gid,'sourceIdentity':key,'recordIds':[]})
                    g['recordIds'].append(x['id']);group_ref=gid
                except (ValueError,OSError,KeyError,TypeError,RecursionError):pass
            else:
                counters['withdrawnOrUnavailableItems']+=1
                status='WITHDRAW_CURRENT_EVIDENCE_ELIGIBILITY'
            item={'id':x['id'],'provider':provider,'catalogKey':catalog_key,'recordByteSHA':record_sha,
                  'recordSeal':record_seal,'status':status,'inspection':i,'sourceIdentityGroupRef':group_ref,'workspaceRootBinding':binding,
                  'supportedNextActions':action_support(provider)}
        except (ValueError,OSError,KeyError,TypeError,AttributeError,RecursionError) as e:
            # One missing or invalid record/input does not remove other
            # records. There is no current verdict or eligibility for this one.
            counters['withdrawnOrUnavailableItems']+=1
            item={'id':x['id'],'provider':provider,'catalogKey':catalog_key,'recordByteSHA':record_sha,
                  'recordSeal':record_seal,'status':'METADATA_INSPECTION_UNAVAILABLE_WITHDRAW_ELIGIBILITY',
                  'reason':safe_reason(e),'inspection':None,'sourceIdentityGroupRef':None,'workspaceRootBinding':binding,
                  'supportedNextActions':action_support(provider)}
        items.append(item)
    need(cm.bounded(manifest_path,LIMIT)==raw,'CURRENT_SCAN_MANIFEST_DRIFT')
    # No cache or proof reuse: these groups are recorded scope identity plus
    # observed bytes at each separate inspection, not one shared atomic read.
    scope_groups=list(groups.values())
    counters['recordedSourceIdentityGroups']=len(scope_groups)
    counters['groupedMetadataMatchedItems']=sum(len(g['recordIds']) for g in scope_groups)
    return cm.finish(OUTPUT,{'manifestByteSHA':sha(raw),'manifestRef':digest(manifest),'items':items,
        'recordedSourceIdentityGroups':scope_groups,'counts':counters,
        'groupMeaning':'EXACT_RECORDED_SCOPE_AND_OBSERVED_SOURCE_BYTES_ON_SAME_RESOLVED_ROOT_METADATA_ONLY',
        'sourceSnapshotsShared':False,'proofRechecked':False,'parserEnvironmentRechecked':False,
        'sourceQualificationPerformed':False,'reissuePerformed':False,'catalogMutation':False,
        'actualRuntime':'UNKNOWN','mayPromoteLive':False,'actualProbeExecuted':False,'externalActionExecuted':False})
