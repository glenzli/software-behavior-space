import subprocess,json,pathlib,copy,sys
D=pathlib.Path(__file__).parent;R=pathlib.Path.home()/'lab/infer-runtime'
a=json.loads((D/'adapter-results.json').read_text())
def call(q):
 p=subprocess.run([sys.executable,str(D/'cli.py')],input=json.dumps(q),text=True,capture_output=True,check=True,env={'PYTHONDONTWRITEBYTECODE':'1'});return json.loads(p.stdout)
results=[]
for i in [0,3]:
 c=a['cases'][i];p=c['sourceReceipt']['sourcePin'];src=subprocess.check_output(['git','-C',str(R),'show',p['revision']+':'+p['file']]).decode();base={'source':src,'manifest':c['manifest']};q=call(base|{'operation':'qualify'});assert q['status']=='QUALIFIED' and q['ir']==c['ir']
 v=call(base|{'operation':'verify','ir':q['ir']});assert v['status']=='QUALIFIED'
 st=c['sourceReceipt']['stateDomain'][0]['values'];act=c['sourceReceipt']['actions'][0]
 x=call(base|{'operation':'step','ir':q['ir'],'state':st,'action':act});assert x['status']=='QUALIFIED'
 e=c['relation']['rows'][0];assert x['step']=={k:e[k] for k in ['sourceOutcome','outcome','afterPrefix','journal']}
 bad=copy.deepcopy(q['ir']);bad['body'].pop();assert call(base|{'operation':'step','ir':bad,'state':st,'action':act})['status']=='UNKNOWN'
 act=copy.deepcopy(act);act['choices']={};y=call(base|{'operation':'step','ir':q['ir'],'state':st,'action':act});assert y['status']=='UNKNOWN'
 results.append({'entry':c['manifest']['entry'],'qualify':True,'verify':True,'step':True,'forgedIRRejected':True,'missingChoiceUnknown':True})
(D/'cli-result.json').write_text(json.dumps(results,sort_keys=True,separators=(',',':'))+'\n');print(results)
