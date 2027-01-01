# C++ 归档源码资格入口：有状态的投影方法边界

[实验报告](../experiments/cpp-qualification/REPORT.md) · [固定调用请求](../experiments/cpp-qualification/request.json) · [复验证书](../experiments/cpp-qualification/receipts/proof.json)。

这个入口与 [Python](python-qualification.md)、[TypeScript](typescript-qualification.md)
一样接收独立调用者的有限输入声明，但来源是**已固定的 C++ 物理 AST 和历史资格**，
而不是任意原始文件的编译器。复用 [第三十八期](state-erasure.md) 的实际源码、AST、
固定串行原件记录与 [第四十二期](qualified-cut.md) 的已资格化 Wave 局部切片，
不修改旧证据或通用 C++ 前端。只核对新的调用请求与旧资格的结合。
此处有前态和后态，区别于无持久状态投影的纯标量函数调用。

## 1. 固定输入和信任基

输入 `source` 同时绑定完整源码文件 SHA-256 与归档 Clang JSON AST 的解压
SHA-256。旧 capture manifest、隔离夹具、stub、源 IR 与历史关系都由旧准入
核验。本次固定 Stage38/42 证书及相关源文件摘要；调用原有 Wave 独立 checker
及 `compileCut` 重建旧六格 scalar IR 和投影前/后态，不重复实现求值器，
也不调用 Rust 检查或原生编译。只读解析旧 Clang 21.0.0 归档文件；不运行
Clang、应用或测试夹具。当前本机源码如变动，不能套用旧 AST。任意新 C/C++
文件、其它入口，未提供新可审查 AST 和语义资格，不在此入口支持范围内。

固定 class 内 `collectRetired` 的 Clang AST 必须是一个 if、其后无条件
return。严格核对物理源码范围（不接受宏展开位置替代）、返回类型和形参个数、
无 else/初始化控制、比较操作与零值的 integral cast、
`readers_.load(std::memory_order_seq_cst)` 的直接 this 原子字段及读取序、
`retired_.clear()` 和 `retired_.empty()` 对同一向量字段的直接接收者链接，
以及其具体的 base/const cast。字段声明 ID 仅在同一归档 AST 内比对，
不持久化编译进程地址。外部标准库成员定义不在这个 AST 里；因此这些
绑定和源语法并**不独立证明 std 库全部语义**。std 操作在本固定夹具的
投影含义来自旧已资格化的切片合同和归档对照，不推广至其他所有者、对象、
control block 或真实线程。固定源码结合明确的旧语义合同才有条件关系。

## 2. 独立 roster 及作用域

若旧有限夹具投影为 `p=(n,b)`，其中 `n ∈ {0,1,2}` 为 reader count，
`b ∈ {0,1}` 为 retired 向量非空位，两条源控制路径分别为：

- `n=0`：SeqCst load、clear、empty、return；后态 `(n,0)`，返回 true。
  即使原本 `b=0`，也保留实际执行的 **clear** 写入，不把它当无事件。
- `n≠0`：SeqCst load、empty、return；后态 `(n,b)`，返回 `¬b`。

这是一个串行方法完成时钟。不是四个/三个环境动作，也不是任何并发 C++
微步定理。双方有序事件 roster 从完整固定 AST 控制形状独立生成，再和
旧 plan 的 guard、退出、事件顺序及源 span 逐一核对，重接旧 scalar IR
生成的具体行。调用请求不能凭需求裁剪或自报分支。即使某个分支在所声明点中
没有成员，仍保留该分支，且不宣称全局不可达。

精确资格限旧一个所有者、两个 reader 槽、最多三次 publish、整方法串行、
外部 A/B 所有者持续保留、稳定指针身份、无最后所有者析构的实际有限夹具
及成功完成时点。并发、任意 vectors/alias、异常/分配失败、物理析构、真实
音频设备均不获证。这不是通过输入整数与非空 bit 就证明全部 C++ 物理状态。
未知字段/其它前态、真实环境/作用域仍 OPEN。

独立请求可声明子集或混入域外点，譬如 readerCount=3。该点是 OPEN，
不是程序拒绝或 false。另一个实际入口 `publish` 即便存在可读的
AST 条件及调用结构，仍缺所有权别名、move、重载、嵌套调用资格；
本入口只保留语法 census，绝不产出语义路径 roster、效果或 RAISE/RETURN。
旧 Stage38 对 `publish` 的独立固定夹具观测不被本入口撤销，亦不给
未翻译的语义补上关系。输入中的 sessionSymbol 只是未获证的标记。

## 3. 关系与历史应分开

与前两种语言资格结构相同，`sourceRef/scopeRef/semanticRef/qualificationRef`
及 `actorRef/actionRef/pointRef/relationRef` 分开计算。旧 Stage42
`sourceRef/scopeRef/actionRef/qualificationRef/cutRef` 及旧行 ref 原样保留
为 lineage，旧 field locationRef 保留确切旧作用域身份；新 caller ID 是分析
标签，不是真实物理身份，不直接赋予跨调用组合资格。新关系不筛需求。
合格点提供 typed `RETURN`、完成边界、有序 journal 及前后态，在此精确
投影点内 `R− = R+ = {relationRef}`。此条件 fixture 不提供任何 RAISE
行；不支持或外部异常情况仍未知。无资格点的 `R^-=[]`、
`Rplus.carrierClosed=false`，after/outcome/exit/journal 为 null。
部分资格的全部外关系保持 OPEN。求值器 `effects:[]` 仅属 scalar IR，
真实抽象的源 journal 独立保留。

252 个旧实际方法 before/after/return 观测已通过旧独立 checker，
按六格投影重接；新证书关联其原 cell digest、数量和旧例证。它们只是
固定原件的历史记录，不能改变新调用的权限或保证，亦不是各个内层操作
的观测时间记录。所有关系及回执 `liveRuntime=UNKNOWN`、
`mayPromoteLive=false`。

## 4. 核验

```bash
node --max-old-space-size=192 scripts/cpp_qualification.mjs --check experiments/cpp-qualification/receipts/proof.json
node --max-old-space-size=192 --test test/cpp-qualification.test.mjs
# request.json 此处为单件调用请求；header 必须与既有归档源码完全一致
node scripts/cpp_qualification.mjs --source request.json exact_header.hpp > proof.json
node scripts/cpp_qualification.mjs --source request.json exact_header.hpp --check proof.json
```

以上仅是归档 AST/有限旧资格的静态 intake。无需任何本机 C++ 编译器，
不是新 Clang AST 的生成方法，也不是 C/C++ 任意代码到 BIL 的全语言译器。
