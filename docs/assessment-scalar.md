# 普通有限整数/布尔函数的来源资格

`scripts/sbs_current.py scalar` 是明确选择的新静态合同；不改变原 Python 方向映射、TypeScript 工具分类等已验收 provider 的身份、请求、报告和复验入口，不注册任意源码为这些 provider。

## 输入与复验

调用者给定工作区、工作区内的普通 `.py`、`.ts`、`.cpp` 或 `.rs` 文件及其 SHA-256、入口名、有限的有序命名输入点和独立的返回类型。工作区和文件是显式数据输入，不执行文件或导入应用；不同语言分别保留来源、作用域及解析器证据。

```json
{"format":"sbs.scalar-call-request/1","source":{"language":"Python","file":"example.py","sha256":"<实际文件SHA256>"},"entry":"adjust","caller":{"id":"small-check","contract":"ISOLATED_PYTHON_EXACT_BUILTIN_SAFE_SCALARS_V1","params":[{"name":"x","type":"int"}],"returnType":"int","points":[{"x":-2},{"x":0},{"x":2}]}}
```

例如 `example.py` 可以只有以下函数：

```python
def adjust(x: int) -> int:
    u = x - 1
    v = u + 2 if u < 0 else u - 2
    return v + 1
```

同样语法族的 TypeScript 合同为 `ISOLATED_ES2022_PRIMITIVE_SAFE_SCALARS_V1`，`source.language` 为 `TypeScript`，文件后缀 `.ts`，调用时额外指定 `--typescript-parser /absolute/path/to/typescript.js`。仅接受已审核的 TypeScript 6.0.3 解析器字节（SHA-256 `569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39`），无应用依赖搜索或回退；缺失或不符时保留 OPEN。Python 使用同一已审核 CPython 3.14.2 AST 配置，不执行源文件。

C++ / Rust 保留各自不同的有限资格合同、编译器身份和语法边界，只共享独立需求消费流程。C++ 使用 `source.language: "C++"`、`.cpp`、`ISOLATED_CPP20_CANONICAL_I32_BOOL_V1`；Rust 使用 `source.language: "Rust"`、`.rs`、`ISOLATED_RUST2024_CLOSED_I32_BOOL_V1`。每个步骤使用 `--source-compiler /absolute/path/to/pinned/compiler`（明确 C++ 固定 Clang 或 Rust 固定 stable rustc，分别见 [C++ 合同](assessment-cpp-scalar.md) 和 [Rust 合同](assessment-rust-scalar.md)）；它不是原 `--typescript-parser` 的别名，不得混用。没有符合固定工具身份的编译器时仍为 OPEN，不会搜索其他编译器。C++ 使用真实 typed AST；Rust 使用完整闭源语法/局部类型绑定及同源真实编译接受，MIR 只是旁证，不是逐源码节点 typed AST。两者均不链接或执行函数。

以下为同一入口的三个步骤；第二个 JSON 包含原 `qualificationRequest` 及 1–8 条不同的既有 `sbs.assessment-completion-requirement/1` 独立需求，格式为 `sbs.scalar-assessment-request/1`。如检查返回值是否属于预期表，使用现有 `contains`、`array`、`read params` 与 `read outcome` 谓词，不需要新监视器。默认输出 canonical JSON。

```sh
python3 -B scripts/sbs_current.py scalar qualify --workspace WORKSPACE --source-request Q.json > qualification.json
python3 -B scripts/sbs_current.py scalar assess --workspace WORKSPACE --request REQUEST.json --qualification qualification.json --proof > proof.json
python3 -B scripts/sbs_current.py scalar verify --workspace WORKSPACE --request REQUEST.json --qualification qualification.json --proof proof.json
```

## 资格边界与结果

- 作用域为一次孤立的、声明条件下的函数完成。源码须含一个普通函数声明。输入是 1–4 个带名字、确切类型 `int`/`bool` 的参数，1–64 个不同的有限输入点。输入是 JSON 整数且在 `[-9007199254740991, 9007199254740991]` 内或布尔值；不同类型不互相转换。Python 使用 exact builtin int/bool，TS 使用 JavaScript primitive Number/boolean。排除浮点表示、负零、隐式转换、任意外部调用等。
- 共享递归降低规则依据 AST 节点及源字节区间，而非函数名字或已知公式。仅接受类型正确的整数加减、整数大小比较、同类型相等/不等（TS 严格相等）、布尔短路及非运算、条件表达式；最多4个顺序的 fresh 单次局部绑定，显式 return 或终结条件分支。拒绝重绑定、缺失终结或未知语法；整个语法族外的源码均 OPEN。
- 共同标量 IR 及 `src/compile/ir.mjs` 的 `infer`、`normalizeIR`、`executeIR` 是类型与数值判定的唯一内核。每个到达的局部绑定即使未被使用也先独立求值；终结条件只选到达的分支，IR 保持表达式短路。到达的中间整数越出安全范围即该点 OPEN；不是实际异常、拒绝或溢出回绕的证据，即便随后数学上的结果能够回到安全范围也不例外。未到达表达式不产生该义务。来源日志只记录参数绑定、局部绑定、终结条件和完成出口，不声称是细粒度运行痕迹。 C++ / Rust 另对每个到达整数原表达式核 `[-2147483648,2147483647]`，独立保留 `conditionalWidthChecks` / `widthChecksRef`；不在 i32 域的声明点不截断或过滤，OPEN。完整终结语法名册与有限点的完成名册分别记录；未出现的返回点不等于全局不可达。
- 现有 `roster.assess`/monitor 负责每条独立需求的 SAT/UNSAT/UNKNOWN 及逐点分类。已资格化的反例只证伪本声明域；任何未决点均阻止全域 SAT。OPEN 无完成钟、无返回值、无完成见证。格式 `sbs.scalar-assessment-report/1` 复用当前 batch 报告字段生成器，另用 `currentReplayChecked` 区分本次复验与初次出具。原 Markdown 展示和维护入口尚不消费这个新来源类型。
- 每次 assess/verify 从实际请求和当前原始字节重新生成资格收据并与提供的收据完全比较，检查工具身份与工作区绑定；证明自封口不能代替独立重建。 C++、Rust 收据分别是 `sbs.cpp-scalar-qualification/1`、`sbs.rust-scalar-qualification/1`，不能彼此代替，proof 完整保存原 `sourceQualification` 和未经需求过滤的 `qualifiedRoster`，包括宽度义务及 Rust 的 MIR/局部绑定旁证。报告新增两语言的 `sourceLanguage`、`sourceQualificationFormat`、`sourceEvidenceRequired`、`callerAuthority`、`integerDomain`、`widthRule`、`sourceSyntaxQualified`；所需证据类型不等于已获取资格。重建不精确相同、超出现有文档或时间预算时拒绝，而非删减证据字段。原 Python/TS 普通合同的报告字段和语义不变；共同 owner /消费代码的新字节意味着旧证明须在其原 Git 基线复验，不能悄悄以新哈希重认证。源码漂移、错误文件身份、非法请求及证明不匹配退出2（UNKNOWN）。不提供跨事务复用、实际程序执行、真实应用可达性、跨调用行为、实时探针或发布保证。`actualRuntime` 永远为 `UNKNOWN`。本工具仅为有限纯函数的条件静态结果。
