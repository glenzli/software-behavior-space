# 第四十二期：同一个局部动作接口怎样接住不同语言

## 1. 实际产出

接入两个已封存的真实来源，不运行任何原生编译器或应用。保留既有编译与求值内核，新增源资格适配、局部动作证书与有序效果/控制检查。

| 源切片 | 明确局部时钟 | 已知投影格 |
|---|---|---:|
| Wave C++ collectRetired | 完成的串行方法边界 | 6/6 |
| Shadow Rust claim1 | 同一原子对象的第一次 CAS 边界 | 3/3 |
| Shadow Rust claim2 | 同一次调用观测 CANCELLED 后的 CAS 边界 | 2/3（另 1 格仅在单调前提下不属入口） |
| Shadow Rust cancel-gate | CAS 取消前缀边界 | 3/3 |

合计 14 个有资格的投影格，另 1 个条件域外格；3 个独立切片未翻译/未获证，R⁺ 明确 OPEN，不能限制在已知有限载体中。没有根据任何用户需求剔除失败分支。没有改变旧文件或扩大原作用域。

### Wave：六个格子不是六次运行

| 读者计数 | 退休列表非空 | 后态非空 | 返回 | 已归档真实 collect 数 |
|---:|---|---|---|---:|
| 0 | false | false | true | 10 |
| 0 | true | false | true | 14 |
| 1 | false | false | true | 32 |
| 1 | true | true | false | 72 |
| 2 | false | false | true | 28 |
| 2 | true | true | false | 96 |

全部 252 条实际 collect 前态、后态与返回匹配六格；同时核回其它夹具态 frame（fuel/current/callback/readers/slots）。第三十八期全部 1,402 条原生记录、原件完整字节、六个类型字段及 13 个 AST 操作锚点由旧入口先重新核验。此处只将其中 collect 操作链编入共同 guard/后态/结果 IR，来源范围不扩大。

零读者且原列表为空时，标量非空位前后都为 false，仍保留 clear 的局部 referent write。若只比较值会漏掉该实际源操作，不能由标量恒等声称没有写入。效果账本顺序 read(count)、条件 clear、read(empty)、exit 来自原 AST，不报告任何新的实际运行时序或析构事件。

generic Clang lower 仍 UNKNOWN；本期的 publish-untranslated 表示这个共同标量 adapter 未翻译所有权移动、指针引用和连锁调用，不否认第三十八期曾在更专门夹具内核过 publish。

### Rust：CAS 步，不能冒充函数步

旧 Rust 源归档 shadow-preview-cas 的文件清单、原始源码跨度及 syn AST 原方法和取消门槛由原纯 Node 离线资格入口重新核验。没有执行其 build-pinned.sh 或原生 probe。三条新动作绑定同一具体 Arc<AtomicU8> 的符号化资源和固定代次，旧作用域条件下 8 个合法格逐项与已有结构证据对照；另 claim2/ACTIVE 明确不在单调、同调用入口条件内。

| 入口 | 原生命周期 | 新生命周期 | 局部退出 |
|---|---|---|---|
| claim1 | ACTIVE | TERMINAL_CLAIMED | Completed |
| claim1 | CANCELLED | CANCELLED | 读到取消，进入同一调用 CAS2 |
| claim1 | TERMINAL_CLAIMED | TERMINAL_CLAIMED | TerminalAlreadyClaimed |
| claim2 | CANCELLED | TERMINAL_CLAIMED | Cancelled |
| claim2 | TERMINAL_CLAIMED | TERMINAL_CLAIMED | TerminalAlreadyClaimed |
| cancel-gate | ACTIVE | CANCELLED | 只到成功 CAS 前缀，外部尾部 UNKNOWN |
| cancel-gate | CANCELLED / TERMINAL_CLAIMED | 各自不变 | 门槛失败，已知早退 false |

成功 CAS 账本是同一位置 RMW + AcqRel，失败是同一位置 read + Acquire。不能把 CAS1 的 CANCELLED 失败退化为真正完成整个 claim，不能把成功 cancel gate 当作已取消 renderer 或已发出外部信号，不能把相同 token 当作相同 Arc 资源。作用域外的跨对象/代次、外部信号、完整 callback/lookup/调度仍是 UNKNOWN。

既有旧 native 归档中的 189 次短序列、774 次调用及并发夹具资料仍被绑定。它们不是本次新 native 观测，也不等于所有调度下的生产保证。旧 CAS/AST 结构本身保留局部来源资格，新的共同关系只服务于同一限定微时钟。

## 2. 工具接口与复验

共同 [compileCut](../../src/qualified_cut/compile.mjs) 不含应用名称或语言分支。它复用既有 BIL 类型与求值，核对 guard 互斥全覆盖、位置身份、前态读资格、写集合和源事件顺序，再给出原始 R⁻/R⁺ 的有限局部投影信息。语言适配器仍分别负责 [frontends.mjs](../../src/qualified_cut/frontends.mjs) 的源码绑定/旧 IR 映射。所有省掉的真实状态与不完整作用域显式留作边界；共同切片结果不宣称生产运行或可随意交给全程序策略求解。

项目根目录：

~~~sh
node --max-old-space-size=192 scripts/qualified_cut.mjs --check experiments/qualified-cut/receipts/proof.json
~~~

该命令只用旧已受阅字节、归档 AST 与 Node 已有 IR 求值器。省略 --check 可从这些固定入口发新候选到标准输出。不读取正在编辑的应用，不搜索新仓库，不执行新原件，不运行外部网络、Lean 或原生编译。

~~~sh
node --max-old-space-size=192 --test test/qualified-cut.test.mjs
~~~

专项 7/7：真实两个来源的全声明格比较；已知失败返回不丢失；未知上界不伪造为空；guard 冲突和缺口、漏写、事件逆序、覆盖写前没有合格读、未知目标和位置别名、错时钟/actor/同调用控制、伪造上界与实际运行提升均拒绝。独立四格合成的有参标量状态动作验证共同内核不依赖 Wave/Shadow 的字段与动作名称，参数与状态重名也拒绝。来源跨度字节漂移测试拒绝。完整复验重复两次字节一致。

[数学条件、前端盘点与证据边界](../../docs/qualified-cut.md)。本期只计算和资格化局部关系，不运行策略/取商，不证明任意两个局部动作已经可组合。
