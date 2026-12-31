import QtQuick
import "."

QtObject {
    id: root
    property var deck
    property var events: []
    property var fields
    property var modules: ({ s: sel, c: cmp, d: duel })
    property var entries: []
    property QtObject backend: QtObject {
        property var photoInspection: ({})
        property bool refreshing: false
        property bool scanning: false
        property int itemCount: 4
        function clearPhotoInspection() { root.events.push(["clearInspection"]) }
        function clearFocusDetail() { root.events.push(["clearFocus"]) }
        function requestPhotoInspection(id, rep) { root.events.push(["inspect", id, rep]) }
        function requestFocusDetail() { root.events.push(["focus"].concat(Array.from(arguments))) }
        function selectionRangeTargets(a, ar, b, br) {
            root.events.push(["range", a, ar, b, br])
            const ids = Object.keys(root.deck)
            const i = ids.indexOf(a), j = ids.indexOf(b)
            return ids.slice(Math.min(i, j), Math.max(i, j)+1).map(k => root.deck[k])
        }
        function navigationTarget(id, rep, direction, offset) {
            root.events.push(["navigate", id, rep, direction, offset])
            const ids = Object.keys(root.deck)
            return root.deck[ids[ids.indexOf(id) + direction]] || null
        }
        function currentSelectionTargets(values) {
            const ids = values.map(v => v.photoId)
            root.events.push(["filter", ids])
            return ids.filter(id => id !== "B").map(id => root.deck[id])
        }
    }
    property QtObject sel: ReviewSelectionState { controller: root.backend }
    property QtObject cmp: ReviewComparisonState {
        controller: root.backend
        navigationModel: root.backend
        selection: root.sel
    }
    property QtObject duel: ReviewCullingState { selection: root.sel }

    function checkpoint() {
        const state = {}
        for (const key of fields) {
            const value = modules[key[0]][key.slice(2)]
            if (value === undefined) throw Error("missing field " + key)
            state[key] = JSON.stringify(value)
        }
        return state
    }
    function invoke(owner, name, args) {
        const obj = modules[owner]
        entries.push(owner + "." + name)
        if (typeof obj[name] !== "function") return "@absent"
        switch (args.length) {
        case 0: return obj[name]()
        case 1: return obj[name](args[0])
        case 2: return obj[name](args[0], args[1])
        case 3: return obj[name](args[0], args[1], args[2])
        case 4: return obj[name](args[0], args[1], args[2], args[3])
        default: throw Error("unsupported arguments")
        }
    }
    function execute(op) {
        const [owner, name, ...args] = op.split(".")
        backend.scanning = args[0] === "scan"
        backend.refreshing = args[0] === "busy"
        switch (name) {
        case "selectPhoto":
            return invoke(owner, name, [deck[args[0]], args[1] === "add" ? Qt.ControlModifier :
                                         args[1] === "range" ? Qt.ShiftModifier : Qt.NoModifier])
        case "addCandidate": return invoke(owner, name, [deck[args[0]]])
        case "applyDecisionChanged": return invoke(owner, name, [args[0], 9, "picked", 5])
        case "applyDecision": return invoke(owner, name, [args[0], "picked", 5])
        case "applySourceAvailabilityChanged": return invoke(owner, name, [args[0], false])
        case "applyRemoteInspectionChanged": return invoke(owner, name, [args[0], deck[args[0]]])
        case "reconcileSelection": return invoke(owner, name, [])
        case "navigatePane": return invoke(owner, name, [Number(args[0]), Number(args[1])])
        case "selectGroupPhoto": return invoke(owner, name, [Number(args[0])])
        case "startSelectedComparison":
        case "startGroupComparison":
        case "openGroupArena": {
            const values = invoke("s", "selectedVisualSnapshots", [true])
            if (values === "@absent") return "@absent"
            return invoke(owner, name, name === "startSelectedComparison" ?
                          [values[0] || null, values[1] || null] : [values])
        }
        default:
            if (args.length) throw Error("unexpected input " + op)
            return invoke(owner, name, [])
        }
    }
    function run(encoded) {
        const job = JSON.parse(encoded)
        deck = job.deck
        fields = job.fields
        sel.primaryContextInvalidated.connect(function() { root.events.push(["invalidate"]) })
        if (typeof duel.resultSelected === "function")
            duel.resultSelected.connect(function() { root.events.push(["winner"]) })
        if (job.base) {
            for (const key of Object.keys(job.base))
                modules[key[0]][key.slice(2)] = JSON.parse(job.base[key])
        }
        const results = []
        if (!job.ops.length) return JSON.stringify(checkpoint())
        for (const op of job.ops) {
            entries = []
            events = []
            if (job.trace)
                for (const m of Object.keys(modules)) modules[m].sbsCalls.length = 0
            const value = execute(op)
            if (job.trace)
                for (const m of Object.keys(modules)) entries = entries.concat(modules[m].sbsCalls)
            results.push({ after: checkpoint(), calls: job.trace ? Array.from(new Set(entries)).sort() : [],
                           reply: value === undefined ? "@void" : value, events: events })
        }
        return JSON.stringify(results)
    }
}
