// Only the allocator is imported. The counter and the restart boundary
// belong to the experiment, not the desktop service or its generated FFI.
use std::sync::atomic::{AtomicU64, Ordering};

#[allow(dead_code)]
#[derive(Debug)]
enum SubjectMaskServiceError { Other, TokenExhausted }

include!("next_token.rs");

static SEQUENCE: AtomicU64 = AtomicU64::new(0);

#[unsafe(no_mangle)]
pub extern "C" fn sbs_seed(previous: u64) {
    SEQUENCE.store(previous, Ordering::SeqCst);
}

#[unsafe(no_mangle)]
pub extern "C" fn sbs_issue() -> u64 {
    next_token(&SEQUENCE).unwrap_or(0)
}

#[unsafe(no_mangle)]
pub extern "C" fn sbs_latest() -> u64 {
    SEQUENCE.load(Ordering::SeqCst)
}
