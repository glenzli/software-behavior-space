# SBS 第三十期 · 同一条期限，看得少要放弃多少动作

[数学定义和证明](../../docs/environment.md) · [统一入口](../../scripts/environment.py) · [上期的保留环](../obligation/REPORT.md) · [实际连续重放](receipts/words.json)

**“最弱环境条件”取决于能看见什么、能限制什么。** 在同一个 Storybook 队列中，要求任务启动后最多再过两条命令释放登记。只看未清数量，无解。看到由谁持有，恰好有两套互不包含的极大规则。再知道各自等了几步，就能同时保留全部安全的命令串。如果重复启动不能被限制，即使看见全部状态也无解。

这是对一个候选设计约束的评估。它没有在应用里安装调度器，也没有认定产品本来就承诺这个期限。

## 一、为什么两套安全规则不能直接合并

A、B 是同页的两个区域。每个区域有启动、完成和取消三种命令。一次拒绝、一次对空闲任务的操作、一次为另一个任务服务都占一步。每当没有未清义务时，六种命令必须全部开放。有义务时也必须保留至少一个可选动作。环境可任意选择其中一个。

在只看当前持有者、没有额外记忆的条件下，[求解器](../../src/environment/coarse.py)找出了以下两个极大解。

| 当前持有 | 规则甲允许 | 规则乙允许 |
|---|---|---|
| 空 | 全部六项 | 全部六项 |
| 只有 A | 完成 A、取消 A、启动 B | 完成 A、取消 A |
| 只有 B | 完成 B、取消 B | 完成 B、取消 B、启动 A |
| A 和 B | 完成 A、取消 A | 完成 B、取消 B |

甲允许先 A 后 B，乙允许先 B 后 A。各自到达「同时持有」时都知道哪一项较早，因为之前已经限制了进入顺序。逐格合并两列后就丢掉了这个条件。

[受控原件](receipts/words.json)重放了自动生成的区分路径。`start-A → start-B → finish-B` 在合并规则中被允许。第三步结束后 B 已清，A 的年龄达到 2，违反假设期限。两套规则分别运行都不会允许这条路径。

## 二、多记一个等待步数能换来什么

[全部证书](receipts/storybook-service.json)的源头是上期固定的 `storybook-co-editor@9e3353d` 受控队列。源表有 4 状态、24 行，加入年龄与义务身份后的可达关系有 9 状态、54 行。下表的数字按从空初态出发的命令串计数。

| 约束或观察权限 | 允许的三步串 | 允许的十步串 | 全前缀结论 |
|---|---:|---:|---|
| 不限制命令 | 216 | 60,466,176 | 有三步反例 |
| 每个任务须在下一步清掉 | 136 | 8,313,856 | 满足两步期限，限制更严 |
| 只看当前未清数量 | — | — | 没有非阻塞解 |
| 只看当前持有者，甲或乙单独执行 | 各 142 | 各 9,049,360 | 两个极大解 |
| 持有者和各自等待步数 | 184 | 20,202,240 | 与全信息的最大许可一致 |

三步全域 \(6^3=216\) 已逐串独立核对，184 条满足期限。甲和乙交集 136 条，先选策略再运行的两种语言合起来有 148 条，仍少 36 条。把许可逐格合并还会引入危险的混合路径。十步和百步计数来自逐层累加，证书保留精确整数。它们没有生产概率含义。

**七个状态就够，六个不够。** 若要保留最宽松调度的全部可执行后缀，9 个可达状态能合为 7 类。21 对不同类中，16 对有一步区分串，5 对需要两步。上期的 4 个状态回答「是否违约和步后剩余几笔」，本期回答「下一步哪些命令还可以开放」。两条查询的状态下界不能互用。

求解器没有逐个枚举所有规则。只看数量时有 12 个可选开关，搜索检查了 35 个节点。只看持有者时有 18 个可选开关，检查了 99 个节点。每个分支记录一条违约或死锁见证，以及为了排除它必须覆盖的所有删边选择。开放关系或中途耗尽预算时，粗观察求解返回未知。

## 三、什么时候环境承诺本身做不到

完整信息下，允许调度器在挂起期间限制动作时，求得 9 个状态共 30 个允许的「状态、动作」对。比较候选全局服务窗口，1 步可行但更严格，2 步与最大许可逐项相同，3 步和无限等待都有反例。

只改一项前提，规定 `start-A` 必须始终可选。[两步查询](receipts/storybook-two.json)仍然成立。[不限长度的查询](receipts/storybook-mandatory.json)则为 `UNSAT`，最大保证深度是 2。只要环境连续选择三次启动 A，后两次都会被拒，原任务仍挂起。即使所有其他动作都能被屏蔽，也无法阻止这条路径。这里限制的是命令能否到达这一步，业务代码拒绝重复请求仍然消耗一步。

