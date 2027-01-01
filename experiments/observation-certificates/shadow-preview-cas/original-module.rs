use std::sync::{Arc,atomic::{AtomicU8,Ordering}};
const ACTIVE: u8 = 0;
const CANCELLED: u8 = 1;
const TERMINAL_CLAIMED: u8 = 2;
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

pub struct PreviewRenderRegistry { pub atomic: Arc<AtomicU8> }
impl PreviewRenderRegistry {
    pub fn new(initial:u8)->Self{Self{atomic:Arc::new(AtomicU8::new(initial))}}
    // Controlled fixed-entry lookup. This is not the actual application's token registry.
    fn state(&self, token:u64)->Result<Arc<AtomicU8>,PreviewRenderRegistryError>{
        if token==1{Ok(Arc::clone(&self.atomic))}else{Err(PreviewRenderRegistryError::UnknownToken)}
    }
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

    pub fn cancel_gate(&self)->bool {
        let state=Arc::clone(&self.atomic);
        if state
            .compare_exchange(ACTIVE, CANCELLED, Ordering::AcqRel, Ordering::Acquire)
            .is_err()
        {
            return false;
        }

        true
    }
    pub fn state_value(&self)->u8 {self.atomic.load(Ordering::Acquire)}
}
