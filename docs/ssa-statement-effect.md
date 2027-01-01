# 冻结 primitive 语义后的可变 statement 顺序与局部 SSA（阶段82）

这里是**合成规范化 typed statement 数学实验**，不是新 C++ frontend、真实 typed AST lowering 成功、原 Wave 修改、当前 caller/source 资格或实际运行。旧 Stage58/72/73/76/79/80 proof 和接口不改变。采用同一 Stage80 primitive catalogue/ordered term evaluator，增加按声明发生顺序维护的局部不可变 SSA 和明确控制路径，验证生成关系确实受合法操作顺序影响，而不只是复述旧公式。

## 冻结合同、身份及解释器

[先冻结的子语法](../experiments/ssa-statement/archive/SUBSET.md) 支持一个普通 direct bool 方法体，顶层若干 const builtin u32/bool 单定义（原语 load/empty 或已有同类型 immutable local use），最多一个 no-else/no-init/no-condition-var if（原语或已定义 u32 比较 typed zero，then单 clear），最后一个 bool return（direct empty 或 valid local use）。不支持任意 C++、mutable assignment、alias/reference/address/volatile、nontrivial local/cleanup、动态/未知调用或其它控制语法。真实 C++ source 若以后加入，需要独立 typed archive/receiver/type/cast/def-use/clock/response 资格；此处无这项证据。

[statements owner](../src/primitive_effect/statements.mjs) 首先检查独立合成 statement tree 的完整 key/shape/type/local declaration identity/unique site/lexical before-use/primitive receiver/declared location/contract，再按顺序求解释。scope/source/owner/epoch/location/synthetic site 均为新声明的数学身份，不能用旧 C++ 的出现场景或 acceptance history 代替；即使两份合成 fixture 的 terminal values 相同，identity 仍不同。同一 qualified mathematical context 内才允许读取/写入相应 symbolic typed store。已有 primitive semantic catalogue 和 term value/instantiate 等直接复用，不另建求解器。

- LoadSC 在被访问时读当前 count，fresh temporary SSA；ReadEmpty 在被访问时读当前有序 vector term，fresh bool SSA。类型化局部 declaration 绑定 initializer 已计算的 term，后续 Use 从该 immutable register 读，不重新执行原语。
- guard 读取该定义已成立的 u32 SSA，产生互斥穷尽两个 syntactic paths 并记录 guard definition/operand/term。then 的 clear 来自实际输入 statement tree，不从返回值、需求或旧 branch 结果反求，仍保留完整 WRITE expression，即使原 vector 已空。
- return 读取其实际 expression 的 SSA provenance，只有完整正常 method response 才给1个局部 collect 完成钟。另声明独立 synthetic conditional engaged reset 语义（no-wrap、same owner/full-frame、正常 enclosing reset）给前缀钟1；没有 typed caller AST、实际初始化 reach、真实 destructor 或 last-owner claims。合成 pair钟2仅由这两个独立完成边界相加，不是 primitive/tape 事件数量。
- 若某个已入语法的 primitive normal response/complete projected frame 未获证，只保留已完成条件前缀、停止该 path，post/outcome/complete method clock null、footprint未知。已缓存 bool 不证明随后 clear 正常返回。缺失 source/primitive admission 或不合法 binder/type/resource 必须拒绝，不当作 identity。未进入的 then branch 不会被该 primitive frontier 强行污染。

完整 trace 把 SSA_BIND/SSA_USE/GUARD 作为 control/provenance，primitive events 保留 independent source-expression order。byte-pinned fixture/public runner 不接纳 arbitrary wire contracts 或新源码。原 Stage80 fixed shape recognizer 继续只负责其原 archived AST，不能将新 synthetic fixture 假冒为旧 current qualification。

## 两份独立 fixture 与先推导后对照

[两份 normalized typed fixture](../experiments/ssa-statement/archive/FIXTURES.json) 和 [独立 oracle](../experiments/ssa-statement/archive/ORACLE.json) 在 interpreter 实现之前冻结。原 inline形状先读count→if zero clear→return post.empty；另一个合法 normalized statement 先绑定r=load, wasEmpty=empty，再if(r==0) clear，最后return wasEmpty。新的 interpreter 从语法、当前 symbolic store 和 primitive 语义分别产生 guarded post/return/ordered events/roleMap；**在构建全部 synthetic rows 之后**才读独立 expected oracle。原 Stage72 carrier只作为输入值模板；旧 receipt 的已资格化 source row/outcome/journal/pointRef 随后用于独立校准，不参与生成公式。

对旧252输入状态×2 slot labels 共504输入模板，两份各有352个在明确 synthetic conditional reset/caller/frame 前提下完整 pair 的数学模板，152未offer保持OPEN。每份 synthetic pointRef/after refs/conditional relationRefs 由新的 source/scope/owner/epoch及模板值重建；旧校准引用另字段保留，绝不是新真实 source/actual witness。所有1008个合成点不同，旧原点身份不复用。旧原 SourceScope/clock 及真实运行证据保持。

| 校准 | 原 inline | 提前缓存 |
|---|---:|---:|
| complete synthetic pair 模板 | 352 | 352 |
| final projected state 一致 | 352 | 与原352一致 |
| clear 表达式 | 104 | 104 |
| primitive event 总数含 reset | 2216 | 2216 |
| RETURN true | 160 | 88 |

72个结果改变；104个 zero branch 的 primitive order 交换 empty/clear，其中32个 return及末状态都相同，仍不可消去 order差。nonzero primitive 顺序保持而 SSA/guard/源位置不同。新增 goal roleMap 从 term 机械导出、branch-conditioned supports 不是全局 source reads；此期仅对既有 G1/G2/G3 独立谓词做数学结果校准，不注册另一 monitor 或 current provider，不宣称 Stage81 已消费此独立新 fixture。当前 source 未重新资格化、没有真实下边、原重复 continuation seam OPEN。

## 离线验收

    node scripts/ssa_statement_effect.mjs > /tmp/ssa-proof.json
    node scripts/ssa_statement_effect.mjs --check experiments/ssa-statement/receipts/proof.json
    node --test test/ssa-statement-effect.test.mjs

此入口只读固定 synthetic normalized math fixture / 已有证据，使用现有 term 语义，明确限制别的 source/input/运行。证书重放对所有 bytes/derived terms、两份 source identities、全部 synthetic point membership、独立 oracle 与 source-template calibration 完整重建，自封印不是 authority。无当前 source verifier、无 Clang/type check/AST extraction/app native、无 actual runtime；实际 R−为空、R+OPEN。详见 [报告](../experiments/ssa-statement/REPORT.md)。
