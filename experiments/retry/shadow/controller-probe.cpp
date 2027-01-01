#include "edit_persistence_task_coordinator.hpp"
#include "localized_ui_message.hpp"

#include <QCoreApplication>
#include <QPromise>

#include <cstdlib>
#include <fstream>
#include <iostream>
#include <memory>
#include <string>
#include <string_view>
#include <vector>

// Boundary actors for the original controller source slices. The live watcher
// slot and event loop are exercised separately in qt-probe.cpp.
namespace {
using Effects = std::vector<std::string_view>;
Effects* currentEffects = nullptr;
#include "controller-constant.inc"

LocalizedUiMessage edit_message(const char* source,
                               std::initializer_list<LocalizedUiArgument> args = {}) {
    currentEffects->push_back("edit_message");
    return {"EditController", source, args};
}
bool incompatible_development_recipe(const QString&) { return false; }
void log_edit_performance_checkpoint(const char*, quint64, quint64) {
    currentEffects->push_back("log_edit_performance_checkpoint");
}

struct Persistence {
    Effects& effects;
    bool requested = true;
    bool deferred = false;
    bool close = false;
    bool pendingPhoto = false;
    bool pendingVersions = false;
    bool debounce = true;
    quint64 snapshot = 0;

    bool autosaveRequested() const { return requested; }
    bool hasDeferredCompletionAction() const { return deferred; }
    bool closeAfterAutosave() const { return close; }
    bool hasPendingPhotoOpen() const { return pendingPhoto; }
    quint64 autosaveSnapshotRevision() const { return snapshot; }
    bool clearPendingVersionActions() {
        effects.push_back("this.persistence_state_.clearPendingVersionActions");
        const bool old = pendingVersions;
        pendingVersions = false;
        return old;
    }
    void cancelApplicationClose() {
        effects.push_back("this.persistence_state_.cancelApplicationClose");
        close = false;
    }
    void clearPhotoClose() { effects.push_back("this.persistence_state_.clearPhotoClose"); }
    void stopAutosaveDebounce() {
        effects.push_back("this.persistence_state_.stopAutosaveDebounce");
        debounce = false;
    }
    void scheduleAutosave(int delay) {
        if (delay != EDIT_AUTOSAVE_DEBOUNCE_MS) std::abort();
        effects.push_back("this.persistence_state_.scheduleAutosave");
        debounce = true;
    }
    void captureAutosaveSnapshot(quint64 revision) {
        effects.push_back("this.persistence_state_.captureAutosaveSnapshot");
        snapshot = revision;
    }
};
struct Paint {
    bool stroke;
    bool strokeActive() const { return stroke; }
};
struct History {
    struct Snapshot { BackendGradeStack stack; QString base; };
    Effects& effects;
    void finishGesture(Snapshot) { effects.push_back("this.history_.finishGesture"); }
};
struct PreviewTimer {
    Effects& effects;
    void start(int) { effects.push_back("this.preview_debounce_.start"); }
};
}

namespace QtConcurrent {
template <typename Function, typename... Args>
QFuture<EditStateTaskResult> run(Function, Args&&...) {
    currentEffects->push_back("QtConcurrent.run");
    QPromise<EditStateTaskResult> result;
    result.start();
    result.finish();
    return result.future();
}
}

// Running the worker would cross the isolated effect boundary.
EditStateTaskResult EditTaskRunner::autosaveState(const std::shared_ptr<DesktopBackend>&, const QString&,
    const QString&, const QString&, const QString&, const QString&, BackendGradeStack, quint64) {
    std::abort();
}

class EditController {
public:
    Effects effects;
    Persistence persistence_state_{effects};
    History history_{effects};
    PreviewTimer preview_debounce_{effects};
    std::unique_ptr<Paint> paint_controller_;
    std::shared_ptr<DesktopBackend> backend_;
    BackendGradeStack grade_stack_;
    QString photo_id_, source_path_, base_commit_id_, durable_working_commit_id_, active_variant_id_;
    LocalizedUiMessage recipe_recovery_message_;
    bool active_ = true;
    bool dirty_ = true;
    bool adjustment_transfer_reserved_ = false;
    bool preview_queued_ = false;
    quint64 working_revision_ = 0;
    quint64 photo_generation_ = 0;
    quint64 render_revision_ = 0;
    quint64 resultGeneration = 0;
    bool running = false;
    bool sticky = false;

