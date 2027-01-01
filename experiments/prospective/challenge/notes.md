# 追加挑战 · 先按 AST 选择，再核对行为

本区是第十四期的独立追加样本。[主查看器](../explorer/index.html)仍展示初始队列的 627 条记录。[追加查看器](index.html)显示本区的 131 项，默认定位自动命中的函数。

[预注册](registration.json)按两个固定第一父链区间顺序扫描，仅比较双方都可机械提取的同名函数闭包。选择器在首次读取这些历史对象前[封存](selector-freeze.json)。它只读取固定提交和变更生产 `.ts`，按边、路径、函数名排序，使用冻结的 TypeScript 前端进行 AST 发现与结构比较。没有枚举输入、形成预测或运行原件来选择版本。两层均独立按自己的上限停止。

| 分层 | 实际扫描 | 选择 |
| --- | --- | --- |
| Storybook 正式旧版之前 | 10 条第一父边、28 个文件项、583,608 字节 | 第 10 条边，`33b385b6… → e5088174…`，`app/src/utils/fonts.ts#getFontFamilyStack` |
| Math Workspace 主旧版前 39–74 窗口内 | 检查至第 9 条边，64 个文件项、3,239,342 字节 | 到预注册文件预算，未找到匹配 |

[选择轨迹](selection.json)记录每条审查边、文件、闭包摘要和停点。Math Workspace 一层止于预算，因此结论限于已交给选择器的范围。Storybook 命中后不再检查后续边，也没有根据实测结果补换样本。

## 封存计划与实际观察

正式 CLI 在运行新版前生成 [计划见证](plan-witness.json)，独立公布的计划摘要为 `52606abe11fe744b43f1275a2f8df937ea3d24f394a2c9fd64c8ddef193bfc1a`。随后按授权执行选择集，再独立核对可执行的全部新版项，正式四件套存入 [evidence](evidence/)。

128 个真实计划输入中，60 个得到旧版观察，84 个得到新版全量观察，48 个新旧可比且全部相符。43 个真实输入被选择执行，41 个复用而与全量相符。41 个复用中有 5 个在入口函数体已变时仍保持相同求值路径。另有 80 个输入无法建立新旧比较。合成控制轨道包含 1 个已观测到的输出变化。这次搜索选择了真实源码闭包的变化，有限输入下是否出现真实输出变化仍由执行决定。

## 所选函数独立核验

[独立记录](independent.json)对应计划内原来的 12 个真实输入。复验脚本从两个固定 Git 对象重新取得完整的 `fonts.ts`，核对归档绑定的 SHA-256 和入口行号。模块里的 import 全部是类型导入。顶层只容许字面常量、函数创建和由字面字符串组成的内建 `Set`，随后用已验 TypeScript 6.0.3 独立转译整个模块。在无运行时导入和无宿主对象注入的 VM 中，每版各调用目标函数 12 次；核对直接返回的字符串，并逐项与封存的两侧、增量答复和全量核对记录对照。该脚本没有调用 AST 解释器、声明切片或通用观察打包。

7 个选择执行、5 个沿用旧答的输入全部与独立核验及全量记录相符。这 12 个输入的新旧字符串相同。源码增加了 `Yozai`、`Xiaolai` 两个精确字符串分支，二者没有出现在这 12 个封存输入中，本次独立核验未另行执行它们。全量核对覆盖可执行的封存输入，全函数输入域仍未穷尽。

## 复验入口

```sh
npm run sbs -- prospective verify experiments/prospective/challenge/evidence --seal 52606abe11fe744b43f1275a2f8df937ea3d24f394a2c9fd64c8ddef193bfc1a
node experiments/prospective/challenge/independent.mjs --check
node experiments/prospective/challenge/build.mjs --check
```

第一条只验封存，第二条在 SBS 的新隔离目录重新执行独立 12 项，第三条核对追加页与证据的一致性。执行 `node experiments/prospective/challenge/build.mjs` 可重建追加页。
