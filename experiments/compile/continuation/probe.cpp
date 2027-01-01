#include "edit_persistence_state.hpp"

#include <QCoreApplication>
#include <QEventLoop>
#include <QObject>
#include <QTimer>

#include <array>
#include <iostream>

namespace {
using Action = bool (EditPersistenceState::*)() noexcept;

struct Step {
    const char* name;
    Action apply;
};

constexpr Step request{"request", &EditPersistenceState::requestAutosave};
constexpr Step clear{"clear", &EditPersistenceState::clearAutosaveRequest};
constexpr std::array steps{request, request, clear, clear, request};

void printState(const EditPersistenceState& state) {
    std::cout << "{\"autosave_requested_\":" << state.autosaveRequested()
              << ",\"close_after_autosave_\":" << state.closeAfterAutosave()
              << ",\"close_photo_after_autosave_\":" << state.closePhotoAfterAutosave() << '}';
}
}

int main(int argc, char** argv) {
    QCoreApplication application(argc, argv);
    QObject context;
    std::cout << std::boolalpha;
    for (unsigned mask = 0; mask < 8; ++mask) {
        EditPersistenceState state(context, [] {});
        if (mask & 1U) {
            if (!state.requestAutosave()) return 1;
        }
        if (mask & 2U) state.requestApplicationClose();
        if (mask & 4U) state.requestPhotoClose();
        for (unsigned index = 0; index < steps.size(); ++index) {
            const Step step = steps[index];
            std::cout << "{\"mask\":" << mask << ",\"step\":" << index << ",\"action\":\"" << step.name
                      << "\",\"before\":";
            printState(state);
            const bool result = (state.*step.apply)();
            std::cout << ",\"result\":" << result << ",\"after\":";
            printState(state);
            std::cout << "}\n";
        }
    }

    QEventLoop loop;
    QTimer watchdog;
    watchdog.setSingleShot(true);
    QObject::connect(&watchdog, &QTimer::timeout, &loop, &QEventLoop::quit);
    unsigned callbacks = 0;
    EditPersistenceState timer(context, [&] {
        ++callbacks;
        loop.quit();
    });
    timer.scheduleAutosave(0);
    const bool immediateActive = timer.autosaveDebounceActive();
    watchdog.start(1000);
    loop.exec();
    watchdog.stop();
    QCoreApplication::processEvents();
    std::cout << "{\"kind\":\"timer\",\"delayMs\":0,\"watchdogMs\":1000,\"callbacks\":" << callbacks
              << ",\"immediateActive\":" << immediateActive
              << ",\"laterActive\":" << timer.autosaveDebounceActive() << "}\n";
}
