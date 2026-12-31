# 软件行为空间 · Software Behavior Space（SBS）

当软件可以被整块重写，哪些用户承诺还成立，哪些需要重新验收？

SBS 把设计意图、操作、状态、可观察结果与版本证据联系起来。对一项用户承诺，分别记录设计允许什么、实现做了什么、哪些情况已经验证。Paint 实验从保存、撤销和草稿恢复开始，逐步扩展到图层、蒙版与像素，测量哪些历史可以合并、哪些设计变化会打破合并，以及旧证据还能用多少。

- **[第九期 · Shadow 选择变了，为什么要补测对决](experiments/propagation/report.md)**
- [第八期 · Shadow 连续 100 次更新，模型什么时候会过期](experiments/rolling/report.md)
- [第七期 · Shadow 选片盲测，旧规则失效与测试成本](experiments/blind/report.md)
- [第六期 · 从 Paint 到 Shadow，失败以后能不能重试](experiments/shadow/report.md)
- [五期后的判断 · 能合并到哪里，什么时候要拆开建模](docs/limits.md)
- **[Paint 第五期 · 相同像素、不同后续与局部规则](experiments/paint/observation/report.md)**
- [围绕一个软件怎样建立行为层级，怎样用于设计与验收](docs/software.md)
- **[Paint 第四期 · 从源码自动发现图层和蒙版行为](experiments/paint/discovery/report.md)**
- [Paint 第三期 · 七个真实版本之间，旧规则还能用多少](experiments/paint/versions/report.md)
- [Paint 第二期 · 从反例找遗漏的状态，与三元组测试比较](experiments/paint/refinement/report.md)
- [Paint 第一期结果与下一步判断](experiments/paint/report.md)
- [研究方向与退出条件](docs/research.md)
- [系统设计与正确性边界](docs/system.md)
- [Paint 实验协议](experiments/paint/protocol.md)
- [代码导航](SKELETON.md)

**工作约定**　所有实验、适配器和报告留在本目录。只读加载同机 Paint 源码和 Shadow 的固定 Git 对象。样本使用空白文档、合成图像和独立临时数据库，禁止连接用户的工作文件、真实草稿目录或在线服务。

## 改了选择，哪里还需要复查

扫描中的图库只改了核对选择的逻辑。旧版把 A 加入候选，新版同一次点击把 A 从候选移除。对决不再产生胜者，快速比较也换了一对照片。第一条命令只用在线记录列出旧证据失效的位置。后两条对照未插桩原件的全查，追到上游写入。

```sh
npm run sbs -- propagation 642 changes
npm run sbs -- propagation 642 path 5
npm run sbs -- propagation 642 edge 44
```

[第九期](experiments/propagation/report.md)在 256 条同步流程中复查了 6,728 条证据，确认 3,481 条失效，14,742 条保留上次实测版。只跟着源码走会漏掉 261 条。按输入变化继续追，逐步重建与全查一致。同版合并相同状态与操作后，十次更新实测 3,196 步。局部修改受益最大，三个功能一起大改时逐条补测反而更慢。

## 一条预测多久没有在真实软件上核验

第 651 版的一条照片移动路径，模型沿用了第 557 版的观察。第 612 版改变了重置通知，这条路径直到第 651 版仍然预测错误。下面两条命令对照原方案与补充方案，可以逐步查看上次实测、上次写入和当前全查结果。

```sh
npm run sbs -- rolling 651 layout path 3731
npm run sbs -- rolling 651 layout path 3731 --finish
```

[连续版本实验](experiments/rolling/report.md)记录从首版到 100 次更新的总成本。补齐新状态后，旧状态的答案仍可能过期。当版查完变化动作下的可达转移，反而比限额复查少跑 2,023 条。这个结果来自揭盲后的实测补充，限于两套组件及固定六步路径。

## 哪条旧规则被推翻了

在 Shadow 选片网格中把第一张照片移到最后，旧版显示顺序不变，新版立即重排。第一个命令找到这条规则的反例。第二个命令显示，移动以后再次设宽，行数和首行张数也会推翻旧规则，但另一些字段只能标成未知。

```sh
npm run sbs -- blind 35 move.ids
npm run sbs -- blind 35 path 3995
npm run sbs -- blind
```

[历史留出盲测](experiments/blind/report.md)先冻结规则与套件，再封存所有方法的报警，最后全查。复用旧表时，SBS 用 741 条路径命中 62/68 项，三元用 2,254 条命中 50 项，四元用 36,317 条命中 62 项。按首次出现分歧的规则计，三者都找到 50 项。首次建表的代价和未命中的具体状态，限制了能替代的测试范围。

