# 当前原件资格进入独立需求：统一评估入口（阶段 65）

现有评估目录已将四个归档 provider 及独立请求接入同一四对象报告；此前原始 Python/TS 的新 raw qualification 却还不能被固定旧 suite 的评估适配器消费。在此只打通一条经过实际源核验的当前 TS 路线，使用既有 parser、检查器、typed roster 与监视器，不再为每个 provider 建立一套用户入口。

当前入口：

    python3 -B scripts/sbs_assessment.py --help
    python3 -B scripts/sbs_assessment.py qualify --provider TYPESCRIPT_CURRENT_RAW_CALL --workspace /明确允许的/paint --source-request experiments/assessment-active/requests/qualify-eight.json
    python3 -B scripts/sbs_assessment.py assess --workspace /明确允许的/paint --qualification experiments/assessment-active/receipts/qualification-eight.json --request experiments/assessment-active/requests/selection-contract.json
    python3 -B scripts/sbs_assessment.py verify --workspace /明确允许的/paint --qualification experiments/assessment-active/receipts/qualification-eight.json --request experiments/assessment-active/requests/selection-contract.json --proof experiments/assessment-active/receipts/selection-contract-proof.json

qualify 返回原有 raw qualification receipt；要保存它可将 stdout 保存为 JSON。assess 加 --proof 可生成完整评估证书，verify 是对指定证书的独立明确复验。当前 source request 需要绑定实际原件 SHA 与独立声明 caller 域。旧四个 provider 的请求与原封装继续用 assess/verify（无需 workspace/qualification 参数），直接分派给原来的 assessment_catalog；impact --scan/--scenario 直接调用原 Stage62 只读影响目录。不自动执行额外证明检查，也不把影响计划变成未经明确批准的实际更新。

## 入口边界与收敛

历史 scripts/assessment.py、assessment_v2.py、assessment_catalog.py 和 stage-specific 核、CLI 保持原字节及独立复验所有权。旧 scripts/sbs.mjs 与 package.json 也是 Stage14 prospective freeze 的精确程序依赖，均不修改。日常评估采用当前入口；既有归档仍从旧 owner 原样复验。当前应先做原件资格→已验句柄→独立需求→报告，不额外定义通用求解器。

今后新 provider 应以独立固定 descriptor/静态绑定登记，有自己的 source/clock/scope/observation/authority 合同；活跃登记索引与原证明所有权分开。新增不相关 provider 不该隐式修改有影响的原 deps。保留旧 receipt 本来要求的精确注册表 byte pin，不事后删去。未知 provider、source scope 或 evaluator 不自动从名称猜测，不允许请求提供 executable/module。语言前端、数理分析与当前成本/观察权限分别成立。

Stage62 已登记十五个历史封装、173 个固定文件，实际基线均保持原身份；旧条件 SAT6/UNSAT4/UNKNOWN5 不等于本次 native proof 已重验。通过 impact 可只检查登记身份及选择复验计划（例如 C++ 原件变化6、共享 scalar BIL变化13、单独需求变化1），无原核执行。只有明确的 verify 或新 assessment 才调用对应 checker。此期 raw 证据没有自动修改 Stage62 的固定登记目录；需要另行显式接纳当前来源、独立需求与证明。

## 一条真实当前 source bridge

明确允许的 workspace 中只读固定相对路径 src/ui/tools.ts，固定入口 isSelectionTool。只接受这个已审查 TS 原始语法 qualification，caller 合同为 ISOLATED_ES2022_EXACT_PRIMITIVE_STRING_OR_NULL_CALL_V1，参数 tool，独立有限域；旧 archive suite 并非准入来源。检查所给 source 字段、actual bytes SHA、调用者范围、时钟及类型，拒绝错误路径、scope、外部符号或不匹配的 receipt。用户给 source workspace 是明确授权的读取，不允许从请求执行任意代码；不修改 workspace。

qualify 单独通过原有静态 TS qualifier 的 single 签发 raw receipt，不运行应用、模块、函数或透传其他命令。assess 对给定 raw receipt **独立执行一次**同一原核 checkSingle：以实际 bounded 原件、独立 qualification 请求、候选 receipt 的临时字节快照复验（固定原核代码、source/tool pins 和原语法解析配置）。旧 receipt 的 SHA 不作为当前准入常量。校验器解析的是字节，不是候选自报 checked=true；用户不能提供“已验证”的布尔替代。原件/receipt/工具在核验消费前后再检查实际字节身份，防止使用明显漂移快照。

该次成功原核校验才构造非持久 verified qualification handle，仅在当前事务内消费。调用现有 TS 类型化 ingest 与已存在的三值 monitor/roster，传空历史观察集合，保持完整原条件 row、R-/R+、OPEN、source/actor/action/scope/qualification、ordered journal 与外层完成钟，不伪造 actual app fixture。在声明域内所有完整合格退出均满足独立谓词才条件 SAT；合格坏退出反驳全称；其他 UNKNOWN。未知来源/未完成点不消费完成钟。

此期一个 assess 调用附带一次 qualifier recheck，再算独立需求；显式 verify 才重复这一检查。未来同事务内多份独立需求可共享已经核验的 handle，跨事务或来源/工具/实际 parser 身份改变则需新的资格。当前没有实现一般跨请求缓存；旧 owner proof replay 必须保持其原核行为。不能仅凭相同 hash 或旧历史观察跳过当前源资格。

## 报告、限制与后续

新 sbs.assessment-current-raw/1 请求包含动态 qualificationRequest 和独立 requirement；qualification receipt 文件 SHA / seal / current source SHA 与 scope 保存在新 proof。共同报告仍为 sbs.assessment-report/1。外层沿用 entry report 的 typedScope/report，active proof 自己持有 raw qualification 与消费证明（nativeProofRef=null，因为没有另包一份旧 native assessment proof；另记录 assessmentProofRef 与 qualificationReceiptRef）。actualRuntime UNKNOWN、no live promotion、no probe。

未支持的一般 TS 语义保留 OPEN；不拓展任意函数、语言、真实环境或无限 input。Python/TS 历史原资格 checker 仍可复验；新 raw provider 先仅实现此一条实际入口。C++ 仍需既有固定归档范围，Rust 仍仅义务；不能从源语法推实际交互效果、完整跨调用、真实时钟或运行权限。符号 roster、最小观察/风险与多步组合应是当前已资格化 source 的独立 typed consumer：分别证明完整覆盖、关系/观察充分性、必要的共同中间与当前见证、计步/权限和来源。不能自报合格、用旧 scope 代替新 scope 或因上游输入值相等而跳过当前源核。

详见 experiments/assessment-active/REPORT.md。
