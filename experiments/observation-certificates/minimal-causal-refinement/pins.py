from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab'; ARCH=HOME/'code-formalization/experiments/observation-certificates'
PREV='1e875c7d0f515c15cc54ae5b805f1d794e6037336dc4965161ed7cc247763e4a'
FILES={
 'shadow/crates/shadow-desktop-bridge/src/preview_render_registry.rs':[
 ('types','const ACTIVE: u8','impl fmt::Debug for PreviewRenderEntry'),('begin','    pub(crate) fn begin','    pub(crate) fn admission'),('cancel','    pub(crate) fn cancel(&self','    /// Returns the native stop'),('claim','    pub(crate) fn claim_terminal','    fn state(&self'),('handles','    fn state(&self','#[cfg(test)]')],
 'paint/src-tauri/src/recovery.rs':[('slots','#[derive(Default)]\npub(super) struct Sessions','#[derive(serde::Serialize)]'),('take','fn take_session','#[tauri::command]'),('commit','pub async fn commit_recovery_update','#[tauri::command]')],
 'wave/crates/echo-catalog/src/adjustment_graph.rs':[('record','pub fn record_adjustment_graph','    transaction.execute(')],
 'storybook-co-editor/app/src/project/nativeSync.ts':[('sync','export async function synchronizeProject',None)]
}
def sha(b):return hashlib.sha256(b).hexdigest()
def need(x,m):
 if not x:raise ValueError(m)
def old():
 matches=[p.parent for p in ARCH.glob('*/SHA256SUMS') if sha(p.read_bytes())==PREV]
 p=matches[0] if len(matches)==1 else Path('/tmp/sbs-typed-causal-anchors.EXkB0VWR')
 need(sha((p/'SHA256SUMS').read_bytes())==PREV,'prior pin')
 for line in (p/'SHA256SUMS').read_text().splitlines():
  h,f=line.split();need(sha((p/f).read_bytes())==h,'prior files')
 return p
def extract(s,a,z):
 i=s.index(a);j=len(s) if z is None else s.index(z,i+len(a));return s[i:j],s[:i].count('\n')+1
def capture():
 d={}
 for p,parts in FILES.items():
  b=(HOME/p).read_bytes();s=b.decode();d[p]={'sha256':sha(b),'snippets':{}}
  for k,a,z in parts:
   t,line=extract(s,a,z);d[p]['snippets'][k]={'text':t,'line':line,'sha256':sha(t.encode())}
 return d
def verify(d):
 old()
 for p,parts in FILES.items():
  b=(HOME/p).read_bytes() if (HOME/p).exists() else b''
  for k,a,z in parts:
   q=d[p]['snippets'][k];need(q['text'].startswith(a) and sha(q['text'].encode())==q['sha256'],'snippet')
   if sha(b)==d[p]['sha256']:need(extract(b.decode(),a,z)==(q['text'],q['line']),'live extract')
 return d
if __name__=='__main__':
 d=verify(capture());Path('sources.json').write_text(json.dumps(d,sort_keys=True,indent=2)+'\n')
