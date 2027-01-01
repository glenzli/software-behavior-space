# SBS 第二十六期 · 哪些要求不能同时满足

[统一入口](../../scripts/evaluate.py) · [数学条件与输入格式](../../docs/compatibility.md) · [二步冲突证书](conflict.json) · [穷举对照](evidence.json) · [状态与策略证据](structure.json) · [受控源码回执](fixed/)

**一页只允许一项任务占用，又不允许因为同页已有任务就拒绝另一区域的请求。这两条能否同时成立，取决于第二个请求能收到哪些响应。** 只准立即进入或报忙时，第二步必然出现冲突。允许排队后有解。若还要求不能重复确认入队，第三步就能让旧的排队方案失败。

本期把这三个问题交给同一个判定过程。求解器只读取允许动作、可选响应、环境分支和要求。后来加入的重复请求规则和“仍在等待”响应都是设计对照，未写进 Storybook。

## 1　从一条能手算的冲突开始

沿用第二十五期的[整页互斥](../portable/example-page-exclusive.json)和[区域独立](../portable/example-region-independent.json)。初态空闲，A 和 B 是同一工作区、同一页的两个不同区域。两个启动命令始终允许调用。每次启动到挂起或拒绝计一步，第一次启动成功，持有者不会自行释放。只观察持有者、命令和结果。区域独立的精确定义是尚未持有的任务不能收到 `studio.alreadyQueued`。它没有要求立即成功或最终被执行。

在[双响应设计](models/promote-binary.json)里，启动 A 后再启动 B。

| 对 B 的响应 | 后态 | 违反的要求 |
|---|---|---|
| 立即进入 | A 和 B 都持有 | 0 · 整页互斥 |
| 报忙 | 仍由 A 持有 | 1 · 区域独立 |

两种响应都失败。先启动 B 时同理。即使允许不同位置各自选响应，仍然无解。删掉要求 0，竞争时让另一项进入即可。删掉要求 1，竞争时拒绝即可。两次删除都附有合格策略，所以这对要求构成按包含关系极小的冲突核。结论依赖两个请求确实都能到达、首次登记仍有效和响应集合封闭。

| 输入变化 | 步数 | 保证下界 / 乐观上界 | 独立穷举中保证达标的策略 | 判定 |
|---|---:|---:|---:|---|
| 双响应，两条要求 | 1 | 1 / 1 | 4 / 4 | SAT |
| 双响应，分别只问一条 | 2 | 各 2 / 2 | 各 1 / 4 | SAT |
| 双响应，两条要求 | 2 | 1 / 1 | 0 / 4 | UNSAT |
| [竞争处可能还有其他响应](models/promote-open.json) | 2 | 1 / 2 | 未封闭 | UNKNOWN |
| [明确允许排队](models/promote-queue.json) | 2 | 2 / 2 | 1 / 9 | SAT |
| 换成[读缺失字段的要求](requests/promote-missing-field.json) | 2 | 0 / 2 | 未取得读数 | UNKNOWN |

表中策略数按每个状态、每个允许命令选一个响应计数，包括所选策略下未必抵达的位置。开放行的乐观补全仅用于计算上界。这里没有测量真实用户流量或软件安全率。

## 2　同一个内部状态，什么时候可以省

加入排队后，唯一满足两条要求的策略是在竞争发生时返回 `queued`，保持第一个任务继续持有。对已在等待的任务再次请求，也返回 `queued`。先考察所有设计选择，再固定这份策略，最后再增强需求。

| 核对范围 | 只保留持有者时的结果 | 证据 |
|---|---|---|
| 还未选定排队策略 | 不能合并 | A 持有且 B 未排队时有三种响应，B 已排队时只有一种 |
| 策略固定，观察原两条要求及每次返回 | 可以合并 | 5 个可达状态、10 条转换缩为 3 态、6 条转换。每组的动作、结果、违规读数及后继组相同 |
| 再要求已排队的任务不得收到第二次新入队确认 | 不能合并 | A 和 A、B 两段历史后都只看到 A 持有。再请求 B 时两边都答 `queued`，只有后一边违规 |
| 重复请求改答 `still-waiting` | 必须区分 | 首次排队和重复请求的返回已不同，5 态、10 条转换全部需要 |

[第三项要求](requests/single-queue-reply.json)把 `queued` 定义为一次新入队确认。如果产品把它定义成单纯的当前状态，这项约束就不应加入。加入后，原设计两步可满足，第三步无解。先 A，再 B，最后再 B。第二步只有排队能同时保住前两条，第三步原设计只能重复确认。三项要求任删一项均有策略。

