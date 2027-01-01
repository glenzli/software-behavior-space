# 擦除类型后的原始字符串符号作用域

[实验报告](../experiments/erased-string/REPORT.md) · [独立新作用域请求](../experiments/erased-string/request.json) · [证书](../experiments/erased-string/receipts/proof.json)。

本期在 Stage54/60 的固定 Paint 两个同源函数上建立**另外一个明确的抽象语义合同**。
并非把旧 Tool19 或 mixed/DOM 资格扩大，也不是任意 TypeScript/JavaScript 代码
转译。原源码、旧资格和原来的 caller/source/type 域保持不变。现有资格核验
用于固定源和旧观测；新域的充分性来自独立语法与条件语义证明，而非19点的采样。

## 1. 抽象 carrier 与类型擦除

令 Σ={0,…,65535}，U 是所有有限 Σ 序列的数学集合。一个值用
`{sort:"EXACT_PRIMITIVE_STRING_CODE_UNITS",units:[...]}` 表示；
units 是**数学 UTF-16 code units**，必须是精确非负 uint16 整数，
无空洞、布尔、浮点、越界或多余字段。这个 JSON 对象是抽象原始字符串的
明确编码，不是将 JS object/Array 本身传作原始字符串。相等定义为相同长度
及逐坐标相等。空串、孤立 surrogate、surrogate pair 和不相同的 Unicode
组合表示都在此数学域中；不按 Unicode scalar、字素或 locale 规则比较，
不作正规化或 String(x) 强制转换。源程序使用的五个 string literals 都是
独立核对的简单引号 ASCII 原文及 AST decoded value，编码为精确 code units，
不把任意未校验 JavaScript escape 或 JSON 字符串桥接纳入承诺。

U 可数无限是数学性质。本文不承诺真实引擎可表示任意有限长度、不承诺实际
内存、栈、GC、时间或资源成功。在抽象域内，原始参数绑定、严格相等和普通直接
调用操作具有其标准理想全函数语义；有限 AST 结构归纳推出完整 RETURN，
并不把完成本身当前提。把此理想抽象映射到实际 JS，另须取得引擎可表示、
资源和成功操作、无外部中断的资格；未资格化实际输入、运行环境、类型和效果
均保持 OPEN，不允许自动从数学域闭合推出物理行为空间闭合。

固定 Stage54 源码与可信 TS 6.0.3 syntax parser。完整重验旧固定源资格后，
另从原字节的 AST 独立核对所选两个普通顶层声明、唯一同名绑定、一个普通
无初值/可选/rest/装饰器的参数、只有单一 return，以及全部真实运行体。
两段 Tool 参数注解、helper 返回类型谓词只作为标准 TypeScript 擦除的
类型信息，不是源体运行时 guard。新作用域明确**不要求 Tool 的字面域限制**，
只要求原始 primitive string。此举并非自动扩大 well-typed TS 调用，
而是针对同一干净孤立声明的 type-erased 抽象 direct call。
imports、tools 数组、图标、模块其他初始化都不执行，也不运行 TypeScript
transpile/emit。源体不含动态查找/属性访问、任意调用、循环或外部效果。
其语义只由严格原始字符串相等、布尔左到右短路 OR、同一 x 直接传给
静态局部 helper 及正常返回组成。普通 clean immutable 声明绑定、无重绑定
和标准理想操作是明确条件；不宣称实际环境满足。

## 2. 不枚举补集的结构证明

在展开 occurrence 的有序树中，比较叶依次编号 1,…,n；每个叶有精确
code-unit 字面量 c_i。令 j 为 x 第一次命中某比较字面量的编号，否则 j=n+1。
任一不同字面量给出一个单点（同字面量后续 occurrence 不获首命中 rank），
另一个分区是全部这些单点的补集。独立核对各不同字面量的长度差或不同 code unit，
证明两两不交；任意有限 sequence 要么等于某个唯一单点，要么不等于所有
字面量而属于补集，因而覆盖 U。这是集合定义及精确相等性质，不是采样或
遍历补集。补集非空；所有长度大于最大被排除字面量长度的全零序列均在补集，
且长度任意增长，故补集无限。它又是可数集合 U 的子集，故可数无限。

