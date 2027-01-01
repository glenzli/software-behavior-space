#include "semantic_search_controller.hpp"
#include "semantic_search_controller.cpp"
#include "meta.cpp"

#include <QCoreApplication>
#include <QEvent>
#include <QJsonDocument>
#include <QJsonObject>
#include <QJsonArray>
#include <QSemaphore>
#include <QThreadPool>
#include <iostream>
#include <condition_variable>
#include <mutex>
#include <memory>
#include <thread>

using Controller = SemanticSearchController;
using Report = BackendSemanticSearchReport;

static void check(bool ok, const char *message) {
    if (!ok)
        qFatal("%s", message);
}

#ifdef INSPECT
static QJsonObject pack(const Report &r) {
    QJsonArray rows;
    for (const auto &m : r.matches)
        rows.append(QJsonArray{m.photo_id, m.representation_id, m.cosine_similarity});
    return {{"items", rows},
            {"considered", int(r.considered_photos)},
            {"embedded", int(r.embedded_photos)},
            {"skipped", int(r.skipped_items)},
            {"truncated", r.truncated}};
}
static Report unpack(QJsonObject o) {
    Report r;
    r.considered_photos = o["considered"].toInt();
    r.embedded_photos = o["embedded"].toInt();
    r.skipped_items = o["skipped"].toInt();
    r.truncated = o["truncated"].toBool();
    for (auto row : o["items"].toArray()) {
        auto a = row.toArray();
        r.matches.push_back({a[0].toString(), a[1].toString(), float(a[2].toDouble())});
    }
    return r;
}
#include "fields.inc"
#endif

// The production controller submits the task and consumes its future.
// Only the ranking service is a fixture. Hold a worker until F, then let
// the application thread pump real Qt FutureCallOut events on P.
struct Lab {
    QThreadPool *pool = QThreadPool::globalInstance();
    const std::thread::id main = std::this_thread::get_id();
    std::mutex mutex;
    std::condition_variable arrived;
    QSemaphore release;
    int marker = 0, passed = 0;
    bool working = false, mail = false;
    QString input, events;
    std::uint64_t serial = 0;
    std::unique_ptr<Controller> ctl;
    QJsonObject defaults;