## 失败后可以重试吗

在 Shadow 的三份真实提交中，同样显示失败，改变错误的可重试标记会使新版的回答分叉。第一个命令对照只差一个标记的两条路径。第二个命令展示清单可见、服务接受、渲染得到像素之间的区别。两者都只读存档。

```sh
npm run sbs -- shadow
npm run sbs -- shadow bridge
```

[第六期报告](experiments/shadow/report.md)比较相同预算下的有序三元组、四元组、按失败原因分组、反例配对和反馈追问。三组旧版规则分别对应重试、取消和恢复。共 14 个读数，其中 8 个在发生变化的版本上通过了原样复核。

## 两幅空白画面能否合并

运行 `npm run contrast:observation`。两张空白画面单独去蒙版、补画或撤销都分不出来，先撤销再补画却出现了区别。

第五期让 Paint 的真实笔刷和 WebGL2 渲染器处理 512 种历史。只看当前画面，8 类就够了。还要处理撤销后再编辑，512 种全部可以区分。把同一个局部规则应用到不同位置，8 个均匀样本又能预测 1,008 组非均匀样本。羽化和编辑上限分别暴露了邻域与历史依赖。详见[第五期结果及限制](experiments/paint/observation/report.md)。

## 一个蒙版按钮为什么不能直接禁用

图层行的蒙版按钮承担两件事。普通点击请求编辑，⌘ 点击把蒙版载入选区。切换目标图层和父组的可见性及锁定状态后，16 种组合中有 15 种不能进入编辑，却仍可载入。直接禁用整颗按钮会让两种能力一起消失。

```sh
npm run sbs -- mask
npm run sbs -- impact visible
npm run sbs -- diff --ref=06ae83d
npm run sbs -- action 蒙版羽化 --ref=a506f02
```

这些查询读取本地存档。它们分别从验收承诺、状态字段、版本变化和具体动作进入同一份证据。运行 `npm run sbs -- list` 可查看采集时工作树的动作名。下面一条命令会在指纹匹配的真实组件上依次尝试普通点击和 ⌘ 点击。

```sh
npm run sbs -- replay 图层属性 编辑蒙版/添加蒙版 完成蒙版编辑 解锁/锁定 编辑蒙版 ⌘编辑蒙版
```

## 同样的操作，下一版还成立吗

运行 `npm run contrast:versions`。例如在草稿开始写入后马上改名，旧版放弃这次写入，后续版本会追写到最新内容。再往后两次改动换了草稿协议，同一问题的答案仍相同。

七个真实提交中，旧规则有 70/84 次能原样沿用。共同输入的 5 项变化，三元组和迁移方法都找到了。另有 9 项只在新增输入上失效。迁移必须主动询问新增输入，单测旧代表会漏掉这 9 项。[第三期报告](experiments/paint/versions/report.md)列出了所有测量口径和成本。

## 三元组一样，保存结果也一样吗

运行 `npm run contrast`。两条九步路径各覆盖完全相同的 26 个有序三元组。保存结束前六项读数都相同，文件里的图层都叫 B。第一条撤销回保存起点，第二条在新分支上又得到了同名的 B。只有第二条仍显示未保存。

第二期让程序从可观察的历史中挑选能区分反例的字段，再用更长的路径检查。当前建议用三元组和四元组安排广泛测试，把反例用于修正模型和保留短回归用例。实验按[正常编辑和注入对照](experiments/paint/refinement/protocol.md)分别计分。

## 五步看清一个反例

两次改名依次得到 L1 和 L2。两条路径在保存结束时都停在 L2。第一条保存的是 L1，撤销后正好回到已保存版本。第二条保存的是初始版本，撤销后仍有未保存的修改。

```sh
npm run replay -- background edit start edit ok undo
npm run replay -- background start edit edit ok undo
```

输出逐步列出契约预期和真实组件观测。下面这条命令让一次性夹具错误地把当前版本标为已保存，演示如何定位首次分叉。

```sh
npm run replay -- background start edit ok --fault=ack-current
```

## 复验

本机使用 Node 24。模型及证据检查仅使用 Node 内置模块。组件回放默认加载相邻的 `../paint` 工作树及其现有 `node_modules`，可用 `PAINT_ROOT` 指定另一份可信的 Paint 仓库。历史试验还需要该仓库中的两个 Git 对象。没有在本项目安装 npm 依赖的步骤。

