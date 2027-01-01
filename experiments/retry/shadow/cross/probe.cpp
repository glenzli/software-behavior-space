#include <QString>
#include <QtGlobal>

#include <array>
#include <cstdlib>
#include <iostream>
#include <memory>
#include <optional>
#include <stdexcept>
#include <string_view>
#include <vector>

struct GradeNode {
    bool shared_locally_modified = false;
    bool operator==(const GradeNode&) const = default;
};
struct BackendGradeStack {
    std::vector<GradeNode> grade_nodes;
    bool operator==(const BackendGradeStack&) const = default;
};
struct BackendPhotoEditState {
    QString photo_id, source_path, base_commit_id, active_variant_id;
    BackendGradeStack grade_stack;
    std::vector<int> variants, versions;
};
enum class EditStateTaskKind { Open, ResetIncompatibleRecipe, Save, Autosave, LoadDraft };
struct EditStateTaskResult {
    BackendPhotoEditState state;
    QString error;
    quint64 photo_generation = 0;
    EditStateTaskKind kind = EditStateTaskKind::Open;
};
struct EditHistorySnapshot { BackendGradeStack stack; QString base; };

using LocalizedUiMessage = QString;
LocalizedUiMessage edit_message(const char* source, std::initializer_list<QString> = {}) {
    return QString::fromUtf8(source);
}
bool incompatible_development_recipe(const QString&) { return false; }
void log_edit_performance_checkpoint(const char*, quint64, quint64) { std::abort(); }

const QString photo = QStringLiteral("fixture-photo");
const QString path = QStringLiteral("fixture-source");
enum class Fault { MissingMessage, StdMessage, WrongPhoto, WrongPath, Exact };

// Only the synthetic backend's target effect is counted here.
class DesktopBackend {
public:
    explicit DesktopBackend(Fault fault) : fault_(fault) {}

    BackendPhotoEditState autosaveWorkingEdit(const QString& expectedPhoto, const QString& expectedPath,
        const QString&, const QString&, const QString&, const BackendGradeStack&) const {
        ++calls;
        if (fault_ == Fault::MissingMessage) throw std::runtime_error("");
        if (fault_ == Fault::StdMessage) throw std::runtime_error("fixture nonempty failure");
        BackendPhotoEditState state;
        state.photo_id = fault_ == Fault::WrongPhoto ? QStringLiteral("different-photo") : expectedPhoto;
        state.source_path = fault_ == Fault::WrongPath ? QStringLiteral("different-source") : expectedPath;
        state.base_commit_id = QStringLiteral("fixture-commit");
        if (fault_ == Fault::Exact) ++targetWrites;
        return state;
    }

    mutable unsigned calls = 0;
    mutable unsigned targetWrites = 0;

private:
    Fault fault_;
};

namespace EditTaskRunner {
#include "worker-original.inc"
}

struct Persistence {
    bool requested = true;
    bool autosaveRequested() const { return requested; }
    bool clearPendingVersionActions() { return false; }
    bool hasDeferredCompletionAction() const { return false; }
    bool closeAfterAutosave() const { return false; }
    bool closePhotoAfterAutosave() const { return false; }
    bool hasPendingPhotoOpen() const { return false; }
    void cancelApplicationClose() { std::abort(); }
    void clearPhotoClose() {}
    void stopAutosaveDebounce() {}
    quint64 autosaveSnapshotRevision() const { return 1; }
    std::optional<QString> takePendingVersionSave() { return std::nullopt; }
    std::optional<QString> takePendingVersionLoad() { return std::nullopt; }
    void requestAutosave() { requested = true; }
    bool clearAutosaveRequest() { const bool old = requested; requested = false; return old; }
};
struct Versions { void replace(std::vector<int>) {} };
struct PreviewTimer { void start(int) { std::abort(); } };

