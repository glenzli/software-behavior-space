# 合成 statement 语义到独立目标的接入（阶段84）

固定 Stage82 已封存的两个独立 synthetic normalized typed statement fixtures。这里不是新 AST/source/真实 caller 的资格化，也不重签原 Wave 的旧 witness 或 Stage81 归档 source scope。独立 goal 才是判断入口，不能把校准 oracle 的 G1/G2/G3 结果当作监控器实现。

入口 `scripts/ssa_statement_readout.py` 只接受 `sbs.synthetic-statement-goal-request/1`，明确 `FIXED_SYNTHETIC_NORMALIZED_STATEMENT_PROOF_ONLY_NOT_SOURCE_QUALIFICATION`，固定 Stage82 proof SHA，三种固定 view（baseline、variant、variant-clear-withdrawn）以及独立需求列表。需求仅复用原 provider 的有限 before/params/outcome/afterPrefix monitor **语法和读出角色**，其钟在此专指声明的合成 reset/method completion，而非任何真实执行。第三种 view 不是用户自由删原语：复用 Stage82 早已定义的 withdrawal control，对其唯一 clear site 撤除 normal response / 完整 projected frame authority。现有 Stage82 checker 独立重放 prior；内部固定桥接器只据其确切合成 fixture 再推导 D，不能收到 arbitrary term map 或 executable。

来源输入固定为旧归档中的252个声明状态值模板×两个 slots。两份完整合成 view 重建各自原 Stage82 新 pointRef，校准生成的 scalar roles、path/exit/clock & identity；withdrawn view 不读取或复用任何原 variant 的完整 response rows，而在同一声明输入集合上以 viewRef 重建504个另一作用域的 view pointRef，旧 synthetic inputTemplatePointRef 仅为输入对齐。生成项来自 Stage82 SSA path；根据实际 precondition 和 guard list 选唯一入路径，标注 independent offer、target completion、first OPEN。旧 pointRef 无法成为合成 target 证据。只读角色 `n,b,i,m,ret,kind,type,clear,clock,finalB`（其前后投影相等性另检），不合格的旧 release marker、其它任意观测显式 `REFINEMENT_REQUIRED`；未进入的终态谓词不执行。现有 term reader、monitor syntax/evaluate 保留，不调用旧 `_values`、closed source roster 或 old witness expansion。按已资格化角色值分组，精确分割全部点身份，并按 class权重/未知/反例算 verdict。新 proof 的条件 witness refs/firstOpen refs 都属于合成声明，actual R−始终空。

第三种 view 的104个 clear 路径虽然 offer 已成立、reset 已完成（prefix clock1）、甚至提前缓存了 bool，也不能归为 complete return。不得评价目标 forbidden，即使它是常量。其目标完成钟、post/outcome 保持 null；第一缺口为 clear site's response/frame。248个非 clear完整合成 pair 保留，152个原未 offer 仍 OPEN。`REQUIRED_OFFER` 的 missing offer 与已 offer 未完成分开；`ATTEMPTS` 的 unresolved 不是自动失败；`REPEATED_COLLECT_AFTER_SUCCESS` 只有合成 pair 完成后才可读生成的 success filter，后续 seam 一律 OPEN，prefix clock2 不等于请求目标完成。无实际探针。

    python3 -B scripts/ssa_statement_readout.py assess --request experiments/assessment-wave-synthetic/requests/requirements.json --proof > /tmp/synthetic-goals.json
    python3 -B scripts/ssa_statement_readout.py verify --request experiments/assessment-wave-synthetic/requests/requirements.json --proof /tmp/synthetic-goals.json

真实 source/static qualification、runtime、compiler/native app皆未执行；Stage81/82历史 owner 保持 immutable。此工具不接受外部源代码、新 fixture 或 current workspace，后续实际 typed AST qualification 和 primitive evidence decomposition 均须独立入口。
