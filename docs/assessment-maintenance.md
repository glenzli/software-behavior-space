# 当前证据的目录维护与版本比较（阶段 71）

## 证据记录不等于当前资格

仍从持久 scripts/sbs_current.py 进入，新增 maintain intake/inspect/compare 明确动作。当前只有已有有限 stateless current raw TS/Python 的单项和同事务批评估可接入；保留其原 checker、请求、资格回执、证明、scope、clock、观察能力及 source authority。Stage62 固定历史影响目录仍保持原字节。这里不把新记录静默塞入旧名册，也不写共享 catalog 文件；调用者可明确保存输出记录、维护版本引用或重新资格化，实际动作不自动外发或执行。

intake 读取明确指定的 workspace、request、原资格回执及评估 proof，调用既有 owner.check 一次。验证确实成功后记录：

- 独立原要求（或原有序要求列表）、原完整有限 caller carrier、精确 typed scope 与实际原件 SHA、source/semantic/qualification/actor/action identity、clock/observation/authority、源语义合同和解析器配置；
- 原 request/qualification/proof 字节与 seal、实际 owner 检查报告 identity、原工具依赖及当前维护 owner 字节；
- 所有原独立结果（含 PASS/BAD/OPEN_SOURCE/UNKNOWN_OBSERVATION、条件 witness/clock、未完成观察缺口）与共同已验 roster identity。

逻辑 catalogKey 由原独立要求、完整 caller、固定 source-entry/scope/semantic contract 决定，不含此次原件字节版本；对相同要求和原 carrier 的新版本可以有同一个 catalogKey，但新 source/proof/version record seal 必然重新绑定。不同 caller carrier 或要求使用不同 key，不覆盖旧记录。记录不包含真实 app 执行证明、真实运行许可或自动提交。明确 intake --check 可以重新走 owner.check 并核对整个原记录；记录封印单独不证明旧 owner 检查曾真实发生。

inspect 是 **元数据计划**：对 supplied record 仅校验自封印完整性，核对明确定向的固定来源当前 bytes、所给 request/qual/proof bytes 及当前 owner 的依赖向量，不接受记录中任意工具路径。旧记录中的 ownerCheckedAtIntake 仅是原记录声明，不据此报告当前 proof 已验证；目前未重新核验 parser 环境和 source semantics。源变动、原请求/调用域、规则工具、回执或独立要求变动要求撤回当前复验资格或明确重发/重验，不自行执行。如果元数据全部相同，也只有可安排 owner replay 的记录身份，不给当前 SAT 或真实运行结论。

## 保持原独立要求与原 carrier

compare 必须给出旧原始 workspace/原请求/原资格/原证明及原目录记录，以及显式新 workspace/请求/资格/证明。先完整复验原记录，再独立核验新证明；末尾重新核对两份明确 source/receipt/req/proof/tool identity，没有隐式复用旧 check 或自动签发新 proof。只有独立要求、provider、同一个 source relative entry、精确 caller 合同/标识/参数、原时钟/观察/权限、解释语义规则与 parser 配置完全一致时才提供比较。源 SHA、action/actor/qualification/scope identity 可因版本不同而不同；相同解释语义合同不是被比较程序行为相同的声明。如果要求、环境或制度范围不同，不做跨语义比较。

设旧已声明参数集合 D、新 D′，每个已验证原求解器在自己的有限域得原判断与逐点结果。以相同类型和标准 canonical 参数值建立纯比较键（不对旧、新 pointRef 等同）。完整划分 DD′、D′D、D∩D′；交集再区分两边均已资格化可判定（PASS/BAD）的对照，以及任一端 OPEN_SOURCE 或 UNKNOWN_OBSERVATION 无法作完整判定对照。每个独立要求的计数分别给出，两端源的证据/输出/分支/clock/身份原样保留。即使同一参数仍 PASS，具体退出或原 journal/row/point identity 也可能改变；不可因 PASS 相同或较窄域结果更好而宣称源行为等价或自动运输任何旧证据。

compare 只在新证明已经由用户明确提供、用原**完整 caller 声明**（含所有值与原顺序）和原需求在当前原件重新资格化并复验时，报告 currentOriginalCarrierStatus。不同 D′ 即使新域 SAT 或包含全部原参数，也不给原请求偷换一个结论；当前原域结果保持 NOT_EXPLICITLY_REISSUED，应显式对原 caller 重新 qualification 和 assess。删去旧 BAD 不证明原域问题解决；增加 OPEN 不说明旧域原证错误；任何未知观察与未获来源资格均非原域删除。旧记录在其原来源/范围下保持历史结果，不能用新域覆盖。比较结果包含完整新 record，可显式保存为新的版本；无自动目录变动、探针、推送或运行许可。整个比较可用 compare --check 明确复验。

## 使用

    python3 -B scripts/sbs_current.py maintain intake --workspace /明确允许的/paint --request experiments/assessment-active/requests/selection-contract.json --qualification experiments/assessment-active/receipts/qualification-eight.json --proof experiments/assessment-active/receipts/selection-contract-proof.json
    python3 -B scripts/sbs_current.py maintain inspect --record experiments/assessment-maintenance/receipts/paint-original-record.json --workspace /明确允许的/paint --request experiments/assessment-active/requests/selection-contract.json --qualification experiments/assessment-active/receipts/qualification-eight.json --proof experiments/assessment-active/receipts/selection-contract-proof.json

compare 另外需要 --old-workspace/--old-request/--old-qualification/--old-proof，对应旧原件与记录；--workspace/--request/--qualification/--proof 为新。确切可弃源复现实例见阶段报告。intake/comparison 完整 canonical UTF-8 记录加换行采用统一 4 MiB 限额，超限拒绝生成。原核自己的回执和证明严格限额仍适用。

实际运行始终 UNKNOWN。无任意 source-language、跨调用、真实环境或无界域的资格自动推广；无 observation authority 或 probe 变更。目标维护的是**带条件、可复验证据及明确未复验部分的版本记录**，不是自动判断生产软件全局正确。
