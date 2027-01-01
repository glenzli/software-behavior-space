from pathlib import Path
import hashlib,json
HOME=Path.home()/'lab';ARCH=HOME/'code-formalization/experiments/observation-certificates'
PREV='58f30be3946fe60dba588f4220539904f3cadf6766336e5fb62c1bf4ef8012b4'
def sha(b):return hashlib.sha256(b).hexdigest()
def need(c,s):
    if not c:raise ValueError(s)
FILES={
 'canvas':('paint/src/ui/CanvasStage.tsx','3081ff9ba5e77d64aa7529fcee9d02c5e4891cda814a870e7b8ca8df6b7f9631',[
   ('drag','function selectionDrag(active: SelectionDrag','function fillPoint'),
   ('viewport','function viewport(camera: Camera','export interface ZoomRequest'),
   ('world','  function screenPoint(event:','  function previewFill'),
   ('down','    const point = worldPoint(event);','    } else if (liquify) {'),
   ('cursor','  function pointerMove(event:','    const active = gesture.current;'),
   ('preview',"    } else if (active.kind === 'selection-transform') {\n      const { view: area, scale }", "    } else if (active.kind === 'layout') {"),
   ('commit',"    } else if (active.kind === 'selection-transform') {\n      if (!cancel", "    } else if (active.kind === 'pan') {")]),
 'selection':('paint/src/editor/selection-transform.ts','dba09bdfbdaf2e4d2863261e3a902da2c8f918a596e4e73076c2890555acc87f',[
   ('move','export function moveSelection','export function resizeSelection'),
   ('transform','export function transformSelection',None)]),
 'mask':('paint/src/editor/mask.ts','51f77b0fb6d139e832fe63ec8a7440a939a727750e1169adbfa801ad8cbaedb5',[
   ('transform','export function clipMask','function sameQuad')]),
 'geometry':('paint/src/editor/geometry.ts','52f0cb30a751dcbff05d702f8651060833f93302cd877d83f6c93c8eb43e4769',[
   ('clamp-intersection','export const clamp =','export function union'),
   ('bounds-corners','export function bounds','export function clipPolygon')]),
 'store':('paint/src/editor/store.ts','00e96c599dcd84ba3ba0f34f85a516306db498e28513557b60ba09aaa1581622',[
   ('set','  setSelection(mask: Mask | null','  reselect()'),
   ('preview','  commitPreview() {','  cancelPreview()')]),
 'app':('paint/src/ui/App.tsx','8b506e16c3db4835f26712f61ecd8b0ceb8e4f808f2189eb5b1500e55ce42a1d',[
   ('set-forward','  const setSelection = useCallback','\n'),
   ('arrow',"      } else if (transformingSelection && selection && ['arrowleft'", "      } else if (key === 'escape') {")]),
 'validation':('paint/src/editor/validation.ts','602e506cde83970c5f8bb2f70285c516a37f688478edebe8ceabc533ded03ccb',[('numeric','export function numberIn',None)]),
 'project':('paint/src/editor/project.ts','ad2f8807032b68d849cf7591ce0ce3686409b5891d3073da69fedc04778b62c3',[
   ('frame','function rectFrom(value: unknown)','function parsePlacement'),
   ('mask','function maskRectFrom(value: unknown)','async function projectIdentity')])
}
def extract(s,l,r):
    i=s.index(l);j=len(s) if r is None else s.index(r,i+len(l));return i,j,s[i:j]
def capture():
    R={}
    for k,(p,h,rs) in FILES.items():
        b=(HOME/p).read_bytes();need(sha(b)==h,'source changed '+k);s=b.decode();T={}
        for n,l,r in rs:
            i,j,t=extract(s,l,r);T[n]={'text':t,'sha256':sha(t.encode()),'start_line':s[:i].count('\n')+1,'end_exclusive_line':s[:j].count('\n')+1}
        R[k]={'path':p,'full_sha256':h,'snippets':T}
    return R
def verify(R):
    ds=[p.parent for p in ARCH.glob('*/SHA256SUMS') if sha(p.read_bytes())==PREV];base=ds[0] if len(ds)==1 else Path('/tmp/sbs-numeric-regions.EtPGlHxv')
    need(sha((base/'SHA256SUMS').read_bytes())==PREV,'predecessor pin')
    for line in (base/'SHA256SUMS').read_text().splitlines():
        h,f=line.split();need(sha((base/f).read_bytes())==h,'prior pin '+f)
    for k,(p,h,rs) in FILES.items():
        need(R[k]['path']==p and R[k]['full_sha256']==h,'source identity')
        try:b=(HOME/p).read_bytes()
        except OSError:b=b''
        for n,l,r in rs:
            z=R[k]['snippets'][n];need(z['text'].startswith(l) and sha(z['text'].encode())==z['sha256'],'snippet drift')
            if sha(b)==h:need(extract(b.decode(),l,r)[2]==z['text'],'live snippet mismatch')
    return R
def js(R):
    T=lambda k,n:R[k]['snippets'][n]['text']
    src='\n'.join([T('geometry','clamp-intersection'),T('geometry','bounds-corners'),T('mask','transform'),T('selection','move'),T('selection','transform'),T('canvas','viewport'),T('canvas','world'),T('canvas','drag')])
    repl={
      'export const clamp = (value: number, min: number, max: number)':'const clamp = (value, min, max)',
      'export function intersection(a: Rect, b: Rect): Rect | null':'function intersection(a, b)',
      'export function bounds(points: readonly Point[]): Rect':'function bounds(points)',
      'export function corners(rect: Rect): Quad':'function corners(rect)',
      'export function outline(quad: Quad): Point[]':'function outline(quad)',
      'export function clipMask(mask: Mask, clip: Rect): Mask | null':'function clipMask(mask, clip)',
      'const perimeter = (rect: Rect)':'const perimeter = (rect)',
      'function boxShape(points: Point[]): MaskShape':'function boxShape(points)',
      'export function transformMask(mask: Mask, point: (value: Point) => Point, scale = 1): Mask':'function transformMask(mask, point, scale = 1)',
      '({ mode, shape }): MaskEdit =>':'({ mode, shape }) =>',
      'shape.to.map(point) as Quad':'shape.to.map(point)',
      'shape.to.quad.map(point) as Quad':'shape.to.quad.map(point)',
      'export function moveSelection(selection: Rect, frame: Rect, delta: Point): SelectionTransform':'function moveSelection(selection, frame, delta)',
      'export function transformSelection(mask: Mask, { x, y, scale }: SelectionTransform): Mask':'function transformSelection(mask, { x, y, scale })',
      'function viewport(camera: Camera, size: { width: number; height: number }, frame: Rect)':'function viewport(camera, size, frame)',
      'function screenPoint(event: { clientX: number; clientY: number })':'function screenPoint(event)',
      'stage.current!.getBoundingClientRect()':'stage.current.getBoundingClientRect()',
      'function worldPoint(event: { clientX: number; clientY: number })':'function worldPoint(event)',
      'function selectionDrag(active: SelectionDrag, frame: Rect, point: Point)':'function selectionDrag(active, frame, point)'}
    for a,b in repl.items():need(src.count(a)==1,'signature erasure '+a);src=src.replace(a,b)
    return src
if __name__=='__main__':
    a=capture();verify(a);Path('sources.json').write_text(json.dumps(a,sort_keys=True,indent=2)+'\n')
