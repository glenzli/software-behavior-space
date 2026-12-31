// Include one historical Qt implementation and its generated meta-object per binary.
#include "meta.cpp"
#include "model.cpp"
#include <QCoreApplication>
#include <chrono>
#include <iostream>
#include <utility>

#ifdef FILTER
using Roles = ReviewModel;
#else
struct Roles {
    enum {
        PhotoIdRole = Qt::UserRole + 1,
        VisualWidthRole,
        VisualHeightRole,
        DecisionFlagRole,
        DecisionRatingRole,
        LikedRole,
        ColorLabelRole,
        HasDevelopmentEditsRole
    };
};
#endif

// Only the source list is a fixture. It publishes real Qt notifications.
struct Photos final : QAbstractListModel {
    QList<int> ids{1, 2, 3, 4};
    bool turned = false, liked = false, rated = false;
    int rowCount(const QModelIndex &p = {}) const override {
        return p.isValid() ? 0 : static_cast<int>(ids.size());
    }
    QHash<int, QByteArray> roleNames() const override {
        return {{Roles::PhotoIdRole, "photoId"},
                {Roles::VisualWidthRole, "visualWidth"},
                {Roles::VisualHeightRole, "visualHeight"},
                {Roles::DecisionFlagRole, "decisionFlag"},
                {Roles::DecisionRatingRole, "decisionRating"},
                {Roles::LikedRole, "liked"},
                {Roles::ColorLabelRole, "colorLabel"},
                {Roles::HasDevelopmentEditsRole, "hasDevelopmentEdits"}};
    }
    QVariant data(const QModelIndex &i, int role) const override {
        if (!i.isValid() || i.row() >= ids.size())
            return {};
        const auto n = ids.at(i.row());
        switch (role) {
        case Roles::PhotoIdRole:
            return QString::number(n);
        case Roles::VisualWidthRole:
            return n == 1 ? (turned ? 300 : 400) : n == 2 ? 200 : n == 3 ? 600 : n == 4 ? 0 : 3000;
        case Roles::VisualHeightRole:
            return n == 1 ? (turned ? 400 : 300) : n == 4 ? 0 : 400;
        case Roles::DecisionFlagRole:
            return QString(n == 1 || n == 3 ? "picked" : n == 2 ? "rejected" : "unflagged");
        case Roles::DecisionRatingRole:
            return n == 1 ? (rated ? 5 : 2) : n == 2 ? 4 : n == 3 ? 5 : 0;
        case Roles::LikedRole:
            return n == 1 ? liked : n == 2 || n == 3;
        case Roles::ColorLabelRole:
            return QString(n <= 2 ? "red" : "blue");
        case Roles::HasDevelopmentEditsRole:
            return n == 1 || n == 4;
        }
        return {};
    }
    void toggle(bool &bit, QList<int> roles) {
        bit = !bit;
        const auto item = index(ids.indexOf(1), 0);
        emit dataChanged(item, item, roles);
    }
    void resetPhotos() {
        beginResetModel();
        ids = {1, 2, 3, 4};
        turned = liked = rated = false;
        endResetModel();
    }
    void rotate() {
        beginMoveRows({}, 0, 0, {}, rowCount());
        ids.push_back(ids.takeFirst());
        endMoveRows();
    }
    void append() {
        if (ids.contains(5))
            return;
        beginInsertRows({}, rowCount(), rowCount());
        ids.push_back(5);
        endInsertRows();
    }
    int order() const {
        int code = 0;
        for (auto id : ids)
            code = 10 * code + id;
        return code;
    }
};

