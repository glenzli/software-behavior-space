# 70期：现有评估结论的定向补证视图

原 Stage50 source ledger、Stage53 封装、Stage59/65/67/68 provider owner
和已有原证书不改。持久入口 scripts/sbs_current.py 只增加一个可选
展示开关。新增纯消费者 src/assessment/actionable.py 在原 owner
成功 issue/check 后附加输出，旧 report 保留所有字段/结构，未额外
调用原核。当前只处理 Storybook driver command 归档，不注册新 provider。

| 固定来源及需求 | 条件主状态 | 成组终端安全闭合支持 | 下一步 |
|---|---|---:|---|
| 阶段0，abort-A 必需，H=due=2 | UNKNOWN | 1 | 已匹配下一批准归档 A |
| 原证明接入 A 后 | SAT | 不需要 | 停止 |
| 阶段1，无过滤 H=due=2 | UNKNOWN | 1 | 已匹配下一批准归档 B |
| 原证明接入 B 后 | SAT | 不需要 | 停止 |
| 阶段0，abort-B 必需，H=due=2，下一 A 不匹配 | UNKNOWN | 1 | 停止，不能跳阶段 |
| 阶段0，abort-A 必需 H=due=2，无批准后续 | UNKNOWN | 1 | 停止 |
| 阶段0，两个 abort 必需 H=due=2，无批准后续 | UNKNOWN | 2 | 停止 |
| 阶段0，abort-A 必需 H=due=3 | UNKNOWN | 未签发 | 首 OPEN 早于终端，CANDIDATE_ONLY |
| 阶段0，H=1,due=2 | SAT | 不需要 | 停止 |
| 阶段0，H=3,due=2，abort-A 必需 | UNSAT | 不需要 | 原乐观上界失败，停止 |

A/B 同源语法位置但不同源点身份，不共享取得许可。两份旧条件证书
仍分别通过原 owner 复验；历史先构造的补证视图完全不依赖后续结果，
而后续已核验 rebind 只单独联结其实际归档结果，不产生真实运行结论。
确认已证主需求不额外调用 terminal support，其他未知不覆盖其结论。
H=3 保证失败调用既有原归档求解证明，未运行应用或实际源码；只签发
既有范围的条件结论。

6 个专项测试通过，覆盖既有归档精确结构、两种阶段阻断、终端合取
与提前 OPEN 回退、主决定时短路、3 个原报告及7个阶段身份篡改控制、
一次原 issue/check 调用和失败不展示。普通入口兼容、unsupported
provider 不尝试原核。两次固定视图生成字节一致。没有新原核、源资格、
探针或运行时读取授权；实际运行 UNKNOWN，实际采证代价未获证。
详见[边界](../../docs/assessment-actionable.md)。
