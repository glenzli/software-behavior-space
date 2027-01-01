# 阶段84 预冻结设计 · 真实 Clang AST 到有限 normalized typed statement

本设计及两个独立 TU 的源码先于任何 AST capture 固定。当前没有运行 Clang、没有 AST bytes、没有实际源码资格；本文件只明确预期准入形状、证据来源、编译器和解释器接口，以及失败条件。Stage82 exact11 commit95e7a9b，SUBSET 9d05a87e184034dde426faf6b33e4dc14dbd23a5d63aa52d57366439088efb32，statements.mjs3d02aa3112349b9c2e277c358155238cecd9b5629c2c4f19720014c2a69457a7，Stage82 proof7f8932f45ed2230546940227dc9f75f6b16af4c833bd83863f179134a193d134。旧 owners/receipts 不变；不改真实 Wave source 或原 typed AST checker。

## 1. 分三个证据义务，先完成同一窄范围的第一项

A. Capture: 两个完全独立、可复验 source units（inline.cpp/cached.cpp），同一新 fixture class spelling 在**不同 TU**，不是现实程序中同一个 physical owner。只有 standard library includes、exact uint32 width static_assert、空 payload struct、两个 owner fields、一个 ordinary bool method，没有 main、应用依赖、caller、执行探针。使用固定实际 Clang C++20、真实 raw JSON AST capture，独立 source SHA + AST raw SHA + exact compiler invocation provenance。type/AST capture 是真正源码解析，不是 hand-written AST，但仍只给 syntax+typed binding，不证明任何实际方法执行、外部库 body、caller/lifetime/alias/调度成功。

B. Lowering: 已绑定 A 的 bytes/archive，通过独立窄的 typed AST 形状与完整语句结构、typed direct receiver/field/local declaration identity、source bytes span/role provenance，构造 Stage82 支持的 **normalized syntax skeleton**。它不接收 old outcome counts/actual roleMap、不知道 inline/cached 预期结果、不根据 fixture file 名选择 statement list。未知语法/typed binding/field/resource/AST source span 拒绝（OPEN 未获证），不能把不认识节点略过或降为 identity。输出只给被检查的 AST instruction/primitive role/lexical def-use/control roster，外部方法仅 surface-bound。

C. Conditional math interpretation: 独立提供明确的 synthetic retained-owner/whole-projected-frame/normal primitive response/caller reset/seam 条件（正是 Stage82 所声明的数学假设，不由 typed AST 自动颁发）。只有显式将该合同绑定 B 的 exact digest 后，才附加 Stage82 normalized fixture 要求的 ASSUMED_INDEPENDENT_SYNTHETIC_CONTRACT 和 synthetic sourceFixture/scope/owner/epoch/location refs。其 conditional response formula由同一个 Stage82 statement SSA engine 推导；不存在此合同的 raw syntax 不产生完整 response/clock。新 AST-backed fixture identity 不重用真实 Wave 或原手写 synthetic fixture 的 point/row/epoch。最终可以独立用 Stage82 oracle 对齐旧 carrier *输入值模板*；这只是新 synthetic conditional proof 的数学校准，没有新实际行、真实 initialized reachability 或 current Wave source 资格。实际 R−空，R+OPEN。

## 2. 捕获计划（仅在 parent 明确独立 slot 后）

候选工具是历史已用的 Apple Clang (原档案 Apple clang 21.0.0 clang-2100.3.34.2, target arm64-apple-darwin27.0.0)，实际当前版本/绝对路径/二进制 hash/resource-dir/target 需要现场记录，不假定不变。每个 TU 独立 -fsyntax-only AST extraction，不生成/链接目标程序，不执行源码。计划命令（具体 source absolute path 和 depfile均为私有工作目录）：

    clang++ -std=c++20 -x c++ -fsyntax-only -fno-color-diagnostics \
      -Xclang -ast-dump=json \
      -Xclang -ast-dump-filter=SbsTypedStatementFixture \
      -MD -MF PRIVATE_DEPS -MT sbs-synthetic-ast \
      PRIVATE_FIXTURE.cpp

