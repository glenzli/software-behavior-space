# TypeScript 原始源码：有限调用关系与短路路径资格

与 [Python 调用资格](python-qualification.md) 使用同样的关系口径。输入三件事：
原始源码的完整 SHA-256 与路径、明确的直接调用入口、独立声明的有限参数值。
输出是不经过任何需求过滤的调用关系，而不是“某条需求成立”的结论。
实现：[typescript_qualification](../src/typescript_qualification/)；
[Paint 原件与固定历史证据](../experiments/typescript-qualification/REPORT.md)。

## 入口与信任边界

本轮不改写已固定的 Stage15 TypeScript 抽取器。它的私有 `build` 与 Git
固定版本读取耦合；新入口直接接收原始字节，核对同一个 TypeScript 6.0.3
编译器文件 SHA-256 后，只调用 `createSourceFile`（ES2022、TS、保留父节点），
使用已有 `src/compile/ir.mjs` 求值。固定旧抽取器与求值器的文件摘要，
在 Paint 样例中另与旧抽取的 IR、声明闭包、源行号逐项核对。不调用旧
`run`，不加载应用导入、不启动 TypeScript 项目、不执行/转译应用代码。
编译器本身属于可信计算基的一部分；这不是对 TypeScript 真实运行时的全称证明。
本机旧编译器安装位置可自动解析，或通过 `SBS_COMPILE_TYPESCRIPT`
指定绝对路径，仍须完整摘要、版本匹配。不可用则返回 OPEN。

新入口不是完整前端，只接受窄形状：一个普通顶层函数，一个原始字符串形参，
单一布尔 return，表达式为形参与字符串字面量的严格相等、左至右短路 OR，
或把该形参直接传给同源唯一普通助手函数。助手也须满足同一形状且域兼容；
递归、重名、未闭合绑定、任意副作用、属性/计算访问、不支持的 statement、
throw、DOM、类型或解析失败均不得伪造结果。可接受原始 `string`，或从
`typeof tools[number]['id']` 形状和固定字面常量数组逐一核对的有限字符串域；
后者是这里采用的**源类型语法域**，不暗示 JS 运行时自动检查类型，也不执行数组
初始化、导入图标及其他元数据表达式。调用值必须是独立声明的原始字符串且在
源类型语法域内（若有）。同一请求中的域外字符串或 null 显式保持 OPEN。

静态闭包语义还依赖干净孤立的同源声明绑定、无调用期间重绑定、标准 ES
原始字符串相等和短路、有足够调用栈资源、无异步外部中断。无真实模块/DOM、
外部调用者、物理内存或生命周期保证。限定到已声明的输入点，不推论其余输入。
同一语法树的辅助函数进入、局部参数绑定和返回都保留在外层调用的有序 journal；
不是独立环境时钟步。只在闭包合格时声明持久状态投影为空，不是系统内存为空。

## 可校验关系

- `sourceRef/scopeRef/semanticRef/qualificationRef` 分别绑定源、调用范围、
  编译/语义配置和 AST 资格；`actorRef/actionRef/pointRef/relationRef` 区分调用者、
  动作、声明输入点和关系行。源位置用 UTF-8 **字节**区间与片段 SHA-256，
  而不是 TypeScript AST 的 UTF-16 偏移。
- 对合格闭包从可信 AST 结构独立生成所有短路路径：相等测试有真/假两条，
  OR 的左真不访问右，左假组合右侧路径，助手进入和内层返回在路径中显式出现。
  按声明输入逐点计算布尔 BIL；另从 AST 逐点重放相等、短路和局部调用路径，
  核对 BIL 值且路径必须来自完整结构 roster。即使最终值相同也不合并不同路径；
  无声明输入走到的路径保留为 `NO_POINTS_IN_EXACT_DECLARED_DOMAIN_NOT_GLOBAL_UNREACHABILITY`。
- 合格点提供 `RETURN` 布尔值、`RETURN_TO_CALLER` 完整外层边界、
  顺序 journal，且其条件域内 `R^- = R^+ = {relationRef}`。
  本语法不承认任何 RAISE 为合格行；这不意味着不支持的入口不会抛异常。
  若不支持抛出、调用或效果语义，整体或相应域外点为 OPEN，且
  `R^-=[]`、`Rplus.carrierClosed=false`，无 after/outcome/exit/journal。
  不能改写为 false、拒绝、空外关系或完整无异常。部分资格采用
  `PARTIAL_CONDITIONAL`，全关系外部仍 OPEN。
- 原始源码和旧固定历史采样是不同证据。Paint 历史只覆盖 19 个孤立外层
  bool 返回，不是实际应用中的事件或内层 journal 观测。新路径和效果次序
  是条件源码语义；不能因此推出运行时或跨系统组合资格。
  所有证书固定 `actualRuntime/liveRuntime=UNKNOWN`，`mayPromoteLive=false`。

## 复查

```bash
node scripts/typescript_qualification.mjs --check experiments/typescript-qualification/receipts/proof.json
node --test test/typescript-qualification.test.mjs
# request.json 为单个调用请求，而不是整套 experiment suite
node scripts/typescript_qualification.mjs --source request.json source.ts > proof.json
node scripts/typescript_qualification.mjs --source request.json source.ts --check proof.json
```

证书检查重建 AST、源码 spans、域、路径 roster、每点 BIL/条件关系和历史
关联，再比对完整对象及 seal。不信任使用者自报的已覆盖分支。此入口没有
授权执行原函数、部署或写入原项目；不支持的控制结构/效果须另外提供能独立
核验的语言资格，不用“正常返回”补齐。
