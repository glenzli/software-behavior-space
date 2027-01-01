fn quote(text: &str) -> String {
    use std::fmt::Write as _;
    let mut output = String::from("\"");
    for ch in text.chars() {
        match ch {
            '"' => output.push_str("\\\""),
            '\\' => output.push_str("\\\\"),
            '\n' => output.push_str("\\n"),
            '\r' => output.push_str("\\r"),
            '\t' => output.push_str("\\t"),
            c if c.is_control() => write!(&mut output, "\\u{:04x}", c as u32).unwrap(),
            c => output.push(c),
        }
    }
    output.push('"');
    output
}

fn f64_json(value: f64) -> String {
    format!("{{\"f64\":\"{:016x}\"}}", value.to_bits())
}

fn pair_mm(width: Option<f64>, height: Option<f64>) -> String {
    let width = width.map(f64_json).unwrap_or_else(|| "null".into());
    let height = height.map(f64_json).unwrap_or_else(|| "null".into());
    format!("[{width},{height}]")
}

fn returned<T>(result: Result<T>, encode: impl FnOnce(T) -> String) -> String {
    match result {
        Ok(value) => format!("{{\"status\":\"ok\",\"value\":{}}}", encode(value)),
        Err(error) => {
            let code = error.downcast_ref::<Failure>().map_or("operation_failed", |failure| failure.code);
            format!("{{\"status\":\"error\",\"code\":{},\"message\":{}}}", quote(code), quote(&error.to_string()))
        }
    }
}

fn observation(result: String, effects: String) -> String {
    format!("{{\"return\":{result},\"effects\":{effects}}}")
}

fn print_only(result: String) -> String {
    observation(result, "[]".into())
}

fn emit(id: &str, value: String) {
    println!("{{\"id\":{},\"value\":{value}}}", quote(id));
}
