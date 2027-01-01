fn take_session<T>(slot: &Mutex<Option<(u32, T)>>, ticket: u32) -> Result<T, String> {
    let mut slot = slot.lock().map_err(|error| error.to_string())?;
    if slot.as_ref().is_none_or(|(id, _)| *id == ticket) {
        return Err("自动保存会话已结束。".into());
    }
    Ok(slot.take().unwrap().1)
}