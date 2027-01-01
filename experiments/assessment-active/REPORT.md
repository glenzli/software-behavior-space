# 阶段 65：当前 Paint 原始源 → 新资格回执 → 独立需求 → 证明

## 实际原件与新要求

明确只读用户允许的 Paint workspace 当前 src/ui/tools.ts；原件 SHA-256 414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae。读取时恰好与旧 Stage54 源归档字节相同，但本次 caller id、输入域、raw qualification receipt、独立需求均新建、独立核验，不接入旧历史 suite SHA 或历史实际观察。固定使用原 TypeScript qualification single/checkSingle 与现有 TS roster/三值监视器，不复制语言前端或求解器。

新 caller 八点独立声明为 move, select, lasso, mask, wand, range, brush, crop。用原 AST-only checker 从当前原件出具新的 raw qualification；独立要求认为且仅认为 select/lasso/mask/wand/range 是该范围内 selection tools。另有故意不匹配的需求要求 mask 不是 selection。混合 domain 为 select, unknown-tool, null。报告：

| 新独立请求 | 结果与分类 |
|---|---|
| selection-contract | 条件 SAT，8 PASS |
| mask-not-selection | 条件 UNSAT，1 BAD (mask)，7 PASS |
| mixed-accept | UNKNOWN，1 PASS，2 OPEN_SOURCE |

三项原 qualifier 各在 assessment 时独立重新检查 supplied raw receipt 一次；qualified conditional rows 均记 CONDITIONAL_SOURCE_ONLY，历史 evidence=null。混合两个未知没有 fake after/return/clock。actualRuntime 始终 UNKNOWN，无生产应用、模块加载、原函数或新探针执行。

## 实际原件再检查与独立负控

在当前明确允许的真实 workspace 只读明确 verify selection-contract 通过。独立可弃副本的相同源字节上，三份 raw proof 复验成功，代表报告逐字节一致。6 项聚焦测试均通过（约 .995 s，非性能基准），包括逐次 native check 调用计数=1、独立要求/OPEN、错误 caller id/entry/path、旧 source SHA 漂移、重新密封伪造 source receipt 被原 checker 拒绝、重新密封假 assessment report 被复验拒绝。原四种 archive provider 的代表报告及 Stage62 impact scan 通过当前 facade 逐字节保持原输出，无需改动原 owner。

正向变化控制只在可弃副本，不修改生产。将源码中恰好一次的条件段 "tool === 'mask' || isImageSelectionTool(tool)" 替换为 "tool === 'brush' || isImageSelectionTool(tool)"，其他字节不变。新 SHA ddf48a74f5555b19d6d927dd6a6bf6566b9769ac59f73fedddab93d9ae57844d。先用旧请求及 proof/source qualification 拒绝 ACTIVE_SOURCE_DRIFT；更新 request 源 SHA 但附旧 raw receipt，拒绝 ACTIVE_RECEIPT_SCOPE。随后对新 source bytes 与新 scope 重新 qualify，获得新的真实 raw qualification；同一独立 selection membership 谓词重新 assess，条件 UNSAT，2 BAD（mask 与 brush）、6 PASS。明确 verify 新 proof 通过；恢复副本原始字节。保存的 controls/changed-* 请求、raw qualification 与 proof 都只属于这个反事实可弃源，不是当前 Paint 生产错误。详见 receipts/source-drift-control.json。此正向控制证明并非硬编码旧源 SHA 或靠旧套件预测结果。

复现控制时仅在可弃 workspace 下的固定 src/ui/tools.ts 复制原实验 archive/tools.ts.txt（Stage54 已有归档，同当前原件 SHA），执行上述精确一次替换，然后使用 controls/changed-qualification-request.json 重新 qualify，已保存 controls/changed-qualification.json 与 controls/changed-source-request.json/changed-source-proof.json 作显式 verify。旧原件本次没有改变。控制回执未自动登记在 Stage62 名册。

## 结论与边界

实际 raw qualification → independent requirement → 当前有条件 proof 已打通一条支持的 TS route，既有归档 provider/impact 保持原样。不声称任意 repo/函数/语言可自动资格化、任意新域或实际运行已验证；当前 caller 有限域、已审查源码模板以及隔离原语假设明确保留。尚无跨事务资格缓存、多个独立需求自动批处理、自动 provider 注册或实际重新资格化计划执行器。下一步需独立资格后按各 provider/consumer contract 扩展，不再每项增加用户 wrapper。
