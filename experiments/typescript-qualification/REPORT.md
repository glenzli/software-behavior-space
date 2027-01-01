# Paint TypeScript 原始源码资格实验

## 实验材料和范围

实际本机 Paint `src/ui/tools.ts` 读取后的原始字节与 Stage15 最后固定版本
`6f740969ae0c6188e6845a9d62995f7890981669` 完全相同，SHA-256
`414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae`，
旧 blob `0db6c0053b8ddf9c9cb8aa5001e0fd3f7823d161`。
[完整字节](archive/tools.ts.txt)保留中文原文。
不运行 Paint，也不调用其函数、不装依赖、不转译或加载源码模块。
使用 Stage15 原有固定 TypeScript 6.0.3 AST 编译器和共同 scalar IR 求值器，
新增窄 raw-source AST 资格规则，复查旧 extraction/source closure。
见[入口定义与限制](../../docs/typescript-qualification.md)。

## 结果

| 入口/独立声明输入 | 合格 RETURN | 合格 RAISE | OPEN | 外层范围 |
| --- | ---: | ---: | ---: | --- |
| isSelectionTool / 19 个逐一声明 Tool 值 |19|0|0|19 个条件点精确|
| isSelectionTool / select、unknown-tool、null |1|0|2|部分条件资格、全范围 OPEN|
| textInput / null |0|0|1|不闭合、OPEN|

`isSelectionTool` 的源类型域来自原始 AST 的 Tool 别名和19项字面 id；
输入列表由调用请求独立声明，而非拿需求过滤关系。五个真值分别是
select、lasso、mask、wand、range；其余14个精确返回 false。
四个旧源声明行分别为3、25、31、35，旧助手闭包摘要
`d7a296c6073a994db1a629e83179c51500ce4e7faad4bcc7061da29264340be8`，
源 IR 与 Stage15 已固定 extraction 完全一致。

| 结构路径 | 源短路位置 | 声明输入点数 |
| --- | --- | ---: |
| path0 | select |1|
| path1 | lasso |1|
| path2 | mask |1|
| path3 | 进入助手，wand |1|
| path4 | 进入助手，range |1|
| path5 | 五项均假 |14|

42 个精确源码 span，6 个完整 AST 结构路径，19 个点共244个有序 journal
事件；85 项严格原始字符串比较，16 次内层助手调用进入及返回，先前三个
匹配的输入不进入助手。终点值相同的 wand 与 select 不共享行为路径。
旧 Stage15 plan/isolated run/独立 cold replay 19 行全部逐点与本次
条件布尔结果一致。历史实际证据范围只有外层返回，不包含本次静态推得的
短路 journal；本次没有运行任何应用原件。历史 `paint_legacy` 的需求
不参与来源关系，不从其结论过滤新行。

额外独立控制：域外 unknown-tool 与 null 不得当 false，从另一个两点
调用域推出“没路径”也不得标全局不可达；真实 DOM 入口 textInput(null)
有7个静态 source anchors（入口/语法点），参数和外部类型不在本资格内，
不提供完整语义 roster。新构造中文及非 BMP 字符文本、另一函数和不同助手
形参，检查 UTF-8 spans 和未执行模块初始化。条件/throw/opaque 短路右侧、
递归、重名绑定、重复 literal domain、错误参数、解析失败和缺失工具链全保持
OPEN；未授权宣称 RAISE 或返回 false。重封 seal 后省略路径、删行、篡改
结果/RAISE、交换助手事件、伪造源字节位置及 parser、历史行、域外闭合和
运行时提升共13项控制均拒绝。

## 复核

```bash
node --max-old-space-size=192 scripts/typescript_qualification.mjs --check experiments/typescript-qualification/receipts/proof.json
node --max-old-space-size=192 --test test/typescript-qualification.test.mjs
```

固定 [调用请求](request.json) 和 [proof](receipts/proof.json)（SHA-256
`e7a018673ec2d13f1cfa445a77ad3aa70606ab8cd07a12ee05a42fd16b9d0124`，
seal `e41d77ee0dcd50047e7aff9281fc0793f68c23aa4a64b06aeb416a7742e5498e`），
两次独立静态检查输出字节相同 SHA-256
`38ee40f3283f8365ad82354abb477479996724f4eb63006a41d2f211b4b3d490`；
8 个 focused tests 通过。另以原本机文件及单个声明调用请求走 raw-source
模式，19/19 行合格，单件证书 seal
`e8280f7ddf777f43af12b0b4abd5f05f4f5d251c77c514ced27f9d5eda34b7da`。
这是同源有限孤立资格，不证明实际模块、DOM、真实调用者、无条件异常自由、
运行时全覆盖或外部组合。