    bool stateTaskRunning() const { return running; }
    EditStateTaskResult completeStateTask() {
        effects.push_back("this.completeStateTask");
        EditStateTaskResult result;
        result.kind = EditStateTaskKind::Autosave;
        result.photo_generation = resultGeneration;
        result.error = QStringLiteral("returned fixture error");
        return result;
    }
    void startStateTask(EditStateTaskKind kind, QFuture<EditStateTaskResult>) {
        if (kind != EditStateTaskKind::Autosave) std::abort();
        effects.push_back("this.startStateTask");
    }
    void setAutosaveFailure(const LocalizedUiMessage&) {
        effects.push_back("this.setAutosaveFailure");
        sticky = true;
    }
    void clearAutosaveFailure() {
        effects.push_back("this.clearAutosaveFailure");
        sticky = false;
    }
    void setStatusMessage(const LocalizedUiMessage&) { effects.push_back("this.setStatusMessage"); }
    void maybeFinishDeferredApplicationClose() { effects.push_back("this.maybeFinishDeferredApplicationClose"); }
    void maybeStartBeforePreview() { effects.push_back("this.maybeStartBeforePreview"); }
    void maybeStartDetailRender() { effects.push_back("this.maybeStartDetailRender"); }
    bool openPendingPhoto() { effects.push_back("this.openPendingPhoto"); return false; }
    void stateBusyChanged() { effects.push_back("this.stateBusyChanged"); }
    void activeChanged() { effects.push_back("this.activeChanged"); }
    void gradeNodeActionsChanged() { effects.push_back("this.gradeNodeActionsChanged"); }
    void recipeRecoveryChanged() { effects.push_back("this.recipeRecoveryChanged"); }
    void closeSaveFailed() { effects.push_back("this.closeSaveFailed"); }
    void photoSwitchSaveFailed() { effects.push_back("this.photoSwitchSaveFailed"); }
    void autosavePendingChanged() { effects.push_back("this.autosavePendingChanged"); }
    void historyChanged() { effects.push_back("this.historyChanged"); }

    void finishStateTask();
    void retryAutosave();
    void startAutosave();
    void scheduleAutosave();
};

#include "controller-methods.inc"

int main(int argc, char** argv) {
    if (argc != 2) return 3;
    std::ifstream input(argv[1]);
    if (!input) return 4;
    QCoreApplication application(argc, argv);
    std::cout << std::boolalpha;
    std::string id, action;
    while (input >> id >> action) {
        EditController control;
        currentEffects = &control.effects;
        auto& p = control.persistence_state_;
        bool paintPresent, stroke;
        if (!(input >> control.active_ >> control.dirty_ >> control.running >> control.adjustment_transfer_reserved_
              >> p.requested >> paintPresent >> stroke >> p.deferred >> p.close >> p.pendingPhoto
              >> control.preview_queued_ >> p.pendingVersions >> control.photo_generation_ >> control.resultGeneration
              >> control.working_revision_ >> p.snapshot)) return 1;
        if (paintPresent) control.paint_controller_ = std::make_unique<Paint>(Paint{stroke});
        if (action == "finishAutosaveError") control.finishStateTask();
        else if (action == "retryAutosave") control.retryAutosave();
        else if (action == "startAutosave") control.startAutosave();
        else if (action == "scheduleAutosave") control.scheduleAutosave();
        else return 2;
        std::cout << "{\"id\":\"" << id << "\",\"action\":\"" << action << "\",\"effects\":[";
        for (unsigned i = 0; i < control.effects.size(); ++i) {
            if (i) std::cout << ',';
            std::cout << '"' << control.effects[i] << '"';
        }
        std::cout << "],\"observed\":{\"requested\":" << p.requested << ",\"dirty\":" << control.dirty_
                  << ",\"pendingVersions\":" << p.pendingVersions << ",\"closeAfter\":" << p.close
                  << ",\"debounce\":" << p.debounce << ",\"snapshotRevision\":" << p.snapshot
                  << ",\"stickyFailure\":" << control.sticky << "}}\n";
    }
}
