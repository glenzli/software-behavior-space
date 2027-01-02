# Python 退出观测与最大已证明入口域（Stage96）

在方向映射表中，只把输入 0 的对应值从 1 改为 2，保持同一组六个验收输入和要求。原版六点均满足精确映射要求，修改版五点仍满足、仅输入 0 不满足；禁止异常的要求不变，两版都在相同三个输入上发现违反。另两项独立需求各有三个输入缺少所需的返回值或异常信息，因此仍不能判断，不能把缺字段当成通过。下文分别用 S、V、J 表示已验证满足、已发现违反、尚不能判断；这些结论仅针对固定源码、声明的六点和一次隔离调用，真实应用未验证。

本实验将[可观测安全入口](observable-safe-entry.md)的固定有限域结论接到已有 Python 原始源码资格器和单调用 monitor。没有增加 parser、求解器、current provider、维护分支或运行时门控。不是实际用户仓库的调用保证。

- 唯一源码输入是仓库已有的归档 `research_dng.py.txt`；两个新建临时源码根使用原文与唯一字面量修改 `0: 1 → 0: 2`。调用者、其六个精确 builtin int 输入、时钟及四个独立需求不变。
- 每版本一次现有 `raw_python.qualify`、一次 `current_batch.checked_roster`；后者独立重检（共四次静态资格调用）。四个需求在同一独立合格且未过滤的 roster 上由原 `roster.assess` 评估；原 monitor 的 READ 尝试经转发记录，不另写表达式求值器。前后绑定两个各自规范的临时根、源字节、资格收据、需求和工具；归档身份只用于对照，未充当新资格证据。
- 源证据的分支全覆盖及逐入口完整单例 upper/coherent lower 分开保留。标准的 RETURN 与 RAISE 都是一次完整条件调用；缺字段不是缺少源完成。

预先冻结的独立 oracle 预测，随后与一次独立静态验证完全一致：

| 需求 | 原版 S/V/J | 修改版 S/V/J | 全六点结论 |
|---|---|---|---|
| 精确 typed map | 6/0/0 | 5/1/0 | SAT → UNSAT |
| 禁止异常 | 3/3/0 | 3/3/0 | UNSAT → UNSAT |
| 未加 guard 的 return value ≠ 99 | 3/0/3 | 3/0/3 | UNKNOWN → UNKNOWN |
| 未加 guard 的 exception message ≠ sentinel | 3/0/3 | 3/0/3 | UNKNOWN → UNKNOWN |

S 是逐点已证 good，V 是同一合格条件范围的 lower bad，J 是未决（这里由 monitor 缺字段）；四个需求不共享各自的 S/V/J。每个版本仍有 6 个合格条件退出、0 个 source OPEN。原版和修改版共有五个相同 typed outcome，但全部六个局部表构造 journal payload 变化，不能据此传递旧源码资格、joint journal 或 witness。此版仅做独立的新旧源资格和 readout 比较，不实现数学 transport preview。

对每个独立需求，在声明的六点域和给定确定性入口观测函数 O 上，从 S 得到最大已证明的 O-饱和子域：仅纳入全属于 S 的完整纤维。含 V 的纤维为 hard block，只有 J 的阻塞为证明未知。入口观测只允许常量、输入成员关系 `x∈{0,5,6}`、再增加 `x=0`、精确输入四种菜单；没有把调用后的结果、异常信息或 journal 当作入口传感器。对修改版精确 map，四菜单纳入点数为 0、3、5、5；成员纤维 {0,5,6} 的整体阻塞来自当前修改版 x=0 的合格 lower BAD，不是根据旧结果或事后输出推测。新增 `x=0` 才能保留 5、6。空子域不能证明非空服务，子域也不是原全输入需求的证明，更不是实际最大安全区域。

[冻结方案及 oracle](../experiments/python-orientation-entry/PLAN.md)。固定的 `python3 -B experiments/python-orientation-entry/check.py` 调用资格器进行静态 AST 分析，不执行模块或应用。仅在独立授权的验证窗口执行；已执行一次授权静态验证，退出码0；四次资格调用、48 个原 monitor 结果、91 次 READ（含12次缺字段）、96 个纤维、19 项拒绝控制均与冻结 oracle 一致。见[实验收据](../experiments/python-orientation-entry/receipt.json)。该收据不是公开 current_batch proof、跨事务缓存或真实根的持续授权，临时根在记录后销毁。实际 caller、runtime、连续调用、物理时间、域外行为、真实入口控制权限均未证，`runtimeGateAuthorized=false`。

## 方向映射的日常复验入口

本例只检查 `_orientation(libraw_orientation)` 在六个声明的精确整数 `[-2,0,4,5,6,9]` 上的单次调用。已验收实验的 [receipt.json](../experiments/python-orientation-entry/receipt.json) 是固定两版源的历史静态核验记录；其中 `results.original/edited.assessments` 按 `goalId` 选择需求，`maximumCertifiedEntryDomains` 给出四种前置观察菜单的已证入口域。精确方向映射需求的覆盖点数如下：

