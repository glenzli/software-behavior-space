# 独立可变顺序的 typed scalar/ordered primitive statement subset V1（试验前合同）

本文件先固定可接受语法及 primitive 解释规则，然后才核对正例候选或具体预期结果。目标是检验 Stage80 目前的符号推导是否可超越一个固定方法体形状；不是扩大 C++ 全语言或真实 Wave 资格。Stage80 exact manifest28ac0a84d036d0e174680f6bb6b680b42d71cb6f6b39062596973b3823f94e92, tape.mjs2bb23451f9549bd8fd75f70f068c9448f6eb2eb33c1e2b74608306d3559bfec7, wave.mjs1278cfb93e9e80734900a2e3e0b661f782aa3859c0f3627e4871b00bdb6abbd9, proof2b5c4d2efacce7ba17bce762a45f5af946d5b07f1becd0b788faa407ef012d3e. Stage81 目标读出实现仍待正式封存，试验实施时另行固定其 admitted role and proof implementation，不能事后调整生成结果以通过 monitors。

## A. 来源资格与规范化 statement 语法

新 fixture 明确独立 identity，旧 Stage72/80 原 source row/anchors/scope、actual history 与新候选永不混同。来源 ledger 仍须是未筛选的 AST/control/response roster，而非用户随意传入的 op array。**首轮只允许独立合成的规范化 typed statement fixture/原语合同测试**，不声称已生成/核验真实 C++ typed AST。若后续获准实际 source AST 检验，应由已有 AST parser 读独立保存的真实 typed archive、精确 source bytes/span/qualification pins、重新检查 typed binder/primitive site typed declaration/ref/cast，建立新的 source authority。不得将合成 AST、源文本或改写的旧 AST ID 当作此新 C++ typed/source 资格。当前不执行、编译或触碰真实 app。

选定 ordinary direct owner method returning builtin bool，no parameters/overload/dynamic dispatch，原声明投影中的 same typed this.owner fields（uint32 SeqCst readers_, ordered vector retired_, distinct field binding）及条件 retained fixture 已经明确。在新 fixture 显式供应同样的**数学前提**和完整 primitive normal-response authority（不是复制旧实际资格）：same owner/lifetime/epoch, no interference/reentry, retained distinct A/B control blocks/no last-owner destruction or exceptional cleanup, standard operations with sufficient resource; no other external effects. Old reset/input carrier templates可用于数学校准，但新 synthetic source scope 必须单独声明其 conditional reset→method seam，总钟2只有该 seam及完整 primitive normal response 都给定。无 same app/current/runtime/initialized reachability 结论。

固定有限语法：

    Body ::= Decl* [ If ] Decl* Return
    Decl ::= const u32 LocalId = U32 | const bool LocalId = Bool
    U32  ::= QualifiedLoadSC | UseU32(LocalId)
    Bool ::= QualifiedReadEmpty | UseBool(LocalId)
    If ::= if (U32 == TypedZero) ClearStmt
    ClearStmt ::= QualifiedClearOrdered | { QualifiedClearOrdered ; }
    Return ::= return Bool

其中 at most one if，允许完全没有 if；如果有，no else/init/condition-var，顺序本身由独立 source ledger 决定，then branch 的 clear 是语法准入的实际 site（未来更多 statement/branch另扩）。整个 body 唯一 final return，不允许其他执行 body 语法，至少支持原 inline load/guard/clear/post-empty return 与普通 scalar const local declare-before-use。无外部调用、argv、pointer/alias/reference binding/address取值、volatile、mutable assignment、异常、loop、conditional/ternary、nontrivial destructor、lambda、short-circuit side effect、overloaded comparison 或 implicit narrowing/coercion。局部 const u32/bool fresh scalar，无别名或析构效果。每个 Use 必须由独立 AST 的本地 VarDecl identity/lexical scope/type/proven initialization 支撑；不得把相同 variable spelling 当作同一 SSA binding。直接表达式也产生 fresh temporary register，规范化 site/occurrence identity 含真实源 span 与 role（synthetic fixture 使用明确 synthetic site IDs）。无需引入 general SSA phi；此最小 subset 局部只在 top-level 定义，branch no local def，符号路径可直接双分保留各自 store。If left operand是纯已证 primitive load 或 immutable u32 local；TypedZero 是独立审核 builtin u32 zero, no overloaded operator。精确合法 const unsigned int / const bool 类型，初版不要求所有 typedef/auto cast；真实 typed capture 中仅接受已核验相应 AST type+LValueToRValue/direct call、typed zero integral cast、单 VarDecl initializer。所有未知子项或 cleanup/normal response不闭合则整个相关 response OPEN，不能以不认识的语法作 identity。

## B. 公用 primitive/SSA 语义（不看具体 fixture 或需求）

依 Stage80 已固定 catalogue，输入 symbolic store σ=(readerCount=N,retiredVector=V,other declared fields)，SSA environment ρ 记录 typed immutable terms；Qualified context c 持有 owner/epoch/location/resource/frame and authority refs。各 primitive 使用独立 syntactic binding 与合同，有限 token grammar只需已有 typed sub/eq/not/isEmpty/orderedInput/orderedEmpty 和局部 refs。