[合成负对照](../../test/environment/test_service.py)还检查了一个循环。A 和 B 每步都可靠地把同一笔责任交给对方，义务始终未履行。两步窗口若阻断最后一条可走的边，就只剩死锁，不能签发保证。最终公平调度、固定全局步数和真实时间上限需分别取证。

## 四、缺一条证据损失多少许可

沿第 29 期已经存在的四次定点取证逐步开放证据。每个阶段重算最宽的可核验调度。这里能控制是否发出取消命令，未观测到的取消结果不会被乐观地当作完成。

| 已纳入的取消回执 | 可证明开放的状态动作对 | 可保证的三步串 |
|---:|---:|---:|
| 0 | 22 | 156 |
| 1 | 25 | 169 |
| 2 | 28 | 182 |
| 3 | 29 | 183 |
| 4 | 30 | 184 |

即使缺四条证据，仍可依靠已知完成命令构造一套非阻塞策略。但此时无法断言没有更宽松的实现。比较[补证前](receipts/storybook-prior.json)和[补证后](receipts/storybook-service.json)的许可，程序反推出新获支持的最短串 `start-A → start-B → abort-A`。原件连续运行后只剩 B，年龄 1。

[连续复验程序](replay.py)另选出甲乙各自特有的最短串、比一步窗口多出的最短串及合并反例。五条路径各有一个连续隔离会话，总计 12 条路径内命令，7 条收尾命令另列。检查集合读写、等待结果、动作末持有者和从集合事件重建的年龄。这里使用旧证据逐阶段回看，并对挑出的路径重新执行，没有声称盲测或完整生产覆盖。

## 五、四个语言入口接受哪一级证据

相同入口检查身份、事件顺序、履行、转交、关闭和未决前缀。新的 C 和 Rust 切片均只查询一步，所有候选场景强制保留，不能把错误结果当作可由调度器屏蔽的输入。第二步统一记作 `OUTSIDE_ONE_COMMAND_CUT`。这两条路径不改变上期的源码回执白名单。

| 切片 | 资格依据 | 当前可以说什么 |
|---|---|---|
| [Storybook · TypeScript](receipts/storybook-service.json) | AST、受控等待、24 行已对照 | 在声明的控制权下两步期限可行。真实服务与实际调度权未知 |
| [OCR · Python](receipts/ocr-service.json) | AST、受控构造和流重定向，9 行已对照 | 3 种命令可全部开放。作用域在当步退出。真实引擎不在范围内 |
| [Paint · C](receipts/paint-cut.json) | [18 个 Clang AST 锚点](paint/manifest.json)、8 条结构路径、SDK 头文件 | 7 条在假设下关闭本地责任，1 条未知。整体一步要求为 `UNKNOWN` |
| [Vox · Rust](receipts/vox-cut.json) | [4 文件、21 个原词法锚点、10 个补充检查点](vox/manifest.json) | 8 条条件路径通过，3 条未知。整体一步要求为 `UNKNOWN` |

**Paint** 固定 `6f74096` 的 `macos.c`，只追踪一次 `ink` 分配。两条 provider 成功路径按显式接收契约转交，本地可以关闭，未清表里仍有 `cg-provider`。SDK 头文件只支持 provider 被释放时调用释放回调，无法从一次 release 调用推出最后一个引用已消失。创建返回 NULL 时缺少回调责任契约，保留分配义务。没有执行 C、CoreGraphics 或图像处理。

**Vox** 固定 `c6ac753` 和原始工作树的逐文件摘要。`render`、`store` 两文件已偏离 HEAD，另外两份一致。本轮保留并分别检查这两套字节身份。对照原有切片，取消采样未发生时保留空值，校验失败不经过发布，迟取消单独列为合成控制，增加了失败时查找或写回也未确认的分支。另两处未知是改名后的目录同步失败和不透明外部执行。三处均保留预约义务。实际锁互斥、所有写入者遵守同一锁、写入可见性与持久性均缺少独立证明。没有编译 Rust 或运行音频任务。

[历史来源复核](receipts/lineage.json)核对两次独立实验各 36 个 SBS 文件与第 29 期最终代码一致，逐项匹配 12 和 11 份原有结果的文件摘要，以及两套原始锚点。Rust 旧记录的 `HEADSHA` 与新记录的 `headSHA` 先按同一字段对应再比字节摘要。已有 4 份 Clang 导出亦核对了局部声明、引用和语句结构。历史原件、编译器导出和工作树内容留在本机，仓库只存脱敏清单和条件关系。`--live` 对 C 复核固定 Git 与 SDK 锚定字节，对 Rust 复核 HEAD、工作树及词法片段，不会自动从任意新代码推导这些业务契约。

