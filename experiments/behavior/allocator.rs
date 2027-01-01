use std::sync::atomic::{AtomicU64, Ordering};
#[derive(Debug)]
enum SubjectMaskServiceError { TokenExhausted }
include!("next_token.rs");

fn main() {
    let sequence = AtomicU64::new(0);
    let mut ids = std::thread::scope(|s| {
        let jobs: Vec<_> = (0..4).map(|_| s.spawn(|| {
            (0..1024).map(|_| next_token(&sequence).unwrap()).collect::<Vec<_>>()
        })).collect();
        jobs.into_iter().flat_map(|j| j.join().unwrap()).collect::<Vec<_>>()
    });
    ids.sort_unstable();
    assert!(ids.iter().copied().eq(1..=4096));
    let near = AtomicU64::new(u64::MAX-1);
    let last = next_token(&near).unwrap();
    let exhausted = matches!(next_token(&near), Err(SubjectMaskServiceError::TokenExhausted));
    let restarted = next_token(&AtomicU64::new(0)).unwrap();
    println!("{} {} {} {} {}", ids.len(), last, exhausted, near.load(Ordering::SeqCst), restarted);
}
