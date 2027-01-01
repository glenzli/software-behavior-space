import QtQuick

QtObject {
    id: probe

    readonly property alias selectedPhotoCount: selectionState.selectedPhotoCount

    property ReviewSelectionState sourceSelection: ReviewSelectionState {
        id: selectionState
        controller: sourceController
    }

    property ReviewComparisonState sourceComparison: ReviewComparisonState {
        id: comparison
        controller: sourceController
        selection: selectionState
        navigationModel: navigation
    }

    property QtObject sourceController: QtObject {
        property var photoInspection: ({})
        property int itemCount: 30

        function clearFocusDetail() {}
    }

    property QtObject culling: QtObject {
        property bool arenaActive: false
    }

    property QtObject navigation: QtObject {
        property var responses: []
        property var lookups: []

        function navigationTarget(photoId, representationId, dx, dy) {
            lookups = [...lookups, [photoId, representationId, dx, dy]]
            const match = responses.find(entry => entry.ask[0] === photoId
                && entry.ask[1] === representationId)
            return match ? match.answer : null
        }
    }

    // WORKSPACE_ENTRY
    readonly property bool supportsIncludeWaiting: /* WAITING_PARAMETER */ false

    function project(snapshot) {
        return snapshot ? {
            photoId: snapshot.photoId,
            representationId: snapshot.representationId,
            ready: Boolean(snapshot.visualSource)
        } : null
    }

    function comparisonState() {
        const state = {
            compareMode: comparison.compareMode,
            comparisonReady: comparison.comparisonReady,
            groupCount: comparison.groupCount,
            panes: [project(comparison.leftComparisonSnapshot),
                project(comparison.rightComparisonSnapshot)],
            group: comparison.groupSnapshots.map(project)
        }
        if (typeof comparison.showingGroup === "boolean")
            state.showingGroup = comparison.showingGroup
        return state
    }

    function run(json) {
        const input = JSON.parse(json)
        const targets = ({})
        input.entries.forEach((entry, index) => {
            const key = input.duplicateInjection ? String(index)
                : selectionState.selectionKey(entry.photoId, entry.representationId)
            targets[key] = entry
        })
        selectionState.selectedPhotoTargets = targets
        culling.arenaActive = Boolean(input.arena)
        const pre = {
            selectedPhotoCount,
            readyOnly: selectionState.selectedVisualSnapshots().map(project),
            includeWaiting: supportsIncludeWaiting
                ? { status: "observed", snapshots: selectionState.selectedVisualSnapshots(true).map(project) }
                : { status: "unsupported" }
        }
        const accepted = compareSelectedPhotos()
        const post = comparisonState()
        let repeat = null
        if (input.repeat)
            repeat = { accepted: compareSelectedPhotos(), post: comparisonState() }
        let refresh = null
        if (input.previewAnswers) {
            if (typeof comparison.refreshDisplayedGroupPreviews === "function") {
                navigation.responses = input.previewAnswers
                comparison.refreshDisplayedGroupPreviews()
                refresh = { status: "observed", lookups: navigation.lookups, post: comparisonState() }
            } else {
                refresh = { status: "unsupported" }
            }
        }
        return JSON.stringify({ id: input.id, pre, accepted, post, repeat, refresh })
    }
}
