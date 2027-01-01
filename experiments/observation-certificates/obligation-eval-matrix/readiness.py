"""Read-only positive evidence inventory; no proof transfer into Driver28 graph."""
from pathlib import Path
from collections import Counter
from pins import B,sha,need,bundle
import json
def dispatcher():
 h='e1bdf52a282e55f33884d333e628d46bb046bc4562eab6dc2801cd19d7563af6'
 hits=[x.parent for x in B.glob('*/MANIFEST.json') if sha(x.read_bytes())==h]
 p=hits[0] if len(hits)==1 else Path('/tmp/sbs-effect-dispatch-portable.q7X7RJfN')
 b=(p/'MANIFEST.json').read_bytes();need(sha(b)==h,'dispatcher seal')
 manifest=json.loads(b)
 for f,r in manifest['files'].items():
  q=(p/f).read_bytes();need(len(q)==r['bytes'] and sha(q)==r['sha256'],'dispatcher file '+f)
 d=json.loads((p/'effect-dispatch-bundle.json').read_text())
 need(sha((p/'effect-dispatch-bundle.json').read_bytes())=='02a09ce28c004623eaef2f7c0303596af670291dacd51319a41b2c127c27abdd','dispatcher bundle')
 cases={x['caseId']:x['judgments'] for x in d['cases']}
 counts=Counter(x for v in cases.values() for x in v.values())
 need(len(cases)==9 and sum(counts.values())==41,'dispatcher rows')
 return {'manifest':h,'case_count':len(cases),'judgments':dict(counts),'negative_controls':len(d['negativeTests']),
   'observed_independent_sealed_prototype_only':True,'cases':cases}
def python():
 p=bundle('MANIFEST.sha256','eb00f2bebec86db3b9a2b9f5f96bbf9d0a31a31ffbb85a3cc48250a7eee79610','/tmp/sbs-sol-python-adapter-jan1.KF8dLCsO')
 c=json.loads((p/'check-result.json').read_text());cli=json.loads((p/'cli-result.json').read_text());region=json.loads((p/'region-summary.json').read_text())
 need(c['nativeTotal']==772 and c['unknownTotal']==19 and len(c['audit'])==6,'Sol2 check receipt')
 need(all(x['qualify'] and x['verify'] and x['step'] and x['forgedIRRejected'] and x['missingChoiceUnknown'] for x in cli),'CLI controls')
 return {'manifest':'eb00f2bebec86db3b9a2b9f5f96bbf9d0a31a31ffbb85a3cc48250a7eee79610','states_action_rows':791,'scoped_native_rows':772,'typed_unknown':19,
 'source_cases':[x['name'] for x in c['audit']],'cli_entries':[x['entry'] for x in cli],
 'region_case_count':len(region['cases']),'receipt_tamper_rejections':c['receiptTamperRejected'],
 'observed_independent_sealed_prototype_only':True}