只两个编译器 syntax extraction 顺序执行，目标预算每 TU 15s（真实 toolchain可因 SDK/header parsing 超出而安全终止，不临时扩大范围）；stdout 重定向私有独立文件避免 stdout内存增长，raw AST≤4MiB，diagnostics≤256KiB，depfile≤512KiB，实际无 object/executable。成功 exit 和 source width static_assert 是本次 capture target 的 u32 数值宽度证据，不是实际 source runtime。记录 compiler path/version/SHA/target/resource dir、exact argv、cwd、stdout raw SHA、stderr SHA、depfile SHA、完整 source raw SHA、include dependencies path+byte digest（-MD 包含 system headers，而非仅本地源）。拒绝无法解析的依赖转义或非预期 source includes；若该工具组合不产出 depfile 或 capture失败，则保留明确未完善 provenance，不自动重复或降低标准。编译器二进制/Clang parser/stdlib typed declarations 是信任基础；档案绑定只证明实际 capture 的 typed syntax，不证明类型工具自身正确或标准库 body 的实际运行。不能因当前源码字节相等从本新 synthetic capture 推出真实 Wave qualification。

## 3. 预期 AST 有限语法判据（未见本次实际 AST，不能宣称已通过）

直接复用已有 src/behavior/clang.mjs 的 declarations(raw JSON sequence) 和 src/qualified_cut/admission.mjs 的 span(bytes,file,start,end)；不另造 Clang JSON parser、不调用现有 generic lower 或 source owner。实际 filtered capture 可能有多个 matching decl roots；仅允许一个完整 CXXRecordDecl root 签名 SbsTypedStatementFixture，不能混入同名竞争定义。compiler-generated implicit special members/implicit class decl 只作外部于本方法语义边界的排除证据，不执行/假定 ctor/dtor。若 raw shape 不符预先限定规则，记录具体实际 AST 差异并暂停；如需增加可合法 semantics 的 cast/type shape，须另行评审、版本化该规则，不因结果可预期放宽。

### Owner / method / field

- root 完整 CXXRecordDecl，no bases，no template，目标 exact named ordinary direct method collectRetired，其 return type bool ()、direct nonstatic nonvirtual/non-overload/no parameters/no variadic/coroutine、唯一 CompoundStmt body、无额外可执行 method child。同名声明冲突、不具备独立 definition、动态 call resolution 拒绝。只忽略明确无执行意义的 implicit declarations/attributes；本源没有手写 attr。完整 source root loc.file 需匹配 capture 的 source absolute path，source logical name通过 source SHA重绑定。
- exactly two direct FieldDecl roles (uint32 readers_, ordered retired_ vector)。实际 field type spelling期望 std::atomic<unsigned int> 和 std::vector<std::shared_ptr<SbsStatementPayload>>，canonical/desugared 类型与已知同值本地 alias须独立证实；两个 raw field IDs不同。默认初始化器/implicit ctor 不纳入本方法；不能从源码 static_assert 或 field init 推出实际 initialized carrier。从 field declaration source bytes anchor建立稳定 location-role ref。
- typed primitive receiver MemberExpr 对字段是 arrow，referencedMemberDecl ID 必须等于当前 root 内独立匹配的 FieldDecl.id，name/type一致，唯一 CXXThisExpr，implicit true，type SbsTypedStatementFixture *；method MemberExpr 是 dot，bound member function type、非空 referencedMemberDecl identity、唯一 receiver child。typed call identity 在同一 raw capture内绑定，compiler process pointer ID不跨 capture持久化。method referenced declaration body 常不在 filtered dump；不假称完整 DefId/body qualification，只具此确切 typed signature+receiver+role surface绑定。
- 旧已验 Wave load 的 receiver adapter 是 UncheckedDerivedToBase 到 const std::__atomic_base<unsigned int, false>（旧 Apple Clang archive）；本次预期相同固定工具链的对应 exact shape，且一层 cast child就是 direct this.readers_。clear receiver无 adapter，void、zero args；empty receiver是 NoOp const qualification cast 到 const std::vector<std::shared_ptr<SbsStatementPayload>>，bool、zero args。拒绝 generic extra implicit wrappers、CXXOperatorCallExpr、user-defined conversions、任意 pointer indirection、property alias 或未检验 desugared canonical type。标准库可能因版本改变拼写/额外 cast；不得只用正则末尾方法名猜测。
- LoadSC 唯一参数：ImplicitCastExpr(kind=LValueToRValue,type=std::memory_order)→DeclRefExpr referencing VarDecl(memory_order_seq_cst, const std::memory_order), exact spelling span std::memory_order_seq_cst，如原已验 capture；若实际语义等价但不同 enum/alias AST typed shape，需要独立审批支持，不以“看起来是 seq_cst”默认。return type unsigned int (u32 由 source width static_assert 和 success capture给定)。其余原语仅 exact zero args。若同 primitive多次出现，使用相同 typed declaration binding；不同 primitive IDs 不相混。源 marker还核对实际 member/call/field/arg的字节 span，不以自报 role 代替 AST。

