# 共享状态的投影与反例

[依赖分析](analyze.mjs)从当前观察、动作返回、动作前提和初态筛选开始。它对需要保留的后态字段追踪更新表达式的自由变量，直到字段集合不再增长。若消去的写仍可能越界或失败，先保留该字段及其依赖。缺少别名或外部效果封闭证据时，分析返回未知。

有限求解器在依赖约简后才看剩余状态与参数。它按当前观察、动作返回与动作是否允许分组，再分裂仍能被后继区分的状态。反例搜索在约简表上找到共同动作序列。 [投影实测归档](evidence.json)

Shadow 的显示分析使用七位。把空闲预热也纳入时，九位都影响答案。固定原七位可见的情况下，单看显示分析有 128 类，合看有 129 类。只观察返回时，分别有两类和三类。加入合成的清除待分析动作后有四类。取两个都允许显示分析、都拒绝预热的初态。先清除待分析，再问预热，可以区分单纯在等候与状态任务仍在运行。合成动作仅用于这个模型对照。

两项自动保存动作只需请求位。两位关闭意图先检查无写入及所有原件采集帧保持，再计算返回和请求位的投影。另将两张首步表按全后态拼接得到八段 `request` 后接 `clear`；独立的连续原件采集见[续行记录](../continuation/evidence.json)。

[预算对照](scale.json)为显示分析的九位加入 40 个合成诊断位，理论有 562,949,953,421,312 个输入。一次本机记录中，依赖约简耗时 0.92 毫秒，余下 128 格求解 6.53 毫秒。同预算要求保留全部字段时，约 0.23 毫秒后在枚举前报告未知。原件录制后处理的显示、显示加预热在保留七位时，分别记录依赖分析 0.31、0.14 毫秒，约简计算 4.19、22.82 毫秒。`--check` 重算所有结构结果并仅排除可变耗时。

[草稿与日志](flush/evidence.json)从 Python AST 提取局部新日志的条件追加。普通返回与至多一个日志事件编码为 `OK∅`、`OK0`、`OK1`。八个原件输入逐项核对普通返回、三位后态和日志。只观察 `draft` 并忽略日志有两类。保留日志后有四类，需要 `dirty`，可以省去 `parity`。删写和改错追加条件均得到合同反例。这份实验只涉及局部日志值。

[追加对照计划](control-plan.json)预先固定 Python 两个非法方向值与 Storybook 三段字面历史。Python 的两个域外值均抛 `ValueError`。[方向异常记录](python-boundary.json) Storybook 的两条普通撤销在具体返回值上可区分，重命名后等值关系相同。夹具注入克隆异常时，撤销已移动游标，关闭回调异常后仍可重做。[历史原件记录](storybook-boundary.json)

```bash
node experiments/compile/projection/test.mjs
node experiments/compile/projection/scale.mjs --check
node experiments/compile/projection/flush/check.mjs --check
node experiments/compile/projection/archives.mjs --check
node experiments/compile/explorer/build.mjs --check
node experiments/compile/explorer/test.mjs
```

交互脚本在 Node 的最小 DOM 夹具中验证控件和 512 对数据。浏览器工具的本地文件协议限制阻止了桌面浏览器实测。
