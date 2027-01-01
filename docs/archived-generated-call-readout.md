# 已归档 typed call 的生成关系与独立目标（阶段86）

这一入口只有**固定归档条件语义**，不调用原 source qualifier、当前源或实际应用，不能接受用户自带 verifier、新 source/fixture、扩充 caller 域、真实执行或跨调用组合。原 Stage51 (Python)、Stage54 (TypeScript) 与 Stage60 数学 owner 均保持原样，不改 current provider registry，亦不将纯函数套到 Wave-specialized state/term 模型。

## 来源与生成关系的薄接缝

固定原 Stage51、54 两份 source qualification receipts 以及 Stage60 finite symbolic roster proof 的 exact SHA 和 seal、被消费的 source archive/语义 owner bytes。归档来源已资格化，并不需要重新运行 parser 或 source checker。本入口使用已有 `src/symbolic_roster/roster.mjs:buildRelation` 的**纯数学重构**：原 typed AST-derived tree/table roster → 既有 guarded tape / finite cells → ordered effects + typed exit → 既有 scalar BIL 校准。只调用 `buildRelation`，不调用 `admission.load`/原证书 issue/check（那些会重新跑 source qualification）。Rebuilt serial 必须与原 Stage60 对应 exact canonical 数据一致；每个已完成点用重新生成的 `.expanded` 完整行重建原关联，未资格化 OPEN 原行由 `buildRelation` 独立核对而保留，无伪造返回或 clock。用户不能提交 tape、source path、脚本或已验状态。固定内部桥接器只读 exact archive/owner pins，单次 math replay；复查 pins，失配时拒绝。

该源作用域没有 persistent state projection，不代表无物理 effects 或无需外部标准操作/clean isolated environment 等条件。保留已知每个输入、source/semantic/scope/qualification/actor/action refs、branch、source anchors、exact reconstructed pointRef/relationRef/ordered journalRef、guarded tape 成员与历史证据的原身份；不因相同 outcome、共同 sourceRef 或相同 clock 跨 scope 迁移。五个原案例各自的输入名册是独立的固定全集，旧 point identity 之所以保持，是因为同一归档同一 source/caller/qualification 精确重建，而非新抽象/新调用。归档历史只绑定原主 case 的原 exact refs；没有新 historical observation。

| 固定案例 | declared | qualified RETURN | qualified RAISE | OPEN |
|---|---:|---:|---:|---:|
| shadow-orientation | 8 | 4 | 4 | 0 |
| shadow-matrix-unsupported | 1 | 0 | 0 | 1 |
| paint-selection | 19 | 19 | 0 | 0 |
| paint-mixed-carrier | 3 | 1 | 0 | 2 |
| paint-dom-unsupported | 1 | 0 | 0 | 1 |

共同数据接口就是已存在 `qualified_calls.ingest` / `typescript_calls.ingest` 的 typed roster，内部持有 exact archived source identity、完整 declared domain、semanticRosterClosed、已完成或 OPEN 装饰关系。两种语言的独立 source primitive contracts 仍分别所有，**不新增另一 scalar interpreter、AST parser、动态 source checker 或 predicate engine**。`roster.assess` 使用本次独立需求的已有三值 predicate 语义。正常 RETURN 包含 typed value；Python RAISE 是已完成到 caller 的 exception（clock1），不是失败/未发生调用的替代语义；原 RAISE 没有 `outcome.value`。OPEN 保持 outcome/clock/relation/journal null，不能在该点评价终端谓词，即使恒假，也不能签发完成；semanticRosterClosed 是单独资格，已有合格 BAD 能反驳条件全称但不消除其它 OPEN。保持原 `QUALIFIED_PARAMS_AND_EXIT_ONLY` 观察约束，不用已有 journal 强行授权新的 observation；outer clock1 不是短路/内部 helper/exception构造事件数。Python message uses the existing checked exact-int decimal term, not Wave u32 or general Python formatting.

## 独立需求与验证入口

    python3 -B scripts/archived_call_readout.py assess --request experiments/assessment-generated-calls/requests/requirements.json --proof > /tmp/archived-call-goals.json
    python3 -B scripts/archived_call_readout.py verify --request experiments/assessment-generated-calls/requests/requirements.json --proof /tmp/archived-call-goals.json

固定 `sbs.archived-generated-call-request/1` 只有 `FIXED_ARCHIVE_CONDITIONAL_NOT_CURRENT_SOURCE` 和原 Stage60 SHA，以及至多16项来源身份/独立 typed-call requirement。拒绝 current authority、scope/receipt/provider mismatches 或漂移，不因请求改变而调整 source roster。历史十个要求用原 Stage52/55 exact independently authored requirements，另加一项使用 native `array/contains` 的 typed `(x,value)` 或 `(x,exception.message)` 对关系要求（非 Stage60 literal monitor subset）。保留 guarded AND 的短路读出、eager operands 与 missing read 诊断；不新建 symbolic monitor solver，不以旧答案代替推导。原结果和独立新要求期望只在 focused tests 校准，native proof/replay 重新计算。

本页面与入口均为归档数学验证。actualRuntime UNKNOWN、actual R−空/R+OPEN，source qualifier invocation0（含 archive parser），`newSourceQualificationIssued=false`, `newActualRows=0`；无 native/compiler/app/AST current check/benchmark。所有实际当前环境和组合未资格化。
