    fn state(&self, token: u64) -> Result<Arc<AtomicU8>, PreviewRenderRegistryError> {
        self.entry_handles(token).map(|(state, _, _)| state)
    }

    fn entry_handles(
        &self,
        token: u64,
    ) -> Result<
        (Arc<AtomicU8>, EditPreviewCancellation, CancellationToken),
        PreviewRenderRegistryError,
    > {
        if token == 0 {
            return Err(PreviewRenderRegistryError::UnknownToken);
        }
        let entries = self
            .entries
            .lock()
            .map_err(|_| PreviewRenderRegistryError::Poisoned)?;
        entries
            .iter()
            .find(|entry| entry.token == token)
            .map(|entry| {
                (
                    Arc::clone(&entry.state),
                    entry.native_cancellation.clone(),
                    entry.foundation_cancellation.clone(),
                )
            })
            .ok_or(PreviewRenderRegistryError::UnknownToken)
    }
