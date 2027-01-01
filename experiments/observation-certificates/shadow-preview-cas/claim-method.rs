    /// Claims the terminal outcome after native work returns. A preceding
    /// cancellation always wins and therefore forbids result validation,
    /// durable cache admission, and UI publication at the host boundary.
    pub(crate) fn claim_terminal(
        &self,
        token: u64,
    ) -> Result<PreviewTerminalClaim, PreviewRenderRegistryError> {
        let state = self.state(token)?;
        match state.compare_exchange(
            ACTIVE,
            TERMINAL_CLAIMED,
            Ordering::AcqRel,
            Ordering::Acquire,
        ) {
            Ok(ACTIVE) => Ok(PreviewTerminalClaim::Completed),
            Err(CANCELLED) => match state.compare_exchange(
                CANCELLED,
                TERMINAL_CLAIMED,
                Ordering::AcqRel,
                Ordering::Acquire,
            ) {
                Ok(CANCELLED) => Ok(PreviewTerminalClaim::Cancelled),
                Err(TERMINAL_CLAIMED) => Err(PreviewRenderRegistryError::TerminalAlreadyClaimed),
                Ok(_) | Err(_) => {
                    unreachable!("preview registry lifecycle states advance monotonically")
                }
            },
            Err(TERMINAL_CLAIMED) => Err(PreviewRenderRegistryError::TerminalAlreadyClaimed),
            Ok(_) | Err(_) => {
                unreachable!("preview registry stores only declared lifecycle states")
            }
        }
    }
