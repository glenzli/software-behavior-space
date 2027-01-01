# 有序 IR 与离线接口

[预先约定](protocol.md) · [技术细节](../../docs/retry.md) · [交互复验](explorer/index.html)

程序格式是 `sbs.retry-ir/1`。`state` 声明 `int`、`bool` 或 `string` 字段，`operations` 把动作名映射到 `{params?,body}`。表达式使用[带类型的前缀式](../../src/compile/ir.mjs)，可读取状态、参数或已经绑定的局部值。

| 指令 | 字段 | 顺序语义 |
|---|---|---|
| `let`，`write` | `target,expr` | 块内捕获值，或立即写入声明状态 |
| `if` | `test,then,else` | 进入已确定的一支 |
| `call` | `name,args?,ok,fail` | 先求实参，再按调用脚本顺序取结果 |
| `emit` | `event,values?` | 追加可观察外部事件 |
| `open`，`settle` | `name` | 建立或消化待完成的回调义务 |
| `return` | `value?` | 正常返回，无值记为 `null` |
| `fail`，`throw`，`block`，`unknown` | `reason` | 业务错误、抛出、明确阻止、证据不足 |

指令可附 `at:{file,line}`。读取前端归档时，已执行的写入、调用、事件和回调操作需要绑定已登记的文件。退出轨迹保留已经产生的写入、外部事件及仍未履行的义务。

格式 `sbs.retry-contract/1` 的契约给出 `initial` 的有限前态列表 `{id,state,pending?}`。`requires` 约束初始态，`retryRequires` 约束失败及显式 `recover` 后的状态。每步是 `{op,input?,calls?}`，调用结果为 `ok` 或 `fail`，多次调用用数组。基准 `baseline` 与 `retry` 使用同一成功动作串。`failure` 是同一逻辑请求的前缀，可用 `environmentInputs` 指定故障环境可改变的实参。失败段末步须匹配 `expectFailure`。`accept:{type,expr}` 可检查末次 `result`。`observe` 选择状态、事件和返回。失败后仍未完成的义务阻止直接重试。

~~~sh
node experiments/retry/cli.mjs analyze experiments/retry/storybook/plan.json experiments/retry/contracts/undo.json
node experiments/retry/cli.mjs analyze experiments/retry/storybook/plan.json experiments/retry/contracts/restore.json
node experiments/retry/cli.mjs conflict experiments/retry/contracts/policy-ir.json experiments/retry/contracts/policy.json
node experiments/retry/laws.mjs --check experiments/retry/evidence/laws.json
node experiments/retry/check.mjs
~~~

`refine` 按合法性、退出、声明观察与后继细化，缺边时完整分区保留未知。`rename` 在指定状态、实参、回执和事件位置穷举声明的双射，同时计算原子首现型。`conflict` 要求同一候选同时满足观察组的所有起点，并报告有限真值表上的最小冲突核及逐项删除见证。三种查询支持 `--check result.json` 重算和对照。
