# 当前 Wave 两次完成关系的证据登记与只读维护（阶段 75）

当前持久入口 scripts/sbs_current.py 中 maintain intake/inspect 狭义接入 CPP_CURRENT_WAVE_SERIAL_PAIR。原 stateless TS/Python 记录 owner、原 proof、descriptor、原 Wave 条件源码/调用者资格及 Stage73 评估 owner 严格不改字节。不增加用户 CLI。新 typed record 通过固定 provider dispatch 调用当前 Wave 原 owner；它复用既有维护的 bounded input、规范记录封印和输出限额，而非把 Wave 的结果伪装为旧 stateless 调用关系。

## 固定资格向量与记录边界

Wave 原 owner 独立核验当前 header 和诊断 test 的完整原始字节与外部资格回执，复用 Stage72 固定 header/archived typed AST、固定旧 caller text 及 252 完整投影状态，同 owner epoch 下 retained A/B、显式 engaged optional reset 与接续 collect 完成、全 frame 无干扰的独立条件。时钟 SERIAL_FIXTURE_ACTION_COMPLETION，完整 pair 为2。真实 test caller 和生产 caller 都 UNKNOWN，实际运行及新的连续历史均未获证。此路径不是动态重编译某个改变的 source、背景观察或实际运行应用。

intake 从第一次读取独立请求即复用原维护 bounded-file/non-symlink 准入，不在分派前读取 stdin 或 symlink。之后真正执行现有 raw_wave_pair.check 一次，消耗其原证据和固定 source checker。源资格是**外部必要回执**（Wave 允许8 MiB，原固定回执约2.6MB，不混用 stateless 2MiB 限额），评估证明仍4 MiB。记录只绑定该 external receipt 的完整 byte SHA/seal/JSON/relation identity 和原评估 proof/request 字节与 seal，不嵌入完整 source qualification。源文件向量保留角色：HEADER；DIAGNOSTIC_TEST_OPEN，后者属于被固定的字节证据，但不是已资格化Caller。tools 为独立 owner 的完整 pin，维护 owner 也有自身 SHA。输出 canonical UTF-8 记录加换行采用同一4 MiB预算，超限拒绝。--check 可使用原 workspace/req/qualification/proof 明确重新 intake 核对完整记录，记录自封印不是来源证明。

原独立要求完整保留 before selector、请求slot、offer mode/goal、additionalCollects、原 projection/observation/clock 和同一条件来源。typed scope 明确 owner/epoch/join/qualification identity。logical catalogKey 包含完整固定 source request/scope、同一原 carrier 的 source-bound 完整 point identity 及原独立要求；同名字函数或同一个返回布尔不能视作相同记录。这里没有承诺跨变化 source 的 catalog identity 或源传递。

## 完整源点与选定需求范围

已核验 source roster 252 个完整 before model state × slot 给出504 个完整请求点，352 个 admitted conditional pair，152 个未 offer 而其 underlying reset/throw 语义仍 OPEN。记录按 pinned full stateRef+slot、pointRef 和 exact offered 计算完整 roster identity ref，同时保留外部完整 carrier ref。选定 classifier 的 full projected before state (fuel/current/callback/ordered retired/readers/slots) 和 slot 必须对齐完整源点；X absent 与 N active null borrow 不混同。完整 before state 不是现实调用对象身份。记录自己的 selected count、其余未选择点、已核验 typed monitor 分类/证据/缺口及全名册 identity。

ADMITTED_PAIR 中 offer=false 的选定点属于 OUTSIDE_ENTERED_DOMAIN，不是从声明 carrier 删除；REQUIRED_OFFER 中相同缺 offer 可形成独立 obligation 的 MISSING_REQUIRED_OFFER（没有完成钟，不虚构 runtime 返回或拒绝）；ALL_REQUESTED_ATTEMPTS 中保持 OPEN_SOURCE；重复 collect 没有独立接续资格而 OPEN_CONTINUATION，不能消耗新完成钟。每个要求独立计数，条件 SAT 不推广到完整 504 全动作空间或真实应用。

## 只读 inspection 和明确限制

inspect 对 supplied record 只校验记录完整性和固定 schema；使用真实允许 workspace 的 staged owner snapshot 和明确 req/qual/proof byte identity、同一固定 owner 的工具 pin，**不运行原核、不验证 parser、source semantics 或源覆盖**。实际 pair snapshot 是一组完整输入，缺任一文件导致 PAIR_SNAPSHOT_UNAVAILABLE，两个身份本次都不报告已匹配，不猜测部分读取；可读取两文件时各自报告身份匹配或变化。任何 header 变化或 test-only 变化（诊断 test 尚 OPEN 但属于固定输入）均撤回整个 exact source qualification 与依赖 proof 的当前 eligibility，不能只凭 retained 理论独立于 test 便迁移旧封印。缺失/变化的 external receipt、proof、request 或工具也撤回该证据当前复验资格。字节完全相同仍须明确原 owner replay，当前 inspect 无 SAT/UNSAT 语义结论。record 中自报旧 check 不替代当前真实 owner 核验，任意自报 dependency path 不授予文件读取权。改变独立要求须另建 record。

此固定当前 provider 不能生成变化 C++ 原件的全新 AST/typed caller/owner/frame qualification；故 **changed-source compare 和 changed-source reissue 明确不可用**。入口拒绝该 provider 的 maintain compare/reissue，而不是套用 stateless 旧 metadata/reissue 规则。无 batch、actionable 或真实 app/probe 资格。当前 source 无变化仍可通过现有 Wave verify 和 maintain intake --check 独立复验旧 proof。未来动态变化须独立获当前新 source/clock/caller/owner/frame/完整原 carrier 的语义资格，才讨论版本比较；不得修改旧 descriptor/证明掩盖缺口。

## 使用

    python3 -B scripts/sbs_current.py providers --actions
    python3 -B scripts/sbs_current.py maintain intake --workspace /明确允许的/wave --request experiments/assessment-wave-pair/requests/g1-admitted.json --qualification experiments/raii-release/receipts/proof.json --proof experiments/assessment-wave-pair/receipts/g1-admitted-proof.json
    python3 -B scripts/sbs_current.py maintain inspect --record experiments/assessment-wave-maintenance/receipts/g1-admitted-record.json --workspace /明确允许的/wave --request experiments/assessment-wave-pair/requests/g1-admitted.json --qualification experiments/raii-release/receipts/proof.json --proof experiments/assessment-wave-pair/receipts/g1-admitted-proof.json

默认 providers 维持此前目录身份输出；--actions 仅渲染固定 route metadata 的 qualification mode、source input vector 与实际已实现 actions，明确 PINNED_CURRENT_BYTES_STATIC 与 DYNAMIC_RAW_STATIC 区别。未注册/无效 descriptor 不列可用动作。路由动作支持本身不是 proof check 或当前源资格，未把 cosmetic capability 写进已固定 descriptor 或 proof dependency。

所有 record 和 inspection 仅输出，未自动登记持久文件、无外发推送，不修改代码或执行应用。见 [阶段报告](../experiments/assessment-wave-maintenance/REPORT.md)。
