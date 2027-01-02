# C++20 普通标量来源资格（有限普通合同）

本组件扩展 `src/scalar_qualification/compile.mjs` 的共同语法降低、终结/不可变局部绑定和有限点资格生成逻辑。使用已有 `infer`、`normalizeIR`、`executeIR` 判定值及类型，不新增值求解器，也没有新 public CLI 命令、provider、registry 或历史报告消费入口。经现有 `scalar qualify/assess/verify` 使用同一个独立需求消费端。原 Python / TypeScript `issue` 的输入合同、IR/监视规则和结果字段不变；新 C++ 模块仅在明确调用 `issueCpp` 时加载。由于共同 owner 的字节改变，旧资格/证明的工具身份仍属于原 Git 基线 `1020bd1`，不能以新工具哈希冒充旧证明复验。

## 真实类型证据

`await issueCpp(request, rawBytes, compilerPath)` 是明确离线 API。请求沿用现有 `sbs.scalar-call-request/1` 的有限声明点形状，另要求 `source.language: "C++"`、文件名 `.cpp`、caller.contract `ISOLATED_CPP20_CANONICAL_I32_BOOL_V1`。结果专用格式 `sbs.cpp-scalar-qualification/1`，现有 [普通标量入口](assessment-scalar.md) 使用 `--source-compiler /Library/Developer/CommandLineTools/usr/bin/clang` 逐事务精确重建。只通过既有全声明点需求判定消费，不改变资格范围。不会接受来自调用者的 AST、自封 AST 文件或任意工具。唯一实际编译器路径为 `/Library/Developer/CommandLineTools/usr/bin/clang`（精确 SHA-256 `1590ac950a3d627817d09ade5cb60b2115f17a72182a3141e010b4bcc482a0c9`，不搜索 PATH，也不用系统 shim）。源码必须是无预处理、include、外部调用的有限普通 ASCII 语法。固定目标 `x86_64-unknown-none`、C++20、禁 include 搜索，先核真实预定义 `CHAR_BIT=8`、`sizeof(int)=4`、`INT_MAX=2147483647` 对应宏及编译器版本，再以 `-fsyntax-only -Xclang -ast-dump=json` 从传入的源码字节获取 typed AST，前后核工具字节。只解析/类型检查、不链接且绝不执行函数。证据绑定工具文件字节、明确 argv、目标宏、声明输入及来源字节，不宣称完整宿主动态依赖闭包、真实调用者或其他目标资格。工具缺失、漂移、编译诊断、未见节点均 OPEN。

只接受一个普通 FunctionDecl，1–4 个确切 canonical `int` 或 `bool` 按值参数。顺序的至多4个 `const int`/`const bool` 单次局部赋值（eager），终结 return 或完整 if/else 等终结语法。每个 DeclRefExpr 必须指向同次 typed AST 中当前局部/参数的准确 Clang declaration ID，并核名字、类型和字节区间；临时 ID 不作跨 capture 的持久身份。仅允许同种标量的 LValueToRValue 读取，非数值转换；括号与该读取是等值包装。隐式数值转换、积分提升、引用、指针、调用、其他类型/运算、一切未见语法拒绝。字面量限精确无后缀十进制非负 `int` 及布尔（负输入允许，负运算可用减法）。比较/加减/布尔短路/条件表达式的实际 typed 节点必须和共同 IR 类型一致，不按函数名或算式模板。

## 到达表达式的整数域与证据

共同 native IR 的一般安全整数域不是 C++ i32 域。`reached_i32.mjs` 只负责遍历选中的源表达式节点并加域义务：每次仍由 native IR 推导/返回值，核每个到达整数节点在 `[-2147483648,2147483647]` 内。普通二元表达式核两子节点；`&&`、`||`、`?:` 根据已核 bool 只核到达的条件分支，未用 const 仍执行定义域义务。检查序是纯 AST 数学验证序，不声称 C++ 运行时的操作数求值顺序。该保守检查不为超界推断回绕、异常或实际终止。比如 `(x + 2) - 1` 在 x=2147483646 时最终数学结果仍是 i32，但中间值越界，必须 OPEN。声明点中不在 i32 域的整数也明确 OPEN，而非截断、过滤或转型。

完整点保留共同的返回/独立点/条件来源等字段，并附 `conditionalWidthChecks`（已核原表达式子树的条件数学值、源 anchor、路径/阶段）、`widthChecksRef`，后者绑定完成 relationRef。OPEN 保留数学检查缺口（可见的模型中间值不代表 C++ 实际结果），没有完成钟、返回、journal 或完成见证。条件资格只适用于已声明的独立纯函数输入；`actualRuntime: UNKNOWN`，不扩展任何实际应用行为范围。Rust 类型/溢出配置需要独立可信类型证据，本窄候选不推断。
