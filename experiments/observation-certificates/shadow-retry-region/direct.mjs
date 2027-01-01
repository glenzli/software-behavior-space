// Independent equations transcribed from exact original methods and explicit
// controller-probe.cpp stubs; not the AST interpreter nor its fixture helper.
import assert from 'node:assert/strict';
export function direct(state,action){
 const after=structuredClone(state),x=after.context,effects=[];
 const p='this.persistence_state_.';
 function emit(...names){effects.push(...names)}
 const good=x.active&&x.dirty&&x.requested&&!x.running;
 const allowed=good&&!x.reserved&&!(x.paintPresent&&x.strokeActive);
 function stop(){emit(p+'stopAutosaveDebounce');after.debounce=false}
 function schedule(){if(allowed){emit(p+'scheduleAutosave','this.autosavePendingChanged');after.debounce=true}}
 function start(){stop();if(!allowed)return;emit('this.clearAutosaveFailure','this.history_.finishGesture','this.historyChanged',p+'captureAutosaveSnapshot','this.autosavePendingChanged','edit_message','this.setStatusMessage','QtConcurrent.run','this.startStateTask');after.stickyFailure=false;x.snapshotRevision=x.workingRevision;}
 function clearVersions(){emit(p+'clearPendingVersionActions');if(after.pendingVersions)emit('this.stateBusyChanged');after.pendingVersions=false;}
 if(action==='retry'){if(good)start()}else if(action==='start')start();else if(action==='schedule')schedule();else {
  emit('this.completeStateTask');
  if(action==='finish-stale-error'){clearVersions();emit('this.maybeFinishDeferredApplicationClose')}
  else if(action==='finish-current-success')return {tag:'unknown',after,effects,exit:'unknown'};
  else if(action==='finish-current-error'){
   const newer=x.active&&x.dirty&&x.requested&&x.workingRevision!==x.snapshotRevision;
   if(newer){emit('edit_message','this.setStatusMessage');if(x.deferred)start();else schedule()}
   else {
    clearVersions();emit('edit_message','this.setAutosaveFailure','this.setStatusMessage');after.stickyFailure=true;
    if(x.closeAfter){emit(p+'cancelApplicationClose','this.closeSaveFailed');x.closeAfter=false;}
    if(x.pendingPhoto)emit('this.photoSwitchSaveFailed');
    emit(p+'clearPhotoClose');stop();emit('this.autosavePendingChanged');
    if(x.previewQueued)emit('this.preview_debounce_.start');
    emit('this.maybeStartBeforePreview','this.maybeStartDetailRender')
   }
  }else assert.fail('action outside contract');
 }
 return {tag:effects.includes('this.setAutosaveFailure')?'bad':'pass',after,effects,exit:'return'};
}