| 命令 | 用途 |
|---|---|
| `npm run model` | 不加载 Paint，输出小模型、规模变化、反例和增量对照 |
| `npm test` | 独立穷举核对签名、证据失效和组件测试 |
| `npm run verify:propagation` | 离线核对[第九期](experiments/propagation/report.md)的检查点、依赖传播、失效清单与同版合并。加 `-- --source` 核对来源，加 `-- --live` 重跑六组、独立全查及三轮补充实验 |
| `npm run verify:rolling` | 离线还原[第八期](experiments/rolling/report.md)的 100 轮增量、模型与成本。加 `-- --source` 核对来源，加 `-- --live` 编译并重放主组和补充组 |
| `npm run verify:blind` | 离线核对[第七期](experiments/blind/report.md)的冻结记录、规则、套件和裁判。加 `-- --source` 核对 Git 来源及补链，加 `-- --live` 重跑 52 个目标 |
| `npm run verify:shadow` | 离线复算[第六期](experiments/shadow/report.md)。加 `-- --live` 重跑三版队列，加 `-- --bridge` 编译并核对桌面服务与 CPU 渲染 |
| `npm run capture:shadow` | 从 `../shadow` 或 `SHADOW_ROOT` 的固定 Git 对象重采三版队列，在新的 `runs/shadow-*` 中保留每次结果 |
| `npm run contrast:observation` | 查看实测的像素反例、合并边界、编辑上限和补测对照 |
| `npm run verify:observation` | 离线复算[第五期证据](experiments/paint/observation/evidence/manifest.json)。加 `-- --historical` 重采两份提交，加 `-- --live` 再核对工作树 |
| `npm run observe` | 用 Paint 已安装的 TypeScript 和本地 Python Playwright 的离线 Chromium 运行 WebGL2 实验，写入新的 `runs/observation-*`。[环境与协议](experiments/paint/observation/protocol.md) |
| `npm run sbs` | 默认查看 Paint 蒙版的五条暂定承诺。加 `-- --help` 列出 Paint 与 Shadow 的查询方式 |
| `npm run discover` | 读取五个固定提交和当前工作树，用 Paint 已安装的 TypeScript 编译受控组件，结果另存到新的 `runs/discovery-*` |
| `npm run verify:discovery` | 离线重算[第四期存档](experiments/paint/discovery/evidence/manifest.json)。加 `-- --historical` 重采五个提交，加 `-- --live` 还核对工作树 |
| `npm run experiment` | 重跑三套设计、计时和故障对照，每次写到新的 `runs/paint-*` 目录 |
| `npm run contrast:versions` | 直接对照七版的保存、草稿、撤销和画风候选 |
| `npm run evolve` | 读取七个 Git 对象，独立采集、选路并实际重跑八套方法，另存至新的 `runs/versions-*` |
| `npm run verify:versions` | 从[第三期存档](experiments/paint/versions/evidence/manifest.json)复算。加 `-- --live` 重放七版套件和文件互读 |
| `npm run forecast` | 用最后一版冻结规则核对当前工作树，要求动作能力一致，输出到新的 `runs/forecast-*` |
| `npm run verify:forecast` | 离线复算[第三期工作树附录](experiments/paint/versions/forecast/forecast.json) |
| `npm run contrast` | 在真实组件上复现第二期的两条同三元组路径，显示查表预测和实测结果 |
| `npm run refine` | 重跑第二期，输出到新的 `runs/refinement-*` 目录。复用一期的首错表，需要原 Paint 指纹 |
| `npm run verify:refinement -- --current` | 对照当前 Paint，重算[第二期存档](experiments/paint/refinement/evidence/manifest.json)中的分组、反例、套件和分数。仅离线复算可省去 `-- --current` |
| `npm run history` | 从 Git 对象加载相邻两版源码并重跑，结果输出到标准输出 |
| `npm run native` | 用本地 Rust 及 Cargo 离线缓存，在临时目录核对原生草稿存储 |
| `npm run verify` | 校验 [存档](experiments/paint/evidence/manifest.json)，重建图、路径、覆盖计数和故障分数 |
| `npm run verify -- --current` | 额外比较存档与当前 Paint 文件的指纹。出现漂移应另做新实验 |

每次主实验只在全部检查完成后生成 `manifest.json`。旧证据不会被自动覆盖。Node 的 TypeScript 变换仍会打印实验性功能提示。历史组件与原生存储是独立验证层，均不启动桌面窗口。

第三期采集时，当前 Paint 工作树已有五个文件与前两期存档不同。前两期的离线复验仍可执行。二期的 `contrast`、`refine` 和要求 `--current` 的检查都需要匹配旧指纹。第三期的历史实验直接读取固定提交，不依赖当前 Paint 源码和旧快照相同。
