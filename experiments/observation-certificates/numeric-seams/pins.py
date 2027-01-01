from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab';ARCH=HOME/'code-formalization/experiments/observation-certificates';PREV='848285850ce9af3bdb68faa1fb622fa52f40cb062d1fb81242a3ca00b5aebb85'
def sha(b):return hashlib.sha256(b).hexdigest()
def need(c,s):
    if not c:raise ValueError(s)
FILES={
 'sb_percent':('storybook-co-editor/app/src/components/canvas-tools/CompositionInspector.tsx','4191cf4346670d6c089188aee9ba13653eea208b85dd263a5f871012ec08a140',[
  ('percent','function PercentField','export function RegionGeometryControls'),('commit','  const commit = (field: keyof RegionRect','  return <div')]),
 'sb_geom':('storybook-co-editor/app/src/components/canvas-tools/compositionGeometry.ts','921f0e9c53c37e2955e625c18ba79f08649f93fef237238f7ee62f492b7340c6',[
  ('clamp','const MIN_SIZE = .01;','const snap'),('field','export function editRegionRectField',None)]),
 'sb_editor':('storybook-co-editor/app/src/EditorScreen.tsx','544a0663a7ea5b8ca482fd0baa55786e96b78279ed4e0255d21ef9923babeff8',[
  ('commit','  const commitRegionRect','  useEffect(() => {'),('patch','  const editRegions =','  const chooseLayout')]),
 'sb_measure':('storybook-co-editor/app/src/components/canvas-tools/storyRegionRects.ts','292e849239c66f0f0b5f9e87d90730c85a441f4701a3ef8721422eebf812e3b4',[
  ('effective','export function automaticTextHeight','/** Fixing an automatic box'),('edit','export function measureEditedRegionRect',None)]),
 'sb_page':('storybook-co-editor/app/src/project/pageComposition.ts','f75be6302c6097ae859cdac34cefcafd646e30ed1319cb5c7c02d2da64e4d3bf',[
  ('normalize','export function getRegionRect','export function regionTextKey'),('apply',"    if (edit.kind === 'image') {\n      if (edit.text", "    } else {\n      if (edit.scene")]),
 'sb_context':('storybook-co-editor/app/src/ProjectContext.tsx','21b6087b348a6eeb569107fad4f0bdaeb4e00599c8bf6c8fd5a3a3a2ad2d656e',[
  ('update','    const updateProjectState','    const markVersionMetadataDirty'),('history','    const stepHistory','            state.trashed_images')]),
 'sb_revision':('storybook-co-editor/app/src/project/reconcile.ts','63a02039b54fe2d33e04943ccbf4b3b3fe008857282d47a26c3b8b8a800d5ea6',[
  ('next','export function nextProjectRevision',None)]),
 'sb_content':('storybook-co-editor/app/src/project/history.ts','aafbf4a53cac688ce641afd496586c083b66680df117d29002250b2bcfcf3e98',[
  ('same','export function isProjectRecord','export class ProjectHistory')]),
 'wave_timeline':('wave/apps/desktop/qml/SoundEditorTimeline.qml','4e920717c212376f25faef830ef8e08c7c9608b08eac74dd92703cea4b296947',[
  ('clamp','    function clamp(value: real','    function formatTime'),('gain','    function gainToY','    function setViewStart'),('gesture','                    const point = mapToItem(trackSurface, mouse.x, mouse.y);\n                    const gain', '                onReleased: timeline.endGesture()')]),
 'wave_draft':('wave/apps/desktop/qml/SoundAdjustmentDraft.qml','50b0b5d2a3f5852881fdf6a81988898dccbe45d1cd235ec77ab838a632e3826b',[
  ('fields','    property double baseAdjustmentRevision','    property bool restorationEnabled'),('gain','    function setGain','    function setLowCut'),('reset','    function resetFromAsset','    function pushCurrent'),('save','    function save(): void','    function markSaved'),('gesture','    function pushCurrent','    function cancelGesture')]),
 'wave_workspace':('wave/apps/desktop/qml/SoundEditingWorkspace.qml','29c2c9f8d73de50d9a1bda55e002e9af6a47773b071c456aeebd343bd4e37a12',[
  ('ack','        function onAssetAdjustmentSaved','        function onAssetAdjustmentSaveConflicted'),('save','        onSaveRequested: function (startMillis','    SoundExportDialog'),('gain','                            onGainRequested: gain => adjustmentDraft.setGain(gain)','\n')]),
 'wave_cpp':('wave/apps/desktop/src/desktop_backend.cpp','66cde16ada8f44550d5ae2dfdeba250fcd4203354df21ecf8a4c77cace6ec860',[
  ('asset','            QStringLiteral("adjustmentRevision"),\n            static_cast<qlonglong>(asset.adjustment_revision)','        entry.insert(\n            QStringLiteral("trimStartMillis")'),
  ('args','    qint64 expectedAdjustmentRevision\n) {','    const int space_mode'),
  ('validate','    if (trimStartMillis < 0 || trimEndMillis < 0 || fadeInMillis < 0 || fadeOutMillis < 0\n        || fadeInCurve','        || (lowCutHertz'),
  ('wire','        echo::desktop::AssetAdjustmentWire adjustment;\n        adjustment.trim_start_millis =','        adjustment.restoration_enabled'),
  ('publish','        } else if (expectedAdjustmentRevision >= 0) {','        emit projectContentChanged();')]),
 'wave_cas':('wave/crates/echo-desktop-bridge/src/session/adjustment_publication.rs','a13f1dbc104146a043cfb3530e7cce95318c272f5aa91fd63fa094b79e294bcb',[('cas','    pub(crate) fn set_asset_adjustment_if_current','#[cfg(test)]')]),
 'wave_domain':('wave/crates/echo-domain/src/adjustment.rs','dff1e23cfd84003daa0311263b3739bba980aca5e6670b54ad7650604f66219f',[
  ('caps','pub const MIN_GAIN_CENTIBELS','/// Lowest supported enabled low-cut'),('guard','    pub fn new(\n        source_duration_millis: u64,','        if effects.low_cut_hertz')]),
 'wave_wire':('wave/crates/echo-desktop-bridge/src/session.rs','ba4ddffbe887f46a6c2e62263bea5b764626a05b99341a6c6cc5105b2d0f4fb3',[('graph','fn adjustment_graph_from_wire','        .with_restoration(')]),
 'wave_catalog':('wave/crates/echo-catalog/src/adjustment_graph.rs','29e318b9fb0c90013c856125584e235b2c101a459c0b43c64c8fdeb164665e50',[
  ('latest','pub fn latest_adjustment_graph','/// Reads one saved adjustment'),('record','pub fn record_adjustment_graph','    transaction.execute('),('id','    Ok(AssetAdjustmentRevision {\n        revision_id: transaction.last_insert_rowid(),','/// Saves an isolated')]),
 'wave_schema':('wave/crates/echo-catalog/src/schema.rs','afa18960ce82970449c47121b63c78fddaed8ec022bab7f7174b48193acc8304',[('id','CREATE TABLE IF NOT EXISTS asset_adjustment_revisions (','    trim_start_millis')]),
 'wave_tx':('wave/crates/echo-catalog/src/catalog.rs','b22fdd4e7de321ce61f7c4bb441712fe412659e1eea8403c3be409b08e91d48d',[('tx','    pub fn with_transaction<T, E>','    /// Reads aggregate catalog status')])
}
def extract(s,l,r):
    i=s.index(l);j=len(s) if r is None else s.index(r,i+len(l));return s[i:j],s[:i].count('\n')+1
