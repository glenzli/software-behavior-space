#include <QString>
#include <QtGlobal>

#include <array>
#include <iostream>
#include <memory>
#include <stdexcept>

struct BackendGradeStack {};
struct BackendPhotoEditState { unsigned marker = 0; };
enum class EditStateTaskKind { Open, Autosave };
struct EditStateTaskResult {
    BackendPhotoEditState state;
    QString error;
    quint64 photo_generation = 0;
    EditStateTaskKind kind = EditStateTaskKind::Open;
};

enum class Fault { Normal, StdMessage, StdEmpty, Foreign };
struct ForeignException {};

class DesktopBackend {
public:
    explicit DesktopBackend(Fault fault) : fault_(fault) {}

    BackendPhotoEditState autosaveWorkingEdit(const QString&, const QString&, const QString&,
                                             const QString&, const QString&, const BackendGradeStack&) const {
        ++calls;
        if (fault_ == Fault::StdMessage) throw std::runtime_error("fixture failure");
        if (fault_ == Fault::StdEmpty) throw std::runtime_error("");
        if (fault_ == Fault::Foreign) throw ForeignException{};
        return {17};
    }

    mutable unsigned calls = 0;

private:
    Fault fault_;
};

namespace EditTaskRunner {
#include "worker-original.inc"
}

int main() {
    constexpr std::array cases{
        std::pair{"normal", Fault::Normal}, std::pair{"std-message", Fault::StdMessage},
        std::pair{"std-empty", Fault::StdEmpty}, std::pair{"foreign", Fault::Foreign},
    };
    std::cout << std::boolalpha;
    for (const auto& [name, fault] : cases) {
        const auto backend = std::make_shared<DesktopBackend>(fault);
        try {
            const auto result = EditTaskRunner::autosaveState(backend, {}, {}, {}, {}, {}, {}, 51);
            std::cout << "{\"id\":\"" << name << "\",\"exit\":\"return\",\"calls\":" << backend->calls
                      << ",\"errorEmpty\":" << result.error.isEmpty()
                      << ",\"fixtureMessage\":" << (result.error == QStringLiteral("fixture failure"))
                      << ",\"stateMarker\":" << result.state.marker << ",\"generation\":" << result.photo_generation
                      << ",\"autosave\":" << (result.kind == EditStateTaskKind::Autosave) << "}\n";
        } catch (const ForeignException&) {
            std::cout << "{\"id\":\"" << name << "\",\"exit\":\"foreign-exception\",\"calls\":" << backend->calls << "}\n";
        }
    }
}
