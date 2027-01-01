// Normalize supported syntax from syn. The JS pass checks scope, types and arithmetic.
use quote::ToTokens;
use std::{env, fs};
use syn::spanned::Spanned;
use syn::{Attribute, BinOp, Expr, Fields, FnArg, Item, Member, Pat, Path, PathArguments, RangeLimits,
    ReturnType, Stmt, Type, UnOp, UseTree};

fn quoted(text: &str) -> String {
    let mut answer = String::from("\"");
    for ch in text.chars() {
        match ch {
            '"' => answer.push_str("\\\""),
            '\\' => answer.push_str("\\\\"),
            ch if (ch as u32) < 32 => answer.push_str(&format!("\\u{:04x}", ch as u32)),
            ch => answer.push(ch),
        }
    }
    answer.push('"');
    answer
}

fn array(parts: impl IntoIterator<Item = String>) -> String {
    format!("[{}]", parts.into_iter().collect::<Vec<_>>().join(","))
}

fn object(parts: impl IntoIterator<Item = (&'static str, String)>) -> String {
    let pairs = parts.into_iter().map(|(key, value)| format!("{}:{value}", quoted(key)));
    format!("{{{}}}", pairs.collect::<Vec<_>>().join(","))
}

fn tagged(tag: &str, parts: impl IntoIterator<Item = String>) -> String {
    array(std::iter::once(quoted(tag)).chain(parts))
}

fn token_shape(node: &impl ToTokens) -> String {
    quoted(&node.to_token_stream().to_string())
}

fn attrs(list: &[Attribute]) -> String {
    array(list.iter().map(|attr| token_shape(attr.path())))
}

fn simple_path(path: &Path) -> Option<Vec<String>> {
    if path.leading_colon.is_some() || path.segments.iter().any(|segment| !matches!(segment.arguments, PathArguments::None)) {
        return None;
    }
    Some(path.segments.iter().map(|segment| segment.ident.to_string()).collect())
}

fn path_form(path: &Path) -> String {
    simple_path(path).map(|list| array(list.iter().map(|part| quoted(part)))).unwrap_or_else(|| "null".into())
}

fn ty(node: &Type) -> String {
    match node {
        Type::Path(path) if path.qself.is_none() && path.path.segments.len() == 1 => {
            let first = &path.path.segments[0];
            if path.path.leading_colon.is_none() && matches!(first.arguments, PathArguments::None) {
                return quoted(&first.ident.to_string());
            }
        }
        _ => {}
    }
    token_shape(node)
}

fn bind(pattern: &Pat) -> String {
    match pattern {
        Pat::Ident(ident) if ident.by_ref.is_none() && ident.mutability.is_none()
            && ident.subpat.is_none() && ident.attrs.is_empty() => quoted(&ident.ident.to_string()),
        _ => "null".into(),
    }
}

fn block(node: &syn::Block) -> String {
    array(node.stmts.iter().map(statement))
}

fn statement(node: &Stmt) -> String {
    match node {
        Stmt::Local(local) if local.attrs.is_empty() => {
            if let Some(value) = &local.init {
                if value.diverge.is_none() {
                    let (name, expected) = match &local.pat {
                        Pat::Type(typed) if typed.attrs.is_empty() => (bind(&typed.pat), ty(&typed.ty)),
                        pat => (bind(pat), "null".into()),
                    };
                    return tagged("let", [name, expected, expression(&value.expr)]);
                }
            }
            tagged("opaque", [quoted("local-binding")])
        }
        Stmt::Expr(node, semicolon) => tagged("statement", [expression(node), semicolon.is_some().to_string()]),
        _ => tagged("opaque", [quoted("item-or-macro-statement")]),
    }
}

fn binary(op: &BinOp) -> Option<&'static str> {
    match op {
        BinOp::And(_) => Some("and"),
        BinOp::Or(_) => Some("or"),
        BinOp::Eq(_) => Some("eq"),
        BinOp::Ne(_) => Some("ne"),
        BinOp::Lt(_) => Some("lt"),
        BinOp::Le(_) => Some("le"),
        BinOp::Gt(_) => Some("gt"),
        BinOp::Ge(_) => Some("ge"),
        BinOp::Add(_) => Some("add"),
        BinOp::Sub(_) => Some("sub"),
        BinOp::Mul(_) => Some("mul"),
        _ => None,
    }
}