1. **QualifiedLoadSC**：读取当前 σ.readerCount，生成 fresh u32 SSA value；同 scope serial/no interference 下这等于当前 count term。记录读取源 site、typed member binding、location/resource qualifier、SSA register/value。不是从某个早先 count 推定 future load。
2. **QualifiedReadEmpty**：读取当前 σ.retiredVector，fresh bool SSA = IsEmpty(当前 V term)，记录当时 vector term 与 bool、exact typed method/same owner。可在 guard 前、分支后、或 return expression 中出现，无 guard 已求的先决条件；其正常/完整响应由原独立 primitive 合同，不由位置决定。
3. **Decl/Use**：声明初始化先求 RHS primitive 或已定义同 type immutable local，再绑定 fresh declared register（可记录 provenance copy）；Use 从已建立绑定读取该 term，不再调用原 primitive 或重新读当前持久 store。SSA provenance ledger 记录绑定/使用时序与定义 site；无新的持久 effects 或外层 clock。
4. **Guard**：先求 U32 expression（若 direct Load 就依第1步产生一次读），再用该已定义 u32 term = typed0，生成两个互斥穷尽 syntactic path guards。记录 guard source/operand register/value、在事件顺序中先于任一进入 branch；不重新读原 memory。即使某分支在独立有限 domain 空，也保留结构 roster。then body 仅在 guard true 分支进入，false 不执行 clear；此约束来自 statement tree，不由某个 app-specific count formula/observer决定。
5. **QualifiedClearOrdered**：执行时将当前 σ.retiredVector 置 EmptyOrdered，记录完整 WRITE expression（原向量 term 与新 Empty）即使旧值已空。解释器不从 guard/value optimization 删除合法 occurrence；合法 source normal response authority 已证则 σ preserve 其他 declared frame。此原语自身不需要“某变量叫 r0”或“之前 ReadEmpty 尚未执行”；branch activation 来自独立 roster。
6. **Return**：先求 Bool expression；若 local Use 返回先前保存的 SSA term，若 direct Empty read 当前 store则第2步。记录 final typed bool result 与 exact source exit/binding，唯一外层 method completion clock1。不能在未知 external response/cleanup 之前签发 normal return。local declarations/bind/use/guard 为额外 control/SSA provenance，不擅自计作旧 source primitive event clock。

源语义对所有 admitted statement 由此有限规则唯一决定：按 source ordered statement 递推当前 store 和 SSA environment，仅 guard 对完整路径有两叉；事件 tape 包含原 source operation order；两条路径分别用 guard 和 negation，分别完整 exit 或 OPEN。普通本地 const persistent may-write为空、qualified writes 为 clear 等；只在独立 complete projected frame 与 normal response premise 下保证 other port不变。当前精度只支持声明投影，不等于物理 footprint，未知可保留 qualified prefix 并停止，R−不能伪造整体完成，R+OPEN。若未知 clear response/footprint，则不能凭前已缓存 bool 或 endpoint推断 normal return；已资格 reset 完成钟1可独立保留，collect completion null。

## C. 最小独立接入和正反校准准则

Stage80 原 fixed recognizer exact IfStmt,ReturnStmt 无需改，也应继续拒绝不同 AST/bytes。其 nested methodCall typed recognizer 当前非导出；独立新 fixture 真实 syntax qualification如未来实施可只复用 existing archived AST parser+span、原 typed primitive site predicates/rules（需要新的窄入口而不是改单个旧函数或复制完整 C++ frontend）。前端负责**完整 ordered statement/def-use/control and primitive binding roster**，解释器只消费已验证 normalized roster，不自行推断源码身份。原 source contract P、AST qualification A、generated symbolic G、独立 goal Q 分层；Stage80 旧 pin 不变。初期可给两份独立手写 synthetic normalized typed statement fixtures，site IDs明确，先冻结上述规范，实现通用有限术语 interpreter，再让独立另一方供应合法新 statement fixture和独立 expected result；旧原语含义与 admission规则不可为目标输出修改。必须跑 positive changed semantics，而不只是旧 shape 被拒绝；也应保留不合法 receiver/type/def-use/unqualified response/unknown operations的拒绝或 OPEN。新的 source identity、pointRef/rowRef 与旧 archived Wave 不得相同，即使最终值相同。若比较针对旧252×2 carrier，只是参数化 mathematical test context 与 old data alignment，别声称新 source actual rows or old initialized witnesses。

Stage80 固定 term evaluator 可以复用独立数学 term evaluation，切勿把 tape.interpret 原 r0/r1/guarded boolean 的旧 fixture-shape restrictions 当作此新 general statement subset；新版本以动态 fresh SSA key/explicit def-use 和 branch path 状态导出同一 primitive/store/goal term接口，非另一通用求解器。生成脚本在看 fixture 结果之前进行 source terms/paths derivation，再用独立 oracle 对照，不能根据 old row return拟合公式。旧语法可导出原 Stage80 roleMap，实际 novel ordering 得新的 generated roleMap/guard/result/event evidence；把它输入 Stage81 的同一 goal role evaluator（具体新 owner 扩展须明确 fixture/provider，不允许假冒当前 fixed Stage72/80 source check）。不改旧 proof pinned files，若 Stage81 不支持新 fixture，应明确接入边界而非静默取旧 _values。

本文件无实际 source checker、无 C++ parser/compiler/native app运行、无共享写入、无新 runtime/source row；全部新增结论须限定独立声明的 synthetic conditional semantics 除非将来有独立真实 typed/source authority。
