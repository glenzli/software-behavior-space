#include <QGuiApplication>
#include <QQmlComponent>
#include <QQmlEngine>
#include <QJSValue>
#include <QUrl>
#include <iostream>
#include <memory>
#include <string>

// One synchronous, fresh QML object graph per request. No queued UI work.
int main(int argc, char **argv) {
    qputenv("QT_QPA_PLATFORM", "offscreen");
    qputenv("QML_DISABLE_DISK_CACHE", "1");
    QGuiApplication app(argc, argv);
    if (argc != 2)
        return 2;
    QQmlEngine engine;
    QQmlComponent component(&engine, QUrl::fromLocalFile(QString::fromLocal8Bit(argv[1])));
    if (!component.isReady()) {
        std::cerr << component.errorString().toStdString();
        return 3;
    }
    std::string line;
    int count = 0;
    while (std::getline(std::cin, line)) {
        std::unique_ptr<QObject> instance(component.create());
        if (!instance) {
            std::cerr << component.errorString().toStdString();
            return 4;
        }
        auto root = engine.newQObject(instance.get());
        auto value = root.property("run").callWithInstance(root, {QJSValue(QString::fromStdString(line))});
        if (value.isError() || !value.isString()) {
            std::cerr << value.toString().toStdString() << '\n'
                      << value.property("stack").toString().toStdString();
            return 5;
        }
        std::cout << value.toString().toStdString() << std::endl;
        if (++count % 100 == 0)
            engine.collectGarbage();
    }
}
