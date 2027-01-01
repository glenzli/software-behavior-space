from pathlib import Path
import sys,json,subprocess,random
from itertools import product
from pins import verify,T,need
from models import *
def dump(x):return json.dumps(x,sort_keys=True,indent=2)+'\n'
def source_js(d):
 s=T(d,'sb_history','equality')+T(d,'sb_merge','merge')+T(d,'sb_merge','revision')
 for a,b in [('value: unknown): value is Record<string, unknown>','value)'),('left: unknown, right: unknown): boolean','left,right)'),('export function ','function '),('prior: unknown, mine: unknown, theirs: unknown, key?: string): unknown','prior,mine,theirs,key)'),('previous: string): string','previous)')]:
  s=s.replace(a,b)
 # Fixed non-script numeric leaves, no structural change / deletion. Source's
 # recursive merge closes over these explicitly fixed qualifications.
 s='let conflict=false,localDeletedPages=false,localStructureChanged=false,tracked=new Set();\n'+s
 s+='\nfunction m(b,l,e){conflict=false;const z=merge({x:b[0],width:b[1]},{x:l[0],width:l[1]},{x:e[0],width:e[1]},"rect");return [[z.x,z.width],conflict]}\n'
 # Source synchronizeProject and reconcileNativeSnapshot. Only the invoke,
 # migration and whole-project merge are stubbed for a fixed two-leaf record.
 sync=T(d,'sb_sync','earlier')+T(d,'sb_sync','reconcile')+T(d,'sb_sync','sync')
 for a,b in [('incoming: string, current: string): boolean','incoming,current)'),('export function reconcileNativeSnapshot(project: ActiveProject, update: ExternalProjectUpdate)','function reconcileNativeSnapshot(project,update)'),('export async function synchronizeProject(','async function synchronizeProject('),('project: ActiveProject, isActive: () => boolean,','project,isActive,'),('receiveNativeUpdate: (update: ExternalProjectUpdate) => void,','receiveNativeUpdate,'),('): Promise<ProjectState> {',') {'),('invoke<ProjectInfo>','invoke')]:
  need(a in sync,'sync erasure '+a);sync=sync.replace(a,b)
 s+='\n'+sync
 s+="""
const migrateProjectState=x=>x,needsNativeMigration=()=>false;
const reconcileExternalProject=(b,l,e)=>{let [rect,conflict]=m(b.rect,l.rect,e.rect);return {state:{...e,rect},conflict}};
let invoke;
async function syncCase(kind){
 let t=Date.parse('2027-01-01T00:00:00.000Z');
 Date.now=()=>t;
 const rec=(offset,rect)=>({last_modified:new Date(t+offset).toISOString(),rect});
 let actual=rec(0,[.25,.25]),calls=[],accepted=[],outcome;
 let p={workspaceId:'fixture',state:rec(1,[.5,.25]),nativeState:actual,needsMigration:false};
 if(kind==='collision'){p.state=p.nativeState;actual=rec(0,[.125,.25]);}
 const receive=u=>{const r=reconcileNativeSnapshot(p,u);if(r)accepted.push({rect:r.state.rect,conflict:r.conflict,revision:r.state.last_modified});};
 let writes=0;
 invoke=async (name,args)=>{
   if(name==='get_active_project_state'){calls.push(['read',actual.last_modified]);return {workspace_id:'fixture',state:actual};}
   writes++;
   if(writes===1 && ['safe-rebase','invalid-hybrid'].includes(kind))
      actual=rec(2,[.25,kind==='safe-rebase'?.375:.625]);
   if(kind==='continual-writer')actual=rec(2*writes,[.25,.25+writes/16]);
   calls.push(['write',args.expectedLastModified,args.state.rect,actual.last_modified]);
   if(args.expectedLastModified!==actual.last_modified)throw 'STALE_PROJECT_STATE';
   // Model source's numeric geometry prerequisite, all other storage conditions fixed.
   if(args.state.rect[0]+args.state.rect[1]>1.000000001)throw 'INVALID_REGION_RECT';
   if(Date.parse(args.state.last_modified)<Date.parse(actual.last_modified))throw 'STALE_PROJECT_STATE';
   actual=args.state;return undefined;
 };
 try{const x=await synchronizeProject(p,()=>true,receive);outcome=['return',x];}catch(e){outcome=['error',e instanceof Error?e.message:String(e)];}
 return {kind,calls,accepted,outcome,actual,frontend:p.state};
}
"""
 # Executed exact QML lifecycle functions under one-dimensional snapshot
 # projection, explicitly qualified other compared / written fields equal.
 w=T(d,'wave_draft','history')+T(d,'wave_draft','gain')+T(d,'wave_draft','save')
 start=w.index('    function save(): void');end=w.index('    function acknowledgeSavedRevision')
 w=w[:start]+w[end:]  # save's huge full-graph signal is abstracted by harness events, not executed.
 import re
 w=re.sub(r'\): (void|bool|real|int) \{',') {',w)
 w=w.replace('revision: real','revision').replace('centibels: int','centibels')
 w+=T(d,'wave_workspace','reload').replace('(): bool','()')
 # replace readonly QML bindings by evaluation of their extracted expression
 for a,b in [('dirty','dirtyNow()'),('revisionConflict','revisionConflictNow()'),('canUndo','canUndoNow()'),('canRedo','canRedoNow()')]:
  w=re.sub(r'\b'+a+r'\b',b,w)
 s+="""
function waveCase(actions,retainHistoryOnSave){
 let asset=null,_loadedAssetKey='',baseAdjustmentRevision=0,publishing=false,saveConflicted=false, gainCentibels=0;
 let _resetting=false,_restoring=false,_savedSnapshot={gainCentibels:0},_history=[],_historyIndex=-1,_gestureStart=null;
 const snapshot=()=>({gainCentibels}),copySnapshot=x=>({...x}),sameSnapshot=(x,y)=>x.gainCentibels===y.gainCentibels;
 const assetSnapshot=()=>({gainCentibels:asset?clamp(Number(asset.gainCentibels),-2400,1200):0});
 const clamp=(x,l,h)=>Math.min(h,Math.max(x,l)),applySnapshot=x=>{gainCentibels=Number(x.gainCentibels)};
 const dirtyNow=()=>!_resetting&&!_restoring&&asset!==null&&!sameSnapshot(snapshot(),_savedSnapshot);
 const revisionConflictNow=()=>asset!==null&&(saveConflicted||Number(asset.adjustmentRevision||0)!==baseAdjustmentRevision);
 const canUndoNow=()=>_historyIndex>0, canRedoNow=()=>_historyIndex>=0&&_historyIndex<_history.length-1;
 """+w+"""
 let listed=null;
 const backend={listAssets:()=>listed?[listed]:[]};
 const player={stop:()=>{}},qsTr=x=>x,processingRecipeNoticePopup={close:()=>{}};
 const adjustmentDraft={resetFromAsset};
 const workspace={get asset(){return asset},sourceRevisionReloaded:v=>{asset=v;synchronizeAsset()},showProcessingRecipeNotice:()=>{}};
 const out=[];
 for(const [op,arg] of actions){
  switch(op){
   case 'asset':asset=arg===null?null:{id:'fixture',path:'synthetic',durationMillis:1000,adjustmentRevision:arg[0],gainCentibels:arg[1]};synchronizeAsset();break;
   case 'gain':setGain(arg);break; case 'undo':undo();break;case 'redo':redo();break;
   case 'reset':resetFromAsset();break;case 'revert':revert();break;
   case 'reload':listed=arg?{id:'fixture',path:'synthetic',durationMillis:1000,adjustmentRevision:arg[0],gainCentibels:arg[1],pathStatus:arg[2]||'ok'}:null;reloadSavedSource();break;
   case 'pub':publishing=arg;break;case 'ack':acknowledgeSavedRevision(arg);break;
   case 'conf':saveConflicted=true;break;case 'mark':markSourceSaved();break;
   case 'begin':beginGesture();break;case 'end':endGesture();break;case 'cancel':cancelGesture();break;
  }
  out.push({asset:asset?[asset.adjustmentRevision,asset.gainCentibels]:null,base:baseAdjustmentRevision,gain:gainCentibels,saved:_savedSnapshot.gainCentibels,hist:_history.map(s=>s.gainCentibels),idx:_historyIndex,pub:publishing,conf:saveConflicted,dirty:dirtyNow(),revisionConflict:revisionConflictNow()});
 }
 return out;
}
"""
 return s+"""
const inp=JSON.parse(require('fs').readFileSync(0,'utf8'));
(async()=>{console.log(JSON.stringify({merge:inp.merge.map(([b,l,e])=>m(b,l,e)),wave:inp.wave.map(([actions,retain])=>waveCase(actions,retain)),sync:await Promise.all([]).then(async()=>{const o=[];for(const kind of inp.sync)o.push(await syncCase(kind));return o;})}));})();
"""
def main(base):
 d=verify(json.loads((base/'sources.json').read_text()))
 # finite exact rational grid, deliberately constrained initial valid tuples.
 R=[(x,w) for x in range(0,9,2) for w in range(2,11,2) if x+w<=10]
 count=invalid=disjoint_bad=0
 cases=[]
 for b,l,e in product(R,repeat=3):
  z,c=merge(b,l,e);count+=1
  invalid+=not safe(z)
  disjoint_bad+=(not safe(z) and not c)
  cases.append((b,l,e))
 # symbolic collapse of repeated rebase: check all short sequences in a smaller domain
 R2=[(0,2),(2,2),(4,2),(0,4),(2,4)]
 rebase=0;shrink=0;max_unknown=0
 for b,l in product(R2,repeat=2):
  for seq in product(R2,repeat=3):
   B,L=b,l;M=support(B,L)
   for k,e in enumerate(seq,1):
    N,c=merge(B,L,e);new=support(e,N)
    assert new<=M
    shrink+=len(M)-len(new);B,L,M=e,N,new
    assert projected(b,l,seq[:k])==(L,M)
    rebase+=1
 # exact historical worst range and earliest violation vs independent explicit BFS.
 Hcount=0
 for n in range(1,5):
  for h in product([-900,-600,-200],repeat=n):
   for i,g,eps,H in product(range(n),[-900,-600,-200],[0,100,400],range(0,n+1)):
    lo,hi,first=bound_history(h,i,g,eps,H)
    assert (lo,hi)==bfs_history(h,i,g,eps,H);Hcount+=1
 # wave control cases (gain-only, all other snapshot data fixed). JS and independent oracle.
 prefix=[('asset',[1,-200]),('gain',-600)]
 own=prefix+[('pub',True),('ack',2),('asset',[2,-600]),('mark',None),('pub',False)]
 scenarios={
 'same_graph_external':prefix+[('asset',[2,-600]),('mark',None)],
 'save_undo_redo':own+[('undo',None),('redo',None)],
 'newer_during_publish':prefix+[('pub',True),('ack',2),('asset',[3,-900]),('mark',None),('pub',False),('undo',None),('redo',None),('reset',None)],
 'conflict_reset':prefix+[('conf',None),('undo',None),('asset',[1,-200]),('redo',None),('reset',None)],
 'unrelated_ack':prefix+[('ack',2),('asset',[2,-600]),('mark',None)],
 'gesture_cancel':own+[('begin',None),('gain',-900),('cancel',None)],
 'undo_save_new_revision':own+[('undo',None),('pub',True),('ack',3),('asset',[3,-200]),('mark',None),('pub',False)],
 'history_reset':own+[('undo',None),('reset',None),('redo',None)],
 'actual_reload_function':prefix+[('conf',None),('reload',None),('reload',[2,-900,'missing']),('reload',[2,-900,'ok']),('undo',None)],
 'revision_collision':prefix+[('pub',True),('ack',2),('asset',[2,-600]),('mark',None),('pub',False),('asset',[2,-900])],
 }
 W=[(a,r) for a in scenarios.values() for r in [True,False]]
 rng=random.Random(222)
 actions=[('gain',-200),('gain',-600),('gain',-900),('undo',None),('redo',None),('reset',None),('revert',None),('begin',None),('end',None),('cancel',None),('conf',None)]
 for _ in range(300):
  seq=prefix+list(rng.choices(actions,k=9));W.append((seq,bool(rng.randrange(2))))
 inp=dict(merge=cases,wave=W,sync=['safe-rebase','invalid-hybrid','continual-writer','collision'])
 raw=subprocess.run(['node','-e',source_js(d)],input=json.dumps(inp),text=True,capture_output=True,check=False,timeout=20)
 need(raw.returncode==0,raw.stderr)
 obs=json.loads(raw.stdout)
 for v,c in zip(obs['merge'],cases):assert v==[list(merge(*c)[0]),merge(*c)[1]]
 for (a,r),got in zip(W,obs['wave']):assert got==wave_model(a,r),(a,r,got,wave_model(a,r))
 assert len(obs['merge'])==len(cases) and len(obs['wave'])==len(W)
 S={x['kind']:x for x in obs['sync']}
 assert S['safe-rebase']['outcome'][0]=='return' and S['safe-rebase']['actual']['rect']==[.5,.375]
 assert len(S['safe-rebase']['calls'])==3
 assert S['invalid-hybrid']['outcome']==['error','INVALID_REGION_RECT'] and S['invalid-hybrid']['actual']['rect']==[.25,.625] and S['invalid-hybrid']['frontend']['rect']==[.5,.625]
 assert S['continual-writer']['outcome']==['error','STALE_PROJECT_STATE'] and sum(c[0]=='write' for c in S['continual-writer']['calls'])==3
 assert S['collision']['outcome'][0]=='return' and S['collision']['outcome'][1]['rect']!=S['collision']['actual']['rect']
 Rw={k:obs['wave'][2*i:2*i+2] for i,k in enumerate(scenarios)}
 assert Rw['save_undo_redo'][0][-2]['gain']==-200 and Rw['save_undo_redo'][0][-2]['base']==2
 assert Rw['save_undo_redo'][1][-2]['gain']==-600
 assert Rw['newer_during_publish'][0][-1]['hist']==[-900]
 assert Rw['undo_save_new_revision'][0][-1]['base']==3 and Rw['undo_save_new_revision'][0][-1]['saved']==-200
 assert Rw['same_graph_external'][0][-1]['dirty']
 Q=Rw['actual_reload_function'][0]
 assert Q[2]==Q[3]==Q[4] and Q[5]['hist']==[-900] and Q[5]==Q[6] and Q[5]['base']==2
 assert Rw['revision_collision'][0][-1]['gain']==-600 and Rw['revision_collision'][0][-1]['asset']==[2,-900]
 return dict(grid={'states':len(R),'one_rebase_checks':count,'invalid_hybrids':invalid,'invalid_no_field_conflict':disjoint_bad,'three_step_checks':rebase,'support_drops':shrink},history_checks=Hcount,wave_cases=len(W),wave_steps=sum(len(a) for a,r in W),wave_control=Rw,sync=S,scope='Fixed numeric leaf projection, controlled invocation/native/asset qualification; no Qt, real DB, app or Rust execution.')
if __name__=='__main__':
 b=Path(sys.argv[-1]).resolve() if len(sys.argv)>1 else Path('.').resolve()
 out=dump(main(b))
 if '--verify' in sys.argv:
  need((b/'results.json').read_text()==out,'replay differs');print('exact replay passed')
 else:(b/'results.json').write_text(out);print(out[:600])
