# 由生成效应关系评估独立需求：固定归档路径（阶段81）

这不是新的 current source provider，也不是 Stage76/79 的原有当前源码检查入口。它只针对 Stage80 已固定、可独立重放的 generated effect theorem 及其精确 Stage72 父条件来源。真实最新 header/test、真实 caller、初始化可达性、实际执行和后续 seam 未被本路径重验或扩大。所有报告标明 FIXED_ARCHIVED_PARENT_AND_REPLAYED_GENERATED_THEOREM_NOT_CURRENT_SOURCE；actualRuntime UNKNOWN，currentSourceVerifierInvocations=0，newActualRows=0。旧 source owners、Stage76/79 和 Stage78 的证书不改。

## 固定来源与可重放的观察接口

[目标 owner](../src/assessment/wave_goal_projection/generated.py)每次公开 assess/verify 先读取明确固定且逐字节 pin 的旧 Stage72 已验 source receipt、Stage80 数学派生证和固定工具；仅调用 Stage80 离线数学 proof checker 一次，独立重放原 typed archive→primitive tape→symbolic frame 及原 source calibration。不是当前源码 verifier，不能从 archive 字节推出现在 source 一定相同。新的需求请求必须绑定同一精确原 source request、两个 archive receipt SHA、固定 authority；不接收任意 G、term map、primitive catalogue、workspace 或新作用域。

同一已资格化 source/scope/semantic/qualification/owner/epoch/join、原 source/AST/primitive contract、本地 ordered location 和 caller slots、原352 point/joint/journal refs 及152 OPEN 对齐。选定分支的 roleMap proofSupport 回绑同一 G context、primitive catalogue 和 guard/reset tape。完整 carrier 252 states × two slots 的 typed n、b、e、slot facts 独立验证，n 等于 live slot 数，N 为有效 null borrow，X 才 absent；选择原16个带槽 cells，保留504完整 disjoint point members。不因需求过滤 source roster。

[小型 term reader](../src/assessment/wave_goal_projection/generated_terms.py)解释已验 G 中的有限 typed scalar 和 symbolic ordered terms，按实际生成 precondition/guard 选择唯一 source branch。before n/b/slot、middle/final count、bool return、clear expression count、方法钟、final nonempty 来自该分支的 generated roleMap，而不是旧业务 readout 的手写公式。原 typed RETURN/VOID_COMPLETION kind/type/marker 来自原已验同一 response port。未 offer 只有 before 角色，无完成时钟、终点值或虚构 response。前后完整 ordered value 不以假数组替代，不能跨不同世界比较；J 等式从 G 的 joint frame/ordered terms 而来。

原 source authority 验证和 Stage80 archive replay 仍核对完整原源关系、ordered journal 和 carrier alphabet，非逐点需求 monitor。选择、目标值经16个 certified cell role env 分组；FULL 只在证据展开时恢复原 concrete before/point/edge/outcome/journal refs。WEIGHTED 保留 disjoint point membership/class keys 与原计数、完成钟标签，不展开详细 witness。没有调用旧 projection 的 _values、certify、calculate、_decision_groups、_group_compiled、_finalize 或旧 joint.calculate/certify_frame，不以旧 monitor result 反推程序效应。

## 独立目标与局部残余

沿用既有 compile_monitor 的保守语法资格和原 native typed monitor evaluate（ordered AND、eager operands、精确 canonical equality 与首个缺失诊断）。没有把 unsupported operand 变为正常值，即使它处于可能短路的分支；在尚未进入目标时不编译/执行 forbidden，不能把 skipped read 说成一般已支持。REFINEMENT_REQUIRED、未知 source/observation、原未 offer、真实运行 UNKNOWN 与逻辑 BAD 不混同。

先按 slots/where 选取；原调用 offer/独立 required 或 attempt 与目标完成分开。G3 success filter 使用生成 parent return；既有 prefixClock=2 不是请求追加的目标完整钟，seam 未证，保留 OPEN_CONTINUATION，不求 terminal predicate。

每个已进入 phase 的语法 roles 使用 G 所选 branch 的 exact terms。对该分支所有已进入 finite cells 的共同 certified facts 作常值替换，保留原 native 操作语义。若剩余 roles 非空，列其充分 value support；若无剩余 roles，用 native evaluator 核对相同 typed bool/U(reason) 常量。所有已进入已资格化 branch 残余同常量时，仅此目标值在该 admitted phase 等价（例如 G2 的 b=false 使两种源 guard 下 forbidden 均 false）；不能因此撤回原 source guard、frame、normal response、offer/phase 或观察资格。不是一般最小 support theorem，不跳过当前 conservative syntax admission，不声明省去源 proof 或性能提升。

## 同一 ordered frame 的窄额外 atom

复用原 Stage79 joint_atoms.recognize 的顶层语法（前后 retired 有序 eq/ne 或 final contains typed literal），不调用原 manually coded atom transfer。G 给 jointVectorEquality 和 finalMembership 的 exact guarded term。J 在相同绑定有序 V 或已证 Empty 下有固定值，不由边际非空等同或 raw vector hash 推出。已证 final Empty/原空/typed literal 不属于 A/B 则 member 值为 false；动态未知 literal 不在此窄支持范围。

只有已选择且完整的、G 仍为同一 bound V、非空且 literal 在 A/B alphabet 的成员才读 exact before vector。缓存键为 scope + qualification + owner/epoch + ordered location + exact beforeStateRef + canonical typed literal，保存每个 consuming slot/pointRef/jointRelationRef；一个已资格化 before state 的两个槽可以共用该 atom。其余 unselected/OPEN/constant cells 完整保留，不读 final vector 来重新猜测目标，更不把代表 vector 代入原独立需求。

## 归档入口

    python3 -B scripts/wave_generated_readout.py assess --request experiments/assessment-wave-generated/requests/full.json --proof > /tmp/wave-generated-full-proof.json

    python3 -B scripts/wave_generated_readout.py verify --request experiments/assessment-wave-generated/requests/weighted.json --proof experiments/assessment-wave-generated/receipts/weighted-proof.json

同一份15项需求有 FULL/WEIGHTED 两个明确输出模式。request/proof 有界 regular files（拒绝 stdin/final symlink），独立确定性重放校验，不信自封印输入。每次公开操作只重放一次固定离线 Stage80 数学派生 proof；其源 calibration work 与目标 monitor work 分开。无 current source check 或 app/native。见 [报告](../experiments/assessment-wave-generated/REPORT.md)。
