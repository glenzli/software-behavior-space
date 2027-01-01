# Python 退出观测与最大已证明入口域（Stage96）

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
