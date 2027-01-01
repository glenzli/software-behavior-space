#include <QCoreApplication>
#include <QFile>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QJSValue>
#include <QQmlComponent>
#include <QQmlEngine>
#include <QUrl>

#include <iostream>
#include <memory>

int main(int argc, char **argv) {
    QCoreApplication application(argc, argv);
    if (argc != 3)
        return 2;
    QFile fixture_file(QString::fromUtf8(argv[2]));
    if (!fixture_file.open(QIODevice::ReadOnly))
        return 3;
    const QJsonDocument fixtures = QJsonDocument::fromJson(fixture_file.readAll());
    if (!fixtures.isArray())
        return 4;

    QQmlEngine engine;
    QQmlComponent component(&engine, QUrl::fromLocalFile(QString::fromUtf8(argv[1])));
    for (const QJsonValue &fixture : fixtures.array()) {
        // One fresh object graph per history. No event-loop or media loading is needed.
        std::unique_ptr<QObject> instance(component.create());
        if (!instance) {
            std::cerr << component.errorString().toStdString();
            return 5;
        }
        const QJSValue receiver = engine.newQObject(instance.get());
        const QJsonDocument row(fixture.toObject());
        const QString input = QString::fromUtf8(row.toJson(QJsonDocument::Compact));
        const QJSValue result = receiver.property("run").callWithInstance(receiver, {QJSValue(input)});
        if (result.isError() || !result.isString()) {
            std::cerr << result.toString().toStdString() << '\n'
                      << result.property("stack").toString().toStdString() << '\n';
            return 6;
        }
        std::cout << result.toString().toStdString() << '\n';
    }
}
