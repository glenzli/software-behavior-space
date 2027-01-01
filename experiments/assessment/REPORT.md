# 阶段 50：Storybook 独立需求自动评估

## 真实档案输入与实际执行

按固定的已验收 Storybook 源账本 experiments/obligation/receipts/storybook-source.json（SHA-256 3c451e4d3d7da4a7c8e280f0b242aa80e7469dfa8fdb8dfc1e5056ab4e059cdc）及对应冻结 BIL 运行。源字节摘要 c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50。不读生产运行状态、不运行应用、不增加源码宣称；原生源、义务和环境证明核不改动。新入口只是组合接入。

| 独立请求 | 允许阶段 | 实际接入阶段 | 主查询及结果 |
|---|---|---|---|
| demand-rebind | 0, 1 | 0, 1 | H=2、due=2、abort-A 强制的非阻塞策略，UNKNOWN → SAT |
| no-advance | 0 | 0 | 同需求，UNKNOWN（未允许读取后续档案） |
| unmatched-next | 0, 1 | 0 | 改为 abort-B 强制，UNKNOWN（下一证据是 abort-A，不匹配且不得跳阶段） |
| unrestricted-rebind | 1, 2 | 1, 2 | H=2、due=2、always=[] 的无过滤前缀安全，UNKNOWN → SAT，safeThrough=2 |

四个请求与完整组合证明分别保存；demand-rebind-report.json 是独立 --check 主证后的机器报告。

主请求在 stage 0 的未过滤源目录为 4 状态 × 6 动作 = 24 行，未知 4 行；完整产品 9 状态 54 行。下界失败证据从 start-A 到 abort-A，第二步遇到具有已知前缀、但无后继的原始未知行（state_1）。候选定位于 app/src/components/studio/useIllustrationQueue.ts:921:7 的 events.once.abort；对应前缀、义务身份、年龄和源行散列同时入证。下一批准阶段的既有探针证据精确匹配（归档证据 ID 38a5806f38cce7d96559890fe6098bec1b1291b198cc863029ebdb973fc44ee5），记录为 caught-exception-live；这里的 live 是既存档案的结果名称，不是本次在线探测。

以原生证据核检查后，源变更恰好一行（先 20108a8f88309fcd68e0678b93ba173a013319b6b1e7686c20363c9c7492981e，后 848e305995bd8c73fc76bd0bac78d6ce5bd077c21bcbc47a96564c604aa2d0ab）。9 个完整产品状态值前后不变，同一源点关联发散的 3 个产品上下文（年龄 0、年龄 1 的两个不同出生身份）；这 3 个产品行由 unknown 变为 pass，51 行原样保留。新源目录仍有 3 个未知。重新计算主策略下界成功，保留 35 个 H=2 动作字；这是条件策略的有限调度字数，不是实际流量，也不是下界/乐观上界已完全一致或全局最大精确。无过滤查询仍 UNKNOWN、safeThrough=1（start-B, abort-B 的未知前缀）；不能把策略 SAT 改写为软件所有行为安全。

无过滤独立请求从 stage 1 出发，目标是同一 H 和 due 下无过滤前缀安全。它需求的下一点恰是 abort-B；匹配的 stage 2 后，已声明原生模型在 H=2 安全，safeThrough=2。原生结果同时显示已知坏前缀距离 3，并明确它在本次 H 外；不是全时域保证。

## 失败控制、验证与限制

聚焦单元测试 6 项全部通过，约 0.292 s（一次本机离线运行，仅作验证记录非性能基准）。覆盖前述四请求、源/时钟/观察 pins 漂移、语义阶段错绑和跳阶段拒绝、主查询已证即停止、乐观上界不可行的 H=3 场景，以及伪造探针/实际运行声明后重算摘要仍被拒绝。

主证明及报告以固定输入重放逐字段校验；独立后续的报告不能伪造为先前已批准源证据。无漏洞穷举、独立需求全集、最低成本采样、端到端速度提升不在本实验结论中。实际 runtime、可用控制/观察权限、真实源码覆盖和未解释后续都保留 UNKNOWN。本阶段没有执行新探针，没有读取真实运行时状态。详见 docs/assessment.md。
