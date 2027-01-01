# Paint TypeScript 擦除型注解后的抽象 primitive-string 符号域

[数学和作用域边界](../../docs/erased-string.md) · [独立请求](request.json) · [证明回执](receipts/proof.json)。

固定 Stage54 源码 src/ui/tools.ts SHA-256
`414a3f1e5a298022df530d62b6e4bdc1a9f643305f96ff317fa8c1003715afae`、
原 Tool19 回执与 Stage60 guarded tape。先调用 Stage54 既有固定 AST-only
核验；不执行应用模块、原件、转译或 native。新 source shape 从原字节的可信
TS 6.0.3 AST 独立检查两个普通唯一绑定函数的源码 span、Tool 类型注解、
helper type predicate 和单 return 运行体。5次严格 primitive equality、
4次左到右 OR、1处直接同 x 的局部 helper。完全独立于 Tool19 值列表的
数学作用域：所有有限 UTF16 code-unit 序列，条件为标准类型擦除、干净孤立
静态声明绑定、理想全函数的 primitive 操作和严格 code-unit 相等，由有限
AST 归纳推出抽象 RETURN，不假设返回本身。绝不承诺物理 JS 引擎
支持任意有限长度、真实模块执行、资源、重绑定或实际环境。

源身份相同，新的 scopeRef
`7f74d5ab12ada62d8d314fbd4d592b95a4ff9ef67e22277adc902863674c54ba`，
原 Tool19 scopeRef
`e11930565f537996e742849e1825da74d96df468a33048bde2583d08da8fbccb`
保持固定。新语义/资格/action/actor refs 与原均不同。

## 结构证书：不枚举补集

| 数学源 cell | first match rank | 激活槽数 | RETURN |
|---|---:|---:|---|
| select |1|6|true|
| lasso |2|7|true|
| mask |3|8|true|
| wand |4|13|true|
| range |5|14|true|
| 所有其它 abstract code-unit strings |6 (sentinel)|14|false|

五单点之间10对明确不等（长度或 code unit）；补集排除恰是这五个
值，含空串而且任意更长全零 unit 序列，因此补集为可数无限数学集合。
不遍历补集，不用代表实际观测当全称。18个紧凑 typed guarded tape 槽，
独立 AST first-rank tree walker 对六个可达 rank 的62个激活模板事件
（按 cell 各激活数合计）逐项匹配。所有比较 operand、绑定和 helper
参数中的符号 x 保留相同抽象 primitive string 的 identity；helper 返回
仍是内层，不消耗额外外层时钟。旧实际输入 Tool19 上，逐点完整 ordered
journal、bool RETURN、exit、path 投影匹配原冻结回执。原19点历史观察只
属旧 scope，新实际行/新历史观察0。旧 mixed 的 unknown-tool/null 保持
OPEN，旧有限 scalar BIL 在 unknown-tool 的域外输入仍 UNKNOWN；
本次数学条件补集的 false **不**重写旧证据。

## 独立监视器前像

| 窄 typed abstract 字面要求（forbidden） | 来源 cells→细化 cells | 条件全称 |
|---|---:|---|
| 原始字符串等于 move |6→7|UNSAT|
| 原始字符串等于 lone high surrogate [0xD800] |6→7|UNSAT|
| 原始字符串等于 paired surrogate [0xD83D,0xDE00] |6→7|UNSAT|
| 原始字符串等于 select |6→6|UNSAT|
| bool RETURN 等于 true |6→6|UNSAT|
| 未资格化的旧 JSON monitor 读取桥 |—|UNKNOWN|
| 不属 typed string 的 null literal |—|UNKNOWN|

三种新字面各只从补集拆出一精确单点，剩余补集的非空性由更长全零序列证明，
不是原生 canonical JSON/Unicode normalization 判定。禁止 true 返回的坏源
单点不需新分区。所有坏见证只是抽象条件域中的明确 code-unit 值，不是近期
应用执行。未支持 monitor 保持 UNKNOWN。

空串、lone high/low surrogate、双 code-unit pair、composed/decomposed
e-acute 都使用精确单位编码；后二者不相等。拒绝错误 uint16 表示及把 boxed、
null、object、动态重绑定和实际 module 作为新合格入参；保留 OPEN 无结果。
数学长度≤0 时 N=1、补集1；长度≤6 时
N=79,229,371,458,530,977,775,699,951,617，
扣除5个单点的补集为79,229,371,458,530,977,775,699,951,612。
精确 BigInt 十进制计算，不枚举，不当作固定引擎容量或运行次数。

## 验收

```bash
node --max-old-space-size=192 scripts/erased_string.mjs --check experiments/erased-string/receipts/proof.json
node --max-old-space-size=192 --test test/erased-string.test.mjs
```

7项 focused tests 全通过，包括不合法类型/Unicode 表示、错源跨度/文字、
独立 rank 模板顺序、12项 resealed 篡改拒绝（假物理闭合、旧 scope 引用、
遗漏补集排除、错误 guard/ordered journal、旧记录身份转移、监视前像、
null 假结果、运行时提升）。固定证明 SHA
`8cf90342771ba9f7bfcb33d8a94c7f602fbee475fe9ee9499416f218b3528fa4`，
seal `7324ba15ed6ab8beb8cbfc6f7ec6e7ab45be33e74751bb708a52a32bf3ca533f`。
两次独立例行复查输出相同 SHA
`dd4e8a67881b9c79626b1c32c7b8c0620bb13681374947bf6642b7fb571b8b0e`。
这只是新增的数学 type-erased isolated source model，不授权实际新域执行、
无原始应用变化、所有实际 runtime authority UNKNOWN。
