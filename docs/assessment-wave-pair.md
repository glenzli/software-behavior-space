# 当前 Wave 有状态两次完成需求评估（阶段 73）

本轮将[阶段72的条件源资格](raii-release.md)接入原持久评估入口；没有新建
用户 CLI、应用执行器、通用 C++ 编译器或求解器。新固定 provider
CPP_CURRENT_WAVE_SERIAL_PAIR 使用实际允许 Wave workspace 中的 header 和
测试源字节，经阶段72既有 checker 独立复验；header 是归档 typed AST 的
当前字节匹配、caller 是固定 retained-owner 串行夹具文字和明确条件，不是
当前 typed 真实测试或生产回调源码全量资格。

    python3 -B scripts/sbs_current.py qualify --provider CPP_CURRENT_WAVE_SERIAL_PAIR --workspace /明确允许的/wave --source-request experiments/raii-release/request.json
    python3 -B scripts/sbs_current.py assess --workspace /明确允许的/wave --qualification experiments/raii-release/receipts/proof.json --request experiments/assessment-wave-pair/requests/g1-admitted.json
    python3 -B scripts/sbs_current.py verify --workspace /明确允许的/wave --qualification experiments/raii-release/receipts/proof.json --request experiments/assessment-wave-pair/requests/g1-admitted.json --proof experiments/assessment-wave-pair/receipts/g1-admitted-proof.json

已有 route-only CLI 不改，静态注册一项规范 descriptor 及独立 owner；旧
Python、TS、历史 owner、batch 与 maintenance/重发范围不扩展。本期
不是任意源码、任意 caller、stateless 参数名册或 batch provider。历史
校准不进入当前源资格和需求证明；不自动注册维护目录。

## 1. 资格消费与预算

原请求固定阶段72 source/caller/carrier/clock，实际源相对路径固定、
workspace 明确允许、限长、拒绝异常符号链接。实际 header 和原测试
（只保留语法 frontier）必须匹配原字节；当前测试漂移会保守拒绝这个
包含诊断的整个固定回执，不据此宣称 retained header 数学命题发生变化。
原核的来源、工具和依赖身份不改。独立 qualifier 是固定
scripts/raii_release.mjs --source；用前后稳定的有限原字节和资格 JSON
快照，现有 checker 每次 assess/verify **独立一次**，没有当前编译或
实际 callback 执行。只消费本事务中已复验的数据，不接受 wire 上
自称 checked 的报告或伪造源回执。

资格文件可能大于旧 2MiB 单次调用限制（本例 canonical UTF-8
2,626,293 bytes）。该 provider 明确输入/输出资格预算 8,388,608 bytes，
独立需求证明预算 4,194,304 bytes 并与持久 verify reader 匹配。
证明只绑定外部已验资格文件 byteSHA、seal、JSON 摘要、关系摘要、当前
实际源字节、独立请求和完整依赖；不把整个2.5MiB关系重复嵌入评估证明。
复验仍需要明确提供相同外部资格文件，重新核验并逐字段重构结果，不能只
凭 header hash 或资格摘要跳过原 checker。资格、报告和证明大小与源读取
限制分开；registry/router 及不相关 provider 文件不是本证明的原核前提。

## 2. 两次完成及独立 offer/执行需求

当前固定 252 个完整投影状态值形成 504 个 stateRef/slot 点（0、1）。
源资格给出 352 个已准入的 **release reset 完成→同一 owner、epoch、完整
中间状态→collect 方法完成**，每次已完成动作耗1，合计2；152 个
exact 声明 fixture offer=false，底层 reset/throw/reject、退出和真实状态
仍 OPEN，不假装成安全拒绝或已完成零动作。active null=N 仍为 engaged，
X 才是 absent。观察完整 before、middle、final、两次有序源 journal 与
typed outcome；组合发生在原已声明边界，不是一次方法，亦非原子行动。
事件按两次调用位置引用，不以相同 source anchor 当作同一真实出现。

