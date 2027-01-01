from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab'; ARCH=HOME/'code-formalization/experiments/observation-certificates'
PREV='e0356f202f1d9a3145624dde7dd1273c340e33af4d06b3fc35b59f44f5e0a2f5'
S='paint/src-tauri/src/recovery.rs'
FILES={S:[('slots','#[derive(Default)]\npub(super) struct Sessions','#[derive(serde::Serialize)]'),('allocateReader','pub async fn read_recovery_snapshot','fn with_session'),('borrow','fn with_session','fn take_session'),('take','fn take_session','#[tauri::command]'),('allocateWriter','pub async fn start_recovery_update','#[tauri::command]'),('commit','pub async fn commit_recovery_update','#[tauri::command]'),('cancel','pub async fn cancel_recovery_update','#[tauri::command]')],
 'wave/crates/echo-desktop-bridge/src/session/adjustment_publication.rs':[('transaction','    fn publish_adjustment','#[cfg(test)]')],
 'wave/crates/echo-catalog/src/adjustment_graph.rs':[('record','pub fn record_adjustment_graph','/// Saves an isolated')],
 'storybook-co-editor/app/src/project/nativeSync.ts':[('retry','export async function synchronizeProject',None)],
 'wave/apps/desktop/qml/SoundAdjustmentDraft.qml':[('history','    function resetFromAsset','    function setTrimRange'),('ack','    function acknowledgeSavedRevision','    onAssetChanged: synchronizeAsset()')]}
def sha(b):return hashlib.sha256(b).hexdigest()
def need(c,s):
 if not c:raise ValueError(s)
def extract(t,a,b):
 i=t.index(a);j=len(t) if b is None else t.index(b,i+len(a));return t[i:j],t[:i].count('\n')+1
def capture():
 out={}
 for p,spec in FILES.items():
  b=(HOME/p).read_bytes();t=b.decode();r={}
  for key,a,z in spec:
   q,line=extract(t,a,z);r[key]={'line':line,'sha256':sha(q.encode()),'text':q}
  out[p]={'sha256':sha(b),'snippets':r}
 return out
def verify(data):
 matches=[p.parent for p in ARCH.glob('*/SHA256SUMS') if sha(p.read_bytes())==PREV]
 old=matches[0] if len(matches)==1 else Path('/tmp/sbs-versioned-numeric-recovery.Lfge2EJC')
 need(sha((old/'SHA256SUMS').read_bytes())==PREV,'previous manifest')
 for line in (old/'SHA256SUMS').read_text().splitlines():
  h,f=line.split();need(sha((old/f).read_bytes())==h,'previous file')
 for p,spec in FILES.items():
  b=(HOME/p).read_bytes() if (HOME/p).exists() else b''
  for key,a,z in spec:
   q=data[p]['snippets'][key];need(sha(q['text'].encode())==q['sha256'] and q['text'].startswith(a),'snippet')
   if sha(b)==data[p]['sha256']:need(extract(b.decode(),a,z)==(q['text'],q['line']),'live extract')
 return data
if __name__=='__main__':
 d=verify(capture());Path('sources.json').write_text(json.dumps(d,indent=2,sort_keys=True)+'\n')
