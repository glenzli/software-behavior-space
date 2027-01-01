# 两个真实合成 Clang typed AST → 有限 statement grammar（阶段85）

阶段82 已从独立手写 normalized statement 关系证明：相同原语和参数，先缓存 empty 再 clear 会改变 return，即使完整末状态不变。本期补上一段真实 typed AST 到既有 grammar 的机械路径，**只在两个独立最小合成 C++ TU 中**。真实 Wave/Paint/Shadow 源、原当前 source owners、Stage82/84 证书、caller/actual runtime/实际新行不改变。不是通用 C++ frontend 或真实业务 source/response qualification。

## 三段证据分开

1. [预冻结范围](../experiments/clang-statement/archive/BOUNDARY.md) 和两个 synthetic source files 先于捕获固定。源为普通独立 direct bool 方法、unsigned int atomic count 与 ordered vector<shared_ptr<synthetic payload>> 两字段，且 static_assert uint32 位宽；无 main/caller。实际 Apple Clang 21.0.0 在明确独立 slot 对两 TU 顺序做 -fsyntax-only + filtered JSON AST dump；没有链接、object、执行应用或当前 Wave 源。首次未显式 SDK 失败，未接受残缺 AST；独立授权的第二次修复显式 SDK/stdlib include 参数，原两源码及前置约束逐字节不变。成功档案保留两 raw AST/source/argv/depfile/zero diagnostics、compiler binary/version/target/resourceDir 及实际 captured header byte digests。header digests 是 capture 后观测，而非 toolchain 快照锁。日常 proof check不再调用 Clang或重新获取系统 header；只核对已经固定的真实 capture evidence。
2. [窄 AST lowerer](../src/primitive_effect/clang_statement_frontend.mjs) 复用原 declarations parser 和 physical span helper。核对独立 owner class/root/direct method、完整 statement tree、typed field IDs/direct implicit this/member receiver/cast/argument/standard SeqCst declaration role，以及 single const scalar VarDecl initializer、lexically earlier declared typed local DeclRefExpr 与 LValueToRValue、builtin typed zero guard、清除分支和唯一最后 bool return。使用源节点 actual order，不按 fixture 文件名/期望结果或局部变量名字硬编码。Raw Clang pointer IDs 只在本次 parse中绑定，stable normalized site/binder及 source anchor由本源码 SHA、physical byte range/role/occurrence生成。Preserve typed receiver/def-use declaration anchor refs；未经验证的 executable child、reference/alias/mutable/volatile/异常 cleanup、wrong receiver/cast/identity 或 stale source capture均拒绝。完全完整的这两份 typed syntax roster不意味外部 library bodies、normal response、lifetime/frame、caller 或实际执行已资格化。
3. [分开的 conditional effect proof](../src/primitive_effect/clang_statement_certificate.mjs) 在完整 typed syntax后仅通过显式独立 synthetic premise contract 添加 Stage82 primitive/frame/caller 假设。此假设复用旧 synthetic maths，而不是旧真实 source receipt 的结论；两具新 source/scope/owner/epoch/location identities 和新的 normalized statement skeleton，实际 qualifier 为 UNKNOWN。复用 Stage82 generic SSA statement interpreter，按实际 source order生成 guard/post/outcome/ordered events/roleMap。预先保存 Clang AST 的版本与实际语义合同各自有证据，不因可 type-check 就默认 qualified external response。

## 结构和数学复验

inline.cpp 实际语法是两个顶层 statement（If,Return），26个完整 typed/source role ledger entries；cached.cpp 是两 const DeclStmt,If,Return，34个 typed/source role ledger entries。cached 的两个 Use 精确绑定不同已定义 immutable scalar，不重新调用 atomic load 或 empty；这不是原手写 normalized fixture 的重标名。真实 capture 两份31,830/38,668字节 AST，source bytes及 capture SHA不同、916个共同系统 header digests 相等。其 syntax-only proof和 conditional effect proof分别签发。

两份新的 emitted guarded symbolic relations（每份2 path）与既有 Stage82 各自独立 synthetic math theorem 的**转移 term projection**同值：precondition/guard，完整 modeled store，bool RETURN、clear event与primitive ordered payload sequence，方法钟和角色 term。同一显式 hypothetical input scope 下由 term evaluation结构归纳，原352已offer/152 OPEN数学分类及精确 old/new结果可复用；未重跑全部具体模板或 goal monitor、未迁移原 pointRef/actual row/物理地址，不把不同 source 的 source trace IDs混同。新旧 projected final state在全部352条件模板一致，clear104不变，真返回从160变88，72变化，104项 primitive order 调换（其中32返回和 endpoint相同）。仅以 term equality传输原独立 arithmetic calibration，而非用旧 row/outcome拟合解释器。原重复 seam OPEN。

测试直接读取两个实际 capture并通过同一有限 AST lowerer。一致替换 raw process-local Decl/Field/member IDs，内部 typed binding结构和 stable normalized syntaxRef不变；但是 public capture exact raw hash 仍拒绝 edited AST bytes。14项 isolated AST shape/type/binder/receiver/guard/source-order mutation失败，不重新编译 mutant 或声称该变体已获证。此外独立 conditional clear authority 撤回保留 reset prefix1，不能因 cached bool 已存在即伪造完整 collect（clock/outcome null）。

## 纯离线复验（日常不运行 Clang）

    node scripts/clang_statement_fixture.mjs syntax > /tmp/sbs-synthetic-syntax.json
    node scripts/clang_statement_fixture.mjs --check syntax experiments/clang-statement/receipts/syntax-proof.json
    node scripts/clang_statement_fixture.mjs effect > /tmp/sbs-synthetic-effect.json
    node scripts/clang_statement_fixture.mjs --check effect experiments/clang-statement/receipts/effect-proof.json
    node --test test/clang-statement-fixture.test.mjs

仅固定受限归档 bytes 与独立完整重放，不能由用户自报 raw AST/source/term map/response status 进入资格。记录原两 synthetic typed captures是真实 Clang extraction，离线 proof checker compilerInvocations=0/currentSourceVerifierInvocations=0/actualRuntime UNKNOWN；真实 source actor/production caller/initialization/lifecycle/runtime/actual observation remain OPEN。两个证书 newActualRows=0，actual R−为空/R+OPEN。更广 C++ 功能或现存真实 app source需要独立新 admission，不通过本 fixture自动外推。见 [报告](../experiments/clang-statement/REPORT.md)。