独立需求 sbs.assessment-wave-pair-requirement/1 给出 role、where 选择式、
slots、forbidden 三值谓词、clock 和独立 goal。where 只可读完整
before/params；缺读是 UNKNOWN_SELECTION，不能当作 false 悄悄去掉。
forbidden 在完整已验 pair 上可读 before/params/outcome/afterPrefix，
afterPrefix 的 middle/final/journal/completedClock 都是此作用域的合格
投影观察，不声称实际调用可读。outcome.clearExpressionCount 是第二个
动作 source journal 的 clear 表达式出现次数，不是实际硬件写次数或
对象销毁次数。

- ALL_ADMITTED_PAIR_COMPLETIONS：只在明确 entered 点量化成对完成，未
  offer 点另记 OUTSIDE_ENTERED_DOMAIN；无非空合格目标域不能证 SAT。
- REQUIRED_OFFER_AND_PAIR_COMPLETION：独立要求选定 slot 在每个 before
  状态存在 offer；exact guard=false 是需求的反证，不是已完成调用。
  MISSING_REQUIRED_OFFER 的 completedClock/outcome=null，已验完整坏 pair
  则是另一种反证。
- ALL_REQUESTED_ATTEMPTS_COMPLETE：对独立选择的所有 requested 点要求
  完整且安全完成；未 offer 的实际尝试行为仍 OPEN_SOURCE。无已验坏
  完成而有 OPEN 则 UNKNOWN，不利用 required offer 的负结论来伪造执行。
- REPEATED_COLLECT_AFTER_SUCCESS：只在已有成对成功后请求下一/两次
  collect（additionalCollects=1/2）。旧资格没有另一个 collect-return→
  fresh collect-entry seam；保留完整已验前缀 clock2、第二次结果与完整
  后状态引用，下一序列序号3，下一 completedClock/outcome=null。任何要求
  最终状态/事件的独立谓词不在这个更短前缀上代求值，故 OPEN_CONTINUATION。
  原 pair false、未进入或无非空后续域也不会被写成重复安全已证。
  其他 goal additionalCollects=0。

全部点原来源目录仍在外部已验回执；报告保留 unfiltered 504/352/152、
独立选择计数/分类及可回查的源点、关系、共同端口、journal 摘要。
已知完整 pair 状态下监视读缺失只决定观察 UNKNOWN，不撤回已验完成钟；
allDeclaredCompletionsQualified 也包括已验坏完成，并不等于 SAT。
已证主需求时停止该目标的定向补证：原缺口计数和分类保留，
不为已决定的目标提出多余动作。实际运行/采证权限 UNKNOWN，
不进行真实探针。

## 3. G1/G2/G3 边界

G1 是指定 before 条件引出的完整 release→collect 结论，若需求真的说
“先有一个 false collect”，还必须独立资格化其共同调用之前缀，不能
从 retired 非空/reader 正值猜过去。单读者且 retired 非空的已进入
72 个点全部返回 true；正读者且 retired 非空的进入点同时含192个
两读者坏 pair。若要求所有单读者该类状态都必须提供 slot0，36 个
存在，36 个不存在；offer 反证与 attempted execution OPEN 分开。

G2 现在可检查局部 pair 的空 retired 不变量。重复 collect-only
仍未知；更不能替代任意无 publish 的 acquire/peek/release 组合。
G3 已验 pair 中只含一次 collect；零读者分支 clear 为一次源表达式
出现。请求成功后进一步重复 collect 仍需要独立 seam，原证明不
签发额外调用。不能用相同末态、已覆点的另一次独立观察、旧 complete
model 或 fixture 历史路径假冒当前连续源码资格。后续声明需要：
同 owner/epoch、共同完整状态、当前明确 caller 口径/offer、非干扰
frame、独立调用出现及完成时钟，另行核验。

真实测试有 assert 宏/生命周期/线程同步和可能 last-owner deleter
外效应；生产 callback、Qt 计时、并发控制权限仍 OPEN。不能把
原固定 retained-owner pair 的条件 SAT/UNSAT 当成实际生产结论。

详见[结果报告](../experiments/assessment-wave-pair/REPORT.md)和
[专项测试](../test/assessment/test_wave_pair.py)。