每个子树下的比较占据一个有序连续区间 [l,r]。该子树被进入时，j<l 的
早先命中已经被排除；比较第 i 项为真恰在 j=i。OR 左子树至 u 结束，
其命中给出左真直接短路，否则进入右子树；直接 helper 不改变 x，所以同一 j
通过全部有序出现，其进入/参数绑定/内部返回仍保留在同一次外层调用中。
对有限 AST 子树归纳：所有激活的源事件及 bool 返回仅依赖 rank 和同一
符号参数 x，返回真恰在 j≤n。当前 AST 的5个不同单点及 sentinel 是全部
可达 rank。复用 Stage60 的 guarded tape 规则，把参数及比较文字装饰成正确
typed code-unit 项。另用独立 first-match-rank tree walker 核验每个可达 rank
的全部 ordered journal 与 bool exit，而不是通过各类样本推断未访问元素。
所有源 span、短路决策和 helper occurrence 都保留。参数项仍引用每个原始
x，不把补集的不同字符串合并为同一个实际值/日志或事件。当前固定 AST 中比较
源 anchors 唯一；不能直接用于重复同一 helper 源 span 的 occurrence。

本次声明的精确关系是**上述抽象条件语言合同**中的参数化 before/after、
完整 bool RETURN、ordered journal 模板的并。在该域内的符号上下关系一致。
源字节身份可与 Tool19 原资格相同，但 scopeRef、semanticRef、qualificationRef、
actorRef/actionRef 和符号行模板引用不同，不生成真实调用出现 ID。
若实际世界有不同绑定、资源/异常、其它类型或未资格化环境，则物理上关系
保持 OPEN。实际运行 UNKNOWN；不声明多次调用组合或实际时钟保证。

## 3. 旧关系及监视器

仅在原19个声明配对点，把抽象模板的数值编码转换回原有限字面字符串，
对照原完整 ordered journal / RETURN bool / exit 及同一结构 path。
这只是交集处的投影一致，不能作为新抽象域表述的全称证明；
原19的历史外层实际返回全部属于**旧** scope，新的实际观测数为零。
原 mixed 的 unknown-tool/null 仍 OPEN，旧 scalar BIL 在域外仍 UNKNOWN。
旧 IR 仅在已核验有限点用原 evaluator，**不**将无限补集喂给原有限 domain
或暗改 source type/caller domain。新数学值带输入身份的模板，不注册为
原 assessment/canonical JSON provider。

独立监视器只接受两个窄声明：参数等于一个明确的 typed code-unit
string literal；或已获证的 bool RETURN 等于一个 bool literal。前者在 U 的
前像恰是单点，若已经是源字面量就无需新增分区；否则把原补集细化为该单点
和删除该点后的剩余补集。剩余补集的非空性可由长度大于所有排除字面量的
有效全零序列证明。后者在每个固定 rank 的 bool 返回是常量。
因此每个非空 cell 的独立 monitor 真值固定，存在 BAD cell 即给出该条件
全称的数学下见证（明确非实际运行）。除条件观察本身以外，未获证 monitor
read、类型、canonical JSON bridge（尤其 lone surrogate）、任意谓词和其它
DSL 均保持 UNKNOWN，不把裸 code-unit list 当作原生监视 array。
当前 literal request 有有限长度预算，不构成抽象输入域长度限制。
数学长度上界示例使用精确大整数十进制输出，非 JSON Number，
不代表固定引擎的物理容量、运行次数或概率。

## 4. 静态复查

```bash
node --max-old-space-size=192 scripts/erased_string.mjs --check experiments/erased-string/receipts/proof.json
node --max-old-space-size=192 --test test/erased-string.test.mjs
```

重新绑定固定源、旧资格、独立类型擦除源形状、符号 rank 模板、集合分区证明、
原19投影与独立 monitor 前像。无新原件执行、无 native replay、无新实际源行；
只有此新增抽象条件域的结构性质，actualRuntime=UNKNOWN。
