"""Route-only current registration; only canonical, reviewed local entries."""
import os
from ..feedback.runtime import ROOT,sha
from ..obligation.machine import need
from scripts.evaluate import documents

DIRECTORY='src/assessment/providers'
# These are fixed reviewed owner choices, not user-supplied import targets.
# Adding a reviewed static route does not change independently checked proofs.
KNOWN={
 'TYPESCRIPT_CURRENT_RAW_CALL':('STAGE65_TYPESCRIPT_RAW','732eaa1a888194beb3fefc77506a5e1426c465902d2fb3cb52f215e102e1d3fd'),
 'PYTHON_CURRENT_RAW_CALL':('CURRENT_PYTHON_RAW','ca6c89269cd99234052d9857d75deaf5d502ace2de5e67ff1d4443f345d6a198'),
 'CPP_CURRENT_WAVE_SERIAL_PAIR':('CURRENT_WAVE_SERIAL_PAIR','2e3cea48398a12cee889157df73349b946e70835a4f1662396626930c413b56e'),
 'CPP_CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX':('CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX','8b88da3b4b5e5e81ac9ee7ef13844f136c5317273195b0e7649a2a6f1ea71820'),
}


def descriptor(provider):
    need(type(provider) is str and provider in KNOWN,'CURRENT_UNREGISTERED_PROVIDER')
    owner,h=KNOWN[provider]
    base=ROOT/DIRECTORY;p=base/(provider+'.json')
    need(base.is_dir() and not base.is_symlink() and not base.parent.is_symlink(),'CURRENT_REGISTRY_PATH')
    need(p.is_file() and not p.is_symlink() and p.stat().st_size<=4096,'CURRENT_UNREGISTERED_PROVIDER')
    b=p.read_bytes();need(len(b)<=4096 and sha(b)==h,'CURRENT_DESCRIPTOR_DRIFT')
    d=documents(p,4096)
    need(p.read_bytes()==b and d['format']=='sbs.current-raw-provider/1'
         and d['id']==provider and d['owner']==owner,'CURRENT_DESCRIPTOR_BINDING')
    return d


def select(provider):
    d=descriptor(provider)
    if d['owner']=='STAGE65_TYPESCRIPT_RAW':
        from . import raw_ts as owner
    elif d['owner']=='CURRENT_PYTHON_RAW':
        from . import raw_python as owner
    elif d['owner']=='CURRENT_WAVE_SERIAL_PAIR':
        from . import raw_wave_pair as owner
    elif d['owner']=='CURRENT_WAVE_ARCHIVE_REPEAT_SUFFIX':
        from . import raw_wave_repeat as owner
    else:
        raise ValueError('CURRENT_UNREGISTERED_OWNER')
    need(owner.PROVIDER==provider,'CURRENT_OWNER_BINDING')
    # Only selected canonical descriptor and selected owner matter here.
    return owner


def inventory():
    """Metadata-only directory audit, not qualification or proof recheck."""
    base=ROOT/DIRECTORY
    need(base.is_dir() and not base.is_symlink() and not base.parent.is_symlink(),'CURRENT_REGISTRY_PATH')
    with os.scandir(base) as it:
        entries=[]
        for e in it:
            need(len(entries)<32,'CURRENT_REGISTRY_LIMIT')
            entries.append(e.name)
    records=[];unexpected=sorted(set(entries)-{x+'.json' for x in KNOWN})
    for provider in sorted(KNOWN):
        if provider+'.json' not in entries:
            records.append({'id':provider,'status':'NOT_REGISTERED','descriptorSHA':None});continue
        try:
            d=descriptor(provider)
            records.append({'id':provider,'status':'REGISTERED_DESCRIPTOR_IDENTITY_ONLY','descriptorSHA':KNOWN[provider][1],
                            'sourceFile':d['sourceFile'],'clock':d['clock'],'owner':d['owner']})
        except (ValueError,OSError,KeyError,TypeError):
            records.append({'id':provider,'status':'INVALID_DESCRIPTOR','descriptorSHA':None})
    # Unexpected aliases, duplicates under alternate names, and arbitrary
    # JSON files cannot acquire authority or be selected by targeted calls.
    invalid=bool(unexpected) or any(x['status']=='INVALID_DESCRIPTOR' for x in records)
    return {'format':'sbs.current-provider-inventory/1','status':'INVALID' if invalid else 'DESCRIPTOR_IDENTITIES_ONLY',
            'providers':records,'unexpectedEntries':unexpected,'proofRechecked':False,'actualRuntime':'UNKNOWN','mayPromoteLive':False}
