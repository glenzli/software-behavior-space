def flush(draft: bool, dirty: bool, parity: bool):
    journal = []
    if dirty:
        journal.append(draft)
    dirty = False
    parity = not parity
    return 'OK', (draft, dirty, parity), journal
