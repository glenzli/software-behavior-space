# 已核验需求的定向补证视图（阶段 70）

[核心数学规范 II.7](sbs-core-spec.md)区分语义补证支持、可排除伪连接、
真实合格坏路径及允许采证计划。本期只在已经接入的 Stage50 Storybook
归档提供者上消费其现有独立需求证明，不增加源资格、全局求解器或执行器。

    python3 -B scripts/sbs_current.py assess --request experiments/assessment-entry/requests/storybook-policy.json --actionable
    python3 -B scripts/sbs_current.py verify --request experiments/assessment-entry/requests/storybook-policy.json --proof experiments/assessment-entry/receipts/storybook-policy-proof.json --actionable

`--actionable` 是唯一额外可选输出；与 assess 的 `--proof` 互斥。
未使用它时，入口精确走原路返回旧报告或证明。当前只支持
STORYBOOK_COMMAND_ARCHIVE，其他提供者（包括当前原件、batch）不冒充本
命令时钟的支持模型。原 entry_catalog owner 仍独立 issue 或 check 一次；
只有成功返回后的本事务内才调用展示消费者。新顶层 actionable 是独立
派生视图，不修改/重签旧 nativeReport、原证书、provider descriptor、登记
影响目录或旧固定工具集合。不持久化为新的源证明；原证书仍由原 owner
核验。视图绑定父 entry seal、nativeProofRef、独立来源/需求请求、原
typedScope、每阶段 semantic/monitor/product/native seal，以及展示规则
文件身份。禁止用自称 checked 的外部 JSON 替代原 owner 成功核验。

## 决策与两类代价

- 只看**主需求**。条件 SAT 或 UNSAT 已有原下界、乐观上界失败或无过滤
  前缀证据，立即停止本目标补证，最低附加允许采证单位为 0。其他主张
  尚未证不影响本条件结论。此处不是完整实际系统结论。
- UNKNOWN 保留原 gapPlan 的精确源行、点、prefix、缺口、完整产品上下文
  引用、资格及授权。相同源位置不合并不同点。缺失监视观察、未闭合
  调用退出、真正模型坏迹、投影伪连接不是同一类补证；本受限消费者
  只处理 Stage50 当前源 OPEN，不为其他类别虚构补证方式或时钟。
- 可用的数学支持与可执行的归档采证依赖不同。对于只有最后一条命令
  才遇见首 OPEN 的完整已声明产品，令变量表示某个源点在相关终端
  监视上下文的**完整安全闭合已获得独立资格**。不读取将来归档结果，
  不认为一次物理样本足以成立，不把环境结果当作控制选择。
  在已知通过前缀、固定动作菜单、原强制提供规则下，有限命令后向
  合成 AND（全部必需动作，且必须非阻塞）和 OR（可保留动作），
  无过滤则对全部动作合取；条件安全闭合的极小支持按并集反链计算。
  最小性只在声明的成组安全终端闭合单位下成立，绝非所有可能部分
  证明、当前未知真实执行或实际耗时的全局最优。更早的 OPEN 没有
  独立后续模板时只报 CANDIDATE_ONLY；上限 512 产品行、4 源单位、
  8 命令（原 Stage50 时域）。超限回退，不展开无界反链。
- 继续归档采证仍只能由原 owner 执行当前批准且匹配的下一源点；视图
  仅表示已有匹配与不同限制。全计划最优合法代价不自动成立（null）。
  若匹配单一候选恰为一个条件充分支持，只表示假定它获得完整安全
  闭合，一次该归档 admission 即够；不表示真实探针/时间成本，
  不表示必然成功。未匹配/未批准仍 UNKNOWN，不绕过阶段。
- 只对已经被原 owner 接入的历史两阶段证明，在分别构造两阶段视图
  后附接其已核验 rebind 证据与随后主需求状态。历史视图标记
  HISTORICAL_PRE_ADMISSION、实际已接入记录标记
  ARCHIVED_REBIND_CHECKED_BY_OWNER；当前最终阶段标记 CURRENT_FINAL_STAGE。
  无已验后果则 evidenceOutcome=UNREACHED，afterAcquisitionStatus=null。
  不因一个目标被选中就声称已核验证据。

本视图不授予读/执行/实际探针许可，不改变旧 owner 计划，也不创建
新源码行（当然原 owner 仍可合法复用旧归档）。所有实际运行状态
UNKNOWN，actualProbeAuthorized=false，actualProbeExecuted=false，
实际代价 null。其条件支持/视图依赖可以独立失效，不能改写原证书
的历史资格。

## 验证

见[固定模型报告](../experiments/assessment-actionable/REPORT.md)和
[派生视图对照](../experiments/assessment-actionable/receipts/views.json)；
后者不是新的源证明。聚焦验证：

    python3 -B -m unittest discover -s test/assessment -p test_actionable.py -v