限定改动只允许在 A 或 B 已排队且再次请求的行增加 `still-waiting`，状态保持不变。[结构实验](structure.py)检查了这个改动族的所有子集。

| 允许新增响应的位置 | 满足三步要求的固定策略 | 结论 |
|---|---:|---|
| 无 | 0 / 9 | A、B、B 和 B、A、A 都可迫使违规 |
| 仅 A | 0 / 18 | A、B、B 仍失败 |
| 仅 B | 0 / 18 | B、A、A 仍失败 |
| A 与 B | 1 / 36 | 存在策略，两处都需要改 |

这只说明在指定的两处候选改动中两处都必需。允许合并请求、主动释放、增加别的返回或改写产品要求时，要重新计算。

**从有界通过到归纳保证。** 对原两条要求的排队策略、三条要求的双侧改进策略，分别遍历固定策略下的整个可达闭包。两份策略都能在各自 5 个可达状态中回答所有允许命令。每条选中响应的分支都通过，并留在闭包内，可归纳到任意有限启动序列。原排队设计加第三项要求后，二步证书在到达等待状态时缺少可延伸选择，检查器返回 `NO_CERTIFIED_CHOICE`，三步计算再给出反证。全程没有完成命令，某任务可以永远等待。安全结论对进度没有保证。

**为什么恰好是 3 态和 5 态。** 对两份已选定的确定性行为，分别检查商上的全部 3 对和 10 对不同状态。每对都能给出一个下一步命令，使实际返回不同。[结构证据](structure.json)中的 `oneStepBound.witnesses` 列出每对的区分命令。更小的确定性机器必合并至少一对，随即答错。这个下界要求保持完整的启动输入输出，不能套到只看最终通过与否的问题，也不能据此删除应用里真正用来驱动后续处理的队列。

## 3　已有源码各自选择了哪种响应

`--source` 配合两份要求，从固定 Git 对象重新取 TypeScript 字节，走审核过的前端和受控回调。只建一次单步关系，再计算两项要求和联合证书。冻结实现后，每个位置只有一条已知响应。此时可以定位实际违反的要求。任一源点未核实，转换器会停止并列出位置。

| Storybook 原件 | 受控原件核对的启动转换 | 整页互斥 | 区域独立 | 固定实现的单项冲突核 |
|---|---:|---|---|---|
| [book0 · 4e02c4b](fixed/book0.json) | 3 态 6 条 | 两步通过 | A 持有后 B 被拒 | 1 |
| [book1 · 20acd89](fixed/book1.json) | 4 态 8 条 | A、B 同时持有 | 两步通过 | 0 |
| [book2 · 9e3353d](fixed/book2.json) | 4 态 8 条 | A、B 同时持有 | 两步通过 | 0 |

三份来源和单步关系摘要分别与[上期归档](../portable/evidence.json)一致。这 22 条启动转换均能在双响应表中唯一定位，合计用到 10 个不同的“状态、命令、响应”组合，覆盖了表中 10 个选择。受控执行另有 20 次重建启动和 30 次收尾，不计作新的行为点。源码中还有其他路径，观测到这些选择不能证明未来实现也只能二选一。

**结构同构。** book1 与 book2 的占用键分别依赖页和区域、工作区加页和区域。固定单个工作区后，以持有者对应状态、启动命令对应动作，两个 4 态图的 8 条返回、违规标号和目标逐格相同。book0 只有 3 态，竞争时的结果不同。这个对应关系只适用于上述启动切面，原始键值、其他工作区和清理操作均未纳入本次同构。

**双工作区的前提。** [固定源码追踪](workspaces/REPORT.md)读取 book1、book2 共 28 个版本与文件组合，核对 86 个片段。两版的已追踪挂载都按工作区给 StudioSession 设置 key，登记集合由会话内部的 ref 持有。正常切换会创建新的集合。book2 的另开窗口路径还启动独立进程。此前让两个工作区共用同一集合的差别保留为夹具结论。旧异步续体能否与新会话重叠、实际原生调用是否并发仍未知。片段定位与哈希核对是机械的，挂载语义和调用链由人审阅。

## 4　失败分支由谁决定

[缓存设计](models/ocr-cache-choice.json)从已经缓存 A 的状态请求 B。设计可选“成功后发布标识”或“提前发布标识”。外部构造可成功或失败。两条要求分别检查返回身份和失败时保留旧标识。选择前者能保证两步。只留[提前发布](models/ocr-cache-forced.json)时，构造失败当步就可能改掉标识，下一步再请求 B 可能拿到 A。故两项一起最多保证零步，只问返回身份则能保证一步。故意允许实现挑成功分支的错误裁判会给出 SAT，这个负对照留在 `invalidFavorableBranchControl`。