## 六、复验命令与成本

从仓库根目录使用 CPython 3.14.2。`H` 是正整数 1 到 100 或 `"all"`。`due` 是 0 到 8 或空值，`always` 是不可屏蔽动作列表或 `"all"`。`windows` 比较指定服务窗口，空值表示无限制。`status` 判断是否存在满足查询的调度，`unrestricted` 仍给出不限制调度的双距离。`unrestricted.safeThrough` 最多报 100 步，全前缀结论另由稳定层和可达闭包得到。`checked=true` 允许伴随 `UNSAT` 或 `UNKNOWN`。来源或证书被拒时 `checked=false` 并返回退出码 2。

```sh
python3 -I -S -B scripts/environment.py --case storybook --request experiments/environment/service.json --check experiments/environment/receipts/storybook-service.json
python3 -I -S -B scripts/environment.py --case storybook --request experiments/environment/mandatory.json
python3 -I -S -B scripts/environment.py --case storybook --request experiments/environment/service.json --stage 3
python3 -I -S -B scripts/environment.py --case ocr --request experiments/environment/service.json
python3 -I -S -B scripts/environment.py --case paint --request experiments/environment/cut.json
python3 -I -S -B scripts/environment.py --case vox --request experiments/environment/cut.json
python3 -I -S -B -m unittest discover -s test/environment -p 'test_*.py'
```

将 `--check FILE` 换成 `--proof` 可输出全部证书。`--live` 需要固定本地代码和相应工具，默认读取相邻仓库，可用 `SBS_REPO_ROOT` 指定绝对父目录。TypeScript 原件另需 Node 24.13.0 和 TypeScript 6.0.3。Paint 依赖固定 MacOSX27.0 SDK 头文件。Vox 工作树发生变化需重新资格化，旧清单不得冒充新版本。

```sh
python3 -I -S -B experiments/environment/replay.py --check experiments/environment/receipts/words.json
python3 -I -S -B experiments/environment/measure.py storybook
python3 -I -S -B test/environment/test_paint.py --live --ast-dir "$PAINT_ARCHIVE"
python3 -I -S -B experiments/environment/lineage.py --paint "$PAINT_ARCHIVE" --vox "$VOX_ARCHIVE" --check experiments/environment/receipts/lineage.json
```

后两条需要本机原有研究归档，普通离线验收不依赖它们。专项测试共 30 项，离线 28 项通过，依赖本机固定 C 原件和 AST 的两项另行实跑通过。[独立小模型对照](../../test/environment/test_oracle.py)遍历 81 张两状态两动作表，与 243 组全观察和 162 组共享观察的直接穷举结果一致。[独立核验器](../../src/environment/check.py)另查每层可行动作是否列全。粗观察的分支检查和生成器共享部分底层函数，保留独立穷举作交叉对照。

[本机采样](measurements.json)各模式各一次，单位毫秒。两列总计都通过 CLI 重算证书。表尾分项取自单独一次带分析器的复验，只显示部分函数，不能与总计相加。

| 切片 | 重采或重新核对总计 | 归档总计 | 准入与退出或静态核对 | 受控原件调用 | 积图 | 距离与见证 | 全观察求解 | 证书比对 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Storybook | 456.7 | 93.3 | 321.8 | 14.0 | 4.3 | 8.0 | 0.059 | 3.9 |
| OCR | 412.9 | 96.7 | 144.5 | 3.0 | 2.5 | 1.4 | 0.022 | 1.0 |
| Paint | 119.4 | 80.4 | 54.1 | 未测 | 2.8 | 3.8 | 0.041 | 1.4 |
| Vox | 249.7 | 124.9 | 487.7 | 未测 | 2.7 | 2.8 | 0.033 | 2.0 |

带分析器时，Vox 的逐窗口词法复核明显变慢，该分项超过另一次未插桩总时间。Storybook 在未插桩的本机重采中，粗观察搜索与复核共 3.85 毫秒。这个量级说明小模型上可以廉价比较多个环境承诺，无法据此推断大型应用的端到端加速。本次没有运行完整应用、生产调度器或 Lean 编译。

## 应当在哪里停下

现在已经能求出声明动作集上的条件。要声称它真能在应用中执行，仍需核对实际调用者能否屏蔽重复命令、能否在限期前得到回调、能否观察任务身份与时间。最值得补的下一份证据是可执行的控制权和服务保证。把这份证据补齐，才能从「存在满足期限的规则」前进到「实际实现满足这些规则」。
