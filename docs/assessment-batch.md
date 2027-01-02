# 同一事务的当前源资格，多项独立需求（阶段 68）

仍使用持久 route-only scripts/sbs_current.py assess / verify；本次只是一个新请求类型 sbs.assessment-current-batch/1，不是另一个用户入口。旧 Stage65 和 Stage67 单项 raw owner、source qualifier、roster、监视器、descriptor、已发布证明保持原字节；仅路由新增明确请求格式分支。当前只接受原已有有限 TS/Python raw provider，不自动加入归档 command/method、符号域或跨调用。

## 一次资格，独立判断

独立原件/当前合格调用者/固定时钟/观察权限/来源/完整未过滤响应名册的输入记为 S，源资格回执为 Q。固定 provider 原核 V_p(S,Q) 独立验证给定回执后，得到一个确定的、不可由候选自行宣布的条件关系 R_p（可能含 OPEN）。原有 typed ingest 在该精确范围生成 roster T_p；在本次事务内，要求保持 T_p 的字节身份一致，且每个独立需求 φ_i 都使用原有 roster.assess(φ_i,T_p)。因此，在相同源、输入域、scope、回执、语义/观察资格和工具环境下，逐项结果应等于再次验同一 T_p 后的单独需求评估。节省的是重复的 source qualification/reconstruction，**不是**降低每个需求的覆盖或重新定义其真值。

request 的独立需求列表非空且限制为 2–8 个不同 requirement identity，固定 SERIAL_FUNCTION_CALL_COMPLETION、QUALIFIED_PARAMS_AND_EXIT_ONLY、ALL_DECLARED_SINGLE_INVOCATION_COMPLETIONS；独立请求可以有不同谓词和结果，但不允许每项偷偷带另一份 source、caller、时钟、环境或关系。实际输入大小继续由既有有界 JSON/source 入口限制。声明域外、未支持原语、未完成方法和来源 OPEN 保持原边界。

每项均独立给出原有 primaryStatus、classified、counts、qualified bad witnesses、frontier、nonempty/coverage、completion clock 与多次调用未获资格等信息。不会因为一项已知反例就停止下一项或筛掉其它点，不把不同 φ 的 verdict 当作另一个组合保证。已知反例和本项的其余未知可同时保留，以便诊断；不自动申请观察、更不执行探针。OPEN_SOURCE 没有完成步，KNOWN_COMPLETION 的 UNKNOWN_OBSERVATION 有条件完成一步，但没有足够观测，二者不能混同。

## 证书和资格生命周期

当前 source owner 保有其原 checker；batch owner 只接收自己调用原核得到的本地已验 handle，在同一事务中以原 ingest 消费一次。请求、独立需求的顺序和身份、完整原 source qualification、原核 check、共同 roster、原作用域 identity、实际源/回执、选中 descriptor/owner/工具 pin 和各项原 kernel 结果共同封印。当前持久路由、整个 registry 和无关 provider 不是语义证明依赖。与 Stage67 相同，路由 check 非证明权威；批评估 owner 的独立 check 重算完整原证据。

签发的 canonical UTF-8 proof 加输出换行必须不超过同一明确 replay 的 4 MiB 文档限额，超限拒绝签发，避免产生不能由该入口完整复验的证书。每次 issue 或明确 verify 都完整独立校验给定 qualifier receipt 一次（不接受上次的 checked flag），之后原 ingest 一次，原监视器恰 k 次。完成消费后再核对未改变的 request、source bytes、receipt bytes、工具/选定 descriptor 与 roster；漂移拒绝旧证而不是产生虚假坏见证。不存在跨事务资格缓存、任一线程默认复用、实际应用执行或新的 source/clock/observation 权限。可重复显式 verify 才获得该次新核验。

相同 k 项单独 verify 需独立 qualifier/ingest k 次；批量 verify 为一次，监视器仍 k 次。实验的计时分开 qualifier subprocess、ingest 和 monitor，测同一份 source T 及同一组完整独立需求的 explicit check，报告整个 proof replay wall elapsed；不是完整软件运行、一般渐近界或跨会话缓存的性能结论。源资格较重时有明确避免重复的工程收益，若监视器主导或 source scope 不同则不能由本试验推断倍率。

## 入口

当前 TS 或 Python raw qualification 仍由相同 qualify 命令签发。多需求请求将原 single request 的 qualificationRequest 和 provider 保持完全相同，独立 requirement 改为 requirements 列表，格式改为 sbs.assessment-current-batch/1。

    python3 -B scripts/sbs_current.py assess --workspace /明确允许的/paint --qualification experiments/assessment-active/receipts/qualification-eight.json --request experiments/assessment-batch/requests/ts-two.json
    python3 -B scripts/sbs_current.py verify --workspace /明确允许的/paint --qualification experiments/assessment-active/receipts/qualification-eight.json --request experiments/assessment-batch/requests/ts-two.json --proof experiments/assessment-batch/receipts/ts-two-proof.json

加 --proof 取得完整 batch proof。当前报告按 requirements 列表给每个独立结果，没有汇总的独立 runtime truth；实际运行始终 UNKNOWN、no live promotion、no physical probe。旧单项 request、providers、qualify、impact 保持原形。详见 experiments/assessment-batch/REPORT.md。