|观察菜单|原版|唯一字面量修改版|
|---|---:|---:|
|常量|6|0|
|输入属于 {0,5,6}|6|3|
|再区分输入是否为 0|6|5|
|精确输入|6|5|

修改版全六点需求仍为 UNSAT；五点子域不是全域保证，也不是实际入口门控。

若要以现有公共 CLI 复验同一固定单调用需求，可在另行获准的静态验证窗口采用以下已有入口（本次文档整理未执行这些命令）：

1. 依据 [FIXTURES.json](../experiments/python-orientation-entry/FIXTURES.json)，在新的、明确许可的临时源码根 W 中，按固定相对路径 `tools/raw-highlight-oracle/research_dng.py` 放置完整归档源字节或已登记的唯一字面量修改版，核对其相应 SHA-256；不要修改真实应用源码。
2. 从 [REQUESTS.json](../experiments/python-orientation-entry/REQUESTS.json) 选取 `original` 或 `edited` 的完整对象，保留全部字段保存为 R.json（已有 `sbs.assessment-current-batch/1`）；将其 `qualificationRequest` 对象保存为 Q.json。保持六个输入、调用合同、四个独立需求及顺序、单次完成时钟和观察合同不变。
3. 使用现有[当前源入口](assessment-current.md)与[批评估入口](assessment-batch.md)，分别签发、评估并独立复验，保存本次源字节及 Q/R/QUAL/PROOF 文件：

   ```sh
   python3 -B scripts/sbs_current.py qualify --provider PYTHON_CURRENT_RAW_CALL --workspace W --source-request Q.json > QUAL.json
   python3 -B scripts/sbs_current.py assess --workspace W --request R.json --qualification QUAL.json --proof > PROOF.json
   python3 -B scripts/sbs_current.py verify --workspace W --request R.json --qualification QUAL.json --proof PROOF.json
   ```

### 怎样读这些文件

先看同一原版六输入上的既有公开成品：[源码资格 QUAL](../experiments/assessment-current/receipts/qualification-orientation-six.json) · [三项独立需求 R](../experiments/assessment-batch/requests/python-three.json) · [批证明 PROOF](../experiments/assessment-batch/receipts/python-three-proof.json) · [已复验报告](../experiments/assessment-batch/receipts/python-three-report.json)。它们是已发布三需求原证的例子，不是上文 Stage96 四需求实验收据，也不代表新的源码根已获得资格。

|步骤|产物与阅读位置|
|---|---|
|源码与范围|W 中的源字节和 Q 的 source/entry/caller 明确本次源版本、入口、独立调用者及输入域。|
|抽象行为|QUAL 的 relation.scope、controlCoverage、rows 描述已获资格的行为关系：前提与分支覆盖、逐点 params/branch/outcome/exit/journal 以及 Rminus/Rplus 对应的证据范围。它不是运行原函数得到的调用日志，也不是整个应用的行为模型。|
|独立约束|R 的 requirements 中各自的 goal/clock/observation/forbidden 表达要检查的需求；要求独立给定，不以源码当前结果定义“应该怎样”。|
|评估与复验|PROOF 保留 sourceQualification、qualifiedRoster、工具与各需求结果；verify 的 JSON 报告按 requirements 中每项的 requirementRef 对应原要求，在 result 中查看 primaryStatus、counts、classified、qualifiedBadWitnesses 和 frontier。checked 表示该 proof 已独立重验，不表示每项需求都满足。|

既有三需求报告依次为 SAT（6 PASS）、UNSAT（3 PASS、3 BAD）、UNKNOWN（3 PASS、3 UNKNOWN_OBSERVATION）。SAT 仅表示所声明的完整合格输入范围内本需求成立；UNSAT 有同条件下的合格坏见证；UNKNOWN 保留未获证的范围或观察缺口。OPEN_SOURCE 不具有合格完成时钟，UNKNOWN_OBSERVATION 则可能已有条件完成但缺所需字段。本例状态仍为 actualRuntime UNKNOWN。

上述已核对的公共入口提供这种有来源的有限行为关系与结构化 JSON 报告，而非任意项目的自动全量状态/动作扫描、任意语言源码的统一自动行为转换、自动推断独立需求或完整软件/连续调用保证；本路径亦未包含已验收的统一自然语言或图形报告入口。更广的抽象、多步关系与观察精度研究应查看其各自[已验收范围](source-qualification-coverage.md)，不能用历史实验替代当前入口的来源资格。

公共批评估报告提供各项原需求的状态、逐点分类和证据引用；它不包含本实验的入口纤维报告。若需重现固定的四菜单/纤维结果，仍用上文已有 `check.py` 实验入口。旧实验的临时根已销毁，其收据（`publicBatchProofIssued=false`）不得当作公共批证明或新根的已验证资格。每份新评估以本次确切源码、请求、资格回执、原 owner 和工具为边界；相同数值结果不代表旧收据身份相同。不运行原函数或应用，不扩大到域外输入，不据此取得真实运行或门控授权。
