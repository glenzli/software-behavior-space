#[derive(Debug, Clone, Copy, Eq, PartialEq)]
pub(crate) enum PreviewTerminalClaim {
    Completed,
    Cancelled,
}

#[derive(Debug, Clone, Eq, PartialEq)]
pub(crate) enum PreviewRenderRegistryError {
    UnknownToken,
    TerminalAlreadyClaimed,
    Poisoned,
    NativeCancellation(String),
}