fn expression(node: &Expr) -> String {
    let nested = |x: Option<&Expr>| x.map(expression).unwrap_or_else(|| "null".into());
    match node {
        Expr::Paren(item) if item.attrs.is_empty() => expression(&item.expr),
        Expr::Group(item) if item.attrs.is_empty() => expression(&item.expr),
        Expr::Path(item) if item.attrs.is_empty() && item.qself.is_none() => tagged("path", [path_form(&item.path)]),
        Expr::Lit(item) if item.attrs.is_empty() => match &item.lit {
            syn::Lit::Int(v) => tagged("integer", [quoted(v.base10_digits()), quoted(v.suffix())]),
            syn::Lit::Bool(v) => tagged("boolean", [v.value.to_string()]),
            _ => tagged("opaque", [quoted("non-scalar-literal")]),
        },
        Expr::Unary(item) if item.attrs.is_empty() => {
            let op = match item.op { UnOp::Not(_) => "not", UnOp::Neg(_) => "neg", _ => return tagged("opaque", [quoted("borrow-through-pointer")]) };
            tagged(op, [expression(&item.expr)])
        }
        Expr::Binary(item) if item.attrs.is_empty() => match binary(&item.op) {
            Some(operator) => tagged(operator, [expression(&item.left), expression(&item.right)]),
            None => tagged("opaque", [quoted("binary-operator")]),
        },
        Expr::If(item) if item.attrs.is_empty() => tagged("if", [
            expression(&item.cond), block(&item.then_branch), nested(item.else_branch.as_ref().map(|(_, node)| node.as_ref())),
        ]),
        Expr::Block(item) if item.attrs.is_empty() && item.label.is_none() => tagged("block", [block(&item.block)]),
        Expr::Return(item) if item.attrs.is_empty() => tagged("return", [nested(item.expr.as_deref())]),
        Expr::Range(item) if item.attrs.is_empty() => tagged("range", [
            nested(item.start.as_deref()), nested(item.end.as_deref()), matches!(item.limits, RangeLimits::Closed(_)).to_string(),
        ]),
        Expr::Reference(item) if item.attrs.is_empty() && item.mutability.is_none() => tagged("borrow", [expression(&item.expr)]),
        Expr::MethodCall(item) if item.attrs.is_empty() && item.turbofish.is_none() => tagged("method", [
            quoted(&item.method.to_string()), expression(&item.receiver), array(item.args.iter().map(expression)),
        ]),
        Expr::Field(item) if item.attrs.is_empty() => match &item.member {
            Member::Named(ident) => tagged("field", [expression(&item.base), quoted(&ident.to_string())]),
            _ => tagged("opaque", [quoted("unnamed-field")]),
        },
        Expr::Call(_) => tagged("opaque", [quoted("function-call")]),
        Expr::Closure(_) => tagged("opaque", [quoted("closure")]),
        Expr::Match(_) => tagged("opaque", [quoted("match")]),
        Expr::Macro(_) => tagged("opaque", [quoted("macro")]),
        _ => tagged("opaque", [quoted("expression")]),
    }
}

fn expand_use(tree: &UseTree, prefix: Vec<String>, aliases: &mut Vec<String>) {
    match tree {
        UseTree::Path(path) => {
            let mut next = prefix;
            next.push(path.ident.to_string());
            expand_use(&path.tree, next, aliases);
        }
        UseTree::Group(group) => {
            for child in &group.items {
                expand_use(child, prefix.clone(), aliases);
            }
        }
        UseTree::Name(name) => {
            let mut parts = prefix;
            parts.push(name.ident.to_string());
            aliases.push(object([("alias", quoted(&name.ident.to_string())),
                ("path", array(parts.iter().map(|part| quoted(part))))]));
        }
        UseTree::Rename(name) => {
            let mut parts = prefix;
            parts.push(name.ident.to_string());
            aliases.push(object([("alias", quoted(&name.rename.to_string())),
                ("path", array(parts.iter().map(|part| quoted(part))))]));
        }
        UseTree::Glob(_) => aliases.push(object([("alias", quoted("*")),
            ("path", array(prefix.iter().map(|part| quoted(part))))])),
    }
}

