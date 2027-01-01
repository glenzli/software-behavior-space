// Narrow, lossless-for-the-supported-fragment effect AST.  Unrecognized syntax
// is retained as an explicit opaque node rather than accepted as a no-op.
fn span_json(node: &impl Spanned) -> String {
    let s = node.span();
    array([s.byte_range().start.to_string(), s.byte_range().end.to_string(),
        s.start().line.to_string(), s.end().line.to_string()])
}
fn detail_node(node: &impl Spanned, form: String) -> String {
    object([("span", span_json(node)), ("form", form)])
}
fn dpat(p: &Pat) -> String {
    let form = match p {
        Pat::Ident(x) if x.attrs.is_empty() && x.subpat.is_none() =>
            tagged("id", [quoted(&x.ident.to_string()), x.mutability.is_some().to_string(), x.by_ref.is_some().to_string()]),
        Pat::Tuple(x) if x.attrs.is_empty() => tagged("tuple", [array(x.elems.iter().map(dpat))]),
        Pat::Wild(x) if x.attrs.is_empty() => tagged("wild", []),
        _ => tagged("opaque", [token_shape(p)]),
    };
    detail_node(p, form)
}
fn dblock(block: &syn::Block) -> String {
    array(block.stmts.iter().map(dstmt))
}
fn dstmt(s: &Stmt) -> String {
    let form = match s {
        Stmt::Local(x) if x.attrs.is_empty() => match &x.init {
            Some(init) if init.diverge.is_none() => tagged("let", [dpat(&x.pat), dexpr(&init.expr)]),
            _ => tagged("opaque", [token_shape(s)])
        },
        Stmt::Expr(expr, semi) => tagged("stmt", [dexpr(expr), semi.is_some().to_string()]),
        _ => tagged("opaque", [token_shape(s)])
    };
    detail_node(s, form)
}
fn dexpr(e: &Expr) -> String {
    let form = match e {
        Expr::Path(x) if x.attrs.is_empty() && x.qself.is_none() =>
            tagged("path", [path_form(&x.path)]),
        Expr::Lit(x) if x.attrs.is_empty() => match &x.lit {
            syn::Lit::Str(v) => tagged("str", [quoted(&v.value())]),
            syn::Lit::Bool(v) => tagged("bool", [v.value.to_string()]),
            syn::Lit::Int(v) => tagged("int", [quoted(v.base10_digits()), quoted(v.suffix())]),
            _ => tagged("opaque", [token_shape(e)])
        },
        Expr::Try(x) if x.attrs.is_empty() => tagged("try", [dexpr(&x.expr)]),
        Expr::MethodCall(x) if x.attrs.is_empty() && x.turbofish.is_none() =>
            tagged("method", [quoted(&x.method.to_string()), dexpr(&x.receiver), array(x.args.iter().map(dexpr))]),
        Expr::Call(x) if x.attrs.is_empty() => tagged("call", [dexpr(&x.func), array(x.args.iter().map(dexpr))]),
        Expr::Closure(x) if x.attrs.is_empty() && x.lifetimes.is_none() && x.constness.is_none()
            && x.movability.is_none() && x.asyncness.is_none() && x.capture.is_none()
            && matches!(x.output, ReturnType::Default) =>
            tagged("closure", [array(x.inputs.iter().map(dpat)), dexpr(&x.body)]),
        Expr::Unary(x) if x.attrs.is_empty() => {
            let op = match x.op { UnOp::Deref(_) => "deref", UnOp::Not(_) => "not", UnOp::Neg(_) => "neg", _ => "opaque" };
            tagged(op, [dexpr(&x.expr)])
        }
        Expr::Binary(x) if x.attrs.is_empty() => match binary(&x.op) {
            Some(op) => tagged(op, [dexpr(&x.left), dexpr(&x.right)]),
            None => tagged("opaque", [token_shape(e)])
        },
        Expr::If(x) if x.attrs.is_empty() =>
            tagged("if", [dexpr(&x.cond), dblock(&x.then_branch),
                x.else_branch.as_ref().map(|(_, a)| dexpr(a)).unwrap_or_else(|| "null".into())]),
        Expr::Return(x) if x.attrs.is_empty() =>
            tagged("return", [x.expr.as_ref().map(|x| dexpr(x)).unwrap_or_else(|| "null".into())]),
        Expr::Field(x) if x.attrs.is_empty() => match &x.member {
            Member::Unnamed(i) => tagged("tupleField", [dexpr(&x.base), i.index.to_string()]),
            Member::Named(i) => tagged("field", [dexpr(&x.base), quoted(&i.to_string())]),
        },
        Expr::Paren(x) if x.attrs.is_empty() => tagged("paren", [dexpr(&x.expr)]),
        _ => tagged("opaque", [token_shape(e)])
    };
    detail_node(e, form)
}
