typedef struct {
    _Bool draft, dirty, parity;
    unsigned count;
    _Bool journal[2];
} Result;

Result flush(_Bool draft, _Bool dirty, _Bool parity) {
    Result out = {0};
    if (dirty) {
        out.journal[out.count] = draft;
        out.count += 1;
    }
    dirty = 0;
    parity = !parity;
    out.draft = draft;
    out.dirty = dirty;
    out.parity = parity;
    return out;
}
