#include "edit_persistence_state.hpp"
#include <QCoreApplication>
#include <iostream>
#include <limits>
#include <string>

static std::string flag(bool x) { return x ? "1" : "0"; }
static std::string act(EditPersistenceState& state, char key) {
    switch(key) {
    case 'R': return flag(state.requestAutosave());
    case 'C': return flag(state.clearAutosaveRequest());
    case 'A': state.requestApplicationClose(); break;
    case 'a': state.cancelApplicationClose(); break;
    case 'P': state.requestPhotoClose(); break;
    case 'p': state.clearPhotoClose(); break;
    case 'X': state.clearPendingPhotoOpen(); break;
    case 'O': case 'o': {
        PendingPhotoOpen x;
        x.photo_id = QChar::fromLatin1(key);
        state.queuePhotoOpen(x);
        break;
    }
    case 'T': {
        auto r = state.takePendingPhotoOpen();
        return r ? r->photo_id.toStdString() : "-";
    }
    case 'S': case 's': state.queueVersionSave(QString(QChar::fromLatin1(key))); break;
    case 'L': case 'l': state.queueVersionLoad(QString(QChar::fromLatin1(key))); break;
    case 'B': return flag(state.clearPendingVersionLoad());
    case 'D': return flag(state.clearPendingVersionActions());
    case 'U': case 'V': {
        auto r = key=='U' ? state.takePendingVersionSave() : state.takePendingVersionLoad();
        return r ? r->toStdString() : "-";
    }
    case 'M': state.captureAutosaveSnapshot(std::numeric_limits<quint64>::max()); break;
    case '0': state.resetAutosaveSnapshot(); break;
    default: std::abort();
    }
    return "-";
}

int main(int argc, char** argv) {
    QCoreApplication app(argc,argv);
    std::string word;
    while (std::cin >> word) {
        int fired = 0;
        EditPersistenceState state(app,[&]{ ++fired; });
        for (const auto key : word) {
            if (key=='+' || key=='-' || key=='!') {
                if (key=='+') state.scheduleAutosave(0);
                if (key=='-') state.stopAutosaveDebounce();
                if (key=='!') app.processEvents();
                std::cout << fired << ':' << state.autosaveDebounceActive() << ';';
                continue;
            }
            std::cout << act(state,key) << ':' << state.autosaveRequested()
                      << state.closeAfterAutosave() << state.closePhotoAfterAutosave()
                      << state.hasPendingPhotoOpen() << state.hasPendingVersionSave()
                      << state.hasPendingVersionLoad() << state.hasDeferredCompletionAction()
                      << ':' << state.autosaveSnapshotRevision() << ';';
        }
        std::cout << '\n';
    }
}
