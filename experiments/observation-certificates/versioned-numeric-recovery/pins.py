from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab'
ARCH=HOME/'code-formalization/experiments/observation-certificates'
PREV='d44e8c53abc7b432815a17a28d45242c08e2f1e52dbed5722b4b07b18db5310b'
S='storybook-co-editor/app/'
W='wave/'
FILES={
 'sb_merge':(S+'src/project/reconcile.ts', [('merge','  const merge = (prior: unknown','\n  const prior = alignProject'),('assemble','  const prior = alignProject','  const pruneOverrides'),('projection','  Object.assign(state, synchronizePageCompositionSources(state));','  return { state, conflict };'),('revision','export function nextProjectRevision',None)]),
 'sb_history':(S+'src/project/history.ts',[('equality','export function isProjectRecord','/** Saving updates'),('history','export class ProjectHistory',None)]),
 'sb_sync':(S+'src/project/nativeSync.ts',[('earlier','function isEarlierRevision','export function needsNativeMigration'),('reconcile','export function reconcileNativeSnapshot','/** Serialize callers'),('sync','export async function synchronizeProject',None)]),
 'sb_context':(S+'src/ProjectContext.tsx',[('update','    const updateProjectState','    const markVersionMetadataDirty'),('history','    const stepHistory','    const undo =')]),
 'sb_page':(S+'src/project/pageComposition.ts',[('project','export function synchronizePageCompositionSources','export function applyPageComposition')]),
 'sb_native':(S+'src-tauri/src/project_operations.rs',[('cas','pub fn save_frontend_state','/// Read a snapshot')]),
 'sb_store':(S+'src-tauri/src/project_storage.rs',[('store','pub(crate) fn save_revision','pub fn load_state'),('load','pub(crate) fn load_required_state','#[cfg(test)]')]),
 'sb_rect':(S+'src-tauri/src/project_composition.rs',[('rect','impl RegionRect {','#[derive(Debug, Clone, Copy, Serialize'),('validate','    pub(crate) fn validate_page_compositions','            for text in &composition.text_regions')]),
 'wave_draft':(W+'apps/desktop/qml/SoundAdjustmentDraft.qml',[('fields','    property string _loadedAssetKey','    property int trimStartMillis'),('dirty','    readonly property bool canUndo','    signal saveRequested'),('same','    function sameSnapshot','    function assetSnapshot'),('applygain','        gainCentibels = Number(value.gainCentibels);','\n'),('assetgain','            gainCentibels: clamp(Number(asset.gainCentibels),','\n'),('history','    function resetFromAsset','    function setTrimRange'),('gain','    function setGain','    function setLowCut'),('save','    function revert(): void','    onAssetChanged: synchronizeAsset()')]),
 'wave_workspace':(W+'apps/desktop/qml/SoundEditingWorkspace.qml',[('reload','    function reloadSavedSource','    function synchronizeSource'),('ack','        function onAssetAdjustmentSaved','        function onAdjustmentSaveFailed'),('save','        onSaveRequested: function (startMillis','    SoundExportDialog')]),
 'wave_cpp':(W+'apps/desktop/src/desktop_backend.cpp',[('cas','        } else if (expectedAdjustmentRevision >= 0) {','        qWarning("cannot update adjustment')]),
 'wave_native':(W+'crates/echo-desktop-bridge/src/session/adjustment_publication.rs',[('cas','    pub(crate) fn set_asset_adjustment_if_current','#[cfg(test)]')]),
 'wave_record':(W+'crates/echo-catalog/src/adjustment_graph.rs',[('record','pub fn record_adjustment_graph','/// Saves an isolated')]),
 'wave_tests':(W+'apps/desktop/tests/qml/tst_DraftLifecycle.qml',[('tests','    function test_external_revision_preserves_unsaved_draft_data',None)])
}
def sha(b):return hashlib.sha256(b).hexdigest()
def need(x,msg):
 if not x:raise ValueError(msg)
def cut(s,a,b):
 i=s.index(a);j=len(s) if b is None else s.index(b,i+len(a));return i,s[i:j]
def capture():
 out={}
 for k,(p,parts) in FILES.items():
  b=(HOME/p).read_bytes();s=b.decode();sn={}
  for n,a,z in parts:
   i,t=cut(s,a,z);sn[n]={'start_line':s[:i].count('\n')+1,'text':t,'sha256':sha(t.encode())}
  out[k]={'path':p,'sha256':sha(b),'snippets':sn}
 return out
def verify(d):
 old=ARCH/'numeric-seams'
 need(sha((old/'SHA256SUMS').read_bytes())==PREV,'prior manifest')
 for line in (old/'SHA256SUMS').read_text().splitlines():
  h,f=line.split();need(sha((old/f).read_bytes())==h,'prior file')
 for k,(p,parts) in FILES.items():
  need(d[k]['path']==p,'path')
  try:b=(HOME/p).read_bytes()
  except OSError:b=b''
  for n,a,z in parts:
   q=d[k]['snippets'][n];t=q['text'];need(sha(t.encode())==q['sha256'] and t.startswith(a),'snippet')
   if sha(b)==d[k]['sha256']:need(cut(b.decode(),a,z)[1]==t,'live extraction')
 return d
def T(d,k,n):return d[k]['snippets'][n]['text']
if __name__=='__main__':
 d=capture();verify(d);Path('sources.json').write_text(json.dumps(d,indent=2,sort_keys=True)+'\n')