class EditController {
public:
    EditStateTaskResult receipt;
    Persistence persistence_state_;
    Versions versions_;
    PreviewTimer preview_debounce_;
    BackendGradeStack grade_stack_, committed_grade_stack_;
    QString base_commit_id_, durable_working_commit_id_, recipe_recovery_message_;
    QString photo_id_ = photo, source_path_ = path;
    quint64 photo_generation_ = 55, render_revision_ = 1, working_revision_ = 1;
    bool active_ = true, dirty_ = true, preview_queued_ = false;
    bool accepted = false, followUp = false;
    std::vector<std::string_view> statuses;

    EditStateTaskResult completeStateTask() { return std::move(receipt); }
    void setStatusMessage(const LocalizedUiMessage& message) {
        if (message == QStringLiteral("Catalog returned autosave state for a different photo")) statuses.push_back("mismatch");
        else if (message == QStringLiteral("Current adjustments saved locally")) statuses.push_back("saved");
        else if (message.startsWith(QStringLiteral("Autosave failed"))) statuses.push_back("returned-error");
        else std::abort();
    }
    void applyState(BackendPhotoEditState) { std::abort(); }
    void saveVersion(const QString&) { std::abort(); }
    void loadVersionDraft(const QString&) { std::abort(); }
    bool openPendingPhoto() { return false; }
    void startAutosave() { followUp = true; }
    void scheduleAutosave() { followUp = true; }
    void maybeFinishDeferredApplicationClose() {}
    void maybeStartBeforePreview() {}
    void maybeStartDetailRender() {}
    void stateBusyChanged() { std::abort(); }
    void historyChanged() { std::abort(); }
    void activeChanged() { std::abort(); }
    void gradeNodeActionsChanged() { std::abort(); }
    void recipeRecoveryChanged() { std::abort(); }
    void closeSaveFailed() { std::abort(); }
    void photoSwitchSaveFailed() { std::abort(); }
    void autosavePendingChanged() {}
    void gradeNodesChanged() {}
    void setAutosaveFailure(const LocalizedUiMessage&) {}
    void clearAutosaveFailure() {}
    void setVersionDraft(bool) {}
    void setEditBaseCommitId(const QString& id) { base_commit_id_ = id; }
    void setGradeStack(const BackendGradeStack& stack) { grade_stack_ = stack; }
    void setPhotoVariants(QString, std::vector<int>) { accepted = true; }
    void setDirty(bool dirty) { dirty_ = dirty; }
    bool applyAutosavedState(BackendPhotoEditState);
    void finishStateTask();
};

#include "apply-original.inc"
#include "finish-slice.inc"

int main() {
    constexpr std::array cases{
        std::pair{"std-empty", Fault::MissingMessage}, std::pair{"std-message", Fault::StdMessage},
        std::pair{"wrong-photo", Fault::WrongPhoto}, std::pair{"wrong-path", Fault::WrongPath},
        std::pair{"exact", Fault::Exact},
    };
    std::cout << std::boolalpha;
    for (const auto& [id, fault] : cases) {
        auto backend = std::make_shared<DesktopBackend>(fault);
        EditController control;
        control.receipt = EditTaskRunner::autosaveState(backend, control.photo_id_, control.source_path_, {}, {}, {}, {}, 55);
        const bool errorEmpty = control.receipt.error.isEmpty();
        const bool photoMatches = control.receipt.state.photo_id == control.photo_id_;
        const bool pathMatches = control.receipt.state.source_path == control.source_path_;
        control.finishStateTask();
        std::cout << "{\"id\":\"" << id << "\",\"errorEmpty\":" << errorEmpty
                  << ",\"photoMatches\":" << photoMatches << ",\"pathMatches\":" << pathMatches
                  << ",\"accepted\":" << control.accepted << ",\"needsFollowUp\":" << control.followUp
                  << ",\"dirty\":" << control.dirty_ << ",\"requested\":" << control.persistence_state_.requested
                  << ",\"backendCalls\":" << backend->calls << ",\"targetWrites\":" << backend->targetWrites
                  << ",\"statuses\":[";
        for (unsigned i = 0; i < control.statuses.size(); ++i) {
            if (i) std::cout << ',';
            std::cout << '"' << control.statuses[i] << '"';
        }
        std::cout << "]}\n";
    }
}
