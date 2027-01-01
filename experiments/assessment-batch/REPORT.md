# 阶段 68 · 一次静态来源重验，能复用多少独立需求判断？

## 实际来源与相同评估口径

沿用持久 scripts/sbs_current.py assess/verify，新请求类型限定同一 current raw provider、同一源文件、独立有限 caller、同一原始 raw 资格回执。真实当前 Paint tools.ts SHA 414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae 和 Shadow research_dng.py SHA 19cfee436df2a68f8acf497e06f0a4ef5c43dc02ed84ab346c9505a0386d3ed4，经原 static qualifier 在实际允许的 workspace 上各批的 issue/verify 均通过，与已归档原始字节一致。没有运行任何应用、源模块、物理探针或增加真实运行权限。

| 同一 source/qualifier 的独立需求 | 逐项结果 |
|---|---|
| Paint TS 完整八点，2 项 | 选择工具集合要求 SAT8；禁止 mask 选择 UNSAT（1 BAD，7 PASS） |
| Shadow Python 完整六点，3 项 | 精确值和 ValueError 消息 SAT6；无异常要求 UNSAT（3 BAD，3 PASS）；必须观察正常返回值的要求 UNKNOWN（3 UNKNOWN_OBSERVATION，3 PASS） |
| Paint TS 混合三点，2 项 | 接受项 UNKNOWN（1 PASS，2 OPEN_SOURCE）；禁止已知选择结果 UNSAT（1 BAD，2 OPEN_SOURCE） |

同一批内源资格及 typed ingest 各只调用一次；每条独立需求原 monitor 均真实执行。对照各自原单项 proof 的明确 verify：完整共同 qualifiedRoster/sourceQualification 相同，每个 requirementRef、classification、counts、primaryStatus、已知坏见证、frontier、clock/complete/domain 与不具备组合资格的字段逐字段相等。没有合并独立谓词、简化/筛除边、猜测未支持输入。混合两个 OPEN 依然没有完成步，即使另一项已找到条件反例；Python 三个有资格的异常出口的未观测值仍是未知观测，条件完成钟为1。候选诊断不等于观察权限，实际运行 UNKNOWN。

## 同目标 explicit check 时间与计数

比较的是相同现有 source checker、相同已资格化输入域、原独立 monitor 的 proof check；不是实际代码执行，也不比较不同保证。用可弃 workspace 拷贝完全相同的源字节，单 Python 进程交替 batch-first / singles-first，各自真实调用原 qualifier 子进程（含进程启动），覆盖相同独立需求。剥离输出文件 I/O，不包含预先签发证明成本。计时 wrapper 仅记录原调用次数和墙钟，不修改 checker 结果。原核、roster、monitor 及完整结果比较见 receipts/comparison.json。

| 场景 | qualifier / ingest 次数（单项→批） | monitor 次数 | 单项 wall ms | 批量 wall ms | qualifier ms（单项→批） | ingest / monitor 分别 ms（单项→批） |
|---|---:|---:|---:|---:|---:|---|
| TS 2项（3轮中位） | 2→1 | 2→2 | 323.86 | 161.88 | 307.49→152.67 | 0.581→0.298 / 0.261→0.227 |
| Python 3项（3轮中位） | 3→1 | 3→3 | 275.22 | 92.94 | 257.70→85.91 | 0.481→0.165 / 0.363→0.287 |
| 混合 TS 2项（1轮 OPEN 对照） | 2→1 | 2→2 | 318.85 | 159.30 | 305.43→151.58 | 0.224→0.105 / 0.112→0.088 |

TS 三对总时间（批/单）162.28/324.37、161.88/323.86、161.69/323.80 ms；Python 94.27/275.22、92.94/274.98、92.89/279.26 ms。当前差异主要来自重复原资格 subprocess；实际监视器次数未省减。该测量没有构建全应用 BIL、物理运行、跨事务维护或大模型搜索成本，不推广到任意程序或不同源作用域。后续源/工具/作用域改变仍需新资格；有多个独立需求可以同事务共享原 checker 的验证结果。

## 可证伪控制与兼容

八项聚焦测试通过（1.253s，非性能基准），验证实际 native qualification count=1、ingest=1、monitor=n、完整结果；同源独立源/观察缺口；重复/不合法列表、跨时钟、错输入域或跨 provider 旧回执、顺序变化、重新密封假单项结果、消费期间可弃源/回执漂移、共同 roster 被修改均拒绝。独立审核发现大 proof 签发与 replay 的文档预算原先可能不一致；最终 owner 统一 canonical UTF-8 proof 加换行的 4 MiB 限额，超限不签发。三个原件批 proof 为 109254、63161、87508 bytes，降低限额的真实小输入负控（1024 bytes）拒绝签发，多字节边界与输出换行计数测试通过。修复后重新签发三个 proof、复验并重新执行上述同目标有限计时，非移用旧时间。原 Stage65 owner 的直接旧 proof check 保持原报告，旧 Stage67 Python 及注册 owner 不改；同一个持久路由只新增格式分支，不另造 CLI。当前依赖集合选择自己的 descriptor、原资格/消费 owner 与工具，不牵入不相干 provider 或路由。未自动登记影响名册、执行补证计划或提升实际运行。不同来源/多次调用/method/符号域需要独立新资格，不因 batch 而通用。