    Report rank(const QString &q) {
        check(std::this_thread::get_id() != main, "ranking ran on the UI thread");
        {
            std::lock_guard lock(mutex);
            check(!working, "unexpected concurrent request");
            working = true;
            mail = false;
            input = q;
        }
        arrived.notify_one();
        check(release.tryAcquire(1, 10000), "worker gate timed out");
        Report report;
        report.considered_photos = 9;
        report.embedded_photos = 8;
        report.skipped_items = 1;
        if (q != "D") {
            for (int i = 0; i < 8; i++) {
                report.matches.push_back({q + QString::number(i), QString::number(i), 0.93f - i * 0.018f});
            }
        }
        return report;
    }
    explicit Lab(const QJsonObject &base) {
#ifdef TOKENS
        ctl = std::make_unique<Controller>(
            Controller::Runner([this](const QString &q, const QString &, const QString &, std::uint64_t) {
                return rank(q);
            }),
            [this]() { return ++serial; },
            [this](std::uint64_t token) {
                check(token == serial, "cancelled wrong generation");
                events += 'K';
            });
#else
        ctl = std::make_unique<Controller>(
            [this](const QString &q, const QString &, const QString &) { return rank(q); });
#endif
        QObject::connect(ctl.get(), &Controller::resultsChanged, [this] { events += 'R'; });
        QObject::connect(ctl.get(), &Controller::stateChanged, [this] { events += 'S'; });
#ifdef INSPECT
        defaults = StateAccess::capture(*ctl);
        StateAccess::restore(*ctl, base);
        serial = base["active_token_"].toInteger();
        check(snapshot() == base, "checkpoint did not round-trip");
#else
        check(base.isEmpty(), "plain controller cannot import checkpoints");
#endif
    }
    // On a single-worker pool a low-priority marker follows an admitted
    // task. Wait for *either* entry into the real runner or that marker.
    void barrier() {
        const int target = ++marker;
        pool->start(
            [this, target] {
                std::lock_guard lock(mutex);
                passed = target;
                arrived.notify_one();
            },
            -1);
        std::unique_lock lock(mutex);
        check(arrived.wait_for(lock, std::chrono::seconds(5), [&] { return working || passed >= target; }),
              "admission timeout");
        if (working)
            events += 'W';
    }
    void finish() {
        if (!working)
            return;
        release.release();
        check(pool->waitForDone(5000), "Qt task did not finish");
        working = false;
        mail = true;
    }
    ~Lab() {
        finish();
        check(pool->waitForDone(5000), "pool did not drain");
        ctl.reset();
    }
    QJsonObject snapshot() const {
        QJsonObject cp;
#ifdef INSPECT
        cp = StateAccess::capture(*ctl);
        for (auto it = defaults.begin(); it != defaults.end(); ++it)
            if (cp.value(it.key()) == it.value())
                cp.remove(it.key());
#endif
        return cp;
    }
    void step(QChar action) {
        events.clear();
        const bool held = working;
        const char op = action.toLatin1();
        switch (op) {
        case 'A':
        case 'B':
        case 'C':
        case 'D':
            ctl->search(QString(action));
            break;
        case 'X':
            ctl->clearSessionResults();
            break;
        case 'T':
            ctl->retranslateUi();
            break;
        case 'L':
#ifdef FILTER
            ctl->setRelevanceFilter("high");
#else
            events += '-';
#endif
            break;
        case 'F':
            finish();
            break;
        case 'P':
            mail = false;
            QCoreApplication::sendPostedEvents(nullptr, QEvent::FutureCallOut);
            break;
        default:
            qFatal("unknown action");
        }
        if (!held && (op == 'P' || (op >= 'A' && op <= 'D')))
            barrier();
    }
    QJsonObject observe() const {
        const auto &c = *ctl;
        QJsonObject ui{{"busy", c.busy()},
                       {"results", c.hasResults()},
                       {"query", c.activeQuery()},
                       {"status", c.statusText()},
                       {"error", c.errorText()},
                       {"matches", QJsonArray::fromVariantList(c.matches())},
                       {"ranked", QJsonArray::fromStringList(c.rankedRepresentationKeys())},
                       {"high", int(c.highRelevanceCount())},
                       {"possible", int(c.possibleRelevanceCount())},
                       {"hidden", int(c.hiddenLowRelevanceCount())},
                       {"shown", int(c.shownResultCount())},
                       {"considered", int(c.consideredPhotos())},
                       {"embedded", int(c.embeddedPhotos())},
                       {"skipped", int(c.skippedItems())},
                       {"truncated", c.truncated()}};
        QJsonObject row{{"ui", ui}, {"events", events}};
#ifdef INSPECT
        row["cp"] = snapshot();
        row["task"] = QJsonObject{
            {"running", working}, {"returned", mail}, {"input", (working || mail) ? input : QString{}}};
#endif
        return row;
    }
};

int main(int argc, char **argv) {
    QCoreApplication app(argc, argv);
    QLocale::setDefault(QLocale::c());
    QThreadPool::globalInstance()->setMaxThreadCount(1);
    std::string line;
    while (std::getline(std::cin, line)) {
        const auto job = QJsonDocument::fromJson(QByteArray::fromStdString(line)).object();
        check(job.contains("ops"), "malformed job");
        Lab lab(job["base"].toObject());
        QJsonArray out;
        const QString ops = job["ops"].toString();
        int start = job["from"].toInt(0);
        if (start == 0)
            out.append(lab.observe());
        for (int i = 0; i < ops.size(); i++) {
            lab.step(ops.at(i));
            if (i + 1 >= start)
                out.append(lab.observe());
        }
        std::cout << QJsonDocument(out).toJson(QJsonDocument::Compact).constData() << std::endl;
    }
}