fn fields(fields: &Fields) -> String {
    array(fields.iter().enumerate().map(|(index, field)| object([
        ("name", quoted(&field.ident.as_ref().map(|name| name.to_string()).unwrap_or_else(|| index.to_string()))),
        ("type", ty(&field.ty)), ("line", field.span().start().line.to_string()), ("attrs", attrs(&field.attrs)),
    ])))
}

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
        Pat::TupleStruct(x) if x.attrs.is_empty() && x.qself.is_none() =>
            tagged("tupleStruct", [path_form(&x.path), array(x.elems.iter().map(dpat))]),
        Pat::Path(x) if x.attrs.is_empty() && x.qself.is_none() => tagged("path", [path_form(&x.path)]),
        Pat::Or(x) if x.attrs.is_empty() => tagged("orPat", [array(x.cases.iter().map(dpat))]),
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
            Some(init) => tagged("letElse", [dpat(&x.pat), dexpr(&init.expr), dexpr(&init.diverge.as_ref().unwrap().1)]),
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
        Expr::Block(x) if x.attrs.is_empty() && x.label.is_none() => tagged("block", [dblock(&x.block)]),
        Expr::Match(x) if x.attrs.is_empty() => tagged("match", [dexpr(&x.expr),
            array(x.arms.iter().map(|a| detail_node(a, if a.attrs.is_empty() && a.guard.is_none() {
                tagged("arm", [dpat(&a.pat), dexpr(&a.body)])
            } else { tagged("opaque", [token_shape(a)]) })))]),
        Expr::Macro(x) if x.attrs.is_empty() => {
            match syn::parse2::<syn::LitStr>(x.mac.tokens.clone()) {
                Ok(msg) => tagged("literalMacro", [path_form(&x.mac.path), quoted(&msg.value())]),
                Err(_) => tagged("opaque", [token_shape(e)]),
            }
        },
        _ => tagged("opaque", [token_shape(e)])
    };
    detail_node(e, form)
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = env::args().skip(1);
    let path = args.next().ok_or("missing source file")?;
    let selected = args.next().ok_or("missing entry selector")?;
    let input = fs::read_to_string(path)?;
    let file = syn::parse_file(&input)?;
    let mut functions = Vec::new();
    let mut constants = Vec::new();
    let mut imports = Vec::new();
    let mut modules = Vec::new();
    let mut storage = Vec::new();
    let mut bindings = Vec::new();
    let mut value_bindings = Vec::new();
    let mut macros = Vec::new();

    let file_attribute_tokens = array(file.attrs.iter().map(token_shape));
    for item in file.items {
        let span = item.span();
        let position = |end: proc_macro2::Span| array([
            span.byte_range().start.to_string(), end.byte_range().end.to_string(),
            span.start().line.to_string(),
        ]);
        let value_name = match &item {
            Item::Fn(decl) => Some(&decl.sig.ident),
            Item::Const(decl) => Some(&decl.ident),
            Item::Static(decl) => Some(&decl.ident),
            _ => None,
        };
        if let Some(name) = value_name { value_bindings.push(quoted(&name.to_string())); }
        let type_name = match &item {
            Item::Type(decl) => Some(&decl.ident),
            Item::Struct(decl) => Some(&decl.ident),
            Item::Enum(decl) => Some(&decl.ident),
            Item::Union(decl) => Some(&decl.ident),
            Item::Trait(decl) => Some(&decl.ident),
            Item::TraitAlias(decl) => Some(&decl.ident),
            Item::Mod(decl) => Some(&decl.ident),
            Item::ExternCrate(decl) => Some(decl.rename.as_ref().map(|(_, name)| name).unwrap_or(&decl.ident)),
            _ => None,
        };
        if let Some(name) = type_name {
            bindings.push(quoted(&name.to_string()));
        }
        if let Item::Macro(mac) = &item {
            // Defining a macro adds no item binding until an invocation.
            if mac.ident.is_none() {
                macros.push(token_shape(&mac.mac.path));
            }
        }
        match item {
            Item::Fn(item) if item.sig.ident == selected => {
                let sig = item.sig;
                let params = array(sig.inputs.iter().map(|arg| match arg {
                    FnArg::Typed(param) => object([("name", bind(&param.pat)), ("type", ty(&param.ty)),
                        ("attrs", attrs(&param.attrs))]),
                    FnArg::Receiver(_) => object([("name", "null".into()), ("type", quoted("receiver"))]),
                }));
                let plain = sig.asyncness.is_none() && sig.unsafety.is_none()
                    && sig.abi.is_none() && sig.variadic.is_none() && sig.generics.params.is_empty()
                    && sig.generics.where_clause.is_none();
                let ret = match sig.output {
                    ReturnType::Default => quoted("()"),
                    ReturnType::Type(_, ref output) => ty(output),
                };
                functions.push(object([
                    ("name", quoted(&sig.ident.to_string())), ("attrs", attrs(&item.attrs)),
                    ("plain", plain.to_string()), ("params", params), ("result", ret),
                    ("signature", token_shape(&sig)), ("effectBody", dblock(&item.block)),
                    ("body", block(&item.block)), ("span", position(item.block.brace_token.span.close())),
                ]));
            }
            Item::Const(item) => constants.push(object([
                ("name", quoted(&item.ident.to_string())), ("attrs", attrs(&item.attrs)),
                ("type", ty(&item.ty)), ("value", expression(&item.expr)), ("span", position(item.semi_token.span)),
            ])),
            Item::Impl(item) => {
                let impl_type=ty(&item.self_ty);
                let impl_plain=item.trait_.is_none() && item.unsafety.is_none() && item.defaultness.is_none()
                    && item.generics.params.is_empty() && item.generics.where_clause.is_none();
                let impl_attrs=attrs(&item.attrs);
                for child in item.items {
                    if let syn::ImplItem::Fn(method)=child {
                        if method.sig.ident != selected { continue; }
                        let st=method.span();
                        let sig=method.sig;
                        let params=array(sig.inputs.iter().map(|arg|match arg {
                            FnArg::Typed(param)=>object([("name",bind(&param.pat)),("type",ty(&param.ty)),("attrs",attrs(&param.attrs))]),
                            FnArg::Receiver(param)=>object([("name",quoted("self")),("type",token_shape(param)),("attrs",attrs(&param.attrs))]),
                        }));
                        let plain=sig.asyncness.is_none()&&sig.unsafety.is_none()&&sig.abi.is_none()&&sig.variadic.is_none()
                            &&sig.generics.params.is_empty()&&sig.generics.where_clause.is_none();
                        let ret=match sig.output {
                            ReturnType::Default=>quoted("()"),
                            ReturnType::Type(_,ref output)=>ty(output)
                        };
                        let en=method.block.brace_token.span.close();
                        functions.push(object([
                            ("name",quoted(&sig.ident.to_string())),("attrs",attrs(&method.attrs)),("plain",plain.to_string()),
                            ("params",params),("result",ret),("body",block(&method.block)),
                            ("signature",token_shape(&sig)),("effectBody",dblock(&method.block)),
                            ("implType",impl_type.clone()),("implPlain",impl_plain.to_string()),("implAttrs",impl_attrs.clone()),
                            ("span",array([st.byte_range().start.to_string(),en.byte_range().end.to_string(),st.start().line.to_string()])),
                        ]));
                    }
                }
            }
            Item::Use(item) => {
                let mut aliases = Vec::new();
                let prefix = if item.leading_colon.is_some() { vec!["::".into()] } else { Vec::new() };
                expand_use(&item.tree, prefix, &mut aliases);
                imports.push(object([("aliases", array(aliases)), ("attrs", attrs(&item.attrs)),
                    ("span", position(item.semi_token.span))]));
            }
            Item::Mod(item) => modules.push(object([
                ("name", quoted(&item.ident.to_string())), ("attrs", attrs(&item.attrs)),
                ("external", item.content.is_none().to_string()), ("line", span.start().line.to_string()),
            ])),
            Item::Struct(item) => storage.push(object([
                ("kind", quoted("struct")), ("name", quoted(&item.ident.to_string())),
                ("line", span.start().line.to_string()), ("fields", fields(&item.fields)),
            ])),
            Item::Enum(item) => storage.push(object([
                ("kind", quoted("enum")), ("name", quoted(&item.ident.to_string())),
                ("line", span.start().line.to_string()), ("variants", array(item.variants.iter().map(|variant|
                    object([("name", quoted(&variant.ident.to_string())), ("fields", fields(&variant.fields)),
                        ("line", variant.span().start().line.to_string())])))),
            ])),
            _ => {}
        }
    }
    println!("{}", object([
        ("functions", array(functions)), ("constants", array(constants)), ("imports", array(imports)),
        ("modules", array(modules)), ("storage", array(storage)), ("attributes", attrs(&file.attrs)),
        ("typeBindings", array(bindings)), ("valueBindings", array(value_bindings)),
        ("fileAttributeTokens", file_attribute_tokens), ("itemMacros", array(macros)),
    ]));
    Ok(())
}
