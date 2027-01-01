from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab'; ARCH=HOME/'code-formalization/experiments/observation-certificates'
PREV='ffe6112f5af6ce2665f8f6a2602a898f9a04cc7b64afbf69895db2bf80a3ebe6'
SH='shadow/';P='paint/'
FILES={
 SH+'crates/shadow-desktop-bridge/src/preview_render_registry.rs':[('types','const ACTIVE: u8','impl fmt::Debug for PreviewRenderEntry'),('begin','    pub(crate) fn begin','    pub(crate) fn admission'),('claim','    pub(crate) fn claim_terminal','    fn state(&self'),('lookup','    fn state(&self','#[cfg(test)]')],
 SH+'crates/shadow-desktop-bridge/src/lib.rs':[('ffi','    struct FfiEditPreviewRequest','        max_edge: u32,'),('begin','        fn begin_basic_edit_preview','        /// Allocates one bounded'),('claim','        fn claim_basic_edit_preview_terminal','        fn begin_basic_edit_detail')],
 SH+'crates/shadow-desktop-bridge/src/edit_preview/service.rs':[('registry','    pub(crate) fn begin_basic_edit_preview','#[cfg(test)]'),('terminal','            // This remains the publication linearization point.','            if admits_recipe_preview_cache'),('err','        match render {','    pub(crate) fn begin_basic_edit_preview')],
 SH+'apps/desktop/src/desktop_backend_edit.cpp':[('wire','BackendEditedPreview DesktopBackend::renderEditPreview','    const bool interactive = edit_preview_uses_live_frame(policy);'),('begin','std::uint64_t DesktopBackend::beginEditPreviewRequest','std::uint64_t DesktopBackend::beginEditDetailRequest')],
 SH+'apps/desktop/src/edit_preview_contract.hpp':[('policies','enum class EditPreviewKind','enum class EditPreviewPresentationApi'),('kind','[[nodiscard]] constexpr EditPreviewKind edit_preview_kind','[[nodiscard]] constexpr bool\nedit_preview_uses_live_frame'),('gen','struct EditPreviewGeneration final','// Full-resolution detail'),('accept','[[nodiscard]] constexpr bool accepts_edit_preview','[[nodiscard]] constexpr bool accepts_edit_detail')],
 SH+'apps/desktop/src/edit_render_coordinator.cpp':[('dispatch','    preview_render_token_ = backend_->beginEditPreviewRequest();','    if (policy == EditPreviewPolicy::Settled) {\n        log_edit_performance_checkpoint(\n            "settled-preview-dispatched"'),('callback','void EditController::finishPreviewTask','            emit previewSourceChanged();')],
 SH+'apps/desktop/src/edit_task_runner.cpp':[('worker','EditPreviewTaskResult renderPreview','EditDetailTaskResult renderDetail')],
 P+'src-tauri/src/recovery.rs':[('slots','#[derive(Default)]\npub(super) struct Sessions','#[derive(serde::Serialize)]'),('reader','pub async fn read_recovery_snapshot','fn with_session'),('take','fn take_session','#[tauri::command]'),('start','pub async fn start_recovery_update','#[tauri::command]'),('commit','pub async fn commit_recovery_update','#[tauri::command]')],
 P+'src/editor/recovery.ts':[('types','interface RecoveryAsset','const recoveryAssets'),('write','async function writeRecovery','function revision')],
 P+'src/editor/file-stream.ts':[('packet','function filePacket','export function stagedFileStream')],
 P+'src-tauri/src/save_stream.rs':[('decode','pub(super) fn file_packet','#[tauri::command]')]
}
def sha(b):return hashlib.sha256(b).hexdigest()
def need(c,m):
 if not c:raise ValueError(m)
def old():
 matches=[p.parent for p in ARCH.glob('*/SHA256SUMS') if sha(p.read_bytes())==PREV]
 p=matches[0] if len(matches)==1 else Path('/tmp/sbs-minimal-causal-refinement.rRMkLAnm')
 need(sha((p/'SHA256SUMS').read_bytes())==PREV,'prior manifest')
 for line in (p/'SHA256SUMS').read_text().splitlines():
  h,f=line.split();need(sha((p/f).read_bytes())==h,'prior file')
 return p
def cut(s,a,b):
 i=s.index(a);j=len(s) if b is None else s.index(b,i+len(a));return s[i:j],s[:i].count('\n')+1
def capture():
 d={}
 for p,spec in FILES.items():
  b=(HOME/p).read_bytes();s=b.decode();D={}
  for key,a,z in spec:
   t,line=cut(s,a,z);D[key]={'text':t,'line':line,'sha256':sha(t.encode())}
  d[p]={'sha256':sha(b),'snippets':D}
 return d
def verify(d):
 old()
 for p,spec in FILES.items():
  b=(HOME/p).read_bytes() if (HOME/p).exists() else b''
  for key,a,z in spec:
   q=d[p]['snippets'][key];need(q['text'].startswith(a) and sha(q['text'].encode())==q['sha256'],'snippet')
   if sha(b)==d[p]['sha256']:need(cut(b.decode(),a,z)==(q['text'],q['line']),'live extraction')
 return d
if __name__=='__main__':
 d=verify(capture());Path('sources.json').write_text(json.dumps(d,sort_keys=True,indent=2)+'\n')
