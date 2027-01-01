#include "edit_persistence_task_coordinator.hpp"

#include <QCoreApplication>
#include <QEventLoop>
#include <QException>
#include <QObject>
#include <QPromise>
#include <QTimer>

#include <array>
#include <iostream>
#include <string_view>

namespace {
class InjectedFutureException final : public QException {
public:
    void raise() const override { throw *this; }
    InjectedFutureException* clone() const override { return new InjectedFutureException(*this); }
};

enum class Delivery { Ok, ReturnedError, FutureException, LaterConsumption };

std::string_view kind(EditStateTaskKind value) {
    if (value == EditStateTaskKind::Open) return "Open";
    if (value == EditStateTaskKind::Autosave) return "Autosave";
    return "UnexpectedKind";
}

void observe(std::string_view scenario, std::string_view event, unsigned callback,
             const EditPersistenceTaskCoordinator& slot, const EditStateTaskResult* result = nullptr) {
    std::cout << "{\"scenario\":\"" << scenario << "\",\"event\":\"" << event
              << "\",\"callback\":" << callback << ",\"running\":" << slot.running()
              << ",\"futureRunning\":" << slot.futureRunning() << ",\"kind\":\"" << kind(slot.kind()) << '"';
    if (result) {
        std::cout << ",\"result\":{\"error\":" << !result->error.isEmpty()
                  << ",\"kind\":\"" << kind(result->kind) << "\",\"generation\":" << result->photo_generation << '}';
    }
    std::cout << "}\n";
}

void finish(QPromise<EditStateTaskResult>& promise, Delivery delivery) {
    if (delivery == Delivery::FutureException) {
        promise.setException(InjectedFutureException{});
    } else {
        EditStateTaskResult result;
        result.kind = EditStateTaskKind::Autosave;
        result.photo_generation = 42;
        if (delivery == Delivery::ReturnedError) result.error = QStringLiteral("controlled returned error");
        promise.addResult(std::move(result));
    }
    promise.finish();
}

bool scenario(std::string_view name, Delivery delivery) {
    QObject context;
    QEventLoop loop;
    QTimer watchdog;
    watchdog.setSingleShot(true);
    bool timedOut = false;
    QObject::connect(&watchdog, &QTimer::timeout, &loop, [&] { timedOut = true; loop.quit(); });
    QPromise<EditStateTaskResult> first;
    QPromise<EditStateTaskResult> again;
    unsigned callbackCount = 0;
    bool callbackFailure = false;
    bool done = false;
    EditPersistenceTaskCoordinator* slot = nullptr;
    EditPersistenceTaskCoordinator coordinator(context, [&] {
        ++callbackCount;
        observe(name, "finished", callbackCount, *slot);
        if (delivery == Delivery::LaterConsumption) {
            done = true;
            loop.quit();
            return;
        }
        try {
            const EditStateTaskResult result = slot->complete();
            observe(name, "returned", callbackCount, *slot, &result);
            if (delivery == Delivery::FutureException) callbackFailure = true;
            if (delivery == Delivery::ReturnedError && callbackCount == 1) {
                if (slot->running() || slot->futureRunning()) {
                    callbackFailure = true;
                } else {
                    again.start();
                    slot->start(EditStateTaskKind::Autosave, again.future());
                    observe(name, "started-follow-up", callbackCount, *slot);
                    finish(again, Delivery::Ok);
                    return;
                }
            }
        } catch (const InjectedFutureException&) {
            observe(name, "caught-injected", callbackCount, *slot);
            callbackFailure = delivery != Delivery::FutureException;
        } catch (...) {
            observe(name, "caught-unclassified", callbackCount, *slot);
            callbackFailure = true;
        }
        done = true;
        loop.quit();
    });
    slot = &coordinator;
    observe(name, "idle", 0, coordinator);
    first.start();
    coordinator.start(EditStateTaskKind::Autosave, first.future());
    observe(name, "started", 0, coordinator);
    finish(first, delivery);
    if (!done) {
        watchdog.start(1500);
        loop.exec();
        watchdog.stop();
    }
    if (!timedOut && delivery == Delivery::LaterConsumption) {
        observe(name, "before-late-consume", callbackCount, coordinator);
        const EditStateTaskResult result = coordinator.complete();
        observe(name, "returned-late", callbackCount, coordinator, &result);
    }
    QCoreApplication::processEvents();
    observe(name, "closed-window", callbackCount, coordinator);
    return done && !timedOut && !callbackFailure
        && callbackCount == (delivery == Delivery::ReturnedError ? 2U : 1U);
}
}

int main(int argc, char** argv) {
    QCoreApplication application(argc, argv);
    std::cout << std::boolalpha;
    const std::array cases{
        std::pair{"normal", Delivery::Ok},
        std::pair{"returned-error", Delivery::ReturnedError},
        std::pair{"future-exception", Delivery::FutureException},
        std::pair{"deferred-consumption", Delivery::LaterConsumption},
    };
    for (const auto& [name, delivery] : cases) {
        if (!scenario(name, delivery)) return 1;
    }
}
