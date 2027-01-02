# Rust 2024 普通有限标量资格（离线限定合同）

`issueRust(request, rawBytes, compilerPath)` 复用 `src/scalar_qualification/compile.mjs` 的唯一 AST 结构降低、终结分支/局部绑定和有限点资格 owner，以及已有 `infer`、`normalizeIR`、`executeIR`、`reached_i32.mjs`。不新增值求解器、公共 CLI、provider、registry 或实际应用入口。Python / TS / C++ 的默认输入、作用域、判值和结果字段不变；共同 owner 和宽度义务 helper 的身份哈希发生变化，既有证明仍属于其原 Git 基线（含 b7fc344d 的 C++ 合同），不可默默重认证。

## 两项必要证据，而非编译器 AST

Rust 合同 `ISOLATED_RUST2024_CLOSED_I32_BOOL_V1` 是与 Python/TS/C++ 分开选择的离线窄源集合；请求仍用 `sbs.scalar-call-request/1`，`source.language:"Rust"`、`.rs`，结果为 `sbs.rust-scalar-qualification/1`。仅接受明确工作输入的源码字节和有限条件调用点，不接受用户提供的 AST 或声称已资格化的工具收据。

1. **完整的闭源语法及局部类型/绑定证明。** 独立识别并完全消费 ASCII 原文 token（源哈希、每token、组合表达式、括号组、声明/引用绑定的原字节区间锚）。只接受一个独立 `fn`，最多4个已明确写 `i32` 或 `bool` 的按值参数、显式返回型；最多4个函数顶层 fresh `let name: i32/bool = expression;` 单次不可变局部；标准 `return expression;`、终结 if/else 或 if 加其后终结 return，条件值仅 `if bool { expr } else { expr }`。无其他 item/import/alias/宏/attributes/unsafe/引用/可变状态/调用。仅显式 `Ni32`（非负十进制、无分隔符、≤2147483647）及布尔字面量，负输入允许，负运算可通过减法；只支持同标量类型的比较、算术加减、布尔短路和 `!`（非 bool 时拒绝）。用现有 IR 的递归类型/值规则校验声明、所有分支和每点，绑定引用由 fresh 声明的准确源锚证明。不推测通用 Rust 语法或隐式类型推断。
2. **同源真实 stable rustc 编译接受。** 明确实体现装 `~/.rustup/toolchains/1.96.0-aarch64-apple-darwin/bin/rustc`（SHA `c5922366bfe3d6d028a65d626f4e629b3adad066995cf0b60c8a4b617bba5ffe`），直接驱动 SHA `c82c799e098658fc95fbdc10f33fa5335ff0ff93e58cfdcdd3679fcefa06ab8d`，及明确版本 sysroot / target 标准库目录全部59文件、3安装清单的实际字节和目录 roster（见 `src/scalar_qualification/rust_toolchain_pin.json`，64项固定身份）。不使用 rustup shim、Cargo、夜版、环境 fallback。以 `os.homedir()` 解析固定版本相对布局并要求 canonical 实体路径；实际绝对根和参数向量以 SHA 绑定，收据保留可读模板而非公开账户路径。前后校验，固定 crate type lib / edition2024 / target aarch64-apple-darwin / `-C opt-level=0 -C overflow-checks=yes`，以 exact source bytes stdin、`--emit=mir=-` 仅编译检验，在独立空临时目录捕获 stdout；不链接、执行函数或接受意外生成文件。仅允许正常 dead_code/unused_variables lint，与非零编译状态严格区分，不隐藏其他诊断。**MIR 只是一项真实编译接受旁证**，保留文本和 SHA，不反推源AST、不提供逐源码节点typed证据、不把编译接受当实际运行。声明的源节点/绑定义务来自上一项闭语法和共享类型规则，MIR 没有参与降低。工具、源、资格配置漂移，语法不支持，实际编译失败均 OPEN。不宣称宿主动态库/其他 sysroot 完整可移植性。

每个数学上到达的表达式整数子节点进一步经共同 i32 checker 核 `[-2147483648,2147483647]`。`(x + 2i32) - 1i32` 的最终结果回到范围并不能抵销到达的中间溢出义务；未选 `if`/短路分支不核内容，未用 let 仍先核初始化；超域输入保留 OPEN。每个完整点保留条件 `widthChecksRef` 和 relationRef；OPEN 没有完成钟、返回、journal 或实际 panic/wrap 证据。`actualRuntime` 仍为 `UNKNOWN`。Rust 编译配置仅用于本窄合同，实际外部应用、真实调用者、一般程序行为都未获证明。
