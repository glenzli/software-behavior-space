# Rhythm 乐段候选入库和内容归并

固定原件是个人 Rhythm 仓库的 `86c7744dcb4d6bcbffa48cb544fb8b85420e9320` 和 `9483e6be8068c418273ae5a27abfb9c343f49894`。选择 `src/music/passageVersions.ts` 的 `storePassageVersion`。它承接异步候选在应用层得出的推进决定，更新候选池和工作版本。实验直接传入决定，异步时序及调用方判定是独立的验证目标。

## 可观察的差异

新版本增加了默认值为 `true` 的第五形参 `advanceWorkingVersion`。旧版使用四实参调用，新版在同一域另执行显式 `true` 和 `false`。两个范围各含一条轨和一个小节，四种合成结构分别表示空内容、缺省字段、显式等价的缺省字段和一个不同字段。每条轨迹从空集合开始。观察保留 scope、工作版本 ID、按顺序排列的候选 ID 与结构，另记录是否复用输入数组。同一个动作在重复调用中使用固定 ID，方便比较不同历史接受同一后续。

| 新版前缀 | 当前工作 ID | 对共同后续 `select-distinct` 的工作 ID |
| --- | --- | --- |
| `select-default` | `select-default` | `select-distinct` |
| `select-default → hold-distinct` | `select-default` | `hold-distinct` |
| `select-default → hold-equivalent` | `select-default` | `select-distinct` |

第二条历史的迟到候选已入库，共同后续从池中复用它。第三条历史的候选和已选版本内容等价，入库操作复用输入数组。两条主历史当前工作版本相同，共同后续一步就能区分，长度零仍给出相同工作版本。

首次建立分组时，原件保存 `[before, after]`。本域中 `hold-baseline` 给出同内容的两个 ID，工作 ID 未设定。已有分组的动作按第一个匹配内容归并。将已有组的保留工作版本分支在 AST 指定的位置强制改为推进后，`select-default → hold-distinct` 会把工作版本错误改成 `hold-distinct`。这是在隔离副本实际执行的负对照。

## 提取和复验

- 只从固定 Git 对象读模块、原有测试及运行时相对 import。封存每个文件的 SHA-256、依赖路径、输入、执行轨迹、原仓测试结果和负对照。合成结构只用于数据比较。
- TypeScript 6.0.3 用 AST 和符号绑定跟随本地顶层值声明，将核心函数连到 scope 键、内容等价、note 等价和规范化字段。一共 7 个可达单元。提取每个单元的形参、默认值和部分控制结构。该层记录足以复验选定依赖，并没有生成可执行 CFG。
- 单元缓存键含编译器版本、该声明源码指纹、直接依赖名和依赖键。新版同文件中 `storePassageVersion` 失效并重算，`samePassage` 等 6 个可达单元复用。冷提取独立得到相同映射。量化结果是提取复用数，未测量加速。
- 固定原件用 TypeScript 的 `transpileModule` 转成 CommonJS 实际执行。旧版 84 条默认动作轨迹与新版对应轨迹一致。新版 584 条轨迹均与本区独立状态表相符。两者分别穷举四种、八种动作至三步，计入同域更早的非空前缀。原仓 `passageVersions.test.ts` 直接交给已安装 Vitest 4.1.10 单 worker 运行，旧版 5 条及新版 7 条均通过。只在隔离副本配置 Vitest 和写缓存。
- 内容类是本实验在合成结构上给出的抽象，原件相等性还检查轨和小节结构、音符字段及延音标记。源码和状态表的有限对照不外推至任意内容、调用长度、非法输入、真实异步调度、应用层保存重开或音频效果。该实验没有一般程序等价证明。

封存证据可直接用 `node --test experiments/transfer/rhythm/test.mjs` 离线复验。`adapter.mjs` 导出的 `capture({repo, work})` 从固定 Git 对象重新采集，其中 `repo` 和空目录 `work` 都用绝对路径，所用 TypeScript 和 Vitest 从个人仓库的现有安装解析。 `verify(evidence)` 从有限输入独立重算，`challenges(evidence)` 从原件轨迹取同观测挑战。

## 全域复核与首匹配投影

前三条挑战用来提出候选池相关的区别。追加复核使用同一实验域的全部 584 条新版原件记录，覆盖 2,048 对相同粗观察和相同调用的前缀。295 对工作编号分叉。补上候选数后仍有 139 对，补上内容类集合后仍有 33 对，同时补上二者仍有 33 对。将每个内容类映到首个候选 ID 后，这批样本中的分叉都可解释。

`select-default → hold-distinct` 与 `select-distinct → select-default` 有相同的工作编号、3 个候选和同一内容类集合。共同执行 `select-distinct` 后，分别选中 `hold-distinct` 和 `select-distinct`。追加复核来自原先同一采集域。`npm run sbs -- transfer verify rhythm --json` 汇报各候选字段留下的分叉数和两个原件前缀。

[FirstMatch.lean](FirstMatch.lean) 证明已有单组的列表模型。列表元素由任意键与候选编号组成，固定的布尔匹配函数可以按候选键与查询键判定；允许非对称匹配。投影保存当前工作编号和每个查询的首个匹配编号。新键命中时列表不变；未命中时追加，只给仍未命中且匹配新键的查询补上编号。这使列表更新与投影更新交换，归纳得任意有限后续的工作编号轨迹相同。若任意键都允许发起推进，且能为一次动作选一个与给定编号不同的提议编号，不同投影由当前观察或一步推进区分。

在已封存的 584 步中，506 步在操作目标已有组时满足抽象一步关系。另外 78 步建立新组，不属于该定理。原件变体只把 `versions.find` 改为 `versions.findLast`，然后从首次存入相同内容两次的 `hold-baseline` 状态执行同一推进操作。原件选中 `base-main`，变体选中 `hold-baseline`。等价类实例的有限桥接和任意稳定匹配的 Lean 证明是两项证据。初次建组、React 调度、候选列表及其引用身份、保存和完整 TS 模块语义在定理范围之外。

Lean 复验命令为 `lean +leanprover/lean4:v4.37.1 -j1 experiments/transfer/rhythm/FirstMatch.lean`。[proof.json](proof.json) 记录源码摘要、内核列出的公理依赖和额外原件负对照，常规离线测试检查该摘要而无需调用 Lean。可通过适配器的 `captureLastMatchControl({repo, work})` 在另一空目录复采负对照。
