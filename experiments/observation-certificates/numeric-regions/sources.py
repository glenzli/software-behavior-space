"""Frozen exact code snippets, no media, app execution or compilation."""
from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab'
PREV='6b85f85b97f5bc17e27a3beb5185ba76b94f77402e71046ca25b42455d51e047'
ARCH=HOME/'code-formalization/experiments/observation-certificates'
def sha(b):return hashlib.sha256(b).hexdigest()
def need(c,s):
    if not c:raise ValueError(s)
def predecessor():
    ms=[p.parent for p in ARCH.glob('*/SHA256SUMS') if sha(p.read_bytes())==PREV]
    B=ms[0] if len(ms)==1 else Path('/tmp/sbs-local-recertification.VhrdOtH0')
    need(sha((B/'SHA256SUMS').read_bytes())==PREV,'predecessor pin')
    for line in (B/'SHA256SUMS').read_text().splitlines():
        h,f=line.split();need(sha((B/f).read_bytes())==h,'prior file '+f)
FILES={
 'storybook':('storybook-co-editor/app/src/components/canvas-tools/compositionGeometry.ts','921f0e9c53c37e2955e625c18ba79f08649f93fef237238f7ee62f492b7340c6',
     [('geometry','const MIN_SIZE = .01;','export function sameRegionRect')]),
 'wave':('wave/crates/echo-domain/src/source_edit.rs','0c806a02e217986849b8de59333b08cb1356cb63cddc824cef7d5ad9ab26ae7d',
     [('caps','pub const MAX_EDIT_SEGMENTS: usize = 128;','/// Maximum number of asset-local effect masks'),('segment','    pub fn new(\n        source_start_millis: u64,','    #[must_use]\n    pub const fn source_start_millis'),('timeline','    pub fn new(\n        trim_start_millis: u64,','    /// Creates the one-segment identity timeline'),('fold','    pub fn output_duration_millis(&self) -> u64 {','/// Stable validation failures')]),
 'wave_gain':('wave/crates/echo-domain/src/adjustment.rs','dff1e23cfd84003daa0311263b3739bba980aca5e6670b54ad7650604f66219f',
     [('gain','pub const MIN_GAIN_CENTIBELS: i16 = -2_400;','/// Lowest supported enabled low-cut')]),
 'paint':('paint/src/editor/layer-transform.ts','b33dfe311b4d0bb5fb4e1f3ad83bfaa41bb4e8ddb72ee851eab2dc67ad272ba1',
     [('scale','  const sx = placementScale(base), sy = placementScaleY(base);','  const affine = ') ]),
 'paint_geom':('paint/src/editor/geometry.ts','52f0cb30a751dcbff05d702f8651060833f93302cd877d83f6c93c8eb43e4769',
     [('scale-caps','export const minLayerScale = 0.05;','export function intersection'),('scale-accessors','export function placementScale(place: Placement)','export function advancedPlacement')])
}
def capture():
    d={}
    for k,(p,h,regions) in FILES.items():
        b=(HOME/p).read_bytes();need(sha(b)==h,'live source changed '+p);s=b.decode();z={}
        for n,l,r in regions:
            i=s.index(l);j=s.index(r,i+len(l));t=s[i:j]
            z[n]={'start_line':s[:i].count('\n')+1,'end_exclusive_line':s[:j].count('\n')+1,'text':t,'sha256':sha(t.encode())}
        d[k]={'path':p,'full_file_sha256':h,'snippets':z}
    return d
def verify(d):
    predecessor()
    for k,(p,h,regions) in FILES.items():
        need(d[k]['path']==p and d[k]['full_file_sha256']==h,'source inventory')
        # If currently same source, verify exact extraction. If not, this
        # remains a historical snippet and cannot qualify new source.
        for n,l,r in regions:
            z=d[k]['snippets'][n];need(z['text'].startswith(l) and sha(z['text'].encode())==z['sha256'],'snippet drift')
        try:b=(HOME/p).read_bytes()
        except OSError:b=b''
        if sha(b)==h:
            s=b.decode()
            for n,l,r in regions:
                i=s.index(l);j=s.index(r,i+len(l));need(s[i:j]==d[k]['snippets'][n]['text'],'live snippet differs')
    return d
def js_geometry(d):
    t=d['storybook']['snippets']['geometry']['text']
    a={
      'const clamp = (value: number, min: number, max: number)':'const clamp = (value, min, max)',
      'const snap = (value: number, enabled: boolean)':'const snap = (value, enabled)',
      'export function dragRegionRect(rect: RegionRect, handle: RegionHandle, dx: number, dy: number, snapping = true): RegionRect':'function dragRegionRect(rect, handle, dx, dy, snapping = true)',
      'export function editRegionRectField(rect: RegionRect, field: keyof RegionRect, value: number): RegionRect':'function editRegionRectField(rect, field, value)'}
    for x,y in a.items():need(t.count(x)==1,'type erasure token');t=t.replace(x,y)
    return t
if __name__=='__main__':
    d=capture();verify(d);Path('sources.json').write_text(json.dumps(d,sort_keys=True,indent=2)+'\n')