另从空缓存开始，以真实 Python worker 和移动一次赋值的受控变体独立重采。动作包括请求 A、请求 B 和指定“若调用 B 的构造器则抛出异常”。缓存命中时不会调用构造器。失败前后观察 [返回身份](requests/ocr-source-return-identity.json)与[标识保留](requests/ocr-source-construct-identity.json)。

| 输入 | 原件核对 | 结果 |
|---|---|---|
| [还原并核对摘要的原版](fixed/ocr.json) | 3 态 9 条 | 两项要求的任意三步组合均条件通过 |
| [提前发布的受控对照](fixed/ocr-mutant.json) | 5 态 15 条 | 失败保留在第 1 步有反例，返回身份在第 3 步有反例。先取 A，再让 B 构造失败，重试 B 命中错误缓存 |
| [带未决上下文退出的原版](fixed/ocr-partial.json) | 2 态 6 个位置中核实 4 个 | 两个源点缺读数，返回 UNKNOWN，不签发设计策略 |

两项独立违规可以各自构成单项冲突核。求解器只返回其中一个，`perRule` 保留所有单项距离。本次没有加载 OCR 模型，也未把移动赋值的对照当成生产版本缺陷。

## 5　可复验范围

在仓库根目录用 CPython 3.14.2 运行。以下命令只读本仓库，不需要个人应用。第一条独立检查已有证书，去掉 `--check` 及其参数会重新签发。第二条通过同一入口重算 10 组设计情形，用单独实现的策略和分支枚举核对上下界、见证和冲突核。第三条复核策略、投影、最小状态数和受控改动。

```sh
python3 -I -S -B scripts/evaluate.py --design experiments/compatibility/models/promote-binary.json \
  --request experiments/portable/example-page-exclusive.json \
  --request experiments/portable/example-region-independent.json \
  --check experiments/compatibility/conflict.json
python3 -I -S -B experiments/compatibility/replay.py --check experiments/compatibility/evidence.json
python3 -I -S -B experiments/compatibility/structure.py --check experiments/compatibility/structure.json
python3 -B -m unittest discover -s test/compatibility -v
python3 -I -S -B experiments/compatibility/sources.py --python-only
python3 -I -S -B experiments/portable/ocr.py --check experiments/compatibility/ocr-seal.json
```

本期专项 27 项通过，涵盖改秩重算摘要、删掉不利分支、混淆设计选择和外部分支、布尔值与数值的区分、旧证据换作用域、缺失观测、删项后仍未决和步数外推。原有双距离、接口与依赖测试另核对 10 项。共享监视器抽出后，[八组旧 OCR 结果](ocr-seal.json)重新绑定工具，观测、工作计数与判定相同。未改写旧回执。

下列命令需要同级个人仓库 `storybook-co-editor`、Node 24.13.0 和已固定字节的 TypeScript 6.0.3。`SBS_REPO_ROOT` 可以改为共同父目录的绝对路径。`sources.py` 逐份从原件重建并核对 6 份回执，含上面的 3 份 Python 回执。前端与受控运行的范围沿用[第二十五期](../portable/REPORT.md)。

```sh
git -C ../storybook-co-editor cat-file blob 9e3353d39418f1577248dfe74d986099ebd4e16f:app/src/components/studio/useIllustrationQueue.ts | \
  python3 -I -S -B scripts/evaluate.py --source - \
    --request experiments/portable/example-page-exclusive.json \
    --request experiments/portable/example-region-independent.json \
    --check experiments/compatibility/fixed/book2.json
python3 -I -S -B experiments/compatibility/sources.py
node experiments/compatibility/workspaces/capture.mjs --check
```

没有进行整套应用构建、真实多窗口调度、外部服务调用或 Lean 编译。证明力度来自声明模型、局部等式核验、独立枚举和有限图归纳。未做端到端性能基准，不能把策略数或减少的重复采集次数换算成总耗时优势。

**下一步最值得补的前提**是响应集合为什么可以封闭。给每个可能的提前返回、异常、挂起及外部完成出口建立来源对应，在调用者与被调用者之间核对集合归属与环境选择。缺失的设计响应可留作开放行，已列响应中的未核实外部分支必须阻止相应保证。这样才能把“这份设计表无解”进一步收窄为某类实现确实无法满足要求。
