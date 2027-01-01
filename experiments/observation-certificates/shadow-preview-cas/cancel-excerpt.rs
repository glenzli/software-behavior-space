    /// Attempts to make cancellation the unique terminal owner. Returning
    /// false means completion already won or the token is not registered. The
    /// native stop signal is sent only after this host CAS succeeds, so a late
    /// cancellation can never stop a render whose completion already won.
    pub(crate) fn cancel(&self, token: u64) -> bool {
        let Ok((state, native_cancellation, foundation_cancellation)) = self.entry_handles(token)
        else {
            return false;
        };
        if state
            .compare_exchange(ACTIVE, CANCELLED, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return false;
        }
        let native_stop_won = native_cancellation.cancel();
        foundation_cancellation.cancel();
        debug_assert!(
            native_stop_won,
            "only the registry may signal a preview's native cancellation handle"
        );
        true
    }