### Immutable local, use, guard, statement

- CompoundStmt.inner 全部顶层声明/if/return按原 AST order遍历，不按结果或特定例名分支；只有 at most one IfStmt，所有其他 statement在 Stage82 frozen grammar。每个 DeclStmt 恰一个 VarDecl，ordinary local const unsigned int 或 const bool，非 static/thread_local/volatile/reference/array/initializer-list/attributes/nontrivial destructor。VarDecl有唯一 raw id、合法 identifier name、唯一直接初始化 RHS expression；init为普通 assignment/direct scalar init 需实测确认（预期 c）。以声明的完整 physical source span/name loc稳定定义 binderRef，不用字串名作为身份。先 lower RHS using only prior declarations，再登记 identity。local variable spelling 可以是任何 admitted identifier；以 AST typed def-use 证据核对 source tokens，不硬编码 r/wasEmpty。必须覆盖所有声明/赋值；非 const、任意 alias、未支持 AST cleanup 或赋值拒绝。
- U32/Bool expression只接受已独立 typed primitive call 或单层 ImplicitCastExpr LValueToRValue(typed unqualified unsigned int/bool)→DeclRefExpr(lvalue, exact const builtin type, referencedDecl.kind VarDecl, id 对应已定义同类型 local, name/type与 declaration 一致)。不存在 old spelling match、前向引用、从 field/namespace/global取值、qualified reference 或多余 cast。DeclRefExpr 仅一个确切 source identifier token。Normalized site是 Use，binderRef引用独立声明，不产生额外 primitive load/empty。直接 primitive表达式的 site 由真实 source offset定位，类型及 receiver已独立检查。
- IfStmt无 hasElse/hasInit/hasVar，children恰 condition+single Clear expression（可显式 singleton CompoundStmt wrapper，检查完整内子结构）。condition是 builtin BinaryOperator opcode == type bool，left已资格 u32 expression，right exactly ImplicitCastExpr IntegralCast unsigned int→one IntegerLiteral value 0 type int，source '0'，不允许其它常量或用户重载。guard使用已计算左值 SSA，不根据命令 count 直接猜分支。完整 syntactic roster含true/false branch，即使某有限参数域空。Clear expression必须来自当下 then source，非逻辑假定 append。
- 唯一最后 ReturnStmt，一个 bool expression；可 direct ReadEmpty 或 exact earlier immutable bool Use； no early exit、cleanup、exception、other statement/conversion. 逐一检查实际 children，任何未核对的 executable child 拒绝。Scoped local const scalar 自身无 owning cleanup，但此仅 narrow syntax/standard language condition；外部 primitive normal response/no cleanup需独立 C。

### Physical byte range / identity

所有有语义作用的节点均检查 range.begin/end physical offsets/tokLen（禁止 macro expansion/spelling location、include-origin executable child）；若 loc/file 明示，需要同 capture source，省略文件名仅允许在同 root/method 物理区间内。span bounds 在 parent executable method/body 内，AST child source range 及 statement list source order相容，根声明/member spans 独立完整。允许不同AST角色共享同字节 span（如 cast/ref），不得由 span 相同消去角色。通过完整 typed archive/producer pin防止凭删节点伪造全体源码覆盖；内部 matcher 的 structural mutation测试不是实际 capture authority。raw AST pointer IDs only during this parse；stable site=synthetic/<source SHA>/<role>-<start>-<end>-<occurrence ordinal>, declaration binderRef 使用实际 declaration anchor role；不同角色/occurrence唯一。Raw capture hash与稳定 normalized source identity 分开，避免因单纯 AST process ID 改写跨作用域误认物理身份。保留 index: normalized site→{source span SHA/ref, actual AST kind/type/role, typed receiver binding/def-use declaration spanRef, captureRef}，不在稳定证据导出 raw pointer IDs。

## 4. 降到 Stage82 normalized grammar，不混 source authority 与 primitive semantics