#ifdef FILTER
struct Trial {
    Photos photos;
    ReviewFilterModel model;
    int signalsSeen = 0;
    Trial() {
        model.setSourceModel(&photos);
        QObject::connect(&model, &ReviewFilterModel::filtersChanged, &model, [this] { ++signalsSeen; });
    }
    void step(char a) {
        signalsSeen = 0;
        switch (a) {
        case '0':
            model.setFlagFilter(" Picked ");
            break;
        case '1':
            model.setMinimumRating(4);
            break;
        case '2':
            model.setColorFilter("red");
            break;
        case '3':
            model.setEditFilter("edited");
            break;
        case '4':
            model.setLikedFilter("liked");
            break;
        case '5':
            model.setCaptureMonth(" 2026-02 ");
            break;
        case '6':
            model.clearFilters();
            break;
        case '7':
            photos.toggle(photos.liked, {Roles::LikedRole});
            break;
        case '8':
            photos.toggle(photos.rated, {Roles::DecisionRatingRole});
            break;
        case '9':
            photos.resetPhotos();
            break;
        default:
            std::abort();
        }
    }
    void observe() const {
        int ids = 0;
        for (int i = 0; i < model.rowCount(); ++i)
            ids = 10 * ids + model.index(i, 0).data(Roles::PhotoIdRole).toInt();
        std::cout << model.rowCount() << ' ' << ids << ' ' << signalsSeen << ' '
                  << model.hasActiveServerFilter() << ' ' << (model.flagFilter() == "picked") << ' '
                  << model.minimumRating() << ' ' << (model.colorFilter() == "red") << ' '
                  << (model.editFilter() == "edited") << ' ' << (model.likedFilter() == "liked") << ' '
                  << (model.captureMonth() == "2026-02") << ' ' << photos.liked << ' ' << photos.rated
                  << ' ';
    }
};
#else
struct Trial {
    Photos photos;
    JustifiedReviewLayoutModel model;
    int resets = 0, edits = 0;
    Trial() {
        model.setSourceModel(&photos);
        model.setAvailableWidth(640);
        QObject::connect(&model, &QAbstractItemModel::modelReset, &model, [this] { ++resets; });
        QObject::connect(&model, &QAbstractItemModel::dataChanged, &model, [this] { ++edits; });
    }
    void step(char a) {
        resets = edits = 0;
        switch (a) {
        case '0':
            model.setAvailableWidth(79);
            break;
        case '1':
            model.setAvailableWidth(384);
            break;
        case '2':
            model.setAvailableWidth(820);
            break;
        case '3':
            model.setTargetRowHeight(480);
            break;
        case '4':
            model.setSpacing(40);
            break;
        case '5':
            photos.toggle(photos.turned, {Roles::VisualWidthRole, Roles::VisualHeightRole});
            break;
        case '6':
            photos.rotate();
            break;
        case '7':
            photos.toggle(photos.liked, {Roles::LikedRole});
            break;
        case '8':
            photos.append();
            break;
        case '9':
            photos.resetPhotos();
            break;
        default:
            std::abort();
        }
    }
    void observe() const {
        int order = 0, likes = 0, first = 0, x = -1, height = 0, width = 0, overflow = 0;
        for (int i = 0; i < model.rowCount(); ++i) {
            const auto row = model.index(i, 0);
            const auto items = row.data(JustifiedReviewLayoutModel::ItemsRole).toList();
            const auto used = row.data(JustifiedReviewLayoutModel::UsedWidthRole).toInt();
            if (used > model.availableWidth())
                overflow = 1;
            if (!i) {
                first = static_cast<int>(items.size());
                height = row.data(JustifiedReviewLayoutModel::RowHeightRole).toInt();
                width = used;
                if (first)
                    x = items.first().toMap().value("layoutX", -2).toInt();
            }
            for (const auto &v : items) {
                const auto m = v.toMap();
                const auto id = m.value("photoId").toInt();
                if (id < 0 || id > 5)
                    std::abort();
                order = 10 * order + id;
                if (m.value("liked").toBool())
                    likes |= (1 << id);
            }
        }
        std::cout << model.rowCount() << ' ' << first << ' ' << height << ' ' << width << ' ' << x << ' '
                  << order << ' ' << likes << ' ' << overflow << ' ' << resets << ' ' << edits << ' '
                  << model.availableWidth() << ' ' << model.targetRowHeight() << ' ' << model.spacing()
                  << ' ' << photos.order() << ' ' << photos.turned << ' ' << photos.liked << ' ';
    }
};
#endif

int main(int argc, char **argv) {
    QCoreApplication app(argc, argv);
    std::ios::sync_with_stdio(false);
    std::cin.tie(nullptr);
    std::string path;
    while (std::cin >> path) {
        Trial trial;
        trial.observe();
        for (char a : path) {
            trial.step(a);
            QCoreApplication::processEvents();
            trial.observe();
        }
        std::cout << '\n';
    }
}