def capture():
    out={}
    for k,(p,h,R) in FILES.items():
        b=(HOME/p).read_bytes();need(sha(b)==h,'source drift '+k);s=b.decode();D={}
        for n,l,r in R:
            t,i=extract(s,l,r);D[n]={'text':t,'sha256':sha(t.encode()),'start_line':i}
        out[k]={'path':p,'full_sha256':h,'snippets':D}
    return out
def verify(d):
    ds=[p.parent for p in ARCH.glob('*/SHA256SUMS') if sha(p.read_bytes())==PREV];base=ds[0] if len(ds)==1 else Path('/tmp/sbs-composed-numeric-budget.ge5EP1YC')
    need(sha((base/'SHA256SUMS').read_bytes())==PREV,'prior pin')
    for line in (base/'SHA256SUMS').read_text().splitlines():
        h,f=line.split();need(sha((base/f).read_bytes())==h,'prior file')
    for k,(p,h,R) in FILES.items():
        need(d[k]['path']==p and d[k]['full_sha256']==h,'source identity')
        try:b=(HOME/p).read_bytes()
        except OSError:b=b''
        for n,l,r in R:
            t=d[k]['snippets'][n];need(t['text'].startswith(l) and sha(t['text'].encode())==t['sha256'],'snippet tamper')
            if sha(b)==h:need(extract(b.decode(),l,r)[0]==t['text'],'live snippet mismatch')
    return d
def js(d):
    T=lambda k,n:d[k]['snippets'][n]['text']
    src='\n'.join([T('sb_geom','clamp'),T('sb_geom','field'),T('sb_page','normalize'),T('sb_revision','next'),T('wave_timeline','gain'),T('wave_draft','gain')])
    # Separate Wave clamp name; source differs syntactically but same
    # behavior on ordered finite limits; execute its exact expression.
    src+='\n'+T('wave_timeline','clamp').split('    }')[0]+'    }\n'
    rep={
     'const clamp = (value: number, min: number, max: number)':'const sbClamp = (value, min, max)',
     'export function editRegionRectField(rect: RegionRect, field: keyof RegionRect, value: number): RegionRect':'function editRegionRectField(rect, field, value)',
     '[field]: clamp(value, min, max)':'[field]: sbClamp(value, min, max)',
     'export function sameRegionRect(first: RegionRect, second: RegionRect)':'function sameRegionRect(first, second)',
     "(['x', 'y', 'width', 'height'] as const)":"(['x', 'y', 'width', 'height'])",
     'export function getRegionRect(previous: RegionRect, changes?: Partial<RegionRect>): RegionRect':'function getRegionRect(previous, changes)',
     'export function nextProjectRevision(previous: string): string':'function nextProjectRevision(previous)',
     'function gainToY(centibels: int): real':'function gainToY(centibels)',
     'function yToGain(y: real): int':'function yToGain(y)',
     'function setGain(centibels: int): void':'function setGain(centibels)',
     'function clamp(value: real, minimum: real, maximum: real): real':'function clamp(value, minimum, maximum)'}
    for a,b in rep.items():need(src.count(a)==1,'signature token '+a);src=src.replace(a,b)
    p=T('sb_percent','percent');line='const number = Math.round(value * 1000) / 10;';need(line in p,'display formula')
    l=p.index('if (draft && draft.base === value');r=p.index('          setDraft(null);',l)
    src+='\nfunction percentIntent(value,base,raw){const draft={base,value:raw};let out=null;const onCommit=v=>out=v;'+line+p[l:r]+'return {number,out};}\n'
    return src
if __name__=='__main__':
    d=capture();verify(d);Path('sources.json').write_text(json.dumps(d,sort_keys=True,indent=2)+'\n')
