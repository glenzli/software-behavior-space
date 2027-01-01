struct CardKitCard {
    id: String,
    quantity: u16,
}
struct CardKitRequest {
    layout: Option<()>,
    canvas_width: u32,
    canvas_height: u32,
    cards: Vec<CardKitCard>,
}

enum CardPrintPaper { A4, Letter }

struct CardPrintRequestOptions {
    paper: CardPrintPaper,
    margin_mm: f64,
    gap_mm: f64,
    crop_mark_offset_mm: f64,
    crop_mark_length_mm: f64,
    stroke_width_mm: f64,
    card_width_mm: Option<f64>,
    card_height_mm: Option<f64>,
}

fn copies_json(copies: Vec<(String, u16)>) -> String {
    let parts = copies.into_iter().map(|(id, copy)| format!("[{},{copy}]", quote(&id)))
        .collect::<Vec<_>>();
    format!("[{}]", parts.join(","))
}
