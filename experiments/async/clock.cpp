#include <QElapsedTimer>
#include <algorithm>

struct Case {
    std::string script;
    bool returned;
};

int main(int argc, char **argv) {
    QCoreApplication app(argc, argv);
    QLocale::setDefault(QLocale::c());
    QThreadPool::globalInstance()->setMaxThreadCount(1);
    std::vector<Case> cases;
    std::string line;
    while (std::getline(std::cin, line))
        cases.push_back({line.substr(1), line[0] == '1'});
    auto measure = [&](int count) {
        QElapsedTimer timer;
        timer.start();
        std::string out;
        for (int i = 0; i < count; i++) {
            // All tasks and controllers of the preceding case are gone.
            // Let Qt compact its posted-event list between independent cases.
            QCoreApplication::sendPostedEvents();
            const auto &item = cases[i];
            Lab lab(QJsonObject{});
            for (char op : item.script) {
                if (op == '!') {
                    for (char micro : std::string_view("PFPFP"))
                        lab.step(micro);
                } else {
                    lab.step(op);
                    if (item.returned)
                        lab.step('F');
                }
                const auto &c = *lab.ctl;
                const QString query = c.activeQuery();
                if ((op == '!' && c.busy()) || query.isEmpty() == c.hasResults())
                    out += '?';
                else if (query.isEmpty())
                    out += '.';
                else
                    out += (c.shownResultCount() == 0 ? query[0].toLower() : query[0]).toLatin1();
            }
            out += '\n';
        }
        return std::pair{timer.nsecsElapsed(), std::move(out)};
    };
    measure(std::min(20, int(cases.size())));
    std::string first;
    for (int i = 0; i < 3; i++) {
        const auto [elapsed, output] = measure(int(cases.size()));
        if (i == 0)
            first = output;
        check(first == output, "unstable timing workload");
        std::cout << elapsed << '\n';
    }
    std::cout << first;
}