## 可选 Markdown 阅读视图（普通 Python / TypeScript 批量 verify）

现有 `verify` 默认输出仍为原 canonical JSON，原 proof、资格器、owner check、结果/错误与退出行为不变。现有普通 `PYTHON_CURRENT_RAW_CALL` 或 `TYPESCRIPT_CURRENT_RAW_CALL` 批量评估可显式添加 `--format markdown`，仅在同一次原 owner 独立 check 成功后，把给定原 request、proof 和返回 report 重排为 Markdown；不进行第二次资格、检查或监视器计算，也不改写原文件。

    python3 -B scripts/sbs_current.py verify --workspace /明确允许的/shadow --qualification experiments/assessment-current/receipts/qualification-orientation-six.json --request experiments/assessment-batch/requests/python-three.json --proof experiments/assessment-batch/receipts/python-three-proof.json --format markdown
    python3 -B scripts/sbs_current.py verify --workspace /明确允许的/paint --qualification experiments/assessment-active/receipts/qualification-eight.json --request experiments/assessment-batch/requests/ts-two.json --proof experiments/assessment-batch/receipts/ts-two-proof.json --format markdown

视图先展示原声明的来源/输入/作用域、前提与排除项，再按独立需求原顺序展示各结论、原计数、逐点分类、已获资格坏见证和缺口，并保留原证书与来源的回查标识。观察缺口仍为 UNKNOWN；不合并为综合评分，不获取实际探针或应用运行资格。此例只是现有命令用法说明；加入展示层本身不构成一次新复验。未请求 Markdown 时，不修改 JSON 工作流。当前此选项只支持上述两个已登记普通有限 batch，不新增 source provider。Python 的精确 builtin int、TypeScript 的精确 primitive string/null 及各自原前提、排除项、时钟和实际输入列表分别由原资格/报告提供；不把一种语言的条件套到另一种，声明域外仍不获证。此选项不能与 `--actionable` 合用；未支持的 opt-in 请求被拒绝。若原检查成功但展示不可用，将保留成功的原 JSON 输出并在 stderr 明示回退，原 owner 失败仍按其原方式报告；不会用一份已读归档 JSON 宣称本次实际复验。

## 普通报告的字段归属与复用边界

已发布的 [Python 三需求报告](../experiments/assessment-batch/receipts/python-three-report.json) 和 [TypeScript 两需求报告](../experiments/assessment-batch/receipts/ts-two-report.json) 采用同一个 `sbs.assessment-current-batch-report/1`：17 个顶层字段、22 个 `typedScope` 字段和每项需求 10 个 `result` 字段。共同形状不意味着两种来源、参数或行为可以互换；这些声明点与结果数不是实际执行次数或全软件覆盖率。这是已有接口，不是新的报告或证明格式。

|已有字段|所属模块与使用边界|
|---|---|
|`format`、`checked`、`seal`、各 `*Ref`、`typedScope`、有序 `requirements`、本事务资格/ingest/monitor 计数及运行边界|[批评估 owner](../src/assessment/current_batch.py) 的 issue/summary/check；绑定原请求、资格、名册、工具、provider 和独立结果。`qualificationReceiptSHA` 是原输入文件字节哈希，`qualificationReceiptRef` 是嵌入资格对象的身份，不可混用。|
|各独立 `result` 的 `primaryStatus`、`counts`、`classified`、覆盖声明、`qualifiedBadWitnesses`、`frontier`|[普通有限名册消费者](../src/assessment/roster.py)；原监视器消费同一个已获资格 roster。计数保留原稀疏字段，不由展示层重新判定或合并为总分。|
|源码入口、精确声明输入、来源条件/排除项、有序响应名册和源锚；独立 `role`、`forbidden`|各固定源 provider 的原资格/ingest 及原独立 request。完整来源上下文在原 `proof.sourceQualification`、`proof.qualifiedRoster` 和 `request`，不是 report 中逐点结果可以反推出的字段。|

逐点 `classified` 有两种原形状：`OPEN_SOURCE` 只有原未获证点的信息，`outcome`、`completedClock` 为 `null`，不提供 `rowRef`、`branch`、`journalRef`；已获资格的条件完成（PASS、BAD 或 UNKNOWN_OBSERVATION）才有 typed RETURN/RAISE、完成钟 1 和对应证据引用。缺少观察字段的 UNKNOWN_OBSERVATION 并非来源未完成。`frontier.kind` 进一步区分 `OPEN_SOURCE`、`MONITOR_READ_GAP`（保留已获资格的 `knownCompletion` 和钟 1）及 `SEMANTIC_ROSTER_OPEN`（来源覆盖缺口，不一定有 pointRef/params）。后者是现有 owner 的字段分支，不由上述两个完整来源报告额外证明。已获资格坏见证与各缺口均按原记录呈现，不推断现场事实或探针权限。

复用已有 [只读展示接口](../src/assessment/report_view.py) `render_current_batch(report, request, proof, *, verified_in_this_call=False)` 即可。只提供归档 report 的 `checked=true` 不代表此次独立核验；批 owner 的 issue summary 也带该字段，只有现有 verify 路径实际成功 check 后才设置当次展示标志。直接读取归档数据仍标为未重验。完整报告和原证明保持默认 JSON，不再建立另一套证明/展示数据模型，不自动支持其它 provider 或新的 scope。