生成仅 structure/types/syntax site的 skeleton，例如 PrimitiveRead(LoadSC, u32, readerCount, sourceSite, exact typed receiver/order anchor), Declare(type, unique binderRef, initializer), Use(type, unique binderRef), If(EqualTypedZero(operand), then ClearOrdered), Return(BoolExpr)。skeleton 中不得自动发 normalPrimitiveResponse/whole-frame/caller clock。真实 Clang AST provenance certificate 独立记录 complete typed syntax roster与全定义使能条件，不声明 source actual rows或外部库 true response。后续仅在固定独立 synthetic math premise contract 下 attach Stage82 当前 schema 的 receiverRole SAME_DECLARED_OWNER 与 ASSUMED_INDEPENDENT_SYNTHETIC_CONTRACT、fixtureName+full source SHA、new normalized sourceRef/scope/owner/epoch/location(pattern)、callerAST ABSENT、实际 UNKNOWN。原 Stage82 fixed fixture bind 与 interpreter 无需修改；若不能以新 normalized scope 法合法接入，显式保留缺边界，不假冒原 fixed source receipt。

生成 complete source roster 后才能由 Stage82 独立 interpretation 产生 term/branch/event/roleMap 与旧 carrier输入校准。旧 mathematical expected oracle 不参与 AST lowering，不选择 body shapes/words，不产生原 source rows。条件 clock来自 separately declared reset/collect complete, 不来自 AST capture 或内嵌 fixture++编译可运行结论。

## 5. 预注册的复验/test形状（无工具执行至 parent grant）

Positive proof：两个固定 raw AST captures 独立 parse并通过同一 generic bounded AST matcher，只选择新 owner/method；不按 inline.cpp/cached.cpp 文件名决定 statement list。预期旧 inline normalized AST顶层 If,Return 实际 two statements，缓存版两个 immutable Declare、If、Return actual four；cache local binder resolvable，old read-empty实际在 Return，而 variant read-empty实际在前置 initializer。完整实际 Source AST site ledger distinct、source spans/role+definition provenance明确。把生成 normalized math fixture与 Stage82 frozen interpreter结合，再独立对照 original oracle的 terminal/frame/event/return + goal数学预期，显示不是手写 normalized结果。这里应发布 capture/typed-syntax qualification 与 conditional interpretation 两份可分开复验的证据，绝不当新真实 source owner。若仅捕获通过但 typed shape/lowering不通过，不假称已完成该链路。

Structural negatives, isolated memory only（不重新编译、不运行 mutant source、不签发新 capture）：
- 同名/同类型但不同 local VarDecl referencedDecl.id，错误 binder、later declaration Use、const → volatile/ref/mutable、unused extra executable child、unknown statement、缺 initializer、multiple DeclStmt vars；应在 typed/structure predicate 失败。
- 原 field ID换为另一个 owner field、更改 CXXThisExpr/receiver type/cast/arity、memory_order relaxed 或 order declaration identity不符、typed zero错误；即使宏观 source shape类似也拒绝。
- raw AST reorder/removal对应旧 source spans与实际 body byte order不符，AST source pin改变或 capture metadata mismatch时 public fixed intake拒绝。自封印 candidate不能冒充真实 capture；测试内部 matcher的真实 AST变异无 capture authority。
- Positive process-local identity control：在完整 raw AST 副本中一致重命名所有相关 Decl/Field/Member referenced pointer IDs（不改变其关系/typed/source span），内部 normalized structure/provenance应相同；capture receipt仍不同/raw bytes exact pin仍拒绝把变异当原档案。这证明规范化身份来自绑定关系及 bytes/span/role，不靠旧 AST pointer常量。
- Positive legal novel order来自独立 cached.cpp真实 capture；同旧源码形状的 helper hardcoding或要求 old If,Return-only recognizer通过应不支持该变体，因此本实现要处理 typed local declaration/use by structure。不能只证明原 checker拒绝 variant而给另一个 hand-coded answer。
- 缺少独立 primitive normal/complete projected frame premise，例如 clear未知，不因 AST typed syntax获证、缓存 bool可读，就给 complete response；源 syntax与解释资格分离。所有实际 source/run authority明确未知。

目前仅两个私有 source 文件、预冻结 contract及其 hash；无 Clang、无当前 app、无实际 source/row、无 shared write。
