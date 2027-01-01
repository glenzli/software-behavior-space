impl PreviewRenderRegistry {
    pub(crate) fn begin(&self) -> Result<u64, PreviewRenderRegistryError> {
        let native_cancellation = EditPreviewCancellation::new()
            .map_err(|error| PreviewRenderRegistryError::NativeCancellation(error.to_string()))?;
        let token = loop {
            let candidate = self
                .next_token
                .fetch_add(1, Ordering::SeqCst)
                .wrapping_add(1);
            if candidate != 0 {
                break candidate;
            }
        };
        let mut entries = self
            .entries
            .lock()
            .map_err(|_| PreviewRenderRegistryError::Poisoned)?;
        // Completed entries are no longer observable. Cancelled entries remain
        // until their queued worker acknowledges cancellation, so a task that
        // has not started yet cannot accidentally become an unknown failure.
        entries.retain(|entry| entry.state.load(Ordering::Acquire) != TERMINAL_CLAIMED);
        entries.push_back(PreviewRenderEntry {
            token,
            state: Arc::new(AtomicU8::new(ACTIVE)),
            native_cancellation,
            foundation_cancellation: CancellationToken::default(),
        });
        Ok(token)
    }
